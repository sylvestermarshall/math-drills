export const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
export function shuffle(items) { const result = [...items]; for (let i = result.length - 1; i > 0; i--) { const j = randomInt(0, i); [result[i], result[j]] = [result[j], result[i]]; } return result; }
export const pick = items => items[randomInt(0, items.length - 1)];
export const divisible = (n, d) => d !== 0 && n % d === 0;
export function factors(n) { const result = []; for (let i = 1; i * i <= n; i++) if (n % i === 0) { result.push(i); if (i !== n / i) result.push(n / i); } return result.sort((a,b) => a-b); }
export const multiples = (n, count) => Array.from({length: count}, (_,i) => n * (i+1));
export const isPrime = n => n > 1 && factors(n).length === 2;
export function primeFactors(n) { const out = []; for (let p = 2; p * p <= n; p++) while (n % p === 0) { out.push(p); n /= p; } if (n > 1) out.push(n); return out; }
export function hcf(a,b) { while (b) [a,b] = [b,a%b]; return Math.abs(a); }
export const lcm = (a,b) => a && b ? Math.abs(a*b)/hcf(a,b) : 0;
export const power = (base, exponent) => base ** exponent;
