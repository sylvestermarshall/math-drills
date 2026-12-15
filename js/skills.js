export const formats = {
  numeric: 'Numerical input',
  blank: 'Fill in the blank',
  boolean: 'Yes / No',
  choice: 'Single choice',
  multi: 'Multiple selection',
  rapid: 'Rapid recognition',
  steps: 'Rule steps',
  mixed: 'Mix compatible formats'
};

// kind: 'recall' asks for a number from memory, 'recognition' asks the user to judge one.
export const skills = [
  { id: 'multiplication', kind: 'recall', icon: '×', name: 'Multiplication recall', description: 'Make your times tables second nature.', example: '7 × 8 = ?', formats: ['numeric', 'choice', 'blank'] },
  {
    id: 'division', kind: 'recall', icon: '÷', name: 'Division recall', description: 'Find the quotient, without hesitation.', example: '56 ÷ 7 = ?', formats: ['numeric', 'choice'],
    option: { key: 'direction', label: 'Divide by', values: { table: 'The table number (117 ÷ 9)', multiplier: 'The multiplier (117 ÷ 13)', both: 'Both directions' } }
  },
  { id: 'divisibility', kind: 'recognition', icon: '∣', name: 'Divisibility recognition', description: 'Spot numbers that divide exactly.', example: 'Is 72 divisible by 8?', formats: ['boolean', 'rapid'] },
  { id: 'rules', kind: 'recognition', icon: '≡', name: 'Divisibility rules', description: 'Apply the rules for your selected tables.', example: 'Is 144 divisible by 9?', formats: ['boolean', 'rapid', 'steps'] },
  { id: 'factors', kind: 'recognition', icon: 'ƒ', name: 'Factor recognition', description: 'Recognise the building blocks of a number.', example: 'Is 6 a factor of 42?', formats: ['boolean', 'rapid'] },
  { id: 'multiples', kind: 'recognition', icon: '+', name: 'Multiple recognition', description: 'Recognise numbers in a times table.', example: 'Is 45 a multiple of 9?', formats: ['boolean', 'rapid'] },
  { id: 'all-factors', kind: 'recognition', icon: '{ }', name: 'Finding all factors', description: 'Find every number that divides exactly.', example: 'Select all factors of 24.', formats: ['multi'] },
  { id: 'find-multiples', kind: 'recall', icon: '…', name: 'Finding multiples', description: 'Move confidently along a times table.', example: 'The 5th positive multiple of 7?', formats: ['numeric', 'choice'] },
  {
    id: 'pairs', kind: 'recall', icon: '□', name: 'Factor pairs', description: 'Complete the pair that makes the product.', example: '6 × ___ = 48', formats: ['blank', 'choice'],
    option: { key: 'missing', label: 'Missing number', values: { multiplier: 'The multiplier (9 × ___)', table: 'The table number (___ × 13)', both: 'Both positions' } }
  }
];

export const getSkill = id => skills.find(s => s.id === id);

export const formatChoices = skill => [...skill.formats, ...(skill.formats.length > 1 ? ['mixed'] : [])];

export const DURATIONS = [0, 1, 3, 5, 10, 15];

export function defaultSettings(skill) {
  const settings = { format: skill.formats[0], duration: 0, questionTimer: 0, feedback: 180, repeat: false, review: false };
  if (skill.option) settings[skill.option.key] = Object.keys(skill.option.values)[0];
  return settings;
}

// Older versions stored more per-skill fields (ranges, tables, question count). They are
// ignored here, and any value that is no longer valid falls back to the default.
export function settingsFor(skill, saved = {}) {
  const settings = defaultSettings(skill);
  for (const key of Object.keys(settings)) {
    if (saved[key] !== undefined) settings[key] = saved[key];
  }
  if (!formatChoices(skill).includes(settings.format)) settings.format = skill.formats[0];
  if (skill.option && !skill.option.values[settings[skill.option.key]]) settings[skill.option.key] = Object.keys(skill.option.values)[0];
  if (validateSettings(skill, settings)) return defaultSettings(skill);
  return settings;
}

export function validateSettings(skill, s) {
  if (!formatChoices(skill).includes(s.format)) return 'Choose a supported exercise format.';
  if (!DURATIONS.includes(s.duration)) return 'Choose a valid time limit.';
  if (!Number.isFinite(s.questionTimer) || s.questionTimer < 0 || s.questionTimer > 300) return 'Question timer must be 0–300 seconds.';
  if (!Number.isFinite(s.feedback) || s.feedback < 0 || s.feedback > 1500) return 'Feedback duration must be 0–1,500 ms.';
  return '';
}
