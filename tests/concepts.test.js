import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateTopic, validateManifest, indexTopic, loadTopics } from '../js/concepts/content.js';
import { emptyConcepts, topicState, normaliseConcepts, recordAnswer, levelOf, conceptInfo, conceptStatus, topicSummary, recommendNext, markLesson } from '../js/concepts/progress.js';
import { startSession, advance, submitAnswer, finishSession, beginQuestions, scopePool, repairSession } from '../js/concepts/session.js';
import { CONCEPT_CONFIG as C } from '../js/concepts/config.js';
import { addDays } from '../js/mastery/model.js';

const read = f => JSON.parse(readFileSync(new URL(`../content/concepts/${f}`, import.meta.url), 'utf8'));
const raw = () => JSON.parse(readFileSync(new URL('./fixtures/hcf-sample.json', import.meta.url), 'utf8'));   // the small sample the unit tests are written against
const shipped = () => read('hcf.json');
const clone = o => JSON.parse(JSON.stringify(o));
const fresh = () => { const topic = indexTopic(raw()); const cs = emptyConcepts(); return { topic, cs, ts: topicState(cs, 'hcf') }; };
const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const D0 = '2026-03-02';
const errorsOf = c => validateTopic(c, 'hcf').errors;

// ---------- content ----------

test('the sample fixture and the shipped content are both valid with no warnings', () => {
  assert.deepEqual(validateManifest(read('index.json')).errors, []);
  const r = validateTopic(raw(), 'hcf');
  assert.deepEqual(r, { errors: [], warnings: [] });
  assert.deepEqual(validateTopic(shipped(), 'hcf'), { errors: [], warnings: [] });
});

test('the shipped content is the complete curriculum: 7 modules, 24 concepts, 200 questions, all reachable', () => {
  const c = shipped();
  const t = indexTopic(c);
  assert.equal(t.modules.length, 7);
  assert.equal(t.concepts.length, 24);
  assert.equal(t.questions.length, 200);
  // every question belongs to a concept in a module, every concept has questions and several angles
  for (const k of t.concepts) assert.ok(t.byConcept.get(k.id).length >= 7, k.id);
  for (const k of t.concepts) assert.ok(t.angles.get(k.id).length >= 2, `${k.id} needs several angles`);
  // nothing is lost in the pool a Custom Practice session sees, and each question can be presented and scored
  const ts = topicState(emptyConcepts(), 'hcf');
  assert.equal(scopePool(t, ts, {}).length, 200);
  for (const q of t.questions) {
    const { session: s } = startSession(t, ts, { mode: 'custom', scope: { qids: [q.id] }, length: 1 }, D0, 1, seeded(3));
    assert.equal(s.cur.qid, q.id);
    assert.deepEqual([...s.cur.order].sort(), q.options.map(o => o.id).sort());
    assert.equal(submitAnswer(t, topicState(emptyConcepts(), 'hcf'), s, q.correctOptionIds, D0).ok, true, q.id);
  }
  // the curriculum is in module order with prerequisites introduced before use
  assert.equal(t.concepts[0].id, 'hcf-c001');
  assert.ok(t.concepts.every(k => t.moduleById.has(k.moduleId)));
});

test('progress saved against the old sample is kept when the full content is installed', () => {
  const sample = indexTopic(raw());
  const ts = topicState(emptyConcepts(), 'hcf');
  for (const q of ['hcf-q001', 'hcf-q002', 'hcf-q003', 'hcf-q007']) recordAnswer(ts, sample, { id: q, qid: q, cid: sample.questionById.get(q).conceptId, angle: sample.questionById.get(q).angle, ok: true, assisted: false }, D0);
  ts.position = 'hcf-c003';
  const full = indexTopic(shipped());
  const back = normaliseConcepts(JSON.parse(JSON.stringify({ topics: { hcf: ts } }))).topics.hcf;
  const sum = topicSummary(back, full, D0).counts;
  assert.equal(sum.total, 24);
  assert.equal(sum.attempted, 4);
  assert.equal(sum.introduced, 2);
  assert.equal(back.position, 'hcf-c003');
  assert.equal(conceptStatus(back, full, 'hcf-c001', D0).r.c, 3);
  assert.equal(conceptStatus(back, full, 'hcf-c024', D0).level, 'unstarted');
});

test('modules and concepts come out in curriculum order, with questions grouped by concept', () => {
  const c = raw();
  c.modules.reverse();
  c.concepts.reverse();
  const t = indexTopic(c);
  assert.deepEqual(t.modules.map(m => m.id), ['hcf-m01', 'hcf-m02']);
  assert.deepEqual(t.concepts.map(k => k.id), ['hcf-c001', 'hcf-c002', 'hcf-c003']);
  assert.equal(t.questions.length, 9);
  assert.deepEqual(t.byConcept.get('hcf-c002').map(q => q.id), ['hcf-q004', 'hcf-q005', 'hcf-q006']);
  assert.deepEqual(t.byModule.get('hcf-m01').map(k => k.id), ['hcf-c001', 'hcf-c002']);
});

test('Unicode maths symbols and line breaks pass through content untouched', () => {
  const c = raw();
  c.questions[0].prompt = '6 × 3 ≠ 20 ≤ 21 ≥ √16 ÷ 2² + 3³\nsecond line';
  assert.deepEqual(errorsOf(c), []);
  assert.equal(indexTopic(c).questionById.get('hcf-q001').prompt, '6 × 3 ≠ 20 ≤ 21 ≥ √16 ÷ 2² + 3³\nsecond line');
});

test('validation names the problem and the item that has it', () => {
  const bad = (edit, pattern) => {
    const c = raw();
    edit(c);
    const e = errorsOf(c);
    assert.ok(e.some(m => pattern.test(m)), `expected ${pattern} in ${JSON.stringify(e)}`);
  };
  bad(c => { c.schemaVersion = '2.0'; }, /schemaVersion/);
  bad(c => { delete c.title; }, /"title"/);
  bad(c => { c.modules[1].id = 'hcf-m01'; }, /duplicate module id/);
  bad(c => { c.concepts[1].id = 'hcf-c001'; }, /duplicate concept id/);
  bad(c => { c.questions[1].id = 'hcf-q001'; }, /duplicate question id/);
  bad(c => { c.concepts[0].moduleId = 'nope'; }, /Concept "hcf-c001".*moduleId "nope"/);
  bad(c => { c.questions[0].conceptId = 'nope'; }, /Question "hcf-q001".*conceptId/);
  bad(c => { c.concepts[1].prerequisites = ['ghost']; }, /prerequisite "ghost"/);
  bad(c => { c.concepts[0].prerequisites = ['hcf-c002']; }, /Circular prerequisites/);
  bad(c => { c.questions[0].type = 'free_text'; }, /unsupported type "free_text"/);
  bad(c => { c.questions[0].difficulty = 6; }, /Question "hcf-q001".*difficulty/);
  bad(c => { c.concepts[0].difficulty = 0; }, /Concept "hcf-c001".*difficulty/);
  bad(c => { c.questions[0].options[1].id = 'a'; }, /duplicate option id "a"/);
  bad(c => { c.questions[0].correctOptionIds = ['z']; }, /correct option "z"/);
  bad(c => { c.questions[0].correctOptionIds = ['a', 'b']; }, /single_choice.*exactly one/);
  bad(c => { c.questions[2].options.push({ id: 'maybe', text: 'Maybe', feedback: '' }); }, /yes_no.*exactly two/);
  bad(c => { c.questions[3].correctOptionIds = []; }, /multiple_choice/);
  bad(c => { c.questions[0].prompt = '  '; }, /prompt must not be empty/);
  bad(c => { c.questions[0].explanation = ''; }, /explanation must not be empty/);
  bad(c => { c.concepts[0].order = 0; }, /order must be a positive integer/);
});

test('missing optional content is tolerated with a warning, not an error', () => {
  const c = raw();
  delete c.concepts[0].lesson;
  delete c.questions[0].tags;
  delete c.questions[0].takeaway;
  delete c.questions[0].shuffleOptions;
  c.questions = c.questions.filter(q => q.conceptId !== 'hcf-c003');
  const r = validateTopic(c, 'hcf');
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some(w => /no lesson/.test(w)));
  assert.ok(r.warnings.some(w => /hcf-c003.*no questions/.test(w)));
  const t = indexTopic(c);
  assert.deepEqual(t.conceptById.get('hcf-c001').lesson, {});
});

test('an invalid topic is reported and does not stop other topics from loading', async () => {
  const bad = raw();
  bad.questions[0].correctOptionIds = ['zzz'];
  const files = {
    'index.json': { schemaVersion: '1.0', topics: [{ id: 'hcf', title: 'HCF', file: 'hcf.json', order: 1 }, { id: 'lcm', title: 'LCM', file: 'lcm.json', order: 2 }, { id: 'gone', title: 'Gone', file: 'gone.json', order: 3 }, { id: 'off', title: 'Off', file: 'off.json', order: 4, enabled: false }] },
    'hcf.json': raw(),
    'lcm.json': { ...bad, topicId: 'lcm' }
  };
  const origError = console.error;
  console.error = () => {};
  try {
    const r = await loadTopics(async f => { if (!files[f]) throw new Error(`${f} could not be loaded (HTTP 404).`); return clone(files[f]); });
    assert.deepEqual(r.topics.map(t => t.entry.id), ['hcf', 'lcm', 'gone']);
    assert.ok(r.topics[0].info && !r.topics[0].errors.length);
    assert.ok(!r.topics[1].info && /zzz/.test(r.topics[1].errors.join()));
    assert.ok(!r.topics[2].info && /404/.test(r.topics[2].errors.join()));
  } finally { console.error = origError; }
});

test('manifest paths cannot escape the content folder', () => {
  const m = validateManifest({ schemaVersion: '1.0', topics: [{ id: 'a', title: 'A', file: '../../x.json' }, { id: 'b', title: 'B', file: 'https://x.test/b.json' }, { id: 'c', title: 'C', file: 'c.json' }] });
  assert.deepEqual(m.topics.map(t => t.id), ['c']);
  assert.equal(m.errors.length, 2);
});

// ---------- answers, mastery, scheduling ----------

const answer = (ctx, qid, ok, day, extra = {}) => recordAnswer(ctx.ts, ctx.topic, { id: `${qid}-${day}-${Math.random()}`, qid, cid: ctx.topic.questionById.get(qid).conceptId, angle: ctx.topic.questionById.get(qid).angle, ok, assisted: false, ...extra }, day, Date.now());
const level = (ctx, cid = 'hcf-c001') => conceptStatus(ctx.ts, ctx.topic, cid, D0).level;

test('a duplicate answer id is counted only once', () => {
  const x = fresh();
  const a = { id: 'x#0', qid: 'hcf-q001', cid: 'hcf-c001', angle: 'definition', ok: true, assisted: false };
  assert.equal(recordAnswer(x.ts, x.topic, a, D0), true);
  assert.equal(recordAnswer(x.ts, x.topic, a, D0), false);
  assert.equal(x.ts.concepts['hcf-c001'].n, 1);
  assert.equal(x.ts.questions['hcf-q001'].n, 1);
});

test('viewing a lesson introduces a concept as Learning but never awards more', () => {
  const x = fresh();
  assert.equal(level(x), 'unstarted');
  markLesson(x.ts, 'hcf-c001', D0);
  assert.equal(level(x), 'learning');
  assert.equal(x.ts.concepts['hcf-c001'].n, 0);
  assert.equal(topicSummary(x.ts, x.topic, D0).counts.introduced, 1);
  assert.equal(topicSummary(x.ts, x.topic, D0).counts.mastered, 0);
});

test('levels: learning, developing, familiar, mastered follow the configured thresholds', () => {
  const x = fresh();
  const qs = ['hcf-q001', 'hcf-q002', 'hcf-q003'];
  answer(x, qs[0], false, D0);
  assert.equal(level(x), 'learning');
  answer(x, qs[1], true, D0);
  assert.equal(level(x), 'developing');
  // Same day, many correct answers, even from many questions: not familiar (needs two days).
  for (const q of [...qs, ...qs, ...qs]) answer(x, q, true, D0);
  assert.equal(level(x), 'developing');
  const d1 = addDays(D0, 3);
  for (const q of qs) answer(x, q, true, d1);
  assert.equal(conceptStatus(x.ts, x.topic, 'hcf-c001', d1).level, 'familiar');
  // Mastered also needs three correct days and delayed recall.
  const d2 = addDays(D0, 8);
  for (const q of qs) answer(x, q, true, d2);
  const m = x.ts.concepts['hcf-c001'];
  assert.ok(m.dl >= 1 && m.okDays.length >= 3);
  assert.equal(conceptStatus(x.ts, x.topic, 'hcf-c001', d2).level, 'mastered');
});

test('repeating one memorised question never reaches familiar or mastered', () => {
  const x = fresh();
  for (let d = 0; d < 12; d++) answer(x, 'hcf-q001', true, addDays(D0, d * 4));
  const r = x.ts.concepts['hcf-c001'];
  assert.equal(r.qo.length, 1);
  assert.equal(levelOf(r, conceptInfo(x.topic, 'hcf-c001')), 'developing');
});

test('a concept with few questions can still be mastered: requirements scale to what exists', () => {
  const c = raw();
  c.questions = c.questions.filter(q => q.conceptId !== 'hcf-c001' || q.id === 'hcf-q001');
  const topic = indexTopic(c);
  const ts = topicState(emptyConcepts(), 'hcf');
  const info = conceptInfo(topic, 'hcf-c001');
  assert.equal(info.nQ, 1);
  for (let d = 0; d < 10; d++) recordAnswer(ts, topic, { id: `i${d}`, qid: 'hcf-q001', cid: 'hcf-c001', angle: 'definition', ok: true, assisted: false }, addDays(D0, d * 4));
  assert.equal(levelOf(ts.concepts['hcf-c001'], info), 'mastered');
});

test('assisted answers count as attempts but never as evidence of understanding', () => {
  const x = fresh();
  for (let d = 0; d < 6; d++) for (const q of ['hcf-q001', 'hcf-q002', 'hcf-q003']) answer(x, q, true, addDays(D0, d * 3), { assisted: true });
  const r = x.ts.concepts['hcf-c001'];
  assert.equal(r.as, 18);
  assert.equal(r.qo.length, 0);
  assert.equal(levelOf(r, conceptInfo(x.topic, 'hcf-c001')), 'developing');
  assert.equal(r.due, null);
});

test('a familiar concept answered wrongly needs revision, and recovers after correct answers', () => {
  const x = fresh();
  const qs = ['hcf-q001', 'hcf-q002', 'hcf-q003'];
  for (const d of [0, 3]) for (const q of qs) answer(x, q, true, addDays(D0, d));
  const d9 = addDays(D0, 9);
  assert.equal(conceptStatus(x.ts, x.topic, 'hcf-c001', d9).level, 'familiar');
  answer(x, 'hcf-q001', false, d9);
  assert.equal(conceptStatus(x.ts, x.topic, 'hcf-c001', d9).level, 'revision');
  answer(x, 'hcf-q002', true, d9);
  answer(x, 'hcf-q003', true, d9);
  assert.notEqual(conceptStatus(x.ts, x.topic, 'hcf-c001', d9).level, 'revision');
});

test('revision intervals: 1, 3, 7, 14, 30, 60, 90 days, one stage per due day', () => {
  const x = fresh();
  const r = () => x.ts.concepts['hcf-c001'];
  answer(x, 'hcf-q001', true, D0);
  assert.equal(r().due, addDays(D0, 1));
  // Many correct answers on the same day do not advance the stage.
  for (const q of ['hcf-q002', 'hcf-q003', 'hcf-q001']) answer(x, q, true, D0);
  assert.equal(r().stage, 0);
  let day = D0;
  const expected = C.intervals.slice(1);
  for (const gap of expected) {
    day = r().due;
    answer(x, 'hcf-q001', true, day);
    answer(x, 'hcf-q002', true, day);   // a second answer the same day: no second step
    assert.equal(r().due, addDays(day, gap));
  }
  assert.equal(r().stage, C.intervals.length - 1);
  day = r().due;
  answer(x, 'hcf-q001', true, day);
  assert.equal(r().due, addDays(day, 90), 'the last stage repeats');
});

test('practising early does not advance the schedule; an incorrect answer shortens it', () => {
  const x = fresh();
  const r = () => x.ts.concepts['hcf-c001'];
  answer(x, 'hcf-q001', true, D0);
  const d1 = r().due;
  answer(x, 'hcf-q001', true, d1);       // stage 1, due in 3 days
  assert.equal(r().stage, 1);
  const early = addDays(d1, 1);
  answer(x, 'hcf-q002', true, early);
  assert.equal(r().stage, 1);
  assert.equal(r().due, addDays(d1, 3));
  answer(x, 'hcf-q003', false, early);
  assert.equal(r().stage, 0);
  assert.equal(r().due, addDays(early, 1));
  assert.equal(r().lapses, 1);
});

test('a concept becomes due and is flagged when its date arrives', () => {
  const x = fresh();
  answer(x, 'hcf-q001', true, D0);
  assert.equal(conceptStatus(x.ts, x.topic, 'hcf-c001', D0).due, false);
  assert.equal(conceptStatus(x.ts, x.topic, 'hcf-c001', addDays(D0, 1)).due, true);
});

// ---------- sessions ----------

const play = (x, s, picks, today = D0) => {
  const out = [];
  for (let i = 0; i < 200 && s.phase !== 'done'; i++) {
    if (s.phase === 'lesson') { beginQuestions(x.topic, x.ts, s, {}, today); continue; }
    if (!s.cur) break;
    const q = x.topic.questionById.get(s.cur.qid);
    const fb = submitAnswer(x.topic, x.ts, s, picks(q, s), today);
    out.push({ q, fb });
    if (advance(x.topic, x.ts, s, today, seeded(i + 7)) !== 'question' && s.phase !== 'lesson') break;
  }
  return out;
};
const right = q => q.correctOptionIds;
const wrongPick = q => [q.options.find(o => !q.correctOptionIds.includes(o.id)).id];

test('Guided Learning opens with a lesson for the first concept, and revisiting never repeats it once seen', () => {
  const x = fresh();
  const { session: s } = startSession(x.topic, x.ts, { mode: 'guided' }, D0, 1, seeded(3));
  assert.equal(s.phase, 'lesson');
  assert.equal(s.lesson, 'hcf-c001');
  assert.equal(x.ts.position, 'hcf-c001');
  assert.equal(x.ts.concepts['hcf-c001'], undefined, 'nothing is recorded until the lesson is read or skipped');
  assert.equal(beginQuestions(x.topic, x.ts, s, {}, D0, seeded(1)), 'question');
  assert.equal(x.ts.concepts['hcf-c001'].lv, D0);
  assert.equal(x.topic.questionById.get(s.cur.qid).conceptId, 'hcf-c001');
});

test('skipping a lesson is not viewing it, and still lets the session proceed', () => {
  const x = fresh();
  const { session: s } = startSession(x.topic, x.ts, { mode: 'guided' }, D0, 1, seeded(3));
  beginQuestions(x.topic, x.ts, s, { skipped: true }, D0, seeded(1));
  const r = x.ts.concepts['hcf-c001'];
  assert.equal(r.lv, null);
  assert.equal(r.sk, D0);
  assert.equal(s.phase, 'question');
});

test('Guided Learning teaches one concept at a time, then moves on to the next with its lesson', () => {
  const x = fresh();
  const { session: s } = startSession(x.topic, x.ts, { mode: 'guided', length: 0 }, D0, 1, seeded(5));
  const seen = [];
  for (let i = 0; i < 40 && s.mode; i++) {
    if (s.phase === 'lesson') { seen.push(`lesson:${s.lesson}`); beginQuestions(x.topic, x.ts, s, {}, D0, seeded(i)); continue; }
    const q = x.topic.questionById.get(s.cur.qid);
    seen.push(q.conceptId);
    submitAnswer(x.topic, x.ts, s, right(q), D0);
    if (seen.filter(v => !v.startsWith('lesson')).length >= 9) break;
    advance(x.topic, x.ts, s, D0, seeded(i + 100));
  }
  const lessons = seen.filter(v => v.startsWith('lesson'));
  assert.deepEqual(lessons, ['lesson:hcf-c001', 'lesson:hcf-c002', 'lesson:hcf-c003']);
  // Each new concept's lesson comes before its first question.
  assert.equal(seen[0], 'lesson:hcf-c001');
  assert.ok(seen.indexOf('lesson:hcf-c002') < seen.indexOf('hcf-c002'));
  assert.ok(seen.indexOf('lesson:hcf-c003') < seen.indexOf('hcf-c003'));
  assert.equal(x.ts.position, 'hcf-c003');
  assert.ok(x.ts.concepts['hcf-c001'].gd && x.ts.concepts['hcf-c002'].gd);
});

test('Quick Practice needs an introduced concept; otherwise it asks the learner to begin with a lesson', () => {
  const x = fresh();
  assert.deepEqual(startSession(x.topic, x.ts, { mode: 'quick' }, D0), { error: 'none-introduced' });
  markLesson(x.ts, 'hcf-c002', D0);
  const { session } = startSession(x.topic, x.ts, { mode: 'quick', length: 3 }, D0, 1, seeded(1));
  assert.equal(session.phase, 'question');
  assert.equal(x.topic.questionById.get(session.cur.qid).conceptId, 'hcf-c002', 'only introduced concepts are asked');
});

test('Quick Practice prioritises a weak concept over one that is going well', () => {
  const x = fresh();
  for (const q of ['hcf-q001', 'hcf-q002', 'hcf-q003']) answer(x, q, true, D0);
  answer(x, 'hcf-q007', false, D0);
  const picks = {};
  for (let i = 0; i < 40; i++) {
    const { session: s } = startSession(x.topic, x.ts, { mode: 'quick', length: 1 }, D0, 1, seeded(i + 1));
    const c = x.topic.questionById.get(s.cur.qid).conceptId;
    picks[c] = (picks[c] || 0) + 1;
  }
  assert.ok(picks['hcf-c003'] >= 36, JSON.stringify(picks));
});

test('a wrong answer returns as a different question about the same concept after 2 to 4 others, preferring another angle', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const x = fresh();
    for (const q of ['hcf-q001', 'hcf-q004', 'hcf-q007']) answer(x, q, true, D0);
    const rng = seeded(seed);
    const { session: s } = startSession(x.topic, x.ts, { mode: 'quick', length: 0 }, addDays(D0, 1), 1, rng);
    let missedAt = -1, missed = null, back = -1;
    const log = [];
    for (let i = 0; i < 14; i++) {
      const q = x.topic.questionById.get(s.cur.qid);
      log.push(q.id);
      if (missedAt < 0) { submitAnswer(x.topic, x.ts, s, wrongPick(q), addDays(D0, 1)); missedAt = i; missed = q; }
      else { submitAnswer(x.topic, x.ts, s, right(q), addDays(D0, 1)); if (back < 0 && q.conceptId === missed.conceptId && q.id !== missed.id) back = i; }
      advance(x.topic, x.ts, s, addDays(D0, 1), rng);
    }
    assert.ok(back > 0, `seed ${seed}: the concept came back (${log})`);
    const between = back - missedAt - 1;
    assert.ok(between >= 2 && between <= 4, `seed ${seed}: ${between} questions between (${log})`);
    assert.notEqual(log[back], missed.id);
    const sameQuestionSoon = log.slice(missedAt + 1, back + 1).includes(missed.id);
    assert.equal(sameQuestionSoon, false, `seed ${seed}: the missed question must not return immediately`);
  }
});

test('with only one question available there is no immediate repeat and no endless loop', () => {
  const c = raw();
  c.questions = c.questions.filter(q => q.id === 'hcf-q001');
  const topic = indexTopic(c);
  const cs = emptyConcepts(), ts = topicState(cs, 'hcf');
  markLesson(ts, 'hcf-c001', D0);
  const { session: s } = startSession(topic, ts, { mode: 'quick', length: 5 }, D0, 1, seeded(2));
  for (let i = 0; i < 5; i++) { submitAnswer(topic, ts, s, wrongPick(topic.questionById.get(s.cur.qid)), D0); advance(topic, ts, s, D0, seeded(i)); }
  assert.equal(s.revisits.length, 0, 'no alternative question, so no revisit is queued');
  assert.equal(s.asked, 5);
  assert.equal(advance(topic, ts, s, D0, seeded(1)), 'done', 'the session ends at its length instead of looping');
  assert.equal(s.cur, null);
});

test('a concept is revisited at most twice in one session', () => {
  const x = fresh();
  markLesson(x.ts, 'hcf-c002', D0);
  const rng = seeded(4);
  const { session: s } = startSession(x.topic, x.ts, { mode: 'quick', length: 0 }, D0, 1, rng);
  for (let i = 0; i < 12; i++) { submitAnswer(x.topic, x.ts, s, wrongPick(x.topic.questionById.get(s.cur.qid)), D0); advance(x.topic, x.ts, s, D0, rng); }
  assert.ok(s.rc['hcf-c002'] <= C.maxRevisitsPerConcept);
});

test('after a question is answered it cannot be answered or counted again', () => {
  const x = fresh();
  markLesson(x.ts, 'hcf-c001', D0);
  const { session: s } = startSession(x.topic, x.ts, { mode: 'quick', length: 3 }, D0, 1, seeded(1));
  const q = x.topic.questionById.get(s.cur.qid);
  assert.ok(submitAnswer(x.topic, x.ts, s, right(q), D0));
  assert.equal(submitAnswer(x.topic, x.ts, s, right(q), D0), null);
  assert.equal(x.ts.concepts['hcf-c001'].n, 1);
  assert.equal(s.asked, 1);
  // A refresh restores the saved session as plain data, still in the feedback phase.
  const restored = JSON.parse(JSON.stringify(s));
  assert.equal(restored.phase, 'feedback');
  assert.equal(submitAnswer(x.topic, x.ts, restored, right(q), D0), null);
  assert.equal(x.ts.questions[q.id].n, 1);
});

test('answers are scored by stable option ids, whatever order the options were shown in', () => {
  const x = fresh();
  markLesson(x.ts, 'hcf-c002', D0);
  for (let seed = 1; seed < 30; seed++) {
    const ts = topicState(emptyConcepts(), 'hcf');
    markLesson(ts, 'hcf-c002', D0);
    const { session: s } = startSession(x.topic, ts, { mode: 'custom', scope: { qids: ['hcf-q004', 'hcf-q006'] }, length: 2 }, D0, 1, seeded(seed));
    const q = x.topic.questionById.get(s.cur.qid);
    assert.deepEqual([...s.cur.order].sort(), q.options.map(o => o.id).sort());
    const fb = submitAnswer(x.topic, ts, s, q.correctOptionIds, D0);
    assert.equal(fb.ok, true);
  }
});

test('shuffleOptions false keeps the written order; true shuffles', () => {
  const x = fresh();
  const rng = seeded(9);
  const orders = new Set();
  for (let i = 0; i < 20; i++) {
    const ts = topicState(emptyConcepts(), 'hcf');
    const a = startSession(x.topic, ts, { mode: 'custom', scope: { qids: ['hcf-q005'] }, length: 1 }, D0, 1, rng).session;
    assert.deepEqual(a.cur.order, ['yes', 'no']);
    const b = startSession(x.topic, ts, { mode: 'custom', scope: { qids: ['hcf-q004'] }, length: 1 }, D0, 1, rng).session;
    orders.add(b.cur.order.join());
  }
  assert.ok(orders.size > 1);
});

test('multiple choice needs every correct option and no incorrect one; feedback separates them', () => {
  const x = fresh();
  const mk = () => { const ts = topicState(emptyConcepts(), 'hcf'); return { ts, s: startSession(x.topic, ts, { mode: 'custom', scope: { qids: ['hcf-q004'] }, length: 1 }, D0, 1, seeded(1)).session }; };
  let { ts, s } = mk();
  let fb = submitAnswer(x.topic, ts, s, ['a', 'b', 'c', 'e'], D0);
  assert.equal(fb.ok, true);
  ({ ts, s } = mk());
  fb = submitAnswer(x.topic, ts, s, ['a', 'b', 'd'], D0);
  assert.equal(fb.ok, false);
  assert.deepEqual(fb.wrong, ['d']);
  assert.deepEqual(fb.missed.sort(), ['c', 'e']);
  ({ ts, s } = mk());
  assert.equal(submitAnswer(x.topic, ts, s, ['a', 'b', 'c'], D0).ok, false, 'a partial answer is not fully correct');
  ({ ts, s } = mk());
  assert.equal(submitAnswer(x.topic, ts, s, [], D0), null, 'nothing selected');
  ({ ts, s } = mk());
  assert.equal(submitAnswer(x.topic, ts, s, ['not-an-option'], D0), null, 'unknown ids are ignored');
});

test('Custom Practice respects every filter', () => {
  const x = fresh();
  const ids = scope => scopePool(x.topic, x.ts, scope, D0).map(q => q.id);
  assert.equal(ids({}).length, 9);
  assert.deepEqual(ids({ moduleIds: ['hcf-m02'] }), ['hcf-q007', 'hcf-q008', 'hcf-q009']);
  assert.deepEqual(ids({ conceptIds: ['hcf-c002'] }), ['hcf-q004', 'hcf-q005', 'hcf-q006']);
  assert.deepEqual(ids({ difficulties: [2] }), ['hcf-q006', 'hcf-q008', 'hcf-q009']);
  assert.deepEqual(ids({ types: ['yes_no'] }), ['hcf-q003', 'hcf-q005', 'hcf-q007', 'hcf-q009']);
  assert.deepEqual(ids({ types: ['multiple_choice'], moduleIds: ['hcf-m01'] }), ['hcf-q004']);
  assert.deepEqual(ids({ angles: ['application'] }), ['hcf-q009']);
  assert.deepEqual(ids({ filter: 'attempted' }), []);
  assert.equal(ids({ filter: 'unattempted' }).length, 9);
  answer(x, 'hcf-q001', true, D0);
  answer(x, 'hcf-q005', false, D0);
  assert.deepEqual(ids({ filter: 'attempted' }), ['hcf-q001', 'hcf-q005']);
  assert.deepEqual(ids({ filter: 'incorrect' }), ['hcf-q005']);
  assert.equal(ids({ filter: 'unattempted' }).length, 7);
  assert.deepEqual(ids({ filter: 'attempted', types: ['yes_no'] }), ['hcf-q005']);
});

test('a custom session is capped at the number of matching questions, and an empty match is reported', () => {
  const x = fresh();
  const r = startSession(x.topic, x.ts, { mode: 'custom', scope: { moduleIds: ['hcf-m02'] }, length: 10 }, D0, 1, seeded(1));
  assert.equal(r.session.limit, 3);
  assert.equal(r.session.capped, true);
  assert.deepEqual(startSession(x.topic, x.ts, { mode: 'custom', scope: { filter: 'incorrect' }, length: 5 }, D0), { error: 'empty' });
});

test('a custom session asks every matching question once before ending', () => {
  const x = fresh();
  const { session: s } = startSession(x.topic, x.ts, { mode: 'custom', scope: { moduleIds: ['hcf-m01'] }, length: 20 }, D0, 1, seeded(6));
  const asked = [];
  for (;;) {
    asked.push(s.cur.qid);
    submitAnswer(x.topic, x.ts, s, right(x.topic.questionById.get(s.cur.qid)), D0);
    if (advance(x.topic, x.ts, s, D0, seeded(asked.length)) === 'done') break;
  }
  assert.deepEqual([...asked].sort(), ['hcf-q001', 'hcf-q002', 'hcf-q003', 'hcf-q004', 'hcf-q005', 'hcf-q006']);
});

test('session length 1, 3 and continuous behave as chosen', () => {
  const x = fresh();
  markLesson(x.ts, 'hcf-c003', D0);
  for (const [length, expected] of [[1, 1], [3, 3]]) {
    const { session: s } = startSession(x.topic, x.ts, { mode: 'quick', length }, D0, 1, seeded(2));
    let n = 0;
    for (;;) { n++; submitAnswer(x.topic, x.ts, s, right(x.topic.questionById.get(s.cur.qid)), D0); if (advance(x.topic, x.ts, s, D0, seeded(n)) === 'done') break; }
    assert.equal(n, expected);
  }
  const { session: c } = startSession(x.topic, x.ts, { mode: 'quick', length: 0 }, D0, 1, seeded(2));
  for (let i = 0; i < 25; i++) { submitAnswer(x.topic, x.ts, c, right(x.topic.questionById.get(c.cur.qid)), D0); assert.equal(advance(x.topic, x.ts, c, D0, seeded(i)), 'question'); }
});

test('finishing early keeps every recorded answer, ignores unanswered questions, and summarises the session', () => {
  const x = fresh();
  markLesson(x.ts, 'hcf-c002', D0);
  const { session: s } = startSession(x.topic, x.ts, { mode: 'quick', length: 10 }, D0, 1, seeded(8));
  x.ts.session = s;
  const q1 = x.topic.questionById.get(s.cur.qid);
  submitAnswer(x.topic, x.ts, s, wrongPick(q1), D0);
  advance(x.topic, x.ts, s, D0, seeded(1));
  const q2 = x.topic.questionById.get(s.cur.qid);
  submitAnswer(x.topic, x.ts, s, right(q2), D0);
  advance(x.topic, x.ts, s, D0, seeded(2));   // a third question is shown but never answered
  const sum = finishSession(x.topic, x.ts, s, D0, 5);
  assert.equal(x.ts.session, null);
  assert.equal(sum.asked, 2);
  assert.equal(sum.correct, 1);
  assert.equal(sum.incorrect, 1);
  assert.equal(sum.accuracy, 50);
  assert.deepEqual(sum.wrong, [q1.id]);
  assert.deepEqual(sum.attention, ['hcf-c002']);
  assert.equal(x.ts.concepts['hcf-c002'].n, 2);
  assert.equal(x.ts.last, sum);
  assert.equal(x.ts.history.length, 1);
  assert.equal(finishSession(x.topic, x.ts, null), null);
});

test('repeated misses on a concept suggest returning to its lesson', () => {
  const x = fresh();
  markLesson(x.ts, 'hcf-c002', D0);
  const rng = seeded(11);
  const { session: s } = startSession(x.topic, x.ts, { mode: 'quick', length: 0 }, D0, 1, rng);
  const first = submitAnswer(x.topic, x.ts, s, wrongPick(x.topic.questionById.get(s.cur.qid)), D0);
  assert.equal(first.suggestLesson, false);
  advance(x.topic, x.ts, s, D0, rng);
  const second = submitAnswer(x.topic, x.ts, s, wrongPick(x.topic.questionById.get(s.cur.qid)), D0);
  assert.equal(second.suggestLesson, true);
});

// ---------- persistence and content replacement ----------

test('session and progress survive a JSON round trip and a refresh mid-question', () => {
  const x = fresh();
  markLesson(x.ts, 'hcf-c001', D0);
  const { session: s } = startSession(x.topic, x.ts, { mode: 'quick', length: 5 }, D0, 1, seeded(3));
  x.ts.session = s;
  const order = [...s.cur.order];
  const stored = normaliseConcepts(JSON.parse(JSON.stringify(x.cs)));
  const back = stored.topics.hcf.session;
  assert.deepEqual(back.cur.order, order, 'the same question with the same option order after a refresh');
  assert.equal(back.phase, 'question');
});

test('normaliseConcepts accepts missing, partial and malformed saved data', () => {
  assert.deepEqual(normaliseConcepts(undefined).topics, {});
  assert.deepEqual(normaliseConcepts('junk').topics, {});
  const n = normaliseConcepts({ topics: { hcf: { concepts: { a: {} }, settings: { length: 99 } } } });
  assert.equal(n.topics.hcf.settings.length, C.defaultLength);
  assert.deepEqual(n.topics.hcf.applied, []);
  assert.deepEqual(n.topics.hcf.concepts, { a: {} });
});

test('replacing the content keeps progress for unchanged ids, ignores removed questions, and recognises new ones', () => {
  const x = fresh();
  for (const q of ['hcf-q001', 'hcf-q002', 'hcf-q003', 'hcf-q004']) answer(x, q, true, D0);
  answer(x, 'hcf-q009', false, D0);
  const saved = JSON.parse(JSON.stringify(x.cs));

  const next = raw();
  next.questions = next.questions.filter(q => q.id !== 'hcf-q002');                       // removed
  next.questions.push({ ...clone(next.questions[0]), id: 'hcf-q100', angle: 'comparison' }); // added
  next.modules.push({ id: 'hcf-m03', title: 'Methods', description: '', order: 3 });
  next.concepts.push({ id: 'hcf-c004', moduleId: 'hcf-m03', title: 'Listing factors', description: '', order: 1, difficulty: 2, prerequisites: ['hcf-c001'], lesson: {} });
  assert.deepEqual(errorsOf(next), []);
  const topic = indexTopic(next);
  const ts = normaliseConcepts(saved).topics.hcf;

  assert.equal(ts.questions['hcf-q001'].n, 1, 'unchanged ids keep their history');
  assert.equal(conceptStatus(ts, topic, 'hcf-c001', D0).r.c, 3);
  assert.equal(conceptStatus(ts, topic, 'hcf-c004', D0).level, 'unstarted', 'new concepts start fresh');
  assert.equal(ts.questions['hcf-q100'], undefined, 'new questions have no history');
  const sum = topicSummary(ts, topic, D0).counts;
  assert.equal(sum.total, 4);
  assert.equal(sum.attempted, 4, 'the removed question is not counted');
  assert.equal(conceptInfo(topic, 'hcf-c001').nQ, 3);
  // A learner whose saved session was on a removed question is moved on, not stranded.
  const s = { id: 's', mode: 'quick', scope: { introducedOnly: true }, limit: 5, phase: 'question', cur: { qid: 'hcf-q002', cid: 'hcf-c001', order: ['a'] }, fb: null, asked: 0, answers: [], revisits: [], rc: {}, recent: [], lastConcept: null, block: null, sinceReview: 0 };
  assert.equal(repairSession(topic, ts, s, D0, seeded(1)), 'question');
  assert.notEqual(s.cur.qid, 'hcf-q002');
});

test('progress is stored by reference: no content is copied into saved data', () => {
  const x = fresh();
  answer(x, 'hcf-q001', true, D0);
  const text = JSON.stringify(x.cs);
  assert.ok(!text.includes('Highest Common Factor'));
  assert.ok(!text.includes('What does HCF stand for'));
});

test('guided recommendation follows the saved position, then the curriculum and its prerequisites', () => {
  const x = fresh();
  assert.equal(recommendNext(x.ts, x.topic).id, 'hcf-c001');
  x.ts.position = 'hcf-c003';
  assert.equal(recommendNext(x.ts, x.topic).id, 'hcf-c003');
  x.ts.position = null;
  markLesson(x.ts, 'hcf-c001', D0);
  x.ts.concepts['hcf-c001'].gd = true;
  assert.equal(recommendNext(x.ts, x.topic).id, 'hcf-c002');
  markLesson(x.ts, 'hcf-c002', D0);
  x.ts.concepts['hcf-c002'].gd = true;
  x.ts.concepts['hcf-c003'] = { ...x.ts.concepts['hcf-c001'], gd: true };
  assert.equal(recommendNext(x.ts, x.topic), null);
});

test('the engine contains no topic-specific content', () => {
  const src = ['config', 'content', 'progress', 'session'].map(f => readFileSync(new URL(`../js/concepts/${f}.js`, import.meta.url), 'utf8')).join('\n');
  assert.ok(!/hcf|HCF|Highest Common/.test(src.replace(/\/\/.*$/gm, '')), 'no HCF wording in engine code');
});

test('a question missed in this session is not asked again while other questions about the concept exist', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const x = fresh();
    const rng = seeded(seed);
    const { session: s } = startSession(x.topic, x.ts, { mode: 'guided', length: 5 }, D0, 1, rng);
    beginQuestions(x.topic, x.ts, s, {}, D0, rng);
    const first = x.topic.questionById.get(s.cur.qid);
    submitAnswer(x.topic, x.ts, s, wrongPick(first), D0, 1, rng);
    for (let i = 0; i < 2; i++) {
      assert.notEqual(advance(x.topic, x.ts, s, D0, rng), 'done');
      if (s.phase === 'lesson') beginQuestions(x.topic, x.ts, s, {}, D0, rng);
      assert.notEqual(s.cur.qid, first.id, `seed ${seed}: the missed question came straight back`);
      submitAnswer(x.topic, x.ts, s, right(x.topic.questionById.get(s.cur.qid)), D0, 1, rng);
    }
  }
});

test('near the end of a short session a return visit is pulled in rather than lost', () => {
  const x = fresh();
  markLesson(x.ts, 'hcf-c001', D0);
  let queued = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const ts = topicState(emptyConcepts(), 'hcf');
    markLesson(ts, 'hcf-c001', D0);
    const rng = seeded(seed);
    const { session: s } = startSession(x.topic, ts, { mode: 'quick', length: 5 }, D0, 1, rng);
    submitAnswer(x.topic, ts, s, wrongPick(x.topic.questionById.get(s.cur.qid)), D0, 1, rng);
    if (s.revisits.length) { queued++; assert.ok(s.revisits[0].at >= 3 && s.revisits[0].at <= 4); }
  }
  assert.equal(queued, 30);
});

test('a custom session may ask for any number of questions, such as all of a long list', () => {
  const t = indexTopic(shipped());
  const ts = topicState(emptyConcepts(), 'hcf');
  assert.equal(startSession(t, ts, { mode: 'custom', scope: {}, length: 200 }, D0, 1, seeded(2)).session.limit, 200);
  assert.equal(startSession(t, ts, { mode: 'custom', scope: {}, length: 7 }, D0, 1, seeded(2)).session.limit, 7);
  assert.equal(startSession(t, ts, { mode: 'custom', scope: {}, length: 500 }, D0, 1, seeded(2)).session.limit, 200, 'capped at the matching questions');
});

test('a long custom session asks every matching question exactly once, even when many answers are wrong', () => {
  const t = indexTopic(shipped());
  const ts = topicState(emptyConcepts(), 'hcf');
  const rng = seeded(21);
  const { session: s } = startSession(t, ts, { mode: 'custom', scope: {}, length: 200 }, D0, 1, rng);
  const asked = [];
  for (;;) {
    const q = t.questionById.get(s.cur.qid);
    asked.push(q.id);
    submitAnswer(t, ts, s, wrongPick(q), D0, 1, rng);   // always wrong: the most revisit pressure
    if (advance(t, ts, s, D0, rng) === 'done') break;
  }
  assert.equal(asked.length, 200);
  assert.equal(new Set(asked).size, 200);
});
