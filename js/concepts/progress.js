// What the learner has done, per topic, kept apart from the content. Everything refers to stable
// content ids, so replacing a topic file keeps the progress of every id that still exists.
// Pure functions over a plain `concepts` object (see emptyConcepts).
import { CONCEPT_CONFIG as C, LEVELS } from './config.js';
import { localDate, addDays, daysBetween } from '../mastery/model.js';

export const emptyConcepts = () => ({ v: 1, topics: {}, lastTopic: null });
export const newTopicState = () => ({ concepts: {}, questions: {}, applied: [], position: null, session: null, last: null, settings: { length: C.defaultLength }, history: [] });
export const topicState = (cs, id) => (cs.topics[id] ||= newTopicState());

// Fills whatever saved data lacks, without discarding anything.
export function normaliseConcepts(raw) {
  const out = { ...emptyConcepts(), ...(raw && typeof raw === 'object' ? raw : {}) };
  if (!out.topics || typeof out.topics !== 'object') out.topics = {};
  for (const id of Object.keys(out.topics)) {
    const t = { ...newTopicState(), ...out.topics[id] };
    t.settings = { ...newTopicState().settings, ...(t.settings || {}) };
    if (!C.lengths.includes(t.settings.length)) t.settings.length = C.defaultLength;
    out.topics[id] = t;
  }
  return out;
}

const newRec = () => ({
  n: 0, c: 0, w: 0, as: 0,   // answers, correct, incorrect, assisted answers
  h: [],                      // unassisted results, newest last (1 / 0), the recent window
  days: [], okDays: [],       // days with an unassisted answer / an unassisted correct answer
  qo: [], ao: [],             // distinct questions / angles answered correctly, unassisted
  an: {},                     // angle -> [attempts, correct]
  streak: 0, dl: 0, dd: null, // current correct streak, delayed recalls, the day of the last one
  lv: null, sk: null,         // lesson viewed / skipped (a date)
  gd: false,                  // the Guided Learning block for this concept was completed
  stage: 0, due: null, sd: null, ld: null, lapses: 0,
  pk: 0, rev: false,          // best level rank reached, and whether revision is needed
  last: null, la: null
});

export const recOf = (ts, cid) => ts.concepts[cid] || null;
const sum = a => a.reduce((x, y) => x + y, 0);
const acc = (h, window) => { const r = window ? h.slice(-window) : h; return r.length ? sum(r) / r.length : null; };

// info: { questions: number of questions the concept has, angles: how many angles, qids:Set, angleSet:Set }
export const conceptInfo = (topic, cid) => {
  const qs = topic.byConcept.get(cid) || [];
  return { nQ: qs.length, nA: new Set(qs.map(q => q.angle)).size, qids: new Set(qs.map(q => q.id)), angles: new Set(qs.map(q => q.angle)) };
};

export const introduced = r => Boolean(r && (r.n > 0 || r.lv || r.sk));

function baseLevel(r, info) {
  if (!r || r.n === 0) return introduced(r) ? 'learning' : 'unstarted';
  const ind = r.n - r.as;
  const a = acc(r.h, C.recentWindow);
  const U = r.qo.filter(id => info.qids.has(id)).length;
  const A = r.ao.filter(x => info.angles.has(x)).length;
  const f = C.familiar;
  const m = C.mastered;
  if (ind >= m.attempts && a >= m.accuracy && r.okDays.length >= m.days && r.dl >= m.delayed && U >= Math.min(m.questions, info.nQ) && A >= Math.min(m.angles, info.nA)) return 'mastered';
  if (ind >= f.attempts && r.days.length >= f.days && a >= f.accuracy && U >= Math.min(f.questions, info.nQ)) return 'familiar';
  return r.c > 0 ? 'developing' : 'learning';
}

export const rank = level => LEVELS.indexOf(level);

export function levelOf(r, info) {
  const base = baseLevel(r, info);
  if (!r) return base;
  const recent = acc(r.h, C.revision.window);
  if (r.pk >= rank('familiar') && (r.rev || (recent !== null && recent < C.revision.accuracy)) && r.n > 0) return 'revision';
  return base;
}

export const isDue = (r, today = localDate()) => Boolean(r && r.n > 0 && r.due && r.due <= today);
export const isWeak = (r, level) => {
  if (!r || r.n === 0) return false;
  if (level === 'revision') return true;
  const a = acc(r.h, C.weak.window);
  return a !== null && a < C.weak.accuracy && r.h.slice(-4).includes(0);
};

// An answer to a question. a: { id, qid, cid, angle, ok, assisted }
// Returns false when this answer was already counted (a page refresh, a double click).
export function recordAnswer(ts, topic, a, today = localDate(), now = Date.now()) {
  if (a.id) {
    if (ts.applied.includes(a.id)) return false;
    ts.applied.push(a.id);
    if (ts.applied.length > C.maxApplied) ts.applied.splice(0, ts.applied.length - C.maxApplied);
  }
  const q = (ts.questions[a.qid] ||= { n: 0, c: 0, w: 0, last: null, ok: null, ts: 0 });
  q.n++;
  if (a.ok) q.c++; else q.w++;
  q.last = today; q.ok = a.ok; q.ts = now;

  const r = (ts.concepts[a.cid] ||= newRec());
  const gap = r.last ? daysBetween(r.last, today) : null;
  const hadCorrect = r.c > 0;
  r.n++;
  if (a.ok) r.c++; else r.w++;
  const an = (r.an[a.angle] ||= [0, 0]);
  an[0]++;
  if (a.ok) an[1]++;
  r.la = a.angle;

  if (a.assisted) r.as++;
  else {
    r.h.push(a.ok ? 1 : 0);
    if (r.h.length > C.recentWindow) r.h.splice(0, r.h.length - C.recentWindow);
    if (!r.days.includes(today)) r.days.push(today);
    if (a.ok) {
      if (!r.okDays.includes(today)) r.okDays.push(today);
      if (!r.qo.includes(a.qid)) r.qo.push(a.qid);
      if (!r.ao.includes(a.angle)) r.ao.push(a.angle);
    }
  }
  r.streak = a.ok && !a.assisted ? r.streak + 1 : a.ok ? r.streak : 0;

  // Delayed recall: a correct, unassisted answer on a later day than the previous practice.
  if (a.ok && !a.assisted && hadCorrect && gap !== null && gap >= 1 && r.dd !== today) { r.dl++; r.dd = today; }

  // Revision schedule. Early or repeated practice on the same day never moves it forward.
  if (a.ok && !a.assisted) {
    if (r.due == null) { r.stage = 0; r.due = addDays(today, C.intervals[0]); r.sd = today; }
    else if (today >= r.due && r.sd !== today) {
      r.stage = Math.min(r.stage + 1, C.intervals.length - 1);
      r.due = addDays(today, C.intervals[r.stage]);
      r.sd = today;
    }
  } else if (!a.ok) {
    if (r.ld !== today) {
      r.stage = Math.max(0, (r.due == null ? 0 : r.stage) - C.lapseStagesDropped);
      r.lapses++;
      r.ld = today;
    }
    r.due = addDays(today, 1);
    r.sd = today;
    if (r.pk >= rank('familiar')) r.rev = true;
  }
  if (r.rev && a.ok && !a.assisted && r.streak >= 2) r.rev = false;
  r.last = today;
  r.pk = Math.max(r.pk, rank(baseLevel(r, conceptInfo(topic, a.cid))));
  return true;
}

export function markLesson(ts, cid, today = localDate(), skipped = false) {
  const r = (ts.concepts[cid] ||= newRec());
  if (skipped) r.sk = r.sk || today; else r.lv = today;
}

// ---- Aggregates for one topic (progress summary, module status, recommendations).

export function conceptStatus(ts, topic, cid, today = localDate()) {
  const r = recOf(ts, cid);
  const level = levelOf(r, conceptInfo(topic, cid));
  return { r, level, due: isDue(r, today), weak: isWeak(r, level), recent: r ? acc(r.h, C.recentWindow) : null };
}

export function topicSummary(ts, topic, today = localDate()) {
  const counts = { total: topic.concepts.length, introduced: 0, unstarted: 0, learning: 0, developing: 0, familiar: 0, mastered: 0, revision: 0, due: 0, attempted: 0, correct: 0 };
  const rows = [];
  for (const k of topic.concepts) {
    const s = conceptStatus(ts, topic, k.id, today);
    counts[s.level]++;
    if (introduced(s.r)) counts.introduced++;
    if (s.due) counts.due++;
    rows.push({ concept: k, ...s });
  }
  // Question counts only include questions that still exist in the content.
  for (const [id, q] of Object.entries(ts.questions)) if (topic.questionById.has(id)) { counts.attempted += q.n; counts.correct += q.c; }
  counts.accuracy = counts.attempted ? Math.round((counts.correct / counts.attempted) * 100) : null;
  counts.uniqueQuestions = Object.keys(ts.questions).filter(id => topic.questionById.has(id)).length;
  return { counts, rows };
}

export const weakRows = rows => rows
  .filter(x => x.weak || x.level === 'revision')
  .sort((a, b) => (a.recent ?? 1) - (b.recent ?? 1));

// The next concept to learn: the saved position, else the first concept whose Guided block is not
// finished, in curriculum order, preferring one whose prerequisites have all been introduced.
export function recommendNext(ts, topic) {
  const withQuestions = topic.concepts.filter(k => (topic.byConcept.get(k.id) || []).length);
  const pool = withQuestions.length ? withQuestions : topic.concepts;
  const done = k => ts.concepts[k.id]?.gd;
  const pos = ts.position && topic.conceptById.get(ts.position);
  if (pos && !done(pos) && pool.includes(pos)) return pos;
  const open = pool.filter(k => !done(k));
  return open.find(k => k.prerequisites.every(p => introduced(recOf(ts, p)))) || open[0] || null;
}

// Concepts the learner has met, in curriculum order.
export const introducedConcepts = (ts, topic) => topic.concepts.filter(k => introduced(recOf(ts, k.id)));

export function nextRevisionText(r, today = localDate()) {
  if (!r || !r.due || r.n === 0) return '';
  const d = daysBetween(today, r.due);
  return d <= 0 ? 'due now' : d === 1 ? 'tomorrow' : `in ${d} days`;
}
