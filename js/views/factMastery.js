// Fact Mastery: the 20 × 20 repository, its mastery colours, preferences, learning pool and bulk actions.
import { data, save } from '../storage.js';
import { app, $, $$, esc, seconds, heading } from '../ui.js';
import { MAX, LEVELS, LEVEL_NAMES, PREFS } from '../mastery/config.js';
import { allFamilies, famId, famRels, famCore, famCells, famLabel, parseFam, relPrompt, cellRels, tableFamilies, TYPES } from '../mastery/families.js';
import { relStatus, famStatus, cellStatus, localDate, daysBetween, famAttempted } from '../mastery/model.js';
import { prefOf, hasOverride, isExcluded, famExcluded, setFamPref, setRelPref, restoreFams, restoreRels, excludedList, poolAdd, poolRemove, introduce, poolState, ensureDay, focusAdd, focusRemove, inFocus } from '../mastery/prefs.js';
import { famInsights, suggestions } from '../mastery/insights.js';
import { openSheet, toast } from './sheet.js';
import { startRelations } from './launch.js';

const VIEWS = [['overall', 'Overall'], ['multiplication', 'Multiplication'], ['division', 'Division'], ['pairs', 'Factor pairs']];
const VIEW_NOTE = {
  overall: 'Each cell shows its whole fact family (7 × 8 and 8 × 7 share a colour), led by its weakest multiplication or division relationship.',
  multiplication: 'Cell at row r, column c shows r × c = ?  (row 7, column 8 is 7 × 8).',
  division: 'Cell at row r, column c shows the product ÷ r = c  (row 7, column 8 is 56 ÷ 7; row 8, column 7 is 56 ÷ 8).',
  pairs: 'Cell at row r, column c shows the missing-factor questions r × ? = product and ? × c = product (row 7, column 8: 7 × ? = 56 and ? × 8 = 56).'
};
const FILTERS = [['all', 'All facts'], ['none', 'Unattempted'], ['weak', 'Weak'], ['developing', 'Developing'], ['familiar', 'Familiar'], ['mastered', 'Mastered'], ['pool', 'In learning pool'], ['focus', 'In focus'], ['due', 'Due for revision'], ['excluded', 'Excluded']];
const MARKS = { none: '', weak: '!', developing: '◔', familiar: '◑', mastered: '✓' };
const POOL_NAMES = { notstarted: 'Not started', queued: 'Queued', active: 'Active', revision: 'Revision' };

const ui = { view: 'overall', filter: 'all', select: false, scope: null, selected: new Set(), current: null };
const key = (r, c) => `${r},${c}`;
const m = () => data.mastery;
const today = () => localDate();

const pct = v => (v === null || v === undefined ? '—' : `${v}%`);

export function relativeDate(date, now = today()) {
  if (!date) return '—';
  const d = daysBetween(now, date);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  return d > 0 ? `In ${d} days` : `${-d} days ago`;
}

// ---------------------------------------------------------------- overview
function overview() {
  const t = today();
  const counts = { none: 0, weak: 0, developing: 0, familiar: 0, mastered: 0 };
  let active = 0;
  let queued = 0;
  let revision = 0;
  let due = 0;
  let excluded = 0;
  for (const { id } of allFamilies()) {
    counts[famStatus(m(), id, t).level]++;
    const state = poolState(m(), id, t);
    if (state === 'active') active++;
    else if (state === 'queued') queued++;
    else if (state === 'revision') revision++;
    if (famRels(id).some(rel => m().rels[rel] && !isExcluded(m(), rel) && relStatus(m().rels[rel], rel[0], t).due)) due++;
    if (famRels(id).some(rel => isExcluded(m(), rel))) excluded++;
  }
  ensureDay(m(), t);
  const cell = (label, value, level) => `<div class="fm-stat">${level ? `<span class="fm-swatch lv-${level}" aria-hidden="true"></span>` : ''}<strong>${value}</strong><span>${label}</span></div>`;
  return `<section class="panel fm-overview"><p class="eyebrow">UNIQUE FACT FAMILIES · ${allFamilies().length} IN TOTAL</p>
    <div class="fm-stats">${cell('Mastered', counts.mastered, 'mastered')}${cell('Familiar', counts.familiar, 'familiar')}${cell('Developing', counts.developing, 'developing')}${cell('Weak', counts.weak, 'weak')}${cell('Unattempted', counts.none, 'none')}</div>
    <p class="muted fm-more-stats">Families: ${active} active · ${queued} queued · ${revision} in revision · ${due} due for revision · ${m().focus.ids.length} in focus · ${excluded} with excluded questions · ${m().intro.fams.length} introduced today</p></section>`;
}

function suggestionCards() {
  const list = suggestions(m(), today());
  return list.length ? `<div class="fm-suggestions">${list.map((s, i) => `<aside class="suggestion" data-sug="${i}"><p>${esc(s.text)}</p><div>${s.actions.map((a, j) => `<button type="button" data-act="${j}">${esc(a.label)}</button>`).join('')}<button type="button" class="quiet" data-dismiss>Dismiss</button></div></aside>`).join('')}</div>` : '';
}

// ---------------------------------------------------------------- chart
const cellState = (r, c) => {
  const status = cellStatus(m(), ui.view, r, c, today());
  const fam = famId(r, c);
  const rels = ui.view === 'overall' ? cellRels(r, c) : cellRels(r, c).filter(rel => ({ multiplication: 'M', division: 'D', pairs: 'FG' }[ui.view]).includes(rel[0]));
  return { status, fam, excluded: rels.every(rel => isExcluded(m(), rel)), someExcluded: rels.some(rel => isExcluded(m(), rel)), rels };
};

function matches(r, c, st) {
  const f = ui.filter;
  if (f === 'all') return true;
  if (LEVELS.includes(f)) return st.status.level === f;
  if (f === 'pool') return Boolean(m().pool[st.fam]);
  if (f === 'focus') return inFocus(m(), st.fam);
  if (f === 'due') return st.rels.some(rel => m().rels[rel] && !isExcluded(m(), rel) && relStatus(m().rels[rel], rel[0], today()).due);
  if (f === 'excluded') return st.someExcluded;
  return true;
}

function chartMarkup() {
  const head = Array.from({ length: MAX }, (_, i) => `<th scope="col"><button type="button" class="fm-head" data-col="${i + 1}" aria-label="Select column ${i + 1}">${i + 1}</button></th>`).join('');
  const rows = Array.from({ length: MAX }, (_, r) => `<tr><th scope="row"><button type="button" class="fm-head" data-row="${r + 1}" aria-label="Select row ${r + 1}">${r + 1}</button></th>${Array.from({ length: MAX }, (_, c) => `<td><button type="button" class="fm-cell" data-r="${r + 1}" data-c="${c + 1}" tabindex="-1">${(r + 1) * (c + 1)}</button></td>`).join('')}</tr>`).join('');
  return `<div class="fm-scroll" id="fm-scroll" tabindex="-1"><table class="fm-grid" role="grid" aria-label="Multiplication chart, rows 1 to 20 by columns 1 to 20"><thead><tr><th class="fm-corner" scope="col">×</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

const cellLabel = (r, c, st) => {
  const s = st.status;
  const what = s.level === 'none' ? 'unattempted' : `${LEVEL_NAMES[s.level].toLowerCase()}${s.assessing ? ', still assessing' : ''}`;
  const extra = [st.excluded ? 'excluded' : '', inFocus(m(), st.fam) ? 'in focus' : ''].filter(Boolean).join(', ');
  const expr = ui.view === 'division' ? `${r * c} ÷ ${r} = ${c}` : ui.view === 'pairs' ? `${r} × ? = ${r * c}` : `${r} × ${c} = ${r * c}`;
  return `${expr}, ${what}${extra ? `, ${extra}` : ''}`;
};

// Recolours the chart without rebuilding it, so the scroll position is never lost.
function paint() {
  $$('.fm-cell').forEach(el => {
    const r = Number(el.dataset.r);
    const c = Number(el.dataset.c);
    const st = cellState(r, c);
    const cur = ui.current;
    el.className = `fm-cell lv-${st.status.level}`;
    if (!matches(r, c, st)) el.classList.add('is-dim');
    if (st.excluded) el.classList.add('is-excluded');
    if (inFocus(m(), st.fam)) el.classList.add('is-focus');
    if (ui.selected.has(key(r, c))) el.classList.add('is-selected');
    if (cur && cur[0] === r && cur[1] === c) el.classList.add('is-current');
    else if (cur && (cur[0] === r || cur[1] === c)) el.classList.add('in-line');
    el.dataset.mark = (MARKS[st.status.level] || '') + (st.status.assessing && st.status.level !== 'none' ? '?' : '');
    el.setAttribute('aria-label', cellLabel(r, c, st));
    el.setAttribute('aria-pressed', ui.select ? String(ui.selected.has(key(r, c))) : 'false');
    if (!ui.select) el.removeAttribute('aria-pressed');
  });
  $$('.fm-head').forEach(el => {
    const n = Number(el.dataset.row || el.dataset.col);
    const cur = ui.current;
    el.classList.toggle('in-line', Boolean(cur && (el.dataset.row ? cur[0] === n : cur[1] === n)));
  });
  $$('[data-view]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.view === ui.view)));
  $('#fm-note').textContent = VIEW_NOTE[ui.view];
  $('#fm-select').setAttribute('aria-pressed', String(ui.select));
  $('#fm-select').textContent = ui.select ? 'Selecting: tap cells' : 'Select cells';
  const bar = $('#fm-bar');
  bar.hidden = ui.selected.size === 0;
  if (!bar.hidden) {
    const fams = new Set([...ui.selected].map(k => famId(...k.split(',').map(Number))));
    $('#fm-count').textContent = `${ui.selected.size} ${ui.selected.size === 1 ? 'cell' : 'cells'} · ${fams.size} ${fams.size === 1 ? 'family' : 'families'}`;
    const scope = currentScope();
    $$('[data-scope]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.scope === scope)));
    $('#fm-scope-note').textContent = scope === 'family' ? 'Preferences apply to every question in each selected family (reversed cells counted once).' : `Preferences apply only to the ${ui.view === 'overall' ? 'four' : ui.view === 'pairs' ? 'missing-factor' : ui.view} questions of each selected cell.`;
  }
}

const currentScope = () => ui.scope || (ui.view === 'overall' ? 'family' : 'direction');

// ---------------------------------------------------------------- selection and bulk actions
function selectedFams() {
  return [...new Set([...ui.selected].map(k => famId(...k.split(',').map(Number))))];
}

function selectedRels() {
  const types = { overall: 'MDFG', multiplication: 'M', division: 'D', pairs: 'FG' }[ui.view];
  return [...ui.selected].flatMap(k => cellRels(...k.split(',').map(Number)).filter(rel => types.includes(rel[0])));
}

const snapshotState = () => structuredClone({ prefs: m().prefs, pool: m().pool, poolSeq: m().poolSeq, focus: m().focus, intro: m().intro });
function undoable(message, change) {
  const before = snapshotState();
  change();
  save();
  refresh();
  toast(message, { label: 'Undo', action: () => { Object.assign(m(), structuredClone(before)); save(); refresh(); } });
}

function bulk(action) {
  const fams = selectedFams();
  if (!fams.length) return;
  const scope = currentScope();
  const label = `${fams.length} ${fams.length === 1 ? 'family' : 'families'}`;
  const prefNames = { auto: 'auto', focus: 'focus', normal: 'normal', occasional: 'occasional', exclude: 'exclude' };
  if (action === 'pool-add') return undoable(`Added ${label} to the learning pool.`, () => poolAdd(m(), fams));
  if (action === 'pool-remove') return undoable(`Removed ${label} from the learning pool. History is kept.`, () => poolRemove(m(), fams));
  if (action === 'focus-add') return undoable(`Added ${label} to Focus Learning.`, () => {
    focusAdd(m(), fams);
    m().focus.size = Math.max(m().focus.size, m().focus.ids.length);
  });
  if (action === 'restore') return undoable(`Restored excluded questions in ${label}.`, () => (scope === 'family' ? restoreFams(m(), fams) : restoreRels(m(), selectedRels())));
  if (prefNames[action]) {
    const rels = selectedRels();
    return undoable(scope === 'family' ? `Set ${label} to ${PREFS[action]}.` : `Set ${rels.length} questions to ${PREFS[action]}.`, () => (scope === 'family' ? setFamPref(m(), fams, action) : setRelPref(m(), rels, action)));
  }
}

function toggleCell(r, c) {
  const k = key(r, c);
  if (ui.selected.has(k)) ui.selected.delete(k);
  else ui.selected.add(k);
}

// ---------------------------------------------------------------- detail sheet
function detail(r, c) {
  ui.current = [r, c];
  paint();
  const fam = famId(r, c);
  const t = today();
  const status = famStatus(m(), fam, t);
  const rels = famRels(fam);
  const stats = rels.map(rel => ({ rel, s: relStatus(m().rels[rel], rel[0], t) }));
  const attempted = stats.filter(x => x.s.attempts);
  const total = attempted.reduce((n, x) => n + x.s.attempts, 0);
  const correct = attempted.reduce((n, x) => n + x.s.correct, 0);
  const timed = attempted.filter(x => x.s.average !== null);
  const avgTime = timed.length ? timed.reduce((n, x) => n + x.s.average * x.s.attempts, 0) / timed.reduce((n, x) => n + x.s.attempts, 0) : null;
  const lastDate = attempted.map(x => x.s.last).filter(Boolean).sort().at(-1);
  const dues = attempted.map(x => x.s.dueDate).filter(Boolean).sort();
  const state = poolState(m(), fam, t);
  const famPref = m().prefs.fam[fam] || 'auto';
  const lv = (level, assessing) => `<span class="fm-chip lv-${level}">${LEVEL_NAMES[level]}${assessing && level !== 'none' ? ' · assessing' : ''}</span>`;
  const row = ({ rel, s }) => {
    const override = hasOverride(m(), rel);
    const pref = prefOf(m(), rel);
    return `<details class="fm-rel"><summary><span class="fm-q">${esc(relPrompt(rel))}</span>${lv(s.level, s.assessing)}<span class="fm-n">${s.attempts ? `${s.lifetimeAccuracy}% · ${seconds(s.average)} · ${s.attempts}×` : 'Not attempted'}</span>${pref !== 'auto' ? `<span class="fm-pref${override ? ' is-override' : ''}">${PREFS[pref]}${override ? ' ✎' : ''}</span>` : ''}</summary>
      <div class="fm-rel-body"><dl class="figures">
        <div><dt>Lifetime accuracy</dt><dd>${pct(s.lifetimeAccuracy)}</dd></div><div><dt>Recent accuracy</dt><dd>${pct(s.recentAccuracy)}</dd></div>
        <div><dt>Average time</dt><dd>${seconds(s.average)}</dd></div><div><dt>Recent median</dt><dd>${seconds(s.median)}</dd></div>
        <div><dt>Streak · best</dt><dd>${s.streak ?? 0} · ${s.best ?? 0}</dd></div><div><dt>Score</dt><dd>${s.score ?? '—'}</dd></div>
        <div><dt>Days · sessions</dt><dd>${s.days ?? 0} · ${s.sessions ?? 0}</dd></div><div><dt>Next revision</dt><dd>${s.dueDate ? relativeDate(s.dueDate, t) : s.attempts ? 'Not scheduled yet' : '—'}</dd></div></dl>
        ${s.attempts ? `<p class="muted">Accuracy ${Math.round(s.parts.accuracy * 100)} · speed ${Math.round(s.parts.speed * 100)} · consistency ${Math.round(s.parts.consistency * 100)} · retention ${Math.round(s.parts.retention * 100)} (each out of 100).${s.assisted ? ` ${s.assisted} assisted ${s.assisted === 1 ? 'answer does' : 'answers do'} not count as independent.` : ''}</p>` : ''}
        <label>Practice preference<select data-rel-pref="${rel}">${[['inherit', `Same as family (${PREFS[m().prefs.fam[fam] || 'auto']})`], ...Object.entries(PREFS)].map(([v, l]) => `<option value="${v}" ${(override ? m().prefs.rel[rel] : 'inherit') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></details>`;
  };
  const sheet = openSheet({
    title: `${r} × ${c} = ${r * c}`,
    subtitle: r === c ? 'Square number: one family, no reversed cell' : `Family: ${r} × ${c} and ${c} × ${r}`,
    onClose: () => { ui.current = null; paint(); },
    html: `<p class="fm-big">${status.level === 'none' ? 'Not attempted yet' : `Overall mastery: ${status.score}%`} ${lv(status.level, status.assessing)}</p>
      ${status.level !== 'none' ? `<p class="muted">Core relationships assessed: ${status.coverage[0]} of ${status.coverage[1]} (multiplication and division).${status.assessing ? ' Still assessing: too few independent attempts to be sure.' : ''}</p>` : ''}
      <h3 class="rg-title">Performance summary</h3>
      <dl class="figures"><div><dt>Total attempts</dt><dd>${total}</dd></div><div><dt>Correct answers</dt><dd>${correct}</dd></div><div><dt>Accuracy</dt><dd>${total ? pct(Math.round((100 * correct) / total)) : '—'}</dd></div>
        <div><dt>Average response</dt><dd>${seconds(avgTime)}</dd></div><div><dt>Best current streak</dt><dd>${Math.max(0, ...attempted.map(x => x.s.streak))}</dd></div><div><dt>Last practised</dt><dd>${lastDate ? relativeDate(localDate(Date.parse(lastDate)), t) : '—'}</dd></div>
        <div><dt>Next revision</dt><dd>${dues.length ? relativeDate(dues[0], t) : '—'}</dd></div><div><dt>Learning pool</dt><dd>${POOL_NAMES[state]}</dd></div></dl>
      <h3 class="rg-title">Insight</h3>${famInsights(m(), fam, t).map(x => `<p class="fm-insight">${esc(x)}</p>`).join('')}
      <h3 class="rg-title">Relationships</h3><div class="fm-rels">${stats.map(row).join('')}</div>
      <h3 class="rg-title">Actions</h3>
      <div class="fm-actions"><button type="button" class="primary" data-practise>Practise now</button>
        <button type="button" data-focus>${inFocus(m(), fam) ? 'Remove from Focus Learning' : 'Add to Focus Learning'}</button>
        ${state === 'notstarted' ? '<button type="button" data-pool-add>Add to learning pool</button>' : `${state === 'queued' ? '<button type="button" data-introduce>Introduce now</button>' : ''}<button type="button" data-pool-remove>Remove from learning pool</button>`}</div>
      <label class="fm-fam-pref">Practice preference for the whole family<select data-fam-pref>${Object.entries(PREFS).map(([v, l]) => `<option value="${v}" ${famPref === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="muted">Mastery comes from your answers; a preference only says how often you want to see a fact. ${famExcluded(m(), fam) ? 'This family is excluded from practice.' : ''}</p>`
  });
  const reopen = () => { sheet.close(); setTimeout(() => detail(r, c), 0); };
  const body = sheet.body;
  body.querySelector('[data-practise]').onclick = () => {
    const eligible = rels.filter(rel => !isExcluded(m(), rel));
    if (!eligible.length) return toast('Every question in this family is excluded. Restore it first.');
    sheet.close();
    startRelations(eligible, { title: `Practising ${famLabel(fam).split(' = ')[0]}`, onDone: () => { location.hash = 'mastery'; } });
  };
  body.querySelector('[data-focus]').onclick = () => {
    if (inFocus(m(), fam)) focusRemove(m(), [fam]);
    else {
      focusAdd(m(), [fam]);
      m().focus.size = Math.max(m().focus.size, m().focus.ids.length);
    }
    save();
    refresh();
    reopen();
  };
  body.querySelector('[data-pool-add]')?.addEventListener('click', () => { poolAdd(m(), [fam]); save(); refresh(); reopen(); });
  body.querySelector('[data-pool-remove]')?.addEventListener('click', () => { poolRemove(m(), [fam]); save(); refresh(); reopen(); });
  body.querySelector('[data-introduce]')?.addEventListener('click', () => { introduce(m(), fam, today()); save(); refresh(); reopen(); });
  body.querySelector('[data-fam-pref]').onchange = e => { setFamPref(m(), [fam], e.target.value); save(); refresh(); reopen(); };
  body.querySelectorAll('[data-rel-pref]').forEach(el => (el.onchange = () => { setRelPref(m(), [el.dataset.relPref], el.value); save(); refresh(); reopen(); }));
}

// ---------------------------------------------------------------- pool and exclusions
function poolPanel() {
  const t = today();
  const counts = { queued: 0, active: 0, revision: 0 };
  for (const fam of Object.keys(m().pool)) counts[poolState(m(), fam, t)]++;
  const list = excludedList(m());
  const queue = Object.entries(m().pool).filter(([, e]) => e.st === 'queued').sort((a, b) => a[1].seq - b[1].seq).slice(0, 12);
  return `<section class="panel" id="fm-pool"><h2>Learning pool</h2>
    <p class="muted">Smart Practice only teaches the families in your pool, introducing queued ones gradually. Removing a family keeps its history.</p>
    <p class="fm-pool-counts"><b>${counts.queued}</b> queued · <b>${counts.active}</b> active · <b>${counts.revision}</b> in revision</p>
    <form class="fm-range" id="range-form"><label>Table<input name="table" type="number" min="1" max="${MAX}" value="9" required></label><label>From<input name="from" type="number" min="1" max="${MAX}" value="11" required></label><label>To<input name="to" type="number" min="1" max="${MAX}" value="15" required></label>
      <button class="primary" type="submit" value="add">Add range</button><button type="submit" value="remove" class="quiet">Remove range</button></form>
    <p class="form-error" id="range-error" role="alert"></p>
    ${queue.length ? `<p class="muted">Next in the queue: ${queue.map(([fam]) => esc(famLabel(fam).split(' = ')[0])).join(', ')}${Object.values(m().pool).filter(e => e.st === 'queued').length > queue.length ? '…' : ''}</p>` : ''}
    <details class="fm-excluded"><summary>Excluded facts (${list.length})</summary>${list.length ? `<ul>${list.map(x => `<li><span>${esc(famLabel(x.fam).split(' = ')[0])} · ${x.whole ? 'whole family' : x.rels.map(r => esc(relPrompt(r))).join(', ')}</span><button type="button" data-restore="${x.fam}">Restore</button></li>`).join('')}</ul>` : '<p class="muted">Nothing is excluded.</p>'}</details></section>`;
}

function bindPool() {
  $('#range-form').onsubmit = e => {
    e.preventDefault();
    const form = e.target;
    const [table, from, to] = ['table', 'from', 'to'].map(n => Number(form.elements[n].value));
    const remove = e.submitter?.value === 'remove';
    const error = $('#range-error');
    if (![table, from, to].every(n => Number.isInteger(n) && n >= 1 && n <= MAX) || from > to) {
      error.textContent = `Use whole numbers from 1 to ${MAX}, with From no greater than To.`;
      return;
    }
    error.textContent = '';
    const fams = tableFamilies(table, from, to);
    undoable(`${remove ? 'Removed' : 'Added'} ${fams.length} ${fams.length === 1 ? 'family' : 'families'} (${table} × ${from}–${to}) ${remove ? 'from' : 'to'} the learning pool.`, () => (remove ? poolRemove(m(), fams) : poolAdd(m(), fams)));
  };
  $$('[data-restore]').forEach(el => (el.onclick = () => undoable('Restored.', () => restoreFams(m(), [el.dataset.restore]))));
}

// ---------------------------------------------------------------- page
function refresh() {
  // Rebuild the parts around the chart, leaving the chart (and its scroll position) in place.
  $('#fm-overview').innerHTML = overview();
  $('#fm-sug').innerHTML = suggestionCards();
  $('#fm-poolbox').innerHTML = poolPanel();
  bindSuggestions();
  bindPool();
  paint();
}

function bindSuggestions() {
  $$('.suggestion').forEach(el => {
    const sug = suggestions(m(), today())[Number(el.dataset.sug)];
    if (!sug) return;
    el.querySelector('[data-dismiss]').onclick = () => { m().dismissed[sug.key] = today(); save(); refresh(); };
    el.querySelectorAll('[data-act]').forEach(b => (b.onclick = () => {
      const a = sug.actions[Number(b.dataset.act)];
      if (a.act === 'focus') { focusAdd(m(), [a.fam]); m().focus.size = Math.max(m().focus.size, m().focus.ids.length); }
      if (a.act === 'unfocus') focusRemove(m(), [a.fam]);
      if (a.act === 'occasional') setFamPref(m(), [a.fam], 'occasional');
      if (a.act === 'pause-new') m().settings.smart = { ...(m().settings.smart || {}), newPerDay: 0 };
      m().dismissed[sug.key] = today();
      save();
      refresh();
    }));
  });
}

export function factMastery() {
  app.innerHTML = `<a class="back" href="#home">Home</a>
    ${heading('FACT MASTERY', 'Your fact repository.', 'Every multiplication fact from 1 × 1 to 20 × 20, with its division and missing-factor relationships.')}
    <div id="fm-overview"></div><div id="fm-sug"></div>
    <section class="panel fm-controls">
      <div class="fm-seg" role="group" aria-label="Chart view">${VIEWS.map(([v, l]) => `<button type="button" data-view="${v}" aria-pressed="false">${l}</button>`).join('')}</div>
      <p class="muted" id="fm-note"></p>
      <div class="fm-tools"><label>Filter<select id="fm-filter">${FILTERS.map(([v, l]) => `<option value="${v}" ${ui.filter === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <button type="button" id="fm-select" aria-pressed="false">Select cells</button><button type="button" id="fm-all">Select visible</button><button type="button" id="fm-clear" class="quiet">Clear</button></div>
      <ul class="fm-legend" aria-label="Colour legend">${LEVELS.map(l => `<li><span class="fm-swatch lv-${l}"><b aria-hidden="true">${MARKS[l] || '·'}</b></span>${LEVEL_NAMES[l]}${l === 'none' ? ' (never attempted)' : l === 'weak' ? ' (often wrong)' : l === 'developing' ? ' (inconsistent or slow)' : l === 'familiar' ? ' (usually right)' : ' (reliable over days)'}</li>`).join('')}<li><span class="fm-swatch lv-none"><b aria-hidden="true">?</b></span>Still assessing</li></ul>
    </section>
    ${chartMarkup()}
    <div id="fm-poolbox"></div>
    <div class="fm-bar" id="fm-bar" hidden>
      <div class="fm-bar-top"><strong id="fm-count"></strong>
        <span class="fm-scope" role="group" aria-label="Apply preferences to"><button type="button" data-scope="family">Whole families</button><button type="button" data-scope="direction">Only these questions</button></span></div>
      <p class="muted" id="fm-scope-note"></p>
      <div class="fm-bar-actions">
        <button type="button" data-bulk="pool-add">Add to pool</button><button type="button" data-bulk="pool-remove">Remove from pool</button><button type="button" data-bulk="focus-add">Add to Focus</button>
        <button type="button" data-bulk="auto">Automatic</button><button type="button" data-bulk="focus">Focus</button><button type="button" data-bulk="normal">Normal</button><button type="button" data-bulk="occasional">Occasional</button><button type="button" data-bulk="exclude">Exclude</button><button type="button" data-bulk="restore">Restore</button>
        <button type="button" class="quiet" id="fm-bar-clear">Clear selection</button></div>
    </div>`;
  const scroll = $('#fm-scroll');
  // Views and filters recolour in place.
  $$('[data-view]').forEach(el => (el.onclick = () => { ui.view = el.dataset.view; ui.scope = null; paint(); }));
  $('#fm-filter').onchange = e => { ui.filter = e.target.value; paint(); };
  $('#fm-select').onclick = () => { ui.select = !ui.select; paint(); };
  $('#fm-clear').onclick = $('#fm-bar-clear').onclick = () => { ui.selected.clear(); paint(); };
  $('#fm-all').onclick = () => {
    ui.select = true;
    $$('.fm-cell').forEach(el => {
      const r = Number(el.dataset.r);
      const c = Number(el.dataset.c);
      if (matches(r, c, cellState(r, c))) ui.selected.add(key(r, c));
    });
    paint();
  };
  $$('[data-scope]').forEach(el => (el.onclick = () => { ui.scope = el.dataset.scope; paint(); }));
  $$('[data-bulk]').forEach(el => (el.onclick = () => bulk(el.dataset.bulk)));
  scroll.addEventListener('click', e => {
    const cell = e.target.closest('.fm-cell');
    const head = e.target.closest('.fm-head');
    if (cell) {
      const r = Number(cell.dataset.r);
      const c = Number(cell.dataset.c);
      if (ui.select) { toggleCell(r, c); ui.current = [r, c]; paint(); } else detail(r, c);
    } else if (head) {
      // A header selects its whole row (a times table) or column.
      ui.select = true;
      const n = Number(head.dataset.row || head.dataset.col);
      const cells = Array.from({ length: MAX }, (_, i) => (head.dataset.row ? key(n, i + 1) : key(i + 1, n)));
      const all = cells.every(k => ui.selected.has(k));
      cells.forEach(k => (all ? ui.selected.delete(k) : ui.selected.add(k)));
      paint();
    }
  });
  // Arrow keys move between cells.
  scroll.addEventListener('keydown', e => {
    const cell = e.target.closest('.fm-cell');
    const step = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
    if (!cell || !step) return;
    e.preventDefault();
    const r = Math.min(MAX, Math.max(1, Number(cell.dataset.r) + step[0]));
    const c = Math.min(MAX, Math.max(1, Number(cell.dataset.c) + step[1]));
    focusCell(r, c);
  });
  scroll.addEventListener('focusin', e => {
    const cell = e.target.closest('.fm-cell');
    if (cell) rove(cell);
  });
  focusCellTab();
  refresh();
}

function rove(cell) {
  $$('.fm-cell[tabindex="0"]').forEach(el => (el.tabIndex = -1));
  cell.tabIndex = 0;
}
function focusCell(r, c) {
  const el = document.querySelector(`.fm-cell[data-r="${r}"][data-c="${c}"]`);
  el.focus();
}
function focusCellTab() {
  const first = document.querySelector('.fm-cell[data-r="1"][data-c="1"]');
  if (first) first.tabIndex = 0;
}
