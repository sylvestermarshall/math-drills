// The practice session: scheduling, answering, timing and saving.
import { getSkill, settingsFor } from './skills.js';
import { buildFacts, factFromId } from './facts.js';
import { buildQuestion, freshNumberQuestion, canBeFalse, isCorrect, answerText } from './generators.js';
import { createScheduler, createTruthPlanner } from './scheduler.js';
import { applyAttempt, factIdOfSavedQuestion } from './stats.js';
import { data, save } from './storage.js';
import { app, $, $$, esc, time } from './ui.js';
import { openRulesGuide, bookIcon } from './views/rulesGuide.js';
import { noteAttempt, M } from './mastery/runtime.js';
import { factExcluded } from './mastery/prefs.js';
import { defaultSelection } from './facts.js';
import { missedExplanation, pairText, fmt } from './factors/engine.js';

let session = null;

export const sessionActive = () => Boolean(session);

const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const QUEUE_SETTINGS = { duration: 0, repeat: false, questionTimer: 0 };

// Facts an exercise may use once the user's exclusions are applied.
export const eligibleFacts = (skill, settings, selection) => buildFacts(selection).filter(f => !factExcluded(M(), skill, f, settings));

// Three kinds of session share this screen:
//  - an exercise: `source` says where questions come from (facts, or a local number configuration)
//  - a review: `questions` replays saved questions
//  - a queue (Smart Practice, Study Mode, Focus recall): `queue` is a list of { q, b } questions, `blocks` the exercises behind them
export function startSession({ skill, settings, source, questions, onceThrough, onFinish, queue, blocks, mode, title, pos = 0, records = [], elapsed = 0, id, auto = true, persist, visibleTimer = false }) {
  if (queue) {
    session = {
      id: id || newId(), mode: mode || 'queue', title, queue, blocks, pos, auto, persist, visibleTimer, onFinish, skill: blocks[0]?.skill, settings: QUEUE_SETTINGS, cfg: QUEUE_SETTINGS,
      scheduler: { total: queue.length }, review: false, recent: [],
      records: [...records], correct: 0, incorrect: 0, streak: 0, best: 0, elapsed, qElapsed: 0,
      lastTick: performance.now(), paused: false, held: false, revealed: false, record: null, selected: [], step: 0, assisted: false
    };
    // Restored answers rebuild the running totals.
    for (const r of records) {
      if (r.correct) {
        session.correct++;
        session.streak++;
        session.best = Math.max(session.best, session.streak);
      } else {
        if (!r.skipped) session.incorrect++;
        session.streak = 0;
      }
    }
    history.replaceState(null, '', '#practice');
    nextQuestion();
    window.scrollTo(0, 0);
    return;
  }
  const recognition = getSkill(skill).kind === 'recognition' && skill !== 'all-factors';
  let scheduler;
  if (questions) {
    const selection = source.selection;
    scheduler = createScheduler({ items: questions, order: onceThrough ? 'sequential' : (selection?.order ?? 'shuffled'), rounds: onceThrough ? 1 : (selection?.rounds ?? 1), idOf: q => q.key });
  } else if (source.kind === 'numbers') {
    // No fixed set of facts: one slot per question, so Yes/No answers are still balanced.
    const slots = Array.from({ length: source.config.count || 10 }, (_, i) => ({ id: `n${i}` }));
    scheduler = createScheduler({ items: slots, order: 'sequential', rounds: source.config.count ? 1 : 0, planRound: recognition ? createTruthPlanner() : undefined });
  } else {
    const { selection } = source;
    scheduler = createScheduler({
      items: eligibleFacts(skill, settings, selection),
      order: selection.order,
      rounds: selection.rounds,
      planRound: getSkill(skill).kind === 'recognition' ? createTruthPlanner(canBeFalse(skill)) : undefined
    });
  }
  session = {
    id: newId(), mode: questions ? 'review' : 'manual', cfg: settings,
    skill, settings, source, scheduler, onFinish, review: Boolean(questions), recent: [],
    records: [], correct: 0, incorrect: 0, streak: 0, best: 0, elapsed: 0, qElapsed: 0,
    lastTick: performance.now(), paused: false, held: false, revealed: false, record: null, selected: [], step: 0, assisted: false
  };
  history.replaceState(null, '', '#practice');
  nextQuestion();
  window.scrollTo(0, 0);
}

function nextQuestion() {
  const t = session;
  if (t.queue) {
    nextQueued();
    return;
  }
  const entry = t.scheduler.next();
  if (!entry) {
    finishSession();
    return;
  }
  Object.assign(t, { entry, revealed: false, record: null, selected: [], qElapsed: 0, step: 0, assisted: false });
  if (entry.extra) t.q = structuredClone(entry.question);
  else if (t.review) t.q = structuredClone(entry.item);
  else if (t.source.kind === 'numbers') t.q = numberQuestion(t, entry.truth);
  else t.q = buildQuestion(t.skill, entry.item, t.settings, entry.truth);
  render();
  // Timing starts once the question is on screen and can be answered.
  t.lastTick = performance.now();
}

function nextQueued() {
  const t = session;
  const item = t.queue[t.pos];
  if (!item) {
    finishSession();
    return;
  }
  const previous = t.block;
  const block = t.blocks[item.b];
  Object.assign(t, { entry: { extra: false, position: t.pos + 1, item: item.q }, revealed: false, record: null, selected: [], qElapsed: 0, step: 0, assisted: false, block: item.b });
  t.q = structuredClone(item.q);
  t.cfg = { ...QUEUE_SETTINGS, questionTimer: block.settings?.questionTimer || 0 };
  t.transition = previous !== undefined && previous !== item.b ? blockSummary(previous, item.b) : null;
  t.persist?.(snapshot(t));
  render();
  if (t.transition) showTransition();
  t.lastTick = performance.now();
}

const blockQuestions = b => session.queue.filter(item => item.b === b).length;
const blockPosition = () => session.queue.slice(0, session.pos + 1).filter(item => item.b === session.block).length;

function blockSummary(done, next) {
  const t = session;
  const mine = t.records.filter(r => r.b === done && !r.skipped);
  return { name: t.blocks[done].name, correct: mine.filter(r => r.correct).length, total: mine.length, next: t.blocks[next].name };
}

// What a saved Study Mode session needs to come back exactly where it stopped.
// A question that already has its first answer recorded is not asked again after a restore.
export const snapshot = t => ({ id: t.id, pos: t.record ? t.pos + 1 : t.pos, records: t.records, elapsed: Math.round(t.elapsed) });

function showTransition() {
  const t = session;
  const { name, correct, total, next } = t.transition;
  const text = `<strong>${esc(name)} completed</strong><span>${correct}/${total} correct</span><span>Next: ${esc(next)}</span>`;
  if (t.auto !== false) {
    // A short note, not a page: practice carries straight on.
    const note = document.createElement('div');
    note.className = 'transition-note';
    note.setAttribute('role', 'status');
    note.innerHTML = text;
    $('.question-area').prepend(note);
    setTimeout(() => note.remove(), 4500);
    return;
  }
  t.held = true;
  $('#exercise').innerHTML = `<div class="transition-panel"><p class="eyebrow">EXERCISE COMPLETE</p><div class="transition-text">${text}</div><button class="primary" id="go-on">Continue <kbd>Enter</kbd></button></div>`;
  $('#hint').textContent = 'Take a breath, then continue when you are ready.';
  $('#go-on').onclick = continueAfterTransition;
  $('#go-on').focus();
}

function continueAfterTransition() {
  const t = session;
  if (!t?.held || !t.transition) return;
  t.held = false;
  t.lastTick = performance.now();
  t.transition = null;
  renderExercise();
}

function numberQuestion(t, truth) {
  const q = freshNumberQuestion(t.skill, t.source.config, t.settings, truth, t.recent);
  t.recent = [...t.recent.slice(-9), q.key];
  return q;
}

// What the current step asks for: 'numeric', 'boolean', 'choice' or 'multi'.
function inputType() {
  const { q, step } = session;
  if (q.steps) return q.steps[step].input;
  if (['numeric', 'blank'].includes(q.format)) return 'numeric';
  if (q.format === 'rapid') return 'boolean';
  return q.format;
}

const currentPrompt = () => session.q.steps?.[session.step].prompt ?? session.q.prompt;

function progressText() {
  const { scheduler, entry } = session;
  if (session.queue) return session.mode === 'study' ? `Overall ${session.pos + 1} of ${scheduler.total}` : `${session.pos + 1} / ${scheduler.total}`;
  if (entry.extra) return 'Repeating a missed question';
  if (session.review || session.source.kind === 'numbers') return `${entry.position}${scheduler.total ? ` / ${scheduler.total}` : ' · Unlimited'}`;
  const rounds = session.source.selection.rounds;
  const round = rounds ? `Round ${entry.round} of ${rounds}` : `Round ${entry.round}`;
  return `${round} · ${entry.position}${scheduler.total ? ` / ${scheduler.total}` : ''}`;
}

function eyebrow() {
  if (session.q.steps) return `STEP ${session.step + 1} OF ${session.q.steps.length}`;
  if (session.q.format === 'multi') return 'SELECT EVERY CORRECT ANSWER';
  if (session.q.format === 'rapid') return 'TRUST YOUR INSTINCT';
  return 'TAKE IT ONE QUESTION AT A TIME';
}

// Keys for the 11th option onwards.
export const EXTRA_KEYS = 'qwetyuiopadfghjklzxcvbnm'.split('');

const HINTS = { numeric: 'Type your answer', boolean: '1 for Yes · 2 for No', choice: 'Number keys select options', multi: 'Number keys select options (0 for the tenth, then letters) · Enter to check' };

function render() {
  const t = session;
  const total = t.scheduler.total;
  const done = total ? Math.max(0, t.entry.position - (t.entry.extra ? 0 : 1)) / total : 0;
  const skill = getSkill(t.q.skill || t.skill);
  const head = t.queue ? queueHead(t, skill) : `<p class="eyebrow">FOCUSED PRACTICE</p><h2>${skill.name}</h2>`;
  const hideClock = ['smart', 'learn'].includes(t.mode) && !t.visibleTimer;
  app.innerHTML = `<div class="practice-top"><div>${head}</div>
      <div class="actions">${(t.queue ? t.q.skill : t.skill) === 'rules' ? `<button id="rules-tips">${bookIcon} Rules &amp; Tips</button>` : ''}${t.mode === 'study' ? '<button id="skip-exercise">Skip exercise</button>' : ''}<button id="pause">Pause <kbd>Esc</kbd></button><button id="end">End session</button></div></div>
    <div class="progress-track"><div style="width:${done * 100}%"></div></div>
    <div class="practice-metrics"><span><b id="correct-count">${t.correct}</b> correct</span><span><b id="incorrect-count">${t.incorrect}</b> incorrect</span><span><b id="streak-count">${t.streak}</b> streak</span><span class="push">${progressText()}</span><span id="elapsed" ${hideClock ? 'hidden' : ''}>${time(t.elapsed)}</span></div>
    <section class="question-area"><div id="exercise"></div>
      <div class="pause-message"><h1>Take a breath.</h1><p>Your timer is paused.</p><button class="primary" id="resume">Resume practice</button></div></section>
    <div class="keyboard-note" id="hint"></div>`;
  $('#rules-tips')?.addEventListener('click', openGuide);
  $('#pause').onclick = togglePause;
  $('#resume').onclick = togglePause;
  $('#end').onclick = () => finishSession();
  $('#skip-exercise')?.addEventListener('click', skipExercise);
  renderExercise();
}

function queueHead(t, skill) {
  if (t.mode === 'study') {
    return `<p class="eyebrow">STUDY MODE</p><h2>${skill.name}</h2><p class="muted study-sub">Exercise ${t.block + 1} of ${t.blocks.length} · Question ${blockPosition()} of ${blockQuestions(t.block)}</p>`;
  }
  if (t.mode === 'smart') return `<p class="eyebrow">SMART PRACTICE</p><h2>${esc(t.title || 'Today’s practice')}</h2>`;
  return `<p class="eyebrow">${esc((t.mode || 'PRACTICE').toUpperCase())}</p><h2>${esc(t.title || skill.name)}</h2>`;
}

function skipExercise() {
  const t = session;
  if (!t || t.mode !== 'study' || t.paused || t.held) return;
  tick();
  const next = t.queue.findIndex((item, i) => i > t.pos && item.b !== t.block);
  if (next < 0) {
    t.pos = t.queue.length;
    finishSession();
    return;
  }
  t.pos = next;
  nextQuestion();
}

function renderExercise() {
  const type = inputType();
  $('#exercise').innerHTML = `<p class="eyebrow">${eyebrow()}</p><h1 class="question">${esc(currentPrompt())}</h1>
    <form id="answer-form" autocomplete="off"><div class="answer-controls">${controls(type)}</div>${type === 'multi' ? '<button class="primary" type="submit">Check selection <kbd>Enter</kbd></button>' : ''}</form>
    <div id="feedback" class="feedback" role="status" aria-live="polite"></div>
    <div class="question-actions"><button id="skip" class="quiet">Skip <kbd>S</kbd></button><button id="reveal" class="quiet" ${session.mode === 'focus' && !session.record ? 'disabled' : ''}>Reveal answer <kbd>R</kbd></button></div>
    <div id="question-time" class="muted"></div>`;
  $('#hint').textContent = `${HINTS[type]} · Esc to pause`;
  $('#skip').onclick = skip;
  $('#reveal').onclick = () => reveal();
  $('#answer-form').onsubmit = e => {
    e.preventDefault();
    if (type === 'multi') submitSelection();
    if (type !== 'numeric') return;
    const text = $('#answer').value.trim();
    if (/^\d+$/.test(text)) submit(Number(text));
  };
  $('#answer')?.addEventListener('input', e => checkTyped(e.target.value.trim()));
  $$('[data-answer]').forEach(el => (el.onclick = () => submit(el.dataset.answer === 'true')));
  $$('[data-option]').forEach(el => (el.onclick = () => choose(Number(el.dataset.option))));
  syncPaused();
  focusAnswer();
}

function controls(type) {
  if (type === 'numeric') return '<input id="answer" class="number-answer" type="text" inputmode="numeric" pattern="[0-9]+" placeholder="Your answer" aria-label="Your answer"><button class="primary submit-answer" type="submit">Check <kbd>Enter</kbd></button>';
  if (type === 'boolean') return '<button type="button" class="answer-button" data-answer="true">Yes <kbd>1</kbd></button><button type="button" class="answer-button" data-answer="false">No <kbd>2</kbd></button>';
  return `<div class="options ${type === 'multi' ? 'multi' : ''}">${session.q.options.map((v, i) => `<button type="button" class="answer-button" data-option="${i}" ${type === 'multi' ? 'aria-pressed="false"' : ''}>${v}${i < 10 ? ` <kbd>${(i + 1) % 10}</kbd>` : EXTRA_KEYS[i - 10] ? ` <kbd>${EXTRA_KEYS[i - 10].toUpperCase()}</kbd>` : ''}</button>`).join('')}</div>`;
}

function focusAnswer() {
  if (!session?.paused) $('#answer')?.focus();
}

function choose(index) {
  const t = session;
  if (!t || t.paused || t.revealed) return;
  const value = t.q.options?.[index];
  if (value === undefined) return;
  if (inputType() === 'choice') {
    submit(value);
    return;
  }
  const button = $(`[data-option="${index}"]`);
  const picked = !t.selected.includes(value);
  t.selected = picked ? [...t.selected, value] : t.selected.filter(v => v !== value);
  button.setAttribute('aria-pressed', String(picked));
  button.classList.remove('is-right', 'is-wrong', 'is-missed');
  // Instant feedback: a right pick turns green, a wrong one gets a red outline.
  if (picked && !t.q.answer.includes(value)) {
    button.classList.add('is-wrong');
    tick();
    if (t.record) t.record.retries++;
    else record({ answered: true });
    feedback(`${value} is not a factor. Click it again to remove it.`, 'error');
  } else {
    if (picked) button.classList.add('is-right');
    feedback('', '');
  }
}

// Check is the "I think I have them all" button; nothing is judged as a whole until it is pressed.
// Anything missed is shown in red.
function submitSelection() {
  const t = session;
  if (!t || t.revealed || !t.selected.length) return;
  if (t.selected.some(v => !t.q.answer.includes(v))) {
    feedback('Remove the red choices first.', 'error');
    return;
  }
  const missed = t.q.answer.filter(v => !t.selected.includes(v));
  // Nothing missed and nothing wrong: correct, on to the next question.
  if (!missed.length) {
    submit(t.selected);
    return;
  }
  tick();
  record({ answered: true, missed });
  t.revealed = true;
  document.querySelectorAll('[data-option]').forEach(el => {
    if (missed.includes(t.q.options[Number(el.dataset.option)])) el.classList.add('is-missed');
  });
  feedback(`Missed: ${missed.join(', ')}`, 'error');
  explainMissed(missed);
  addContinue();
}

// After a factor selection with misses: the missed factors grouped into pairs, how each could have been found,
// and what to do next. Only for the factor-finding questions.
function explainMissed(missed) {
  const t = session;
  const n = t.q.data?.value;
  if (t.q.skill !== 'all-factors' || !n || t.q.format !== 'multi') return;
  const list = missedExplanation(n, missed);
  const box = document.createElement('div');
  box.className = 'missed-pairs';
  box.innerHTML = `<p><b>Missed pairs</b></p>${list.map(m => `<p><span class="fl-eq">${esc(m.text)}</span><br><span class="muted">${esc(m.how)}</span></p>`).join('')}
    <div class="actions"><button type="button" id="retry-q">Try again</button><a class="button" href="#factors/${n}">Review missed pairs</a><a class="button" href="#factors/${n}/learn-${list.map(m => m.pair.join('x')).filter(k => !k.startsWith('1x')).join(',')}">Learn missed pairs</a></div>`;
  $('#feedback').append(box);
  $('#retry-q').onclick = () => {
    if (t !== session) return;
    t.revealed = false;
    t.selected = [];
    renderExercise();
  };
}

const expectedAnswer = () => (session.q.steps ? session.q.steps[session.step].answer : session.q.answer);

// The right number is accepted as soon as it is typed. A wrong one is only judged once it has
// as many digits as the answer, so a partly typed answer is never marked incorrect.
function checkTyped(text) {
  if (!session || !/^\d+$/.test(text)) return;
  const expected = expectedAnswer();
  if (Number(text) === expected || text.length >= String(expected).length) submit(Number(text));
}

function tick() {
  if (!session) return;
  const now = performance.now();
  const delta = now - session.lastTick;
  session.lastTick = now;
  if (session.paused || session.held) return;
  session.elapsed += delta;
  if (!session.revealed) session.qElapsed += delta;
}

// Records the first attempt only. Later retries and reveals annotate the same record.
function record({ correct = false, skipped = false, revealed = false, answered = false, missed }) {
  const t = session;
  if (t.record) return;
  t.record = { question: structuredClone(t.q), correct, skipped, revealed, answered, ms: Math.round(t.qElapsed), retries: 0, at: new Date().toISOString(), b: t.block, assisted: Boolean(revealed || t.assisted) };
  t.records.push(t.record);
  // One attempt per question: the first answer counts towards mastery, never a retry.
  if (!skipped) noteAttempt({ id: `${t.id}:${t.records.length}`, q: t.q, ok: correct, ms: answered ? t.record.ms : null, assisted: t.record.assisted, session: t.id, missed });
  t.persist?.(snapshot(t));
  if (correct) {
    t.correct++;
    t.streak++;
    t.best = Math.max(t.best, t.streak);
  } else {
    if (!skipped) t.incorrect++;
    t.streak = 0;
  }
  for (const [id, value] of [['correct-count', t.correct], ['incorrect-count', t.incorrect], ['streak-count', t.streak]]) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }
}

function feedback(message, kind) {
  const el = $('#feedback');
  el.textContent = message;
  el.className = `feedback ${kind}`;
}

function submit(value) {
  const t = session;
  if (!t || t.paused || t.revealed) return;
  tick();
  if (!isCorrect({ answer: expectedAnswer() }, value)) {
    if (t.record) t.record.retries++;
    else record({ answered: true });
    $('#reveal')?.removeAttribute('disabled');
    feedback('Not quite. Try again.', 'error');
    $('#answer')?.select();
    return;
  }
  if (t.q.steps && t.step < t.q.steps.length - 1) {
    t.step++;
    renderExercise();
    return;
  }
  if (!t.record) record({ correct: true, answered: true });
  else if (!t.record.correct) {
    t.record.retries++;
    t.record.solvedMs = Math.round(t.qElapsed);
  }
  completeQuestion();
}

function completeQuestion() {
  const t = session;
  if (!t) return;
  if (t.queue) {
    t.pos++;
    nextQuestion();
    return;
  }
  if (t.settings.repeat && t.record && !t.record.correct && !t.record.skipped && !t.review) {
    t.scheduler.addExtra(structuredClone(t.q), t.q.factId);
  }
  nextQuestion();
}

function skip() {
  if (!session || session.paused) return;
  tick();
  record({ skipped: true });
  completeQuestion();
}

function reveal(timedOut = false) {
  if (!session || session.paused || session.revealed) return;
  if (session.mode === 'focus' && !session.record && !timedOut) return;
  tick();
  record({ revealed: true });
  session.record.revealed = true;
  session.revealed = true;
  feedback(`${timedOut ? 'Time is up. ' : ''}Answer: ${answerText(session.q)}`, 'error');
  addContinue();
}

function addContinue() {
  const next = document.createElement('button');
  next.className = 'primary';
  next.type = 'button';
  next.id = 'continue';
  next.textContent = 'Next question · Space';
  next.onclick = () => {
    if (!session?.paused) completeQuestion();
  };
  $('#feedback').append(document.createElement('br'), next);
  $$('#answer-form input, #answer-form button').forEach(el => (el.disabled = true));
}

function syncPaused() {
  const paused = session.paused;
  $('.question-area').classList.toggle('is-paused', paused);
  $('#exercise').inert = paused;
  $('#pause').innerHTML = `${paused ? 'Resume' : 'Pause'} <kbd>Esc</kbd>`;
}

// The reference sheet stops the clock but leaves the question, the typed answer and the scores alone.
function openGuide() {
  const t = session;
  if (!t) return;
  tick();
  t.held = true;
  t.assisted = true;
  const { d, value } = t.q.data || {};
  openRulesGuide({
    divisor: d,
    value,
    onClose: () => {
      if (!session) return;
      session.held = false;
      session.lastTick = performance.now();
      focusAnswer();
    }
  });
}

function togglePause() {
  if (!session) return;
  tick();
  session.paused = !session.paused;
  session.lastTick = performance.now();
  syncPaused();
  if (!session.paused) focusAnswer();
}

// Saves what a session taught the older statistics: one entry per exercise, so a mixed session
// (Smart Practice, Study Mode) shows up under each exercise it practised.
function saveResult(t) {
  const groups = new Map();
  for (const r of t.records) {
    const skill = r.question.skill || t.skill;
    if (!groups.has(skill)) groups.set(skill, []);
    groups.get(skill).push(r);
  }
  if (!groups.size && !t.queue) groups.set(t.skill, []);
  return [...groups].map(([skill, records]) => saveGroup(t, skill, records));
}

function saveGroup(t, skillId, records) {
  const missed = new Map();
  const timed = records.filter(r => r.answered);
  for (const r of records) {
    const q = r.question;
    if (!r.correct && !r.skipped) missed.set(q.key, q);
    const id = factIdOfSavedQuestion(q);
    if (!id || !factFromId(id)) continue;
    applyAttempt(data.facts, {
      factId: id, skill: skillId, prompt: q.prompt,
      expected: typeof q.answer === 'boolean' ? q.answer : undefined,
      correct: r.correct, skipped: r.skipped, revealed: r.revealed, answered: r.answered,
      ms: r.ms, retries: r.retries, solvedMs: r.solvedMs, at: r.at
    });
  }
  let settings = t.settings;
  let source = t.source;
  let duration = Math.round(t.elapsed);
  let best = t.best;
  if (t.queue) {
    const block = t.blocks.find(b => b.skill === skillId);
    settings = block?.settings || settingsFor(getSkill(skillId), {});
    // Practising again from Activity replays the facts this session asked about.
    const factIds = [...new Set(records.map(r => r.question.factId).filter(Boolean))];
    source = block?.source || { scope: 'global', kind: 'facts', skill: skillId, selection: { ...defaultSelection(), factIds } };
    duration = records.reduce((sum, r) => sum + (r.ms || 0), 0);
    let run = 0;
    best = 0;
    for (const r of records) {
      run = r.correct ? run + 1 : 0;
      best = Math.max(best, run);
    }
  }
  // Sessions keep totals and missed questions only, so heavy drilling stays within storage limits.
  const result = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    date: new Date().toISOString(),
    skill: skillId,
    // Left empty so that the previous version of the app can still read this data after a rollback.
    records: [],
    totals: {
      attempts: records.length,
      correct: records.filter(r => r.correct).length,
      incorrect: records.filter(r => !r.correct && !r.skipped).length,
      skipped: records.filter(r => r.skipped).length,
      timed: timed.length,
      ms: timed.reduce((sum, r) => sum + r.ms, 0),
      fastest: timed.length ? Math.min(...timed.map(r => r.ms)) : null
    },
    missed: [...missed.values()],
    duration,
    best,
    settings,
    source,
    // Kept for older versions of the app, which only know about a selection of facts.
    selection: source.kind === 'facts' ? source.selection : undefined
  };
  if (records.length) {
    data.sessions.push(result);
    // Activity lists the last 30 sessions, so older ones no longer need their missed questions.
    for (const old of data.sessions.slice(0, -30)) delete old.missed;
    const incorrect = new Map((data.incorrect[skillId] || []).map(q => [q.key, q]));
    for (const [key, q] of missed) incorrect.set(key, q);
    data.incorrect[skillId] = [...incorrect.values()];
    save();
  }
  return result;
}

// Saves answers for the older statistics when a session ended without reaching its own finish (an abandoned Study Mode run).
export const saveRecords = ({ records, blocks, elapsed }) => saveResult({ queue: [], blocks, records, elapsed, best: 0, skill: blocks[0]?.skill, settings: {}, source: null });

// Ends a session. Study Mode is the exception: leaving the page only pauses it, and it stays saved to be resumed.
export function finishSession(navigate = true) {
  if (!session) return;
  tick();
  const t = session;
  session = null;
  if (t.mode === 'study' && !navigate) {
    t.persist?.(snapshot(t));
    return;
  }
  const results = saveResult(t);
  t.onFinish(t.queue ? { queue: true, mode: t.mode, results, records: t.records, elapsed: Math.round(t.elapsed), blocks: t.blocks, id: t.id } : results[0], navigate);
}

window.addEventListener('keydown', e => {
  const t = session;
  if (!t || e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  if (key === 'escape') {
    e.preventDefault();
    togglePause();
    return;
  }
  if (t.held) {
    if (key === 'enter' && t.transition) {
      e.preventDefault();
      continueAfterTransition();
    }
    return;
  }
  if (t.paused) return;
  const type = inputType();
  if (key === 's') {
    e.preventDefault();
    skip();
  } else if (key === 'r') {
    e.preventDefault();
    reveal();
  } else if (e.code === 'Space' && t.revealed) {
    e.preventDefault();
    completeQuestion();
  } else if (type === 'boolean' && ['1', '2'].includes(key)) {
    e.preventDefault();
    submit(key === '1');
  } else if (['choice', 'multi'].includes(type) && /^[0-9]$/.test(key)) {
    e.preventDefault();
    choose((Number(key) + 9) % 10);
  } else if (['choice', 'multi'].includes(type) && !e.shiftKey && EXTRA_KEYS.includes(key) && t.q.options?.length > 10) {
    // Options beyond the tenth are chosen with letters (S and R are already taken by Skip and Reveal).
    e.preventDefault();
    choose(10 + EXTRA_KEYS.indexOf(key));
  } else if (key === 'enter' && type === 'multi' && (e.target.closest('#answer-form') || e.target === document.body)) {
    e.preventDefault();
    if (t.revealed) completeQuestion();
    else submitSelection();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && session && !session.paused) togglePause();
});

window.addEventListener('pagehide', () => {
  if (session) finishSession(false);
});

setInterval(() => {
  if (!session) return;
  tick();
  const t = session;
  $('#elapsed').textContent = time(t.elapsed);
  if (t.paused || t.held) return;
  if (t.settings.duration && t.elapsed >= t.settings.duration * 60000) {
    finishSession();
    return;
  }
  const limit = t.cfg.questionTimer;
  if (limit) {
    $('#question-time').textContent = `${Math.max(0, Math.ceil(limit - t.qElapsed / 1000))}s remaining`;
    if (t.qElapsed >= limit * 1000 && !t.revealed) reveal(true);
  } else if (t.visibleTimer && $('#question-time')) {
    $('#question-time').textContent = `${Math.floor(t.qElapsed / 1000)}s`;
  }
}, 100);
