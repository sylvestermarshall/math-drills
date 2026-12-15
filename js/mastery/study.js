// Study Mode: nine exercises in a row, each using its own saved (global or local) settings.
// The questions of every block are generated once, up front, so a half-finished session can be saved and resumed.
import { skills, getSkill, settingsFor } from '../skills.js';
import { resolveSource } from '../config.js';
import { buildFacts } from '../facts.js';
import { buildQuestion, freshNumberQuestion, canBeFalse } from '../generators.js';
import { createScheduler, createTruthPlanner } from '../scheduler.js';
import { factExcluded } from './prefs.js';
import { resolveTargets, learnQuestions, testQuestions } from '../factors/session.js';

export const STUDY_COUNTS = [5, 10, 15, 20, 25, 30, 50];

export const studyDefaults = () => ({ enabled: Object.fromEntries(skills.map(s => [s.id, true])), order: skills.map(s => s.id), count: 20, counts: {}, auto: true, shuffle: false });

const validCount = n => Number.isInteger(n) && n >= 1 && n <= 200;

export function normaliseStudy(saved) {
  const base = studyDefaults();
  const s = { ...base, ...(saved || {}), enabled: { ...base.enabled, ...(saved?.enabled || {}) }, counts: { ...(saved?.counts || {}) } };
  // Keep the saved order, dropping unknown ids and appending any exercise it lacks.
  const known = new Set(base.order);
  s.order = [...(saved?.order || []).filter((id, i, list) => known.has(id) && list.indexOf(id) === i), ...base.order.filter(id => !(saved?.order || []).includes(id))];
  if (!validCount(s.count)) s.count = base.count;
  for (const id of Object.keys(s.counts)) if (!known.has(id) || !validCount(s.counts[id])) delete s.counts[id];
  return s;
}

// The questions for one exercise, from its own configuration. Returns { questions } or { error }.
export function generateBlock(skill, settings, source, count, mastery, factorLearn) {
  if (skill.id === 'all-factors' && factorLearn) {
    const custom = factorLearn.settings.targetsFrom === 'custom';
    // Learn mode asks about the pairs introduced so far; Test mode keeps the complete exercise unless the numbers were typed in.
    if (factorLearn.mode === 'learn' || custom) {
      const facts = source.kind === 'facts' ? buildFacts(source.selection).filter(f => !factExcluded(mastery, skill.id, f, settings)) : [];
      const { targets, error } = resolveTargets(factorLearn, source, facts);
      if (error || !targets.length) return { error: error || 'There are no numbers to practise.' };
      return { questions: factorLearn.mode === 'learn' ? learnQuestions(factorLearn, mastery, targets, count) : testQuestions(targets.map(t => t.n), count) };
    }
  }
  const recognition = skill.kind === 'recognition' && skill.id !== 'all-factors';
  const questions = [];
  if (source.kind === 'numbers') {
    const slots = Array.from({ length: count }, (_, i) => ({ id: `n${i}` }));
    const scheduler = createScheduler({ items: slots, order: 'sequential', rounds: 1, planRound: recognition ? createTruthPlanner() : undefined });
    const recent = [];
    for (let entry = scheduler.next(); entry; entry = scheduler.next()) {
      const q = freshNumberQuestion(skill.id, source.config, settings, entry.truth, recent);
      recent.push(q.key);
      questions.push(q);
    }
    return { questions };
  }
  const { selection } = source;
  const facts = buildFacts(selection).filter(f => !factExcluded(mastery, skill.id, f, settings));
  if (!facts.length) return { error: 'Every fact for this exercise is excluded. Restore some facts in Fact Mastery, or change the exercise settings.' };
  const scheduler = createScheduler({
    items: facts,
    order: selection.order,
    rounds: Math.ceil(count / facts.length),
    planRound: recognition ? createTruthPlanner(canBeFalse(skill.id)) : undefined
  });
  for (let entry = scheduler.next(); entry && questions.length < count; entry = scheduler.next()) {
    questions.push(buildQuestion(skill.id, entry.item, settings, entry.truth));
  }
  return { questions };
}

// What Study Mode would run: one block per enabled exercise, in order. Nothing is generated here.
export function planStudy(config, store) {
  const ids = config.order.filter(id => config.enabled[id]);
  const blocks = ids.map(id => {
    const skill = getSkill(id);
    const settings = settingsFor(skill, store.settings[id]);
    const source = resolveSource(skill, settings, store.settings[id], store.selection);
    return { skill: id, name: skill.name, count: config.counts[id] || config.count, settings, source, error: source.error || '' };
  });
  return { blocks, total: blocks.reduce((sum, b) => sum + b.count, 0) };
}

// Builds every question of every block. A block with a problem comes back with `error` and no questions.
export function buildStudy(config, store, mastery, rng = Math.random) {
  const plan = planStudy(config, store);
  let blocks = plan.blocks;
  if (config.shuffle) {
    blocks = [...blocks];
    for (let i = blocks.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
    }
  }
  return blocks.map(block => {
    if (block.error) return { ...block, questions: [] };
    const result = generateBlock(getSkill(block.skill), block.settings, block.source, block.count, mastery, store.factorLearn);
    return result.error ? { ...block, error: result.error, questions: [] } : { ...block, questions: result.questions };
  });
}
