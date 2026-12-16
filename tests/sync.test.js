import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeData, sameData } from '../js/sync/merge.js';
import { createSync, FILENAME } from '../js/sync/engine.js';
import { emptyMastery, recordAttempt, localDate } from '../js/mastery/model.js';
import { emptyFactorLearn, recordPair } from '../js/factors/progress.js';
import { emptyConcepts } from '../js/concepts/progress.js';
import { applyAttempt } from '../js/stats.js';

const clone = v => JSON.parse(JSON.stringify(v));
const blank = () => ({ version: 1, settings: {}, sessions: [], incorrect: {}, theme: 'light', lastSkill: 'multiplication', selections: {}, facts: {}, factsImported: true, mastery: emptyMastery(), factorLearn: emptyFactorLearn(), concepts: emptyConcepts() });
let ids = 0;
function answer(d, ok = true, at = Date.now() + ++ids * 1000) {
  applyAttempt(d.facts, { factId: 'mul:7x8', skill: 'multiplication', prompt: '7 × 8 = ?', correct: ok, answered: true, ms: 1000 + ids, at: new Date(at).toISOString() });
  recordAttempt(d.mastery, { id: `a${++ids}`, rel: 'M:7x8', ok, ms: 1000 }, at);
  recordPair(d.factorLearn, { a: 7, b: 8, ok, ms: 900, id: `p${ids}` });
  d.sessions.push({ id: ids, date: new Date(at).toISOString(), best: 1, duration: 5 });
  d.changedAt = at;
}
const attempts = d => d.facts['mul:7x8']?.exercises.multiplication.attempts || 0;
const totals = (d, n) => {
  assert.equal(attempts(d), n);
  assert.equal(d.mastery.rels['M:7x8'].n, n);
  assert.equal(d.factorLearn.pairs['7x8'].i, n);
  assert.equal(d.sessions.length, n);
};

test('first sync adds two separately practised devices together', () => {
  const a = blank(), b = blank();
  answer(a); answer(a); answer(b);
  totals(mergeData(undefined, a, b), 3);
});

test('after a common copy only new answers are added', () => {
  const base = blank();
  answer(base); answer(base);
  const a = clone(base), b = clone(base);
  answer(a); answer(b); answer(b);
  const merged = mergeData(base, a, b);
  totals(merged, 5);
  assert.equal(merged.facts['mul:7x8'].exercises.multiplication.times.length, 5);
  assert.equal(merged.mastery.rels['M:7x8'].h.length, 5);
  assert.ok(sameData(mergeData(merged, merged, merged), merged));
});

test('a blank or stale copy cannot remove history', () => {
  const base = blank();
  answer(base); answer(base);
  totals(mergeData(base, blank(), base), 2);
  totals(mergeData(base, base, blank()), 2);
});

test('a lost common copy does not double the totals', () => {
  const a = blank();
  answer(a); answer(a);
  const b = clone(a);
  answer(b);
  totals(mergeData(undefined, a, b, { rejoining: true }), 3);
});

test('settings follow the side that changed them, and can be removed', () => {
  const base = { ...blank(), settings: { rules: { review: true } }, changedAt: 1 };
  base.mastery.prefs.fam['f7x8'] = 'exclude';
  const a = clone(base), b = clone(base);
  a.theme = 'dark'; a.changedAt = 2;
  delete b.mastery.prefs.fam['f7x8']; b.changedAt = 3;
  const merged = mergeData(base, a, b);
  assert.equal(merged.theme, 'dark');
  assert.deepEqual(merged.mastery.prefs.fam, {});
  // A device joining for the first time takes the gist's settings, not its own defaults.
  assert.equal(mergeData(undefined, { ...blank(), changedAt: 99 }, a).theme, 'dark');
});

// A pretend GitHub holding gists, shared by the pretend devices.
function github() {
  const gists = { other: { id: 'other', created_at: '2020', files: { 'time-tracker.json': { content: 'keep me' } } } };
  const hub = { gists, offline: false, afterRead: null };
  const reply = (body, status = 200) => { const copy = clone(body); return { ok: status < 300, status, json: async () => copy }; };
  hub.fetch = async (url, { method = 'GET', body } = {}) => {
    if (hub.offline) throw new Error('offline');
    const id = /gists\/(\w+)/.exec(url)?.[1];
    if (method === 'POST') { gists.math = { id: 'math', created_at: '2026', ...JSON.parse(body) }; return reply(gists.math, 201); }
    if (method === 'PATCH') { assert.equal(id, 'math'); Object.assign(gists[id].files, JSON.parse(body).files); return reply(gists[id]); }
    if (!id) return reply(Object.values(gists));
    const res = reply(gists[id]);
    const hook = hub.afterRead;
    hub.afterRead = null;
    if (hook) await hook();
    return res;
  };
  hub.data = () => JSON.parse(gists.math.files[FILENAME].content).data;
  return hub;
}

function device(hub) {
  const d = { data: blank(), meta: undefined, gist: '', joined: '', clock: 1e6, state: '' };
  d.sync = createSync({
    fetch: hub.fetch, token: () => 't', gistId: () => d.gist, setGistId: v => (d.gist = v), joined: () => d.joined, setJoined: v => (d.joined = v),
    read: () => clone(d.data), write: v => ((d.data = clone(v)), true), busy: () => false,
    meta: { get: async () => d.meta && clone(d.meta), set: async v => { d.meta = clone(v); } },
    status: s => (d.state = s), now: () => d.clock, timer: () => () => {}, lock: fn => fn()
  });
  // Far enough apart that the one-save-a-minute limit does not apply.
  d.run = async () => { d.clock += 120000; await d.sync.run(); };
  return d;
}

test('two devices share a gist of their own', async () => {
  const hub = github(), laptop = device(hub), phone = device(hub);
  answer(laptop.data);
  await laptop.run();
  await phone.run();
  totals(phone.data, 1);
  answer(phone.data); answer(laptop.data);
  await phone.run(); await laptop.run(); await phone.run();
  totals(laptop.data, 3); totals(phone.data, 3); totals(hub.data(), 3);
  await laptop.run(); await laptop.run();
  totals(hub.data(), 3);
  assert.equal(laptop.state, 'synced');
  assert.equal(hub.gists.other.files['time-tracker.json'].content, 'keep me');
});

test('answers overwritten by a simultaneous save are restored', async () => {
  const hub = github(), laptop = device(hub), phone = device(hub);
  await laptop.run(); await phone.run();
  answer(laptop.data); answer(phone.data);
  // The laptop saves between the phone reading and the phone saving.
  hub.afterRead = () => laptop.run();
  await phone.run();
  assert.equal(attempts(hub.data()), 1);
  await laptop.run(); await phone.run(); await laptop.run();
  totals(hub.data(), 2); totals(laptop.data, 2); totals(phone.data, 2);
});

test('offline practice is kept and sent later, without doubling', async () => {
  const hub = github(), laptop = device(hub);
  answer(laptop.data);
  await laptop.run();
  answer(laptop.data);
  hub.offline = true;
  await laptop.run();
  assert.equal(laptop.state, 'error');
  hub.offline = false;
  await laptop.run(); await laptop.run();
  totals(hub.data(), 2); totals(laptop.data, 2);
});

test('an unreadable gist file is never written over', async () => {
  const hub = github(), laptop = device(hub);
  await laptop.run();
  hub.gists.math.files[FILENAME].content = '{"half';
  answer(laptop.data);
  await laptop.run();
  assert.equal(laptop.state, 'error');
  assert.equal(hub.gists.math.files[FILENAME].content, '{"half');
});

test('interleaved answers are not repeated while a save waits its turn', async () => {
  const hub = github(), laptop = device(hub), phone = device(hub);
  await laptop.run(); await phone.run();
  const at = Date.now();
  answer(laptop.data, true, at); answer(laptop.data, true, at + 2000); answer(laptop.data, true, at + 4000);
  answer(phone.data, true, at + 1000); answer(phone.data, false, at + 3000);
  await phone.run();
  // The laptop combines, but has saved too recently to save again, so it passes over the data repeatedly.
  await laptop.sync.run();
  answer(laptop.data);
  await laptop.run();
  await laptop.sync.run(); await laptop.sync.run(); await laptop.sync.run();
  await laptop.run(); await phone.run(); await laptop.run(); await phone.run();
  for (const d of [laptop.data, phone.data, hub.data()]) {
    totals(d, 6);
    const stat = d.facts['mul:7x8'].exercises.multiplication;
    assert.equal(stat.recent.length, 6);
    assert.equal(stat.times.length, 5);
    assert.equal(d.mastery.rels['M:7x8'].h.length, 6);
    assert.equal(d.mastery.rels['M:7x8'].t.length, 5);
    assert.equal(d.factorLearn.pairs['7x8'].h.length, 6);
    assert.equal(d.mastery.applied.length, 6);
  }
});
