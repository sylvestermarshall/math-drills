// The shared configuration panel above the exercise cards.
import { LIMITS, validateSelection, describeSelection } from '../facts.js';
import { data, save, selectionFor } from '../storage.js';
import { $, $$, esc, option } from '../ui.js';

const STANDARD = Array.from({ length: 20 }, (_, i) => i + 1);
const PRESET_ROUNDS = [1, 2, 3, 5, 10];
let open = false;
// Custom numbers stay on screen after being deselected, until the page is reloaded.
const customChips = new Set();

export function selectionPanelMarkup(topic) {
  const s = selectionFor(topic);
  const custom = !PRESET_ROUNDS.includes(s.rounds) && s.rounds !== 0;
  return `<details class="panel selection-panel" ${open ? 'open' : ''}>
    <summary><span><span class="eyebrow">YOUR FACTS · ALL NINE EXERCISES</span><strong id="selection-short"></strong></span><span class="button">Edit</span></summary>
    <div class="selection-body">
      <fieldset>
        <legend>Multiplication tables</legend>
        <div class="chips" id="table-chips"></div>
        <div class="chip-tools">
          <button type="button" id="select-all">Select all</button>
          <button type="button" id="clear-all">Clear all</button>
          <form id="custom-table"><label class="sr-only" for="custom-input">Custom table numbers</label><input id="custom-input" inputmode="numeric" placeholder="Other, e.g. 25, 32"><button type="submit">Add</button></form>
        </div>
      </fieldset>
      <div class="selection-grid">
        <label>Starting multiplier<input id="sel-start" type="number" min="1" max="${LIMITS.number}" value="${s.start ?? ''}"></label>
        <label>Ending multiplier<input id="sel-end" type="number" min="1" max="${LIMITS.number}" value="${s.end ?? ''}"></label>
        <label>Practice order<select id="sel-order">${option('shuffled', 'Shuffled', s.order)}${option('sequential', 'Sequential', s.order)}</select></label>
        <label>Rounds<select id="sel-rounds">
          ${PRESET_ROUNDS.map(n => option(n, `${n} round${n > 1 ? 's' : ''}`, custom ? '' : s.rounds)).join('')}
          ${option('custom', 'Custom…', custom ? 'custom' : '')}
          ${option(0, 'Unlimited', s.rounds)}
        </select></label>
        <label id="custom-rounds-label" ${custom ? '' : 'hidden'}>Number of rounds<input id="sel-custom-rounds" type="number" min="1" max="${LIMITS.rounds}" value="${custom ? (s.rounds ?? '') : 4}"></label>
      </div>
      <p class="selection-summary" id="selection-summary" aria-live="polite"></p>
    </div>
    <p class="form-error" id="selection-error" role="alert"></p>
  </details>`;
}

export function bindSelectionPanel(topic, onChange) {
  const panel = $('.selection-panel');
  panel.addEventListener('toggle', () => (open = panel.open));

  const update = changes => {
    data.selections[topic] = { ...selectionFor(topic), ...changes };
    save();
    refresh();
  };

  function refresh() {
    const s = selectionFor(topic);
    s.tables.filter(n => !STANDARD.includes(n)).forEach(n => customChips.add(n));
    const chips = [...STANDARD, ...[...customChips].sort((a, b) => a - b)];
    const focused = document.activeElement?.dataset?.table;
    $('#table-chips').innerHTML = chips.map(n => `<button type="button" class="chip" data-table="${n}" aria-pressed="${s.tables.includes(n)}">${n}</button>`).join('');
    $$('[data-table]').forEach(chip => (chip.onclick = () => {
      const n = Number(chip.dataset.table);
      const tables = selectionFor(topic).tables;
      update({ tables: tables.includes(n) ? tables.filter(v => v !== n) : [...tables, n].sort((a, b) => a - b) });
    }));
    if (focused) $(`[data-table="${focused}"]`)?.focus();

    const error = validateSelection(s);
    $('#selection-error').textContent = error;
    if (error) {
      $('#selection-short').textContent = 'Selection incomplete';
      $('#selection-summary').textContent = '';
    } else {
      const d = describeSelection(s);
      $('#selection-short').textContent = d.short;
      $('#selection-summary').innerHTML = [d.tables, d.range, d.facts, d.rounds, d.questions].map(line => `<span>${esc(line)}</span>`).join('');
    }
    onChange(error);
  }

  const number = input => (input.value.trim() === '' ? null : Number(input.value));
  $('#sel-start').oninput = e => update({ start: number(e.target) });
  $('#sel-end').oninput = e => update({ end: number(e.target) });
  $('#sel-order').onchange = e => update({ order: e.target.value });
  $('#sel-rounds').onchange = e => {
    const custom = e.target.value === 'custom';
    $('#custom-rounds-label').hidden = !custom;
    update({ rounds: custom ? number($('#sel-custom-rounds')) : Number(e.target.value) });
  };
  // Zero means unlimited and is chosen from the list, so it is not a valid custom value.
  $('#sel-custom-rounds').oninput = e => update({ rounds: number(e.target) || null });
  $('#select-all').onclick = () => update({ tables: [...STANDARD, ...customChips].sort((a, b) => a - b) });
  $('#clear-all').onclick = () => update({ tables: [] });
  $('#custom-table').onsubmit = e => {
    e.preventDefault();
    const input = $('#custom-input');
    const numbers = input.value.split(/[\s,]+/).filter(Boolean).map(Number);
    if (!numbers.length || !numbers.every(n => Number.isInteger(n) && n >= 1 && n <= LIMITS.number)) {
      $('#selection-error').textContent = `Enter whole numbers from 1 to ${LIMITS.number}, separated by commas.`;
      return;
    }
    input.value = '';
    update({ tables: [...new Set([...selectionFor(topic).tables, ...numbers])].sort((a, b) => a - b) });
  };

  refresh();
}
