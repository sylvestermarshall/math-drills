import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/factors/engine.js';
import * as P from '../js/factors/progress.js';
import { emptyMastery } from '../js/mastery/model.js';

const reference = n => { const out = []; for (let d = 1; d <= n; d++) if (n % d === 0) out.push(d); return out; };
const keys = n => E.factorPairs(n).map(p => p.join('x'));

test('factor pairs match a plain reference for every number from 1 to 400', () => {
  for (let n = 1; n <= 400; n++) {
    assert.deepEqual(E.uniqueFactors(n), reference(n), `factors of ${n}`);
    const pairs = E.factorPairs(n);
    assert.equal(new Set(pairs.map(p => p.join('x'))).size, pairs.length, `no duplicate pair for ${n}`);
    for (const [a, b] of pairs) { assert.equal(a * b, n); assert.ok(a <= b); }
    assert.equal(pairs.length, Math.ceil(reference(n).length / 2));
  }
});

test('the named targets have the expected pairs', () => {
  assert.deepEqual(keys(12), ['1x12', '2x6', '3x4']);
  assert.deepEqual(keys(36), ['1x36', '2x18', '3x12', '4x9', '6x6']);
  assert.deepEqual(keys(156), ['1x156', '2x78', '3x52', '4x39', '6x26', '12x13']);
  assert.deepEqual(keys(204), ['1x204', '2x102', '3x68', '4x51', '6x34', '12x17']);
  assert.deepEqual(keys(228), ['1x228', '2x114', '3x76', '4x57', '6x38', '12x19']);
  assert.deepEqual(keys(1), ['1x1']);
  assert.deepEqual(keys(13), ['1x13']);
  assert.deepEqual(E.uniqueFactors(36), [1, 2, 3, 4, 6, 9, 12, 18, 36]);
});

test('square root boundary, including perfect squares', () => {
  assert.deepEqual(E.sqrtBoundary(156), { n: 156, lo: 12, hi: 13, loSquare: 144, hiSquare: 169, perfect: false });
  assert.equal(E.sqrtBoundary(144).perfect, true);
  assert.equal(E.sqrtBoundary(1).lo, 1);
  for (let n = 1; n <= 2000; n++) { const s = E.sqrtBoundary(n); assert.ok(s.lo * s.lo <= n && (s.lo + 1) ** 2 > n); }
  const l = E.sqrtLesson(156);
  assert.ok(l.lines.some(t => t.includes('144')) && l.lines.some(t => t.includes('169')));
  assert.equal(l.steps.filter(s => s.type === 'ask').at(-1).answer, 12);
  assert.ok(E.sqrtLesson(144).lines.join(' ').includes('perfect square'));
});

test('transfers always preserve the product and use whole numbers', () => {
  for (const n of [12, 36, 156, 204, 228, 360, 1000]) {
    for (const known of E.factorPairs(n)) {
      for (const target of E.factorPairs(n)) {
        for (const r of E.transferRoutes(known, target)) {
          assert.equal(r.to[0] * r.to[1], n);
          assert.ok(E.validRoute(r, n));
          assert.equal(r.from[0] % r.D, 0);
        }
      }
    }
  }
  // 13 divides the other factor too, which leads to the obvious pair 1 × 156.
  const from156 = E.factorPairs(156).filter(p => p[0] !== 12).map(p => E.transferRoutes([12, 13], p).map(r => r.D));
  assert.deepEqual(from156.flat().sort((a, b) => a - b), [2, 3, 4, 6, 12, 13]);
});

test('strategies teach 12 × 13 → 6 × 26, 4 × 39 and the others', () => {
  const anchors = [{ pair: [12, 13], known: true }];
  const by = (n, t) => E.routesTo(n, t, anchors).map(r => r.strategy);
  assert.equal(by(156, [6, 26])[0], 'halve');
  assert.equal(by(156, [4, 39])[0], 'third');
  assert.equal(by(156, [3, 52])[0], 'transfer');
  assert.ok(by(156, [3, 52]).includes('decompose'));
  assert.ok(by(156, [2, 78]).includes('divisible') && by(156, [2, 78]).includes('systematic'));
  const lesson = E.buildLesson(156, [6, 26], E.routesTo(156, [6, 26], anchors)[0], anchors);
  assert.deepEqual(lesson.steps.filter(s => s.type === 'ask').map(s => s.answer), [6, 26]);
  assert.ok(lesson.lines[0].startsWith('You already know that 12 × 13 = 156'));
  assert.ok(lesson.lines.at(-2).includes('6 × 26 = 156'));
  const unknown = E.buildLesson(156, [6, 26], E.routesTo(156, [6, 26], [{ pair: [12, 13], known: false }])[0], [{ pair: [12, 13], known: false }]);
  assert.ok(unknown.lines[0].startsWith('Let’s start with'));
});

test('every lesson for every target is valid and its answers are correct', () => {
  for (let n = 1; n <= 400; n++) {
    const pairs = E.factorPairs(n);
    const anchors = pairs.map(p => ({ pair: p, known: false }));
    for (const target of pairs) {
      for (const route of E.routesTo(n, target, anchors)) {
        const lesson = E.buildLesson(n, target, route, anchors);
        assert.ok(E.lessonIsValid(lesson, n), `${n} ${target} ${route.strategy}`);
        for (const s of lesson.steps.filter(x => x.type === 'ask')) {
          assert.ok(s.hints.length >= 1 && s.solution, `${n} hints`);
          if (route.strategy === 'halve' || route.strategy === 'third' || route.strategy === 'transfer') assert.ok(Number.isInteger(s.answer));
        }
      }
    }
  }
});

test('divisibility checks agree with arithmetic, including wrong candidates', () => {
  for (let n = 1; n <= 400; n++) {
    for (let d = 2; d <= 13; d++) {
      const steps = E.divisibilityChecks(n, d).steps;
      const last = steps.at(-1);
      if (typeof last.answer === 'boolean') assert.equal(last.answer, n % d === 0, `${n} by ${d}`);
      else assert.equal(last.answer, n % d);
    }
  }
  assert.ok(E.whyNot(156, 5).includes('not divisible by 5'));
  assert.equal(E.whyNot(156, 2), '');
  const checks = E.divisibilityChecks(156, 3).steps;
  assert.equal(checks[0].answer, 12);
});

test('distractors are genuine non-factors, and unintroduced factors are never shown', () => {
  for (const n of [12, 36, 156, 204, 360]) {
    for (const k of [1, 2, 3, 4]) {
      const pairs = E.factorPairs(n).slice(0, k);
      const q = E.selectionQuestion(n, pairs);
      const shown = new Set(pairs.flat());
      for (const o of q.options) assert.ok(shown.has(o) || n % o !== 0, `${o} is a valid factor not introduced (${n})`);
      assert.deepEqual([...q.answer], [...shown].sort((a, b) => a - b));
      assert.equal(new Set(q.options).size, q.options.length);
    }
    const t = E.testQuestion(n);
    assert.deepEqual(t.answer, E.uniqueFactors(n));
    assert.ok(t.options.filter(o => !t.answer.includes(o)).every(o => n % o !== 0));
  }
  for (const angle of E.ANGLES) {
    const q = E.pairQuestion(156, [6, 26], angle);
    if (angle === 'partner') assert.ok(q.options.filter(o => o !== q.answer).every(o => 156 % o !== 0));
    if (angle === 'notFactor') assert.ok(156 % q.notFactor !== 0);
  }
  assert.equal(E.pairQuestion(156, [6, 26], 'mulA').answer, 26);
  assert.equal(E.pairQuestion(156, [6, 26], 'divB').answer, 6);
});

test('missed pairs come with an explanation', () => {
  const out = E.missedExplanation(156, [26, 6, 13]);
  assert.deepEqual(out.map(o => o.pair), [[6, 26], [12, 13]]);
  assert.ok(out[0].how.includes('156 ÷ 6 = 26'));
});

// ---- progress ----
const fresh = () => ({ fl: P.emptyFactorLearn(), m: emptyMastery() });

test('opening a target introduces the identity and starting pair but awards nothing', () => {
  const { fl, m } = fresh();
  P.openTarget(fl, m, 156, ['12x13']);
  const ov = P.overview(fl, m, 156);
  assert.equal(ov.pairs.length, 6);
  const byKey = Object.fromEntries(ov.pairs.map(p => [p.key, p]));
  assert.equal(byKey['1x156'].label, 'obvious');
  assert.equal(byKey['12x13'].label, 'starting');
  assert.equal(byKey['12x13'].group, 'learning');
  assert.equal(byKey['6x26'].group, 'upcoming');
  assert.equal(P.pairStatus(fl, m, [12, 13], ['12x13']).status, 'introduced');
});

test('the next pair is simple and builds on the starting pair, one at a time', () => {
  const { fl, m } = fresh();
  P.openTarget(fl, m, 156, ['12x13']);
  const next = P.nextPair(fl, m, 156);
  assert.equal(next.route.strategy, 'halve');
  assert.deepEqual(next.target, [6, 26]);
  assert.equal(next.route.anchor.known, false);
  P.introducePairs(fl, 156, ['6x26']);
  const after = P.nextPair(fl, m, 156);
  assert.notDeepEqual(after.target, [6, 26]);
});

test('assisted answers never count as independent evidence, and lessons do not award mastery', () => {
  const { fl, m } = fresh();
  P.openTarget(fl, m, 156, ['12x13']);
  for (let i = 0; i < 10; i++) P.recordPair(fl, { a: 6, b: 26, ok: true, assisted: true, id: `a${i}` });
  P.recordPair(fl, { a: 6, b: 26, ok: true, hinted: true, id: 'h' });
  assert.equal(fl.pairs['6x26'].i, 0);
  assert.notEqual(P.pairStatus(fl, m, [6, 26], ['6x26']).status, 'familiar');
  P.markLesson(fl, 156, '6x26', 'halve');
  assert.equal(P.pairStatus(fl, m, [6, 26], ['6x26']).status, 'introduced');
  for (let i = 0; i < 4; i++) P.recordPair(fl, { a: 6, b: 26, ok: true, ms: 2000, id: `i${i}` }, '2026-01-0' + (i + 1));
  assert.equal(P.pairStatus(fl, m, [6, 26], ['6x26'], '2026-01-04').status, 'familiar');
  // One familiar pair does not make the target mastered.
  const ov = P.overview(fl, m, 156, '2026-01-04');
  assert.ok(ov.counts.familiar < ov.counts.total);
  // Duplicate answers are not counted twice.
  P.recordPair(fl, { a: 6, b: 26, ok: true, id: 'i0' });
  assert.equal(fl.pairs['6x26'].i, 4);
});

test('mastery needs repeated days and a delayed recall', () => {
  const { fl, m } = fresh();
  for (let i = 0; i < 8; i++) P.recordPair(fl, { a: 6, b: 26, ok: true, ms: 1500, id: `s${i}` }, '2026-02-01');
  // Eight answers on one day are practice, not yet familiarity: that needs a second day.
  assert.equal(P.pairStatus(fl, m, [6, 26], [], '2026-02-01').status, 'learning');
  P.recordPair(fl, { a: 6, b: 26, ok: true, ms: 1500, id: 'later' }, '2026-02-04');
  assert.equal(P.pairStatus(fl, m, [6, 26], [], '2026-02-04').status, 'mastered');
  const solid = P.emptyFactorLearn();
  for (let i = 0; i < 4; i++) P.recordPair(solid, { a: 6, b: 26, ok: true, id: `f${i}` }, i < 2 ? '2026-02-01' : '2026-02-02');
  assert.equal(P.pairStatus(solid, m, [6, 26], [], '2026-02-02').status, 'familiar');
  P.recordPair(fl, { a: 6, b: 26, ok: false, ms: 1500, id: 'oops' }, '2026-02-05');
  assert.equal(P.pairStatus(fl, m, [6, 26], [], '2026-02-05').status, 'revision');
});

test('chart pairs are attributed to the chart and read its mastery; larger pairs stay separate', () => {
  const q = P.attribute(E.pairQuestion(156, [12, 13], 'divA'));
  assert.equal(q.rel, 'D:12x13');
  const big = P.attribute(E.pairQuestion(156, [6, 26], 'divA'));
  assert.equal(big.rel, undefined);
  const f = P.attribute(E.pairQuestion(156, [12, 13], 'isA'));
  assert.equal(f.supp.fam, 'f12x13');
  const { fl } = fresh();
  assert.ok(P.noteFactorAnswer(fl, { q: big, ok: true, ms: 1000, id: 'x' }));
  assert.equal(fl.pairs['6x26'].i, 1);
  const sel = E.selectionQuestion(156, [[1, 156], [12, 13]]);
  P.noteFactorAnswer(fl, { q: sel, ok: true, id: 'y' });
  assert.equal(fl.pairs['12x13'].i, 1);
  P.noteFactorAnswer(fl, { q: E.testQuestion(156), ok: false, id: 'z', missed: [26, 6] });
  assert.equal(fl.pairs['6x26'].h.at(-1), 0);
  assert.equal(fl.pairs['12x13'].h.at(-1), 1);
});

test('target parsing respects the limits', () => {
  assert.deepEqual(P.parseTargets('156, 204 228').numbers, [156, 204, 228]);
  assert.ok(P.parseTargets('abc').error);
  assert.ok(P.parseTargets('0').error);
  assert.ok(P.parseTargets('').error);
  assert.deepEqual(P.parseTargets('156, 156').numbers, [156]);
});

// ---- sessions and settings ----
import { resolveTargets, practiceQuestions, learnQuestions, testQuestions } from '../js/factors/session.js';
import { buildFacts } from '../js/facts.js';
import { buildStudy, normaliseStudy } from '../js/mastery/study.js';
import { skills } from '../js/skills.js';

test('targets follow the table and custom multipliers, or typed numbers, and nothing else', () => {
  const fl = P.emptyFactorLearn();
  const facts = buildFacts({ tables: [12], start: 1, end: 12, multipliers: [13, 17, 19], order: 'shuffled', rounds: 1 });
  const { targets } = resolveTargets(fl, { kind: 'facts' }, facts);
  assert.deepEqual(targets.map(t => t.n), [156, 204, 228]);
  assert.deepEqual(targets.map(t => t.seeds[0]), ['12x13', '12x17', '12x19']);
  fl.settings = P.normaliseFactorSettings({ targetsFrom: 'custom', custom: [156, 204] });
  assert.deepEqual(resolveTargets(fl, { kind: 'facts' }, facts).targets.map(t => t.n), [156, 204]);
  fl.settings = P.normaliseFactorSettings({ targetsFrom: 'custom', custom: [] });
  assert.ok(resolveTargets(fl, { kind: 'facts' }, facts).error);
});

test('Learn practice only asks about introduced pairs and never about unrelated numbers', () => {
  const fl = P.emptyFactorLearn();
  const m = emptyMastery();
  P.openTarget(fl, m, 156, ['12x13']);
  P.introducePairs(fl, 156, ['6x26']);
  for (let run = 0; run < 20; run++) {
    const qs = practiceQuestions(fl, m, 156);
    assert.ok(qs.length >= 5);
    for (const q of qs) {
      if (q.fp) assert.ok(['6x26', '12x13', '1x156'].includes(`${q.fp.a}x${q.fp.b}`), q.prompt);
      if (q.format === 'multi') {
        assert.ok(q.answer.every(v => [1, 156, 12, 13, 6, 26].includes(v)));
        assert.ok(q.options.every(o => q.answer.includes(o) || 156 % o !== 0));
      }
      assert.ok(/156/.test(q.prompt) || q.prompt.includes('×') || q.prompt.includes('pairs with'), q.prompt);
    }
  }
});

test('Study Mode uses Learn or Test for Finding all factors, and counts only questions', () => {
  const onlyFactors = normaliseStudy({ enabled: Object.fromEntries(skills.map(s => [s.id, s.id === 'all-factors'])), count: 12 });
  const selection = { tables: [12], start: 1, end: 12, multipliers: [13, 17, 19], order: 'shuffled', rounds: 1 };
  const store = factorLearn => ({ settings: {}, selection, factorLearn });
  const fl = P.emptyFactorLearn();
  fl.mode = 'learn';
  const learn = buildStudy(onlyFactors, store(fl), emptyMastery())[0];
  assert.equal(learn.questions.length, 12);
  assert.ok(learn.questions.every(q => q.skill === 'all-factors' && [156, 204, 228].some(n => (q.fp?.n ?? q.data?.value) === n)));
  assert.ok(!learn.questions.some(q => q.angle === 'test'));
  fl.mode = 'test';
  const test = buildStudy(onlyFactors, store(fl), emptyMastery())[0];
  assert.equal(test.questions.length, 12);
  assert.ok(test.questions.every(q => q.format === 'multi' && q.prompt.startsWith('Select all factors')));
  fl.settings = P.normaliseFactorSettings({ targetsFrom: 'custom', custom: [36] });
  const custom = buildStudy(onlyFactors, store(fl), emptyMastery())[0];
  assert.ok(custom.questions.every(q => q.data.value === 36 && q.answer.length === 9));
  // Old data without Learn state keeps the original exercise.
  const legacy = buildStudy(onlyFactors, store(undefined), emptyMastery())[0];
  assert.equal(legacy.questions.length, 12);
  assert.ok(legacy.questions.every(q => q.format === 'multi'));
});

test('testQuestions covers every factor and nothing is preselected', () => {
  for (const q of testQuestions([156, 204, 228], 6)) {
    assert.deepEqual(q.answer, E.uniqueFactors(q.data.value));
    assert.ok(q.options.length > q.answer.length);
  }
});
