// The glue between the practice screens and the mastery model: it reads and saves the user's stored data.
import { data, save } from '../storage.js';
import { setExclusionCheck } from '../generators.js';
import { recordAttempt } from './model.js';
import { isExcluded } from './prefs.js';
import { relOfPrompt } from './migrate.js';
import { noteFactorAnswer } from '../factors/progress.js';

export const M = () => data.mastery;

// Exclusions apply to every exercise that builds a question from a fact.
setExclusionCheck(rel => Boolean(rel) && isExcluded(data.mastery, rel));

// Counts the first attempt at a question. Questions that cannot be placed in the repository are ignored.
export function noteAttempt({ id, q, ok, ms, assisted, session, missed, hinted }) {
  const rel = q.rel || (q.factId ? relOfPrompt(q.skill, q.factId, q.prompt) : null);
  let counted = false;
  if (rel || q.supp) counted = recordAttempt(data.mastery, { id, rel: rel || undefined, supp: rel ? undefined : q.supp, ok, ms, assisted, session });
  // Factor-pair questions also feed the pair records used by Finding all factors (Learn and Test).
  if (q.fp || q.fps) counted = noteFactorAnswer(data.factorLearn, { q, ok, ms, assisted, id, missed, hinted }) || counted;
  if (counted) save();
  return counted;
}
