// The factor-teaching engine. Pure arithmetic and text templates: no AI, no network, no DOM.
//
// A target number n has factor pairs [lo, hi] with lo × hi = n. A *route* explains how to reach one
// pair from something already known, by a *strategy*. A *lesson* is a route turned into small
// interactive steps with expected answers, hints and a final relationship. Nothing is written by
// hand per number: every sentence is a template filled in with the numbers involved.
import { rules as divisibilityRules } from '../data/divisibilityGuide.js';

export const MAX_TARGET = 9999;

export const fmt = n => n.toLocaleString('en-US');
export const pairKey = (a, b) => (a <= b ? `${a}x${b}` : `${b}x${a}`);
export const parsePairKey = key => key.split('x').map(Number);
export const pairText = ([a, b]) => `${fmt(a)} × ${fmt(b)}`;

// ---------- factor discovery ----------

// Every factor pair once, smallest factor first. Only divisors up to √n are tried.
export function factorPairs(n) {
  const pairs = [];
  for (let d = 1; d * d <= n; d++) if (n % d === 0) pairs.push([d, n / d]);
  return pairs;
}

export const uniqueFactors = n => [...new Set(factorPairs(n).flat())].sort((a, b) => a - b);
export const isFactor = (n, d) => Number.isInteger(d) && d > 0 && n % d === 0;
export const divisorsOf = n => uniqueFactors(n);

// The whole numbers on either side of √n.
export function sqrtBoundary(n) {
  let lo = Math.floor(Math.sqrt(n));
  while (lo * lo > n) lo--;
  while ((lo + 1) * (lo + 1) <= n) lo++;
  const perfect = lo * lo === n;
  return { n, lo, hi: perfect ? lo : lo + 1, loSquare: lo * lo, hiSquare: perfect ? n : (lo + 1) * (lo + 1), perfect };
}

export const isIdentity = ([a]) => a === 1;

// ---------- routes: one pair reached from another ----------

// Both orientations of a known pair, with the factor that gets divided first.
const orientations = ([a, b]) => (a === b ? [[a, b]] : [[a, b], [b, a]]);

// A transfer: divide `from[0]` by D and multiply `from[1]` by D. Returns the new pair, sorted.
export const transfer = ([A, B], D) => {
  const x = A / D;
  const y = B * D;
  return [Math.min(x, y), Math.max(x, y)];
};

// Every transfer from a known pair to the target pair.
export function transferRoutes(known, target) {
  const routes = [];
  for (const [A, B] of orientations(known)) {
    for (let D = 2; D <= A; D++) {
      if (A % D !== 0) continue;
      const to = transfer([A, B], D);
      if (pairKey(...to) === pairKey(...target)) routes.push({ from: [A, B], D, to });
    }
  }
  return routes;
}

// A route's arithmetic must hold with whole numbers, or it is never shown.
export function validRoute(route, n) {
  const [a, b] = route.to;
  if (![a, b, ...(route.from || [])].every(Number.isInteger)) return false;
  if (a * b !== n) return false;
  if (route.from) {
    const [A, B] = route.from;
    if (A * B !== n || route.D < 2 || A % route.D !== 0 || (A / route.D) * (B * route.D) !== n) return false;
  }
  return true;
}

const ruleText = d => divisibilityRules.find(r => r.d === d)?.rule || '';

// ---------- divisibility checks (reusing the exercise's rules) ----------

const digitsOf = n => String(n).split('').map(Number);
const sumOf = list => list.reduce((a, b) => a + b, 0);

const lastDigits = (n, k) => n % 10 ** k;
const altDiff = n => Math.abs(sumOf(digitsOf(n).map((v, i) => (i % 2 ? -v : v))));

// Steps that decide whether d divides n, in the style of the existing divisibility rules.
// Each step is a question with an expected answer; `line` is the sentence shown once answered.
export function divisibilityChecks(n, d) {
  const yes = isFactor(n, d);
  const ask = (prompt, answer, line, hints = [], input = typeof answer === 'boolean' ? 'boolean' : 'numeric') => ({ prompt, answer, input, line, hints });
  const sum = sumOf(digitsOf(n));
  const digitSumLine = digitsOf(n).join(' + ');
  switch (d) {
    case 2: {
      const last = lastDigits(n, 1);
      return { rule: ruleText(2), steps: [
        ask(`What is the last digit of ${fmt(n)}?`, last, `The last digit of ${fmt(n)} is ${last}.`, ['Look at the digit on the far right.']),
        ask(`Is ${last} even?`, last % 2 === 0, last % 2 === 0 ? `${last} is even, so ${fmt(n)} is divisible by 2.` : `${last} is odd, so ${fmt(n)} is not divisible by 2.`, ['Even numbers end in 0, 2, 4, 6 or 8.'])
      ] };
    }
    case 3: case 9: {
      return { rule: ruleText(d), steps: [
        ask(`What is ${digitSumLine}?`, sum, `${digitSumLine} = ${sum}.`, ['Add the digits one at a time.']),
        ask(`Is ${sum} divisible by ${d}?`, sum % d === 0, sum % d === 0 ? `${sum} is divisible by ${d}, so ${fmt(n)} is divisible by ${d}.` : `${sum} is not divisible by ${d}, so ${fmt(n)} is not divisible by ${d}.`, [`Count in ${d}s: ${[1, 2, 3, 4].map(i => d * i).join(', ')}…`])
      ] };
    }
    case 4: {
      const tail = lastDigits(n, 2);
      return { rule: ruleText(4), steps: [
        ask(`What number do the last two digits of ${fmt(n)} make?`, tail, `The last two digits are ${String(tail).padStart(n >= 100 ? 2 : 1, '0')}.`, ['Only the last two digits matter for 4.']),
        ask(`Is ${tail} divisible by 4?`, tail % 4 === 0, tail % 4 === 0 ? `${tail} is divisible by 4, so ${fmt(n)} is divisible by 4.` : `${tail} is not divisible by 4, so ${fmt(n)} is not divisible by 4.`, ['Halve it twice. If you still have whole numbers, it works.'])
      ] };
    }
    case 5: {
      const last = lastDigits(n, 1);
      return { rule: ruleText(5), steps: [
        ask(`What is the last digit of ${fmt(n)}?`, last, `The last digit is ${last}.`, ['Look at the digit on the far right.']),
        ask(`Is ${last} a 0 or a 5?`, last === 0 || last === 5, yes ? `${fmt(n)} ends in ${last}, so it is divisible by 5.` : `${fmt(n)} does not end in 0 or 5, so it is not divisible by 5.`, ['Numbers divisible by 5 end in 0 or 5.'])
      ] };
    }
    case 6: {
      const even = n % 2 === 0;
      return { rule: ruleText(6), steps: [
        ask(`Is ${fmt(n)} even?`, even, even ? `${fmt(n)} is even, so it is divisible by 2.` : `${fmt(n)} is odd, so it is not divisible by 2, and so not by 6.`, ['Look at the last digit.']),
        ask(`What is ${digitSumLine}?`, sum, `${digitSumLine} = ${sum}.`, ['Add the digits one at a time.']),
        ask(`Is ${sum} divisible by 3?`, sum % 3 === 0, sum % 3 === 0 ? `${sum} is divisible by 3, so ${fmt(n)} is divisible by 3.` : `${sum} is not divisible by 3, so ${fmt(n)} is not divisible by 3.`, ['Count in 3s.']),
        ask(`So is ${fmt(n)} divisible by 6?`, yes, yes ? `${fmt(n)} is divisible by both 2 and 3, so it is divisible by 6.` : `${fmt(n)} is not divisible by both 2 and 3, so it is not divisible by 6.`, ['It must pass both tests.'])
      ] };
    }
    case 8: {
      const tail = lastDigits(n, 3);
      return { rule: ruleText(8), steps: [
        ask(`What number do the last three digits of ${fmt(n)} make?`, tail, `The last three digits make ${tail}.`, ['Only the last three digits matter for 8.']),
        ask(`Is ${tail} divisible by 8?`, tail % 8 === 0, tail % 8 === 0 ? `${tail} is divisible by 8, so ${fmt(n)} is divisible by 8.` : `${tail} is not divisible by 8, so ${fmt(n)} is not divisible by 8.`, ['Halve it three times. If you still have whole numbers, it works.'])
      ] };
    }
    case 10: {
      const last = lastDigits(n, 1);
      return { rule: ruleText(10), steps: [
        ask(`What is the last digit of ${fmt(n)}?`, last, `The last digit is ${last}.`, ['Look at the digit on the far right.']),
        ask(`Is the last digit 0?`, last === 0, last === 0 ? `${fmt(n)} ends in 0, so it is divisible by 10.` : `${fmt(n)} does not end in 0, so it is not divisible by 10.`, ['Only numbers ending in 0 are divisible by 10.'])
      ] };
    }
    case 11: {
      const diff = altDiff(n);
      const groups = digitsOf(n);
      return { rule: ruleText(11), steps: [
        ask(`Add every other digit of ${fmt(n)} starting with the first, then do the same with the rest, and subtract. What is the difference?`, diff,
          `(${groups.filter((_, i) => i % 2 === 0).join(' + ')}) − (${groups.filter((_, i) => i % 2).join(' + ') || '0'}) gives a difference of ${diff}.`, ['Two groups of alternating digits. Find each sum, then subtract the smaller from the larger.']),
        ask(`Is ${diff} 0 or a multiple of 11?`, diff % 11 === 0, diff % 11 === 0 ? `${diff} is a multiple of 11, so ${fmt(n)} is divisible by 11.` : `${diff} is not a multiple of 11, so ${fmt(n)} is not divisible by 11.`, ['0, 11, 22, 33…'])
      ] };
    }
    default: {
      const r = n % d;
      const chunk = 10 ** Math.max(0, String(Math.floor(n / d)).length - 1);
      return { rule: '', steps: [
        ask(`What is the remainder when ${fmt(n)} is divided by ${fmt(d)}?`, r, r === 0 ? `${fmt(n)} ÷ ${fmt(d)} leaves no remainder, so ${d} is a factor.` : `${fmt(n)} ÷ ${fmt(d)} leaves a remainder of ${r}, so ${d} is not a factor.`,
          [`Find the largest multiple of ${fmt(d)} that does not pass ${fmt(n)}.`, `Try ${fmt(d)} × ${chunk} = ${fmt(d * chunk)}, then see how much is left.`])
      ] };
    }
  }
}

// One sentence on why d is not a factor of n (for wrong candidates).
export const whyNot = (n, d) => (isFactor(n, d) ? '' : divisibilityChecks(n, d).steps.map(s => s.line).join(' '));

// ---------- hints ----------

const partial = answer => {
  const s = String(answer);
  return s.length > 1 ? `${s.slice(0, -1)}_` : '_';
};

// Three levels: the principle, the next operation, part of the calculation. The solution is the fourth.
export const hintSet = (principle, operation, calc, solution) => ({ levels: [principle, operation, calc], solution });

function stepAsk({ prompt, answer, hints, solution, after, input = 'numeric', options }) {
  return { type: 'ask', prompt, answer, input, hints, solution, after, options };
}
const info = text => ({ type: 'info', text });

// ---------- strategies ----------

// An anchor is a pair the user already has some evidence for: { pair, known } (known = demonstrated).
const START = known => (known ? 'You already know that' : 'Let’s start with');

export const STRATEGIES = [
  {
    id: 'halve', name: 'Halving and doubling', priority: 1, short: 'Halve one factor, double the other.',
    principle: 'Halving one factor and doubling the other keeps the product unchanged.',
    find: (n, target, anchors) => findTransfer(n, target, anchors, d => d === 2),
    lesson: (route, ctx) => transferLesson('halve', route, ctx)
  },
  {
    id: 'third', name: 'Dividing by 3 and tripling', priority: 2, short: 'Divide one factor by 3, triple the other.',
    principle: 'Dividing one factor by 3 and multiplying the other by 3 keeps the product unchanged.',
    find: (n, target, anchors) => findTransfer(n, target, anchors, d => d === 3),
    lesson: (route, ctx) => transferLesson('third', route, ctx)
  },
  {
    id: 'transfer', name: 'Transferring a factor', priority: 3, short: 'Divide one factor by D, multiply the other by D.',
    principle: 'Dividing one factor by any whole number and multiplying the other factor by the same number keeps the product unchanged.',
    find: (n, target, anchors) => findTransfer(n, target, anchors, d => d > 3),
    lesson: (route, ctx) => transferLesson('transfer', route, ctx)
  },
  {
    id: 'decompose', name: 'Factor decomposition', priority: 4, short: 'Break a factor into smaller factors and regroup.',
    principle: 'Factors can be regrouped without changing the product.',
    find: (n, target, anchors) => findDecompose(n, target, anchors),
    lesson: (route, ctx) => decomposeLesson(route, ctx)
  },
  {
    id: 'divisible', name: 'Divisibility rules', priority: 5, short: 'Test whether the number divides exactly.',
    principle: 'If a number passes a divisibility test, dividing by it leaves no remainder, and the quotient is its partner.',
    find: (n, target) => (target[0] > 1 ? { strategy: 'divisible', d: target[0], to: target } : null),
    lesson: (route, ctx) => divisibleLesson(route, ctx)
  },
  {
    id: 'systematic', name: 'Systematic search', priority: 6, short: 'Check 1, 2, 3… in order.',
    principle: 'Testing every possible divisor in order, from 1 upwards, cannot miss a factor.',
    find: (n, target) => ({ strategy: 'systematic', d: target[0], to: target }),
    lesson: (route, ctx) => systematicLesson(route, ctx)
  }
];

export const strategyById = id => STRATEGIES.find(s => s.id === id);

function findTransfer(n, target, anchors, wants) {
  let best = null;
  for (const anchor of anchors) {
    for (const r of transferRoutes(anchor.pair, target)) {
      if (!wants(r.D)) continue;
      const route = { ...r, anchor, strategy: null };
      // Known anchors first, then the smaller divisor.
      const rank = (anchor.known ? 0 : 1000) + r.D;
      if (validRoute(route, n) && (!best || rank < best.rank)) best = { ...route, rank };
    }
  }
  return best;
}

function findDecompose(n, target, anchors) {
  let best = null;
  for (const anchor of anchors) {
    for (const [A, B] of orientations(anchor.pair)) {
      for (let q = 2; q < A; q++) {
        if (A % q !== 0) continue;
        const p = A / q;
        if (p < 2) continue;
        const to = [Math.min(p, q * B), Math.max(p, q * B)];
        if (pairKey(...to) !== pairKey(...target) || p * q * B !== n) continue;
        const rank = (anchor.known ? 0 : 1000) + q;
        if (!best || rank < best.rank) best = { from: [A, B], keep: p, group: q, D: q, to, anchor, rank };
      }
    }
  }
  return best;
}

// The transfer family shares one lesson shape.
function transferLesson(kind, route, ctx) {
  const { n } = ctx;
  const [A, B] = route.from;
  const D = route.D;
  const na = A / D;
  const nb = B * D;
  const known = route.anchor?.known;
  const strategy = strategyById(kind);
  const nameOf = { halve: ['half', 'double', 'halve', 'even', '2'], third: ['a third', 'triple', 'divide by 3', 'divisible by 3', '3'] }[kind];
  const askA = kind === 'halve' ? `What is half of ${fmt(A)}?` : kind === 'third' ? `What is ${fmt(A)} ÷ 3?` : `What is ${fmt(A)} ÷ ${D}?`;
  const askB = kind === 'halve' ? `What is double ${fmt(B)}?` : kind === 'third' ? `What is ${fmt(B)} × 3?` : `What is ${fmt(B)} × ${D}?`;
  const why = `${fmt(A)} × ${fmt(B)} = (${fmt(na)} × ${D}) × ${fmt(B)} = ${fmt(na)} × (${D} × ${fmt(B)}) = ${fmt(na)} × ${fmt(nb)}`;
  const intro = `${START(known)} ${fmt(A)} × ${fmt(B)} = ${fmt(n)}.`;
  const reason = kind === 'halve'
    ? `Since ${fmt(A)} is even, we can halve it.`
    : `Since ${fmt(A)} is divisible by ${D}, we can divide it by ${D}.`;
  const lines = [
    intro,
    reason,
    `${fmt(A)} ÷ ${D} = ${fmt(na)}`,
    `To keep the product unchanged, ${kind === 'halve' ? 'double' : `multiply by ${D}`} the other factor.`,
    `${fmt(B)} × ${D} = ${fmt(nb)}`,
    `Therefore, ${fmt(na)} × ${fmt(nb)} = ${fmt(n)}.`,
    strategy.principle
  ];
  const steps = [
    info(`${intro} Let’s discover another factor pair using ${strategy.name.toLowerCase()}.`),
    stepAsk({
      prompt: askA, answer: na,
      hints: [strategy.principle, `Divide ${fmt(A)} by ${D}.`, `${fmt(A)} ÷ ${D} = ${partial(na)}`],
      solution: `${fmt(A)} ÷ ${D} = ${fmt(na)}.`,
      after: `Correct. We have divided ${fmt(A)} by ${D} to get ${fmt(na)}. To preserve the product, the other factor must be multiplied by ${D}.`
    }),
    stepAsk({
      prompt: askB, answer: nb,
      hints: [`The other factor, ${fmt(B)}, must be multiplied by ${D}.`, `Multiply ${fmt(B)} by ${D}.`, `${fmt(B)} × ${D} = ${partial(nb)}`],
      solution: `${fmt(B)} × ${D} = ${fmt(nb)}.`,
      after: `You have discovered another factor pair: ${fmt(A)} × ${fmt(B)} = ${fmt(na)} × ${fmt(nb)} = ${fmt(n)}.`
    }),
    info(`${why}.\n${strategy.principle}`)
  ];
  return { strategyId: kind, nameOf, why, steps, lines, route };
}

function decomposeLesson(route, ctx) {
  const { n } = ctx;
  const [A, B] = route.from;
  const p = route.keep;
  const q = route.group;
  const known = route.anchor?.known;
  const grouped = q * B;
  const lines = [
    `${START(known)} ${fmt(A)} × ${fmt(B)} = ${fmt(n)}.`,
    `${fmt(A)} can be written as ${p} × ${q}.`,
    `So ${p} × ${q} × ${fmt(B)} = ${fmt(n)}.`,
    `Regroup: ${p} × (${q} × ${fmt(B)}) = ${fmt(n)}.`,
    `Therefore, ${p} × ${fmt(grouped)} = ${fmt(n)}.`,
    'Factors can be regrouped without changing the product.'
  ];
  const steps = [
    info(`${lines[0]} ${fmt(A)} is ${p} × ${q}, so we can write ${p} × ${q} × ${fmt(B)} = ${fmt(n)}.`),
    stepAsk({
      prompt: `What is ${q} × ${fmt(B)}?`, answer: grouped,
      hints: ['Regroup: multiply two of the three numbers first.', `Multiply ${q} by ${fmt(B)}.`, `${q} × ${fmt(B)} = ${partial(grouped)}`],
      solution: `${q} × ${fmt(B)} = ${fmt(grouped)}.`,
      after: `So ${p} × (${q} × ${fmt(B)}) = ${p} × ${fmt(grouped)}.`
    }),
    info(`${p} × ${fmt(grouped)} = ${fmt(n)}.\nFactors can be regrouped without changing the product.`)
  ];
  return { strategyId: 'decompose', why: lines[3], steps, lines, route };
}

function divisibleLesson(route, ctx) {
  const { n } = ctx;
  const d = route.d;
  const check = divisibilityChecks(n, d);
  const q = n / d;
  const lines = [`Is ${fmt(n)} divisible by ${d}?`, ...check.steps.map(s => s.line), `${fmt(n)} ÷ ${d} = ${fmt(q)}`, `New factor pair: ${d} × ${fmt(q)} = ${fmt(n)}.`];
  const steps = [info(`Let’s test whether ${fmt(n)} is divisible by ${d}.${check.rule ? `\nRule: ${check.rule}` : ''}`)];
  for (const s of check.steps) {
    steps.push(stepAsk({ prompt: s.prompt, answer: s.answer, input: s.input, hints: [check.rule || 'Work through it one step at a time.', ...s.hints].slice(0, 3), solution: s.line, after: s.line }));
  }
  const dir = n / d;
  steps.push(stepAsk({
    prompt: `${fmt(n)} ÷ ${d} = ?`, answer: dir,
    hints: [`Since ${d} is a factor, dividing by it leaves no remainder.`, `Think: ${d} × ? = ${fmt(n)}.`, `${fmt(n)} ÷ ${d} = ${partial(dir)}`],
    solution: `${fmt(n)} ÷ ${d} = ${fmt(dir)}.`,
    after: `New factor pair: ${d} × ${fmt(dir)} = ${fmt(n)}.`
  }));
  return { strategyId: 'divisible', why: check.rule, steps, lines, route };
}

// Candidates 1, 2, 3… up to the pair's smaller factor, each judged on its own.
function systematicLesson(route, ctx) {
  const { n } = ctx;
  const upto = route.d;
  const from = Math.max(1, upto - 29);
  const steps = [info(`Let’s test the numbers in order${from > 1 ? `, starting near ${from}` : ' from 1'}, and find each partner when a number divides exactly.${from > 1 ? ` Everything below ${from} has been tried already.` : ''}`)];
  const lines = [];
  for (let c = from; c <= upto; c++) {
    const yes = isFactor(n, c);
    const partner = n / c;
    const after = yes ? `Yes: ${c} × ${fmt(partner)} = ${fmt(n)}.` : `No: ${whyNot(n, c)}`;
    lines.push(`${c} → ${yes ? `${c} × ${fmt(partner)}` : 'Not a factor'}`);
    steps.push(stepAsk({
      prompt: `Is ${c} a factor of ${fmt(n)}?`, answer: yes, input: 'boolean',
      hints: [ruleText(c) || 'Try dividing and see whether anything is left over.', `Check ${fmt(n)} ÷ ${c}.`, yes ? `${c} × ? = ${fmt(n)} has a whole-number answer.` : `${fmt(n)} ÷ ${c} leaves a remainder.`],
      solution: after, after
    }));
  }
  return { strategyId: 'systematic', why: '', steps, lines, route };
}

// Why we can stop at √n.
export function sqrtLesson(n) {
  const s = sqrtBoundary(n);
  const lines = s.perfect
    ? [`${s.lo} × ${s.lo} = ${fmt(n)}`, `${fmt(n)} is a perfect square, so ${s.lo} pairs with itself.`, `Check divisors from 1 to ${s.lo}; ${s.lo} must be included, but it appears only once in the list of factors.`]
    : [`${s.lo} × ${s.lo} = ${fmt(s.loSquare)}`, `${s.hi} × ${s.hi} = ${fmt(s.hiSquare)}`, `${fmt(n)} lies between these two square numbers, so √${fmt(n)} lies between ${s.lo} and ${s.hi}.`, `Check divisors from 1 to ${s.lo}.`];
  const why = 'Every factor pair has at least one factor that is less than or equal to √n. If both factors were bigger than √n, their product would be bigger than n.';
  const steps = [];
  if (s.perfect) {
    steps.push(
      info(`Let’s find where to stop when searching for the factors of ${fmt(n)}.`),
      stepAsk({ prompt: `What is ${s.lo} × ${s.lo}?`, answer: n, hints: ['Multiply the number by itself.', `${s.lo} × ${s.lo}`, `${s.lo} × ${s.lo} = ${partial(n)}`], solution: `${s.lo} × ${s.lo} = ${fmt(n)}.`, after: `${fmt(n)} is a perfect square.` }),
      info(`${s.lo} × ${s.lo} = ${fmt(n)}.\n${why}\nSo we only need to check from 1 to ${s.lo}, and ${s.lo} itself must be included.`)
    );
  } else {
    steps.push(
      info(`Let’s find where to stop when searching for the factors of ${fmt(n)}.`),
      stepAsk({ prompt: `What is ${s.lo} × ${s.lo}?`, answer: s.loSquare, hints: ['Multiply the number by itself.', `${s.lo} × ${s.lo}`, `${s.lo} × ${s.lo} = ${partial(s.loSquare)}`], solution: `${s.lo} × ${s.lo} = ${fmt(s.loSquare)}.`, after: `${s.lo} × ${s.lo} = ${fmt(s.loSquare)}, which is less than ${fmt(n)}.` }),
      stepAsk({ prompt: `What is ${s.hi} × ${s.hi}?`, answer: s.hiSquare, hints: ['Multiply the number by itself.', `${s.hi} × ${s.hi}`, `${s.hi} × ${s.hi} = ${partial(s.hiSquare)}`], solution: `${s.hi} × ${s.hi} = ${fmt(s.hiSquare)}.`, after: `${s.hi} × ${s.hi} = ${fmt(s.hiSquare)}, which is more than ${fmt(n)}.` }),
      stepAsk({ prompt: `What is the largest whole number whose square is not more than ${fmt(n)}?`, answer: s.lo, hints: [`Use the two squares you just found: ${fmt(s.loSquare)} and ${fmt(s.hiSquare)}.`, `${fmt(n)} lies between them.`, `The answer is ${partial(s.lo)}.`], solution: `${s.lo}, because ${fmt(s.loSquare)} ≤ ${fmt(n)} < ${fmt(s.hiSquare)}.`, after: `So √${fmt(n)} is between ${s.lo} and ${s.hi}.` }),
      info(`${why}\nSo we only need to check the divisors from 1 to ${s.lo}. Once you have, every pair has been found.`)
    );
  }
  return { strategyId: 'sqrt', name: 'The square root boundary', principle: why, steps, lines, why };
}

// ---------- the sequence of pairs ----------

// Cost of the cheapest route to a pair (lower is simpler), and that route.
export function bestRoute(n, target, anchors) {
  const options = routesTo(n, target, anchors);
  return options[0] || null;
}

// Every strategy that reaches the pair, simplest first.
export function routesTo(n, target, anchors) {
  const out = [];
  for (const s of STRATEGIES) {
    const found = s.find(n, target, anchors);
    if (!found) continue;
    out.push({ ...found, strategy: s.id, to: found.to || target });
  }
  return out;
}

export function buildLesson(n, target, route, anchors) {
  const strategy = strategyById(route.strategy);
  const lesson = strategy.lesson(route, { n, anchors });
  return {
    id: `${n}:${pairKey(...target)}:${route.strategy}`,
    n, pair: target, strategy: strategy.id, name: strategy.name, principle: strategy.principle, short: strategy.short,
    anchor: route.anchor?.pair || null, known: Boolean(route.anchor?.known),
    ...lesson
  };
}

// The next pair to learn, with the route that leads to it.
// `pairs` are the target's unlearned pairs; `anchors` the pairs with some evidence, best first.
export function recommend(n, pairs, anchors) {
  let best = null;
  for (const target of pairs) {
    const routes = routesTo(n, target, anchors);
    const route = routes[0];
    if (!route) continue;
    const strategy = strategyById(route.strategy);
    // Simple strategies first; within a strategy prefer a stronger anchor, then smaller numbers.
    const score = strategy.priority * 1000 + (route.anchor && !route.anchor.known ? 300 : 0) + (route.D || 0) * 10 + target[0] / 100;
    if (!best || score < best.score) best = { target, route, score };
  }
  return best;
}

// ---------- questions about a pair ----------

const shuffleWith = (list, rng) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// Numbers near the target's factors that are NOT factors of n.
export function nonFactorsNear(n, centres, count, rng = Math.random, exclude = []) {
  const pool = [];
  for (const c of centres) for (const off of [1, 2, 3]) pool.push(c + off, c - off);
  const seen = new Set();
  const out = [];
  for (const v of shuffleWith(pool, rng)) {
    if (v < 2 || seen.has(v) || exclude.includes(v) || isFactor(n, v)) continue;
    seen.add(v);
    out.push(v);
    if (out.length === count) return out;
  }
  for (let v = 2; out.length < count && v < n + count + 5; v++) {
    if (!seen.has(v) && !exclude.includes(v) && !isFactor(n, v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

// The ways of asking about a pair. `rel` and `supp` attribution is added by the caller, who knows the repository.
export const ANGLES = ['mulA', 'divB', 'mulB', 'divA', 'isA', 'isB', 'notFactor', 'partner'];

export function pairQuestion(n, pair, angle, rng = Math.random) {
  const [a, b] = pair;
  const base = { skill: 'all-factors', fp: { n, a, b }, angle };
  switch (angle) {
    case 'mulA': return { ...base, format: 'blank', prompt: `${fmt(a)} × ___ = ${fmt(n)}`, answer: b, relKind: ['F', a, b] };
    case 'mulB': return { ...base, format: 'blank', prompt: `___ × ${fmt(b)} = ${fmt(n)}`, answer: a, relKind: ['G', a, b] };
    case 'divA': return { ...base, format: 'numeric', prompt: `${fmt(n)} ÷ ${fmt(a)} = ?`, answer: b, relKind: ['D', a, b] };
    case 'divB': return { ...base, format: 'numeric', prompt: `${fmt(n)} ÷ ${fmt(b)} = ?`, answer: a, relKind: ['D', b, a] };
    case 'isA': return { ...base, format: 'boolean', prompt: `Is ${fmt(a)} a factor of ${fmt(n)}?`, answer: true, suppFactor: true };
    case 'isB': return { ...base, format: 'boolean', prompt: `Is ${fmt(b)} a factor of ${fmt(n)}?`, answer: true, suppFactor: true };
    case 'notFactor': {
      const [wrong] = nonFactorsNear(n, [a, b], 1, rng);
      return { ...base, format: 'boolean', prompt: `Is ${fmt(wrong)} a factor of ${fmt(n)}?`, answer: false, notFactor: wrong };
    }
    case 'partner': {
      const keepA = rng() < 0.5;
      const [given, answer] = keepA ? [a, b] : [b, a];
      const wrong = nonFactorsNear(n, [answer], 3, rng);
      return { ...base, format: 'choice', prompt: `Which number pairs with ${fmt(given)} to make ${fmt(n)}?`, answer, options: shuffleWith([answer, ...wrong], rng) };
    }
    default: throw new Error(`Unknown angle ${angle}`);
  }
}

// A selection question limited to what has been introduced. Every wrong option is a genuine non-factor,
// and no valid factor that has not been introduced is shown at all.
export function selectionQuestion(n, pairs, rng = Math.random) {
  const answer = [...new Set(pairs.flat())].sort((a, b) => a - b);
  const wrong = nonFactorsNear(n, answer, Math.max(3, Math.ceil(answer.length / 2)), rng);
  return { skill: 'all-factors', format: 'multi', prompt: `Select the factors of ${fmt(n)} from the options below.`, answer, options: shuffleWith([...answer, ...wrong], rng), fps: pairs.map(([a, b]) => ({ n, a, b })), data: { value: n }, angle: 'select' };
}

// Test mode: every factor, with plausible wrong options. Never anything partial.
export function testQuestion(n, rng = Math.random) {
  const answer = uniqueFactors(n);
  const wrong = nonFactorsNear(n, answer, Math.max(4, 9 - answer.length), rng);
  return { skill: 'all-factors', format: 'multi', prompt: `Select all factors of ${fmt(n)}.`, answer, options: shuffleWith([...answer, ...wrong], rng), fps: factorPairs(n).map(([a, b]) => ({ n, a, b })), data: { value: n }, angle: 'test' };
}

// How the pairs missed in a test could have been discovered.
export function missedExplanation(n, missedFactors) {
  const missed = new Set(missedFactors);
  return factorPairs(n).filter(([a, b]) => missed.has(a) || missed.has(b)).map(pair => {
    const [a, b] = pair;
    const route = a > 1 ? { strategy: 'divisible', d: a, to: pair } : null;
    const how = a === 1 ? 'Every number is divisible by 1, and 1 pairs with the number itself.' : `${fmt(n)} ÷ ${a} = ${fmt(b)}. ${divisibilityChecks(n, a).steps.map(s => s.line).join(' ')}`;
    return { pair, text: `${pairText(pair)} = ${fmt(n)}`, how, route };
  });
}

// Self-check used by the tests: every lesson's arithmetic.
export function lessonIsValid(lesson, n) {
  if (lesson.pair[0] * lesson.pair[1] !== n) return false;
  if (lesson.route && lesson.route.from && !validRoute(lesson.route, n)) return false;
  return lesson.steps.every(s => s.type === 'info' || (s.hints?.length > 0 && s.answer !== undefined));
}
