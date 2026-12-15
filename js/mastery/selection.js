// Smart Practice: choose which relationships to ask. Pure given the mastery state, the settings, a clock and a random source.
import { SMART, smartDefaults, MASTERY as C } from './config.js';
import { famRels, parseRel, parseFam, famId, TYPES, relPrompt } from './families.js';
import { relStatus, famStatus, localDate, speedOf } from './model.js';
import { prefOf, isExcluded, famExcluded, ensureDay, inFocus, poolState } from './prefs.js';
import { buildQuestion } from '../generators.js';
import { makeFact } from '../facts.js';
import { shuffle as plainShuffle } from '../math.js';

const SKILL_OF_TYPE = { M: 'multiplication', D: 'division', F: 'pairs', G: 'pairs' };
const ORDER = ['weak', 'developing', 'revision', 'new', 'maintain'];

export const normaliseSmart = saved => {
  const base = smartDefaults();
  const s = { ...base, ...(saved || {}), exercises: { ...base.exercises, ...(saved?.exercises || {}) } };
  s.length = Number.isInteger(s.length) && s.length >= 1 && s.length <= 200 ? s.length : base.length;
  s.newPerDay = Number.isInteger(s.newPerDay) && s.newPerDay >= 0 && s.newPerDay <= 50 ? s.newPerDay : base.newPerDay;
  return s;
};

function shuffleWith(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Which queued families would be introduced now, and why or why not.
export function introduction(m, settings, today) {
  ensureDay(m, today);
  const queued = Object.entries(m.pool).filter(([fam, e]) => e.st === 'queued' && !famExcluded(m, fam)).sort((x, y) => x[1].seq - y[1].seq).map(([fam]) => fam);
  const active = Object.entries(m.pool).filter(([, e]) => e.st === 'active').map(([fam]) => fam);
  const remaining = Math.max(0, settings.newPerDay - m.intro.fams.length);
  let reason = null;
  if (!queued.length) reason = 'nothing queued';
  else if (settings.newPerDay === 0) reason = 'limit is zero';
  else if (!remaining) reason = 'daily limit reached';
  else if (settings.auto) {
    const statuses = active.map(fam => famStatus(m, fam, today));
    const unstable = statuses.filter(s => s.level === 'weak' || s.level === 'developing').length;
    const overdue = Object.entries(m.rels).filter(([id, r]) => !isExcluded(m, id) && relStatus(r, id[0], today).due).length;
    if (unstable >= SMART.maxUnstable) reason = 'still strengthening current facts';
    else if (overdue >= SMART.maxOverdue) reason = 'revision backlog';
    else if (statuses.some(s => s.level === 'none')) reason = 'a fact has not been practised yet';
  }
  return { introduce: reason ? [] : queued.slice(0, remaining), reason, queued: queued.length, remaining };
}

function candidates(m, settings, today, rng, extraFams) {
  const fams = [...Object.entries(m.pool).filter(([, e]) => e.st === 'active').map(([fam]) => fam), ...extraFams];
  const list = [];
  for (const fam of new Set(fams)) {
    const focused = inFocus(m, fam);
    for (const rel of famRels(fam)) {
      const type = rel[0];
      if (!settings.exercises[SKILL_OF_TYPE[type]] || isExcluded(m, rel)) continue;
      const pref = prefOf(m, rel);
      const status = relStatus(m.rels[rel], type, today);
      let cat;
      if (pref === 'normal') cat = 'regular';
      else if (status.level === 'none') cat = 'new';
      else if (status.level === 'weak') cat = 'weak';
      else if (status.level === 'developing') cat = 'developing';
      else if (settings.spaced && status.due) cat = 'revision';
      else cat = 'maintain';
      // Occasional facts appear when due for revision, or now and then.
      if (pref === 'occasional' && cat !== 'revision' && rng() > SMART.occasionalChance) continue;
      const score = status.score ?? 0;
      const slow = status.median !== null && status.median > speedOf(type).comfortable ? 10 : 0;
      let priority = { weak: 130 - score, developing: 100 - score, new: 60, revision: 20 + status.overdue * 3 + (100 - score) / 2, regular: 50, maintain: 10 + (100 - score) / 5 }[cat];
      if (pref !== 'normal') priority += (status.wrongRecently || 0) * 4 + slow;
      if (pref === 'focus') priority += 30;
      if (pref === 'occasional') priority /= 2;
      const focusBoost = settings.focus && focused;
      if (focusBoost) priority += 40;
      priority += rng() * 3;
      list.push({ rel, fam, cat: cat === 'regular' ? 'developing' : cat, priority, focus: Boolean(focusBoost), skill: SKILL_OF_TYPE[type] });
    }
  }
  return list.sort((x, y) => y.priority - x.priority);
}

// Largest-remainder split of n slots by the given shares.
function quotas(n, shares) {
  const raw = Object.entries(shares).map(([k, v]) => [k, v * n]);
  const out = Object.fromEntries(raw.map(([k, v]) => [k, Math.floor(v)]));
  let left = n - Object.values(out).reduce((a, b) => a + b, 0);
  for (const [k] of [...raw].sort((x, y) => (y[1] % 1) - (x[1] % 1))) {
    if (left <= 0) break;
    out[k]++;
    left--;
  }
  return out;
}

// Orders the chosen questions so the same relationship, and the same family (whose answer would be revealed), do not follow each other.
export function arrange(items, rng) {
  const pool = shuffleWith(items, rng);
  const out = [];
  while (pool.length) {
    const recent = out.slice(-3);
    const last = out.at(-1);
    let index = pool.findIndex(it => !recent.some(r => r.rel === it.rel) && (!last || it.fam !== last.fam));
    if (index < 0) index = pool.findIndex(it => !last || it.rel !== last.rel);
    if (index < 0) index = 0;
    out.push(pool.splice(index, 1)[0]);
  }
  return out;
}

export function planSmart(m, rawSettings, { now = Date.now(), rng = Math.random, weakOnly = false } = {}) {
  const settings = normaliseSmart(rawSettings);
  const today = localDate(now);
  if (!Object.keys(m.pool).length) return { error: 'empty', message: 'Choose some facts to learn first.' };
  const intro = introduction(m, settings, today);
  const all = candidates(m, settings, today, rng, intro.introduce);
  if (!all.length) {
    return { error: 'none', message: intro.reason === 'limit is zero' || intro.reason === 'daily limit reached' ? 'Nothing is ready to practise. Raise the new facts per day, or add facts to your learning pool.' : 'No eligible questions. Check your exercise choices and exclusions.' };
  }
  // Recognition exercises add a little variety about the families in play.
  const recognition = ['divisibility', 'factors', 'multiples'].filter(s => settings.exercises[s]);
  const suppSlots = recognition.length ? Math.min(Math.round(settings.length * SMART.recognitionShare * recognition.length), Math.floor(settings.length / 3)) : 0;
  const core = Math.min(settings.length - suppSlots, all.length * SMART.maxRepeats);
  const target = Math.max(1, core);

  const groups = Object.fromEntries(ORDER.map(cat => [cat, all.filter(c => c.cat === cat)]));
  let shares = { ...SMART.shares };
  if (weakOnly) shares = { weak: 0.7, developing: 0.3, new: 0, revision: 0 };
  else if (settings.auto && groups.weak.length >= target * 0.5) shares = { weak: 0.5, developing: 0.25, new: 0.15, revision: 0.1 };
  const q = quotas(target, shares);
  // A large overdue backlog earns extra revision slots, taken from developing and new facts.
  if (settings.spaced && !weakOnly && groups.revision.length >= q.revision * 2 && q.revision) {
    const extra = Math.min(Math.round(target * 0.15), groups.revision.length - q.revision);
    q.revision += extra;
    for (const cat of ['developing', 'new']) {
      const take = Math.min(q[cat], extra);
      q[cat] -= take;
      break;
    }
  }

  const chosen = [];
  const taken = new Set();
  const take = item => {
    chosen.push(item);
    taken.add(item.rel);
  };
  // Focus facts are guaranteed a share of the session.
  if (settings.focus && !weakOnly) {
    const focused = all.filter(c => c.focus).slice(0, Math.ceil(target * SMART.focusShare));
    for (const item of focused) {
      take(item);
      q[item.cat] = Math.max(0, q[item.cat] - 1);
    }
  }
  for (const cat of ORDER) {
    for (const item of groups[cat]) {
      if (!q[cat] || taken.has(item.rel)) continue;
      take(item);
      q[cat]--;
    }
  }
  // Unused slots go to whatever else is eligible, most urgent first.
  for (const item of all) {
    if (chosen.length >= target) break;
    if (!taken.has(item.rel) && !(weakOnly && !['weak', 'developing'].includes(item.cat))) take(item);
  }
  // A small pool repeats its most urgent questions rather than adding unrelated facts.
  const counts = new Map();
  let i = 0;
  while (chosen.length < target && all.length && i < all.length * SMART.maxRepeats) {
    const item = all[i % all.length];
    i++;
    const used = (counts.get(item.rel) || 0) + 1;
    if (used >= SMART.maxRepeats) continue;
    counts.set(item.rel, used);
    chosen.push({ ...item, repeat: true });
  }
  const plan = arrange(chosen.slice(0, target), rng);

  const famsInPlay = [...new Set(all.map(c => c.fam))].sort((x, y) => (famStatus(m, x, today).score ?? -1) - (famStatus(m, y, today).score ?? -1));
  const extra = [];
  for (let k = 0; k < suppSlots && famsInPlay.length; k++) {
    const fam = famsInPlay[k % famsInPlay.length];
    const skill = recognition[k % recognition.length];
    extra.push({ rel: null, fam, cat: 'recognition', skill, priority: 0 });
  }
  const merged = arrange([...plan, ...extra].map(it => ({ ...it, rel: it.rel || `S:${it.skill}:${it.fam}` })), rng);
  return { plan: merged, introduce: intro.introduce, introReason: intro.reason, today, settings };
}

// One relationship as a question, written by the same generators as the exercises.
export function relQuestion(rel) {
  const { type, a, b } = parseRel(rel);
  const fact = makeFact(a, b);
  const q = {
    M: () => buildQuestion('multiplication', fact, { format: 'numeric' }),
    D: () => buildQuestion('division', fact, { format: 'numeric', direction: 'table' }),
    F: () => buildQuestion('pairs', fact, { format: 'blank', missing: 'multiplier' }),
    G: () => buildQuestion('pairs', fact, { format: 'blank', missing: 'table' })
  }[type]();
  return q;
}

export function recognitionQuestion(skill, fam, rng = Math.random) {
  const { lo, hi } = parseFam(fam);
  const fact = rng() < 0.5 ? makeFact(lo, hi) : makeFact(hi, lo);
  return buildQuestion(skill, fact, { format: 'boolean' }, rng() < 0.5);
}

export function materialise(plan, rng = Math.random) {
  return plan.map(item => {
    const q = item.cat === 'recognition' ? recognitionQuestion(item.skill, item.fam, rng) : relQuestion(item.rel);
    return { ...q, cat: item.cat, fam: item.fam };
  });
}

export { relPrompt, plainShuffle, famId, TYPES, poolState, C };
