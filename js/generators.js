// One generator per exercise. Each turns a shared fact into a question and never invents
// an unrelated one: false examples are small variations of the fact's own numbers.
import { pick, shuffle, factors, divisible } from './math.js';
import { getSkill } from './skills.js';
import { sampleNumber, feasibleDivisors } from './numbers.js';
import { randomInt } from './math.js';
import { inRepo, relId, famId } from './mastery/families.js';
import { factorPairs } from './factors/engine.js';

// Set by the app: tells the generators which question directions the user excluded.
let excluded = () => false;
export const setExclusionCheck = fn => (excluded = fn);
// Which relationship of the 20 × 20 repository a question belongs to (null outside it).
const rel = (type, a, b) => (inRepo(a, b) ? relId(type, a, b) : undefined);

const show = n => n.toLocaleString('en-US');

function choices(answer, candidates) {
  const set = new Set([answer]);
  for (const candidate of shuffle(candidates)) {
    if (set.size === 4) break;
    if (candidate > 0) set.add(candidate);
  }
  for (let step = 1; set.size < 4; step++) set.add(answer + step);
  return shuffle([...set]);
}

const near = (n, offsets) => offsets.flatMap(offset => [n - offset, n + offset]);

// A number close to the product that `table` does not divide.
function nearMiss(product, table, offsets) {
  const candidates = near(product, offsets).filter(n => n > 0 && !divisible(n, table));
  return candidates.length ? pick(candidates) : product + 1;
}

function recognition(fact, truth, offsets, prompt) {
  const d = fact.table;
  const value = truth ? fact.product : nearMiss(fact.product, d, offsets);
  return { prompt: prompt(show(value), d), answer: divisible(value, d), data: { value, d } };
}

// Intermediate step of a divisibility rule, where a short one exists.
const digits = n => String(n).split('').map(Number);
const sum = list => list.reduce((a, b) => a + b, 0);
const rules = {
  2: ['What is the last digit of', n => n % 10],
  3: ['What is the sum of the digits of', n => sum(digits(n))],
  4: ['What number do the last two digits make in', n => n % 100],
  5: ['What is the last digit of', n => n % 10],
  8: ['What number do the last three digits make in', n => n % 1000],
  9: ['What is the sum of the digits of', n => sum(digits(n))],
  10: ['What is the last digit of', n => n % 10],
  11: ['What is the difference between the two alternating digit sums of', n => Math.abs(sum(digits(n).map((v, i) => (i % 2 ? -v : v))))]
};
export const hasRuleSteps = table => Boolean(rules[table]);

// Adds the intermediate step of a divisibility rule to a question about divisibility by data.d.
function withRuleSteps(q, format) {
  const rule = rules[q.data.d];
  if (format !== 'steps' || !rule) return q;
  const [ask, reduce] = rule;
  const { value, d } = q.data;
  q.steps = [
    { prompt: `${ask} ${show(value)}?`, input: 'numeric', answer: reduce(value) },
    { prompt: `So is ${show(value)} divisible by ${d}?`, input: 'boolean', answer: q.answer }
  ];
  return q;
}

// Every factor of `value`, with plausible numbers that are not. `hints` are numbers worth
// placing distractors next to, besides the factors themselves.
function allFactors(value, hints = []) {
  const answer = factors(value);
  const nearby = [...answer, ...hints].flatMap(n => near(n, [1, 2]));
  const wrong = new Set(shuffle([...new Set(nearby)].filter(n => n > 0 && !divisible(value, n))));
  const wanted = Math.max(4, 9 - answer.length);
  const distractors = [...wrong].slice(0, wanted);
  for (let n = 2; distractors.length < wanted; n++) {
    if (!divisible(value, n) && !wrong.has(n)) distractors.push(n);
  }
  return { prompt: `Select all factors of ${show(value)}.`, answer, options: shuffle([...answer, ...distractors]), data: { value }, angle: 'test', fps: factorPairs(value).map(([a, b]) => ({ n: value, a, b })) };
}

const generators = {
  multiplication(fact, { format }) {
    const { table: a, multiplier: b, product } = fact;
    const q = { prompt: `${a} × ${b} = ${format === 'blank' ? '___' : '?'}`, answer: product, rel: rel('M', a, b) };
    if (format === 'choice') q.options = choices(product, [product - a, product + a, product - b, product + b, product - 10, product + 10]);
    return q;
  },

  division(fact, { format, settings }) {
    const open = ['table', 'multiplier'].filter(d => !excluded(d === 'table' ? rel('D', fact.table, fact.multiplier) : rel('D', fact.multiplier, fact.table)));
    const direction = settings.direction === 'both' ? pick(open.length ? open : ['table', 'multiplier']) : settings.direction;
    const [divisor, quotient] = direction === 'multiplier' ? [fact.multiplier, fact.table] : [fact.table, fact.multiplier];
    const q = { prompt: `${show(fact.product)} ÷ ${divisor} = ?`, answer: quotient, rel: rel('D', divisor, quotient) };
    if (format === 'choice') q.options = choices(quotient, near(quotient, [1, 2, 3]));
    return q;
  },

  divisibility(fact, { truth }) {
    return recognition(fact, truth, [1, 2, 3], (value, d) => `Is ${value} divisible by ${d}?`);
  },

  rules(fact, { format, truth }) {
    return withRuleSteps(recognition(fact, truth, [1, 10, 100], (value, d) => `Is ${value} divisible by ${d}?`), format);
  },

  factors(fact, { truth }) {
    const value = fact.product;
    let d;
    if (truth) {
      const own = [fact.table, fact.multiplier].filter(n => n > 1);
      d = own.length ? pick(own) : 1;
    } else {
      const candidates = [...near(fact.table, [1, 2]), ...near(fact.multiplier, [1, 2])].filter(n => n > 1 && !divisible(value, n));
      d = candidates.length ? pick(candidates) : value + 1;
    }
    return { prompt: `Is ${d} a factor of ${show(value)}?`, answer: divisible(value, d), data: { value, d } };
  },

  multiples(fact, { truth }) {
    return recognition(fact, truth, [1, 2], (value, d) => `Is ${value} a multiple of ${d}?`);
  },

  'all-factors'(fact) {
    return allFactors(fact.product, [fact.table, fact.multiplier]);
  },

  'find-multiples'(fact, { format }) {
    const { table, multiplier, product } = fact;
    const q = { prompt: `What is positive multiple #${multiplier} of ${table}?`, answer: product };
    if (format === 'choice') q.options = choices(product, near(product, [table, table * 2, 1]));
    return q;
  },

  pairs(fact, { format, settings }) {
    const open = ['multiplier', 'table'].filter(d => !excluded(rel(d === 'table' ? 'G' : 'F', fact.table, fact.multiplier)));
    const missing = settings.missing === 'both' ? pick(open.length ? open : ['multiplier', 'table']) : settings.missing;
    const answer = missing === 'table' ? fact.table : fact.multiplier;
    const prompt = missing === 'table' ? `___ × ${fact.multiplier} = ${show(fact.product)}` : `${fact.table} × ___ = ${show(fact.product)}`;
    const q = { prompt, answer, rel: rel(missing === 'table' ? 'G' : 'F', fact.table, fact.multiplier) };
    if (format === 'choice') q.options = choices(answer, near(answer, [1, 2, 3]));
    return q;
  }
};

// Only these exercises can be unable to form a false statement (everything divides by 1).
export const canBeFalse = skillId => fact => !(['divisibility', 'rules', 'multiples'].includes(skillId) && fact.table === 1);

export function buildQuestion(skillId, fact, settings, truth = Math.random() < 0.5) {
  const skill = getSkill(skillId);
  const format = settings.format === 'mixed' ? pick(skill.formats) : settings.format;
  const usableTruth = truth || !canBeFalse(skillId)(fact);
  const q = { skill: skillId, factId: fact.id, format: format === 'steps' ? 'boolean' : format, ...generators[skillId](fact, { format, truth: usableTruth, settings }) };
  // Recognition and find-multiples questions only count (as supplementary evidence) when the statement is true.
  if (['divisibility', 'factors', 'multiples', 'find-multiples'].includes(skillId) && inRepo(fact.table, fact.multiplier) && (skillId === 'find-multiples' || q.answer === true)) {
    q.supp = { skill: skillId, fam: famId(fact.table, fact.multiplier) };
  }
  q.key = JSON.stringify([q.steps ? 'steps' : '', q.prompt, q.answer]);
  return q;
}

// Questions built from a local number configuration (divisors and a number range) instead of facts.
const numberPrompts = {
  divisibility: (value, d) => `Is ${show(value)} divisible by ${d}?`,
  rules: (value, d) => `Is ${show(value)} divisible by ${d}?`,
  multiples: (value, d) => `Is ${show(value)} a multiple of ${d}?`,
  factors: (value, d) => `Is ${d} a factor of ${show(value)}?`
};

export function buildNumberQuestion(skillId, config, settings, truth = Math.random() < 0.5) {
  const skill = getSkill(skillId);
  const format = settings.format === 'mixed' ? pick(skill.formats) : settings.format;
  let q;
  if (skillId === 'all-factors') {
    q = allFactors(randomInt(config.min, config.max));
  } else {
    const pool = feasibleDivisors(config, truth);
    const wanted = pool.length ? truth : !truth;
    const d = pick(pool.length ? pool : feasibleDivisors(config, wanted));
    const value = sampleNumber(config, d, wanted);
    q = withRuleSteps({ prompt: numberPrompts[skillId](value, d), answer: divisible(value, d), data: { value, d } }, skillId === 'rules' ? format : null);
  }
  q = { skill: skillId, format: format === 'steps' ? 'boolean' : format, ...q };
  q.key = JSON.stringify([q.steps ? 'steps' : '', q.prompt, q.answer]);
  return q;
}

// A number-based question that is not among the `recent` keys, where the settings allow one.
export function freshNumberQuestion(skillId, config, settings, truth, recent = []) {
  let q;
  for (let attempt = 0; attempt < 12; attempt++) {
    q = buildNumberQuestion(skillId, config, settings, truth);
    if (!recent.includes(q.key)) break;
  }
  return q;
}

export function isCorrect(q, value) {
  if (Array.isArray(q.answer)) return Array.isArray(value) && value.length === q.answer.length && q.answer.every(v => value.includes(v));
  return value === q.answer;
}

const plain = answer => (Array.isArray(answer) ? answer.join(', ') : typeof answer === 'boolean' ? (answer ? 'Yes' : 'No') : String(answer));

export const answerText = q => (q.steps ? q.steps.map(step => plain(step.answer)).join(', then ') : plain(q.answer));
