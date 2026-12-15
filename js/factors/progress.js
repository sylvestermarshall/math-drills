// What the user has learnt about each factor pair, kept apart from the 20 × 20 Fact Mastery chart
// but connected to it: a pair whose factors both fit the chart also reads its mastery, and its
// questions are attributed to the chart's own relationships, so nothing is counted twice.
//
// A factor pair is the same relationship whichever target it came from (6 × 26 = 156 only ever
// belongs to 156), so pair performance is stored once, under the pair, while *progress* (what has
// been introduced, which lessons were done) is stored per target number.
import { factorPairs, pairKey, isIdentity, recommend, routesTo, buildLesson, MAX_TARGET, parsePairKey } from './engine.js';
import { famId, relId, inRepo } from '../mastery/families.js';
import { famStatus, localDate, daysBetween } from '../mastery/model.js';

export const FACTOR_CONFIG = {
  recent: 10,
  familiar: { attempts: 4, accuracy: 0.75, days: 2 },
  mastered: { attempts: 6, accuracy: 0.9, days: 2 },
  staleDays: 21,
  maxApplied: 400
};

export const defaultFactorSettings = () => ({ targetsFrom: 'settings', custom: [], batch: 1, pick: 'auto', includePrev: true, showStrategies: true, autoAdvance: false, timer: false });
export const emptyFactorLearn = () => ({ mode: 'learn', settings: defaultFactorSettings(), targets: {}, pairs: {}, applied: [], active: null });

export function normaliseFactorSettings(s = {}) {
  const d = defaultFactorSettings();
  const out = { ...d, ...s };
  out.targetsFrom = out.targetsFrom === 'custom' ? 'custom' : 'settings';
  out.custom = [...new Set((Array.isArray(out.custom) ? out.custom : []).filter(n => Number.isInteger(n) && n >= 1 && n <= MAX_TARGET))];
  out.batch = [1, 2, 3, 0].includes(out.batch) ? out.batch : 1;
  out.pick = out.pick === 'manual' ? 'manual' : 'auto';
  for (const k of ['includePrev', 'showStrategies', 'autoAdvance', 'timer']) out[k] = Boolean(out[k]);
  return out;
}

// Parses "156, 204 228" into valid targets, or an error message.
export function parseTargets(text) {
  const parts = String(text).split(/[\s,;]+/).filter(Boolean);
  if (!parts.length) return { error: 'Type at least one number, such as 156, 204, 228.', numbers: [] };
  const numbers = parts.map(Number);
  if (!numbers.every(n => Number.isInteger(n) && n >= 1 && n <= MAX_TARGET)) return { error: `Use whole numbers from 1 to ${MAX_TARGET.toLocaleString('en-US')}, separated by commas.`, numbers: [] };
  return { error: '', numbers: [...new Set(numbers)] };
}

// ---------- records ----------

const newPair = () => ({ i: 0, c: 0, as: 0, hn: 0, h: [], d: [], last: null, ls: null, fs: null, dl: [], tm: 0, tn: 0 });

export const targetOf = (fl, n) => (fl.targets[n] ||= { introduced: [], current: [], lessons: {}, seeds: [], opened: null, last: null });

// An answer about a pair. Only unassisted first answers are independent evidence.
export function recordPair(fl, { a, b, ok, ms, assisted = false, hinted = false, id }, today = localDate()) {
  if (id) {
    if (fl.applied.includes(id)) return false;
    fl.applied.push(id);
    if (fl.applied.length > FACTOR_CONFIG.maxApplied) fl.applied.splice(0, fl.applied.length - FACTOR_CONFIG.maxApplied);
  }
  const r = (fl.pairs[pairKey(a, b)] ||= newPair());
  r.last = today;
  if (hinted) r.hn++;
  if (assisted || hinted) {
    r.as++;
    return true;
  }
  r.i++;
  if (ok) r.c++;
  r.h.push(ok ? 1 : 0);
  if (r.h.length > FACTOR_CONFIG.recent) r.h.shift();
  if (!r.d.includes(today)) r.d.push(today);
  if (r.d.length > 12) r.d.shift();
  if (Number.isFinite(ms) && ms !== null) {
    r.tm += ms;
    r.tn++;
  }
  if (ok) {
    // A delayed recall is a correct answer on a later day than the first success.
    if (r.fs && daysBetween(r.fs, today) > 0) r.dl.push(1);
    if (!r.fs) r.fs = today;
    r.ls = today;
  } else if (r.fs) {
    r.dl.push(0);
  }
  if (r.dl.length > 5) r.dl.shift();
  return true;
}

// ---------- status ----------

const LEVEL_RANK = { unintroduced: 0, introduced: 1, learning: 2, revision: 2, familiar: 3, mastered: 4 };

// Status of one pair for one target. `introduced` is the target's set of introduced pair keys.
export function pairStatus(fl, m, pair, introduced = [], today = localDate()) {
  const key = pairKey(...pair);
  const r = fl.pairs[key];
  const [lo, hi] = pair;
  const evidence = { own: null, chart: null };
  let status = introduced.includes(key) ? 'introduced' : 'unintroduced';
  let accuracy = null;
  if (r && (r.i || r.as)) {
    const recent = r.h;
    accuracy = recent.length ? recent.reduce((s, v) => s + v, 0) / recent.length : null;
    evidence.own = { attempts: r.i, accuracy, assisted: r.as, hints: r.hn, last: r.last, days: r.d.length };
    const F = FACTOR_CONFIG;
    status = 'learning';
    if (r.i >= F.familiar.attempts && r.d.length >= F.familiar.days && accuracy >= F.familiar.accuracy && recent.at(-1) === 1) status = 'familiar';
    if (r.i >= F.mastered.attempts && accuracy >= F.mastered.accuracy && r.d.length >= F.mastered.days && r.dl.at(-1) === 1) status = 'mastered';
    if (r.i >= F.familiar.attempts && recent.at(-1) === 0) status = 'revision';
    if (['familiar', 'mastered'].includes(status) && r.last && daysBetween(r.last, today) > F.staleDays) status = 'revision';
    if (!r.i && r.as) status = 'introduced';
  }
  if (inRepo(lo, hi)) {
    const level = famStatus(m, famId(lo, hi), today).level;
    evidence.chart = level;
    const fromChart = { mastered: 'mastered', familiar: 'familiar', developing: 'learning', weak: 'learning' }[level];
    if (fromChart && LEVEL_RANK[fromChart] > LEVEL_RANK[status] && status !== 'revision') status = fromChart;
  }
  return { key, status, evidence, practised: Boolean(evidence.own || (evidence.chart && evidence.chart !== 'none')) };
}

export const isSolid = status => status === 'familiar' || status === 'mastered';

// ---------- overview ----------

const GROUP_LABEL = { obvious: 'Obvious', starting: 'Starting point', learning: 'Learning', revision: 'Needs revision', familiar: 'Familiar', mastered: 'Mastered', upcoming: 'Not yet introduced' };

export function overview(fl, m, n, today = localDate()) {
  const t = targetOf(fl, n);
  const pairs = factorPairs(n).map(pair => {
    const key = pairKey(...pair);
    const s = pairStatus(fl, m, pair, [...t.introduced, ...t.current], today);
    const identity = isIdentity(pair);
    let group;
    let label;
    if (identity && s.status !== 'revision') [group, label] = ['familiar', 'obvious'];
    else if (isSolid(s.status)) [group, label] = ['familiar', s.status];
    else if (s.status === 'revision') [group, label] = ['learning', 'revision'];
    else if (t.current.includes(key) || ['learning', 'introduced'].includes(s.status)) [group, label] = ['learning', t.seeds.includes(key) && !s.practised ? 'starting' : 'learning'];
    else [group, label] = ['upcoming', 'upcoming'];
    return { pair, key, status: s.status, group, label, text: GROUP_LABEL[label], practised: s.practised, evidence: s.evidence, current: t.current.includes(key), seed: t.seeds.includes(key) };
  });
  const by = g => pairs.filter(p => p.group === g);
  return { n, pairs, familiar: by('familiar'), learning: by('learning'), upcoming: by('upcoming'), counts: { total: pairs.length, familiar: by('familiar').length }, target: t };
}

// Pairs with evidence, best first: the starting points a lesson can build on.
export function anchorsOf(ov) {
  const rank = p => (isSolid(p.status) ? 0 : p.practised ? 1 : 2);
  return ov.pairs
    .filter(p => p.group !== 'upcoming' && !(isIdentity(p.pair) && ov.pairs.length > 1 && !p.evidence.own))
    .sort((a, b) => rank(a) - rank(b) || a.pair[1] - b.pair[1])
    .map(p => ({ pair: p.pair, known: isSolid(p.status) }));
}

// The best pair to learn next, with its route; null when nothing is left.
export function nextPair(fl, m, n, today = localDate()) {
  const ov = overview(fl, m, n, today);
  const remaining = ov.upcoming.map(p => p.pair);
  if (!remaining.length) return null;
  const anchors = anchorsOf(ov);
  const hit = recommend(n, remaining, anchors);
  if (hit) return { ...hit, overview: ov };
  return null;
}

export function lessonFor(fl, m, n, pair, strategy, today = localDate()) {
  const ov = overview(fl, m, n, today);
  const anchors = anchorsOf(ov);
  const routes = routesTo(n, pair, anchors);
  const route = (strategy && routes.find(r => r.strategy === strategy)) || routes[0];
  return route ? { lesson: buildLesson(n, pair, route, anchors), alternatives: routes.map(r => r.strategy) } : null;
}

// ---------- introducing a target ----------

// The pair(s) a target's settings come from, e.g. table 12 × multiplier 13 for 156.
export function seedPairs(n, fromFacts = []) {
  const keys = new Set(factorPairs(n).map(p => pairKey(...p)));
  return [...new Set(fromFacts.map(f => pairKey(f.table, f.multiplier)))].filter(k => keys.has(k));
}

// Opens a target the first time: the identity pair is introduced (it needs no teaching) and so is the
// pair the user's own settings came from. Nothing is marked as known.
export function openTarget(fl, m, n, seeds = []) {
  const t = targetOf(fl, n);
  const pairs = factorPairs(n);
  const identity = pairKey(...pairs[0]);
  if (!t.opened) {
    t.opened = localDate();
    t.introduced = [identity];
    let chosen = seeds.filter(k => k !== identity);
    if (!chosen.length && pairs.length > 1) {
      // No pair came from the settings: start from the one the chart knows best, else the smallest numbers.
      const scored = pairs.slice(1).map(pair => ({ pair, key: pairKey(...pair), rank: LEVEL_RANK[pairStatus(fl, m, pair).status] }));
      scored.sort((a, b) => b.rank - a.rank || a.pair[1] - b.pair[1]);
      chosen = [scored[0].key];
    }
    t.seeds = chosen;
    for (const k of chosen) if (!t.introduced.includes(k)) t.introduced.push(k);
  } else if (seeds.length) {
    for (const k of seeds) if (!t.seeds.includes(k) && !t.introduced.includes(k) && !isIdentity(parsePairKey(k))) t.seeds.push(k);
  }
  return t;
}

export function introducePairs(fl, n, keys) {
  const t = targetOf(fl, n);
  for (const k of keys) {
    if (!t.introduced.includes(k)) t.introduced.push(k);
    if (!t.current.includes(k)) t.current.push(k);
  }
  t.last = localDate();
}

export function retirePair(fl, n, key) {
  const t = targetOf(fl, n);
  t.current = t.current.filter(k => k !== key);
}

export function markLesson(fl, n, key, strategy) {
  const t = targetOf(fl, n);
  const list = (t.lessons[key] ||= []);
  if (!list.includes(strategy)) list.push(strategy);
}

// ---------- attribution of questions ----------

// Questions that live inside the chart are attributed to the chart's own relationships, so Fact Mastery and Smart
// Practice see them. Everything else is recorded against the factor pair only.
export function attribute(q) {
  if (q.fp && q.relKind) {
    const [type, a, b] = q.relKind;
    if (inRepo(a, b)) q.rel = relId(type, a, b);
  }
  if (q.fp && q.suppFactor && inRepo(q.fp.a, q.fp.b)) q.supp = { skill: 'factors', fam: famId(q.fp.a, q.fp.b) };
  q.key = JSON.stringify([q.format, q.prompt, q.answer, q.options || '']);
  return q;
}

// Called for the first answer to a question. Returns true if anything was recorded.
export function noteFactorAnswer(fl, { q, ok, ms, assisted, id, missed, hinted }) {
  if (q.fp) return recordPair(fl, { ...q.fp, ok, ms, assisted, hinted, id: id && `${id}:p` });
  if (q.fps?.length) {
    let any = false;
    q.fps.forEach(({ a, b }, i) => {
      let pairOk = ok;
      if (!ok) {
        if (!missed) return;
        pairOk = !(missed.includes(a) || missed.includes(b));
      }
      any = recordPair(fl, { a, b, ok: pairOk, ms: null, assisted, id: id && `${id}:s${i}` }) || any;
    });
    return any;
  }
  return false;
}

// Distinct numbers a list of pairs shows.
export const factorsOfPairs = pairs => [...new Set(pairs.flat())].sort((a, b) => a - b);
