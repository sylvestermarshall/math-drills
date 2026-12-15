// Every threshold of Conceptual Learning lives here. Nothing else in js/concepts hardcodes one.
export const CONCEPT_CONFIG = {
  schemaMajor: 1,
  // Revision stages, in days. A concept moves up one stage per successful delayed recall.
  intervals: [1, 3, 7, 14, 30, 60, 90],
  lapseStagesDropped: 2,
  recentWindow: 10,
  // Level requirements. "questions" and "angles" are capped by what the concept actually has.
  familiar: { attempts: 4, days: 2, accuracy: 0.75, questions: 3 },
  mastered: { attempts: 8, days: 3, accuracy: 0.9, questions: 4, angles: 3, delayed: 1 },
  revision: { window: 5, accuracy: 0.6 },
  weak: { window: 5, accuracy: 0.75 },
  // Wrong answers return as a different question after this many other questions (inclusive).
  revisitGap: [2, 4],
  maxRevisitsPerConcept: 2,
  recentQuestions: 6,
  guidedBlock: 3,        // questions asked about a new concept before Guided Learning moves on
  guidedReviewEvery: 3,  // every Nth Guided question may revisit a due or weak concept instead
  lessonHintAfterMisses: 2,
  lengths: [1, 3, 5, 10, 15, 20, 0],
  defaultLength: 5,
  maxApplied: 400,
  maxHistory: 30
};

export const LEVELS = ['unstarted', 'learning', 'developing', 'familiar', 'mastered', 'revision'];
export const LEVEL_NAMES = { unstarted: 'Unstarted', learning: 'Learning', developing: 'Developing', familiar: 'Familiar', mastered: 'Mastered', revision: 'Needs revision' };
export const DIFFICULTY_NAMES = { 1: 'Fundamental', 2: 'Basic', 3: 'Intermediate', 4: 'Challenging', 5: 'Advanced' };
export const TYPE_NAMES = { yes_no: 'Yes / No', single_choice: 'Single choice', multiple_choice: 'Select all that apply' };
export const angleName = a => { const s = String(a).replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
