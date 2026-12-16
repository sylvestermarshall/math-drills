// Combines this device's data with the copy in the gist. Three copies are compared: `base` (what both
// sides last agreed on), `local` and `remote`. Practice history is only ever added to, so a stale,
// blank or half-written copy can never remove it. Settings follow whichever side changed them.
import { RECENT, TIMES } from '../stats.js';
import { MASTERY } from '../mastery/config.js';
import { CONCEPT_CONFIG } from '../concepts/config.js';

// Bookkeeping that differs between devices without being a change.
const IGNORED = ['changedAt', 'syncMark'];
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a).filter(k => a[k] !== undefined);
  return keys.length === Object.keys(b).filter(k => b[k] !== undefined).length && keys.every(k => same(a[k], b[k]));
}
export const sameData = (a, b) => Boolean(a && b) && same(strip(a), strip(b));
const strip = d => Object.fromEntries(Object.entries(d).filter(([k]) => !IGNORED.includes(k)));

// Both copies match each other and nothing is new. (Matching copies that both differ from the base are
// two devices that each recorded the same thing, and both count.) With no base at all, matching copies
// are taken to be the same events.
const unchanged = (b, l, r, c) => same(l, r) && (c.first || same(l, b));

// ---- Rules. Each is (base, local, remote, context) -> merged value.

// Settings and other choices: the side that changed wins, the newer one if both did. Deleting is a change.
function choice(b, l, r, c) {
  if (same(l, r)) return l;
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  if (isObject(l) && isObject(r)) return keys(b, l, r, k => choice(b?.[k], l[k], r[k], c));
  return c.localNewer ? l : r;
}
// Replaced as a whole (an unfinished session, a revision schedule): never mixes two versions.
const whole = (b, l, r, c) => (same(l, r) ? l : same(l, b) ? r : same(r, b) ? l : c.localNewer ? l : r);

function keys(b, l, r, pick) {
  const out = {};
  for (const k of new Set([...Object.keys(r || {}), ...Object.keys(l || {})])) {
    const v = pick(k);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

// A running total: what each side added since they last agreed is added together.
function counter(b, l = 0, r = 0, c) {
  if (b === undefined && c.rejoining) return Math.max(l, r);
  const from = b || 0;
  return from + Math.max(0, l - from) + Math.max(0, r - from);
}
const extreme = pick => (b, l, r) => (l == null ? r : r == null ? l : pick(l, r));
const highest = extreme((l, r) => (l > r ? l : r));
const lowest = extreme((l, r) => (l < r ? l : r));

// The entries of `list` that are not in `from`, counting repeats.
function extra(from, list) {
  const left = new Map();
  for (const v of from) left.set(JSON.stringify(v), (left.get(JSON.stringify(v)) || 0) + 1);
  return list.filter(v => {
    const k = JSON.stringify(v);
    if (!left.get(k)) return true;
    left.set(k, left.get(k) - 1);
    return false;
  });
}
// A growing list kept to its newest `cap` entries: both sides' new entries are kept. `time` is given
// when entries carry their own time, which also means identical new entries are the same event.
const log = (cap, time) => (b, l = [], r = [], c) => {
  if (unchanged(b, l, r, c)) return l;
  let out;
  if (!b && c.rejoining) out = l.length >= r.length ? l : r;
  else {
    const base = b || [];
    const theirs = extra(base, r);
    const mine = extra(base, l);
    out = [...base, ...theirs, ...(time ? extra(theirs, mine) : mine)];
  }
  if (time) out = [...out].sort((x, y) => time(x) - time(y));
  return out.slice(-cap);
};
// A list of distinct things that is only ever added to.
const set = (cap = Infinity, sort = false) => (b, l = [], r = []) => {
  if (same(l, r)) return l;
  const seen = new Map([...r, ...l].map(v => [JSON.stringify(v), v]));
  const out = [...seen.values()];
  if (sort) out.sort();
  return out.slice(-cap);
};

// Fields with their own rule; any other field is a choice. `newer` names the fields that describe the
// latest answer, and are taken together from whichever side answered last.
const record = (fields, { newer = [], stamp } = {}) => (b, l, r, c) => {
  if (l === undefined) return r;
  if (r === undefined) return l;
  if (unchanged(b, l, r, c)) return l;
  const localLater = stamp && stamp(l) !== stamp(r) ? stamp(l) > stamp(r) : c.localNewer;
  return keys(b, l, r, k => {
    if (fields[k]) return fields[k](b?.[k], l[k], r[k], c);
    if (newer.includes(k)) return whole(b?.[k], l[k], r[k], { ...c, localNewer: localLater });
    return choice(b?.[k], l[k], r[k], c);
  });
};
// Entries of a map are never removed.
const map = item => (b, l, r, c) => keys(b, l, r, k => (l?.[k] === undefined ? r[k] : r?.[k] === undefined ? l[k] : item(b?.[k], l[k], r[k], c)));
const counters = (...names) => Object.fromEntries(names.map(n => [n, counter]));

// ---- The shape of the saved data.

const exerciseStat = record({
  ...counters('attempts', 'correct', 'skipped', 'revealed', 'falseMisses', 'answeredRight', 'rightMs', 'answeredWrong', 'wrongMs'),
  fastest: lowest, lastDate: highest, times: log(TIMES), recent: log(RECENT, e => e[0])
}, { newer: ['last', 'streak'], stamp: s => s.lastDate || '' });

const relation = record({
  ...counters('n', 'c', 'w', 'as', 'tm', 'tn', 's'),
  bs: highest, f: lowest, l: highest,
  h: log(MASTERY.history, e => e[0]), t: log(MASTERY.timesKept), dl: log(MASTERY.delayedKept), d: set(MASTERY.daysKept, true)
}, { newer: ['st', 'ls', 'r'], stamp: r => r.l || '' });

const mastery = record({
  rels: map(relation),
  supp: map(record({ n: counter, c: counter, last: highest })),
  applied: set(400),
  poolSeq: highest,
  history: set(30),
  study: whole,
  migrated: highest
});

const answersByAngle = map((b, l, r, c) => [counter(b?.[0], l[0], r[0], c), counter(b?.[1], l[1], r[1], c)]);
const concept = record({
  ...counters('n', 'c', 'w', 'as', 'dl', 'lapses'),
  pk: highest, lv: highest, sk: highest, gd: highest, dd: highest, last: highest,
  h: log(CONCEPT_CONFIG.recentWindow), days: set(Infinity, true), okDays: set(Infinity, true), qo: set(), ao: set(), an: answersByAngle
}, { newer: ['streak', 'stage', 'due', 'sd', 'ld', 'rev', 'la'], stamp: r => r.last || '' });

const topic = record({
  concepts: map(concept),
  questions: map(record(counters('n', 'c', 'w'), { newer: ['last', 'ok', 'ts'], stamp: q => q.ts || 0 })),
  applied: set(CONCEPT_CONFIG.maxApplied),
  history: set(CONCEPT_CONFIG.maxHistory),
  session: whole
});

const pair = record({
  ...counters('i', 'c', 'as', 'hn', 'tm', 'tn'),
  last: highest, ls: highest, fs: lowest, h: log(10), dl: log(5), d: set(12, true)
});
const target = record({ introduced: set(), current: set(), seeds: set(), opened: lowest, last: highest });
const factorLearn = record({ targets: map(target), pairs: map(pair), applied: set(400), active: whole });

function sessions(b, l = [], r = []) {
  const byId = new Map(r.map(s => [s.id, s]));
  for (const s of l) byId.set(s.id, { ...byId.get(s.id), ...s });
  const out = [...byId.values()].sort((x, y) => String(x.date).localeCompare(String(y.date)));
  // The same rule as when a session is saved: only the last 30 keep their missed questions.
  return out.map((s, i) => {
    if (i >= out.length - 30 || !s.missed) return s;
    const { missed, ...rest } = s;
    return rest;
  });
}
const missedQuestions = (b, l = [], r = []) => [...new Map([...r, ...l].map(q => [q.key, q])).values()];

const whole_data = record({
  sessions,
  incorrect: map(missedQuestions),
  facts: map(record({ streak: whole, exercises: map(exerciseStat) })),
  factsImported: highest,
  mastery,
  factorLearn,
  concepts: record({ topics: map(topic) })
});

// base: what both sides last agreed on, or undefined the first time.
// rejoining: this device has synced before but lost the base, so totals must not be added again.
export function mergeData(base, local, remote, { rejoining = false } = {}) {
  // The first time, the gist is the established copy, so its settings win over this device's.
  const localNewer = Boolean(base) && (local.changedAt || 0) >= (remote.changedAt || 0);
  const out = whole_data(base, strip(local), strip(remote), { localNewer, rejoining, first: !base });
  out.changedAt = Math.max(local.changedAt || 0, remote.changedAt || 0);
  return out;
}
