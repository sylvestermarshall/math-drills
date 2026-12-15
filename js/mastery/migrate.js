// Derives relationship records from the per-question history the app already holds (data.facts).
// Only what can be read reliably is used: the recent attempts kept for each fact and exercise. Nothing is invented.
import { recordAttempt, localDate } from './model.js';
import { inRepo, relId } from './families.js';

const RESULTS = ['correct', 'incorrect', 'skipped', 'revealed'];

// The relationship a saved prompt belongs to, or null when it cannot be told with certainty.
export function relOfPrompt(skill, factIdText, prompt) {
  const fact = /^mul:(\d+)x(\d+)$/.exec(factIdText);
  if (!fact) return null;
  const [a, b] = [Number(fact[1]), Number(fact[2])];
  if (skill === 'multiplication') return inRepo(a, b) ? relId('M', a, b) : null;
  if (skill === 'division') {
    const m = /^([\d,]+) ÷ (\d+) = /.exec(prompt || '');
    if (!m) return null;
    const p = Number(m[1].replace(/,/g, ''));
    const d = Number(m[2]);
    return p === a * b && p % d === 0 && inRepo(d, p / d) ? relId('D', d, p / d) : null;
  }
  if (skill === 'pairs') {
    const first = /^(\d+) × _+ = /.exec(prompt || '');
    const second = /^_+ × (\d+) = /.exec(prompt || '');
    if (first && Number(first[1]) === a) return inRepo(a, b) ? relId('F', a, b) : null;
    if (second && Number(second[1]) === b) return inRepo(a, b) ? relId('G', a, b) : null;
  }
  return null;
}

export function migrate(m, facts) {
  if (m.migrated) return false;
  const items = [];
  for (const [id, entry] of Object.entries(facts || {})) {
    for (const [skill, stat] of Object.entries(entry.exercises || {})) {
      for (const [secs, prompt, result, ms] of stat.recent || []) {
        const rel = relOfPrompt(skill, id, prompt);
        const outcome = RESULTS[result];
        if (!rel || outcome === 'skipped') continue;
        items.push({ rel, at: secs * 1000, ok: outcome === 'correct', assisted: outcome === 'revealed', ms: ms ?? null });
      }
    }
  }
  items.sort((x, y) => x.at - y.at);
  items.forEach((item, i) => recordAttempt(m, { id: `import:${i}`, rel: item.rel, ok: item.ok, assisted: item.assisted, ms: item.ms, session: `import:${localDate(item.at)}` }, item.at));
  m.migrated = true;
  return items.length > 0;
}
