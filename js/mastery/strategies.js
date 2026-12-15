// Deterministic mental strategies for a multiplication fact. Every line is plain arithmetic
// that tests/mastery.test.js evaluates, so a strategy can never state something false.
const tens = n => Math.floor(n / 10) * 10;

export function strategies(x, y) {
  const a = Math.min(x, y);
  const b = Math.max(x, y);
  const p = a * b;
  const out = [];
  if (a === 1) out.push({ title: 'Multiplying by 1', lines: [`${b} × 1 = ${b}`, 'Any number times 1 stays the same.'] });
  if (a === 2) out.push({ title: 'Double it', lines: [`Double ${b}:`, `${b} + ${b} = ${p}`] });
  if (b === 10 || a === 10) {
    const n = a === 10 ? b : a;
    out.push({ title: 'Multiplying by 10', lines: [`${n} × 10 = ${n * 10}`, 'Write the number and add a zero.'] });
  }
  if (a === 5 && b !== 10) out.push({ title: 'Half of ten times', lines: [`${b} × 10 = ${b * 10}`, `Half of ${b * 10} = ${p}`] });
  if (a === 9 && b !== 10) out.push({ title: 'One ten less', lines: [`${b} × 10 = ${b * 10}`, `${b * 10} − ${b} = ${p}`] });
  if (a === 11 && b !== 10) out.push({ title: 'Ten plus one', lines: [`${b} × 10 = ${b * 10}`, `${b * 10} + ${b} = ${p}`] });
  if (b > 10) {
    const t = tens(b);
    const o = b - t;
    const lines = [`${a} × ${t} = ${a * t}`];
    if (o > 0) lines.push(`${a} × ${o} = ${a * o}`, `${a * t} + ${a * o} = ${p}`);
    out.push({ title: 'Split into tens and ones', lines });
  } else if (b > 5 && a > 2) {
    out.push({ title: 'Split around 5', lines: [`${a} × 5 = ${a * 5}`, `${a} × ${b - 5} = ${a * (b - 5)}`, `${a * 5} + ${a * (b - 5)} = ${p}`] });
  }
  if (a > 1 && b > 2) out.push({ title: 'Use the neighbouring fact', lines: [`${a} × ${b - 1} = ${a * (b - 1)}`, `${a * (b - 1)} + ${a} = ${p}`] });
  return out.slice(0, 3);
}

// The four relationships to say out loud for this fact.
export const related = (x, y) => {
  const p = x * y;
  const lines = [`${x} × ${y} = ${p}`];
  if (x !== y) lines.push(`${y} × ${x} = ${p}`);
  lines.push(`${p} ÷ ${x} = ${y}`);
  if (x !== y) lines.push(`${p} ÷ ${y} = ${x}`);
  return lines;
};
