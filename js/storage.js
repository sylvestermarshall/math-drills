import { defaultSelection } from './facts.js';
import { aggregateSessions, importHistory } from './stats.js';

// The key and version are unchanged: new fields are only ever added, so existing data
// loads as it is, and an older copy of the app would not discard it.
const KEY = 'math-drills-v1';
const blank = () => ({ version: 1, settings: {}, sessions: [], incorrect: {}, theme: 'light', lastSkill: 'multiplication', selections: {}, facts: {}, factsImported: false });

export let storageAvailable = true;

export function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw === null) return blank();
    const value = JSON.parse(raw);
    if (value?.version === 1) return { ...blank(), ...value };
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

// Shared practice configuration, one per topic.
export const selectionFor = topic => ({ ...defaultSelection(), ...data.selections[topic] });

export const aggregate = skill => aggregateSessions(data.sessions.filter(s => !skill || s.skill === skill));
