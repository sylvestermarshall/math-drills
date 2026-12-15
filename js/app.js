// Navigation and the pages around practice.
import { skills, getSkill, formats, formatChoices, settingsFor, validateSettings, DURATIONS } from './skills.js';
import { validateSelection, describeSelection } from './facts.js';
import { answerText } from './generators.js';
import { sessionTotals, sessionMissed } from './stats.js';
import { data, save, aggregate, selectionFor, storageAvailable } from './storage.js';
import { app, $, $$, esc, time, seconds, option, heading, statsMarkup } from './ui.js';
import { selectionPanelMarkup, bindSelectionPanel } from './views/selectionPanel.js';
import { performance as factPerformance, factDetail } from './views/performance.js';
import { startSession, finishSession, sessionActive } from './practice.js';

const TOPIC = 'foundations';
let lastSummary = null;

document.documentElement.dataset.theme = data.theme;
$('#theme').onclick = () => {
  data.theme = data.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = data.theme;
  save();
};

const missedFor = id => data.incorrect[id] || [];

// Returns an error message, or '' once the session has started.
function start(id, { settings, selection, questions } = {}) {
  const skill = getSkill(id);
  const chosen = settings || settingsFor(skill, data.settings[id]);
  const facts = selection || selectionFor(TOPIC);
  const review = questions || (chosen.review && missedFor(id).length ? missedFor(id) : null);
  const error = validateSettings(skill, chosen) || (review ? '' : validateSelection(facts));
  if (error) return error;
  data.lastSkill = id;
  save();
  startSession({
    skill: id,
    settings: { ...chosen },
    selection: facts,
    questions: review,
    onceThrough: Boolean(questions),
    onFinish: (result, navigate) => {
      lastSummary = result;
      if (!navigate) return;
      history.replaceState(null, '', '#summary');
      summary(result);
    }
  });
  return '';
}

function home() {
  const last = getSkill(data.lastSkill) || skills[0];
  const selection = selectionFor(TOPIC);
  const invalid = validateSelection(selection);
  app.innerHTML = `${heading('YOUR DAILY PRACTICE', 'Small drills.<br>Lasting fluency.', 'One skill at a time. Find your rhythm, sharpen your instincts, and keep going.')}
    <section class="hero-card"><div><span class="eyebrow">PICK UP YOUR PRACTICE</span><h2>${last.name}</h2><p>${last.description}</p>
      <p class="muted">${invalid ? 'Choose your facts before practising.' : describeSelection(selection).short}</p>
      <div class="actions"><button class="primary" id="quick">Start practising</button><a class="button" href="#skills">Choose facts</a></div>
    </div><div class="hero-equation" aria-hidden="true">${esc(last.example)}</div></section>
    ${statsMarkup(aggregate())}
    <div class="section-title"><h2>Your practice space</h2><span>01 topic · 09 skills</span></div>
    <a class="topic-card" href="#skills"><div class="topic-symbol">÷</div><div><span class="eyebrow">NUMBER FUNDAMENTALS</span><h2>HCF &amp; LCM</h2><p>Start with the foundations: multiplication, division, factors and multiples.</p><span class="text-link">Explore 9 foundational drills</span></div></a>
    ${storageAvailable ? '' : '<p role="status">Browser storage is unavailable. Progress will last only for this visit.</p>'}`;
  $('#quick').onclick = () => {
    if (start(last.id)) location.hash = 'skills';
  };
}

function skillList() {
  app.innerHTML = `${heading('HCF &amp; LCM / FOUNDATIONAL SKILLS', 'Build your foundations.', 'Choose your facts once, then practise them from every angle.')}
    ${selectionPanelMarkup(TOPIC)}
    <div class="list-actions"><a class="button" href="#facts">Fact performance</a></div>
    <div class="skill-grid">${skills.map(s => {
      const stats = aggregate(s.id);
      const settings = settingsFor(s, data.settings[s.id]);
      const reviewing = settings.review && missedFor(s.id).length;
      return `<article class="skill-card">
        <div class="card-top"><span class="skill-icon">${s.icon}</span><span>${stats.attempts ? `${stats.accuracy}% accuracy` : 'Ready to practise'}</span></div>
        <h2>${s.name}</h2><p>${s.description}</p>
        <div class="example">${esc(s.example)}</div>
        ${reviewing ? `<small>Set to review ${missedFor(s.id).length} missed questions</small>` : ''}
        <div class="card-actions"><button class="primary" data-start="${s.id}" data-reviewing="${reviewing ? 1 : ''}">Start practice</button><a class="button" href="#settings/${s.id}" aria-label="${s.name} settings">Settings</a></div>
      </article>`;
    }).join('')}</div>`;
  $$('[data-start]').forEach(button => (button.onclick = () => start(button.dataset.start)));
  // Review sessions use saved questions, so they do not need a valid selection.
  bindSelectionPanel(TOPIC, error => $$('[data-start]').forEach(button => (button.disabled = Boolean(error) && !button.dataset.reviewing)));
}

function settingsPage(id) {
  const skill = getSkill(id);
  if (!skill) {
    location.hash = 'skills';
    return;
  }
  const s = settingsFor(skill, data.settings[id]);
  const missed = missedFor(id).length;
  const selection = selectionFor(TOPIC);
  const invalid = validateSelection(selection);
  app.innerHTML = `<a class="back" href="#skills">All foundational skills</a>
    ${heading('EXERCISE SETTINGS', skill.name, skill.description)}
    <form id="settings-form" novalidate><div class="settings-layout">
      <section class="panel"><h2>Make it your practice.</h2><div class="form-grid">
        <label>Exercise format<select name="format">${formatChoices(skill).map(v => option(v, formats[v], s.format)).join('')}</select>
          ${skill.id === 'rules' ? '<small>Rule steps apply to tables 2, 3, 4, 5, 8, 9, 10 and 11. Other tables stay Yes / No.</small>' : ''}</label>
        ${skill.option ? `<label>${skill.option.label}<select name="${skill.option.key}">${Object.entries(skill.option.values).map(([v, l]) => option(v, l, s[skill.option.key])).join('')}</select></label>` : ''}
      </div></section>
      <aside class="panel session-panel"><span class="eyebrow">YOUR FACTS</span>
        <p>${invalid ? esc(invalid) : describeSelection(selection).short}</p>
        <p><a class="text-link" href="#skills">Change selection</a></p>
        <label>Time limit<select name="duration">${DURATIONS.map(v => option(v, v ? `${v} minutes` : 'Unlimited', s.duration)).join('')}</select></label>
        <button class="primary wide" type="submit">Start practice</button>
        <p class="form-error" id="settings-error" role="alert"></p>
      </aside>
      <section class="panel"><h2>Rhythm &amp; review</h2><div class="form-grid">
        <label>Question timer (seconds)<input name="questionTimer" type="number" min="0" max="300" value="${s.questionTimer}"><small>0 turns the timer off.</small></label>
        <label>Feedback duration (milliseconds)<input name="feedback" type="number" min="0" max="1500" step="10" value="${s.feedback}"></label>
      </div>
        <label class="check"><input name="repeat" type="checkbox" ${s.repeat ? 'checked' : ''}> Repeat missed questions at the end of each round</label>
        <label class="check"><input name="review" type="checkbox" ${s.review && missed ? 'checked' : ''} ${missed ? '' : 'disabled'}> Practise previously incorrect questions only (${missed})</label>
      </section>
    </div></form>`;
  const form = $('#settings-form');
  const read = () => {
    const values = new FormData(form);
    const next = { ...s };
    for (const [key, value] of values) next[key] = ['duration', 'questionTimer', 'feedback'].includes(key) ? (value === '' ? NaN : Number(value)) : value;
    next.repeat = values.has('repeat');
    next.review = values.has('review');
    const error = validateSettings(skill, next);
    $('#settings-error').textContent = error;
    if (!error) {
      data.settings[id] = { ...data.settings[id], ...next };
      save();
    }
    return { next, error };
  };
  form.oninput = read;
  form.onsubmit = e => {
    e.preventDefault();
    const { next, error } = read();
    if (!error) $('#settings-error').textContent = start(id, { settings: next });
  };
}

function summary(s) {
  if (!s) {
    home();
    return;
  }
  const skill = getSkill(s.skill);
  const totals = sessionTotals(s);
  const missed = sessionMissed(s);
  const average = totals.timed ? totals.ms / totals.timed : null;
  app.innerHTML = `${heading('SESSION COMPLETE', 'Practice adds up.', skill.name)}
    ${statsMarkup({ attempts: totals.attempts, accuracy: totals.attempts ? Math.round((totals.correct / totals.attempts) * 100) : 0, best: s.best, duration: s.duration })}
    <section class="panel summary-panel"><h2>Your session, at a glance.</h2>
      <div class="summary-values"><span><b>${totals.correct}</b> first-try correct</span><span><b>${totals.incorrect}</b> incorrect</span><span><b>${totals.skipped}</b> skipped</span><span><b>${seconds(average)}</b> average response</span></div>
      <p class="muted">Retries do not change first-try accuracy. Skipped questions count toward total questions and reduce accuracy.</p>
      <div class="actions"><button class="primary" id="again">Practise again</button>${missed.length ? '<button id="retry">Retry incorrect questions</button>' : ''}<a class="button" href="#facts">Fact performance</a><a class="button" href="#settings/${skill.id}">Change settings</a></div>
      <p class="form-error" id="summary-error" role="alert"></p>
    </section>
    ${missed.length ? `<section class="panel"><h2>Worth another look</h2><div class="review-list">${missed.map(q => `<div><span>${esc(q.prompt)}</span><strong>${answerText(q)}</strong></div>`).join('')}</div></section>` : ''}
    <div class="actions"><a class="button" href="#skills">Select another skill</a><a class="quiet button" href="#home">Return home</a></div>
    ${storageAvailable ? '' : '<p role="alert">Progress could not be saved to this browser. Keep this tab open to retain this visit’s results.</p>'}`;
  // Sessions saved by the previous version have no selection; they use the current one.
  const replay = extra => {
    $('#summary-error').textContent = start(s.skill, { settings: settingsFor(skill, s.settings), selection: s.selection, ...extra });
  };
  $('#again').onclick = () => replay();
  $('#retry')?.addEventListener('click', () => replay({ questions: missed }));
}

function activity() {
  app.innerHTML = `${heading('YOUR ACTIVITY', 'Consistency, over time.', 'Your practice stays in this browser, on this device.')}
    ${statsMarkup(aggregate())}
    <div class="list-actions"><a class="button" href="#facts">Fact performance</a></div>
    <section class="panel"><h2>By skill</h2><div class="skill-stats">${skills.map(s => {
      const a = aggregate(s.id);
      return `<a href="#settings/${s.id}"><span>${s.name}<small>${a.sessions} sessions · ${a.attempts} questions</small></span><strong>${a.attempts ? `${a.accuracy}%` : '—'}</strong></a>`;
    }).join('')}</div></section>
    <section class="panel"><h2>Recent sessions</h2>${data.sessions.length
      ? `<div class="history-list">${[...data.sessions].reverse().slice(0, 30).map(s => `<button data-session="${s.id}"><span>${getSkill(s.skill)?.name || s.skill}<small>${new Date(s.date).toLocaleString()}</small></span><span>${sessionTotals(s).attempts} questions · ${time(s.duration)}</span></button>`).join('')}</div>`
      : '<div class="empty"><p>A fresh start.</p><p class="muted">Your first session will appear here.</p><a class="button primary" href="#skills">Find a drill</a></div>'}</section>`;
  $$('[data-session]').forEach(el => (el.onclick = () => {
    lastSummary = data.sessions.find(s => String(s.id) === el.dataset.session);
    location.hash = 'summary';
  }));
}

function route() {
  if (sessionActive()) finishSession(false);
  const [page, id] = location.hash.slice(1).split('/');
  const pages = {
    skills: skillList,
    settings: () => settingsPage(id),
    history: activity,
    summary: () => summary(lastSummary),
    facts: factPerformance,
    fact: () => factDetail(decodeURIComponent(id || ''))
  };
  (pages[page] || home)();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();
