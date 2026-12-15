// Number-based question settings, used by the exercises whose local settings are about
// "which divisors, and how large the numbers are" rather than about multiplication facts.
import { randomInt } from './math.js';

export const NUMBER_LIMIT = 9999;
export const RULE_LIMIT = 999999;
export const RULE_DIVISORS = [2, 3, 4, 5, 6, 8, 9, 10, 11];
export const COUNTS = [10, 20, 30, 50, 100, 0];

export const digitChoices = skillId => (skillId === 'rules' ? [2, 3, 4, 5, 6] : [1, 2, 3, 4]);

const ints = list => Array.isArray(list) && list.every(Number.isInteger);

// The number ranges that remain once the digit selection is applied.
export function numberRanges({ min, max, digits = [] }) {
  if (!digits.length) return [[min, max]];
  return [...digits].sort((a, b) => a - b)
    .map(k => [Math.max(min, 10 ** (k - 1)), Math.min(max, 10 ** k - 1)])
    .filter(([lo, hi]) => lo <= hi);
}

const hasMultiple = (d, [lo, hi]) => Math.ceil(lo / d) * d <= hi;
const hasMiss = (d, [lo, hi]) => hi > lo || lo % d !== 0;

export function validateNumbers(skillId, config) {
  if (!COUNTS.includes(config.count)) return 'Choose a valid number of questions.';
  const { min, max } = config;
  if (skillId !== 'rules') {
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min || max > NUMBER_LIMIT) {
      return `Use whole-number bounds from 1 to ${NUMBER_LIMIT.toLocaleString('en-US')}, with the minimum no greater than the maximum.`;
    }
  }
  if (skillId === 'all-factors') return '';
  const { divisors, digits } = config;
  const allowed = skillId === 'rules' ? RULE_DIVISORS : null;
  if (!ints(divisors) || !divisors.length) return 'Choose at least one divisor.';
  if (divisors.some(d => (allowed ? !allowed.includes(d) : d < 2 || d > 100))) {
    return allowed ? `Divisibility rules are available for ${allowed.join(', ')}.` : 'Divisors must be whole numbers from 2 to 100.';
  }
  if (!ints(digits) || digits.some(k => !digitChoices(skillId).includes(k))) return 'Choose a valid number of digits.';
  if (skillId === 'rules' && !digits.length) return 'Choose at least one number of digits.';
  const ranges = numberRanges(config);
  if (!ranges.length) return 'The digit setting and number range do not overlap.';
  if (!divisors.some(d => ranges.some(r => hasMultiple(d, r)))) return 'This range contains no multiples of the chosen divisors. Expand the range.';
  if (!divisors.some(d => ranges.some(r => hasMiss(d, r)))) return 'This range cannot produce a No answer. Expand it or choose another divisor.';
  return '';
}

// Divisors that can produce a true (or false) statement in this configuration.
export function feasibleDivisors(config, truth) {
  const ranges = numberRanges(config);
  return config.divisors.filter(d => ranges.some(r => (truth ? hasMultiple(d, r) : hasMiss(d, r))));
}

// A number from the configured ranges that is (truth) or is not a multiple of d.
export function sampleNumber(config, d, truth) {
  const ranges = numberRanges(config).filter(r => (truth ? hasMultiple(d, r) : hasMiss(d, r)));
  const [lo, hi] = ranges[randomInt(0, ranges.length - 1)];
  if (truth) return randomInt(Math.ceil(lo / d), Math.floor(hi / d)) * d;
  const value = randomInt(lo, hi);
  if (value % d !== 0) return value;
  return value < hi ? value + 1 : value - 1;
}
