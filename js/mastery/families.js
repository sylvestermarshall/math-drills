// Fact families and the question relationships inside them.
//
// A cell (a, b) of the 20 × 20 chart is the ordered pair "row a, column b" and owns four relationships:
//   M  a × b = ?      D  (a·b) ÷ a = ?  (answer b)      F  a × ? = a·b      G  ? × b = a·b  (answer a)
// 7 × 8 and 8 × 7 are different cells but one family (f7x8). Two families that merely share a product stay apart.
import { MAX } from './config.js';

export const TYPES = {
  M: { name: 'Multiplication', skill: 'multiplication' },
  D: { name: 'Division', skill: 'division' },
  F: { name: 'Missing multiplier', skill: 'pairs' },
  G: { name: 'Missing multiplicand', skill: 'pairs' }
};
export const CORE = ['M', 'D'];

export const inRepo = (a, b) => Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b >= 1 && a <= MAX && b <= MAX;
export const famId = (a, b) => `f${Math.min(a, b)}x${Math.max(a, b)}`;
export const relId = (type, a, b) => `${type}:${a}x${b}`;

export function parseRel(id) {
  const match = /^([MDFG]):(\d+)x(\d+)$/.exec(id || '');
  return match ? { type: match[1], a: Number(match[2]), b: Number(match[3]) } : null;
}

export function parseFam(id) {
  const match = /^f(\d+)x(\d+)$/.exec(id || '');
  return match ? { lo: Number(match[1]), hi: Number(match[2]) } : null;
}

export const famOfRel = id => {
  const rel = parseRel(id);
  return rel && famId(rel.a, rel.b);
};

let families;
export function allFamilies() {
  if (!families) {
    families = [];
    for (let lo = 1; lo <= MAX; lo++) for (let hi = lo; hi <= MAX; hi++) families.push({ id: famId(lo, hi), lo, hi, product: lo * hi });
  }
  return families;
}

// The ordered cells of a family: one for a square, two otherwise.
export function famCells(fam) {
  const { lo, hi } = parseFam(fam);
  return lo === hi ? [[lo, hi]] : [[lo, hi], [hi, lo]];
}

export const famRels = (fam, types = Object.keys(TYPES)) => famCells(fam).flatMap(([a, b]) => types.map(t => relId(t, a, b)));
export const famCore = fam => famRels(fam, CORE);
export const cellRels = (a, b) => Object.keys(TYPES).map(t => relId(t, a, b));

export function relPrompt(id, answer = false) {
  const { type, a, b } = parseRel(id);
  const p = a * b;
  const shown = answer ? { M: p, D: b, F: b, G: a }[type] : '?';
  return { M: `${a} × ${b} = ${shown}`, D: `${p} ÷ ${a} = ${shown}`, F: `${a} × ${shown} = ${p}`, G: `${shown} × ${b} = ${p}` }[type];
}

export const famLabel = fam => {
  const { lo, hi } = parseFam(fam);
  return `${lo} × ${hi} = ${lo * hi}`;
};

// All the families in table t, from multiplier `from` to `to` (a family is counted once).
export function tableFamilies(table, from = 1, to = MAX) {
  const ids = new Set();
  for (let m = Math.max(1, from); m <= Math.min(MAX, to); m++) if (inRepo(table, m)) ids.add(famId(table, m));
  return [...ids];
}
