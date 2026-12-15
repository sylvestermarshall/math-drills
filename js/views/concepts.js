// Conceptual Learning: topic pages, lessons, the question screen, progress and summaries.
// This file knows nothing about any particular topic; everything shown comes from the content files.
import { data, save } from '../storage.js';
import { app, $, $$, esc, heading } from '../ui.js';
import { loadTopics } from '../concepts/content.js';
import { CONCEPT_CONFIG as C, LEVEL_NAMES, DIFFICULTY_NAMES, TYPE_NAMES, angleName } from '../concepts/config.js';
import { topicState, topicSummary, conceptStatus, recommendNext, weakRows, markLesson, nextRevisionText, introduced, recOf } from '../concepts/progress.js';
import { startSession, advance, submitAnswer, finishSession, beginQuestions, repairSession, scopePool } from '../concepts/session.js';
import { localDate } from '../mastery/model.js';

const t = s => esc(s ?? '');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const lengthLabel = n => (n === 0 ? 'Continuous' : String(n));

// ---------- loading ----------

let pending = null;
const topics = () => {
  if (!pending) {
    pending = loadTopics().then(r => {
      if (!r.topics.length) pending = null;   // try again next time, for example after being offline
      return r;
    });
  }
  return pending;
};
let nav = 0;
let keys = null;

// ---------- keyboard ----------

document.addEventListener('keydown', e => {
  if (!keys || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  const el = document.activeElement;
  const tag = el?.tagName;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
  if (e.key === 'Escape') {
    if (keys.escape) { e.preventDefault(); keys.escape(); }
  } else if (/^[0-9]$/.test(e.key) && keys.pick) {
    if (e.repeat) return;
    if (keys.pick(e.key === '0' ? 9 : Number(e.key) - 1)) e.preventDefault();
  } else if (e.key === 'Enter' && keys.enter) {
    // A focused ordinary button or link keeps its own Enter behaviour.
    if (e.repeat || ((tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') && !el.classList.contains('cl-opt'))) return;
    if (keys.enter()) e.preventDefault();
  }
});

// ---------- small pieces ----------

const lv = level => `<span class="cl-lv cl-lv-${level}">${LEVEL_NAMES[level]}</span>`;
const bar = (done, total) => `<div class="fl-bar" role="img" aria-label="${done} of ${total}"><span style="width:${total ? Math.round((done / total) * 100) : 0}%"></span></div>`;
const list = (items, tag = 'ul') => (items?.length ? `<${tag}>${items.map(i => `<li class="cl-t">${t(i)}</li>`).join('')}</${tag}>` : '');

function lessonMarkup(topic, k) {
  const l = k.lesson || {};
  const mod = topic.moduleById.get(k.moduleId);
  const empty = !l.introduction && !l.principle && !l.steps?.length && !l.examples?.length && !l.misconceptions?.length && !l.takeaway;
  return `<article class="cl-lesson"><span class="eyebrow">LESSON · ${t(mod?.title)}</span><h2>${t(k.title)}</h2>
    ${empty ? '<p class="muted">This concept has no lesson yet. You can still practise it.</p>' : ''}
    ${l.introduction ? `<p class="cl-t cl-lead">${t(l.introduction)}</p>` : ''}
    ${l.principle ? `<div class="cl-principle"><b>Key principle</b><p class="cl-t">${t(l.principle)}</p></div>` : ''}
    ${l.steps?.length ? `<h3>Method</h3>${list(l.steps, 'ol')}` : ''}
    ${(l.examples || []).map(e => `<section class="cl-example"><span class="eyebrow">WORKED EXAMPLE</span>${e.title ? `<h3>${t(e.title)}</h3>` : ''}
      ${e.problem ? `<p class="cl-t cl-problem">${t(e.problem)}</p>` : ''}${list(e.steps, 'ol')}
      ${e.answer ? `<p class="cl-t cl-answer">${t(e.answer)}</p>` : ''}${e.explanation ? `<p class="cl-t muted">${t(e.explanation)}</p>` : ''}</section>`).join('')}
    ${l.misconceptions?.length ? `<h3>Common misconceptions</h3>${list(l.misconceptions)}` : ''}
    ${l.takeaway ? `<div class="cl-takeaway"><b>Key takeaway</b><p class="cl-t">${t(l.takeaway)}</p></div>` : ''}</article>`;
}

function optionMarkup(q, id, i, fb) {
  const o = q.options.find(x => x.id === id);
  const right = q.correctOptionIds.includes(id);
  const picked = fb?.selected.includes(id);
  let state = '';
  let label = '';
  if (fb) {
    if (picked && right) { state = 'is-right'; label = 'Your answer — correct'; }
    else if (picked) { state = 'is-wrong'; label = 'Your answer — incorrect'; }
    else if (right) { state = 'is-missed'; label = q.type === 'multiple_choice' ? 'Correct — you missed this' : 'Correct answer'; }
  }
  const note = fb && (picked || right) && o.feedback ? `<span class="cl-fb cl-t">${t(o.feedback)}</span>` : '';
  return `<button type="button" class="cl-opt ${state}" data-opt="${t(id)}" ${fb ? 'disabled' : `aria-pressed="false"`}>
    <kbd aria-hidden="true">${i < 9 ? i + 1 : 0}</kbd><span class="cl-mark" aria-hidden="true"></span>
    <span class="cl-body"><span class="cl-t">${t(o.text)}</span>${label ? `<small class="cl-tag">${label}</small>` : ''}${note}</span></button>`;
}

// ---------- entry ----------

export async function learnPage(parts = []) {
  const token = ++nav;
  keys = null;
  if (!pending) app.innerHTML = '<p class="muted">Loading…</p>';
  const res = await topics();
  if (token !== nav) return;
  let [tid, view, id] = parts;
  const usable = res.topics.filter(x => x.info);
  if (tid === 'quick') {
    const pick = usable.find(x => x.entry.id === data.concepts.lastTopic) || usable[0];
    if (!pick) return topicList(res);
    const ctx = context(pick);
    const unfinished = ctx.ts.session;
    if (unfinished) return go(`${ctx.base}/session`);
    return begin(ctx, { mode: 'quick' }) ? go(ctx.base) : undefined;
  }
  if (!tid && res.topics.length === 1 && usable.length === 1) tid = usable[0].entry.id;
  const entry = res.topics.find(x => x.entry.id === tid);
  if (!entry) return topicList(res);
  if (!entry.info) return brokenTopic(entry);
  const ctx = context(entry);
  const pages = { module: modulePage, concept: conceptPage, lesson: lessonPage, progress: progressPage, custom: customPage, session: sessionPage, summary: summaryPage, mistakes: mistakesPage };
  (pages[view] || overview)(ctx, id, res);
  window.scrollTo(0, 0);
}

export function leaveLearn() {
  nav++;
  keys = null;
}

function context(entry) {
  const ts = topicState(data.concepts, entry.entry.id);
  data.concepts.lastTopic = entry.entry.id;
  return { entry, topic: entry.info, ts, id: entry.entry.id, base: `#learn/${entry.entry.id}`, multi: false };
}

function go(hash, message) {
  if (location.hash === hash) {
    learnPage(hash.slice(1).split('/').slice(1));
    return message;
  }
  location.hash = hash;
  return message;
}

// Starts a session and opens it. Returns an explanation when it cannot start.
function begin(ctx, opts) {
  const old = ctx.ts.session;
  const r = startSession(ctx.topic, ctx.ts, { length: ctx.ts.settings.length, ...opts });
  if (r.error) {
    const msg = {
      'none-introduced': 'Nothing to practise yet. Start with the first lesson in Guided Learning.',
      'no-weak': 'No weak concepts right now. Nice work.',
      empty: 'No questions match those choices.'
    }[r.error];
    return { error: r.error, msg };
  }
  if (old) finishSession(ctx.topic, ctx.ts, old);
  ctx.ts.session = r.session;
  save();
  location.hash = `${ctx.base}/session`;
  return null;
}

const flash = (msg, where = '#cl-msg') => { const el = $(where); if (el) el.textContent = msg || ''; };

// ---------- topic list, broken topics ----------

function topicList(res) {
  app.innerHTML = `${heading('CONCEPTUAL LEARNING', 'Understand the reasoning.', 'Short lessons and questions that explain why the mathematics works.')}
    ${res.errors.length ? `<section class="panel"><p class="form-error">${res.errors.map(t).join('<br>')}</p></section>` : ''}
    <div class="home-tools">${res.topics.map(x => {
      const ctx = x.info && context(x);
      const sum = ctx && topicSummary(ctx.ts, ctx.topic).counts;
      return x.info
        ? `<a class="tool-card" href="#learn/${t(x.entry.id)}"><span class="eyebrow">${t(x.entry.shortTitle)}</span><h2>${t(x.entry.title)}</h2><p class="muted">${t(x.entry.description)}</p><span class="text-link">${sum.introduced ? `${sum.introduced} of ${sum.total} concepts started` : 'Start learning'}</span></a>`
        : `<article class="tool-card"><span class="eyebrow">${t(x.entry.shortTitle)}</span><h2>${t(x.entry.title)}</h2><p class="form-error">This topic could not be loaded.</p></article>`;
    }).join('')}</div>
    ${!res.topics.length ? '<section class="panel empty"><p>No topics are available.</p><p class="muted">Check that the content folder is available, then reload.</p></section>' : ''}`;
}

function brokenTopic(x) {
  app.innerHTML = `<a class="back" href="#learn">Conceptual Learning</a>${heading('CONCEPTUAL LEARNING', t(x.entry.title), 'This topic’s content file has problems, so it is switched off. The rest of the app is unaffected.')}
    <section class="panel"><h2>What to fix</h2><ul class="cl-errors">${x.errors.slice(0, 40).map(e => `<li>${t(e)}</li>`).join('')}</ul>${x.errors.length > 40 ? `<p class="muted">…and ${x.errors.length - 40} more.</p>` : ''}</section>`;
}

// ---------- overview ----------

function moduleStatus(rows) {
  const n = rows.length;
  const c = l => rows.filter(r => r.level === l).length;
  if (!rows.some(r => introduced(r.r))) return 'Not started';
  if (c('revision')) return 'Needs revision';
  if (c('mastered') === n) return 'Mastered';
  if (c('mastered') + c('familiar') === n) return 'Familiar';
  return 'In progress';
}

function overview(ctx, _id, res) {
  const { topic, ts, base } = ctx;
  const today = localDate();
  const { counts, rows } = topicSummary(ts, topic, today);
  const next = recommendNext(ts, topic);
  const s = ts.session;
  const weak = weakRows(rows);
  const started = counts.introduced > 0;
  app.innerHTML = `${res.topics.filter(x => x.info).length > 1 ? '<a class="back" href="#learn">All topics</a>' : ''}
    ${heading(`CONCEPTUAL LEARNING · ${t(topic.shortTitle)}`, t(topic.title), t(topic.description))}
    ${s ? `<section class="resume-card"><div><span class="eyebrow">UNFINISHED SESSION</span><h2>Resume ${s.mode === 'guided' ? 'Guided Learning' : s.mode === 'quick' ? 'Quick Practice' : 'Custom Practice'}</h2><p class="muted">${plural(s.asked, 'question')} answered${s.limit ? ` of ${s.limit}` : ''}. Everything answered so far is saved.</p></div><div class="actions"><a class="button primary" href="${base}/session">Resume</a><button id="finish-old" type="button">Finish and see summary</button></div></section>` : ''}
    <section class="panel cl-actions"><div class="cl-actions-grid">
      <div><button class="primary wide" id="guided">${started ? 'Continue learning' : 'Start learning'}</button><p class="muted">${next ? `${started ? 'Next' : 'First'}: ${t(next.title)}` : 'You have worked through every concept. Quick practice keeps them fresh.'}</p></div>
      <div><button class="wide" id="quick">Quick practice</button><p class="muted">${counts.due ? `${plural(counts.due, 'concept')} due for revision.` : started ? 'A few questions from what you have met.' : 'Opens once you have met a concept.'}</p></div>
      <div><button class="wide" id="weak">Review weak concepts</button><p class="muted">${weak.length ? `${plural(weak.length, 'concept')} to strengthen.` : 'Nothing weak right now.'}</p></div>
    </div>
    <div class="cl-length"><span class="muted">Questions per session</span><div class="cl-chips" role="group" aria-label="Questions per session">${C.lengths.map(n => `<button type="button" data-len="${n}" aria-pressed="${ts.settings.length === n}">${lengthLabel(n)}</button>`).join('')}</div></div>
    <p class="form-error" id="cl-msg" role="alert"></p></section>
    <div class="cl-stats">
      <div><strong>${counts.introduced}<small> / ${counts.total}</small></strong><span>Introduced</span></div>
      <div><strong>${counts.familiar}</strong><span>Familiar</span></div>
      <div><strong>${counts.mastered}</strong><span>Mastered</span></div>
      <div><strong>${counts.revision}</strong><span>Need revision</span></div>
      <div><strong>${counts.accuracy === null ? '—' : `${counts.accuracy}%`}</strong><span>Accuracy</span></div>
    </div>
    <div class="section-title"><h2>Modules</h2><span class="cl-links"><a class="text-link" href="${base}/custom">Custom practice</a><a class="text-link" href="${base}/progress">All concepts</a></span></div>
    <div class="cl-modules">${topic.modules.map((m, i) => {
      const mr = rows.filter(r => r.concept.moduleId === m.id);
      const solid = mr.filter(r => r.level === 'familiar' || r.level === 'mastered').length;
      return `<a class="cl-module" href="${base}/module/${encodeURIComponent(m.id)}"><span class="cl-num">${i + 1}</span><div><h3>${t(m.title)}</h3><p class="muted cl-t">${t(m.description)}</p>${bar(solid, mr.length)}<small>${plural(mr.length, 'concept')} · ${solid} familiar or better · ${moduleStatus(mr)}</small></div></a>`;
    }).join('')}</div>`;
  keys = { enter: () => { $('#guided')?.click(); return true; } };
  $('#finish-old')?.addEventListener('click', () => {
    finishSession(topic, ts, ts.session);
    save();
    go(`${base}/summary`);
  });
  $$('[data-len]').forEach(b => (b.onclick = () => {
    ts.settings.length = Number(b.dataset.len);
    save();
    $$('[data-len]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  }));
  const run = opts => { const r = begin(ctx, opts); if (r) flash(r.msg); };
  $('#guided').onclick = () => run({ mode: 'guided' });
  $('#quick').onclick = () => run({ mode: 'quick' });
  $('#weak').onclick = () => run({ mode: 'quick', weakOnly: true });
}

// ---------- modules and concepts ----------

function conceptRow(ctx, k, today) {
  const st = conceptStatus(ctx.ts, ctx.topic, k.id, today);
  const nq = (ctx.topic.byConcept.get(k.id) || []).length;
  return `<a class="cl-row" href="${ctx.base}/concept/${encodeURIComponent(k.id)}"><span class="cl-num">${k.order}</span><span><b>${t(k.title)}</b><small class="cl-t muted">${t(k.description)}</small></span><span class="cl-row-end">${lv(st.level)}${st.due && st.level !== 'revision' ? '<small>Due</small>' : ''}<small>${plural(nq, 'question')}</small></span></a>`;
}

function modulePage(ctx, id) {
  const m = ctx.topic.moduleById.get(id);
  if (!m) return go(ctx.base);
  const today = localDate();
  const cs = ctx.topic.byModule.get(id);
  app.innerHTML = `<a class="back" href="${ctx.base}">${t(ctx.topic.shortTitle)}</a>${heading(`MODULE ${ctx.topic.modules.indexOf(m) + 1}`, t(m.title), t(m.description))}
    <div class="actions cl-gap"><button class="primary" id="mod-practice">Practise this module</button></div><p class="form-error" id="cl-msg" role="alert"></p>
    <div class="cl-list">${cs.map(k => conceptRow(ctx, k, today)).join('') || '<p class="muted">No concepts in this module yet.</p>'}</div>`;
  $('#mod-practice').onclick = () => { const r = begin(ctx, { mode: 'custom', scope: { conceptIds: cs.map(k => k.id) } }); if (r) flash(r.msg); };
}

function conceptPage(ctx, id) {
  const { topic, ts, base } = ctx;
  const k = topic.conceptById.get(id);
  if (!k) return go(base);
  const today = localDate();
  const st = conceptStatus(ts, topic, id, today);
  const r = st.r;
  const qs = topic.byConcept.get(id) || [];
  const angles = topic.angles.get(id) || [];
  const mistakes = qs.filter(q => ts.questions[q.id]?.w).length;
  const mod = topic.moduleById.get(k.moduleId);
  const pre = k.prerequisites.map(p => topic.conceptById.get(p)).filter(Boolean);
  const rows = angles.map(a => {
    const [n, c] = r?.an?.[a] || [0, 0];
    return `<div class="cl-angle"><span><b>${t(angleName(a))}</b><small class="muted">${plural(qs.filter(q => q.angle === a).length, 'question')}</small></span><span class="muted">${n ? `${c} of ${n} correct` : 'Not tried yet'}</span><button type="button" data-angle="${t(a)}">Practise</button></div>`;
  }).join('');
  app.innerHTML = `<a class="back" href="${base}/module/${encodeURIComponent(k.moduleId)}">${t(mod?.title)}</a>${heading(`CONCEPT · ${t(DIFFICULTY_NAMES[k.difficulty]).toUpperCase()}`, t(k.title), t(k.description))}
    <p>${lv(st.level)} ${st.due ? '<span class="badge">Due for revision</span>' : ''}</p>
    ${pre.length ? `<p class="muted">Helpful first: ${pre.map(p => `<a class="text-link" href="${base}/concept/${encodeURIComponent(p.id)}">${t(p.title)}</a>`).join(', ')}. Nothing is locked.</p>` : ''}
    <div class="actions cl-gap"><a class="button primary" href="${base}/lesson/${encodeURIComponent(id)}">Read the lesson</a><button id="cp-practice" ${qs.length ? '' : 'disabled'}>Practise this concept</button>${mistakes ? `<a class="button" href="${base}/mistakes/${encodeURIComponent(id)}">Review ${plural(mistakes, 'mistake')}</a>` : ''}</div>
    <p class="form-error" id="cl-msg" role="alert"></p>
    <section class="panel"><h2>Your performance</h2><dl class="figures">
      <div><dt>Attempts</dt><dd>${r?.n || 0}</dd></div>
      <div><dt>Correct</dt><dd>${r?.n ? `${r.c} (${Math.round((r.c / r.n) * 100)}%)` : '—'}</dd></div>
      <div><dt>Recent accuracy</dt><dd>${st.recent === null ? '—' : `${Math.round(st.recent * 100)}%`}</dd></div>
      <div><dt>Angles correct</dt><dd>${r ? r.ao.filter(a => angles.includes(a)).length : 0} of ${angles.length}</dd></div>
      <div><dt>Practice days</dt><dd>${r?.days.length || 0}</dd></div>
      <div><dt>Streak</dt><dd>${r?.streak || 0}</dd></div>
      <div><dt>Last practised</dt><dd>${r?.last || '—'}</dd></div>
      <div><dt>Next revision</dt><dd>${nextRevisionText(r, today) || '—'}</dd></div>
      <div><dt>Lesson</dt><dd>${r?.lv ? 'Read' : r?.sk ? 'Skipped' : 'Not read'}</dd></div>
    </dl></section>
    ${angles.length ? `<section class="panel"><h2>Question angles</h2><p class="muted">The same idea, asked from different directions. Understanding means handling all of them.</p><div class="cl-angles">${rows}</div></section>` : ''}`;
  $('#cp-practice').onclick = () => { const x = begin(ctx, { mode: 'custom', scope: { conceptIds: [id] } }); if (x) flash(x.msg); };
  $$('[data-angle]').forEach(b => (b.onclick = () => { const x = begin(ctx, { mode: 'custom', scope: { conceptIds: [id], angles: [b.dataset.angle] } }); if (x) flash(x.msg); }));
}

function lessonPage(ctx, id) {
  const k = ctx.topic.conceptById.get(id);
  if (!k) return go(ctx.base);
  markLesson(ctx.ts, id);
  save();
  const has = (ctx.topic.byConcept.get(id) || []).length;
  app.innerHTML = `<a class="back" href="${ctx.base}/concept/${encodeURIComponent(id)}">${t(k.title)}</a>
    <section class="panel">${lessonMarkup(ctx.topic, k)}</section>
    <div class="actions cl-gap">${has ? '<button class="primary" id="ls-start">Start practice <kbd>Enter</kbd></button>' : ''}<a class="button" href="${ctx.base}/concept/${encodeURIComponent(id)}">Back to concept</a></div><p class="form-error" id="cl-msg" role="alert"></p>`;
  $('#ls-start')?.addEventListener('click', () => { const r = begin(ctx, { mode: 'custom', scope: { conceptIds: [id] } }); if (r) flash(r.msg); });
  keys = { enter: () => { $('#ls-start')?.click(); return Boolean($('#ls-start')); }, escape: () => go(`${ctx.base}/concept/${encodeURIComponent(id)}`) };
}

// ---------- progress and mistakes ----------

function progressPage(ctx) {
  const { topic, ts, base } = ctx;
  const today = localDate();
  const { counts, rows } = topicSummary(ts, topic, today);
  const filters = ['all', 'unstarted', 'learning', 'developing', 'familiar', 'mastered', 'revision'];
  let filter = 'all';
  const next = recommendNext(ts, topic);
  const weak = weakRows(rows).slice(0, 3);
  const draw = () => {
    const shown = rows.filter(r => filter === 'all' || r.level === filter);
    $('#pg-list').innerHTML = shown.map(r => `<div class="cl-row"><a class="cl-row-main" href="${base}/concept/${encodeURIComponent(r.concept.id)}"><span class="cl-num">${topic.modules.findIndex(m => m.id === r.concept.moduleId) + 1}.${r.concept.order}</span><span><b>${t(r.concept.title)}</b><small class="muted">${r.r?.n ? `${r.r.c} of ${r.r.n} correct` : 'No attempts yet'}</small></span></a><span class="cl-row-end">${lv(r.level)}<span class="cl-row-links"><a class="text-link" href="${base}/lesson/${encodeURIComponent(r.concept.id)}">Lesson</a><button type="button" class="cl-lnk" data-prac="${t(r.concept.id)}">Practise</button></span></span></div>`).join('') || '<p class="muted">No concepts at this level.</p>';
    $$('[data-prac]').forEach(b => (b.onclick = () => { const x = begin(ctx, { mode: 'custom', scope: { conceptIds: [b.dataset.prac] } }); if (x) flash(x.msg); }));
    $$('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === filter)));
  };
  app.innerHTML = `<a class="back" href="${base}">${t(topic.shortTitle)}</a>${heading('PROGRESS', 'Concept by concept', 'Understanding is measured per concept, not per question. Kept separate from multiplication Fact Mastery.')}
    <div class="cl-stats">
      <div><strong>${counts.total}</strong><span>Concepts</span></div><div><strong>${counts.introduced}</strong><span>Introduced</span></div>
      <div><strong>${counts.familiar}</strong><span>Familiar</span></div><div><strong>${counts.mastered}</strong><span>Mastered</span></div>
      <div><strong>${counts.revision}</strong><span>Need revision</span></div></div>
    <p class="muted">${plural(counts.attempted, 'answer')} across ${plural(counts.uniqueQuestions, 'different question')} · ${counts.accuracy === null ? 'no accuracy yet' : `${counts.accuracy}% accuracy`}</p>
    <div class="cl-two"><section class="panel"><span class="eyebrow">RECOMMENDED NEXT</span>${next ? `<h3>${t(next.title)}</h3><p class="muted cl-t">${t(next.description)}</p><a class="button" href="${base}/lesson/${encodeURIComponent(next.id)}">Read the lesson</a>` : '<p class="muted">Every concept has been through Guided Learning.</p>'}</section>
    <section class="panel"><span class="eyebrow">WEAKEST CONCEPTS</span>${weak.length ? weak.map(w => `<p><a class="text-link" href="${base}/concept/${encodeURIComponent(w.concept.id)}">${t(w.concept.title)}</a> ${lv(w.level)}</p>`).join('') : '<p class="muted">None yet.</p>'}</section></div>
    <div class="cl-chips cl-filters" role="group" aria-label="Filter concepts">${filters.map(f => `<button type="button" data-f="${f}" aria-pressed="${f === 'all'}">${f === 'all' ? 'All' : LEVEL_NAMES[f]} <small>${f === 'all' ? counts.total : counts[f]}</small></button>`).join('')}</div>
    <p class="form-error" id="cl-msg" role="alert"></p><div class="cl-list" id="pg-list"></div>`;
  $$('[data-f]').forEach(b => (b.onclick = () => { filter = b.dataset.f; draw(); }));
  draw();
}

function mistakesPage(ctx, cid) {
  const { topic, ts, base } = ctx;
  const k = cid && topic.conceptById.get(cid);
  const wrong = topic.questions.filter(q => ts.questions[q.id]?.w && (!k || q.conceptId === k.id)).sort((a, b) => (ts.questions[b.id].ts || 0) - (ts.questions[a.id].ts || 0));
  app.innerHTML = `<a class="back" href="${k ? `${base}/concept/${encodeURIComponent(k.id)}` : base}">${t(k ? k.title : topic.shortTitle)}</a>${heading('REVIEW', 'Previous mistakes', k ? t(k.title) : 'Questions you have answered incorrectly at least once.')}
    ${wrong.length ? `<div class="actions cl-gap"><button class="primary" id="mk-practice">Practise these ${wrong.length}</button></div><p class="form-error" id="cl-msg" role="alert"></p>` : '<section class="panel empty"><p>No mistakes recorded.</p></section>'}
    <div class="cl-list">${wrong.map(q => {
      const rec = ts.questions[q.id];
      return `<article class="panel cl-mistake"><span class="eyebrow">${t(topic.conceptById.get(q.conceptId).title).toUpperCase()} · ${t(angleName(q.angle)).toUpperCase()}</span><p class="cl-t"><b>${t(q.prompt)}</b></p>
        <p>Correct: ${q.correctOptionIds.map(i => `<span class="badge">${t(q.options.find(o => o.id === i)?.text)}</span>`).join(' ')}</p>
        <p class="cl-t muted">${t(q.explanation)}</p><small class="muted">Wrong ${plural(rec.w, 'time')} of ${rec.n}${rec.ok ? ' · last answer correct' : ''}</small></article>`;
    }).join('')}</div>`;
  $('#mk-practice')?.addEventListener('click', () => { const r = begin(ctx, { mode: 'custom', scope: { qids: wrong.map(q => q.id) }, length: wrong.length }); if (r) flash(r.msg); });
}

// ---------- custom practice ----------

function customPage(ctx) {
  const { topic, ts, base } = ctx;
  const cfg = (ts.settings.custom = { conceptIds: [], difficulties: [], types: [], filter: 'all', length: C.defaultLength, ...(ts.settings.custom || {}) });
  const types = ['yes_no', 'single_choice', 'multiple_choice'];
  const scope = () => ({ conceptIds: cfg.conceptIds, difficulties: cfg.difficulties.map(Number), types: cfg.types, filter: cfg.filter });
  const lengths = [...C.lengths, 'all'];
  app.innerHTML = `<a class="back" href="${base}">${t(topic.shortTitle)}</a>${heading('CUSTOM PRACTICE', 'Choose your own questions', 'Leave a group empty to include everything in it.')}
    <form id="cu" class="panel" novalidate>
      <fieldset><legend>Modules and concepts</legend>${topic.modules.map(m => `<div class="cl-pick"><button type="button" class="cl-lnk" data-mod="${t(m.id)}">${t(m.title)}</button>${(topic.byModule.get(m.id) || []).map(k => `<label class="check"><input type="checkbox" name="concept" value="${t(k.id)}" ${cfg.conceptIds.includes(k.id) ? 'checked' : ''}> <span>${t(k.title)}</span></label>`).join('')}</div>`).join('')}</fieldset>
      <fieldset><legend>Difficulty</legend><div class="cl-chips">${[1, 2, 3, 4, 5].map(d => `<label class="cl-chip"><input type="checkbox" name="difficulty" value="${d}" ${cfg.difficulties.map(Number).includes(d) ? 'checked' : ''}><span>${d} · ${DIFFICULTY_NAMES[d]}</span></label>`).join('')}</div></fieldset>
      <fieldset><legend>Question type</legend><div class="cl-chips">${types.map(x => `<label class="cl-chip"><input type="checkbox" name="type" value="${x}" ${cfg.types.includes(x) ? 'checked' : ''}><span>${TYPE_NAMES[x]}</span></label>`).join('')}</div></fieldset>
      <div class="form-grid"><label>Questions to include<select name="filter">${[['all', 'Mixed: all questions'], ['attempted', 'Previously attempted only'], ['incorrect', 'Previously incorrect only'], ['unattempted', 'Not yet attempted']].map(([v, l]) => `<option value="${v}" ${cfg.filter === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Number of questions<select name="length">${lengths.map(n => `<option value="${n}" ${String(cfg.length) === String(n) ? 'selected' : ''}>${n === 'all' ? 'All matching' : n === 0 ? 'Continuous' : n}</option>`).join('')}</select></label></div>
      <p class="muted" id="cu-count"></p><div class="actions"><button class="primary" type="submit" id="cu-go">Start practice</button></div><p class="form-error" id="cl-msg" role="alert"></p>
    </form>`;
  const form = $('#cu');
  const read = () => {
    const v = new FormData(form);
    cfg.conceptIds = v.getAll('concept');
    cfg.difficulties = v.getAll('difficulty').map(Number);
    cfg.types = v.getAll('type');
    cfg.filter = v.get('filter');
    cfg.length = v.get('length') === 'all' ? 'all' : Number(v.get('length'));
    const n = scopePool(topic, ts, scope()).length;
    $('#cu-count').textContent = `${plural(n, 'question')} match.`;
    $('#cu-go').disabled = n === 0;
    save();
    return n;
  };
  form.oninput = read;
  $$('[data-mod]').forEach(b => (b.onclick = () => {
    const boxes = [...b.parentElement.querySelectorAll('input[name=concept]')];
    const all = boxes.every(x => x.checked);
    boxes.forEach(x => (x.checked = !all));
    read();
  }));
  form.onsubmit = e => {
    e.preventDefault();
    const n = read();
    if (!n) return;
    const r = begin(ctx, { mode: 'custom', scope: scope(), length: cfg.length === 'all' ? n : cfg.length });
    if (r) flash(r.msg);
  };
  read();
}

// ---------- the session ----------

const modeName = { guided: 'Guided learning', quick: 'Quick practice', custom: 'Custom practice' };

function sessionPage(ctx) {
  const { topic, ts, base } = ctx;
  const s = ts.session;
  if (!s) return go(base);
  repairSession(topic, ts, s);
  if (!s.cur && s.phase !== 'lesson') {
    if (advance(topic, ts, s) === 'done') return finish(ctx);
    save();
  }
  if (s.phase === 'lesson') return lessonStep(ctx, s);
  return questionStep(ctx, s);
}

function finish(ctx) {
  finishSession(ctx.topic, ctx.ts, ctx.ts.session);
  save();
  go(`${ctx.base}/summary`);
}

function header(ctx, s, k) {
  const mod = ctx.topic.moduleById.get(k.moduleId);
  const shown = s.phase === 'feedback' ? s.asked : s.asked + 1;
  return `<div class="cl-top"><div class="cl-crumb" role="navigation" aria-label="Where you are"><a href="${ctx.base}">${t(ctx.topic.shortTitle)}</a> · ${t(mod?.title)} · <b>${t(k.title)}</b></div>
    <div class="cl-prog"><span>${modeName[s.mode]} · ${s.limit ? `Question ${shown} of ${s.limit}` : `Question ${shown}`}</span>${s.limit ? bar(s.asked, s.limit) : ''}</div></div>`;
}

function footerLinks(ctx, s) {
  return `<div class="cl-foot"><button type="button" class="quiet" id="pause">Pause <kbd>Esc</kbd></button><button type="button" class="quiet" id="end">${s.asked ? 'Finish and see summary' : 'Finish'}</button></div>`;
}

function bindFooter(ctx, s) {
  $('#pause').onclick = () => go(ctx.base);
  $('#end').onclick = () => finish(ctx);
}

function lessonStep(ctx, s) {
  const k = ctx.topic.conceptById.get(s.lesson);
  const idx = ctx.topic.concepts.indexOf(k) + 1;
  app.innerHTML = `<div class="cl-top"><div class="cl-crumb"><a href="${ctx.base}">${t(ctx.topic.shortTitle)}</a> · New concept ${idx} of ${ctx.topic.concepts.length}</div></div>
    <section class="panel">${lessonMarkup(ctx.topic, k)}</section>
    <div class="actions cl-gap"><button class="primary" id="ls-go">Start practice <kbd>Enter</kbd></button><button id="ls-skip" type="button">I already know this</button></div>
    <p class="muted">Reading a lesson does not count towards mastery. Your answers do.</p>${footerLinks(ctx, s)}`;
  const step = skipped => {
    const st = beginQuestions(ctx.topic, ctx.ts, s, { skipped });
    save();
    if (st === 'done') return finish(ctx);
    sessionPage(ctx);
  };
  $('#ls-go').onclick = () => step(false);
  $('#ls-skip').onclick = () => step(true);
  bindFooter(ctx, s);
  keys = { enter: () => { step(false); return true; }, escape: () => go(ctx.base) };
  $('#ls-go').focus({ preventScroll: true });
}

function questionStep(ctx, s) {
  const { topic } = ctx;
  const q = topic.questionById.get(s.cur.qid);
  const k = topic.conceptById.get(q.conceptId);
  const fb = s.phase === 'feedback' ? s.fb : null;
  const multi = q.type === 'multiple_choice';
  const order = s.cur.order;
  const last = s.limit > 0 && s.asked >= s.limit;
  app.innerHTML = `${header(ctx, s, k)}
    <section class="panel cl-q"><span class="eyebrow">${t(angleName(q.angle)).toUpperCase()} · ${t(TYPE_NAMES[q.type]).toUpperCase()}</span>
      <h2 class="cl-prompt cl-t">${t(q.prompt)}</h2>
      ${multi && !fb ? '<p class="muted">Select every correct option, then check your selection.</p>' : ''}
      <div class="cl-options ${q.type === 'yes_no' ? 'cl-yn' : ''}" role="group" aria-label="Answer options">${order.map((id, i) => optionMarkup(q, id, i, fb)).join('')}</div>
      ${fb ? feedbackMarkup(ctx, q, k, fb, last) : `${multi ? '<div class="actions cl-gap"><button class="primary" id="check" disabled>Check selection <kbd>Enter</kbd></button></div>' : ''}
        <details class="cl-refresh" id="refresh"><summary>Need a refresher?</summary><p class="muted">Opening this counts the answer as assisted: it is recorded, but it does not count towards mastery.</p>${lessonMarkup(topic, k)}</details>`}
    </section>${footerLinks(ctx, s)}`;
  bindFooter(ctx, s);
  if (fb) return bindFeedback(ctx, s, q, k, fb);

  const chosen = new Set();
  const opts = $$('.cl-opt');
  const submit = () => {
    if (!chosen.size) return false;
    const fb = submitAnswer(topic, ctx.ts, s, [...chosen]);
    // A correct answer moves straight on; the explanation is for answers that were wrong.
    const st = fb?.ok ? advance(topic, ctx.ts, s) : null;
    save();
    if (st === 'done' || st === 'empty') finish(ctx);
    else if (st) { sessionPage(ctx); window.scrollTo(0, 0); }
    else questionStep(ctx, s);
    return true;
  };
  const choose = id => {
    if (!multi) { chosen.clear(); chosen.add(id); return submit(); }
    chosen.has(id) ? chosen.delete(id) : chosen.add(id);
    opts.forEach(b => { const on = chosen.has(b.dataset.opt); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('is-picked', on); });
    $('#check').disabled = !chosen.size;
    return true;
  };
  opts.forEach(b => (b.onclick = () => choose(b.dataset.opt)));
  $('#check')?.addEventListener('click', submit);
  $('#refresh').addEventListener('toggle', e => {
    if (e.target.open && !s.cur.assisted) { s.cur.assisted = true; save(); }
  });
  keys = { pick: i => (i < s.cur.order.length ? (choose(s.cur.order[i]), true) : false), enter: () => (multi ? submit() : false), escape: () => go(ctx.base) };
}

function feedbackMarkup(ctx, q, k, fb, last) {
  const missedText = fb.missed.map(i => q.options.find(o => o.id === i)?.text);
  const wrongText = fb.wrong.map(i => q.options.find(o => o.id === i)?.text);
  return `<div class="cl-result ${fb.ok ? 'is-right' : 'is-wrong'}" role="status"><b>${fb.ok ? 'Correct.' : 'Incorrect.'}</b>
      ${!fb.ok && q.type === 'multiple_choice' ? `<span class="cl-t">${wrongText.length ? `Not correct: ${wrongText.map(t).join(', ')}. ` : ''}${missedText.length ? `Missed: ${missedText.map(t).join(', ')}.` : ''}</span>` : ''}</div>
    <div class="cl-explain"><h3>Why</h3><p class="cl-t">${t(q.explanation)}</p>${q.takeaway ? `<p class="cl-remember cl-t"><b>Remember</b> ${t(q.takeaway)}</p>` : ''}</div>
    ${fb.ok ? '' : `<details class="cl-refresh" ${fb.suggestLesson ? 'open' : ''}><summary>${fb.suggestLesson ? 'Worth another look at the lesson' : 'Review the lesson'}: ${t(k.title)}</summary>${lessonMarkup(ctx.topic, k)}</details>`}
    <div class="actions cl-gap"><button class="primary" id="next" type="button">${last ? 'See summary' : 'Next question'} <kbd>Enter</kbd></button></div>`;
}

function bindFeedback(ctx, s) {
  const next = () => {
    const st = advance(ctx.topic, ctx.ts, s);
    save();
    if (st === 'done' || st === 'empty') return finish(ctx);
    sessionPage(ctx);
    window.scrollTo(0, 0);
  };
  $('#next').onclick = next;
  keys = { enter: () => { next(); return true; }, escape: () => go(ctx.base) };
  $('#next').focus({ preventScroll: true });
}

// ---------- summary ----------

function summaryPage(ctx) {
  const { topic, ts, base } = ctx;
  const sum = ts.last;
  if (!sum) return go(base);
  const name = id => topic.conceptById.get(id)?.title;
  const concepts = sum.concepts.map(name).filter(Boolean);
  const attention = sum.attention.map(id => ({ id, title: name(id) })).filter(x => x.title);
  const wrong = sum.wrong.filter(id => topic.questionById.has(id));
  app.innerHTML = `${heading('SESSION COMPLETED', 'Session completed', `${modeName[sum.mode] || 'Practice'}`)}
    <section class="panel"><div class="summary-values"><span><b>${sum.asked}</b> answered</span><span><b>${sum.correct}</b> correct</span><span><b>${sum.incorrect}</b> incorrect</span><span><b>${sum.accuracy}%</b> accuracy</span></div>
      ${concepts.length ? `<h3>Concepts practised</h3>${list(concepts)}` : ''}
      ${attention.length ? `<h3>Needs attention</h3><ul>${attention.map(a => `<li><a class="text-link" href="${base}/concept/${encodeURIComponent(a.id)}">${t(a.title)}</a></li>`).join('')}</ul>` : '<p class="muted">Nothing needs special attention from this session.</p>'}
      <div class="actions cl-gap"><button class="primary" id="s-guided">Continue learning</button><button id="s-review" ${wrong.length ? '' : 'disabled'}>Review mistakes</button><button id="s-weak">Practise weak concepts</button><a class="button" href="${base}">Finish</a></div>
      <p class="form-error" id="cl-msg" role="alert"></p></section>`;
  const run = opts => { const r = begin(ctx, opts); if (r) flash(r.msg); };
  $('#s-guided').onclick = () => run({ mode: 'guided' });
  $('#s-review').onclick = () => run({ mode: 'custom', scope: { qids: wrong }, length: wrong.length });
  $('#s-weak').onclick = () => run({ mode: 'quick', weakOnly: true });
  keys = { enter: () => { $('#s-guided').click(); return true; }, escape: () => go(base) };
}

// ---------- home card (synchronous: uses saved progress only) ----------

export function conceptsHomeCard() {
  const today = localDate();
  let due = 0;
  let resume = null;
  let started = false;
  for (const [id, ts] of Object.entries(data.concepts.topics)) {
    for (const r of Object.values(ts.concepts)) {
      if (introduced(r)) started = true;
      if (r.n > 0 && r.due && r.due <= today) due++;
    }
    if (ts.session && !resume) resume = id;
  }
  const text = resume ? 'You have an unfinished session. Everything answered so far is saved.' : due ? `${plural(due, 'concept')} due for revision. A few questions will do.` : started ? 'Short questions that explain the reasoning behind each answer.' : 'Short lessons and questions that explain why the mathematics works.';
  return `<article class="tool-card cl-home"><span class="eyebrow">CONCEPTUAL LEARNING</span><h2>Understand the reasoning</h2><p class="muted">${text}</p>
    <div class="actions">${resume ? `<a class="button primary" href="#learn/${t(resume)}/session">Resume session</a>` : started ? '<a class="button primary" href="#learn/quick">Quick practice</a>' : '<a class="button primary" href="#learn">Start learning</a>'}<a class="button" href="#learn">Open</a></div></article>`;
}
