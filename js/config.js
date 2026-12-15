// Where an exercise gets its question parameters: the global selection, or its own local
// settings. Local settings are stored separately and are never discarded by the toggle.
import { validateSelection, describeSelection, defaultSelection } from './facts.js';
import { validateNumbers, RULE_DIVISORS, RULE_LIMIT, NUMBER_LIMIT, digitChoices } from './numbers.js';

// 'facts': tables and a multiplier range. 'numbers': divisors and a number range.
const FACT_SKILLS = ['multiplication', 'division', 'find-multiples', 'pairs'];
export const sourceKind = skillId => (FACT_SKILLS.includes(skillId) ? 'facts' : 'numbers');

const sensible = {
  rules: { divisors: [2, 3, 5, 9, 10], digits: [3], min: 1, max: RULE_LIMIT, count: 20 },
  'all-factors': { min: 12, max: 60, count: 20 },
  divisibility: { divisors: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], digits: [], min: 10, max: 144, count: 20 },
  factors: { divisors: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], digits: [], min: 10, max: 144, count: 20 },
  multiples: { divisors: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], digits: [], min: 10, max: 144, count: 20 }
};

// First-time local settings start from the global ones wherever that makes sense.
export function defaultLocal(skillId, global = defaultSelection()) {
  const tables = global.tables?.length ? global.tables : defaultSelection().tables;
  if (sourceKind(skillId) === 'facts') {
    const { start, end, order, rounds, multipliers } = { ...defaultSelection(), ...global };
    return { tables: [...tables], start, end, order, rounds, ...(multipliers?.length ? { multipliers: [...multipliers] } : {}) };
  }
  const base = structuredClone(sensible[skillId]);
  const lo = Math.max(1, Math.min(...tables) * (global.start ?? 1));
  const hi = Math.min(NUMBER_LIMIT, Math.max(...tables) * (global.end ?? 12));
  const divisors = tables.filter(n => (skillId === 'rules' ? RULE_DIVISORS.includes(n) : n >= 2 && n <= 100));
  const candidate = skillId === 'rules' ? { ...base } : { ...base, min: lo, max: hi };
  if (skillId !== 'all-factors' && divisors.length) candidate.divisors = divisors;
  return validateNumbers(skillId, candidate) ? base : candidate;
}

// Saved local settings, filled in with defaults for anything missing; null if never set up.
export function normaliseLocal(skillId, saved) {
  if (!saved || typeof saved !== 'object') return null;
  if (sourceKind(skillId) === 'facts') return { ...defaultSelection(), ...saved };
  const merged = { ...sensible[skillId], ...saved };
  if (skillId === 'rules') Object.assign(merged, { min: 1, max: RULE_LIMIT });
  return merged;
}

export const sourceError = source => (source.kind === 'facts' ? validateSelection(source.selection) : validateNumbers(source.skill, source.config));

// The active source of questions for an exercise.
export function resolveSource(skill, settings, saved, global) {
  let source;
  if (settings.useGlobal !== false) {
    source = { scope: 'global', kind: 'facts', skill: skill.id, selection: global };
  } else {
    const kind = sourceKind(skill.id);
    const local = normaliseLocal(skill.id, saved?.local) ?? defaultLocal(skill.id, global);
    source = { scope: 'custom', kind, skill: skill.id, ...(kind === 'facts' ? { selection: local } : { config: local }) };
  }
  return { ...source, error: sourceError(source) };
}

const list = values => [...values].sort((a, b) => a - b).join(', ');

export function sourceLines(source) {
  if (source.kind === 'facts') {
    const d = describeSelection(source.selection);
    return [d.tables, d.range, d.facts, d.rounds, d.questions, d.order];
  }
  const { config, skill } = source;
  const lines = [];
  if (skill !== 'all-factors') lines.push(`Divisors ${list(config.divisors)}`);
  if (config.digits?.length) lines.push(`${list(config.digits)}-digit numbers`);
  else if (skill !== 'rules') lines.push(`Numbers ${config.min.toLocaleString('en-US')}–${config.max.toLocaleString('en-US')}`);
  lines.push(config.count ? `${config.count} questions` : 'Unlimited questions');
  return lines;
}

export function sourceSummary(source) {
  if (source.error) return 'Selection incomplete';
  return source.kind === 'facts' ? describeSelection(source.selection).short : sourceLines(source).join(' · ');
}

export { digitChoices };
