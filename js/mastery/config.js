// Every tunable number of the adaptive system lives here, so thresholds can be adjusted in one place.
export const MAX = 20; // the fact repository covers 1 × 1 to 20 × 20

export const LEVELS = ['none', 'weak', 'developing', 'familiar', 'mastered'];
export const LEVEL_NAMES = { none: 'Unattempted', weak: 'Weak', developing: 'Developing', familiar: 'Familiar', mastered: 'Mastered' };

export const MASTERY = {
  // How the 0–100 score is made up.
  weights: { accuracy: 0.5, speed: 0.15, consistency: 0.2, retention: 0.15 },
  // Score bands.
  bands: { developing: 50, familiar: 75, mastered: 90 },
  history: 20,        // recent attempts kept per relationship
  decay: 0.92,        // each older attempt counts 8% less than the one after it
  minAssess: 3,       // fewer independent attempts than this is only "still assessing"
  // Evidence required before a relationship may be called Mastered.
  mastered: { attempts: 8, accuracy: 0.9, days: 3 },
  // Response times in ms. fast: full speed credit · slow: no speed credit · comfortable: needed for Mastered.
  speed: {
    M: { fast: 3000, slow: 9000, comfortable: 4500 },
    D: { fast: 4000, slow: 12000, comfortable: 6000 },
    F: { fast: 4000, slow: 12000, comfortable: 6000 },
    G: { fast: 4000, slow: 12000, comfortable: 6000 },
    S: { fast: 2500, slow: 8000, comfortable: 4000 }
  },
  intervals: [1, 3, 7, 14, 30, 60, 90], // days until each successive revision
  learntStreak: 2,    // independent correct answers in a row before the first revision is scheduled
  daysKept: 60,
  timesKept: 12,
  delayedKept: 6
};

export const SMART = {
  shares: { weak: 0.4, developing: 0.25, new: 0.2, revision: 0.15 },
  focusShare: 0.25,        // at most this share of a session is reserved for focus facts
  maxRepeats: 3,           // a relationship may be asked this often in one session when the pool is small
  maxUnstable: 5,          // this many active weak/developing families pauses new introductions
  maxOverdue: 20,          // this many overdue relationships pauses new introductions
  recognitionShare: 0.1,   // per enabled recognition exercise
  occasionalChance: 0.15
};

export const smartDefaults = () => ({
  length: 20,
  newPerDay: 1,
  exercises: { multiplication: true, division: true, pairs: true, divisibility: false, factors: false, multiples: false },
  spaced: true,
  auto: true,
  focus: true,
  timer: false
});

export const FOCUS_SIZES = [1, 2, 3, 5];

export const PREFS = { auto: 'Automatic', focus: 'Focus', normal: 'Normal', occasional: 'Occasional', exclude: 'Exclude' };
