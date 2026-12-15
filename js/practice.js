// The practice session: scheduling, answering, timing and saving.
import { getSkill } from './skills.js';
import { buildFacts, factFromId } from './facts.js';
import { buildQuestion, freshNumberQuestion, canBeFalse, isCorrect, answerText } from './generators.js';
import { createScheduler, createTruthPlanner } from './scheduler.js';
import { applyAttempt, factIdOfSavedQuestion } from './stats.js';
import { data, save } from './storage.js';
import { app, $, $$, esc, time } from './ui.js';
import { openRulesGuide, bookIcon } from './views/rulesGuide.js';

let session = null;

export const sessionActive = () => Boolean(session);

// `source` says where questions come from: facts (a selection) or numbers (a local configuration).
// `questions` replays saved questions instead (review).
export function startSession({ skill, settings, source, questions, onceThrough, onFinish }) {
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
      items: buildFacts(selection),
      order: selection.order,
      rounds: selection.rounds,
      planRound: getSkill(skill).kind === 'recognition' ? createTruthPlanner(canBeFalse(skill)) : undefined
    });
  }
  session = {
    skill, settings, source, scheduler, onFinish, review: Boolean(questions), recent: [],
    records: [], correct: 0, incorrect: 0, streak: 0, best: 0, elapsed: 0, qElapsed: 0,
    lastTick: performance.now(), paused: false, revealed: false, record: null, selected: [], step: 0
  };
  history.replaceState(null, '', '#practice');
  nextQuestion();
  window.scrollTo(0, 0);
}

function nextQuestion() {
  const t = session;
  const entry = t.scheduler.next();
  if (!entry) {
    finishSession();
    return;
  }
  Object.assign(t, { entry, revealed: false, record: null, selected: [], qElapsed: 0, step: 0 });
  if (entry.extra) t.q = structuredClone(entry.question);
  else if (t.review) t.q = structuredClone(entry.item);
  else if (t.source.kind === 'numbers') t.q = numberQuestion(t, entry.truth);
  else t.q = buildQuestion(t.skill, entry.item, t.settings, entry.truth);
  render();
  // Timing starts once the question is on screen and can be answered.
  t.lastTick = performance.now();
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

const HINTS = { numeric: 'Type your answer', boolean: '1 for Yes · 2 for No', choice: 'Number keys select options', multi: 'Number keys select options (0 for the tenth) · Enter to check' };

function render() {
  const t = session;
  const total = t.scheduler.total;
  const done = total ? Math.max(0, t.entry.position - (t.entry.extra ? 0 : 1)) / total : 0;
  app.innerHTML = `<div class="practice-top"><div><p class="eyebrow">FOCUSED PRACTICE</p><h2>${getSkill(t.skill).name}</h2></div>
      <div class="actions">${t.skill === 'rules' ? `<button id="rules-tips">${bookIcon} Rules &amp; Tips</button>` : ''}<button id="pause">Pause <kbd>Esc</kbd></button><button id="end">End session</button></div></div>
    <div class="progress-track"><div style="width:${done * 100}%"></div></div>
    <div class="practice-metrics"><span><b id="correct-count">${t.correct}</b> correct</span><span><b id="incorrect-count">${t.incorrect}</b> incorrect</span><span><b id="streak-count">${t.streak}</b> streak</span><span class="push">${progressText()}</span><span id="elapsed">${time(t.elapsed)}</span></div>
    <section class="question-area"><div id="exercise"></div>
      <div class="pause-message"><h1>Take a breath.</h1><p>Your timer is paused.</p><button class="primary" id="resume">Resume practice</button></div></section>
    <div class="keyboard-note" id="hint"></div>`;
  $('#rules-tips')?.addEventListener('click', openGuide);
  $('#pause').onclick = togglePause;
  $('#resume').onclick = togglePause;
  $('#end').onclick = () => finishSession();
  renderExercise();
}

function renderExercise() {
  const type = inputType();
  $('#exercise').innerHTML = `<p class="eyebrow">${eyebrow()}</p><h1 class="question">${esc(currentPrompt())}</h1>
    <form id="answer-form" autocomplete="off"><div class="answer-controls">${controls(type)}</div>${type === 'multi' ? '<button class="primary" type="submit">Check selection <kbd>Enter</kbd></button>' : ''}</form>
    <div id="feedback" class="feedback" role="status" aria-live="polite"></div>
    <div class="question-actions"><button id="skip" class="quiet">Skip <kbd>S</kbd></button><button id="reveal" class="quiet">Reveal answer <kbd>R</kbd></button></div>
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
  return `<div class="options ${type === 'multi' ? 'multi' : ''}">${session.q.options.map((v, i) => `<button type="button" class="answer-button" data-option="${i}" ${type === 'multi' ? 'aria-pressed="false"' : ''}>${v}${i < 10 ? ` <kbd>${(i + 1) % 10}</kbd>` : ''}</button>`).join('')}</div>`;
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
  record({ answered: true });
  t.revealed = true;
  document.querySelectorAll('[data-option]').forEach(el => {
    if (missed.includes(t.q.options[Number(el.dataset.option)])) el.classList.add('is-missed');
  });
  feedback(`Missed: ${missed.join(', ')}`, 'error');
  addContinue();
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
function record({ correct = false, skipped = false, revealed = false, answered = false }) {
  const t = session;
  if (t.record) return;
  t.record = { question: structuredClone(t.q), correct, skipped, revealed, answered, ms: Math.round(t.qElapsed), retries: 0, at: new Date().toISOString() };
  t.records.push(t.record);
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

function saveResult(t) {
  const missed = new Map();
  const timed = t.records.filter(r => r.answered);
  for (const r of t.records) {
    const q = r.question;
    if (!r.correct && !r.skipped) missed.set(q.key, q);
    const id = factIdOfSavedQuestion(q);
    if (!id || !factFromId(id)) continue;
    applyAttempt(data.facts, {
      factId: id, skill: t.skill, prompt: q.prompt,
      expected: typeof q.answer === 'boolean' ? q.answer : undefined,
      correct: r.correct, skipped: r.skipped, revealed: r.revealed, answered: r.answered,
      ms: r.ms, retries: r.retries, solvedMs: r.solvedMs, at: r.at
    });
  }
  // Sessions keep totals and missed questions only, so heavy drilling stays within storage limits.
  const result = {
    id: Date.now(),
    date: new Date().toISOString(),
    skill: t.skill,
    // Left empty so that the previous version of the app can still read this data after a rollback.
    records: [],
    totals: {
      attempts: t.records.length,
      correct: t.records.filter(r => r.correct).length,
      incorrect: t.records.filter(r => !r.correct && !r.skipped).length,
      skipped: t.records.filter(r => r.skipped).length,
      timed: timed.length,
      ms: timed.reduce((sum, r) => sum + r.ms, 0),
      fastest: timed.length ? Math.min(...timed.map(r => r.ms)) : null
    },
    missed: [...missed.values()],
    duration: Math.round(t.elapsed),
    best: t.best,
    settings: t.settings,
    source: t.source,
    // Kept for older versions of the app, which only know about a selection of facts.
    selection: t.source.kind === 'facts' ? t.source.selection : undefined
  };
  if (t.records.length) {
    data.sessions.push(result);
    // Activity lists the last 30 sessions, so older ones no longer need their missed questions.
    for (const old of data.sessions.slice(0, -30)) delete old.missed;
    const incorrect = new Map((data.incorrect[t.skill] || []).map(q => [q.key, q]));
    for (const [key, q] of missed) incorrect.set(key, q);
    data.incorrect[t.skill] = [...incorrect.values()];
    save();
  }
  return result;
}

export function finishSession(navigate = true) {
  if (!session) return;
  tick();
  const t = session;
  session = null;
  t.onFinish(saveResult(t), navigate);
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
  if (t.settings.questionTimer) {
    $('#question-time').textContent = `${Math.max(0, Math.ceil(t.settings.questionTimer - t.qElapsed / 1000))}s remaining`;
    if (t.qElapsed >= t.settings.questionTimer * 1000 && !t.revealed) reveal(true);
  }
}, 100);
