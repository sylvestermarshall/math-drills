// The shared performance model: one record per question relationship, a transparent 0–100 score,
// and the revision schedule. Pure functions over a plain `mastery` object (see emptyMastery).
import { MASTERY as C, LEVELS } from './config.js';
import { famCore, famRels, parseRel, famOfRel } from './families.js';

export const emptyMastery = () => ({
  v: 1,
  rels: {},            // relationship id -> performance record
  supp: {},            // `${exercise}:${family}` -> { n, c, last } recognition evidence (never core mastery)
  prefs: { fam: {}, rel: {} },
  pool: {},            // family id -> { st: 'queued' | 'active', seq, added, intro }
  poolSeq: 0,
  focus: { ids: [], size: 1 },
  intro: { date: null, fams: [] },
  settings: { smart: null, study: null },
  study: null,         // an unfinished Study Mode session
  applied: [],         // ids of recent attempts already counted
  dismissed: {},
  history: [],         // short summaries of Smart Practice and Study Mode sessions
  migrated: false
});

// ---- Dates: always the user's local calendar day.
const pad = n => String(n).padStart(2, '0');
export const localDate = (ts = Date.now()) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const parts = date => date.split('-').map(Number);
export const addDays = (date, n) => {
  const [y, m, d] = parts(date);
  return localDate(new Date(y, m - 1, d + n).getTime());
};
export const daysBetween = (a, b) => {
  const utc = date => Date.UTC(...(([y, m, d]) => [y, m - 1, d])(parts(date)));
  return Math.round((utc(b) - utc(a)) / 86400000);
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const median = list => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};
export const speedOf = type => C.speed[type] || C.speed.S;

const newRec = () => ({ n: 0, c: 0, w: 0, as: 0, h: [], t: [], tm: 0, tn: 0, st: 0, bs: 0, f: null, l: null, d: [], s: 0, ls: null, dl: [], r: { s: 0, due: null, la: null, lapses: 0 } });

// attempt: { id, rel, supp: {skill, fam}, ok, ms, assisted, session }
// ok = the first answer was right · assisted = the answer was revealed, or a guide was open · ms = active time, null if untimed.
// Returns false when this attempt was already counted.
export function recordAttempt(m, a, now = Date.now()) {
  if (a.id) {
    if (m.applied.includes(a.id)) return false;
    m.applied.push(a.id);
    if (m.applied.length > 400) m.applied.splice(0, m.applied.length - 400);
  }
  const today = localDate(now);
  if (a.rel && parseRel(a.rel)) update((m.rels[a.rel] ||= newRec()), a, today, now, a.rel[0]);
  if (a.supp) {
    const rec = (m.supp[`${a.supp.skill}:${a.supp.fam}`] ||= { n: 0, c: 0, last: null });
    rec.n++;
    if (a.ok && !a.assisted) rec.c++;
    rec.last = today;
  }
  return true;
}

function update(r, a, today, now, type) {
  const independentOk = Boolean(a.ok && !a.assisted);
  const delayed = r.l !== null && daysBetween(localDate(Date.parse(r.l)), today) >= 1;
  r.n++;
  if (independentOk) r.c++;
  else r.w++;
  if (a.assisted) r.as++;
  const timed = a.ms !== null && a.ms !== undefined && !a.assisted;
  if (timed) {
    r.tm += a.ms;
    r.tn++;
    if (independentOk) r.t = [...r.t, Math.round(a.ms)].slice(-C.timesKept);
  }
  r.h = [...r.h, [Math.round(now / 1000), independentOk ? 1 : 0, timed ? Math.round(a.ms) : 0, a.assisted ? 1 : 0, delayed ? 1 : 0]].slice(-C.history);
  // A correct answer that needed help is neither success nor failure for the streak and schedule.
  const state = !a.ok || (a.assisted && !a.ok) ? 'fail' : a.assisted ? 'neutral' : 'ok';
  if (state === 'ok') {
    r.st++;
    r.bs = Math.max(r.bs, r.st);
  } else if (state === 'fail') r.st = 0;
  if (r.f === null) r.f = today;
  r.l = new Date(now).toISOString();
  if (r.d.at(-1) !== today) r.d = [...r.d, today].slice(-C.daysKept);
  if (a.session && a.session !== r.ls) {
    r.s++;
    r.ls = a.session;
  }
  if (delayed && state !== 'neutral') r.dl = [...r.dl, state === 'ok' ? 1 : 0].slice(-C.delayedKept);
  schedule(r, state, a.ms !== null && a.ms !== undefined && a.ms <= speedOf(type).comfortable, today);
}

// Spaced repetition. Stage s = successful revisions so far; the next one is due intervals[s] days after the last.
function schedule(r, state, comfortable, today) {
  const v = r.r;
  const { intervals } = C;
  if (v.due === null) {
    // Not yet learnt: the first revision is booked once the answer comes twice in a row without help.
    if (state === 'ok' && r.st >= C.learntStreak) Object.assign(v, { s: 0, due: addDays(today, intervals[0]), la: today });
    return;
  }
  if (state === 'fail') {
    v.s = Math.floor(v.s / 2);
    v.due = addDays(today, intervals[0]);
    v.la = today;
    v.lapses++;
  } else if (state === 'ok' && daysBetween(v.due, today) >= 0 && v.la !== today) {
    // Only a delayed recall can advance the schedule; repeats within the same session cannot.
    if (comfortable) {
      v.s = Math.min(v.s + 1, intervals.length);
      v.due = addDays(today, intervals[Math.min(v.s, intervals.length - 1)]);
    } else {
      v.due = addDays(today, intervals[Math.max(0, v.s - 1)]);
    }
    v.la = today;
  }
}

// ---- Scoring
const weighted = list => {
  // list is oldest first; newer entries count more.
  let total = 0;
  let sum = 0;
  [...list].reverse().forEach((value, i) => {
    const w = C.decay ** i;
    total += w;
    sum += w * value;
  });
  return total ? sum / total : 0;
};

export function relStatus(r, type, today = localDate()) {
  if (!r || !r.n) return { level: 'none', score: null, attempts: 0, assessing: false };
  const accuracy = weighted(r.h.map(e => e[1]));
  const med = median(r.t.slice(-10));
  const sp = speedOf(type);
  const speed = med === null ? 0 : clamp((sp.slow - med) / (sp.slow - sp.fast), 0, 1);
  const consistency = 0.6 * (Math.min(r.st, 6) / 6) + 0.4 * (Math.min(r.d.length, 3) / 3);
  const retention = r.dl.length ? weighted(r.dl.slice(-5)) : 0;
  const w = C.weights;
  const score = Math.round(100 * (w.accuracy * accuracy + w.speed * speed + w.consistency * consistency + w.retention * retention));
  const independent = r.n - r.as;
  const assessing = independent < C.minAssess;
  const req = C.mastered;
  const requirements = {
    attempts: independent >= req.attempts,
    accuracy: accuracy >= req.accuracy,
    days: r.d.length >= req.days,
    speed: med !== null && med <= sp.comfortable,
    delayed: r.dl.at(-1) === 1
  };
  let level = score >= C.bands.mastered ? 'mastered' : score >= C.bands.familiar ? 'familiar' : score >= C.bands.developing ? 'developing' : 'weak';
  if (level === 'mastered' && !Object.values(requirements).every(Boolean)) level = 'familiar';
  // Too little evidence to classify confidently: provisional, never above Developing.
  if (assessing) level = r.c === 0 && r.n >= 2 ? 'weak' : 'developing';
  const due = r.r.due !== null && daysBetween(r.r.due, today) >= 0;
  return {
    level, score, assessing, parts: { accuracy, speed, consistency, retention }, requirements,
    attempts: r.n, correct: r.c, incorrect: r.w, assisted: r.as, independent,
    lifetimeAccuracy: Math.round((100 * r.c) / r.n),
    recentAccuracy: Math.round(accuracy * 100),
    average: r.tn ? Math.round(r.tm / r.tn) : null,
    median: med,
    streak: r.st, best: r.bs, first: r.f, last: r.l, days: r.d.length, sessions: r.s,
    learnt: r.r.due !== null, due, dueDate: r.r.due, overdue: due ? daysBetween(r.r.due, today) : 0, stage: r.r.s,
    interval: r.r.due && r.r.la ? daysBetween(r.r.la, r.r.due) : null,
    recent: r.h.slice(-10).map(e => ({ at: e[0], ok: Boolean(e[1]), ms: e[2] || null, assisted: Boolean(e[3]) })),
    wrongRecently: r.h.slice(-5).filter(e => !e[1]).length
  };
}

export const levelIndex = level => LEVELS.indexOf(level);

// Overall family level from its core (multiplication and division) relationships. The weakest assessed one
// decides it, and a family with unassessed core relationships can never be Mastered.
export function famStatus(m, fam, today = localDate()) {
  const core = famCore(fam).map(id => ({ id, ...relStatus(m.rels[id], id[0], today) }));
  const attempted = core.filter(s => s.level !== 'none');
  const base = { core, coverage: [attempted.length, core.length] };
  if (!attempted.length) return { ...base, level: 'none', score: null, assessing: false };
  let level = LEVELS[Math.min(...attempted.map(s => levelIndex(s.level)))];
  if (level === 'mastered' && attempted.length < core.length) level = 'familiar';
  const score = Math.round(attempted.reduce((sum, s) => sum + s.score, 0) / attempted.length);
  return { ...base, level, score, assessing: attempted.every(s => s.assessing) };
}

// What a chart cell shows in each view.
export function cellStatus(m, view, a, b, today = localDate()) {
  const rel = type => relStatus(m.rels[`${type}:${a}x${b}`], type, today);
  if (view === 'overall') {
    const f = famStatus(m, `f${Math.min(a, b)}x${Math.max(a, b)}`, today);
    return { level: f.level, score: f.score, assessing: f.assessing, coverage: f.coverage };
  }
  if (view === 'multiplication') return rel('M');
  if (view === 'division') return rel('D');
  const list = [rel('F'), rel('G')].filter(s => s.level !== 'none');
  if (!list.length) return { level: 'none', score: null, assessing: false };
  return { level: LEVELS[Math.min(...list.map(s => levelIndex(s.level)))], score: Math.round(list.reduce((t, s) => t + s.score, 0) / list.length), assessing: list.every(s => s.assessing) };
}

export const famAttempted = (m, fam) => famRels(fam).some(id => m.rels[id]?.n);
export const famOf = famOfRel;
