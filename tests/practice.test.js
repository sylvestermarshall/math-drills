import test from 'node:test';
import assert from 'node:assert/strict';
import { skills, getSkill, defaultSettings, settingsFor, formatChoices } from '../js/skills.js';
import { buildFacts, validateSelection, describeSelection, factFromId } from '../js/facts.js';
import { buildQuestion, canBeFalse, isCorrect } from '../js/generators.js';
import { createScheduler, createTruthPlanner } from '../js/scheduler.js';
import { applyAttempt, factSummary, sortFacts, sessionTotals, aggregateSessions, importHistory, RECENT } from '../js/stats.js';
import { resolveSource, defaultLocal, normaliseLocal, sourceKind, sourceLines } from '../js/config.js';
import { validateNumbers, numberRanges, RULE_DIVISORS } from '../js/numbers.js';
import { buildNumberQuestion, freshNumberQuestion } from '../js/generators.js';
import { factors, primeFactors, isPrime, hcf, lcm, power, multiples } from '../js/math.js';

const selection = overrides => ({ tables: [9], start: 13, end: 17, order: 'shuffled', rounds: 3, ...overrides });
const bruteFactors = n => Array.from({ length: n }, (_, i) => i + 1).filter(d => n % d === 0);

function play(skillId, chosen, settings) {
  const facts = buildFacts(chosen);
  const scheduler = createScheduler({ items: facts, order: chosen.order, rounds: chosen.rounds, planRound: createTruthPlanner(canBeFalse(skillId)) });
  const questions = [];
  for (let entry; (entry = scheduler.next()) && questions.length < 500;) {
    questions.push({ entry, fact: entry.item, q: buildQuestion(skillId, entry.item, settings, entry.truth) });
  }
  return questions;
}

function checkQuestion(skillId, fact, q) {
  const { table, multiplier, product } = fact;
  assert.equal(q.factId, fact.id);
  assert.equal(isCorrect(q, q.answer), true);
  if (['multiplication', 'find-multiples'].includes(skillId)) assert.equal(q.answer, product);
  if (skillId === 'division') assert.ok([multiplier, table].includes(q.answer));
  if (skillId === 'pairs') assert.ok([multiplier, table].includes(q.answer));
  if (['divisibility', 'rules', 'factors', 'multiples'].includes(skillId)) {
    const { value, d } = q.data;
    assert.ok(value > 0 && d > 0);
    assert.equal(q.answer, value % d === 0);
    // False examples stay close to the fact's own numbers.
    if (skillId === 'factors') assert.equal(value, product);
    else {
      assert.equal(d, table);
      assert.ok(Math.abs(value - product) <= 100);
    }
  }
  if (skillId === 'all-factors') {
    assert.deepEqual(q.answer, bruteFactors(product));
    assert.ok(q.answer.every(v => q.options.includes(v)));
    assert.ok(q.options.some(v => !q.answer.includes(v)));
  }
  if (q.options) {
    assert.equal(new Set(q.options).size, q.options.length);
    assert.ok(q.options.every(v => Number.isInteger(v) && v > 0));
    if (q.format === 'choice') assert.equal(q.options.filter(v => v === q.answer).length, 1);
  }
}

test('table 9, 13–17, 3 rounds: every exercise and format uses exactly those facts', () => {
  const chosen = selection();
  assert.deepEqual(buildFacts(chosen).map(f => f.product), [117, 126, 135, 144, 153]);
  for (const skill of skills) {
    for (const format of formatChoices(skill)) {
      for (let run = 0; run < 40; run++) {
        const settings = { ...defaultSettings(skill), format };
        if (skill.option) settings[skill.option.key] = run % 2 ? 'both' : Object.keys(skill.option.values)[run % 3];
        const questions = play(skill.id, chosen, settings);
        assert.equal(questions.length, 15);
        for (let round = 0; round < 3; round++) {
          const ids = questions.slice(round * 5, round * 5 + 5).map(item => item.fact.id);
          assert.equal(new Set(ids).size, 5);
        }
        questions.forEach(({ fact, q }) => checkQuestion(skill.id, fact, q));
        questions.forEach(({ fact }, i) => i && assert.notEqual(fact.id, questions[i - 1].fact.id));
      }
    }
  }
});

test('recognition rounds are balanced and each fact is asked both ways', () => {
  for (const skillId of ['divisibility', 'rules', 'factors', 'multiples']) {
    for (let run = 0; run < 100; run++) {
      const questions = play(skillId, selection(), defaultSettings(getSkill(skillId)));
      const byFact = Map.groupBy(questions, item => item.fact.id);
      for (const items of byFact.values()) assert.equal(new Set(items.map(item => item.q.answer)).size, 2);
      for (let round = 0; round < 3; round++) {
        const yes = questions.slice(round * 5, round * 5 + 5).filter(item => item.q.answer).length;
        assert.ok(yes >= 1 && yes <= 4, `round had ${yes} true statements`);
      }
    }
  }
});

test('multiple, single and non-consecutive selections', () => {
  const tables = selection({ tables: [17, 7, 13, 9], start: 1, end: 20, rounds: 2 });
  assert.equal(buildFacts(tables).length, 80);
  for (const skill of skills) play(skill.id, tables, defaultSettings(skill)).forEach(({ fact, q }) => checkQuestion(skill.id, fact, q));
  const single = selection({ start: 13, end: 13 });
  for (const skill of skills) assert.equal(play(skill.id, single, defaultSettings(skill)).length, 3);
  const one = selection({ tables: [1], start: 1, end: 1 });
  for (const skill of skills) play(skill.id, one, defaultSettings(skill)).forEach(({ fact, q }) => checkQuestion(skill.id, fact, q));
  const large = selection({ tables: [999], start: 999, end: 999, rounds: 1 });
  for (const skill of skills) play(skill.id, large, defaultSettings(skill)).forEach(({ fact, q }) => checkQuestion(skill.id, fact, q));
});

test('sequential order, unlimited rounds, and repeats that do not use scheduled places', () => {
  const ordered = createScheduler({ items: buildFacts(selection()), order: 'sequential', rounds: 2 });
  const seen = [];
  for (let entry; (entry = ordered.next());) seen.push(entry.item.multiplier);
  assert.deepEqual(seen, [13, 14, 15, 16, 17, 13, 14, 15, 16, 17]);

  const unlimited = createScheduler({ items: buildFacts(selection()), rounds: 0 });
  for (let i = 0; i < 1000; i++) assert.ok(unlimited.next());
  assert.equal(unlimited.total, 0);

  const repeating = createScheduler({ items: buildFacts(selection()), rounds: 2 });
  const first = repeating.next();
  repeating.addExtra({ factId: first.item.id }, first.item.id);
  const rest = [];
  for (let entry; (entry = repeating.next());) rest.push(entry);
  assert.equal(rest.filter(e => !e.extra).length, 9);
  assert.equal(rest.findIndex(e => e.extra), 4, 'the repeat comes after round one');
});

test('division and factor pairs can be reversed', () => {
  const [fact] = buildFacts(selection());
  const division = direction => buildQuestion('division', fact, { format: 'numeric', direction });
  assert.equal(division('table').prompt, '117 ÷ 9 = ?');
  assert.equal(division('multiplier').prompt, '117 ÷ 13 = ?');
  assert.equal(division('multiplier').answer, 9);
  const pairs = missing => buildQuestion('pairs', fact, { format: 'blank', missing });
  assert.equal(pairs('multiplier').prompt, '9 × ___ = 117');
  assert.equal(pairs('table').prompt, '___ × 13 = 117');
});

test('rule steps isolate the intermediate step only where a rule exists', () => {
  const nine = buildQuestion('rules', factFromId('mul:9x16'), { format: 'steps' }, true);
  assert.equal(nine.steps[0].prompt, 'What is the sum of the digits of 144?');
  assert.equal(nine.steps[0].answer, 9);
  assert.equal(nine.steps[1].answer, true);
  const thirteen = buildQuestion('rules', factFromId('mul:13x17'), { format: 'steps' }, true);
  assert.equal(thirteen.steps, undefined);
  assert.equal(thirteen.format, 'boolean');
});

test('selection validation and summary', () => {
  assert.equal(validateSelection(selection()), '');
  for (const bad of [{ tables: [] }, { tables: [0] }, { tables: [2.5] }, { start: 18 }, { start: null }, { end: 1000 }, { rounds: null }, { rounds: -1 }, { rounds: 101 }, { tables: [1, 2, 3], start: 1, end: 999 }]) {
    assert.ok(validateSelection(selection(bad)), JSON.stringify(bad));
  }
  assert.equal(describeSelection(selection()).short, 'Table 9 · 13–17 · 5 facts · 3 rounds · Shuffled');
  assert.equal(describeSelection(selection()).questions, '15 questions');
  assert.equal(buildFacts({ factIds: ['mul:7x8', 'mul:13x16', 'nonsense'] }).length, 2);
});

test('old per-skill settings are read safely', () => {
  const skill = getSkill('rules');
  const old = { difficulty: 'hard', min: 1000, max: 9999, divisors: '2,3', count: 50, format: 'rapid', duration: 5, repeat: true };
  assert.deepEqual(settingsFor(skill, old), { useGlobal: true, format: 'rapid', duration: 5, questionTimer: 0, repeat: true, review: false });
  assert.equal(settingsFor(skill, { format: 'numeric' }).format, 'boolean');
});

const attempt = overrides => ({ factId: 'mul:9x17', skill: 'multiplication', prompt: '9 × 17 = ?', correct: true, skipped: false, revealed: false, answered: true, ms: 1000, at: '2026-01-01T00:00:00.000Z', ...overrides });

test('fact statistics keep exercises separate and combine them', () => {
  const facts = {};
  for (const ms of [1000, 3000, 2000]) applyAttempt(facts, attempt({ ms }));
  applyAttempt(facts, attempt({ skill: 'division', correct: false, ms: 8000, retries: 2 }));
  applyAttempt(facts, attempt({ skill: 'division', correct: false, answered: false, revealed: true, ms: 9000 }));
  applyAttempt(facts, attempt({ skill: 'division', correct: false, answered: false, skipped: true, ms: 100 }));
  const multiplication = factSummary(facts, 'mul:9x17', 'multiplication');
  assert.deepEqual([multiplication.attempts, multiplication.accuracy, multiplication.average, multiplication.median, multiplication.fastest, multiplication.streak], [3, 100, 2000, 2000, 1000, 3]);
  const division = factSummary(facts, 'mul:9x17', 'division');
  assert.deepEqual([division.attempts, division.correct, division.incorrect, division.skipped, division.revealed, division.average, division.status], [3, 0, 2, 1, 1, 8000, 'attention']);
  const all = factSummary(facts, 'mul:9x17');
  assert.deepEqual([all.attempts, all.correct, all.streak, all.average, all.averageCorrect, all.averageIncorrect], [6, 3, 0, 3500, 2000, 8000]);
  const [latest] = factSummary(facts, 'mul:9x17', 'division').recent;
  assert.deepEqual([latest.prompt, latest.at], ['9 × 17 = ?', '2026-01-01T00:00:00.000Z']);
  for (let i = 0; i < 40; i++) applyAttempt(facts, attempt());
  assert.equal(facts['mul:9x17'].exercises.multiplication.recent.length, RECENT);
});

test('missed false examples and thin data do not flag a fact', () => {
  const facts = {};
  for (let i = 0; i < 3; i++) applyAttempt(facts, attempt({ skill: 'factors', expected: true }));
  for (let i = 0; i < 4; i++) applyAttempt(facts, attempt({ skill: 'factors', expected: false, correct: false }));
  assert.equal(factSummary(facts, 'mul:9x17').status, 'ok');
  const thin = {};
  applyAttempt(thin, attempt({ correct: false }));
  assert.equal(factSummary(thin, 'mul:9x17').status, 'unproven');
  const slow = {};
  for (let i = 0; i < 3; i++) applyAttempt(slow, attempt({ ms: 6000 }));
  assert.equal(factSummary(slow, 'mul:9x17').status, 'slow');
});

test('sorting puts thinly practised facts last', () => {
  const row = (multiplier, attempts, accuracy) => ({ fact: { table: 9, multiplier }, summary: { attempts, accuracy, average: 1000, incorrect: 0 } });
  const rows = [row(13, 1, 0), row(14, 5, 90), row(15, 5, 40)];
  assert.deepEqual(sortFacts(rows, 'lowest').map(r => r.fact.multiplier), [15, 14, 13]);
  assert.deepEqual(sortFacts(rows, 'highest').map(r => r.fact.multiplier), [14, 15, 13]);
  assert.deepEqual(sortFacts(rows, 'least').map(r => r.fact.multiplier), [13, 14, 15]);
});

test('history from the previous version is kept and imported once', () => {
  const record = (skill, data, correct) => ({ question: { skill, prompt: 'saved', data, key: 'k' }, correct, skipped: false, ms: 2000 });
  const old = { id: 1, date: '2026-01-01T00:00:00.000Z', skill: 'multiplication', best: 1, duration: 4000, records: [record('multiplication', { a: 9, b: 17 }, true), record('divisibility', { value: 153, d: 9 }, false)] };
  const data = { sessions: [structuredClone(old)], facts: {}, factsImported: false };
  assert.equal(importHistory(data), true);
  assert.equal(importHistory(data), false);
  assert.deepEqual(Object.keys(data.facts), ['mul:9x17']);
  assert.equal(factSummary(data.facts, 'mul:9x17').attempts, 1);
  assert.deepEqual(data.sessions, [old]);
  assert.equal(sessionTotals(old).correct, 1);
  const newer = { best: 3, duration: 1000, totals: { attempts: 2, correct: 2 } };
  assert.deepEqual([aggregateSessions([old, newer]).attempts, aggregateSessions([old, newer]).accuracy], [4, 75]);
});

test('math utility edge cases', () => {
  assert.deepEqual(factors(1), [1]);
  assert.equal(isPrime(1), false);
  assert.equal(isPrime(2), true);
  assert.equal(isPrime(49), false);
  assert.deepEqual(primeFactors(60), [2, 2, 3, 5]);
  assert.equal(hcf(18, 24), 6);
  assert.equal(lcm(8, 12), 24);
  assert.equal(lcm(0, 12), 0);
  assert.equal(power(2, 4), 16);
  assert.deepEqual(multiples(7, 5), [7, 14, 21, 28, 35]);
});

const global = { tables: [9], start: 1, end: 20, order: 'shuffled', rounds: 1 };
const resolve = (id, settings, saved) => resolveSource(getSkill(id), { ...defaultSettings(getSkill(id)), ...settings }, saved, global);

test('every exercise follows the global selection until its toggle is switched off', () => {
  for (const skill of skills) {
    const source = resolve(skill.id, {}, undefined);
    assert.deepEqual([source.scope, source.kind, source.error], ['global', 'facts', '']);
    assert.deepEqual(source.selection, global);
    assert.equal(resolveSource(skill, { useGlobal: true }, { local: { tables: [12] } }, { ...global, tables: [7] }).selection.tables[0], 7);
  }
});

test('local settings are independent and survive switching to global and back', () => {
  const saved = { local: { tables: [12], start: 1, end: 15, order: 'sequential', rounds: 1 } };
  const local = () => resolve('pairs', { useGlobal: false }, saved);
  assert.deepEqual([local().scope, local().selection.tables, local().selection.end], ['custom', [12], 15]);
  assert.equal(resolve('pairs', { useGlobal: true }, saved).selection.tables[0], 9);
  assert.deepEqual(local().selection, saved.local, 'switching back restores it untouched');
  // A global change does not touch an exercise that has local settings, and vice versa.
  const changed = resolveSource(getSkill('pairs'), { useGlobal: false }, saved, { ...global, tables: [7] });
  assert.deepEqual(changed.selection.tables, [12]);
  assert.deepEqual(resolve('multiplication', {}, saved).selection, global);
});

test('first-time local settings start from the global ones', () => {
  assert.deepEqual(defaultLocal('pairs', { ...global, rounds: 3 }), { tables: [9], start: 1, end: 20, order: 'shuffled', rounds: 3 });
  const rules = defaultLocal('rules', global);
  assert.deepEqual([rules.divisors, rules.digits], [[9], [3]]);
  const divisibility = defaultLocal('divisibility', global);
  assert.deepEqual([divisibility.divisors, divisibility.min, divisibility.max], [[9], 9, 180]);
  assert.deepEqual(defaultLocal('all-factors', global), { min: 9, max: 180, count: 20 });
  // Global values with no sensible equivalent fall back to defaults.
  assert.deepEqual(defaultLocal('rules', { ...global, tables: [7, 13] }).divisors, [2, 3, 5, 9, 10]);
  for (const skill of skills) {
    const source = resolve(skill.id, { useGlobal: false }, undefined);
    assert.equal(source.error, '', skill.id);
    assert.equal(source.kind, sourceKind(skill.id));
  }
  assert.equal(normaliseLocal('rules', undefined), null);
});

const rulesConfig = overrides => ({ divisors: [2], digits: [4], min: 1, max: 999999, count: 20, ...overrides });
const askedAbout = q => q.data.d;

test('divisibility rules: a single divisor, with numbers of the chosen length', () => {
  const answers = new Set();
  for (let i = 0; i < 400; i++) {
    const truth = i % 2 === 0;
    const q = buildNumberQuestion('rules', rulesConfig(), { format: 'boolean' }, truth);
    assert.equal(askedAbout(q), 2);
    assert.ok(q.data.value >= 1000 && q.data.value <= 9999);
    assert.equal(q.answer, q.data.value % 2 === 0);
    assert.equal(q.answer, truth);
    assert.match(q.prompt, /^Is [\d,]+ divisible by 2\?$/);
    answers.add(q.answer);
  }
  assert.equal(answers.size, 2);
});

test('divisibility rules: several divisors and several digit lengths are all used', () => {
  const config = rulesConfig({ divisors: [2, 3, 5], digits: [2, 5, 6] });
  const divisors = new Set(), lengths = new Set();
  for (let i = 0; i < 600; i++) {
    const q = buildNumberQuestion('rules', config, { format: 'boolean' }, Math.random() < 0.5);
    divisors.add(q.data.d);
    lengths.add(String(q.data.value).length);
    assert.ok([2, 3, 5].includes(q.data.d));
    assert.ok([2, 5, 6].includes(String(q.data.value).length));
    assert.equal(q.answer, q.data.value % q.data.d === 0);
  }
  assert.deepEqual([...divisors].sort(), [2, 3, 5]);
  assert.deepEqual([...lengths].sort(), [2, 5, 6]);
});

test('a local session is balanced and avoids immediate repeats', () => {
  const config = rulesConfig({ divisors: [2, 3, 5], digits: [3, 4] });
  for (let run = 0; run < 50; run++) {
    const slots = Array.from({ length: 20 }, (_, i) => ({ id: `n${i}` }));
    const scheduler = createScheduler({ items: slots, order: 'sequential', rounds: 1, planRound: createTruthPlanner() });
    let yes = 0, count = 0, recent = [];
    for (let entry; (entry = scheduler.next());) {
      const q = freshNumberQuestion('rules', config, { format: 'boolean' }, entry.truth, recent);
      yes += q.answer ? 1 : 0;
      count++;
      assert.ok(!recent.includes(q.key), 'repeated a recent question');
      recent = [...recent.slice(-9), q.key];
    }
    assert.equal(count, 20);
    assert.ok(yes >= 8 && yes <= 12, `${yes} yes answers`);
  }
});

test('other number-based exercises respect their local settings', () => {
  const config = { divisors: [7, 8], digits: [], min: 50, max: 99, count: 20 };
  for (const skillId of ['divisibility', 'factors', 'multiples']) {
    for (let i = 0; i < 200; i++) {
      const q = buildNumberQuestion(skillId, config, { format: 'boolean' }, i % 2 === 0);
      assert.ok([7, 8].includes(q.data.d));
      assert.ok(q.data.value >= 50 && q.data.value <= 99);
      assert.equal(q.answer, q.data.value % q.data.d === 0);
    }
  }
  for (let i = 0; i < 100; i++) {
    const q = buildNumberQuestion('all-factors', { min: 30, max: 40, count: 10 }, { format: 'multi' });
    const n = q.data.value;
    assert.ok(n >= 30 && n <= 40);
    assert.deepEqual(q.answer, bruteFactors(n));
    assert.ok(q.answer.every(v => q.options.includes(v)) && q.options.some(v => !q.answer.includes(v)));
  }
  const steps = buildNumberQuestion('rules', rulesConfig({ divisors: [9], digits: [3] }), { format: 'steps' }, true);
  assert.equal(steps.steps[0].answer, String(steps.data.value).split('').reduce((a, d) => a + +d, 0));
});

test('number settings are validated', () => {
  const ok = { divisors: [2], digits: [], min: 10, max: 99, count: 20 };
  assert.equal(validateNumbers('divisibility', ok), '');
  const bad = [
    { divisors: [] }, { divisors: [1] }, { divisors: [101] }, { divisors: [2.5] }, { min: 0 }, { min: 50, max: 10 }, { max: 10000 }, { min: NaN },
    { digits: [5] }, { digits: [3], max: 99 }, { count: 7 }, { min: 5, max: 5, divisors: [5] }, { min: 4, max: 4, divisors: [5] }, { min: 6, max: 6, divisors: [2] }
  ];
  for (const overrides of bad) assert.ok(validateNumbers('divisibility', { ...ok, ...overrides }), JSON.stringify(overrides));
  assert.ok(validateNumbers('rules', rulesConfig({ digits: [] })));
  assert.ok(validateNumbers('rules', rulesConfig({ digits: [1] })));
  assert.ok(validateNumbers('rules', rulesConfig({ divisors: [7] })));
  assert.equal(validateNumbers('rules', rulesConfig({ divisors: RULE_DIVISORS, digits: [2, 3, 4, 5, 6] })), '');
  assert.ok(validateNumbers('all-factors', { min: 20, max: 10, count: 10 }));
  assert.equal(validateNumbers('all-factors', { min: 1, max: 1, count: 0 }), '');
  assert.deepEqual(numberRanges({ min: 1, max: 999999, digits: [2, 4] }), [[10, 99], [1000, 9999]]);
  assert.deepEqual(sourceLines({ kind: 'numbers', skill: 'rules', config: rulesConfig({ divisors: [2, 3], digits: [4, 5] }) }), ['Divisors 2, 3', '4, 5-digit numbers', '20 questions']);
});
