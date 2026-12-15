// Plain, deterministic explanations and suggestions drawn from the user's own records.
import { famRels, famCore, famLabel, relPrompt, parseFam, parseRel, allFamilies, TYPES } from './families.js';
import { relStatus, famStatus, localDate, daysBetween, speedOf } from './model.js';
import { prefOf, isExcluded, inFocus, poolState } from './prefs.js';
import { levelIndex } from './model.js';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five'];
// How a question is named in a sentence: "7 × 8", "56 ÷ 8", "7 × ? = 56".
const asked = id => {
  const { type, a, b } = parseRel(id);
  return { M: `${a} × ${b}`, D: `${a * b} ÷ ${a}`, F: `${a} × ? = ${a * b}`, G: `? × ${b} = ${a * b}` }[type];
};

const avg = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

// A few sentences about one family, from its actual numbers.
export function famInsights(m, fam, today = localDate()) {
  const status = famStatus(m, fam, today);
  if (status.level === 'none') return ['There is not enough information yet to assess this fact.'];
  const out = [];
  const group = type => status.core.filter(s => s.id[0] === type && s.level !== 'none');
  const mul = avg(group('M').map(s => s.score));
  const div = avg(group('D').map(s => s.score));
  if (mul !== null && div !== null && mul - div >= 15) out.push('You are comfortable with multiplication but need more practice with division.');
  else if (mul !== null && div !== null && div - mul >= 15) out.push('You are comfortable with division but need more practice with multiplication.');
  else if (mul !== null && div === null) out.push('You have only practised the multiplication side of this fact so far.');
  else if (div !== null && mul === null) out.push('You have only practised the division side of this fact so far.');
  const rels = famRels(fam).map(id => ({ id, s: relStatus(m.rels[id], id[0], today) })).filter(x => x.s.level !== 'none');
  if (rels.some(x => x.s.accuracy !== undefined && x.s.recentAccuracy >= 80 && x.s.median !== null && x.s.median > speedOf(x.id[0]).comfortable)) out.push('You answer this correctly but take longer than usual to recall it.');
  const last = rels.map(x => x.s.last).filter(Boolean).sort().at(-1);
  if (last && daysBetween(localDate(Date.parse(last)), today) >= 14) out.push('You have not practised this fact recently.');
  const recent = rels.flatMap(x => x.s.recent.map(r => ({ ...r }))).sort((p, q) => p.at - q.at);
  if (recent.length >= 8) {
    const half = Math.floor(recent.length / 2);
    const before = avg(recent.slice(0, half).map(r => (r.ok ? 1 : 0)));
    const after = avg(recent.slice(half).map(r => (r.ok ? 1 : 0)));
    if (after - before >= 0.2) out.push('Your recent performance is improving.');
  }
  if (status.assessing && !out.length) out.push('There is not enough information yet to assess this fact.');
  return out.length ? out : ['You are making steady progress with this fact.'];
}

export function famReady(m, fam, today = localDate()) {
  // Ready to move on from focus: every core relationship answered independently, reliably, on more than one day.
  return famCore(fam).every(id => {
    const s = relStatus(m.rels[id], id[0], today);
    return s.level !== 'none' && s.independent >= 4 && s.recentAccuracy >= 90 && s.days >= 2;
  });
}

// Optional, dismissible suggestions. Nothing here changes anything by itself.
export function suggestions(m, today = localDate()) {
  const out = [];
  const add = (key, text, actions = []) => {
    const hidden = m.dismissed[key];
    if (hidden && daysBetween(hidden, today) < 7) return;
    out.push({ key, text, actions });
  };
  const fams = allFamilies();
  const overdue = Object.entries(m.rels).filter(([id, r]) => !isExcluded(m, id) && relStatus(r, id[0], today).due).length;
  if (overdue >= 8) add('overdue', 'You have several overdue revisions. Consider revising them before introducing new facts.', [{ label: 'Set new facts to 0 today', act: 'pause-new' }]);
  for (const fam of m.focus.ids) {
    if (famReady(m, fam, today)) add(`ready:${fam}`, `You have been successfully recalling ${famLabel(fam)} across multiple days. You may be ready to introduce another fact.`, [{ label: 'Remove from focus', act: 'unfocus', fam }]);
  }
  for (const { id: fam } of fams) {
    if (!famRelsAttempted(m, fam)) continue;
    const { lo, hi } = parseFam(fam);
    const core = famStatus(m, fam, today).core;
    const mastered = core.every(s => s.level === 'mastered') && core.every(s => s.attempts >= 8);
    const pref = prefOf(m, `M:${lo}x${hi}`);
    if (mastered && (pref === 'auto' || pref === 'normal') && !inFocus(m, fam)) {
      add(`occasional:${fam}`, `You have consistently recalled ${lo} × ${hi} correctly. Consider moving it to occasional practice.`, [{ label: 'Set to Occasional', act: 'occasional', fam }]);
    }
    const mul = core.filter(s => s.id[0] === 'M' && s.level !== 'none');
    const div = core.filter(s => s.id[0] === 'D' && s.level !== 'none');
    for (const d of div) {
      const { a, b } = parseRel(d.id);
      if (mul.length && mul.every(s => s.level === 'mastered' || s.level === 'familiar') && (d.level === 'weak' || d.level === 'developing') && d.attempts >= 5) {
        add(`mdiv:${d.id}`, `You know ${a} × ${b} but frequently struggle with ${a * b} ÷ ${a}.`, [{ label: 'Add to Focus Learning', act: 'focus', fam }]);
      }
    }
    for (const id of famRels(fam)) {
      const s = relStatus(m.rels[id], id[0], today);
      if (s.wrongRecently >= 3 && s.attempts >= 3 && !inFocus(m, fam)) {
        add(`wrong:${fam}`, `You have answered ${asked(id)} incorrectly ${WORDS[s.wrongRecently] || s.wrongRecently} times recently. Consider adding it to Focus Learning.`, [{ label: 'Add to Focus Learning', act: 'focus', fam }]);
        break;
      }
    }
  }
  return out.slice(0, 3);
}

const famRelsAttempted = (m, fam) => famRels(fam).some(id => m.rels[id]?.n);

// A snapshot of the relationships a session touches, to compare before and after.
export function snapshot(m, rels, today = localDate()) {
  return Object.fromEntries([...new Set(rels)].map(id => {
    const s = relStatus(m.rels[id], id[0], today);
    return [id, { level: s.level, score: s.score ?? 0 }];
  }));
}

export function sessionInsights(m, before, records, today = localDate()) {
  const mine = records.filter(r => r.question.rel && !r.skipped);
  const rels = [...new Set(mine.map(r => r.question.rel))];
  const after = snapshot(m, rels, today);
  let newly = 0;
  let improved = 0;
  for (const id of rels) {
    const was = before[id] || { level: 'none', score: 0 };
    if (after[id].level === 'mastered' && was.level !== 'mastered') newly++;
    else if (after[id].score - was.score >= 5) improved++;
  }
  const missed = [...new Map(mine.filter(r => !r.correct).map(r => [r.question.rel, r])).values()].map(r => ({ rel: r.question.rel, text: relPrompt(r.question.rel, true) }));
  const weak = rels.filter(id => after[id].level === 'weak' && !missed.some(x => x.rel === id)).map(id => ({ rel: id, text: relPrompt(id, true) }));
  const attention = [...missed, ...weak].slice(0, 5);
  const byType = {};
  for (const r of mine) {
    const t = r.question.rel[0];
    (byType[t] ||= []).push(r.correct ? 1 : 0);
  }
  const rates = Object.entries(byType).filter(([, v]) => v.length >= 2).map(([t, v]) => [t, avg(v)]);
  const lines = [];
  if (rates.length >= 2) {
    rates.sort((x, y) => y[1] - x[1]);
    const [best, worst] = [rates[0], rates.at(-1)];
    if (best[1] - worst[1] >= 0.15) lines.push(`Your ${TYPES[best[0]].name.toLowerCase()} recall is stronger than your ${TYPES[worst[0]].name.toLowerCase()} recall. ${TYPES[worst[0]].name} needs more attention.`);
  }
  if (improved + newly) lines.push(`${improved + newly} ${improved + newly === 1 ? 'relationship' : 'relationships'} moved forward this session.`);
  if (!missed.length && mine.length) lines.push('Every first attempt was correct.');
  if (attention.length) lines.push('Your next Smart Practice session will prioritise these questions.');
  return { newly, improved, attention, recommendation: lines.join(' ') || 'Keep going: every session adds evidence.' };
}

export { levelIndex, poolState };
