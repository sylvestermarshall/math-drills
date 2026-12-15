// Editor for a selection of facts (tables, multiplier range, order, rounds). The same editor
// serves the global panel above the exercise cards and an exercise's local settings.
import { LIMITS, validateSelection, describeSelection, customMultipliers } from '../facts.js';
import { data, save, selectionFor } from '../storage.js';
import { $, $$, esc, option } from '../ui.js';

const STANDARD = Array.from({ length: 20 }, (_, i) => i + 1);
const PRESET_ROUNDS = [1, 2, 3, 5, 10];
let open = false;
// Custom numbers stay on screen after being deselected, until the page is reloaded.
const customChips = new Set();

// `ns` keeps element ids unique, so more than one editor never clashes.
export function editorMarkup(ns, s) {
  const custom = !PRESET_ROUNDS.includes(s.rounds) && s.rounds !== 0;
  return `<div class="selection-body" id="${ns}-editor">
    <fieldset>
      <legend>Multiplication tables</legend>
      <div class="chips" id="${ns}-chips"></div>
      <div class="chip-tools">
        <button type="button" id="${ns}-select-all">Select all</button>
        <button type="button" id="${ns}-clear-all">Clear all</button>
        <div class="custom-add"><label class="sr-only" for="${ns}-custom-input">Custom table numbers</label><input id="${ns}-custom-input" inputmode="numeric" placeholder="Other, e.g. 25, 32"><button type="button" id="${ns}-custom-add">Add</button></div>
      </div>
    </fieldset>
    <div class="selection-grid">
      <label>Starting multiplier<input id="${ns}-start" type="number" min="1" max="${LIMITS.number}" value="${s.start ?? ''}"></label>
      <label>Ending multiplier<input id="${ns}-end" type="number" min="1" max="${LIMITS.number}" value="${s.end ?? ''}"></label>
      <label class="selection-wide">Custom multipliers (optional)<input id="${ns}-multipliers" inputmode="numeric" autocomplete="off" placeholder="e.g. 13, 17, 15" value="${esc(customMultipliers(s).join(', '))}"><small class="muted">Replaces the starting and ending multiplier for the selected tables. Leave empty to use the range.</small></label>
      <label>Practice order<select id="${ns}-order">${option('shuffled', 'Shuffled', s.order)}${option('sequential', 'Sequential', s.order)}</select></label>
      <label>Rounds<select id="${ns}-rounds">
        ${PRESET_ROUNDS.map(n => option(n, `${n} round${n > 1 ? 's' : ''}`, custom ? '' : s.rounds)).join('')}
        ${option('custom', 'Custom…', custom ? 'custom' : '')}
        ${option(0, 'Unlimited', s.rounds)}
      </select></label>
      <label id="${ns}-custom-rounds-label" ${custom ? '' : 'hidden'}>Number of rounds<input id="${ns}-custom-rounds" type="number" min="1" max="${LIMITS.rounds}" value="${custom ? (s.rounds ?? '') : 4}"></label>
    </div>
    <p class="selection-summary" id="${ns}-summary" aria-live="polite"></p>
    <p class="form-error" id="${ns}-error" role="alert"></p>
  </div>`;
}

// get() returns the current selection, update(changes) stores changes, onChange(error, selection)
// runs after every refresh.
export function bindEditor(ns, { get, update, onChange = () => {} }) {
  const root = $(`#${ns}-editor`);
  const id = name => $(`#${ns}-${name}`);

  let multError = '';
  function refresh() {
    const s = get();
    s.tables.filter(n => !STANDARD.includes(n)).forEach(n => customChips.add(n));
    const chips = [...STANDARD, ...[...customChips].sort((a, b) => a - b)];
    const focused = document.activeElement?.dataset?.table;
    id('chips').innerHTML = chips.map(n => `<button type="button" class="chip" data-table="${n}" aria-pressed="${s.tables.includes(n)}">${n}</button>`).join('');
    root.querySelectorAll('[data-table]').forEach(chip => (chip.onclick = () => {
      const n = Number(chip.dataset.table);
      const tables = get().tables;
      update({ tables: tables.includes(n) ? tables.filter(v => v !== n) : [...tables, n].sort((a, b) => a - b) });
      refresh();
    }));
    if (focused) root.querySelector(`[data-table="${focused}"]`)?.focus();

    const hasCustom = customMultipliers(s).length > 0;
    id('start').disabled = id('end').disabled = hasCustom;
    const error = multError || validateSelection(s);
    id('error').textContent = error;
    if (error) {
      id('summary').textContent = '';
    } else {
      const d = describeSelection(s);
      id('summary').innerHTML = [d.tables, d.range, d.facts, d.rounds, d.questions].map(line => `<span>${esc(line)}</span>`).join('');
    }
    onChange(error, s);
  }
  const change = changes => {
    update(changes);
    refresh();
  };

  const number = input => (input.value.trim() === '' ? null : Number(input.value));
  id('start').oninput = e => change({ start: number(e.target) });
  id('end').oninput = e => change({ end: number(e.target) });
  id('multipliers').oninput = e => {
    const text = e.target.value.trim();
    const numbers = text.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (numbers.every(n => Number.isInteger(n) && n >= 1 && n <= LIMITS.number)) {
      multError = '';
      change({ multipliers: [...new Set(numbers)] });
    } else {
      multError = `Multipliers must be whole numbers from 1 to ${LIMITS.number}, separated by commas.`;
      refresh();
    }
  };
  id('order').onchange = e => change({ order: e.target.value });
  id('rounds').onchange = e => {
    const custom = e.target.value === 'custom';
    id('custom-rounds-label').hidden = !custom;
    change({ rounds: custom ? number(id('custom-rounds')) : Number(e.target.value) });
  };
  // Zero means unlimited and is chosen from the list, so it is not a valid custom value.
  id('custom-rounds').oninput = e => change({ rounds: number(e.target) || null });
  id('select-all').onclick = () => change({ tables: [...STANDARD, ...customChips].sort((a, b) => a - b) });
  id('clear-all').onclick = () => change({ tables: [] });
  // Not a <form>: this editor can sit inside the exercise settings form, and forms cannot nest.
  const addCustom = () => {
    const input = id('custom-input');
    const numbers = input.value.split(/[\s,]+/).filter(Boolean).map(Number);
    if (!numbers.length || !numbers.every(n => Number.isInteger(n) && n >= 1 && n <= LIMITS.number)) {
      id('error').textContent = `Enter whole numbers from 1 to ${LIMITS.number}, separated by commas.`;
      return;
    }
    input.value = '';
    change({ tables: [...new Set([...get().tables, ...numbers])].sort((a, b) => a - b) });
  };
  id('custom-add').onclick = addCustom;
  id('custom-input').onkeydown = e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    addCustom();
  };
  refresh();
}

// The collapsible panel on the skills page, editing the global selection.
export function selectionPanelMarkup(topic) {
  return `<details class="panel selection-panel" ${open ? 'open' : ''}>
    <summary><span><span class="eyebrow">YOUR FACTS · GLOBAL SETTINGS</span><strong id="selection-short"></strong></span><span class="button">Edit</span></summary>
    ${editorMarkup('sel', selectionFor(topic))}
  </details>`;
}

export function bindSelectionPanel(topic, onChange) {
  const panel = $('.selection-panel');
  panel.addEventListener('toggle', () => (open = panel.open));
  bindEditor('sel', {
    get: () => selectionFor(topic),
    update: changes => {
      data.selections[topic] = { ...selectionFor(topic), ...changes };
      save();
    },
    onChange: (error, s) => {
      $('#selection-short').textContent = error ? 'Selection incomplete' : describeSelection(s).short;
      onChange(error);
    }
  });
}
