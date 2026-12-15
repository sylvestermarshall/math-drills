export const app = document.querySelector('#app');
export const $ = selector => document.querySelector(selector);
export const $$ = selector => document.querySelectorAll(selector);
export const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const time = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
export const seconds = ms => (ms === null ? '—' : `${(ms / 1000).toFixed(1)}s`);
export const option = (value, label, current) => `<option value="${value}" ${String(value) === String(current) ? 'selected' : ''}>${label}</option>`;

export function heading(kicker, title, description = '') {
  return `<div class="page-heading"><p class="eyebrow">${kicker}</p><h1>${title}</h1>${description ? `<p class="subtitle">${description}</p>` : ''}</div>`;
}

export function statsMarkup(stats) {
  return `<div class="stats">
    <div><strong>${stats.attempts}</strong><span>Questions practised</span></div>
    <div><strong>${stats.attempts ? `${stats.accuracy}%` : '—'}</strong><span>First-try accuracy</span></div>
    <div><strong>${stats.best}</strong><span>Best streak</span></div>
    <div><strong>${time(stats.duration)}</strong><span>Practice time</span></div>
  </div>`;
}
