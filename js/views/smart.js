// Smart Practice: the start page, settings, the session itself and its summary.
import { data, save } from '../storage.js';
import { app, $, $$, esc, seconds, heading } from '../ui.js';
import { startSession } from '../practice.js';
import { planSmart, materialise, normaliseSmart, introduction } from '../mastery/selection.js';
import { snapshot, sessionInsights, suggestions } from '../mastery/insights.js';
import { localDate, relStatus } from '../mastery/model.js';
import { poolAdd, poolRemove, introduce, poolState, focusAdd, setFamPref, isExcluded } from '../mastery/prefs.js';
import { MAX, SMART as SMART_RULES } from '../mastery/config.js';
import { famLabel, famOfRel, relPrompt, tableFamilies } from '../mastery/families.js';
import { startRelations } from './launch.js';
import { toast } from './sheet.js';
import { getSkill } from '../skills.js';

const m = () => data.mastery;
const LENGTHS = [5, 10, 15, 20, 30, 50];
const NEW_PER_DAY = [0, 1, 2, 3, 5, 10];
const EXERCISES = [['multiplication', 'Multiplication Recall'], ['division', 'Division Recall'], ['pairs', 'Factor Pairs'], ['divisibility', 'Divisibility Recognition'], ['factors', 'Factor Recognition'], ['multiples', 'Multiple Recognition']];
export const smartSettings = () => normaliseSmart(m().settings.smart);
const saveSettings = patch => {
  m().settings.smart = { ...smartSettings(), ...patch };
  save();
};

// Starts a session, or returns a message when there is nothing to practise yet.
export function startSmart({ weakOnly = false } = {}) {
  const settings = smartSettings();
  const result = planSmart(m(), settings, { weakOnly });
  if (result.error) return result.message;
  const today = localDate();
  for (const fam of result.introduce) introduce(m(), fam, today);
  save();
  const questions = materialise(result.plan);
  const before = snapshot(m(), questions.map(q => q.rel).filter(Boolean), today);
  startSession({
    queue: questions.map(q => ({ q, b: 0 })), blocks: [{ skill: 'smart', name: 'Smart Practice', settings: { questionTimer: 0 } }],
    mode: 'smart', title: weakOnly ? 'Weak facts' : 'Today’s practice', visibleTimer: settings.timer,
    onFinish: (result, navigate) => {
      if (!result.records.length) { if (navigate) location.hash = 'home'; return; }
      m().history = [...m().history, { at: new Date().toISOString(), mode: 'smart', total: result.records.length, correct: result.records.filter(r => r.correct).length }].slice(-30);
      save();
      if (navigate) {
        history.replaceState(null, '', '#smart-result');
        summary(result, before, introducedCount(result.introduced));
      }
    }
  });
  return '';
}
const introducedCount = list => list?.length || 0;

function summary(result, before, _n) {
  const records = result.records.filter(r => !r.skipped);
  const correct = records.filter(r => r.correct).length;
  const timed = records.filter(r => r.answered && r.ms);
  const insight = sessionInsights(m(), before, result.records, localDate());
  const accuracy = records.length ? Math.round((100 * correct) / records.length) : 0;
  const missed = result.records.filter(r => !r.correct && !r.skipped);
  app.innerHTML = `${heading('SESSION COMPLETE', 'Nicely done.', 'What this session showed.')}
    <section class="panel"><dl class="figures">
      <div><dt>Accuracy</dt><dd>${accuracy}%</dd></div><div><dt>Correct answers</dt><dd>${correct}/${records.length}</dd></div>
      <div><dt>Average response</dt><dd>${seconds(timed.length ? timed.reduce((n, r) => n + r.ms, 0) / timed.length : null)}</dd></div>
      <div><dt>Newly mastered</dt><dd>${insight.newly}</dd></div><div><dt>Improved</dt><dd>${insight.improved}</dd></div><div><dt>Needs attention</dt><dd>${insight.attention.length}</dd></div></dl></section>
    ${insight.attention.length ? `<section class="panel"><h2>Needs attention</h2><div class="review-list">${insight.attention.map(x => `<div><span>${esc(x.text)}</span></div>`).join('')}</div></section>` : ''}
    <section class="panel"><h2>Recommendation</h2><p>${esc(insight.recommendation)}</p>
      <div class="actions">${missed.length ? '<button id="review">Review mistakes</button>' : ''}<button id="weak">Practise weak facts</button>${insight.attention.length ? '<button id="to-focus">Add mistakes to Focus Learning</button>' : ''}<a class="button primary" href="#home">Finish</a></div>
      <p class="form-error" id="sum-error" role="alert"></p></section>`;
  $('#review')?.addEventListener('click', () => {
    const rels = [...new Set(missed.map(r => r.question.rel).filter(Boolean))];
    if (!rels.length) return;
    startRelations(rels, { title: 'Reviewing mistakes', onDone: () => (location.hash = 'home') });
  });
  $('#weak').onclick = () => {
    $('#sum-error').textContent = startSmart({ weakOnly: true });
  };
  $('#to-focus')?.addEventListener('click', () => {
    const fams = [...new Set(insight.attention.map(x => famOfRel(x.rel)))].slice(0, 5);
    focusAdd(m(), fams);
    m().focus.size = Math.max(m().focus.size, m().focus.ids.length);
    save();
    $('#to-focus').disabled = true;
    toast(`Added ${fams.length} ${fams.length === 1 ? 'fact' : 'facts'} to Focus Learning.`);
  });
}

export function smartPage() {
  const s = smartSettings();
  const empty = !Object.keys(m().pool).length;
  const t = localDate();
  const counts = { queued: 0, active: 0, revision: 0 };
  for (const fam of Object.keys(m().pool)) counts[poolState(m(), fam, t)]++;
  const intro = empty ? null : introduction(m(), s, t);
  const due = Object.entries(m().rels).filter(([id, r]) => !isExcluded(m(), id) && relStatus(r, id[0], t).due).length;
  const custom = (value, list) => !list.includes(value);
  app.innerHTML = `<a class="back" href="#home">Home</a>
    ${heading('SMART PRACTICE', 'Practise what matters.', 'A short session chosen from your learning pool, your weak spots and what is due for revision.')}
    ${empty ? `<section class="panel"><h2>First, choose what to learn</h2><p class="muted">Smart Practice only teaches the facts you add here, a few at a time. You can change this whenever you like in Fact Mastery.</p>${rangeForm()}</section>` : `
    <section class="panel sp-start"><div><span class="eyebrow">READY WHEN YOU ARE</span><p class="sp-line"><b>${s.length}</b> questions · up to <b>${s.newPerDay}</b> new ${s.newPerDay === 1 ? 'fact' : 'facts'} a day · <b>${due}</b> due for revision</p>
      <p class="muted">Pool: ${counts.queued} queued · ${counts.active} active · ${counts.revision} in revision.${intro?.introduce.length ? ` Today you will meet ${intro.introduce.length === 1 ? famLabel(intro.introduce[0]).split(' = ')[0] : `${intro.introduce.length} new facts`}.` : intro?.reason && intro.reason !== 'nothing queued' ? ` No new facts today: ${intro.reason}.` : ''}</p></div>
      <div class="actions"><button class="primary" id="go">Start Smart Practice</button><a class="button" href="#mastery">Fact Mastery</a></div><p class="form-error" id="go-error" role="alert"></p></section>
    <details class="panel"><summary class="sp-sum">Add more facts to learn</summary>${rangeForm()}</details>`}
    <section class="panel"><h2>Settings</h2>
      <form id="smart-form" class="form-grid">
        <label>Session length<select name="length">${LENGTHS.map(v => `<option value="${v}" ${s.length === v ? 'selected' : ''}>${v} questions</option>`).join('')}<option value="custom" ${custom(s.length, LENGTHS) ? 'selected' : ''}>Custom</option></select>
          <input name="lengthCustom" type="number" min="1" max="200" value="${s.length}" ${custom(s.length, LENGTHS) ? '' : 'hidden'} aria-label="Custom session length"></label>
        <label>New facts per day<select name="newPerDay">${NEW_PER_DAY.map(v => `<option value="${v}" ${s.newPerDay === v ? 'selected' : ''}>${v}</option>`).join('')}<option value="custom" ${custom(s.newPerDay, NEW_PER_DAY) ? 'selected' : ''}>Custom</option></select>
          <input name="newCustom" type="number" min="0" max="50" value="${s.newPerDay}" ${custom(s.newPerDay, NEW_PER_DAY) ? '' : 'hidden'} aria-label="Custom new facts per day"><small>A maximum of new fact families, not a target.</small></label>
      </form>
      <fieldset class="sp-exercises"><legend>Exercises</legend>${EXERCISES.map(([id, name], i) => `<label class="check"><input type="checkbox" data-ex="${id}" ${s.exercises[id] ? 'checked' : ''}> ${name}${i >= 3 ? ' <span class="muted">(optional)</span>' : ''}</label>`).join('')}</fieldset>
      <label class="check"><input type="checkbox" data-opt="spaced" ${s.spaced ? 'checked' : ''}> Spaced repetition</label>
      <label class="check"><input type="checkbox" data-opt="auto" ${s.auto ? 'checked' : ''}> Automatic difficulty adjustment <span class="muted">(pauses new facts while current ones are weak)</span></label>
      <label class="check"><input type="checkbox" data-opt="focus" ${s.focus ? 'checked' : ''}> Prioritise focus facts</label>
      <label class="check"><input type="checkbox" data-opt="timer" ${s.timer ? 'checked' : ''}> Visible timer <span class="muted">(response times are recorded either way)</span></label>
      <p class="form-error" id="settings-error" role="alert"></p></section>`;
  $('#go')?.addEventListener('click', () => {
    $('#go-error').textContent = startSmart();
  });
  const form = $('#smart-form');
  const readNumber = (select, input, fallback) => (select.value === 'custom' ? Number(input.value) : Number(select.value));
  form.oninput = form.onchange = e => {
    const els = form.elements;
    els.lengthCustom.hidden = els.length.value !== 'custom';
    els.newCustom.hidden = els.newPerDay.value !== 'custom';
    const length = readNumber(els.length, els.lengthCustom);
    const newPerDay = readNumber(els.newPerDay, els.newCustom);
    const bad = !Number.isInteger(length) || length < 1 || length > 200 ? 'Session length must be 1–200.' : !Number.isInteger(newPerDay) || newPerDay < 0 || newPerDay > 50 ? 'New facts per day must be 0–50.' : '';
    $('#settings-error').textContent = bad;
    if (!bad) saveSettings({ length, newPerDay });
  };
  $$('[data-ex]').forEach(el => (el.onchange = () => {
    const exercises = { ...s.exercises, ...Object.fromEntries($$('[data-ex]').map(x => [x.dataset.ex, x.checked])) };
    if (!['multiplication', 'division', 'pairs'].some(id => exercises[id])) {
      el.checked = true;
      $('#settings-error').textContent = 'Keep at least one of Multiplication, Division or Factor Pairs on.';
      return;
    }
    $('#settings-error').textContent = '';
    saveSettings({ exercises });
  }));
  $$('[data-opt]').forEach(el => (el.onchange = () => saveSettings({ [el.dataset.opt]: el.checked })));
  bindRange();
}

function rangeForm() {
  return `<form class="fm-range sp-range" id="sp-range"><label>Table<input name="table" type="number" min="1" max="${MAX}" value="9" required></label><label>From<input name="from" type="number" min="1" max="${MAX}" value="11" required></label><label>To<input name="to" type="number" min="1" max="${MAX}" value="15" required></label>
    <button class="primary" type="submit">Add to learning pool</button></form><p class="form-error" id="range-error" role="alert"></p>`;
}

function bindRange() {
  const form = $('#sp-range');
  if (!form) return;
  form.onsubmit = e => {
    e.preventDefault();
    const [table, from, to] = ['table', 'from', 'to'].map(n => Number(form.elements[n].value));
    if (![table, from, to].every(n => Number.isInteger(n) && n >= 1 && n <= MAX) || from > to) {
      $('#range-error').textContent = `Use whole numbers from 1 to ${MAX}, with From no greater than To.`;
      return;
    }
    const fams = tableFamilies(table, from, to);
    poolAdd(m(), fams);
    save();
    smartPage();
    toast(`Added ${fams.length} ${fams.length === 1 ? 'family' : 'families'} to your learning pool.`);
  };
}

export { getSkill, poolRemove, setFamPref, SMART_RULES, relPrompt };
