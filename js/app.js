// Navigation and the pages around practice.
import { skills, getSkill, formats, formatChoices, settingsFor, validateSettings, DURATIONS } from './skills.js';
import { resolveSource, sourceError, sourceKind, sourceLines, sourceSummary, defaultLocal, normaliseLocal } from './config.js';
import { answerText } from './generators.js';
import { sessionTotals, sessionMissed } from './stats.js';
import { data, save, aggregate, selectionFor, storageAvailable } from './storage.js';
import { app, $, $$, esc, time, seconds, option, heading, statsMarkup } from './ui.js';
import { selectionPanelMarkup, bindSelectionPanel, editorMarkup, bindEditor } from './views/selectionPanel.js';
import { numberEditorMarkup, bindNumberEditor } from './views/numberEditor.js';
import { performance as factPerformance, factDetail } from './views/performance.js';
import { everydayMath, everydayCardMarkup } from './views/everydayMath.js';
import { openRulesGuide, bookIcon } from './views/rulesGuide.js';
import { factMastery } from './views/factMastery.js';
import { smartPage, startSmart, smartSettings } from './views/smart.js';
import { studyPage, startStudy, resumeStudy, studyConfig, studyIssues } from './views/study.js';
import { focusPage, focusLearn, startRecall } from './views/focus.js';
import { factorsPage, factorSettingsMarkup, bindFactorSettings, factorScopeLine, setMode as setFactorMode } from './views/factorLearn.js';
import { resolveTargets, testQuestions } from './factors/session.js';
import { allFamilies, famLabel } from './mastery/families.js';
import { famStatus, relStatus, localDate } from './mastery/model.js';
import { isExcluded } from './mastery/prefs.js';
import { startSession, eligibleFacts, finishSession, sessionActive } from './practice.js';
import { syncPage, startSync } from './sync/index.js';
import { learnPage, leaveLearn, conceptsHomeCard } from './views/concepts.js';

const TOPIC = 'foundations';
let lastSummary = null;

document.documentElement.dataset.theme = data.theme;
$('#theme').onclick = () => {
  data.theme = data.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = data.theme;
  save();
};

const missedFor = id => data.incorrect[id] || [];

// The active source of questions for an exercise: the global facts, or its own local settings.
const activeSource = (skill, settings = settingsFor(skill, data.settings[skill.id])) => resolveSource(skill, settings, data.settings[skill.id], selectionFor(TOPIC));

// Returns an error message, or '' once the session has started.
function start(id, { settings, source, questions } = {}) {
  const skill = getSkill(id);
  const chosen = settings || settingsFor(skill, data.settings[id]);
  const resolved = source ? { ...source, error: sourceError(source) } : activeSource(skill, chosen);
  let review = questions || (chosen.review && missedFor(id).length ? missedFor(id) : null);
  // Finding all factors has two modes. Learn opens the factor-pair lessons; Test asks for every factor.
  if (id === 'all-factors' && !questions && !source) {
    const factors = data.factorLearn;
    if (factors.mode === 'learn' && !review) {
      location.hash = 'factors';
      return '';
    }
    if (!review && factors.settings.targetsFrom === 'custom') {
      const picked = resolveTargets(factors, resolved, []);
      if (picked.error) return picked.error;
      review = testQuestions(picked.targets.map(t => t.n), picked.targets.length);
      questions = review;
    }
  }
  let error = validateSettings(skill, chosen) || (review ? '' : resolved.error);
  if (!error && !review && resolved.kind === 'facts' && !eligibleFacts(id, chosen, resolved.selection).length) {
    error = 'Every fact for this exercise is excluded. Restore some in Fact Mastery, or change the selection.';
  }
  if (error) return error;
  data.lastSkill = id;
  save();
  startSession({
    skill: id,
    settings: { ...chosen },
    source: resolved,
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
  const source = activeSource(last);
  const mm = data.mastery;
  const t = localDate();
  const counts = { mastered: 0, practised: 0 };
  for (const { id } of allFamilies()) {
    const level = famStatus(mm, id, t).level;
    if (level === 'mastered') counts.mastered++;
    if (level !== 'none') counts.practised++;
  }
  const due = Object.entries(mm.rels).filter(([id, r]) => !isExcluded(mm, id) && relStatus(r, id[0], t).due).length;
  const smart = smartSettings();
  const poolEmpty = !Object.keys(mm.pool).length;
  const config = studyConfig();
  const issues = studyIssues(config).length;
  const enabled = config.order.filter(id => config.enabled[id]).length - issues;
  const focus = mm.focus.ids;
  const study = mm.study;
  const studyAt = study && study.queue[Math.min(study.pos, study.queue.length - 1)].b;
  app.innerHTML = `${heading('YOUR DAILY PRACTICE', 'Small drills.<br>Lasting fluency.', 'Open the app and start. It remembers what you know and what is due.')}
    ${study ? `<section class="resume-card"><div><span class="eyebrow">UNFINISHED SESSION</span><h2>Resume Study Mode</h2><p class="muted">Exercise ${studyAt + 1} of ${study.blocks.length} · ${esc(study.blocks[studyAt].name)} · ${study.records.length} of ${study.queue.length} questions completed</p></div><div class="actions"><button class="primary" id="resume-study">Resume session</button><a class="button" href="#study">Start a new one</a></div></section>` : ''}
    <div class="home-primary">
      <article class="action-card"><span class="eyebrow">RECOMMENDED</span><h2>Smart Practice</h2>
        <p>${poolEmpty ? 'Choose a few facts to learn, and a short personal session is built for you each day.' : `${smart.length} questions picked for you from your weak spots and what is due. ${due ? `${due} due for revision.` : ''}`}</p>
        <div class="actions"><button class="primary" id="smart-go">${poolEmpty ? 'Set up Smart Practice' : 'Start Smart Practice'}</button>${poolEmpty ? '' : '<a class="button" href="#smart">Settings</a>'}</div><p class="form-error" id="smart-error" role="alert"></p></article>
      <article class="action-card"><span class="eyebrow">ALL EXERCISES</span><h2>Study Mode</h2>
        <p>${enabled} ${enabled === 1 ? 'exercise' : 'exercises'} in a row, ${config.count} questions each, using your own settings for every one.</p>
        <div class="actions"><button class="primary" id="study-go" ${enabled > 0 ? '' : 'disabled'}>Start Study Mode</button><a class="button" href="#study">Settings</a></div><p class="form-error" id="study-error" role="alert"></p></article>
    </div>
    <div class="section-title"><h2>Learning tools</h2></div>
    <div class="home-tools">
      <a class="tool-card" href="#mastery"><span class="eyebrow">FACT MASTERY</span><h2>Your 20 × 20 chart</h2><p class="muted">${counts.practised ? `${counts.mastered} of ${allFamilies().length} fact families mastered · ${counts.practised} practised` : 'See every fact, and choose what to learn.'}</p><span class="text-link">Open the chart</span></a>
      <article class="tool-card"><span class="eyebrow">FOCUS LEARNING</span>${focus.length ? `<h2 class="home-focus">${focus.slice(0, 2).map(f => esc(famLabel(f))).join(' · ')}${focus.length > 2 ? ` +${focus.length - 2}` : ''}</h2><div class="actions"><button id="focus-go">Recall now</button><a class="button" href="#focus">Open</a></div>` : '<h2>One fact at a time</h2><p class="muted">Pick a fact and recall it a few times today.</p><a class="text-link" href="#focus">Choose a focus fact</a>'}</article>
    </div>
    ${statsMarkup(aggregate())}
    <div class="section-title"><h2>Your practice space</h2><span>09 skills</span></div>
    <a class="topic-card" href="#skills"><div class="topic-symbol">÷</div><div><span class="eyebrow">NUMBER FUNDAMENTALS</span><h2>HCF &amp; LCM</h2><p>Start with the foundations: multiplication, division, factors and multiples.</p><span class="text-link">Explore 9 foundational drills</span></div></a>
    ${everydayCardMarkup()}
    <div class="home-tools home-learn">${conceptsHomeCard()}</div>
    <section class="hero-card home-last"><div><span class="eyebrow">PICK UP YOUR LAST EXERCISE</span><h2>${last.name}</h2><p class="muted">${source.error ? 'Choose your facts before practising.' : sourceSummary(source)}</p>
      <div class="actions"><button id="quick">Start practising</button><a class="button" href="#skills">Choose facts</a></div></div><div class="hero-equation" aria-hidden="true">${esc(last.example)}</div></section>
    ${storageAvailable ? '' : '<p role="status">Browser storage is unavailable. Progress will last only for this visit.</p>'}`;
  $('#quick').onclick = () => {
    if (start(last.id)) location.hash = 'skills';
  };
  $('#resume-study')?.addEventListener('click', resumeStudy);
  $('#smart-go').onclick = () => {
    if (poolEmpty) {
      location.hash = 'smart';
      return;
    }
    $('#smart-error').textContent = startSmart();
  };
  $('#study-go').onclick = () => {
    if (mm.study && !confirm('You have an unfinished Study Mode session. Starting a new one will end it and keep its report. Continue?')) return;
    $('#study-error').textContent = startStudy();
  };
  $('#focus-go')?.addEventListener('click', startRecall);
}

function skillList() {
  app.innerHTML = `${heading('HCF &amp; LCM / FOUNDATIONAL SKILLS', 'Build your foundations.', 'Choose your facts once, then practise them from every angle.')}
    ${selectionPanelMarkup(TOPIC)}
    <div class="list-actions"><a class="button" href="#facts">Fact performance</a></div>
    <p class="form-error" id="list-error" role="alert"></p>
    <div class="skill-grid">${skills.map(s => {
      const stats = aggregate(s.id);
      const settings = settingsFor(s, data.settings[s.id]);
      const reviewing = settings.review && missedFor(s.id).length;
      return `<article class="skill-card" data-card="${s.id}">
        <div class="card-top"><span class="skill-icon">${s.icon}</span><span>${stats.attempts ? `${stats.accuracy}% accuracy` : 'Ready to practise'}</span></div>
        <h2>${s.name}</h2><p>${s.description}</p>
        <p class="scope-line"></p>
        ${s.id === 'all-factors' ? `<div class="fl-seg fl-seg-card" role="group" aria-label="Practice mode">${['learn', 'test'].map(m => `<button type="button" data-fmode="${m}" aria-pressed="${data.factorLearn.mode === m}">${m === 'learn' ? 'Learn' : 'Test'}</button>`).join('')}</div>` : ''}
        <div class="example">${esc(s.example)}</div>
        ${reviewing ? `<small>Set to review ${missedFor(s.id).length} missed questions</small>` : ''}
        <div class="card-actions"><button class="primary" data-start="${s.id}" data-reviewing="${reviewing ? 1 : ''}">Start practice</button><a class="button" href="#settings/${s.id}" aria-label="${s.name} settings">Settings</a></div>
      </article>`;
    }).join('')}</div>`;
  // Each card follows the global selection or its own settings, so it refreshes when either changes.
  const refreshCards = () => skills.forEach(skill => {
    const source = activeSource(skill);
    const card = $(`[data-card="${skill.id}"]`);
    const button = card.querySelector('[data-start]');
    const own = skill.id === 'all-factors' ? factorScopeLine() : '';
    card.querySelector('.scope-line').innerHTML = `<span class="badge badge-${source.scope}">${source.scope === 'global' ? 'Global' : 'Custom'}</span> <span>${esc(own || (source.error ? (source.scope === 'global' ? 'Choose your facts above' : 'Settings incomplete') : sourceSummary(source)))}</span>`;
    if (own) button.disabled = false;
    // Review sessions use saved questions, so they do not need a valid source.
    button.disabled = Boolean(source.error) && !button.dataset.reviewing;
  });
  $$('[data-fmode]').forEach(b => (b.onclick = () => {
    setFactorMode(b.dataset.fmode);
    $$('[data-fmode]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    refreshCards();
  }));
  $$('[data-start]').forEach(button => (button.onclick = () => {
    $('#list-error').textContent = start(button.dataset.start);
  }));
  bindSelectionPanel(TOPIC, refreshCards);
}

function settingsPage(id) {
  const skill = getSkill(id);
  if (!skill) {
    location.hash = 'skills';
    return;
  }
  const s = settingsFor(skill, data.settings[id]);
  const missed = missedFor(id).length;
  const saveLocal = changes => {
    const current = normaliseLocal(id, data.settings[id]?.local) ?? defaultLocal(id, selectionFor(TOPIC));
    data.settings[id] = { ...data.settings[id], local: { ...current, ...changes } };
    save();
  };
  const getLocal = () => normaliseLocal(id, data.settings[id]?.local) ?? defaultLocal(id, selectionFor(TOPIC));
  app.innerHTML = `<a class="back" href="#skills">All foundational skills</a>
    ${heading('EXERCISE SETTINGS', skill.name, skill.description)}
    ${id === 'rules' ? `<div class="guide-launch"><button type="button" id="rules-tips">${bookIcon} Rules &amp; Tips</button></div>` : ''}
    <form id="settings-form" novalidate>
      ${id === 'all-factors' ? factorSettingsMarkup() : ''}
      <section class="panel scope-panel">
        <div class="scope-head">
          <label class="check"><input name="useGlobal" type="checkbox" ${s.useGlobal ? 'checked' : ''}> <span><strong>Use global settings</strong><small>Practise the same facts as your other exercises.</small></span></label>
          <span class="badge" id="scope-badge"></span>
        </div>
        <div id="scope-body"></div>
      </section>
      <div class="settings-layout">
      <section class="panel"><h2>Make it your practice.</h2><div class="form-grid">
        <label>Exercise format<select name="format">${formatChoices(skill).map(v => option(v, formats[v], s.format)).join('')}</select>
          ${skill.id === 'rules' ? '<small>Rule steps apply to divisors 2, 3, 4, 5, 8, 9, 10 and 11. Others stay Yes / No.</small>' : ''}</label>
        ${skill.option ? `<label>${skill.option.label}<select name="${skill.option.key}">${Object.entries(skill.option.values).map(([v, l]) => option(v, l, s[skill.option.key])).join('')}</select></label>` : ''}
      </div></section>
      <aside class="panel session-panel"><span class="eyebrow">YOU WILL PRACTISE</span>
        <p id="aside-source"></p>
        <label>Time limit<select name="duration">${DURATIONS.map(v => option(v, v ? `${v} minutes` : 'Unlimited', s.duration)).join('')}</select></label>
        <button class="primary wide" type="submit">Start practice</button>
        <p class="form-error" id="settings-error" role="alert"></p>
      </aside>
      <section class="panel"><h2>Rhythm &amp; review</h2><div class="form-grid">
        <label>Question timer (seconds)<input name="questionTimer" type="number" min="0" max="300" value="${s.questionTimer}"><small>0 turns the timer off.</small></label>
      </div>
        <label class="check"><input name="repeat" type="checkbox" ${s.repeat ? 'checked' : ''}> Repeat missed questions at the end of each round</label>
        <label class="check"><input name="review" type="checkbox" ${s.review && missed ? 'checked' : ''} ${missed ? '' : 'disabled'}> Practise previously incorrect questions only (${missed})</label>
      </section>
    </div></form>`;
  $('#rules-tips')?.addEventListener('click', () => openRulesGuide());
  const form = $('#settings-form');

  // The part of the screen that depends on the toggle: inherited facts, or the local editor.
  function renderScope() {
    const global = form.elements.useGlobal.checked;
    $('#scope-badge').textContent = global ? 'Global' : 'Custom';
    $('#scope-badge').className = `badge badge-${global ? 'global' : 'custom'}`;
    if (global) {
      const source = resolveSource(skill, { useGlobal: true }, null, selectionFor(TOPIC));
      $('#scope-body').innerHTML = `<div class="inherited"><span class="eyebrow">INHERITED FROM YOUR GLOBAL SETTINGS</span>
        ${source.error ? `<p class="form-error">${esc(source.error)}</p>` : `<p class="selection-summary">${sourceLines(source).map(line => `<span>${esc(line)}</span>`).join('')}</p>`}
        <a class="text-link" href="#skills">Change global settings</a></div>`;
      updateAside();
      return;
    }
    const kind = sourceKind(id);
    const local = getLocal();
    $('#scope-body').innerHTML = `<p class="muted local-note">These settings belong to ${skill.name} only. Turn on “Use global settings” to follow the global facts again; your custom settings are kept.</p>
      ${kind === 'facts' ? editorMarkup('loc', local) : numberEditorMarkup('loc', id, local)}`;
    const options = { get: getLocal, update: saveLocal, onChange: updateAside };
    if (kind === 'facts') bindEditor('loc', options);
    else bindNumberEditor('loc', id, options);
  }
  function updateAside() {
    const source = resolveSource(skill, { useGlobal: form.elements.useGlobal.checked }, data.settings[id], selectionFor(TOPIC));
    $('#aside-source').textContent = source.error ? source.error : sourceSummary(source);
  }

  const read = () => {
    const values = new FormData(form);
    const next = { ...s };
    for (const [key, value] of values) next[key] = ['duration', 'questionTimer'].includes(key) ? (value === '' ? NaN : Number(value)) : value;
    next.useGlobal = values.has('useGlobal');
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
  form.elements.useGlobal.onchange = () => {
    // The first time local settings are switched on they start from the global ones.
    if (!form.elements.useGlobal.checked && !data.settings[id]?.local) saveLocal({});
    read();
    renderScope();
  };
  form.oninput = e => {
    if (e.target.name) read();
  };
  form.onsubmit = e => {
    e.preventDefault();
    const { next, error } = read();
    if (!error) $('#settings-error').textContent = start(id, { settings: next });
  };
  renderScope();
  if (id === 'all-factors') bindFactorSettings();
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
    const source = s.source || (s.selection && { scope: 'global', kind: 'facts', skill: s.skill, selection: s.selection });
    $('#summary-error').textContent = start(s.skill, { settings: settingsFor(skill, s.settings), source, ...extra });
  };
  $('#again').onclick = () => replay();
  $('#retry')?.addEventListener('click', () => replay({ questions: missed }));
}

function activity() {
  app.innerHTML = `${heading('YOUR ACTIVITY', 'Consistency, over time.', 'Everything you have practised.')}
    ${statsMarkup(aggregate())}
    <div class="list-actions"><a class="button" href="#facts">Fact performance</a><a class="button" href="#sync">Sync</a></div>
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
  leaveLearn();
  const all = location.hash.slice(1).split('/');
  const [page, id, sub] = all;
  const pages = {
    learn: () => learnPage(all.slice(1).map(decodeURIComponent)),
    skills: skillList,
    everyday: everydayMath,
    mastery: factMastery,
    smart: smartPage,
    study: studyPage,
    focus: () => (id === 'learn' ? focusLearn() : focusPage()),
    factors: () => factorsPage(id, sub, { startTest: nums => (nums ? start('all-factors', { questions: testQuestions(nums, nums.length) }) : start('all-factors')) }),
    settings: () => settingsPage(id),
    history: activity,
    sync: syncPage,
    summary: () => summary(lastSummary),
    facts: factPerformance,
    fact: () => factDetail(decodeURIComponent(id || ''))
  };
  (pages[page] || home)();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();
startSync();
