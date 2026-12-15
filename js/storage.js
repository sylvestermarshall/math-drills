import { defaultSelection } from './facts.js';
import { aggregateSessions, importHistory } from './stats.js';
import { emptyMastery } from './mastery/model.js';
import { migrate } from './mastery/migrate.js';
import { emptyFactorLearn, normaliseFactorSettings } from './factors/progress.js';
import { emptyConcepts, normaliseConcepts } from './concepts/progress.js';

// The key and version are unchanged: new fields are only ever added, so existing data
// loads as it is, and an older copy of the app would not discard it.
const KEY = 'math-drills-v1';
const blank = () => ({ version: 1, settings: {}, sessions: [], incorrect: {}, theme: 'light', lastSkill: 'multiplication', selections: {}, facts: {}, factsImported: false, mastery: emptyMastery(), factorLearn: emptyFactorLearn(), concepts: emptyConcepts() });

export let storageAvailable = true;

export function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw === null) return blank();
    const value = JSON.parse(raw);
    if (value?.version === 1) {
      const loaded = { ...blank(), ...value };
      // New fields are only ever added: whatever the saved mastery data lacks is filled in.
      loaded.mastery = { ...emptyMastery(), ...(loaded.mastery || {}) };
      loaded.factorLearn = { ...emptyFactorLearn(), ...(loaded.factorLearn || {}) };
      loaded.factorLearn.settings = normaliseFactorSettings(loaded.factorLearn.settings);
      loaded.concepts = normaliseConcepts(loaded.concepts);
      return loaded;
    }
  } catch {
    storageAvailable = false;
  }
  // Keep a copy of anything unreadable before it can be overwritten.
  try {
    if (raw !== null) localStorage.setItem(`${KEY}-unreadable`, raw);
  } catch {
    storageAvailable = false;
  }
  return blank();
}

export const data = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
}

if (importHistory(data) && data.sessions.length) save();
if (migrate(data.mastery, data.facts)) save();

// Shared practice configuration, one per topic.
export const selectionFor = topic => ({ ...defaultSelection(), ...data.selections[topic] });

export const aggregate = skill => aggregateSessions(data.sessions.filter(s => !skill || s.skill === skill));
