// "Rules & Tips": a reference sheet for the Divisibility rules exercise, drawn from js/data/divisibilityGuide.js.
// It is a modal <dialog>, so the page behind it (and any answer typed there) is left untouched.
import { guide, pickExample, rules, rulesIntro, shortcutsIntro, patternsIntro, patterns, orderIntro, stages, tips } from '../data/divisibilityGuide.js';
import { esc } from '../ui.js';

export const bookIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16M8 7.5h8"/></svg>';
const closeIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

const TABS = [
  ['rules', 'Rules', 'Divisibility Rules'],
  ['shortcuts', 'Shortcuts', 'Additional Mental Shortcuts'],
  ['patterns', 'Patterns', 'Recognising Patterns'],
  ['order', 'Order', 'Recommended Learning Order']
];
let lastTab = 'rules';

function digits(number, mark = {}) {
  const total = String(number).length;
  let i = -1;
  return [...number.toLocaleString('en-US')].map(ch => {
    if (ch === ',') return ch;
    i++;
    const cls = [];
    if (mark.tail && i >= total - mark.tail) cls.push('dg-tail');
    if (mark.ignore?.includes(i)) cls.push('dg-x');
    if (mark.alt) cls.push(i % 2 ? 'dg-b' : 'dg-a');
    return cls.length ? `<span class="${cls.join(' ')}">${ch}</span>` : ch;
  }).join('');
}

function example(ex, value) {
  const e = pickExample(ex, value);
  return `<div class="rg-example"><span class="rg-label">Example</span>
    <div class="rg-number">${digits(e.number, e.mark)}</div>
    <div class="rg-lines">${e.lines.map(l => `<span>${esc(l)}</span>`).join('')}</div>
    <p class="rg-result ${e.result ? 'is-yes' : 'is-no'}">${e.result ? '✓ Divisible' : '✗ Not divisible'}</p></div>`;
}

const paragraphs = list => (list || []).map(t => `<p class="rg-more">${esc(t)}</p>`).join('');

function shortcut(s, value) {
  return `<div class="rg-shortcut"><h4>${esc(s.title)}</h4><p class="rg-rule">${esc(s.rule)}</p>${paragraphs(s.more)}
    ${s.pairs ? `<p class="rg-pairs">${s.pairs.map(p => `<span>${esc(p)}</span>`).join('')}</p>` : ''}
    ${s.examples.map(e => example(e, value)).join('')}</div>`;
}

const rulesPane = value => `<p class="rg-intro">${esc(rulesIntro)}</p>
  <div class="chips rg-grid" role="group" aria-label="Jump to a divisor">${rules.map(r => `<button type="button" class="chip" data-jump="${r.d}">${r.d}</button>`).join('')}</div>
  <div class="rg-list">${rules.map(r => `<details class="rg-rule-item" id="rg-rule-${r.d}">
    <summary><span class="rg-d">${r.d}</span><span class="rg-sum">${esc(r.summary)}</span></summary>
    <div class="rg-detail"><p class="rg-rule">${esc(r.rule)}</p>${paragraphs(r.more)}${example(r.example, value)}
      ${r.shortcuts ? `<details class="rg-sub"><summary>Mental shortcuts (${r.shortcuts.length})</summary>${r.shortcuts.map(s => shortcut(s, value)).join('')}</details>` : ''}</div>
  </details>`).join('')}</div>`;

const shortcutsPane = value => `<p class="rg-intro">${esc(shortcutsIntro)}</p>
  ${rules.filter(r => r.shortcuts).map(r => `<section class="rg-card"><h3><span class="rg-d">${r.d}</span> Divisibility by ${r.d}</h3>${r.shortcuts.map(s => shortcut(s, value)).join('')}</section>`).join('')}`;

const tags = list => `<span class="rg-tags">${list.map(d => `<span class="rg-d">${d}</span>`).join('')}</span>`;

const table = (head, rows) => `<table class="rg-table">${head ? `<thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;

const patternsPane = () => `<p class="rg-intro">${esc(patternsIntro)}</p>
  ${patterns.map((p, i) => `<section class="rg-card"><span class="rg-label">Group ${i + 1}</span><h3>${esc(p.title)}</h3>${tags(p.divisors)}
    <p class="rg-rule">${esc(p.technique)}</p>${p.rows ? table(p.head, p.rows) : ''}${paragraphs(p.notes)}</section>`).join('')}`;

const orderPane = () => `<p class="rg-intro">${esc(orderIntro)}</p>
  <ol class="rg-stages">${stages.map((s, i) => `<li class="rg-card"><span class="rg-label">Stage ${i + 1}</span>${tags(s.divisors)}
    <p class="rg-rule">${esc(s.focus)}</p><p class="rg-more"><b>Goal:</b> ${esc(s.goal)}</p>${s.extra ? `<p class="rg-more">${esc(s.extra)}</p>` : ''}</li>`).join('')}</ol>
  <section class="rg-card rg-tips"><h3>${esc(tips.title)}</h3><ul>${tips.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    <div class="rg-start"><span class="rg-label">${esc(tips.start.title)}</span><p class="rg-rule">${esc(tips.start.text)}</p><p class="rg-more">${esc(tips.start.more)}</p></div>
    <p class="rg-more">${esc(tips.objective)}</p></section>`;

// Opens the guide. `divisor` and `value` (optional) describe the current practice question: its rule is
// opened, and any example about that very number is swapped for another one.
export function openRulesGuide({ divisor, value, onClose } = {}) {
  if (document.querySelector('dialog.guide')) return;
  const panes = { rules: () => rulesPane(value), shortcuts: () => shortcutsPane(value), patterns: patternsPane, order: orderPane };
  const dialog = document.createElement('dialog');
  dialog.className = 'guide';
  dialog.setAttribute('aria-labelledby', 'guide-title');
  dialog.innerHTML = `<header class="rg-head"><div><h2 id="guide-title">${esc(guide.title)}</h2><p class="muted">${esc(guide.subtitle)}</p></div>
      <button type="button" class="icon" data-close aria-label="Close Rules &amp; Tips">${closeIcon}</button></header>
    <div class="rg-tabs" role="tablist" aria-label="Reference sections">${TABS.map(([id, label, full], i) => `<button type="button" role="tab" id="tab-${id}" aria-controls="pane-${id}" aria-label="${full}" data-tab="${id}"><span>0${i + 1}</span> ${label}</button>`).join('')}</div>
    <div class="rg-scroll"><h3 class="rg-title" id="pane-title"></h3><div id="pane" role="tabpanel"></div></div>`;
  document.body.append(dialog);

  const pane = dialog.querySelector('#pane');
  const tabs = [...dialog.querySelectorAll('[role=tab]')];
  function show(id) {
    lastTab = id;
    const [, , full] = TABS.find(t => t[0] === id);
    tabs.forEach(t => {
      const on = t.dataset.tab === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    pane.setAttribute('aria-labelledby', `tab-${id}`);
    pane.id = `pane-${id}`;
    dialog.querySelector('#pane-title').textContent = full;
    pane.innerHTML = panes[id]();
    dialog.querySelector('.rg-scroll').scrollTop = 0;
    if (id === 'rules') {
      pane.querySelectorAll('[data-jump]').forEach(b => (b.onclick = () => reveal(Number(b.dataset.jump))));
      const current = pane.querySelector(`[data-jump="${divisor}"]`);
      if (current) current.setAttribute('aria-current', 'true');
    }
  }
  function reveal(d) {
    const item = pane.querySelector(`#rg-rule-${d}`);
    if (!item) return;
    item.open = true;
    item.scrollIntoView({ block: 'start' });
    item.querySelector('summary').focus({ preventScroll: true });
  }

  tabs.forEach(t => {
    t.onclick = () => show(t.dataset.tab);
    t.onkeydown = e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = tabs[(tabs.indexOf(t) + step + tabs.length) % tabs.length];
      show(next.dataset.tab);
      next.focus();
    };
  });
  // Cleanup runs once, whether the sheet is closed by a button, the backdrop, Esc or navigation.
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    window.removeEventListener('hashchange', leave);
    dialog.remove();
    onClose?.();
  };
  const leave = () => {
    dialog.close();
    finish();
  };
  dialog.querySelector('[data-close]').onclick = leave;
  // A click on the backdrop (the dialog element itself) closes the sheet.
  dialog.addEventListener('click', e => {
    if (e.target === dialog) leave();
  });
  window.addEventListener('hashchange', leave);
  dialog.addEventListener('close', finish);

  show(Number.isInteger(divisor) && rules.some(r => r.d === divisor) ? 'rules' : lastTab);
  dialog.showModal();
  if (Number.isInteger(divisor) && rules.some(r => r.d === divisor)) reveal(divisor);
}
