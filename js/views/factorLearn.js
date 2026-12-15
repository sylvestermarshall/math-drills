// Finding all factors, Learn mode: an overview of a number's factor pairs, short guided lessons that
// discover one pair at a time, practice from several angles, and the settings that go with it.
// Everything is generated locally from js/factors; nothing leaves the browser.
import { data, save, selectionFor } from '../storage.js';
import { app, $, $$, esc, heading } from '../ui.js';
import { getSkill, settingsFor } from '../skills.js';
import { resolveSource } from '../config.js';
import { eligibleFacts, startSession } from '../practice.js';
import { noteAttempt } from '../mastery/runtime.js';
import { sqrtLesson, pairText, pairQuestion, fmt, uniqueFactors, strategyById, sqrtBoundary, parsePairKey, pairKey, STRATEGIES } from '../factors/engine.js';
import { overview, nextPair, lessonFor, openTarget, introducePairs, markLesson, attribute, parseTargets, normaliseFactorSettings, targetOf } from '../factors/progress.js';
import { resolveTargets, practiceQuestions, testQuestions } from '../factors/session.js';
import { toast } from './sheet.js';

const fl = () => data.factorLearn;
const mm = () => data.mastery;
const TOPIC = 'foundations';
const save_ = () => save();
const lines = text => esc(text).replace(/\n/g, '<br>');

let ui = { showAll: false, upcomingOpen: false, selected: new Set() };
let run = null;
let hooks = { startTest: () => '' };

// ---------- targets ----------

function targetsNow() {
  const skill = getSkill('all-factors');
  const settings = settingsFor(skill, data.settings['all-factors']);
  const source = resolveSource(skill, settings, data.settings['all-factors'], selectionFor(TOPIC));
  const facts = source.kind === 'facts' && !source.error ? eligibleFacts('all-factors', settings, source.selection) : [];
  if (fl().settings.targetsFrom !== 'custom' && source.error) return { targets: [], error: source.error };
  return resolveTargets(fl(), source, facts);
}

const modeLabel = mode => (mode === 'test' ? 'Test' : 'Learn');

export function setMode(mode) {
  fl().mode = mode === 'test' ? 'test' : 'learn';
  save_();
}

function segmented(current, id) {
  return `<div class="fl-seg" role="group" aria-label="Practice mode" id="${id}">${['learn', 'test'].map(m => `<button type="button" data-mode="${m}" aria-pressed="${current === m}">${modeLabel(m)}</button>`).join('')}</div>`;
}

// ---------- the overview page ----------

export function factorsPage(id, sub, options = {}) {
  hooks = { ...hooks, ...options };
  run = null;
  const { targets, error } = targetsNow();
  if (error || !targets.length) {
    app.innerHTML = `<a class="back" href="#skills">All foundational skills</a>${heading('FINDING ALL FACTORS', 'Learn the pairs first.', 'Choose the numbers to work on.')}
      <section class="panel"><p class="form-error" role="alert">${esc(error || 'There are no numbers to practise yet.')}</p><div class="actions"><a class="button primary" href="#settings/all-factors">Open settings</a></div></section>`;
    return;
  }
  const wanted = Number(id);
  const current = targets.find(t => t.n === wanted) || targets.find(t => t.n === fl().active?.n) || targets[0];
  if (String(id) !== String(current.n)) history.replaceState(null, '', `#factors/${current.n}`);
  if (sub?.startsWith('learn-')) {
    history.replaceState(null, '', `#factors/${current.n}`);
    beginLessons(current, sub.slice(6).split(',').filter(Boolean));
    return;
  }
  overviewPage(current, targets);
}

function overviewPage(target, targets) {
  const n = target.n;
  openTarget(fl(), mm(), n, target.seeds);
  save_();
  const ov = overview(fl(), mm(), n);
  const next = nextPair(fl(), mm(), n);
  const active = fl().active && fl().active.n === n ? fl().active : null;
  const settings = fl().settings;
  const s = sqrtBoundary(n);
  const row = p => {
    const done = ov.target.lessons[p.key]?.length;
    return `<li class="fl-pair is-${p.group} ${p.current ? 'is-current' : ''}"><label><input type="checkbox" data-pick="${p.key}" ${ui.selected.has(p.key) ? 'checked' : ''} aria-label="Select ${pairText(p.pair)}"><span class="fl-eq">${pairText(p.pair)}</span></label>
      <span class="badge fl-badge-${p.label}">${esc(p.text)}</span>
      <span class="fl-row-actions">${p.group === 'upcoming' ? `<button type="button" data-learn="${p.key}">Learn</button>` : `<button type="button" data-practise="${p.key}">Practise</button>${done ? `<button type="button" data-learn="${p.key}" class="quiet">Revisit</button>` : p.key.startsWith('1x') ? '' : `<button type="button" data-learn="${p.key}" class="quiet">Lesson</button>`}`}</span></li>`;
  };
  const group = (title, list, cls) => (list.length ? `<div class="fl-group fl-${cls}"><h3>${title}</h3><ul>${list.map(row).join('')}</ul></div>` : '');
  app.innerHTML = `<a class="back" href="#skills">All foundational skills</a>
    ${heading('FINDING ALL FACTORS', `Factors of ${fmt(n)}`, 'Learn one pair at a time, then find them all from memory.')}
    <div class="fl-top">${segmented('learn', 'fl-mode')}
      ${targets.length > 1 ? `<div class="fl-targets" role="group" aria-label="Number">${targets.map(t => {
        const o = overview(fl(), mm(), t.n);
        return `<button type="button" data-target="${t.n}" aria-pressed="${t.n === n}">${fmt(t.n)}<small>${o.counts.familiar}/${o.counts.total}</small></button>`;
      }).join('')}</div>` : ''}</div>
    ${active ? `<section class="resume-card"><div><span class="eyebrow">UNFINISHED LESSON</span><h2>Pick up where you left off</h2><p class="muted">${esc(pairText(parsePairKey(active.keys[active.i])))} · ${active.phase === 'recall' ? 'recall' : 'guided steps'}</p></div><div class="actions"><button class="primary" id="resume-lesson">Resume</button><button id="drop-lesson" class="quiet">Discard</button></div></section>` : ''}
    <section class="panel fl-overview"><div class="fl-summary"><div><span class="eyebrow">FACTORS OF ${fmt(n)}</span><h2>${ov.counts.familiar} of ${ov.counts.total} ${ov.counts.total === 1 ? 'pair' : 'pairs'} familiar</h2></div>
      <div class="fl-bar" aria-hidden="true"><span style="width:${(ov.counts.familiar / ov.counts.total) * 100}%"></span></div></div>
      ${group('Familiar', ov.familiar, 'familiar')}
      ${group('Currently learning', ov.learning, 'learning')}
      ${ov.upcoming.length ? `<details class="fl-group fl-upcoming" ${ui.upcomingOpen ? 'open' : ''}><summary>Upcoming <span>${ov.upcoming.length} ${ov.upcoming.length === 1 ? 'pair' : 'pairs'}</span></summary><ul>${ov.upcoming.map(row).join('')}</ul></details>` : '<p class="muted">Every pair has been introduced.</p>'}
      <div class="fl-view"><button type="button" id="toggle-all" class="quiet">${ui.showAll ? 'Hide all pairs' : 'View all factor pairs'}</button></div>
      ${ui.showAll ? `<div class="fl-all"><p><b>All ${ov.counts.total} pairs:</b> ${ov.pairs.map(p => pairText(p.pair)).join(' · ')}</p><p class="muted">Factors: ${uniqueFactors(n).join(', ')}${s.perfect ? ` · ${s.lo} × ${s.lo} is a perfect square, so ${s.lo} appears once.` : ''}</p></div>` : ''}
    </section>
    <section class="panel fl-actions">
      ${next ? `<p class="fl-next"><span class="eyebrow">RECOMMENDED NEXT</span><b>${pairText(next.target)}</b>${settings.showStrategies ? ` <span class="muted">· ${esc(strategyById(next.route.strategy).name)}</span>` : ''}</p>` : '<p class="fl-next muted">You have introduced every pair. Test yourself on all of them when you are ready.</p>'}
      <div class="actions"><button class="primary" id="practise">Practise current pair</button><button id="add" ${next || settings.pick === 'manual' ? '' : 'disabled'}>Add another pair</button><button id="test">Test all factors</button></div>
      ${settings.pick === 'manual' ? '<p class="muted fl-hint">Manual selection: tick the pairs you want, then choose “Add another pair”.</p>' : ''}
      <p class="form-error" id="fl-error" role="alert"></p>
      <div class="fl-more"><button type="button" id="why-sqrt" class="quiet">Why stop at √${fmt(n)}?</button><button type="button" id="search" class="quiet">Systematic search</button><a class="text-link" href="#settings/all-factors">Settings</a></div>
    </section>`;
  bindOverview(target, targets, ov, next);
}

function bindOverview(target, targets, ov, next) {
  const n = target.n;
  const error = text => ($('#fl-error').textContent = text);
  $$('#fl-mode [data-mode]').forEach(b => (b.onclick = () => {
    if (b.dataset.mode === 'learn') return;
    setMode('test');
    const msg = hooks.startTest();
    if (msg) error(msg);
  }));
  $$('[data-target]').forEach(b => (b.onclick = () => {
    ui.selected.clear();
    location.hash = `factors/${b.dataset.target}`;
  }));
  $$('[data-pick]').forEach(b => (b.onchange = () => (b.checked ? ui.selected.add(b.dataset.pick) : ui.selected.delete(b.dataset.pick))));
  $('.fl-upcoming')?.addEventListener('toggle', e => (ui.upcomingOpen = e.target.open));
  $('#toggle-all').onclick = () => {
    ui.showAll = !ui.showAll;
    overviewPage(target, targets);
  };
  $$('[data-learn]').forEach(b => (b.onclick = () => beginLessons(target, [b.dataset.learn])));
  $$('[data-practise]').forEach(b => (b.onclick = () => practise(target, [b.dataset.practise])));
  $('#resume-lesson')?.addEventListener('click', () => resumeLesson(target));
  $('#drop-lesson')?.addEventListener('click', () => {
    fl().active = null;
    save_();
    overviewPage(target, targets);
  });
  $('#practise').onclick = () => practise(target);
  $('#test').onclick = () => {
    setMode('test');
    const msg = hooks.startTest([n]);
    if (msg) error(msg);
  };
  $('#add').onclick = () => {
    const s = fl().settings;
    let keys = [];
    if (s.pick === 'manual') {
      keys = [...ui.selected].filter(k => ov.upcoming.some(p => p.key === k));
      if (!keys.length) return error('Tick at least one upcoming pair first.');
    } else {
      const count = s.batch === 0 ? ov.upcoming.length : s.batch;
      keys = chooseAuto(n, count);
    }
    ui.selected.clear();
    if (!keys.length) return error('There is nothing left to add.');
    beginLessons(target, keys);
  };
  $('#why-sqrt').onclick = () => beginExtra(target, 'sqrt');
  $('#search').onclick = () => beginExtra(target, 'systematic');
}

// The next `count` pairs, each chosen as if the one before it had been learnt.
function chooseAuto(n, count) {
  const picked = [];
  const probe = structuredClone(fl());
  for (let i = 0; i < count; i++) {
    const hit = nextPair(probe, mm(), n);
    if (!hit) break;
    const key = pairKey(...hit.target);
    picked.push(key);
    introducePairs(probe, n, [key]);
  }
  return picked;
}

// ---------- lessons ----------

function buildItems(n, keys, strategies = []) {
  const items = [];
  keys.forEach((key, idx) => {
    const pair = parsePairKey(key);
    const made = lessonFor(fl(), mm(), n, pair, strategies[idx]);
    if (!made) return;
    items.push({ key, pair, strategy: made.lesson.strategy, lesson: made.lesson, alternatives: made.alternatives });
    // The next lesson may build on this pair.
    introducePairs(fl(), n, [key]);
  });
  return items;
}

function beginLessons(target, keys) {
  const n = target.n;
  openTarget(fl(), mm(), n, target.seeds);
  const items = buildItems(n, keys);
  if (!items.length) {
    toast('That pair cannot be taught from here.');
    overviewPage(target, targetsNow().targets);
    return;
  }
  start(n, items);
}

function beginExtra(target, kind) {
  const n = target.n;
  const lesson = kind === 'sqrt' ? sqrtLesson(n) : null;
  if (kind === 'sqrt') {
    run = { n, items: [{ key: 'sqrt', pair: [1, n], strategy: 'sqrt', lesson: { ...lesson, name: lesson.name, pair: [1, n], n, principle: lesson.principle, lines: lesson.lines }, alternatives: [], extra: true }], i: 0, phase: 'guide', si: 0, ri: 0, shown: [], hints: 0, recorded: false, solved: false };
    render();
    return;
  }
  // Systematic search: walk to the largest pair (up to √n).
  const pairs = overview(fl(), mm(), n).pairs;
  const last = pairs.at(-1).pair;
  const made = lessonFor(fl(), mm(), n, last, 'systematic');
  run = { n, items: [{ key: pairKey(...last), pair: last, strategy: 'systematic', lesson: made.lesson, alternatives: [], extra: true }], i: 0, phase: 'guide', si: 0, ri: 0, shown: [], hints: 0, recorded: false, solved: false };
  render();
}

function start(n, items, state = {}) {
  run = { n, items, i: 0, phase: 'guide', si: 0, ri: 0, shown: [], hints: 0, recorded: false, solved: false, ...state };
  if (!fl().settings.showStrategies && run.phase === 'guide' && !state.phase) run.phase = 'peek';
  saveActive();
  render();
}

function resumeLesson(target) {
  const a = fl().active;
  const items = buildItems(target.n, a.keys, a.strategies);
  if (!items.length) {
    fl().active = null;
    save_();
    return overviewPage(target, targetsNow().targets);
  }
  start(target.n, items, { i: Math.min(a.i, items.length - 1), phase: a.phase, si: a.si, ri: a.ri });
}

function saveActive() {
  if (!run || run.items[0].extra) return;
  fl().active = { n: run.n, keys: run.items.map(i => i.key), strategies: run.items.map(i => i.strategy), i: run.i, phase: run.phase, si: run.si, ri: run.ri };
  save_();
}

function clearActive() {
  fl().active = null;
  save_();
}

const item = () => run.items[run.i];
const exit = () => {
  location.hash = `factors/${run.n}`;
  const { targets } = targetsNow();
  const t = targets.find(x => x.n === run.n) || targets[0];
  run = null;
  overviewPage(t, targets);
};

function head() {
  const it = item();
  const strategy = fl().settings.showStrategies && it.strategy !== 'sqrt' ? `<span class="badge">${esc(it.lesson.name || strategyById(it.strategy)?.name || '')}</span>` : '';
  const total = run.items.length;
  return `<div class="fl-run-top"><button type="button" class="quiet" id="leave">← Overview</button><span class="muted">Factors of ${fmt(run.n)}${total > 1 ? ` · pair ${run.i + 1} of ${total}` : ''}</span>${strategy}</div>`;
}

function render() {
  const it = item();
  let body = '';
  if (run.phase === 'peek') body = peekStep(it);
  else if (run.phase === 'guide') body = guideStep(it);
  else if (run.phase === 'between') body = betweenStep();
  else if (run.phase === 'recall') body = recallStep(it);
  else body = doneStep(it);
  app.innerHTML = `<section class="panel fl-run">${head()}${body}</section>`;
  $('#leave').onclick = exit;
  bindStep();
  run.startedAt = performance.now();
  if (run.phase === 'done' && run.i === run.items.length - 1) clearActive();
  else saveActive();
}

const principleOf = it => (fl().settings.showStrategies ? it.lesson.principle : '');

// When explanations are off: the relationship is shown once, then recalled.
function peekStep(it) {
  return `<p class="eyebrow">NEW PAIR</p><h1 class="fl-big">${pairText(it.pair)} = ${fmt(run.n)}</h1><p class="muted">Take a moment with this pair. Next you will recall it without help.</p>
    <div class="actions"><button class="primary" id="go">Continue <kbd>Enter</kbd></button></div>`;
}

function guideStep(it) {
  const step = it.lesson.steps[run.si];
  const done = run.shown.map(l => `<li>${lines(l)}</li>`).join('');
  const prior = done ? `<ul class="fl-shown">${done}</ul>` : '';
  const progress = `<span class="muted fl-progress">Step ${run.si + 1} of ${it.lesson.steps.length}</span>`;
  if (step.type === 'info') {
    return `${progress}${prior}<p class="fl-info">${lines(step.text)}</p><div class="actions"><button class="primary" id="go">${run.si === it.lesson.steps.length - 1 ? 'Try it from memory' : 'Continue'} <kbd>Enter</kbd></button><button class="quiet" id="skip">Skip to recall</button></div>`;
  }
  return `${progress}${prior}<h1 class="fl-q">${esc(step.prompt)}</h1>${answerControls(step)}${hintArea(step)}
    <div id="fl-feedback" class="feedback" role="status" aria-live="polite"></div><div class="actions"><button class="quiet" id="skip">Skip to recall</button></div>`;
}

function answerControls(step) {
  if (step.input === 'boolean') return '<div class="answer-controls"><button type="button" class="answer-button" data-bool="true">Yes <kbd>1</kbd></button><button type="button" class="answer-button" data-bool="false">No <kbd>2</kbd></button></div>';
  return '<form id="fl-form" autocomplete="off"><div class="answer-controls"><input id="fl-answer" class="number-answer" inputmode="numeric" pattern="[0-9]+" placeholder="Your answer" aria-label="Your answer"><button class="primary submit-answer" type="submit">Check <kbd>Enter</kbd></button></div></form>';
}

function hintArea(step) {
  const shown = step.hints.slice(0, run.hints).map((h, i) => `<p class="fl-hint-line"><b>Hint ${i + 1}</b> ${lines(h)}</p>`).join('');
  const solution = run.hints > step.hints.length ? `<p class="fl-hint-line fl-solution"><b>Solution</b> ${lines(step.solution)}</p>` : '';
  const label = run.hints < step.hints.length ? `Hint ${run.hints + 1}` : run.hints === step.hints.length ? 'Show solution' : '';
  return `<div class="fl-hints" id="fl-hints">${shown}${solution}</div>${label ? `<button type="button" class="quiet" id="hint">${label}</button>` : ''}`;
}

function betweenStep() {
  return `<p class="eyebrow">NOW FROM MEMORY</p><h1 class="fl-big">The explanation is hidden.</h1><p class="muted">Answer without looking back. Hints are there if you need them, but answers that use them do not count as independent recall.</p>
    <div class="actions"><button class="primary" id="go">Start <kbd>Enter</kbd></button></div>`;
}

function recallQuestions(it) {
  if (!it.recall) {
    const [a, b] = it.pair;
    const angles = a === 1 ? ['mulA', 'divB'] : ['mulA', 'divB', 'mulB'].slice(0, 2);
    it.recall = angles.map(angle => attribute(pairQuestion(run.n, it.pair, angle)));
  }
  return it.recall;
}

function recallHints(it, q) {
  const { lesson } = it;
  const route = lesson.route;
  const [a, b] = it.pair;
  const answer = q.answer;
  const part = String(answer).length > 1 ? `${String(answer).slice(0, -1)}_` : '_';
  const solution = `${pairText(it.pair)} = ${fmt(run.n)}, so ${q.prompt.replace('___', fmt(answer)).replace('?', fmt(answer))}.`;
  let first;
  let second;
  if (route?.from) {
    const [A, B] = route.from;
    first = `Think about the relationship ${fmt(A)} × ${fmt(B)} = ${fmt(run.n)}.`;
    second = `${fmt(A)} was divided by ${route.D} to give ${fmt(A / route.D)}, and ${fmt(B)} was multiplied by ${route.D} to give ${fmt(B * route.D)}.`;
  } else if (it.strategy === 'divisible') {
    first = 'Think about the divisibility rule you just used.';
    second = `${pairText(it.pair)} = ${fmt(run.n)} came from dividing ${fmt(run.n)} by ${a}.`;
  } else {
    first = 'Multiplication and division undo each other.';
    second = `The two numbers in the pair multiply to ${fmt(run.n)}.`;
  }
  return { levels: [first, second, `The missing number is ${part}`], solution };
}

function recallStep(it) {
  const qs = recallQuestions(it);
  const q = qs[run.ri];
  const h = recallHints(it, q);
  q.hintSet = h;
  const hints = h.levels.slice(0, run.hints).map((t, i) => `<p class="fl-hint-line"><b>Hint ${i + 1}</b> ${esc(t)}</p>`).join('');
  const solution = run.hints > h.levels.length ? `<p class="fl-hint-line fl-solution"><b>Solution</b> ${esc(h.solution)}</p>` : '';
  const label = run.hints < h.levels.length ? `Hint ${run.hints + 1}` : run.hints === h.levels.length ? 'Show solution' : '';
  return `<p class="eyebrow">RECALL · QUESTION ${run.ri + 1} OF ${qs.length}</p><h1 class="fl-q">${esc(q.prompt)}</h1>
    <form id="fl-form" autocomplete="off"><div class="answer-controls"><input id="fl-answer" class="number-answer" inputmode="numeric" pattern="[0-9]+" placeholder="Your answer" aria-label="Your answer"><button class="primary submit-answer" type="submit">Check <kbd>Enter</kbd></button></div></form>
    <div class="fl-hints" id="fl-hints">${hints}${solution}</div>${label ? `<button type="button" class="quiet" id="hint">${label}</button>` : ''}
    ${fl().settings.timer ? '<p class="muted" id="fl-clock"></p>' : ''}<div id="fl-feedback" class="feedback" role="status" aria-live="polite"></div>`;
}

function doneStep(it) {
  const last = run.i === run.items.length - 1;
  const alt = (it.alternatives || []).filter(s => s !== it.strategy);
  const extra = it.extra;
  return `<p class="eyebrow">${extra ? 'LESSON COMPLETE' : 'PAIR LEARNT'}</p>
    ${extra ? '' : `<h1 class="fl-big">${pairText(it.pair)} = ${fmt(run.n)}</h1>`}
    <ul class="fl-shown">${it.lesson.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
    <p class="muted">${extra ? '' : 'This pair is introduced, not mastered. It becomes familiar as you recall it on its own over several sessions.'}</p>
    <div class="actions">${last ? '' : '<button class="primary" id="next-pair">Next pair <kbd>Enter</kbd></button>'}${!extra ? `<button class="${last ? 'primary' : ''}" id="practise-pair">Practise this pair</button>` : ''}${alt.length && fl().settings.showStrategies ? `<button id="another">Another method</button>` : ''}<button id="overview-back" class="${last && extra ? 'primary' : 'quiet'}">Back to overview</button></div>`;
}

// ---------- step logic ----------

let boolHandler = null;
document.addEventListener('keydown', e => {
  if (!run || e.ctrlKey || e.metaKey || e.altKey) return;
  const bool = document.querySelector('[data-bool]');
  if (bool && (e.key === '1' || e.key === '2') && document.activeElement?.tagName !== 'INPUT') {
    e.preventDefault();
    boolHandler?.(e.key === '1');
  } else if (e.key === 'Enter' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'BUTTON') {
    const go = $('#go') || $('#next-pair');
    if (go) {
      e.preventDefault();
      go.click();
    }
  }
});

function bindStep() {
  const it = item();
  $('#go')?.addEventListener('click', advance);
  $('#go')?.focus();
  $('#skip')?.addEventListener('click', () => {
    run.phase = 'between';
    run.hints = 0;
    markGuided(it);
    render();
  });
  $('#hint')?.addEventListener('click', () => {
    run.hints++;
    run.usedHint = true;
    render();
  });
  const step = run.phase === 'guide' ? it.lesson.steps[run.si] : null;
  const form = $('#fl-form');
  if (form) {
    $('#fl-answer').focus();
    form.onsubmit = e => {
      e.preventDefault();
      const text = $('#fl-answer').value.trim();
      if (/^\d+$/.test(text)) check(Number(text));
    };
  }
  boolHandler = step?.input === 'boolean' ? check : null;
  $$('[data-bool]').forEach(b => (b.onclick = () => check(b.dataset.bool === 'true')));
  $('#next-pair')?.addEventListener('click', () => {
    run.i++;
    Object.assign(run, { phase: fl().settings.showStrategies ? 'guide' : 'peek', si: 0, ri: 0, shown: [], hints: 0, recorded: false });
    render();
  });
  $('#next-pair')?.focus();
  $('#practise-pair')?.addEventListener('click', () => {
    const { targets } = targetsNow();
    const t = targets.find(x => x.n === run.n) || { n: run.n, seeds: [] };
    const key = item().key;
    run = null;
    practise(t, [key]);
  });
  $('#another')?.addEventListener('click', () => {
    const others = item().alternatives.filter(s => s !== item().strategy);
    const made = lessonFor(fl(), mm(), run.n, item().pair, others[0]);
    if (!made) return;
    const cur = item();
    run.items[run.i] = { ...cur, strategy: made.lesson.strategy, lesson: made.lesson, alternatives: [...new Set([...made.alternatives, cur.strategy])].filter(s => s !== made.lesson.strategy), recall: cur.recall };
    Object.assign(run, { phase: 'guide', si: 0, shown: [], hints: 0 });
    render();
  });
  $('#overview-back')?.addEventListener('click', () => {
    if (!item().extra) clearActive();
    run.items[0].extra ? exit() : finishRun();
  });
  if (fl().settings.timer && $('#fl-clock')) tickClock();
}

function tickClock() {
  const el = $('#fl-clock');
  if (!el || !run) return;
  el.textContent = `${Math.floor((performance.now() - run.startedAt) / 1000)}s`;
  setTimeout(tickClock, 500);
}

function finishRun() {
  const n = run.n;
  const { targets } = targetsNow();
  const t = targets.find(x => x.n === n) || targets[0];
  clearActive();
  run = null;
  history.replaceState(null, '', `#factors/${n}`);
  overviewPage(t, targets);
}

function markGuided(it) {
  if (it.extra) return;
  markLesson(fl(), run.n, it.key, it.strategy);
  save_();
}

function advance() {
  const it = item();
  if (run.phase === 'peek') {
    run.phase = 'recall';
    run.hints = 0;
  } else if (run.phase === 'guide') {
    const step = it.lesson.steps[run.si];
    if (step.type === 'info' && run.si === it.lesson.steps.length - 1) {
      markGuided(it);
      if (it.extra) {
        run.phase = 'done';
      } else {
        run.phase = 'between';
      }
    } else {
      run.si++;
      run.hints = 0;
    }
  } else if (run.phase === 'between') {
    run.phase = 'recall';
    run.ri = 0;
    run.hints = 0;
    run.recorded = false;
  }
  render();
}

function check(value) {
  const it = item();
  if (run.phase === 'guide') {
    const step = it.lesson.steps[run.si];
    const fb = $('#fl-feedback');
    if (value !== step.answer) {
      // Exploring is allowed: nothing is recorded in guided steps.
      fb.className = 'feedback error';
      fb.textContent = step.input === 'boolean' ? 'Not quite. Think about it once more.' : 'Not quite. Try again, or ask for a hint.';
      $('#fl-answer')?.select();
      return;
    }
    run.shown.push(step.after || step.solution);
    const last = run.si === it.lesson.steps.length - 1;
    run.hints = 0;
    if (last) {
      markGuided(it);
      run.phase = it.extra ? 'done' : 'between';
    } else {
      run.si++;
    }
    render();
    return;
  }
  // Recall: the first answer is the evidence.
  const q = recallQuestions(it)[run.ri];
  const fb = $('#fl-feedback');
  const ms = Math.round(performance.now() - run.startedAt);
  const ok = value === q.answer;
  if (!run.recorded) {
    run.recorded = true;
    noteAttempt({ id: `lesson:${Date.now()}:${run.ri}`, q, ok, ms, assisted: run.hints > 0, session: 'learn' });
  }
  if (!ok) {
    fb.className = 'feedback error';
    fb.textContent = 'Not quite. Try again, or ask for a hint.';
    $('#fl-answer')?.select();
    return;
  }
  fb.className = 'feedback success';
  fb.textContent = run.hints > 0 ? 'Correct. You used a hint, so this does not count as independent recall.' : 'Correct, from memory.';
  setTimeout(() => {
    if (!run || run.phase !== 'recall') return;
    run.hints = 0;
    run.recorded = false;
    if (run.ri < recallQuestions(it).length - 1) run.ri++;
    else run.phase = 'done';
    render();
    // Automatic progression moves straight on to the next pair of this lesson.
    if (run.phase === 'done' && fl().settings.autoAdvance && run.i < run.items.length - 1) setTimeout(() => $('#next-pair')?.click(), 1200);
  }, 700);
}

// ---------- practice ----------

function practise(target, keys) {
  const n = target.n;
  openTarget(fl(), mm(), n, target.seeds);
  if (keys) {
    const t = targetOf(fl(), n);
    for (const k of keys) if (!t.current.includes(k)) t.current.push(k);
    for (const k of keys) if (!t.introduced.includes(k)) t.introduced.push(k);
  }
  const questions = practiceQuestions(fl(), mm(), n, { seeds: target.seeds });
  save_();
  if (!questions.length) {
    $('#fl-error') && ($('#fl-error').textContent = 'Add a pair first.');
    return;
  }
  startSession({
    queue: questions.map(q => ({ q, b: 0 })),
    blocks: [{ skill: 'all-factors', name: 'Finding all factors', settings: {} }],
    mode: 'learn', title: `Factors of ${fmt(n)}`, visibleTimer: fl().settings.timer,
    onFinish: (result, navigate) => navigate && practiceSummary(result, target)
  });
}

function practiceSummary(result, target) {
  const n = target.n;
  const records = result.records.filter(r => !r.skipped);
  const right = records.filter(r => r.correct).length;
  const ov = overview(fl(), mm(), n);
  const current = ov.pairs.filter(p => p.current || (p.group === 'learning'));
  const ready = current.length && current.every(p => p.status === 'familiar' || p.status === 'mastered');
  const wrong = [...new Map(records.filter(r => !r.correct).map(r => [r.question.prompt, r.question])).values()];
  app.innerHTML = `<a class="back" href="#factors/${n}">Factors of ${fmt(n)}</a>
    ${heading('PRACTICE COMPLETE', `${right} of ${records.length} correct`, 'Counted on your first answer to each question.')}
    <section class="panel"><h2>Where you are with ${fmt(n)}</h2><p>${ov.counts.familiar} of ${ov.counts.total} pairs familiar.</p>
      <ul class="fl-status">${ov.pairs.filter(p => p.group !== 'upcoming').map(p => `<li><span class="fl-eq">${pairText(p.pair)}</span><span class="badge fl-badge-${p.label}">${esc(p.text)}</span></li>`).join('')}</ul>
      ${wrong.length ? `<h3>Worth another look</h3><div class="review-list">${wrong.map(q => `<div><span>${esc(q.prompt)}</span></div>`).join('')}</div>` : ''}
      ${ready ? '<p class="muted">You are recalling these pairs reliably. Add another pair when you feel ready, or keep practising them across a few more days.</p>' : '<p class="muted">Practise the same pair again on another day. Spacing it out is what makes it stick.</p>'}
      <div class="actions"><button class="primary" id="again">Practise again</button><button id="add-more">Add another pair</button><button id="test-all">Test all factors</button><a class="button" href="#factors/${n}">Overview</a></div></section>`;
  $('#again').onclick = () => practise(target);
  $('#add-more').onclick = () => {
    const keys = fl().settings.pick === 'manual' ? [] : chooseAuto(n, fl().settings.batch === 0 ? 99 : fl().settings.batch);
    if (!keys.length) {
      location.hash = `factors/${n}`;
      return;
    }
    beginLessons(target, keys);
  };
  $('#test-all').onclick = () => {
    setMode('test');
    hooks.startTest([n]);
  };
}

// ---------- settings (shown on the exercise's settings page) ----------

export function factorSettingsMarkup() {
  return `<section class="panel fl-settings" id="fl-settings"></section>`;
}

export function bindFactorSettings() {
  const root = $('#fl-settings');
  if (!root) return;
  const s = () => fl().settings;
  const update = patch => {
    fl().settings = normaliseFactorSettings({ ...s(), ...patch });
    save_();
  };
  function draw() {
    const learn = fl().mode === 'learn';
    const c = s();
    const custom = c.targetsFrom === 'custom';
    root.innerHTML = `<h2>Practice mode</h2><p class="muted">Learn builds up the factor pairs one at a time. Test asks for every factor, with no help.</p>
      ${segmented(fl().mode, 'fls-mode')}
      <div class="form-grid fl-grid">
        <label>Target numbers<select id="fls-from"><option value="settings" ${custom ? '' : 'selected'}>Use existing settings</option><option value="custom" ${custom ? 'selected' : ''}>Custom numbers</option></select></label>
        <label ${custom ? '' : 'hidden'} id="fls-custom-label">Custom numbers<input id="fls-custom" inputmode="numeric" autocomplete="off" placeholder="e.g. 156, 204, 228" value="${esc(c.custom.join(', '))}"><small class="muted">One number at a time is fine too.</small></label>
        ${learn ? `<label>New factor pairs at a time<select id="fls-batch">${[[1, '1 pair'], [2, '2 pairs'], [3, '3 pairs'], [0, 'All pairs']].map(([v, l]) => `<option value="${v}" ${c.batch === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Pair selection<select id="fls-pick"><option value="auto" ${c.pick === 'auto' ? 'selected' : ''}>Automatic</option><option value="manual" ${c.pick === 'manual' ? 'selected' : ''}>Manual</option></select></label>` : ''}
      </div>
      ${learn ? `<div class="fl-checks">
        <label class="check"><input type="checkbox" id="fls-prev" ${c.includePrev ? 'checked' : ''}> <span>Include previously learnt pairs</span></label>
        <label class="check"><input type="checkbox" id="fls-strat" ${c.showStrategies ? 'checked' : ''}> <span>Show calculation strategies</span></label>
        <label class="check"><input type="checkbox" id="fls-auto" ${c.autoAdvance ? 'checked' : ''}> <span>Automatic progression to the next pair</span></label>
        <label class="check"><input type="checkbox" id="fls-timer" ${c.timer ? 'checked' : ''}> <span>Show a timer</span></label></div>` : ''}
      <p class="form-error" id="fls-error" role="alert"></p>`;
    $$('#fls-mode [data-mode]').forEach(b => (b.onclick = () => {
      setMode(b.dataset.mode);
      draw();
    }));
    $('#fls-from').onchange = e => {
      update({ targetsFrom: e.target.value });
      draw();
    };
    $('#fls-custom')?.addEventListener('input', e => {
      const { error, numbers } = parseTargets(e.target.value);
      $('#fls-error').textContent = e.target.value.trim() ? error : '';
      if (!error) update({ custom: numbers });
    });
    $('#fls-batch')?.addEventListener('change', e => update({ batch: Number(e.target.value) }));
    $('#fls-pick')?.addEventListener('change', e => update({ pick: e.target.value }));
    for (const [id, key] of [['fls-prev', 'includePrev'], ['fls-strat', 'showStrategies'], ['fls-auto', 'autoAdvance'], ['fls-timer', 'timer']]) {
      $(`#${id}`)?.addEventListener('change', e => update({ [key]: e.target.checked }));
    }
  }
  draw();
}

// A short description for the exercise card.
export function factorScopeLine() {
  const c = fl().settings;
  const mode = fl().mode === 'test' ? 'Test' : 'Learn';
  return c.targetsFrom === 'custom' && c.custom.length ? `${mode} · ${c.custom.map(fmt).join(', ')}` : '';
}

export { STRATEGIES };
