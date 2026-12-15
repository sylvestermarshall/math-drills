// Practice preferences, the learning pool and Focus Learning. All of it is state that the user controls;
// none of it ever changes or deletes performance history.
import { PREFS } from './config.js';
import { famOfRel, famRels, famCells, parseFam, parseRel, allFamilies, TYPES } from './families.js';
import { famAttempted, localDate, famStatus } from './model.js';

// ---- Preferences. An individual relationship override beats the family preference.
export const prefOf = (m, rel) => m.prefs.rel[rel] ?? m.prefs.fam[famOfRel(rel)] ?? 'auto';
export const isExcluded = (m, rel) => prefOf(m, rel) === 'exclude';
export const hasOverride = (m, rel) => rel in m.prefs.rel;
export const famExcluded = (m, fam) => famRels(fam).every(rel => isExcluded(m, rel));

export function setFamPref(m, fams, pref) {
  for (const fam of fams) {
    if (pref === 'auto') delete m.prefs.fam[fam];
    else m.prefs.fam[fam] = pref;
    // A whole-family choice replaces any individual overrides inside it.
    for (const rel of famRels(fam)) delete m.prefs.rel[rel];
  }
}

export function setRelPref(m, rels, pref) {
  for (const rel of rels) {
    if (pref === 'inherit') delete m.prefs.rel[rel];
    else m.prefs.rel[rel] = pref;
  }
}

// Exclusion is lifted without touching any other preference: an excluded direction goes back to the family
// setting, and if the family itself is excluded the direction is explicitly included again.
export function restoreRels(m, rels) {
  for (const rel of rels) {
    if (m.prefs.rel[rel] === 'exclude') delete m.prefs.rel[rel];
    if (isExcluded(m, rel)) m.prefs.rel[rel] = 'auto';
  }
}

export function restoreFams(m, fams) {
  for (const fam of fams) {
    if (m.prefs.fam[fam] === 'exclude') delete m.prefs.fam[fam];
    restoreRels(m, famRels(fam));
  }
}

export function excludedList(m) {
  const fams = allFamilies().map(f => f.id).filter(fam => famRels(fam).some(rel => isExcluded(m, rel)));
  return fams.map(fam => ({ fam, whole: famExcluded(m, fam), rels: famRels(fam).filter(rel => isExcluded(m, rel)) }));
}

// Is this fact unusable for the exercise because the user excluded what it would ask?
export function factExcluded(m, skillId, fact, settings = {}) {
  const { table: a, multiplier: b } = fact;
  if (!m || a > 20 || b > 20) return false;
  const rel = (type, x, y) => isExcluded(m, `${type}:${x}x${y}`);
  if (skillId === 'multiplication') return rel('M', a, b);
  if (skillId === 'division') {
    const dir = settings.direction || 'table';
    const table = rel('D', a, b);
    const multiplier = rel('D', b, a);
    return dir === 'table' ? table : dir === 'multiplier' ? multiplier : table && multiplier;
  }
  if (skillId === 'pairs') {
    const missing = settings.missing || 'multiplier';
    const f = rel('F', a, b);
    const g = rel('G', a, b);
    return missing === 'multiplier' ? f : missing === 'table' ? g : f && g;
  }
  return famExcluded(m, `f${Math.min(a, b)}x${Math.max(a, b)}`);
}

// ---- Learning pool
export function ensureDay(m, today = localDate()) {
  if (m.intro.date !== today) m.intro = { date: today, fams: [] };
  return m.intro;
}

export function poolAdd(m, fams, today = localDate()) {
  let added = 0;
  for (const fam of fams) {
    if (m.pool[fam]) continue;
    // A family that has already been practised is not new: it goes straight into active learning.
    m.pool[fam] = { st: famAttempted(m, fam) ? 'active' : 'queued', seq: ++m.poolSeq, added: today, intro: null };
    added++;
  }
  return added;
}

export const poolRemove = (m, fams) => fams.forEach(fam => delete m.pool[fam]);

export function introduce(m, fam, today = localDate()) {
  const entry = m.pool[fam] || (m.pool[fam] = { st: 'queued', seq: ++m.poolSeq, added: today, intro: null });
  ensureDay(m, today);
  entry.st = 'active';
  entry.intro = entry.intro || today;
  if (!m.intro.fams.includes(fam)) m.intro.fams.push(fam);
}

// not started · queued · active · revision (learnt and now on the revision schedule).
export function poolState(m, fam, today = localDate()) {
  const entry = m.pool[fam];
  if (!entry) return 'notstarted';
  if (entry.st === 'queued') return 'queued';
  const rels = famRels(fam).map(rel => m.rels[rel]);
  const learnt = rels.length && rels.every(r => r?.r.due);
  const level = famStatus(m, fam, today).level;
  return learnt && (level === 'familiar' || level === 'mastered') ? 'revision' : 'active';
}

// ---- Focus Learning
export function focusAdd(m, fams) {
  for (const fam of fams) if (!m.focus.ids.includes(fam)) m.focus.ids.push(fam);
}
export const focusRemove = (m, fams) => (m.focus.ids = m.focus.ids.filter(f => !fams.includes(f)));
export const inFocus = (m, fam) => m.focus.ids.includes(fam);
export const parseFactText = text => {
  const match = /^\s*(\d+)\s*[x×*]\s*(\d+)\s*$/i.exec(text);
  return match ? [Number(match[1]), Number(match[2])] : null;
};

export { PREFS, parseFam, famCells, parseRel, TYPES };
