// Everyday Math: a static reference page rendered from js/data/everydayMath.js.
import { intro, principles, places, reminder, icons } from '../data/everydayMath.js';
import { app, esc, heading } from '../ui.js';

const pad = n => String(n).padStart(2, '0');

const block = b => {
  if (b.label) return `<h4 class="em-label">${esc(b.label)}</h4>`;
  if (b.math) return `<div class="em-math">${b.math.map(line => `<span>${esc(line)}</span>`).join('')}</div>`;
  return `<p>${esc(b.text)}</p>`;
};

const card = (p, i) => `<article class="em-card">
  <div class="em-top"><span class="skill-icon">${icons[p.icon]}</span><span class="em-num">${pad(i + 1)}</span></div>
  <h2>${esc(p.question)}</h2>
  <span class="em-skill">${esc(p.skill)}</span>
  <p class="em-summary">${esc(p.summary)}</p>
  ${p.note ? `<p class="muted">${esc(p.note)}</p>` : ''}
  <details class="em-more" open><summary>Questions to ask yourself</summary>
    <ul>${p.prompts.map(q => `<li>${esc(q)}</li>`).join('')}</ul></details>
  <details class="em-more"><summary>Example: ${esc(p.example.title)}</summary>
    <div class="em-example">${p.example.blocks.map(block).join('')}</div></details>
</article>`;

export function everydayMath() {
  app.innerHTML = `${heading('REFERENCE', esc(intro.title), esc(intro.subtitle))}
    <p class="em-intro">${esc(intro.text)}</p>
    <div class="em-grid">${principles.map(card).join('')}</div>
    <section class="panel em-places"><h2>${esc(places.title)}</h2>
      <ul>${places.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>
    <section class="em-reminder"><p class="em-lines">${reminder.lines.map(l => `<span>${esc(l)}</span>`).join('')}</p>
      ${reminder.text.map(t => `<p class="muted">${esc(t)}</p>`).join('')}</section>`;
}

// A compact entry point for the home page.
export const everydayCardMarkup = () => `<a class="topic-card em-entry" href="#everyday"><div class="topic-symbol">${icons.grid}</div><div><span class="eyebrow">REFERENCE · NO SCORING</span><h2>Everyday Math</h2><p>Three questions to practise mathematical thinking on the numbers and patterns you notice around you.</p><span class="text-link">Open the guide</span></div></a>`;
