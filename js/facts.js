// Shared multiplication facts. Every foundational exercise is a different view of these,
// and nothing here knows how a question is presented.

export const LIMITS = { number: 999, facts: 2000, rounds: 100 };

export const factId = (table, multiplier) => `mul:${table}x${multiplier}`;

export const makeFact = (table, multiplier) => ({
  id: factId(table, multiplier),
  table,
  multiplier,
  product: table * multiplier
});

export function factFromId(id) {
  const match = /^mul:(\d+)x(\d+)$/.exec(id);
  return match ? makeFact(Number(match[1]), Number(match[2])) : null;
}

export const defaultSelection = () => ({ tables: [2, 3, 4, 5], start: 1, end: 12, order: 'shuffled', rounds: 1 });

const inRange = n => Number.isInteger(n) && n >= 1 && n <= LIMITS.number;

// Specific multipliers typed by the user; when present they replace the starting–ending range.
export const customMultipliers = selection => [...new Set(selection.multipliers ?? [])].sort((a, b) => a - b);

export function multipliersOf(selection) {
  const custom = customMultipliers(selection);
  if (custom.length) return custom;
  const list = [];
  for (let m = selection.start; m <= selection.end; m++) list.push(m);
  return list;
}

// A selection is either tables × a multiplier range, or an explicit list of fact ids
// (`factIds`), which is what a future "Practise weak areas" feature needs.
export function buildFacts(selection) {
  if (selection.factIds) return selection.factIds.map(factFromId).filter(Boolean);
  const tables = [...new Set(selection.tables)].sort((a, b) => a - b);
  const facts = [];
  for (const table of tables) {
    for (const multiplier of multipliersOf(selection)) {
      facts.push(makeFact(table, multiplier));
    }
  }
  return facts;
}

export function validateSelection(selection) {
  const { tables, start, end, rounds, order } = selection;
  if (!['sequential', 'shuffled'].includes(order)) return 'Choose a practice order.';
  if (!Number.isInteger(rounds) || rounds < 0 || rounds > LIMITS.rounds) return `Rounds must be a whole number from 1 to ${LIMITS.rounds}.`;
  if (selection.factIds) return buildFacts(selection).length ? '' : 'Choose at least one fact.';
  if (!tables?.length) return 'Choose at least one multiplication table.';
  if (!tables.every(inRange)) return `Tables must be whole numbers from 1 to ${LIMITS.number}.`;
  const custom = customMultipliers(selection);
  if (custom.length) {
    if (!custom.every(inRange)) return `Multipliers must be whole numbers from 1 to ${LIMITS.number}.`;
  } else {
    if (!inRange(start) || !inRange(end)) return `Multipliers must be whole numbers from 1 to ${LIMITS.number}.`;
    if (start > end) return 'The starting multiplier cannot be greater than the ending multiplier.';
  }
  if (new Set(tables).size * multipliersOf(selection).length > LIMITS.facts) return `That is more than ${LIMITS.facts} facts. Narrow the selection.`;
  return '';
}

function tableLabel(tables) {
  const sorted = [...new Set(tables)].sort((a, b) => a - b);
  if (sorted.length === 1) return `Table of ${sorted[0]}`;
  const consecutive = sorted.every((n, i) => !i || n === sorted[i - 1] + 1);
  if (consecutive && sorted.length > 3) return `Tables ${sorted[0]}–${sorted.at(-1)}`;
  return `Tables ${sorted.join(', ')}`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function rangeLabel(selection, long) {
  const custom = customMultipliers(selection);
  if (custom.length) return `${long ? (custom.length === 1 ? 'Multiplier ' : 'Multipliers ') : ''}${custom.join(', ')}`;
  if (selection.start === selection.end) return `${long ? 'Multiplier ' : ''}${selection.start}`;
  return `${long ? 'Multipliers ' : ''}${selection.start}–${selection.end}`;
}

export function describeSelection(selection) {
  const count = buildFacts(selection).length;
  return {
    tables: tableLabel(selection.tables),
    range: rangeLabel(selection, true),
    facts: plural(count, 'mathematical fact'),
    rounds: selection.rounds ? plural(selection.rounds, 'round') : 'Unlimited rounds',
    questions: selection.rounds ? plural(count * selection.rounds, 'question') : 'Unlimited questions',
    order: selection.order === 'sequential' ? 'Sequential' : 'Shuffled',
    short: [
      tableLabel(selection.tables).replace(' of', ''),
      rangeLabel(selection, false),
      plural(count, 'fact'),
      selection.rounds ? plural(selection.rounds, 'round') : 'Unlimited rounds',
      selection.order === 'sequential' ? 'Sequential' : 'Shuffled'
    ].join(' · ')
  };
}
