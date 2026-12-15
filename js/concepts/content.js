// Loading and validating topic content. Pure functions plus one fetch helper: no HCF knowledge here.
import { CONCEPT_CONFIG as C } from './config.js';

export const QUESTION_TYPES = ['yes_no', 'single_choice', 'multiple_choice'];

const isStr = v => typeof v === 'string';
const filled = v => isStr(v) && v.trim().length > 0;
const isPosInt = v => Number.isInteger(v) && v > 0;
const isDiff = v => Number.isInteger(v) && v >= 1 && v <= 5;
const majorOf = v => (isStr(v) && /^\d+(\.\d+)*$/.test(v) ? Number(v.split('.')[0]) : NaN);

export function validateManifest(m) {
  const errors = [];
  if (!m || typeof m !== 'object') return { errors: ['The topic index is not a JSON object.'], topics: [] };
  if (majorOf(m.schemaVersion) !== C.schemaMajor) errors.push(`Unsupported index schemaVersion "${m.schemaVersion}".`);
  if (!Array.isArray(m.topics)) return { errors: [...errors, 'The topic index has no "topics" array.'], topics: [] };
  const seen = new Set();
  const topics = [];
  m.topics.forEach((t, i) => {
    const at = `topics[${i}]`;
    if (!t || !filled(t.id) || !filled(t.file) || !filled(t.title)) return errors.push(`${at}: id, title and file are required.`);
    if (seen.has(t.id)) return errors.push(`${at}: duplicate topic id "${t.id}".`);
    if (/[\\]|\.\.|^\//.test(t.file) || /^[a-z]+:/i.test(t.file)) return errors.push(`${at} (${t.id}): file must be a relative path inside the content folder.`);
    seen.add(t.id);
    if (t.enabled !== false) topics.push({ shortTitle: t.title, description: '', order: i + 1, ...t });
  });
  topics.sort((a, b) => (a.order - b.order) || a.id.localeCompare(b.id));
  return { errors, topics };
}

// Returns { errors, warnings }. Errors make the topic unusable; warnings are survivable gaps.
export function validateTopic(c, expectedId) {
  const errors = [];
  const warnings = [];
  const err = m => errors.push(m);
  if (!c || typeof c !== 'object' || Array.isArray(c)) return { errors: ['The topic file is not a JSON object.'], warnings };
  if (majorOf(c.schemaVersion) !== C.schemaMajor) err(`Unsupported schemaVersion "${c.schemaVersion}" (this app reads version ${C.schemaMajor}.x).`);
  for (const k of ['topicId', 'title', 'shortTitle', 'description']) if (!filled(c[k])) err(`Top level: "${k}" must be a non-empty string.`);
  if (expectedId && c.topicId !== expectedId) err(`Top level: topicId "${c.topicId}" does not match the index entry "${expectedId}".`);
  for (const k of ['modules', 'concepts', 'questions']) if (!Array.isArray(c[k])) err(`Top level: "${k}" must be an array.`);
  if (errors.length) return { errors, warnings };

  const moduleIds = new Set();
  c.modules.forEach((m, i) => {
    const at = `Module ${filled(m?.id) ? `"${m.id}"` : `#${i + 1}`}`;
    if (!m || !filled(m.id)) return err(`${at}: id is required.`);
    if (moduleIds.has(m.id)) return err(`${at}: duplicate module id.`);
    moduleIds.add(m.id);
    if (!filled(m.title)) err(`${at}: title is required.`);
    if (!isStr(m.description)) warnings.push(`${at}: description is missing.`);
    if (!isPosInt(m.order)) err(`${at}: order must be a positive integer.`);
  });

  const conceptIds = new Set();
  c.concepts.forEach((k, i) => {
    const at = `Concept ${filled(k?.id) ? `"${k.id}"` : `#${i + 1}`}`;
    if (!k || !filled(k.id)) return err(`${at}: id is required.`);
    if (conceptIds.has(k.id)) return err(`${at}: duplicate concept id.`);
    conceptIds.add(k.id);
    if (!moduleIds.has(k.moduleId)) err(`${at}: moduleId "${k.moduleId}" does not match any module.`);
    if (!filled(k.title)) err(`${at}: title is required.`);
    if (!isStr(k.description)) warnings.push(`${at}: description is missing.`);
    if (!isPosInt(k.order)) err(`${at}: order must be a positive integer.`);
    if (!isDiff(k.difficulty)) err(`${at}: difficulty must be an integer from 1 to 5.`);
    if (!Array.isArray(k.prerequisites)) err(`${at}: prerequisites must be an array.`);
    if (!k.lesson || typeof k.lesson !== 'object') warnings.push(`${at}: has no lesson.`);
    else {
      const l = k.lesson;
      for (const f of ['introduction', 'principle', 'takeaway']) if (l[f] != null && !isStr(l[f])) err(`${at}: lesson.${f} must be a string.`);
      for (const f of ['steps', 'misconceptions']) if (l[f] != null && !(Array.isArray(l[f]) && l[f].every(isStr))) err(`${at}: lesson.${f} must be an array of strings.`);
      if (l.examples != null && !Array.isArray(l.examples)) err(`${at}: lesson.examples must be an array.`);
      else (l.examples || []).forEach((e, j) => {
        if (!e || typeof e !== 'object') return err(`${at}: lesson.examples[${j}] must be an object.`);
        for (const f of ['title', 'problem', 'answer', 'explanation']) if (e[f] != null && !isStr(e[f])) err(`${at}: lesson.examples[${j}].${f} must be a string.`);
        if (e.steps != null && !(Array.isArray(e.steps) && e.steps.every(isStr))) err(`${at}: lesson.examples[${j}].steps must be an array of strings.`);
      });
    }
  });
  c.concepts.forEach(k => {
    if (!k || !Array.isArray(k.prerequisites)) return;
    for (const p of k.prerequisites) {
      if (!conceptIds.has(p)) err(`Concept "${k.id}": prerequisite "${p}" does not match any concept.`);
      else if (p === k.id) err(`Concept "${k.id}": lists itself as a prerequisite.`);
    }
  });
  // Circular prerequisites: depth-first search with a visiting set.
  const prereq = new Map(c.concepts.filter(k => k && Array.isArray(k.prerequisites)).map(k => [k.id, k.prerequisites.filter(p => conceptIds.has(p) && p !== k.id)]));
  const state = new Map();
  const walk = (id, path) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) return err(`Circular prerequisites: ${[...path.slice(path.indexOf(id)), id].join(' → ')}.`);
    state.set(id, 1);
    for (const p of prereq.get(id) || []) walk(p, [...path, id]);
    state.set(id, 2);
  };
  for (const id of prereq.keys()) walk(id, []);

  const questionIds = new Set();
  const perConcept = new Map();
  c.questions.forEach((q, i) => {
    const at = `Question ${filled(q?.id) ? `"${q.id}"` : `#${i + 1}`}`;
    if (!q || !filled(q.id)) return err(`${at}: id is required.`);
    if (questionIds.has(q.id)) return err(`${at}: duplicate question id.`);
    questionIds.add(q.id);
    if (!conceptIds.has(q.conceptId)) err(`${at}: conceptId "${q.conceptId}" does not match any concept.`);
    else perConcept.set(q.conceptId, (perConcept.get(q.conceptId) || 0) + 1);
    if (!QUESTION_TYPES.includes(q.type)) err(`${at}: unsupported type "${q.type}" (use ${QUESTION_TYPES.join(', ')}).`);
    if (!filled(q.angle)) err(`${at}: angle is required.`);
    if (!isDiff(q.difficulty)) err(`${at}: difficulty must be an integer from 1 to 5.`);
    if (!filled(q.prompt)) err(`${at}: prompt must not be empty.`);
    if (!filled(q.explanation)) err(`${at}: explanation must not be empty.`);
    if (q.takeaway != null && !isStr(q.takeaway)) err(`${at}: takeaway must be a string.`);
    if (q.shuffleOptions != null && typeof q.shuffleOptions !== 'boolean') err(`${at}: shuffleOptions must be true or false.`);
    if (q.tags != null && !(Array.isArray(q.tags) && q.tags.every(isStr))) err(`${at}: tags must be an array of strings.`);
    if (!Array.isArray(q.options) || !Array.isArray(q.correctOptionIds)) return err(`${at}: options and correctOptionIds must be arrays.`);
    const ids = new Set();
    q.options.forEach((o, j) => {
      if (!o || !filled(o.id)) return err(`${at}: option #${j + 1} needs an id.`);
      if (ids.has(o.id)) return err(`${at}: duplicate option id "${o.id}".`);
      ids.add(o.id);
      if (!filled(o.text)) err(`${at}: option "${o.id}" has no text.`);
      if (o.feedback != null && !isStr(o.feedback)) err(`${at}: option "${o.id}" feedback must be a string.`);
    });
    const correct = new Set(q.correctOptionIds);
    if (correct.size !== q.correctOptionIds.length) err(`${at}: correctOptionIds contains duplicates.`);
    for (const id of correct) if (!ids.has(id)) err(`${at}: correct option "${id}" is not in the option list.`);
    if (q.type === 'yes_no' && (q.options.length !== 2 || correct.size !== 1)) err(`${at}: a yes_no question needs exactly two options and one correct answer.`);
    if (q.type === 'single_choice' && (q.options.length < 2 || correct.size !== 1)) err(`${at}: a single_choice question needs at least two options and exactly one correct answer.`);
    if (q.type === 'multiple_choice' && (q.options.length < 2 || correct.size < 1)) err(`${at}: a multiple_choice question needs at least two options and at least one correct answer.`);
  });
  for (const k of c.concepts) if (k && conceptIds.has(k.id) && !perConcept.get(k.id)) warnings.push(`Concept "${k.id}" has no questions yet.`);
  return { errors, warnings };
}

// Everything the engine needs, derived from a validated topic. Curriculum order is
// module order, then concept order.
export function indexTopic(c) {
  const modules = [...c.modules].map((m, i) => ({ ...m, _i: i })).sort((a, b) => a.order - b.order || a._i - b._i);
  const modPos = new Map(modules.map((m, i) => [m.id, i]));
  const concepts = [...c.concepts].map((k, i) => ({ ...k, lesson: k.lesson || {}, _i: i })).sort((a, b) => modPos.get(a.moduleId) - modPos.get(b.moduleId) || a.order - b.order || a._i - b._i);
  const questions = c.questions.map(q => ({ shuffleOptions: false, tags: [], takeaway: '', ...q, options: q.options.map(o => ({ feedback: '', ...o })) }));
  const conceptById = new Map(concepts.map(k => [k.id, k]));
  const moduleById = new Map(modules.map(m => [m.id, m]));
  const questionById = new Map(questions.map(q => [q.id, q]));
  const byConcept = new Map(concepts.map(k => [k.id, []]));
  for (const q of questions) byConcept.get(q.conceptId).push(q);
  const byModule = new Map(modules.map(m => [m.id, concepts.filter(k => k.moduleId === m.id)]));
  const angles = new Map([...byConcept].map(([id, qs]) => [id, [...new Set(qs.map(q => q.angle))]]));
  const orderOf = new Map(concepts.map((k, i) => [k.id, i]));
  return { id: c.topicId, title: c.title, shortTitle: c.shortTitle, description: c.description, modules, concepts, questions, conceptById, moduleById, questionById, byConcept, byModule, angles, orderOf };
}

// ---- Loading (browser). A broken topic is reported, never thrown, so nothing else is affected.

const BASE = new URL('../../content/concepts/', import.meta.url);

async function getJson(file) {
  const res = await fetch(new URL(file, BASE));
  if (!res.ok) throw new Error(`${file} could not be loaded (HTTP ${res.status}).`);
  return res.json();
}

// -> [{ entry, info, errors, warnings }]
export async function loadTopics(fetchJson = getJson) {
  let manifest;
  try {
    manifest = validateManifest(await fetchJson('index.json'));
  } catch (e) {
    return { topics: [], errors: [String(e.message || e)] };
  }
  const topics = await Promise.all(manifest.topics.map(async entry => {
    try {
      const raw = await fetchJson(entry.file);
      const { errors, warnings } = validateTopic(raw, entry.id);
      if (errors.length) console.error(`Conceptual Learning: topic "${entry.id}" is invalid:\n- ${errors.join('\n- ')}`);
      if (warnings.length) console.warn(`Conceptual Learning: topic "${entry.id}":\n- ${warnings.join('\n- ')}`);
      return { entry, info: errors.length ? null : indexTopic(raw), errors, warnings };
    } catch (e) {
      return { entry, info: null, errors: [`${entry.file}: ${e.message || e}`], warnings: [] };
    }
  }));
  return { topics, errors: manifest.errors };
}
