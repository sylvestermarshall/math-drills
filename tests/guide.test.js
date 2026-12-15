import test from 'node:test';
import assert from 'node:assert/strict';
import { rules, patterns, stages, tips, pickExample } from '../js/data/divisibilityGuide.js';

const allExamples = () => rules.flatMap(r => [[r.d, r.example], ...(r.shortcuts || []).flatMap(s => s.examples.map(e => [r.d, e]))]);

// Evaluates a plain arithmetic line such as "32 − (2 × 2) = 28" and checks both sides agree.
function arithmeticHolds(line) {
  if (!/^[\d,\s+×÷−()=-]+$/.test(line) || !line.includes('=')) return null;
  const values = line.replace(/,/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').split('=').map(part => Function(`return (${part})`)());
  return values.every(v => Math.abs(v - values[0]) < 1e-9);
}

test('all twenty rules are present, in order, with an example', () => {
  assert.deepEqual(rules.map(r => r.d), Array.from({ length: 20 }, (_, i) => i + 1));
  for (const r of rules) assert.ok(r.summary && r.rule && r.example, `rule ${r.d}`);
});

test('every example gives the right verdict, and so does its alternative', () => {
  for (const [d, ex] of allExamples()) {
    for (const e of [ex, ex.alt]) {
      assert.ok(e, `an alternative exists for ${d} / ${ex.number}`);
      assert.equal(e.number % d === 0, e.result, `${e.number} ÷ ${d}`);
    }
    assert.notEqual(ex.alt.number, ex.number);
  }
});

test('every arithmetic line in an example is correct', () => {
  let checked = 0;
  for (const [, ex] of allExamples()) {
    for (const e of [ex, ex.alt]) {
      for (const line of e.lines) {
        const ok = arithmeticHolds(line.replace(/ ✓$/, ''));
        if (ok === null) continue;
        checked++;
        assert.ok(ok, `${e.number}: ${line}`);
      }
    }
  }
  assert.ok(checked > 60, `only ${checked} lines checked`);
});

test('highlighted digits are real positions in the number', () => {
  for (const [, ex] of allExamples()) {
    for (const e of [ex, ex.alt]) {
      const n = String(e.number).length;
      assert.ok(!e.mark?.tail || e.mark.tail <= n);
      assert.ok((e.mark?.ignore || []).every(i => i >= 0 && i < n));
    }
  }
});

test('halving examples really halve', () => {
  for (const [, ex] of allExamples()) {
    for (const e of [ex, ex.alt]) {
      for (const line of e.lines.filter(l => l.includes('→') && !l.includes('='))) {
        const chain = line.split('→').map(s => Number(s.trim()));
        chain.slice(1).forEach((v, i) => assert.equal(v * 2, chain[i], line));
      }
    }
  }
});

test('the guide never shows an example about the current question', () => {
  for (const [, ex] of allExamples()) {
    assert.equal(pickExample(ex, ex.number), ex.alt);
    assert.equal(pickExample(ex, ex.alt.number), ex);
    assert.equal(pickExample(ex, undefined), ex);
  }
});

test('shortcuts, pattern groups, stages and tips are all present', () => {
  const shortcuts = rules.flatMap(r => (r.shortcuts || []).map(s => [r.d, s.title]));
  assert.equal(shortcuts.length, 13);
  assert.deepEqual(rules.filter(r => r.shortcuts).map(r => [r.d, r.shortcuts.length]), [[3, 2], [4, 3], [6, 1], [8, 1], [9, 2], [11, 1], [12, 1], [15, 1], [18, 1]]);
  assert.equal(patterns.length, 7);
  assert.equal(stages.length, 7);
  assert.equal(tips.items.length, 12);
});

test('the combined-rule groups use coprime factors', () => {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const group = patterns.find(p => p.title.startsWith('Combine'));
  for (const [d, text] of group.rows) {
    const [a, b] = text.match(/\d+/g).map(Number);
    assert.equal(gcd(a, b), 1);
    assert.equal(a * b, Number(d));
  }
});
