// Starts a short session on named relationships (Practise now, Focus recall, Review mistakes).
import { startSession } from '../practice.js';
import { relQuestion, arrange } from '../mastery/selection.js';
import { famOfRel } from '../mastery/families.js';

export function startRelations(rels, { title, mode = 'review', onDone }) {
  const order = arrange(rels.map(rel => ({ rel, fam: famOfRel(rel) })), Math.random);
  const queue = order.map(item => ({ q: relQuestion(item.rel), b: 0 }));
  startSession({
    queue, blocks: [{ skill: mode, name: title, settings: {} }], mode, title,
    onFinish: (result, navigate) => navigate && onDone?.(result)
  });
}

// Asks saved questions again, as they were (Review mistakes for questions outside the 20 × 20 repository).
export function startQuestions(questions, { title, onDone }) {
  startSession({
    queue: questions.map(q => ({ q: structuredClone(q), b: 0 })), blocks: [{ skill: 'review', name: title, settings: {} }], mode: 'review', title,
    onFinish: (result, navigate) => navigate && onDone?.(result)
  });
}
