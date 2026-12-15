// Editor for number-based local settings: which divisors, how large the numbers are, and how
// many questions. Which controls appear depends on the exercise.
import { RULE_DIVISORS, NUMBER_LIMIT, COUNTS, digitChoices, validateNumbers } from '../numbers.js';
import { sourceLines } from '../config.js';
import { $, esc, option } from '../ui.js';

const DIVISOR_CHIPS = Array.from({ length: 11 }, (_, i) => i + 2);
const customDivisors = new Set();

export function numberEditorMarkup(ns, skillId, c) {
  const rules = skillId === 'rules';
  const all = skillId === 'all-factors';
  return `<div class="selection-body" id="${ns}-editor">
    ${all ? '' : `<fieldset>
      <legend>${rules ? 'Divisors to practise' : 'Divisors'}</legend>
      <div class="chips" id="${ns}-divisors"></div>
      <div class="chip-tools">
        ${rules ? '' : `<button type="button" id="${ns}-select-all">Select all</button>`}
        <button type="button" id="${ns}-clear-all">Clear all</button>
        ${rules ? '' : `<div class="custom-add"><label class="sr-only" for="${ns}-custom-input">Other divisors</label><input id="${ns}-custom-input" inputmode="numeric" placeholder="Other, e.g. 15, 25"><button type="button" id="${ns}-custom-add">Add</button></div>`}
      </div>
    </fieldset>`}
    ${rules ? '' : `<div class="selection-grid">
      <label>Smallest number<input id="${ns}-min" type="number" min="1" max="${NUMBER_LIMIT}" value="${c.min ?? ''}"></label>
      <label>Largest number<input id="${ns}-max" type="number" min="1" max="${NUMBER_LIMIT}" value="${c.max ?? ''}"></label>
    </div>`}
    ${all ? '' : `<fieldset class="digits">
      <legend>Number of digits${rules ? '' : ' (optional)'}</legend>
      <div class="chips" id="${ns}-digits"></div>
    </fieldset>`}
    <div class="selection-grid"><label>Questions<select id="${ns}-count">${COUNTS.map(v => option(v, v || 'Unlimited', c.count)).join('')}</select></label></div>
    <p class="selection-summary" id="${ns}-summary" aria-live="polite"></p>
    <p class="form-error" id="${ns}-error" role="alert"></p>
  </div>`;
}

export function bindNumberEditor(ns, skillId, { get, update, onChange = () => {} }) {
  const root = $(`#${ns}-editor`);
  const id = name => $(`#${ns}-${name}`);
  const rules = skillId === 'rules';

  const chips = (name, values, selected, label) => {
    if (!id(name)) return;
    id(name).innerHTML = values.map(n => `<button type="button" class="chip" data-group="${name}" data-value="${n}" aria-pressed="${selected.includes(n)}" ${label ? `aria-label="${label(n)}"` : ''}>${n}</button>`).join('');
  };

  function refresh() {
    const c = get();
    const focused = document.activeElement?.dataset;
    c.divisors?.filter(n => !DIVISOR_CHIPS.includes(n) && !RULE_DIVISORS.includes(n)).forEach(n => customDivisors.add(n));
    chips('divisors', rules ? RULE_DIVISORS : [...DIVISOR_CHIPS, ...[...customDivisors].sort((a, b) => a - b)], c.divisors || []);
    chips('digits', digitChoices(skillId), c.digits || [], n => `${n} digits`);
    root.querySelectorAll('.chip').forEach(chip => (chip.onclick = () => {
      const key = chip.dataset.group;
      const value = Number(chip.dataset.value);
      const current = get()[key] || [];
      change({ [key]: (current.includes(value) ? current.filter(v => v !== value) : [...current, value]).sort((a, b) => a - b) });
    }));
    if (focused?.group) root.querySelector(`[data-group="${focused.group}"][data-value="${focused.value}"]`)?.focus();

    const error = validateNumbers(skillId, c);
    id('error').textContent = error;
    id('summary').innerHTML = error ? '' : sourceLines({ kind: 'numbers', skill: skillId, config: c }).map(line => `<span>${esc(line)}</span>`).join('');
    onChange(error, c);
  }
  const change = changes => {
    update(changes);
    refresh();
  };

  const number = input => (input.value.trim() === '' ? null : Number(input.value));
  if (id('min')) {
    id('min').oninput = e => change({ min: number(e.target) });
    id('max').oninput = e => change({ max: number(e.target) });
  }
  id('count').onchange = e => change({ count: Number(e.target.value) });
  if (id('clear-all')) id('clear-all').onclick = () => change({ divisors: [] });
  if (id('select-all')) id('select-all').onclick = () => change({ divisors: [...DIVISOR_CHIPS, ...customDivisors].sort((a, b) => a - b) });
  if (id('custom-add')) {
    // Not a <form>: this editor sits inside the exercise settings form, and forms cannot nest.
    const addCustom = () => {
      const numbers = id('custom-input').value.split(/[\s,]+/).filter(Boolean).map(Number);
      if (!numbers.length || !numbers.every(n => Number.isInteger(n) && n >= 2 && n <= 100)) {
        id('error').textContent = 'Enter whole numbers from 2 to 100, separated by commas.';
        return;
      }
      id('custom-input').value = '';
      change({ divisors: [...new Set([...(get().divisors || []), ...numbers])].sort((a, b) => a - b) });
    };
    id('custom-add').onclick = addCustom;
    id('custom-input').onkeydown = e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      addCustom();
    };
  }
  refresh();
}
