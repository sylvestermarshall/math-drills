// Turns the factor-learning state into lists of questions for the practice screen (Learn practice,
// Test mode with chosen numbers, and Study Mode). Nothing here touches the page.
import { factorPairs, pairKey, isIdentity, ANGLES, pairQuestion, selectionQuestion, testQuestion, parsePairKey } from './engine.js';
import { overview, openTarget, attribute, seedPairs, targetOf } from './progress.js';

// Which numbers an exercise may use, according to the learner's settings.
//   custom numbers  → exactly those
//   facts source    → the products of the selected facts (table × multiplier), each remembered with its starting pair
//   number range    → a spread of the numbers in the range
export function resolveTargets(fl, source, facts = []) {
  const s = fl.settings;
  if (s.targetsFrom === 'custom') {
    if (!s.custom.length) return { targets: [], error: 'Type at least one number in “Custom numbers”, or use your existing settings.' };
    return { targets: s.custom.map(n => ({ n, seeds: [] })) };
  }
  if (source?.kind === 'numbers') {
    const { min, max } = source.config;
    const all = [];
    for (let n = min; n <= max; n++) all.push(n);
    const step = Math.max(1, Math.ceil(all.length / 60));
    return { targets: all.filter((_, i) => i % step === 0).map(n => ({ n, seeds: [] })) };
  }
  const byProduct = new Map();
  for (const f of facts) {
    if (!byProduct.has(f.product)) byProduct.set(f.product, []);
    byProduct.get(f.product).push(f);
  }
  if (!byProduct.size) return { targets: [], error: 'There are no facts selected. Choose some in your settings, or type custom numbers.' };
  return { targets: [...byProduct].sort((a, b) => a[0] - b[0]).map(([n, list]) => ({ n, seeds: seedPairs(n, list) })), error: '' };
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

// Questions on the pairs a learner is working on, and the selection question that grows as pairs are added.
export function practiceQuestions(fl, m, n, { rng = Math.random, includePrev = fl.settings.includePrev, seeds = [] } = {}) {
  openTarget(fl, m, n, seeds);
  const ov = overview(fl, m, n);
  const t = targetOf(fl, n);
  let focus = ov.pairs.filter(p => t.current.includes(p.key));
  if (!focus.length) focus = ov.pairs.filter(p => p.group === 'learning' && !(isIdentity(p.pair) && ov.pairs.length > 1));
  if (!focus.length) focus = ov.pairs.filter(p => !isIdentity(p.pair) || ov.pairs.length === 1).slice(0, 1);
  const out = [];
  for (const p of focus) {
    // Several angles on each pair, never an unrelated pair.
    const angles = [...ANGLES].sort(() => rng() - 0.5).filter(a => a !== 'notFactor' || p.pair[0] > 0).slice(0, 5);
    for (const a of angles) out.push(attribute(pairQuestion(n, p.pair, a, rng)));
  }
  if (includePrev) {
    const review = ov.pairs.filter(p => !focus.includes(p) && !isIdentity(p.pair) && p.group !== 'upcoming');
    for (const p of review.slice(0, 3)) out.push(attribute(pairQuestion(n, p.pair, pick(ANGLES.slice(0, 4), rng), rng)));
  }
  const shown = ov.pairs.filter(p => p.group !== 'upcoming').map(p => p.pair);
  const shuffled = out.sort(() => rng() - 0.5);
  // No two questions about the same prompt in a row.
  for (let i = 1; i < shuffled.length; i++) {
    if (shuffled[i].prompt === shuffled[i - 1].prompt) {
      const j = shuffled.findIndex((q, k) => k > i && q.prompt !== shuffled[i - 1].prompt);
      if (j > 0) [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
  }
  if (shown.length > 1) shuffled.push(attribute(selectionQuestion(n, shown, rng)));
  return shuffled;
}

// Study Mode in Learn mode: `count` questions across the targets, about introduced pairs only.
export function learnQuestions(fl, m, targets, count, rng = Math.random) {
  const out = [];
  let last = '';
  for (let i = 0; out.length < count && i < count * 4; i++) {
    const { n, seeds } = targets[i % targets.length];
    openTarget(fl, m, n, seeds);
    const ov = overview(fl, m, n);
    const known = ov.pairs.filter(p => p.group !== 'upcoming');
    const usable = known.filter(p => !isIdentity(p.pair) || known.length === 1);
    const weighted = usable.flatMap(p => (p.group === 'learning' ? [p, p, p] : [p]));
    const p = pick(weighted, rng);
    let q;
    if (known.length > 1 && out.length % 5 === 4) q = selectionQuestion(n, known.map(k => k.pair), rng);
    else q = pairQuestion(n, p.pair, pick(ANGLES, rng), rng);
    attribute(q);
    if (q.prompt === last) continue;
    last = q.prompt;
    out.push(q);
  }
  return out;
}

// Test mode with chosen numbers: each number's complete factor-selection question.
export function testQuestions(numbers, count, rng = Math.random) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(attribute(testQuestion(numbers[i % numbers.length], rng)));
  return out;
}

export { factorPairs, pairKey, parsePairKey };
