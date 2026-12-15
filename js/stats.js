// Pure statistics. Per-fact performance is kept as running totals with a bounded history,
// independent of session logs, so it survives any change of selection.
import { skills, getSkill } from './skills.js';
import { factId } from './facts.js';

export const RECENT = 10;
export const TIMES = 30;
export const MIN_ATTEMPTS = 3;
export const SLOW_MS = 4000;

const blankStat = () => ({
  attempts: 0, correct: 0, skipped: 0, revealed: 0, falseMisses: 0,
  answeredRight: 0, rightMs: 0, answeredWrong: 0, wrongMs: 0,
  fastest: null, last: null, streak: 0, lastDate: null, times: [], recent: []
});

// attempt: { factId, skill, prompt, expected, correct, skipped, revealed, answered, ms, retries, solvedMs, at }
export function applyAttempt(facts, attempt) {
  const entry = (facts[attempt.factId] ||= { streak: 0, exercises: {} });
  const stat = (entry.exercises[attempt.skill] ||= blankStat());
  const recognition = getSkill(attempt.skill)?.kind === 'recognition';
  stat.attempts++;
  if (attempt.correct) stat.correct++;
  if (attempt.skipped) stat.skipped++;
  if (attempt.revealed) stat.revealed++;
  // Missing a false example does not show that the underlying fact is unknown.
  if (recognition && attempt.expected === false && attempt.answered && !attempt.correct) stat.falseMisses++;
  if (attempt.answered) {
    stat.last = attempt.ms;
    if (attempt.correct) {
      stat.answeredRight++;
      stat.rightMs += attempt.ms;
      stat.fastest = stat.fastest === null ? attempt.ms : Math.min(stat.fastest, attempt.ms);
      stat.times = [...stat.times, attempt.ms].slice(-TIMES);
    } else {
      stat.answeredWrong++;
      stat.wrongMs += attempt.ms;
    }
  }
  stat.streak = attempt.correct ? stat.streak + 1 : 0;
  entry.streak = attempt.correct ? entry.streak + 1 : 0;
  stat.lastDate = attempt.at;
  const result = attempt.correct ? 'correct' : attempt.skipped ? 'skipped' : attempt.answered ? 'incorrect' : 'revealed';
  stat.recent = [...stat.recent, packAttempt(attempt, result)].slice(-RECENT);
}

// History entries are stored as short arrays because there can be tens of thousands:
// [seconds since 1970, question shown, result, response ms, retries, ms until solved]
const RESULTS = ['correct', 'incorrect', 'skipped', 'revealed'];

function packAttempt(attempt, result) {
  const packed = [Math.round(Date.parse(attempt.at) / 1000), attempt.prompt, RESULTS.indexOf(result), attempt.answered ? attempt.ms : null];
  if (attempt.retries) packed.push(attempt.retries, attempt.solvedMs || null);
  return packed;
}

function unpackAttempt([at, prompt, result, ms, retries = 0, solvedMs = null]) {
  return { at: new Date(at * 1000).toISOString(), prompt, result: RESULTS[result], ms: ms ?? undefined, retries, solvedMs };
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

const total = (list, key) => list.reduce((sum, item) => sum + item[key], 0);
const ratio = (a, b) => (b ? a / b : null);

// Performance of one fact, for one exercise or (skillId null) all of them together.
export function factSummary(facts, id, skillId = null) {
  const entry = facts[id];
  const pairs = Object.entries(entry?.exercises || {}).filter(([key]) => !skillId || key === skillId);
  const stats = pairs.map(([, stat]) => stat);
  const attempts = total(stats, 'attempts');
  const correct = total(stats, 'correct');
  const skipped = total(stats, 'skipped');
  const fastest = stats.map(s => s.fastest).filter(v => v !== null);
  const recent = pairs
    .flatMap(([skill, stat]) => stat.recent.map(item => ({ ...unpackAttempt(item), skill })))
    .sort((a, b) => b.at.localeCompare(a.at));
  const summary = {
    attempts,
    correct,
    skipped,
    incorrect: attempts - correct - skipped,
    revealed: total(stats, 'revealed'),
    falseMisses: total(stats, 'falseMisses'),
    accuracy: attempts ? Math.round((correct / attempts) * 100) : null,
    average: ratio(total(stats, 'rightMs') + total(stats, 'wrongMs'), total(stats, 'answeredRight') + total(stats, 'answeredWrong')),
    averageCorrect: ratio(total(stats, 'rightMs'), total(stats, 'answeredRight')),
    averageIncorrect: ratio(total(stats, 'wrongMs'), total(stats, 'answeredWrong')),
    median: median(stats.flatMap(s => s.times)),
    fastest: fastest.length ? Math.min(...fastest) : null,
    last: recent.find(item => item.ms !== undefined)?.ms ?? null,
    streak: skillId ? (stats[0]?.streak ?? 0) : (entry?.streak ?? 0),
    lastDate: recent[0]?.at ?? null,
    recent: recent.slice(0, RECENT)
  };
  summary.status = status(summary, pairs, skillId);
  return summary;
}

// 'unproven' (too few attempts to judge), 'attention', 'slow' or 'ok'.
function status(summary, pairs, skillId) {
  const evidence = summary.attempts - summary.falseMisses;
  if (evidence < MIN_ATTEMPTS) return 'unproven';
  if (summary.correct / evidence < 0.8) return 'attention';
  // Across exercises only direct recall says how fluent a fact is; selecting many factors is slow by nature.
  const timed = pairs.filter(([key]) => (skillId ? key !== 'all-factors' : getSkill(key)?.kind === 'recall'));
  const times = timed.flatMap(([, stat]) => stat.times);
  return times.length >= MIN_ATTEMPTS && median(times) > SLOW_MS ? 'slow' : 'ok';
}

export const exerciseIds = (facts, id) => skills.map(s => s.id).filter(skill => facts[id]?.exercises[skill]);

export const SORTS = {
  numerical: 'Numerical order',
  lowest: 'Lowest accuracy',
  highest: 'Highest accuracy',
  slowest: 'Slowest average time',
  fastest: 'Fastest average time',
  mistakes: 'Most mistakes',
  least: 'Least practised'
};

export function sortFacts(rows, sort) {
  const numerical = (a, b) => a.fact.table - b.fact.table || a.fact.multiplier - b.fact.multiplier;
  // Facts with too little data go last when ranking by accuracy or speed.
  const ranked = (value, direction) => (a, b) => {
    const thin = row => row.summary.attempts < MIN_ATTEMPTS || value(row) === null;
    return thin(a) - thin(b) || (thin(a) ? 0 : (value(a) - value(b)) * direction) || numerical(a, b);
  };
  const compare = {
    numerical,
    lowest: ranked(r => r.summary.accuracy, 1),
    highest: ranked(r => r.summary.accuracy, -1),
    slowest: ranked(r => r.summary.average, -1),
    fastest: ranked(r => r.summary.average, 1),
    mistakes: (a, b) => b.summary.incorrect - a.summary.incorrect || numerical(a, b),
    least: (a, b) => a.summary.attempts - b.summary.attempts || numerical(a, b)
  };
  return [...rows].sort(compare[sort] || numerical);
}

// Totals for one session. Older sessions stored every record; newer ones store totals.
export function sessionTotals(session) {
  if (session.totals) return session.totals;
  const records = session.records || [];
  const timed = records.filter(r => !r.skipped);
  return {
    attempts: records.length,
    correct: records.filter(r => r.correct).length,
    incorrect: records.filter(r => !r.correct && !r.skipped).length,
    skipped: records.filter(r => r.skipped).length,
    timed: timed.length,
    ms: timed.reduce((sum, r) => sum + r.ms, 0),
    fastest: timed.length ? Math.min(...timed.map(r => r.ms)) : null
  };
}

export function sessionMissed(session) {
  if (session.missed) return session.missed;
  const missed = (session.records || []).filter(r => !r.correct && !r.skipped).map(r => r.question);
  return [...new Map(missed.map(q => [q.key, q])).values()];
}

export function aggregateSessions(sessions) {
  const totals = sessions.map(sessionTotals);
  const attempts = total(totals, 'attempts');
  const correct = total(totals, 'correct');
  return {
    sessions: sessions.length,
    attempts,
    correct,
    accuracy: attempts ? Math.round((correct / attempts) * 100) : 0,
    best: Math.max(0, ...sessions.map(s => s.best)),
    duration: total(sessions, 'duration'),
    last: sessions.at(-1)?.date
  };
}

// Old records from these exercises stored the exact table (a) and multiplier (b).
const TABLE_SKILLS = ['multiplication', 'division', 'pairs', 'find-multiples'];

export function factIdOfSavedQuestion(q) {
  if (q.factId) return q.factId;
  const { a, b } = q.data || {};
  return TABLE_SKILLS.includes(q.skill) && Number.isInteger(a) && Number.isInteger(b) ? factId(a, b) : null;
}

// One-time import of genuine per-question history. Sessions themselves are left untouched.
export function importHistory(data) {
  if (data.factsImported) return false;
  for (const session of data.sessions) {
    for (const record of session.records || []) {
      const id = record.question && factIdOfSavedQuestion(record.question);
      if (!id) continue;
      // Old records cannot tell a reveal from a wrong answer, so both count as answered.
      applyAttempt(data.facts, {
        factId: id, skill: record.question.skill, prompt: record.question.prompt,
        correct: record.correct, skipped: record.skipped, revealed: false,
        answered: !record.skipped, ms: record.ms, at: session.date
      });
    }
  }
  data.factsImported = true;
  return true;
}
