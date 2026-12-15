// Focus Learning: keep a very small set of facts in mind, study them, and recall them in a minute or two.
import { data, save } from '../storage.js';
import { app, $, $$, esc, heading } from '../ui.js';
import { MAX, FOCUS_SIZES, LEVEL_NAMES } from '../mastery/config.js';
import { allFamilies, famId, famRels, famLabel, famCells, parseFam, relPrompt, inRepo, famCore } from '../mastery/families.js';
import { famStatus, localDate } from '../mastery/model.js';
import { focusAdd, focusRemove, parseFactText, isExcluded, famExcluded, poolAdd, introduce } from '../mastery/prefs.js';
import { famReady } from '../mastery/insights.js';
import { strategies } from '../mastery/strategies.js';
import { startRelations } from './launch.js';
import { toast } from './sheet.js';

const m = () => data.mastery;
const MAX_RECALL = 12;

// Facts to suggest: the weakest practised ones first, then queued ones, then anything in the pool.
export function suggestFocus(count) {
  const t = localDate();
  const taken = new Set(m().focus.ids);
  const usable = allFamilies().map(f => f.id).filter(fam => !taken.has(fam) && !famExcluded(m(), fam));
  const practised = usable.map(fam => ({ fam, s: famStatus(m(), fam, t) })).filter(x => x.s.level !== 'none' && x.s.level !== 'mastered')
    .sort((a, b) => a.s.score - b.s.score);
  const queued = Object.entries(m().pool).filter(([fam, e]) => e.st === 'queued' && usable.includes(fam)).sort((a, b) => a[1].seq - b[1].seq).map(([fam]) => fam);
  const pooled = usable.filter(fam => m().pool[fam] && !queued.includes(fam) && !practised.some(x => x.fam === fam));
  return [...new Set([...practised.map(x => x.fam), ...queued, ...pooled])].slice(0, count);
}

const related = fam => {
  const { lo, hi } = parseFam(fam);
  const [a, b] = [lo, hi];
  const p = a * b;
  const list = [];
  if (a !== b) list.push(`${b} × ${a} = ${p}`);
  list.push(`${p} ÷ ${a} = ${b}`);
  if (a !== b) list.push(`${p} ÷ ${b} = ${a}`);
  list.push(`${a} × ? = ${p}`);
  if (a !== b) list.push(`${b} × ? = ${p}`);
  return list;
};

function addFamilies(fams) {
  const size = Math.max(m().focus.size, 1);
  focusAdd(m(), fams);
  m().focus.size = Math.max(size, m().focus.ids.length);
  save();
}

export function focusPage() {
  const ids = m().focus.ids;
  const size = m().focus.size;
  const t = localDate();
  const custom = !FOCUS_SIZES.includes(size);
  const room = Math.max(0, size - ids.length);
  const ready = ids.filter(fam => famReady(m(), fam, t));
  app.innerHTML = `<a class="back" href="#home">Home</a>
    ${heading('FOCUS LEARNING', 'One fact at a time.', 'Hold a few facts in mind, study them, then recall them from memory. A minute or two is enough.')}
    ${ids.length ? `<div class="actions fl-top"><button class="primary" id="recall">Recall now</button><a class="button" href="#focus/learn">Learn</a></div>` : ''}
    ${ids.map(fam => {
      const s = famStatus(m(), fam, t);
      return `<article class="panel fl-card"><span class="eyebrow">TODAY’S FOCUS</span><p class="fl-fact">${esc(famLabel(fam))}</p>
        <p class="muted">Related facts</p><ul class="fl-related">${related(fam).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        <p class="muted">${s.level === 'none' ? 'Not practised yet.' : `${LEVEL_NAMES[s.level]}${s.assessing ? ' · still assessing' : ''} · ${s.coverage[0]} of ${s.coverage[1]} core questions practised.`}</p>
        <div class="actions"><button type="button" data-remove="${fam}">Remove from focus</button></div></article>`;
    }).join('')}
    ${ready.length ? `<aside class="suggestion"><p>${ready.length === 1 ? esc(famLabel(ready[0]).split(' = ')[0]) : 'Your focus facts'} ${ready.length === 1 ? 'has' : 'have'} been recalled reliably across several days. You may be ready to move on, whenever you decide.</p></aside>` : ''}
    <section class="panel"><h2>${ids.length ? 'Focus size' : 'Choose your focus'}</h2>
      <label>How many facts at once<select id="fl-size">${FOCUS_SIZES.map(v => `<option value="${v}" ${size === v ? 'selected' : ''}>${v} ${v === 1 ? 'fact' : 'facts'}</option>`).join('')}<option value="custom" ${custom ? 'selected' : ''}>Custom</option></select></label>
      <input id="fl-custom" type="number" min="1" max="20" value="${size}" ${custom ? '' : 'hidden'} aria-label="Custom focus size">
      ${room ? `<div class="actions fl-choose"><button type="button" class="primary" id="suggest">Suggest ${room === 1 ? 'a fact' : `${room} facts`}</button></div>
      <form class="fl-manual" id="manual"><label>Or type a fact<input name="fact" placeholder="e.g. 2 × 17" autocomplete="off" inputmode="text"></label><button type="submit">Add</button></form>
      <p class="muted">You can also add facts from the Fact Mastery chart.</p>` : '<p class="muted">Your focus is full. Remove a fact to replace it, or raise the size.</p>'}
      <p class="form-error" id="fl-error" role="alert"></p></section>`;
  $('#recall')?.addEventListener('click', startRecall);
  $$('[data-remove]').forEach(el => (el.onclick = () => { focusRemove(m(), [el.dataset.remove]); save(); focusPage(); }));
  $('#fl-size').onchange = e => {
    if (e.target.value === 'custom') {
      $('#fl-custom').hidden = false;
      $('#fl-custom').focus();
      return;
    }
    m().focus.size = Math.max(Number(e.target.value), m().focus.ids.length);
    save();
    focusPage();
  };
  $('#fl-custom').onchange = e => {
    const n = Number(e.target.value);
    if (!Number.isInteger(n) || n < 1 || n > 20) { $('#fl-error').textContent = 'Choose 1 to 20 facts.'; return; }
    m().focus.size = Math.max(n, m().focus.ids.length);
    save();
    focusPage();
  };
  $('#suggest')?.addEventListener('click', () => {
    const found = suggestFocus(room);
    if (!found.length) { $('#fl-error').textContent = 'Nothing to suggest yet. Add facts to your learning pool, or type a fact above.'; return; }
    addFamilies(found);
    focusPage();
  });
  $('#manual')?.addEventListener('submit', e => {
    e.preventDefault();
    const parsed = parseFactText(e.target.elements.fact.value);
    if (!parsed || !inRepo(...parsed)) { $('#fl-error').textContent = `Type a fact such as 2 × 17, using numbers from 1 to ${MAX}.`; return; }
    const fam = famId(...parsed);
    if (famExcluded(m(), fam)) { $('#fl-error').textContent = 'That fact is excluded. Restore it in Fact Mastery first.'; return; }
    addFamilies([fam]);
    focusPage();
  });
}

export function focusLearn() {
  const ids = m().focus.ids;
  if (!ids.length) { location.hash = 'focus'; return; }
  app.innerHTML = `<a class="back" href="#focus">Focus Learning</a>
    ${heading('LEARN', 'Understand it, then recall it.', 'Reading the answers here does not count as practice. Recall is what builds memory.')}
    ${ids.map(fam => {
      const { lo, hi } = parseFam(fam);
      return `<article class="panel fl-card"><p class="fl-fact">${esc(famLabel(fam))}</p>
        <p class="muted">Say these out loud</p><ul class="fl-related">${famRels(fam, ['M', 'D']).map(r => `<li>${esc(relPrompt(r, true))}</li>`).join('')}</ul>
        <h2>Mental strategies</h2>${strategies(lo, hi).map(s => `<div class="rg-example"><span class="rg-label">${esc(s.title)}</span><div class="rg-lines">${s.lines.map(l => `<span>${esc(l)}</span>`).join('')}</div></div>`).join('')}</article>`;
    }).join('')}
    <div class="actions"><button class="primary" id="recall">Recall now</button><a class="button" href="#focus">Back to focus</a></div>`;
  $('#recall').onclick = startRecall;
}

export function startRecall() {
  const fams = m().focus.ids;
  if (!fams.length) { location.hash = 'focus'; return; }
  let rels = fams.flatMap(fam => famRels(fam)).filter(rel => !isExcluded(m(), rel));
  if (!rels.length) { toast('Every question for your focus facts is excluded.'); return; }
  if (rels.length > MAX_RECALL) {
    // Keep a spread across the facts rather than the first few.
    const byFam = fams.map(fam => famRels(fam).filter(rel => !isExcluded(m(), rel)).sort(() => Math.random() - 0.5));
    rels = [];
    for (let i = 0; rels.length < MAX_RECALL && byFam.some(l => i < l.length); i++) for (const l of byFam) if (i < l.length && rels.length < MAX_RECALL) rels.push(l[i]);
  }
  startRelations(rels, { title: 'Recall', mode: 'focus', onDone: recallSummary });
}

function recallSummary(result) {
  const records = result.records.filter(r => !r.skipped);
  const right = records.filter(r => r.correct).length;
  const missed = records.filter(r => !r.correct);
  const ready = m().focus.ids.filter(fam => famReady(m(), fam, localDate()));
  app.innerHTML = `${heading('RECALL COMPLETE', `${right} of ${records.length} from memory.`, 'Counted on your first answer to each question.')}
    <section class="panel">${missed.length ? `<h2>Worth another look</h2><div class="review-list">${[...new Map(missed.map(r => [r.question.rel, r])).values()].map(r => `<div><span>${esc(relPrompt(r.question.rel, true))}</span></div>`).join('')}</div>` : '<p>Every answer came without help. Come back later today and do it again: spacing the recall is what makes it stick.</p>'}
      ${ready.length ? '<p class="muted">You have recalled your focus fact reliably across several days. Move on when you feel ready.</p>' : ''}
      <div class="actions"><button class="primary" id="again">Recall again</button><a class="button" href="#focus/learn">Learn</a><a class="button" href="#home">Finish</a></div></section>`;
  $('#again').onclick = startRecall;
}

export { poolAdd, introduce, famCells, famCore };
