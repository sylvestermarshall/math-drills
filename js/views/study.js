// Study Mode: settings, a resumable run through the chosen exercises, and the final report.
import { data, save, selectionFor } from '../storage.js';
import { app, $, $$, esc, seconds, time, heading } from '../ui.js';
import { skills, getSkill } from '../skills.js';
import { startSession, eligibleFacts, saveRecords } from '../practice.js';
import { normaliseStudy, planStudy, buildStudy, STUDY_COUNTS } from '../mastery/study.js';
import { snapshot, sessionInsights } from '../mastery/insights.js';
import { localDate } from '../mastery/model.js';
import { relPrompt } from '../mastery/families.js';
import { startRelations, startQuestions } from './launch.js';
import { startSmart } from './smart.js';

const m = () => data.mastery;
export const studyConfig = () => normaliseStudy(m().settings.study);
const saveConfig = patch => {
  m().settings.study = { ...studyConfig(), ...patch };
  save();
};
const store = () => ({ settings: data.settings, selection: selectionFor('foundations'), factorLearn: data.factorLearn });

// Problems found before starting: an exercise whose settings are invalid, or whose facts are all excluded.
export function studyIssues(config = studyConfig()) {
  const { blocks } = planStudy(config, store());
  return blocks.filter(b => b.error || (b.source.kind === 'facts' && !eligibleFacts(b.skill, b.settings, b.source.selection).length)).map(b => ({
    skill: b.skill, name: b.name, message: b.error || 'Every fact for this exercise is excluded.'
  }));
}

function describeSource(block) {
  return block.source.scope === 'global' ? 'Global settings' : 'Its own settings';
}

export function studyPage() {
  const config = studyConfig();
  const plan = planStudy(config, store());
  const issues = studyIssues(config);
  const open = m().study;
  const custom = !STUDY_COUNTS.includes(config.count);
  const usable = plan.blocks.filter(b => !issues.some(i => i.skill === b.skill));
  const counts = [...new Set(usable.map(b => b.count))];
  const total = usable.reduce((n, b) => n + b.count, 0);
  app.innerHTML = `<a class="back" href="#home">Home</a>
    ${heading('STUDY MODE', 'Every exercise, one after another.', 'Press start and work through your chosen exercises. Each one uses the settings you already gave it.')}
    ${open ? resumeCard(open) : ''}
    <section class="panel sm-start"><div><span class="eyebrow">THIS SESSION</span>
      <p class="sp-line"><b>${usable.length}</b> ${usable.length === 1 ? 'exercise' : 'exercises'} · ${counts.length === 1 ? `<b>${counts[0]}</b> questions each` : 'mixed question counts'} · <b>${total}</b> total questions</p></div>
      <div class="actions"><button class="primary" id="start" ${usable.length ? '' : 'disabled'}>Start Study Mode</button></div><p class="form-error" id="start-error" role="alert"></p></section>
    ${issues.length ? `<section class="panel sm-issues" role="alert"><h2>${issues.length === 1 ? 'One exercise needs attention' : `${issues.length} exercises need attention`}</h2><p class="muted">They will be skipped, and nothing about them is changed. Fix them, or leave them out.</p>
      <ul>${issues.map(i => `<li><span><b>${esc(i.name)}</b> — ${esc(i.message)}</span><a class="button" href="#settings/${i.skill}">Fix settings</a></li>`).join('')}</ul></section>` : ''}
    <section class="panel"><div class="sm-head"><h2>Exercises</h2><div class="actions"><button type="button" id="all">Select all</button><button type="button" id="none" class="quiet">Deselect all</button></div></div>
      <ol class="sm-list">${config.order.map((id, i) => {
        const block = plan.blocks.find(b => b.skill === id);
        const skill = getSkill(id);
        return `<li class="sm-row"><label class="check"><input type="checkbox" data-id="${id}" ${config.enabled[id] ? 'checked' : ''}> <span><b>${skill.name}</b>${block ? `<small>${describeSource(block)}</small>` : ''}</span></label>
          <label class="sm-count">Questions<input type="number" data-count="${id}" min="1" max="200" placeholder="${config.count}" value="${config.counts[id] || ''}" aria-label="${skill.name} question count"></label>
          <span class="sm-move"><button type="button" data-up="${id}" ${i === 0 ? 'disabled' : ''} aria-label="Move ${skill.name} up">↑</button><button type="button" data-down="${id}" ${i === config.order.length - 1 ? 'disabled' : ''} aria-label="Move ${skill.name} down">↓</button></span></li>`;
      }).join('')}</ol></section>
    <section class="panel"><h2>Session</h2>
      <div class="form-grid"><label>Questions per exercise<select id="count">${STUDY_COUNTS.map(v => `<option value="${v}" ${config.count === v ? 'selected' : ''}>${v}</option>`).join('')}<option value="custom" ${custom ? 'selected' : ''}>Custom</option></select>
        <input id="count-custom" type="number" min="1" max="200" value="${config.count}" ${custom ? '' : 'hidden'} aria-label="Custom question count"></label></div>
      <label class="check"><input type="checkbox" id="auto" ${config.auto ? 'checked' : ''}> Continue to the next exercise automatically</label>
      <label class="check"><input type="checkbox" id="shuffle" ${config.shuffle ? 'checked' : ''}> Shuffle the order of exercises <span class="muted">(questions stay grouped by exercise)</span></label>
      <p class="form-error" id="cfg-error" role="alert"></p></section>`;
  bindSettings(config);
  $('#start').onclick = () => {
    if (m().study && !confirm('You have an unfinished Study Mode session. Starting a new one will end it and keep its report. Continue?')) return;
    $('#start-error').textContent = startStudy();
  };
  $('#resume')?.addEventListener('click', () => runStudy(m().study));
  $('#discard')?.addEventListener('click', () => {
    if (confirm('End the unfinished session and keep what you have done so far?')) finalize(m().study, false);
  });
}

function resumeCard(s) {
  const block = s.blocks[s.queue[Math.min(s.pos, s.queue.length - 1)].b];
  const index = s.queue[Math.min(s.pos, s.queue.length - 1)].b;
  return `<section class="panel sm-resume"><span class="eyebrow">UNFINISHED SESSION</span><h2>Resume Study Mode</h2>
    <p>Exercise ${index + 1} of ${s.blocks.length} · ${esc(block.name)}<br><span class="muted">${s.records.length} of ${s.queue.length} questions completed</span></p>
    <div class="actions"><button class="primary" id="resume">Resume session</button><button id="discard" class="quiet">End it</button></div></section>`;
}

function bindSettings(config) {
  $$('[data-id]').forEach(el => (el.onchange = () => {
    saveConfig({ enabled: { ...config.enabled, [el.dataset.id]: el.checked } });
    studyPage();
  }));
  $$('[data-count]').forEach(el => (el.onchange = () => {
    const counts = { ...config.counts };
    const n = Number(el.value);
    if (el.value === '') delete counts[el.dataset.count];
    else if (Number.isInteger(n) && n >= 1 && n <= 200) counts[el.dataset.count] = n;
    else {
      $('#cfg-error').textContent = 'Question counts must be whole numbers from 1 to 200.';
      return;
    }
    saveConfig({ counts });
    studyPage();
  }));
  const move = (id, step) => {
    const order = [...config.order];
    const i = order.indexOf(id);
    [order[i], order[i + step]] = [order[i + step], order[i]];
    saveConfig({ order });
    studyPage();
    $(`[data-${step < 0 ? 'up' : 'down'}="${id}"]`)?.focus();
  };
  $$('[data-up]').forEach(el => (el.onclick = () => move(el.dataset.up, -1)));
  $$('[data-down]').forEach(el => (el.onclick = () => move(el.dataset.down, 1)));
  $('#all').onclick = () => { saveConfig({ enabled: Object.fromEntries(skills.map(s => [s.id, true])) }); studyPage(); };
  $('#none').onclick = () => { saveConfig({ enabled: Object.fromEntries(skills.map(s => [s.id, false])) }); studyPage(); };
  $('#count').onchange = e => {
    if (e.target.value === 'custom') { $('#count-custom').hidden = false; $('#count-custom').focus(); return; }
    saveConfig({ count: Number(e.target.value) });
    studyPage();
  };
  $('#count-custom').onchange = e => {
    const n = Number(e.target.value);
    if (!Number.isInteger(n) || n < 1 || n > 200) { $('#cfg-error').textContent = 'Question counts must be whole numbers from 1 to 200.'; return; }
    saveConfig({ count: n });
    studyPage();
  };
  $('#auto').onchange = e => saveConfig({ auto: e.target.checked });
  $('#shuffle').onchange = e => saveConfig({ shuffle: e.target.checked });
}

// Builds every question now and keeps the whole session in storage, so it can be resumed after any interruption.
export function startStudy() {
  if (m().study) finalize(m().study, false, { silent: true });
  const config = studyConfig();
  const built = buildStudy(config, store(), m());
  const ready = built.filter(b => !b.error);
  if (!ready.length) return 'Nothing can be practised: every chosen exercise has a problem. Fix them below, or choose others.';
  const queue = ready.flatMap((b, i) => b.questions.map(q => ({ q, b: i })));
  const rels = queue.map(item => item.q.rel).filter(Boolean);
  m().study = {
    id: globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}`,
    startedAt: new Date().toISOString(), auto: config.auto,
    blocks: ready.map(({ skill, name, count, settings, source }) => ({ skill, name, count, settings, source })),
    skipped: built.filter(b => b.error).map(b => ({ name: b.name, message: b.error })),
    queue, pos: 0, records: [], elapsed: 0,
    before: snapshot(m(), rels, localDate())
  };
  save();
  runStudy(m().study);
  return '';
}

function runStudy(study) {
  startSession({
    queue: study.queue, blocks: study.blocks, mode: 'study', pos: study.pos, records: study.records, elapsed: study.elapsed, id: study.id, auto: study.auto,
    persist: snap => {
      if (!m().study || m().study.id !== snap.id) return;
      Object.assign(m().study, snap);
      save();
    },
    onFinish: (result, navigate) => {
      if (!navigate) return;
      finalize(study, true, { result });
    }
  });
}

// Ends a session for good: keeps its history and shows the report (unless silent).
function finalize(study, show, { silent = false, result } = {}) {
  const records = result?.records || study.records;
  const elapsed = result?.elapsed ?? study.elapsed;
  const partial = records.length < study.queue.length;
  if (m().study?.id === study.id) m().study = null;
  // Ending an unfinished session from the menu still owes the older statistics its answers (mastery was counted as they happened).
  if (!result && records.length) saveRecords({ records, blocks: study.blocks, elapsed });
  m().history = [...m().history, { at: new Date().toISOString(), mode: 'study', total: records.length, correct: records.filter(r => r.correct).length, partial }].slice(-30);
  save();
  if (silent) return;
  if (show) {
    history.replaceState(null, '', '#study-report');
    report({ study, records, elapsed, partial });
  } else studyPage();
}

function report({ study, records, elapsed, partial }) {
  const answered = records.filter(r => !r.skipped);
  const correct = answered.filter(r => r.correct).length;
  const timed = answered.filter(r => r.answered && r.ms);
  const rows = study.blocks.map((block, i) => {
    const mine = answered.filter(r => r.b === i);
    const right = mine.filter(r => r.correct).length;
    return { name: block.name, right, total: mine.length, planned: block.count, rate: mine.length ? Math.round((100 * right) / mine.length) : null };
  });
  const done = rows.filter(r => r.total);
  const best = done.length ? [...done].sort((a, b) => b.rate - a.rate)[0] : null;
  const worst = done.length > 1 ? [...done].sort((a, b) => a.rate - b.rate)[0] : null;
  const missCounts = new Map();
  for (const r of answered.filter(x => !x.correct)) missCounts.set(r.question.prompt, (missCounts.get(r.question.prompt) || 0) + 1);
  const missed = [...missCounts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const insight = sessionInsights(m(), study.before || {}, records, localDate());
  const missedQuestions = [...new Map(answered.filter(r => !r.correct).map(r => [r.question.key, r.question])).values()];
  app.innerHTML = `${heading(partial ? 'SESSION ENDED EARLY' : 'STUDY MODE COMPLETED', partial ? 'A partial report.' : 'Well worked.', partial ? 'Everything you answered still counts.' : 'Here is how the whole session went.')}
    <section class="panel"><dl class="figures">
      <div><dt>Total questions</dt><dd>${answered.length}</dd></div><div><dt>Correct answers</dt><dd>${correct}</dd></div><div><dt>Incorrect answers</dt><dd>${answered.length - correct}</dd></div>
      <div><dt>Overall accuracy</dt><dd>${answered.length ? Math.round((100 * correct) / answered.length) : 0}%</dd></div><div><dt>Active practice time</dt><dd>${time(elapsed)}</dd></div>
      <div><dt>Average response</dt><dd>${seconds(timed.length ? timed.reduce((n, r) => n + r.ms, 0) / timed.length : null)}</dd></div></dl></section>
    <section class="panel"><h2>Exercise breakdown</h2><div class="review-list">${rows.map(r => `<div><span>${esc(r.name)}</span><strong>${r.total ? `${r.right}/${r.total} — ${r.rate}%` : 'Not reached'}</strong></div>`).join('')}</div>
      ${best ? `<p class="muted">Strongest: ${esc(best.name)} (${best.rate}%)${worst && worst !== best ? ` · Weakest: ${esc(worst.name)} (${worst.rate}%)` : ''}</p>` : ''}
      ${study.skipped?.length ? `<p class="muted">Skipped before starting: ${study.skipped.map(s => `${esc(s.name)} (${esc(s.message)})`).join('; ')}</p>` : ''}</section>
    <section class="panel"><h2>Facts to know about</h2>
      ${missed.length ? `<p class="muted">Most often missed</p><div class="review-list">${missed.map(([prompt, n]) => `<div><span>${esc(prompt)}</span><strong>${n}×</strong></div>`).join('')}</div>` : '<p>No mistakes this session.</p>'}
      <p class="muted">${insight.improved + insight.newly ? `${insight.improved} improved · ${insight.newly} newly mastered.` : 'No fact changed level this session.'}${insight.attention.length ? ` Needing revision: ${insight.attention.map(x => esc(x.text)).join(', ')}.` : ''}</p></section>
    <div class="actions"><button id="review" ${missedQuestions.length ? '' : 'disabled'}>Review mistakes</button><button id="weak">Practise weak facts</button><button class="primary" id="again">Start another session</button><a class="button" href="#home">Finish</a></div>
    <p class="form-error" id="rep-error" role="alert"></p>`;
  $('#review').onclick = () => startQuestions(missedQuestions, { title: 'Reviewing mistakes', onDone: () => (location.hash = 'home') });
  $('#weak').onclick = () => {
    const rels = insight.attention.map(x => x.rel);
    if (Object.keys(m().pool).length) {
      const message = startSmart({ weakOnly: true });
      if (!message) return;
    }
    if (rels.length) startRelations(rels, { title: 'Weak facts', onDone: () => (location.hash = 'home') });
    else $('#rep-error').textContent = 'No weak facts stood out in this session.';
  };
  $('#again').onclick = () => { $('#rep-error').textContent = startStudy(); };
}

export const hasUnfinishedStudy = () => Boolean(m().study);
export const resumeStudy = () => runStudy(m().study);
export { relPrompt };
