import test from 'node:test';
import assert from 'node:assert/strict';
import { allFamilies, famId, famCells, famRels, famCore, relPrompt, tableFamilies, parseRel, relId } from '../js/mastery/families.js';
import { emptyMastery, recordAttempt, relStatus, famStatus, cellStatus, localDate, addDays, daysBetween } from '../js/mastery/model.js';
import { setFamPref, setRelPref, restoreFams, restoreRels, isExcluded, prefOf, factExcluded, poolAdd, poolRemove, introduce, ensureDay, excludedList, poolState } from '../js/mastery/prefs.js';
import { planSmart, normaliseSmart, relQuestion, materialise, arrange } from '../js/mastery/selection.js';
import { strategies } from '../js/mastery/strategies.js';
import { migrate, relOfPrompt } from '../js/mastery/migrate.js';
import { buildStudy, normaliseStudy, planStudy } from '../js/mastery/study.js';
import { makeFact, defaultSelection } from '../js/facts.js';
import { skills } from '../js/skills.js';
import { buildQuestion, setExclusionCheck } from '../js/generators.js';

const DAY = 86400000;
const T0 = new Date(2026, 0, 10, 12, 0, 0).getTime();
let counter = 0;
// Answers `rel` on day `day` (0 = T0), `times` times, in the session `session`.
function answer(m, rel, { day = 0, ok = true, ms = 2000, assisted = false, session = `s${day}`, times = 1 } = {}) {
  for (let i = 0; i < times; i++) recordAttempt(m, { id: `a${counter++}`, rel, ok, ms, assisted, session }, T0 + day * DAY + i * 1000);
}
const seeded = () => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

test('the repository has 400 cells and exactly 210 fact families', () => {
  assert.equal(allFamilies().length, 210);
  let cells = 0;
  const seen = new Set();
  for (let a = 1; a <= 20; a++) for (let b = 1; b <= 20; b++) { cells++; seen.add(famId(a, b)); }
  assert.equal(cells, 400);
  assert.equal(seen.size, 210);
  assert.equal(famId(7, 8), famId(8, 7));
  assert.notEqual(famId(6, 12), famId(8, 9)); // same product 72, different families
  assert.equal(7 * 8, 56);
});

test('a family holds eight relationships, a square four, with no duplicates', () => {
  assert.equal(famRels(famId(7, 8)).length, 8);
  assert.equal(famCells(famId(7, 7)).length, 1);
  assert.equal(famRels(famId(7, 7)).length, 4);
  assert.equal(famCore(famId(7, 8)).length, 4);
  assert.equal(famCore(famId(7, 7)).length, 2);
  assert.equal(new Set(famRels(famId(7, 8))).size, 8);
  assert.deepEqual(famRels('f7x8').map(r => relPrompt(r)), ['7 × 8 = ?', '56 ÷ 7 = ?', '7 × ? = 56', '? × 8 = 56', '8 × 7 = ?', '56 ÷ 8 = ?', '8 × ? = 56', '? × 7 = 56']);
  assert.equal(relPrompt('D:7x8', true), '56 ÷ 7 = 8');
  assert.equal(relPrompt('D:8x7', true), '56 ÷ 8 = 7');
  assert.equal(tableFamilies(9, 11, 15).length, 5);
  assert.equal(tableFamilies(2, 1, 20).length, 20);
  assert.equal(tableFamilies(20, 1, 20).length, 20);
});

test('every relationship generates the question it names', () => {
  for (const fam of allFamilies()) {
    for (const rel of famRels(fam.id)) {
      const q = relQuestion(rel);
      assert.equal(q.rel, rel);
      assert.equal(q.prompt.replace('___', '?').replace(/,/g, ''), relPrompt(rel));
      const { type, a, b } = parseRel(rel);
      assert.equal(q.answer, { M: a * b, D: b, F: b, G: a }[type]);
    }
  }
});

test('multiplication and division are tracked independently', () => {
  const m = emptyMastery();
  answer(m, 'M:7x8', { times: 6 });
  answer(m, 'D:7x8', { ok: false, times: 3 });
  assert.equal(relStatus(m.rels['M:7x8'], 'M').level, 'familiar');
  assert.equal(relStatus(m.rels['D:7x8'], 'D').level, 'weak');
  assert.equal(relStatus(m.rels['M:8x7'], 'M').level, 'none');
  assert.equal(cellStatus(m, 'multiplication', 7, 8).level, 'familiar');
  assert.equal(cellStatus(m, 'division', 7, 8).level, 'weak');
  assert.equal(cellStatus(m, 'multiplication', 8, 7).level, 'none');
  assert.equal(cellStatus(m, 'overall', 8, 7).level, 'weak'); // overall is shared by both cells and led by the weakest
});

test('a single correct answer is never mastery', () => {
  const m = emptyMastery();
  answer(m, 'M:7x8');
  const s = relStatus(m.rels['M:7x8'], 'M');
  assert.equal(s.assessing, true);
  assert.notEqual(s.level, 'mastered');
  assert.equal(relStatus(undefined, 'M').level, 'none');
});

test('mastery needs attempts, days, speed and a delayed recall', () => {
  const m = emptyMastery();
  answer(m, 'M:7x8', { times: 12, day: 0 }); // plenty of correct answers but all on one day
  assert.notEqual(relStatus(m.rels['M:7x8'], 'M', localDate(T0)).level, 'mastered');
  answer(m, 'M:7x8', { times: 2, day: 1 });
  answer(m, 'M:7x8', { times: 2, day: 3 });
  const s = relStatus(m.rels['M:7x8'], 'M', localDate(T0 + 3 * DAY));
  assert.equal(s.level, 'mastered');
  assert.ok(s.score >= 90);
  // the same record, but slow, is only familiar
  const slow = emptyMastery();
  for (const day of [0, 1, 3]) answer(slow, 'M:7x8', { times: 5, day, ms: 8000 });
  assert.notEqual(relStatus(slow.rels['M:7x8'], 'M').level, 'mastered');
});

test('assisted answers are not independent evidence', () => {
  const m = emptyMastery();
  for (const day of [0, 1, 3]) answer(m, 'M:7x8', { times: 5, day, assisted: true });
  const s = relStatus(m.rels['M:7x8'], 'M');
  assert.equal(s.independent, 0);
  assert.equal(s.assessing, true);
  assert.notEqual(s.level, 'mastered');
});

test('old mistakes stop suppressing a fact that has improved', () => {
  const m = emptyMastery();
  answer(m, 'M:7x8', { ok: false, times: 8, day: 0 });
  assert.equal(relStatus(m.rels['M:7x8'], 'M').level, 'weak');
  for (const day of [1, 2, 4, 5]) answer(m, 'M:7x8', { times: 6, day });
  assert.ok(['familiar', 'mastered'].includes(relStatus(m.rels['M:7x8'], 'M', localDate(T0 + 5 * DAY)).level));
});

test('a family is not mastered while a core relationship is weak or unassessed', () => {
  const m = emptyMastery();
  for (const day of [0, 1, 3]) answer(m, 'M:7x8', { times: 6, day });
  answer(m, 'M:8x7', { times: 6, day: 3 });
  const partial = famStatus(m, 'f7x8', localDate(T0 + 3 * DAY));
  assert.deepEqual(partial.coverage, [2, 4]);
  assert.notEqual(partial.level, 'mastered');
  answer(m, 'D:7x8', { ok: false, times: 5, day: 3 });
  assert.equal(famStatus(m, 'f7x8', localDate(T0 + 3 * DAY)).level, 'weak');
  assert.equal(famStatus(emptyMastery(), 'f7x8').level, 'none');
});

test('an attempt is only ever counted once', () => {
  const m = emptyMastery();
  const a = { id: 'x1', rel: 'M:7x8', ok: true, ms: 1000, session: 's' };
  assert.equal(recordAttempt(m, a, T0), true);
  assert.equal(recordAttempt(m, a, T0), false);
  assert.equal(m.rels['M:7x8'].n, 1);
});

test('spaced repetition: learn, then delayed reviews lengthen the interval', () => {
  const m = emptyMastery();
  answer(m, 'M:7x8', { times: 2, day: 0 });
  assert.equal(m.rels['M:7x8'].r.due, addDays(localDate(T0), 1));
  answer(m, 'M:7x8', { times: 5, day: 0 }); // same session repeats do not advance
  assert.equal(m.rels['M:7x8'].r.s, 0);
  const expected = [[1, 1, 3], [4, 2, 7], [11, 3, 14], [25, 4, 30], [55, 5, 60], [115, 6, 90], [205, 7, 90]];
  for (const [day, stage, interval] of expected) {
    answer(m, 'M:7x8', { day });
    const r = m.rels['M:7x8'].r;
    assert.equal(r.s, stage, `stage on day ${day}`);
    assert.equal(r.due, addDays(localDate(T0 + day * DAY), interval));
    answer(m, 'M:7x8', { day, times: 3, session: `again${day}` }); // repeating again that day changes nothing
    assert.equal(m.rels['M:7x8'].r.s, stage);
  }
});

test('a slow delayed recall keeps the stage and a wrong one shortens it', () => {
  const m = emptyMastery();
  answer(m, 'M:7x8', { times: 2, day: 0 });
  answer(m, 'M:7x8', { day: 1 });
  answer(m, 'M:7x8', { day: 4 });
  assert.equal(m.rels['M:7x8'].r.s, 2);
  answer(m, 'M:7x8', { day: 11, ms: 20000 });
  assert.equal(m.rels['M:7x8'].r.s, 2);
  assert.equal(m.rels['M:7x8'].r.due, addDays(localDate(T0 + 11 * DAY), 3));
  answer(m, 'M:7x8', { day: 14, ok: false });
  assert.equal(m.rels['M:7x8'].r.s, 1);
  assert.equal(m.rels['M:7x8'].r.due, addDays(localDate(T0 + 14 * DAY), 1));
});

test('revision dates are independent for each direction', () => {
  const m = emptyMastery();
  answer(m, 'M:7x8', { times: 2 });
  answer(m, 'D:8x7', { times: 1 });
  assert.ok(m.rels['M:7x8'].r.due);
  assert.equal(m.rels['D:8x7'].r.due, null);
});

test('dates use the local calendar day', () => {
  assert.equal(daysBetween('2026-03-01', '2026-03-02'), 1);
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('excluding one direction leaves its inverse practisable, and exclusion beats family settings unless overridden', () => {
  const m = emptyMastery();
  setRelPref(m, ['M:2x17'], 'exclude');
  assert.equal(isExcluded(m, 'M:2x17'), true);
  assert.equal(isExcluded(m, 'D:2x17'), false);
  assert.equal(factExcluded(m, 'multiplication', makeFact(2, 17)), true);
  assert.equal(factExcluded(m, 'division', makeFact(2, 17), { direction: 'table' }), false);
  setFamPref(m, ['f2x17'], 'exclude');
  assert.equal(famRels('f2x17').every(r => isExcluded(m, r)), true);
  assert.equal(factExcluded(m, 'multiplication', makeFact(17, 2)), true);
  assert.equal(factExcluded(m, 'multiples', makeFact(2, 17)), true);
  setRelPref(m, ['D:2x17'], 'auto'); // explicit inclusion of one excluded direction
  assert.equal(isExcluded(m, 'D:2x17'), false);
  assert.equal(excludedList(m).length, 1);
  restoreFams(m, ['f2x17']);
  assert.equal(excludedList(m).length, 0);
  setRelPref(m, ['M:3x4'], 'exclude');
  restoreRels(m, ['M:3x4']);
  assert.equal(prefOf(m, 'M:3x4'), 'auto');
  assert.equal(factExcluded(m, 'multiplication', makeFact(30, 40)), false);
});

test('exclusions never delete history', () => {
  const m = emptyMastery();
  answer(m, 'M:7x8', { times: 4 });
  setFamPref(m, ['f7x8'], 'exclude');
  poolAdd(m, ['f7x8']);
  poolRemove(m, ['f7x8']);
  assert.equal(m.rels['M:7x8'].n, 4);
});

test('the pool queues new families, and practised ones go straight to active', () => {
  const m = emptyMastery();
  answer(m, 'M:9x11', { times: 2 });
  assert.equal(poolAdd(m, tableFamilies(9, 11, 15)), 5);
  assert.equal(m.pool['f9x11'].st, 'active');
  assert.equal(m.pool['f9x12'].st, 'queued');
  assert.equal(poolAdd(m, ['f9x12']), 0);
  assert.equal(poolState(m, 'f9x12'), 'queued');
  assert.equal(poolState(m, 'f2x3'), 'notstarted');
});

const settings = (extra = {}) => normaliseSmart({ length: 20, ...extra });

test('Smart Practice only draws from the pool and never shows excluded questions', () => {
  const m = emptyMastery();
  poolAdd(m, tableFamilies(9, 11, 15));
  for (const fam of Object.keys(m.pool)) introduce(m, fam, localDate(T0));
  setRelPref(m, ['M:9x12'], 'exclude');
  setFamPref(m, ['f9x14'], 'exclude');
  const { plan } = planSmart(m, settings(), { now: T0, rng: seeded() });
  const inPool = new Set(Object.keys(m.pool));
  for (const item of plan) {
    assert.ok(inPool.has(item.fam), item.rel);
    assert.ok(!isExcluded(m, item.rel), item.rel);
    assert.notEqual(item.fam, 'f9x14');
  }
});

test('a weak division direction outranks mastered multiplication', () => {
  const m = emptyMastery();
  poolAdd(m, ['f7x8']);
  introduce(m, 'f7x8', localDate(T0));
  for (const day of [0, 1, 3]) { answer(m, 'M:7x8', { times: 5, day }); answer(m, 'M:8x7', { times: 5, day }); }
  answer(m, 'D:7x8', { ok: false, times: 3, day: 3 });
  answer(m, 'D:8x7', { ok: false, times: 5, day: 3 });
  answer(m, 'D:8x7', { ok: true, times: 1, day: 3 });
  const { plan } = planSmart(m, settings({ length: 6, exercises: { multiplication: true, division: true, pairs: false } }), { now: T0 + 3 * DAY, rng: seeded() });
  const weakFirst = plan.filter(p => p.rel.startsWith('D:'));
  assert.ok(weakFirst.length >= 3, JSON.stringify(plan.map(p => p.rel)));
  assert.ok(plan.filter(p => p.cat === 'weak').every(p => p.rel.startsWith('D:')));
});

test('new families are introduced gradually and the daily limit survives several sessions', () => {
  const m = emptyMastery();
  poolAdd(m, tableFamilies(9, 11, 15));
  const day = localDate(T0);
  let plan = planSmart(m, settings({ newPerDay: 1 }), { now: T0, rng: seeded() });
  assert.deepEqual(plan.introduce, ['f9x11']);
  introduce(m, 'f9x11', day);
  for (const rel of famRels('f9x11')) answer(m, rel, { times: 1 }); // practised
  plan = planSmart(m, settings({ newPerDay: 1 }), { now: T0 + 3600000, rng: seeded() }); // a second session the same day
  assert.deepEqual(plan.introduce, []);
  assert.equal(plan.introReason, 'daily limit reached');
  plan = planSmart(m, settings({ newPerDay: 1 }), { now: T0 + DAY, rng: seeded() }); // the next day
  assert.deepEqual(plan.introduce, ['f9x12']);
  assert.equal(planSmart(m, settings({ newPerDay: 0 }), { now: T0 + 2 * DAY }).introduce.length, 0);
  assert.equal(planSmart(m, settings({ newPerDay: 3 }), { now: T0 + 2 * DAY }).introduce.length <= 3, true);
});

test('four new-fact questions come from one new family when the limit is one', () => {
  const m = emptyMastery();
  poolAdd(m, tableFamilies(9, 11, 15));
  const result = planSmart(m, settings({ newPerDay: 1 }), { now: T0, rng: seeded() });
  assert.ok(result.plan.length >= 4);
  assert.deepEqual([...new Set(result.plan.map(p => p.fam))], ['f9x11']);
  assert.ok(result.plan.length <= 8 * 3);
});

test('new introductions pause while current facts are still weak, and when none is practised yet', () => {
  const m = emptyMastery();
  poolAdd(m, tableFamilies(2, 11, 20));
  for (const fam of ['f2x11', 'f2x12', 'f2x13', 'f2x14', 'f2x15']) {
    introduce(m, fam, '2025-12-01');
    for (const rel of famCore(fam)) answer(m, rel, { ok: false, times: 3, day: -5 });
  }
  const plan = planSmart(m, settings({ newPerDay: 5 }), { now: T0, rng: seeded() });
  assert.equal(plan.introduce.length, 0);
  assert.equal(plan.introReason, 'still strengthening current facts');
  assert.equal(planSmart(m, settings({ newPerDay: 5, auto: false }), { now: T0, rng: seeded() }).introduce.length, 5);
});

test('focus facts are prioritised and small pools do not loop or invent facts', () => {
  const m = emptyMastery();
  poolAdd(m, ['f7x8', 'f6x9', 'f4x5']);
  for (const fam of Object.keys(m.pool)) introduce(m, fam, localDate(T0));
  for (const fam of Object.keys(m.pool)) for (const rel of famRels(fam)) answer(m, rel, { times: 3 });
  m.focus.ids = ['f6x9'];
  const { plan } = planSmart(m, settings({ length: 8 }), { now: T0, rng: seeded() });
  assert.ok(plan.filter(p => p.fam === 'f6x9').length >= 2);
  // one relationship only: a short session, nothing unrelated
  const tiny = emptyMastery();
  poolAdd(tiny, ['f3x3']);
  introduce(tiny, 'f3x3', localDate(T0));
  setFamPref(tiny, ['f3x3'], 'exclude');
  setRelPref(tiny, ['M:3x3'], 'auto');
  const result = planSmart(tiny, settings({ length: 50, exercises: { multiplication: true, division: false, pairs: false } }), { now: T0, rng: seeded() });
  assert.ok(result.plan.length <= 3 && result.plan.length >= 1);
  assert.ok(result.plan.every(p => p.rel === 'M:3x3'));
  assert.equal(planSmart(emptyMastery(), settings()).error, 'empty');
});

test('revision: only due relationships are revised, and overdue backlogs get extra room', () => {
  const m = emptyMastery();
  poolAdd(m, ['f7x8']);
  introduce(m, 'f7x8', localDate(T0));
  for (const day of [0, 1, 3]) for (const rel of famCore('f7x8')) answer(m, rel, { times: 5, day });
  const notDue = planSmart(m, settings({ length: 4 }), { now: T0 + 4 * DAY, rng: seeded() });
  assert.ok(notDue.plan.every(p => p.cat !== 'revision' || m.rels[p.rel].r.due <= localDate(T0 + 4 * DAY)));
  const late = planSmart(m, settings({ length: 4 }), { now: T0 + 40 * DAY, rng: seeded() });
  assert.ok(late.plan.some(p => p.cat === 'revision'));
  assert.equal(planSmart(m, settings({ length: 4, spaced: false }), { now: T0 + 40 * DAY, rng: seeded() }).plan.some(p => p.cat === 'revision'), false);
});

test('the order avoids immediate repeats of a family', () => {
  const rng = seeded();
  const items = ['M:7x8', 'D:7x8', 'M:8x7', 'D:8x7', 'M:6x9', 'D:6x9', 'M:3x4', 'D:3x4'].map(rel => ({ rel, fam: famId(...rel.slice(2).split('x').map(Number)) }));
  const order = arrange(items, rng);
  assert.equal(order.length, 8);
  for (let i = 1; i < order.length; i++) assert.notEqual(order[i].fam, order[i - 1].fam);
});

test('materialised questions carry their relationship, and recognition ones only when true', () => {
  const m = emptyMastery();
  poolAdd(m, ['f7x8']);
  introduce(m, 'f7x8', localDate(T0));
  const { plan } = planSmart(m, settings({ exercises: { multiplication: true, division: true, pairs: true, divisibility: true, factors: true, multiples: true } }), { now: T0, rng: seeded() });
  const qs = materialise(plan, seeded());
  assert.ok(qs.some(q => q.rel));
  for (const q of qs) if (q.supp) assert.equal(q.answer, true);
});

test('strategies are always arithmetically true', () => {
  const check = line => {
    if (!/^[\d\s+×−÷=]+$/.test(line) || !line.includes('=')) return true;
    const sides = line.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').split('=').map(s => Function(`return (${s})`)());
    return sides.every(v => v === sides[0]);
  };
  for (const { lo, hi } of allFamilies()) {
    for (const s of strategies(lo, hi)) for (const line of s.lines) assert.ok(check(line), `${lo}×${hi}: ${line}`);
  }
  assert.deepEqual(strategies(2, 17)[0].lines, ['Double 17:', '17 + 17 = 34']);
  assert.ok(strategies(2, 17).some(s => s.lines.includes('2 × 10 = 20') && s.lines.includes('2 × 7 = 14') && s.lines.includes('20 + 14 = 34')));
});

test('history is derived only where the question can be placed reliably', () => {
  assert.equal(relOfPrompt('multiplication', 'mul:7x8', '7 × 8 = ?'), 'M:7x8');
  assert.equal(relOfPrompt('division', 'mul:7x8', '56 ÷ 8 = ?'), 'D:8x7');
  assert.equal(relOfPrompt('pairs', 'mul:7x8', '7 × ___ = 56'), 'F:7x8');
  assert.equal(relOfPrompt('pairs', 'mul:7x8', '___ × 8 = 56'), 'G:7x8');
  assert.equal(relOfPrompt('divisibility', 'mul:7x8', 'Is 56 divisible by 7?'), null);
  assert.equal(relOfPrompt('multiplication', 'mul:7x30', '7 × 30 = ?'), null);
  const at = Math.round(T0 / 1000);
  const facts = { 'mul:7x8': { exercises: { multiplication: { recent: [[at, '7 × 8 = ?', 0, 2500], [at + 5, '7 × 8 = ?', 1, 4000], [at + 9, '7 × 8 = ?', 2, null]] }, divisibility: { recent: [[at, 'Is 56 divisible by 7?', 0, 1000]] } } } };
  const m = emptyMastery();
  assert.equal(migrate(m, facts), true);
  assert.equal(m.rels['M:7x8'].n, 2); // the skipped one is ignored
  assert.equal(Object.keys(m.rels).length, 1);
  assert.equal(migrate(m, facts), false);
  assert.equal(m.rels['M:7x8'].n, 2); // never imported twice
  assert.equal(relStatus(m.rels['M:7x8'], 'M').assessing, true);
});

// ---- Study Mode
const store = (settingsMap = {}, selection = { ...defaultSelection(), tables: [9], start: 1, end: 20 }) => ({ settings: settingsMap, selection });

test('Study Mode: nine exercises of 20 questions each by default, 180 in all', () => {
  const config = normaliseStudy();
  const plan = planStudy(config, store());
  assert.equal(plan.blocks.length, 9);
  assert.equal(plan.total, 180);
  const blocks = buildStudy(config, store(), emptyMastery());
  assert.deepEqual(blocks.map(b => b.questions.length), Array(9).fill(20));
  assert.deepEqual(blocks.map(b => b.skill), skills.map(s => s.id));
});

test('Study Mode follows each exercise’s own global or local settings', () => {
  const saved = {
    rules: { useGlobal: false, local: { divisors: [3, 9], digits: [4], min: 1, max: 999999, count: 20 } },
    pairs: { useGlobal: false, local: { tables: [12], start: 1, end: 15, order: 'shuffled', rounds: 1 } }
  };
  const blocks = buildStudy(normaliseStudy(), store(saved), emptyMastery());
  for (const q of blocks.find(b => b.skill === 'multiplication').questions) assert.match(q.prompt, /^9 × \d+ = \?$/);
  for (const q of blocks.find(b => b.skill === 'division').questions) assert.match(q.prompt, /÷ (9|\d+) = \?$/);
  for (const q of blocks.find(b => b.skill === 'rules').questions) {
    assert.ok([3, 9].includes(q.data.d));
    assert.equal(String(q.data.value).length, 4);
  }
  const pairs = blocks.find(b => b.skill === 'pairs');
  assert.equal(pairs.questions.length, 20);
  for (const q of pairs.questions) assert.ok(/12/.test(q.prompt) || q.answer === 12 || q.answer <= 15, q.prompt);
  const before = JSON.stringify(saved);
  buildStudy(normaliseStudy(), store(saved), emptyMastery());
  assert.equal(JSON.stringify(saved), before); // nothing about the exercises was changed
});

test('Study Mode selection, counts, order and shuffle', () => {
  const config = normaliseStudy({ enabled: { division: false }, counts: { pairs: 15, rules: 10 }, count: 5, order: ['pairs', 'rules', 'foo'] });
  assert.equal(config.order[0], 'pairs');
  assert.equal(config.order.length, 9);
  assert.equal(config.count, 5);
  const plan = planStudy(config, store());
  assert.equal(plan.blocks.length, 8);
  assert.deepEqual(plan.blocks.slice(0, 2).map(b => [b.skill, b.count]), [['pairs', 15], ['rules', 10]]);
  assert.equal(plan.total, 15 + 10 + 6 * 5);
  const shuffled = buildStudy({ ...config, shuffle: true }, store(), emptyMastery(), seeded());
  assert.equal(shuffled.length, 8);
  assert.ok(shuffled.every(b => b.questions.length === b.count));
});

test('Study Mode respects exclusions and reports, rather than hides, an impossible block', () => {
  const m = emptyMastery();
  setRelPref(m, ['M:9x1', 'M:9x2'], 'exclude');
  const blocks = buildStudy(normaliseStudy({ enabled: Object.fromEntries(skills.map(s => [s.id, s.id === 'multiplication'])) }), store({}, { ...defaultSelection(), tables: [9], start: 1, end: 20 }), m);
  for (const q of blocks[0].questions) assert.ok(!['9 × 1 = ?', '9 × 2 = ?'].includes(q.prompt));
  const all = emptyMastery();
  setFamPref(all, ['f1x2'], 'exclude');
  const only = buildStudy(normaliseStudy({ enabled: Object.fromEntries(skills.map(s => [s.id, s.id === 'multiplication'])) }), store({}, { ...defaultSelection(), tables: [1], start: 2, end: 2 }), all);
  assert.match(only[0].error, /excluded/);
  assert.equal(only[0].questions.length, 0);
  const bad = buildStudy(normaliseStudy(), store({ rules: { useGlobal: false, local: { divisors: [], digits: [4], min: 1, max: 999999, count: 20 } } }), emptyMastery());
  assert.ok(bad.find(b => b.skill === 'rules').error);
});

test('division and pairs avoid an excluded direction when both are allowed', () => {
  const m = emptyMastery();
  setRelPref(m, ['D:7x8'], 'exclude');
  setExclusionCheck(rel => isExcluded(m, rel));
  const fact = makeFact(7, 8);
  for (let i = 0; i < 40; i++) assert.equal(buildQuestion('division', fact, { format: 'numeric', direction: 'both' }).rel, 'D:8x7');
  setExclusionCheck(() => false);
});

test('custom multipliers replace the multiplier range', async () => {
  const { buildFacts, validateSelection, describeSelection } = await import('../js/facts.js');
  const sel = { tables: [12], start: 1, end: 12, order: 'shuffled', rounds: 1, multipliers: [17, 13, 15, 13] };
  assert.deepEqual(buildFacts(sel).map(f => f.multiplier), [13, 15, 17]);
  assert.equal(validateSelection(sel), '');
  assert.equal(describeSelection(sel).questions, '3 questions');
  assert.equal(buildFacts({ ...sel, multipliers: [] }).length, 12);
  assert.notEqual(validateSelection({ ...sel, multipliers: [0] }), '');
});
