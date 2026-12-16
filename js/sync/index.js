// Browser side of sync: stores the key, decides when it is safe to sync, and draws the Sync page.
import { data, save, replaceData, onSave, storageAvailable } from '../storage.js';
import { app, $, esc, heading } from '../ui.js';
import { sessionActive } from '../practice.js';
import { createSync, FILENAME } from './engine.js';

// Math Drills' own keys. It never reads a key or gist belonging to another app.
const TOKEN = 'math-drills-gh-token';
const GIST = 'math-drills-gist-id';
const JOINED = 'math-drills-sync-joined';

const get = key => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const set = (key, value) => { try { value ? localStorage.setItem(key, value) : localStorage.removeItem(key); } catch {} };

// The last agreed copy is as large as the data itself, so it lives in IndexedDB.
let db = null;
const open = () => (db ||= new Promise((resolve, reject) => {
  const req = indexedDB.open('math-drills-sync', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('kv');
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => { db = null; reject(req.error); };
}));
const transaction = async (mode, work) => {
  const tx = (await open()).transaction('kv', mode);
  const req = work(tx.objectStore('kv'));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
};

// Changing data under a question or a half-filled form would lose it, so syncing waits.
export const busy = () => sessionActive()
  || Boolean(document.querySelector('dialog[open]'))
  || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)
  || /^#(factors|settings|focus\/learn|learn\/[^/]+\/(session|lesson))/.test(location.hash);

let mode = 'syncing';
let detail = '';
const LABELS = { local: 'Stored on this device · set up sync', syncing: 'Syncing…', synced: 'Synced across your devices', badtoken: 'Sync key not working · tap to fix', error: 'Not synced · tap for details' };

function draw() {
  const status = $('#sync-status');
  status.textContent = LABELS[mode];
  const bad = mode === 'badtoken' || mode === 'error';
  $('#sync-warning').hidden = !bad;
  $('#sync-warning').textContent = bad ? (mode === 'badtoken' ? 'Sync key not working' : 'Not synced') : '';
  const line = $('#sync-line');
  if (line) line.textContent = mode === 'local' ? 'Sync is off on this device.' : mode === 'error' ? `Not synced: ${detail}. It retries by itself.` : LABELS[mode];
}

const engine = createSync({
  fetch: (...args) => fetch(...args),
  token: () => (storageAvailable ? get(TOKEN) : ''),
  gistId: () => get(GIST),
  setGistId: id => set(GIST, id),
  joined: () => get(JOINED),
  setJoined: id => set(JOINED, id),
  read: () => JSON.parse(JSON.stringify(data)),
  write: next => {
    // A copy of this device's data from before its first sync, in case it is ever wanted.
    if (!get(JOINED)) transaction('readwrite', s => s.put(JSON.stringify(data), 'before-sync')).catch(() => {});
    const before = JSON.stringify({ ...data, changedAt: 0, syncMark: 0 });
    if (!replaceData(next)) return false;
    // Redraw only when something actually changed.
    if (JSON.stringify({ ...data, changedAt: 0, syncMark: 0 }) !== before) redraw();
    return true;
  },
  busy,
  meta: { get: () => transaction('readonly', s => s.get('meta')), set: value => transaction('readwrite', s => s.put(value, 'meta')) },
  status: (next, why = '') => { mode = next; detail = why; draw(); },
  now: () => Date.now(),
  timer: (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
  lock: fn => (navigator.locks ? navigator.locks.request('math-drills-sync', fn) : fn())
});

function redraw() {
  document.documentElement.dataset.theme = data.theme;
  const y = window.scrollY;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  window.scrollTo(0, y);
}

export function syncPage() {
  const on = Boolean(get(TOKEN));
  app.innerHTML = `${heading('SYNC', 'Practise anywhere.', 'Your progress syncs between your devices through a private gist on your GitHub account, used only by Math Drills.')}
    <section class="panel"><p id="sync-line" role="status"></p>
      <form id="sync-form" novalidate>
        <p class="muted">Create a GitHub token with only the “gist” permission and paste it here, once on each device.</p>
        <p><a class="text-link" href="https://github.com/settings/tokens/new?scopes=gist&description=Math%20Drills%20sync" target="_blank" rel="noopener">Create a gist-only token on GitHub</a></p>
        <label>Sync key<input name="token" type="password" autocomplete="off" placeholder="${on ? 'Saved on this device' : 'ghp_…'}"></label>
        <div class="actions"><button class="primary" type="submit">Save key</button>${on ? '<button type="button" id="sync-now">Sync now</button><button type="button" id="sync-off">Remove key</button>' : ''}</div>
      </form>
      <p class="muted">The key stays in this browser. The data is in a file called ${esc(FILENAME)}; GitHub keeps its earlier versions under “Revisions”.</p></section>`;
  draw();
  $('#sync-form').onsubmit = e => {
    e.preventDefault();
    const input = e.target.elements.token;
    const token = input.value.trim();
    if (!token) return;
    set(TOKEN, token);
    input.blur();
    syncPage();
    engine.run();
  };
  $('#sync-now')?.addEventListener('click', () => engine.run());
  $('#sync-off')?.addEventListener('click', () => { set(TOKEN, ''); engine.run(); syncPage(); });
}

export function startSync() {
  onSave(() => engine.changed());
  window.addEventListener('online', () => engine.run());
  window.addEventListener('hashchange', () => engine.changed());
  document.addEventListener('visibilitychange', () => engine.run());
  // Another tab saved: take its data, so this one does not save an older copy over it.
  window.addEventListener('storage', e => { if (e.key === 'math-drills-v1' && e.newValue && !busy()) { replaceData(JSON.parse(e.newValue), false); redraw(); } });
  draw();
  engine.run();
}
