// Round-based ordering: every item is served exactly once per round. Repeats of missed
// questions are extras, served after the round without using up scheduled places.
import { shuffle, randomInt } from './math.js';

export function createScheduler({ items, order = 'shuffled', rounds = 1, idOf = item => item.id, planRound = () => null }) {
  let round = 0;
  let position = 0;
  let pending = [];
  const extras = [];
  let lastId = null;

  function startRound() {
    round++;
    const ordered = order === 'shuffled' ? shuffle(items) : [...items];
    // A fresh shuffle must not open with the fact that just closed the previous round.
    if (order === 'shuffled' && ordered.length > 1 && idOf(ordered[0]) === lastId) {
      const other = randomInt(1, ordered.length - 1);
      [ordered[0], ordered[other]] = [ordered[other], ordered[0]];
    }
    const plan = planRound(ordered);
    pending = ordered.map(item => ({ item, truth: plan?.get(idOf(item)) }));
  }

  return {
    perRound: items.length,
    total: rounds * items.length,
    addExtra(question, id) {
      extras.push({ question, id });
    },
    next() {
      if (!items.length) return null;
      if (!pending.length && extras.length) {
        const index = Math.max(0, extras.findIndex(extra => extra.id !== lastId));
        const [extra] = extras.splice(index, 1);
        lastId = extra.id;
        return { extra: true, question: extra.question, round, position };
      }
      if (!pending.length) {
        if (rounds && round >= rounds) return null;
        startRound();
      }
      const entry = pending.shift();
      lastId = idOf(entry.item);
      position++;
      return { ...entry, extra: false, round, position };
    }
  };
}

// Decides which items are asked as true statements in each round: about half of them,
// with no item getting the same answer more than twice running.
export function createTruthPlanner(canBeFalse = () => true, idOf = item => item.id) {
  const runs = new Map();
  return items => {
    const plan = new Map();
    const free = [];
    let trues = 0;
    for (const item of items) {
      const run = runs.get(idOf(item));
      if (!canBeFalse(item) || (run?.value === false && run.count >= 2)) {
        plan.set(idOf(item), true);
        trues++;
      } else if (run?.value === true && run.count >= 2) {
        plan.set(idOf(item), false);
      } else {
        free.push(item);
      }
    }
    const target = items.length % 2 ? Math.floor(items.length / 2) + randomInt(0, 1) : items.length / 2;
    for (const item of shuffle(free)) {
      const value = trues < target;
      if (value) trues++;
      plan.set(idOf(item), value);
    }
    for (const [id, value] of plan) {
      const run = runs.get(id);
      runs.set(id, { value, count: run?.value === value ? run.count + 1 : 1 });
    }
    return plan;
  };
}
