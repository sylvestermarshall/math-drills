// The learning engine: building a session, choosing each question, scoring an answer, scheduling
// the return of a missed concept, and summarising. No DOM, no storage, no topic-specific knowledge.
// Every function takes the indexed topic and that topic's progress state (see progress.js).
import { CONCEPT_CONFIG as C } from './config.js';
import { localDate, daysBetween } from '../mastery/model.js';
import { recordAnswer, recOf, introduced, conceptStatus, recommendNext, markLesson } from './progress.js';

export const shuffle = (list, rng = Math.random) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const listOf = v => (Array.isArray(v) && v.length ? new Set(v) : null);

// The questions a session may use. scope: { conceptIds, moduleIds, difficulties, types, angles, qids,
// filter: 'all' | 'attempted' | 'incorrect' | 'unattempted', introducedOnly, weakOnly, include }
export function scopePool(topic, ts, scope = {}, today = localDate()) {
  const cids = listOf(scope.conceptIds);
  const mids = listOf(scope.moduleIds);
  const diffs = listOf(scope.difficulties);
  const types = listOf(scope.types);
  const angles = listOf(scope.angles);
  const qids = listOf(scope.qids);
  const status = new Map();
  const concept = id => {
    if (!status.has(id)) status.set(id, conceptStatus(ts, topic, id, today));
    return status.get(id);
  };
  return topic.questions.filter(q => {
    if (cids && !cids.has(q.conceptId)) return false;
    if (mids && !mids.has(topic.conceptById.get(q.conceptId).moduleId)) return false;
    if (diffs && !diffs.has(q.difficulty)) return false;
    if (types && !types.has(q.type)) return false;
    if (angles && !angles.has(q.angle)) return false;
    if (qids && !qids.has(q.id)) return false;
    const rec = ts.questions[q.id];
    if (scope.filter === 'attempted' && !(rec && rec.n)) return false;
    if (scope.filter === 'unattempted' && rec && rec.n) return false;
    if (scope.filter === 'incorrect' && !(rec && rec.w)) return false;
    if (scope.introducedOnly && q.conceptId !== scope.include && !introduced(concept(q.conceptId).r)) return false;
    if (scope.weakOnly && !concept(q.conceptId).weak) return false;
    return true;
  });
}

// Guided Learning may use everything met so far, plus the concept being learnt.
const poolFor = (topic, ts, s, today) => scopePool(topic, ts, s.mode === 'guided' ? { introducedOnly: true, include: s.focus } : s.scope, today);

// A question answered wrongly in this session is left for a later session when others will do.
const questionScore = (q, r, qrec, today, rng, session) => {
  let s = rng() * 3;
  if (session && session.answers.some(a => a.q === q.id && !a.ok)) s -= 60;
  if (!qrec || !qrec.n) s += 50;
  else {
    s += Math.min(30, daysBetween(qrec.last || today, today)) / 3;
    if (qrec.ok === false) s += 12;
  }
  if (!r || !r.ao.includes(q.angle)) s += 25;   // an angle this concept has not been answered from yet
  if (r && r.la === q.angle) s -= 15;           // not the angle just used
  return s;
};

const best = (list, score) => list.reduce((b, x) => { const v = score(x); return !b || v > b.v ? { x, v } : b; }, null)?.x || null;

// Custom practice asks each matching question once before any repeats. Returns the questions not yet answered in this session.
const unasked = (list, s) => {
  if (s.mode !== 'custom') return list;
  const done = new Set(s.answers.map(a => a.q));
  return list.filter(q => !done.has(q.id));
};

// Avoid the questions seen lately, relaxing the rule only when nothing else is left.
const avoidRecent = (pool, recent) => {
  for (const ex of [recent, recent.slice(-1)]) {
    const set = new Set(ex);
    const c = pool.filter(q => !set.has(q.id));
    if (c.length) return c;
  }
  return pool;
};

function conceptPriority(st, cid, s, today, rng, unseen) {
  let p;
  if (s.mode === 'custom') p = rng() * 10;
  else if (st.level === 'revision') p = 100;
  else if (st.due) p = 90 + Math.min(10, daysBetween(st.r.due, today)) / 10;
  else if (st.weak) p = 70;
  else if (cid === s.focus) p = 60;
  else if (st.level === 'learning' || st.level === 'developing') p = 50;
  else if (st.level === 'familiar') p = unseen ? 40 : 25;
  else p = unseen ? 15 : 10;   // an occasional look at what is mastered
  if (s.mode !== 'custom') p += rng() * 4 - (cid === s.lastConcept ? 15 : 0);
  return p;
}

function pickGeneral(topic, ts, s, pool, today, rng) {
  const fresh = unasked(pool, s);
  const cand = avoidRecent(fresh.length ? fresh : pool, s.recent);
  const groups = new Map();
  for (const q of cand) (groups.get(q.conceptId) || groups.set(q.conceptId, []).get(q.conceptId)).push(q);
  const cid = best([...groups.keys()], id => {
    const st = conceptStatus(ts, topic, id, today);
    return conceptPriority(st, id, s, today, rng, groups.get(id).some(q => !ts.questions[q.id]?.n));
  });
  const r = recOf(ts, cid);
  return best(groups.get(cid), q => questionScore(q, r, ts.questions[q.id], today, rng, s));
}

function pickRevisit(topic, ts, s, rv, pool, today, rng) {
  const alt = avoidRecent(unasked(pool.filter(q => q.conceptId === rv.cid && q.id !== rv.avoid), s), s.recent);
  const r = recOf(ts, rv.cid);
  return best(alt, q => questionScore(q, r, ts.questions[q.id], today, rng, s) + (q.angle !== rv.angle ? 30 : 0));
}

function present(s, q, rng) {
  s.cur = { qid: q.id, cid: q.conceptId, order: (q.shuffleOptions ? shuffle(q.options, rng) : q.options).map(o => o.id), assisted: false };
  s.phase = 'question';
  s.fb = null;
  return 'question';
}

export function newSession(topic, ts, { mode, scope = {}, length, focus = null }, now = Date.now(), rng = Math.random) {
  const s = { id: `${now.toString(36)}${Math.floor(rng() * 1e6).toString(36)}`, mode, scope, limit: length, focus, phase: 'question', cur: null, fb: null, asked: 0, answers: [], revisits: [], rc: {}, recent: [], lastConcept: null, block: null, sinceReview: 0, startedAt: now };
  return s;
}

// Starts a session. Returns { session } or { error: code } — 'none-introduced' | 'no-weak' | 'empty' | 'no-content'.
// The caller stores the session in ts.session and saves.
export function startSession(topic, ts, opts, today = localDate(), now = Date.now(), rng = Math.random) {
  // Guided and Quick use the offered lengths; Custom (and "review these mistakes") may ask for any count.
  const length = opts.mode === 'custom' && Number.isInteger(opts.length) && opts.length >= 0 ? opts.length : C.lengths.includes(opts.length) ? opts.length : ts.settings.length;
  let s;
  if (opts.mode === 'guided') {
    const focus = recommendNext(ts, topic);
    if (!focus) return startSession(topic, ts, { ...opts, mode: 'quick' }, today, now, rng);
    s = newSession(topic, ts, { mode: 'guided', length, focus: focus.id }, now, rng);
    ts.position = focus.id;
    s.block = { cid: focus.id, n: 0, target: Math.min(C.guidedBlock, (topic.byConcept.get(focus.id) || []).length) };
    const r = recOf(ts, focus.id);
    if (!(r && (r.lv || r.sk))) {
      s.phase = 'lesson';
      s.lesson = focus.id;
      return { session: s };
    }
  } else if (opts.mode === 'quick') {
    const scope = { introducedOnly: true, ...(opts.weakOnly ? { weakOnly: true } : {}), ...(opts.scope || {}) };
    if (!scopePool(topic, ts, scope, today).length) {
      return { error: opts.weakOnly ? 'no-weak' : topic.concepts.some(k => introduced(recOf(ts, k.id))) ? 'empty' : 'none-introduced' };
    }
    s = newSession(topic, ts, { mode: 'quick', scope, length }, now, rng);
  } else {
    const pool = scopePool(topic, ts, opts.scope, today);
    if (!pool.length) return { error: 'empty' };
    s = newSession(topic, ts, { mode: 'custom', scope: opts.scope, length: length > 0 ? Math.min(length, pool.length) : 0 }, now, rng);
    s.capped = length > 0 && pool.length < length;
  }
  const status = advance(topic, ts, s, today, rng);
  if (status === 'empty') return { error: 'empty' };
  return { session: s };
}

// Moves a session on to its next step. Returns 'question' | 'lesson' | 'done' | 'empty'.
export function advance(topic, ts, s, today = localDate(), rng = Math.random) {
  s.cur = null;
  s.fb = null;
  if (s.limit > 0 && s.asked >= s.limit) return 'done';
  const pool = poolFor(topic, ts, s, today);
  if (!pool.length) return s.asked ? 'done' : 'empty';

  // A concept answered wrongly returns after a few other questions, as a different question.
  s.revisits = s.revisits.filter(rv => topic.conceptById.has(rv.cid));
  for (let i = 0; i < s.revisits.length; i++) {
    const rv = s.revisits[i];
    if (s.asked < rv.at) continue;
    s.revisits.splice(i, 1);
    const q = pickRevisit(topic, ts, s, rv, pool, today, rng);
    if (q) return present(s, q, rng);
    i--;
  }

  if (s.mode === 'guided' && s.focus) {
    if (s.block.n >= s.block.target) {
      const finished = recOf(ts, s.focus);
      if (finished) finished.gd = true;
      const next = recommendNext(ts, topic);
      if (!next || next.id === s.focus) {
        s.focus = null;
      } else {
        s.focus = next.id;
        ts.position = next.id;
        s.block = { cid: next.id, n: 0, target: Math.min(C.guidedBlock, (topic.byConcept.get(next.id) || []).length) };
        const r = recOf(ts, next.id);
        if (!(r && (r.lv || r.sk))) {
          s.phase = 'lesson';
          s.lesson = next.id;
          return 'lesson';
        }
      }
    }
    if (s.focus) {
      // Every few questions, a due or weak concept from earlier takes a turn before the new one.
      const others = pool.filter(q => q.conceptId !== s.focus && (st => st.due || st.weak || st.level === 'revision')(conceptStatus(ts, topic, q.conceptId, today)));
      if (others.length && s.sinceReview >= C.guidedReviewEvery - 1) {
        s.sinceReview = 0;
        const q = pickGeneral(topic, ts, s, others, today, rng);
        if (q) return present(s, q, rng);
      }
      const own = pool.filter(q => q.conceptId === s.focus);
      if (own.length) {
        s.sinceReview++;
        const r = recOf(ts, s.focus);
        return present(s, best(avoidRecent(own, s.recent), q => questionScore(q, r, ts.questions[q.id], today, rng, s)), rng);
      }
    }
  }
  const q = pickGeneral(topic, ts, s, pool, today, rng);
  return q ? present(s, q, rng) : (s.asked ? 'done' : 'empty');
}

// The learner has finished (or skipped) the lesson that opens a Guided concept.
export function beginQuestions(topic, ts, s, { skipped = false } = {}, today = localDate(), rng = Math.random) {
  if (s.phase !== 'lesson') return s.phase;
  markLesson(ts, s.lesson, today, skipped);
  s.lesson = null;
  return advance(topic, ts, s, today, rng);
}

// Scores an answer using stable option ids only, never positions. Returns the feedback record,
// or null when there is nothing to score (already answered, nothing chosen, question removed).
export function submitAnswer(topic, ts, s, selected, today = localDate(), now = Date.now(), rng = Math.random) {
  if (s.phase !== 'question' || !s.cur) return null;
  const q = topic.questionById.get(s.cur.qid);
  if (!q) return null;
  const valid = new Set(q.options.map(o => o.id));
  const picked = [...new Set(selected)].filter(id => valid.has(id));
  if (!picked.length) return null;
  const right = new Set(q.correctOptionIds);
  const missed = q.correctOptionIds.filter(id => !picked.includes(id));
  const wrong = picked.filter(id => !right.has(id));
  const ok = !missed.length && !wrong.length;
  recordAnswer(ts, topic, { id: `${s.id}#${s.asked}`, qid: q.id, cid: q.conceptId, angle: q.angle, ok, assisted: s.cur.assisted }, today, now);
  s.asked++;
  s.answers.push({ q: q.id, c: q.conceptId, a: q.angle, ok });
  s.recent.push(q.id);
  if (s.recent.length > C.recentQuestions) s.recent.shift();
  s.lastConcept = q.conceptId;
  if (s.mode === 'guided' && s.block && s.block.cid === q.conceptId) s.block.n++;
  if (!ok && (s.rc[q.conceptId] || 0) < C.maxRevisitsPerConcept && !s.revisits.some(r => r.cid === q.conceptId)) {
    const [lo, hi] = C.revisitGap;
    // Near the end of a session the return is pulled in rather than lost, as long as at least `lo` questions fit between.
    let at = s.asked + lo + Math.floor(rng() * (hi - lo + 1));
    if (s.limit > 0) at = Math.min(at, s.limit - 1);
    const alternatives = unasked(poolFor(topic, ts, s, today), s).some(x => x.conceptId === q.conceptId && x.id !== q.id);
    if (alternatives && at - s.asked >= lo) {
      s.revisits.push({ cid: q.conceptId, at, avoid: q.id, angle: q.angle });
      s.rc[q.conceptId] = (s.rc[q.conceptId] || 0) + 1;
    }
  }
  // Repeated misses suggest going back to the lesson.
  const recentMisses = s.answers.filter(a => a.c === q.conceptId).slice(-3).filter(a => !a.ok).length;
  s.phase = 'feedback';
  s.fb = { qid: q.id, selected: picked, ok, missed, wrong, suggestLesson: !ok && recentMisses >= C.lessonHintAfterMisses };
  return s.fb;
}

// Ends a session, keeping everything already recorded. Returns the summary, or null when nothing was answered.
export function finishSession(topic, ts, s, today = localDate(), now = Date.now()) {
  ts.session = null;
  if (!s || !s.asked) return null;
  const per = new Map();
  for (const a of s.answers) {
    const e = per.get(a.c) || { n: 0, ok: 0, last: true };
    e.n++;
    if (a.ok) e.ok++;
    e.last = a.ok;
    per.set(a.c, e);
  }
  const correct = s.answers.filter(a => a.ok).length;
  const summary = {
    id: s.id, mode: s.mode, date: today, ts: now,
    asked: s.asked, correct, incorrect: s.asked - correct, accuracy: Math.round((correct / s.asked) * 100),
    concepts: [...per.keys()],
    attention: [...per].filter(([, e]) => e.ok < e.n && (!e.last || e.ok / e.n < 0.75)).map(([id]) => id),
    wrong: [...new Set(s.answers.filter(a => !a.ok).map(a => a.q))]
  };
  ts.last = summary;
  ts.history.push({ id: summary.id, date: today, mode: s.mode, asked: summary.asked, correct });
  if (ts.history.length > C.maxHistory) ts.history.splice(0, ts.history.length - C.maxHistory);
  return summary;
}

// An unfinished session saved by an older version of the content may point at removed content.
export function repairSession(topic, ts, s, today = localDate(), rng = Math.random) {
  if ((s.phase === 'question' || s.phase === 'feedback') && !topic.questionById.has(s.cur?.qid || s.fb?.qid)) return advance(topic, ts, s, today, rng);
  if (s.phase === 'lesson' && !topic.conceptById.has(s.lesson)) return advance(topic, ts, s, today, rng);
  if (s.focus && !topic.conceptById.has(s.focus)) {
    s.focus = null;
    s.mode = 'quick';
    s.scope = { introducedOnly: true };
  }
  return s.phase;
}
