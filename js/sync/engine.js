// Keeps one private gist, used by Math Drills only, in step with this device. Nothing here touches the
// page; the browser pieces (storage, network, timers) are passed in, so it can be tested directly.
import { mergeData, sameData } from './merge.js';

export const FILENAME = 'math-drills.json';
const DESCRIPTION = 'Math Drills data';
const API = 'https://api.github.com';
const DELAY_MS = 3000;          // batch quick changes
const MIN_SAVE_GAP_MS = 60000;  // GitHub stops accepting saves at roughly 100 an hour
const VERIFY_MS = 20000;        // read back after saving, in case another device saved over it
const RETRY_MS = [15000, 30000, 60000, 300000];
const LIMIT_WAIT_MS = 15 * 60000;
const BUSY_MS = 5000;

const fail = (code, detail) => Object.assign(new Error(detail || code), { code });

// env: fetch, token(), gistId(), setGistId(id), joined(), setJoined(id), read() -> data copy,
// write(data) -> false when it could not be stored, busy(), meta.get(), meta.set(value),
// status(mode, detail), now(), timer(fn, ms) -> cancel(), lock(fn)
export function createSync(env) {
  let cancel = null;
  let running = false;
  let again = false;
  let retries = 0;
  let lastSave = -Infinity;
  let blockedUntil = 0;

  const schedule = ms => {
    cancel?.();
    cancel = env.timer(run, Math.max(ms, blockedUntil - env.now()));
  };

  async function request(step, url, options = {}) {
    const res = await env.fetch(url, { cache: 'no-store', ...options, headers: { Authorization: `token ${env.token()}`, Accept: 'application/vnd.github+json' } });
    if (res.status === 401) throw fail('bad_token');
    if (res.ok) return res;
    let message = '';
    try { message = (await res.json()).message || ''; } catch {}
    throw Object.assign(fail('http', `${step} ${res.status}${message ? `: ${message.slice(0, 120)}` : ''}`), { status: res.status });
  }

  const envelope = (data, revs) => JSON.stringify({ app: 'math-drills', format: 1, revs, data });

  // Finds the gist holding Math Drills' own file, or makes one. No other file or gist is read or changed.
  async function findOrCreate() {
    const found = [];
    for (let page = 1; page <= 10; page++) {
      const list = await (await request('list', `${API}/gists?per_page=100&page=${page}`)).json();
      found.push(...list.filter(g => g.files?.[FILENAME]));
      if (list.length < 100) break;
    }
    // Always the oldest, so two devices that each made one end up sharing the same one.
    found.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    if (found.length) return found[0].id;
    const body = JSON.stringify({ description: DESCRIPTION, public: false, files: { [FILENAME]: { content: envelope(null, []) } } });
    return (await (await request('create', `${API}/gists`, { method: 'POST', body })).json()).id;
  }

  async function readRemote() {
    let id = env.gistId();
    let gist = null;
    if (id) {
      try {
        gist = await (await request('read', `${API}/gists/${id}`)).json();
      } catch (error) {
        if (error.status !== 404) throw error;
      }
    }
    if (!gist?.files?.[FILENAME]) {
      id = await findOrCreate();
      env.setGistId(id);
      gist = await (await request('read', `${API}/gists/${id}`)).json();
    }
    const file = gist.files[FILENAME];
    let text = file.content;
    // Past about 1 MB the API cuts the content off; the whole file is at raw_url.
    if (file.truncated) {
      const res = await env.fetch(file.raw_url, { cache: 'no-store' });
      if (!res.ok) throw fail('http', `read file ${res.status}`);
      text = await res.text();
    }
    let remote = null;
    try { remote = JSON.parse(text); } catch {}
    // Anything unexpected is left exactly as it is, never written over.
    if (remote?.app !== 'math-drills' || remote.format !== 1) throw fail('unreadable', `the gist file ${FILENAME} is not readable Math Drills data, so it was left untouched`);
    return { id, remote };
  }

  // One pass: read, combine, store here, then save to the gist if it is missing anything.
  async function pass() {
    const { id, remote } = await readRemote();
    let meta = await env.meta.get();
    if (meta?.gist !== id) meta = { gist: id };
    const local = env.read();
    // `next` took effect only if this device's data was stored with its mark.
    if (meta.next && local.syncMark === meta.next.mark) meta.base = meta.next.base;
    // The last save reached the gist if its id is listed there. If not, the old base still applies.
    if (meta.pending && remote.revs.includes(meta.pending.rev)) meta.base = meta.pending.state;
    delete meta.next;
    delete meta.pending;
    if (env.busy()) return 'busy';

    let merged = local;
    if (remote.data) {
      merged = mergeData(meta.base, local, remote.data, { rejoining: !meta.base && env.joined() === id });
      const mark = `${env.now()}-${Math.random().toString(36).slice(2)}`;
      merged.syncMark = mark;
      await env.meta.set({ ...meta, next: { mark, base: remote.data } });
      // Something may have been answered while that was being stored.
      if (env.busy() || !sameData(env.read(), local)) return 'busy';
      if (!env.write(merged)) throw fail('storage', 'this browser could not store the combined data');
      meta.base = remote.data;
    }
    env.setJoined(id);
    if (remote.data && sameData(merged, remote.data)) {
      await env.meta.set({ gist: id, base: merged });
      return 'synced';
    }
    if (env.now() - lastSave < MIN_SAVE_GAP_MS) {
      await env.meta.set(meta);
      return 'wait';
    }
    const rev = `${env.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await env.meta.set({ ...meta, pending: { rev, state: merged } });
    const content = envelope(merged, [...remote.revs, rev].slice(-200));
    await request('save', `${API}/gists/${id}`, { method: 'PATCH', body: JSON.stringify({ files: { [FILENAME]: { content } } }) });
    lastSave = env.now();
    return 'saved';
  }

  async function run() {
    if (!env.token()) return env.status('local');
    if (running) { again = true; return; }
    if (env.now() < blockedUntil) return schedule(0);
    running = true;
    cancel?.();
    env.status('syncing');
    try {
      const result = await env.lock(pass);
      retries = 0;
      blockedUntil = 0;
      if (result === 'busy') schedule(BUSY_MS);
      else if (result === 'wait') schedule(MIN_SAVE_GAP_MS - (env.now() - lastSave));
      else if (result === 'saved') schedule(VERIFY_MS);
      else env.status('synced');
    } catch (error) {
      if (error.code === 'bad_token') env.status('badtoken');
      else {
        let detail = error.message;
        let wait = RETRY_MS[Math.min(retries++, RETRY_MS.length - 1)];
        if (/rate limit/i.test(detail)) {
          detail = 'GitHub’s limit was reached; your practice is kept on this device and will sync by itself';
          wait = LIMIT_WAIT_MS;
          blockedUntil = env.now() + wait;
        }
        env.status('error', detail);
        schedule(wait);
      }
    } finally {
      running = false;
    }
    if (again) { again = false; schedule(DELAY_MS); }
  }

  return { run, changed: () => { if (env.token()) { if (running) again = true; else schedule(DELAY_MS); } } };
}
