// Fact-by-fact performance: a filterable table and a per-fact breakdown.
import { buildFacts, factFromId, validateSelection } from '../facts.js';
import { skills, getSkill } from '../skills.js';
import { factSummary, sortFacts, exerciseIds, SORTS } from '../stats.js';
import { data, selectionFor } from '../storage.js';
import { app, $, $$, esc, seconds, option, heading } from '../ui.js';

const filters = { scope: 'selection', table: 'all', skill: 'all', sort: 'numerical' };
const STATUS = { attention: 'Needs attention', slow: 'Slow to recall', ok: '', unproven: 'Few attempts' };
const label = fact => `${fact.table} × ${fact.multiplier}`;
const percent = value => (value === null ? '—' : `${value}%`);
const marker = status => (STATUS[status] ? `<span class="status status-${status}">${STATUS[status]}</span>` : '');

function rows() {
  let facts;
  if (filters.scope === 'selection') {
    const selection = selectionFor('foundations');
    facts = validateSelection(selection) ? [] : buildFacts(selection);
  } else {
    facts = Object.keys(data.facts).map(factFromId).filter(Boolean);
  }
  if (filters.table !== 'all') facts = facts.filter(f => f.table === Number(filters.table));
  const skill = filters.skill === 'all' ? null : filters.skill;
  return sortFacts(facts.map(fact => ({ fact, summary: factSummary(data.facts, fact.id, skill) })), filters.sort);
}

export function performance() {
  const tables = [...new Set([...Object.keys(data.facts).map(id => factFromId(id)?.table), ...selectionFor('foundations').tables])]
    .filter(Boolean)
    .sort((a, b) => a - b);
  if (filters.table !== 'all' && !tables.includes(Number(filters.table))) filters.table = 'all';
  app.innerHTML = `<a class="back" href="#skills">All foundational skills</a>
    ${heading('FACT PERFORMANCE', 'Know your facts.', 'See which facts come instantly and which still take work.')}
    <section class="panel">
      <div class="filters">
        <label>Show<select name="scope">${option('selection', 'Current selection', filters.scope)}${option('all', 'All practised facts', filters.scope)}</select></label>
        <label>Table<select name="table">${option('all', 'All tables', filters.table)}${tables.map(n => option(n, `Table of ${n}`, filters.table)).join('')}</select></label>
        <label>Exercise<select name="skill">${option('all', 'All combined', filters.skill)}${skills.map(s => option(s.id, s.name, filters.skill)).join('')}</select></label>
        <label>Sort by<select name="sort">${Object.entries(SORTS).map(([v, l]) => option(v, l, filters.sort)).join('')}</select></label>
      </div>
      <div id="fact-table"></div>
    </section>`;
  $$('.filters select').forEach(el => (el.onchange = () => {
    filters[el.name] = el.value;
    renderTable();
  }));
  renderTable();
}

function renderTable() {
  const list = rows();
  $('#fact-table').innerHTML = list.length
    ? `<table class="facts"><thead><tr><th>Fact</th><th>Attempts</th><th>Accuracy</th><th>Avg. time</th></tr></thead><tbody>
        ${list.map(({ fact, summary }) => `<tr class="row-${summary.status}"><td><a href="#fact/${fact.id}">${label(fact)}</a>${marker(summary.status)}</td><td>${summary.attempts}</td><td>${percent(summary.accuracy)}</td><td>${seconds(summary.average)}</td></tr>`).join('')}
      </tbody></table>`
    : '<div class="empty"><p class="muted">No facts to show for these filters yet.</p></div>';
}

export function factDetail(id) {
  const fact = factFromId(id || '');
  if (!fact) {
    location.hash = 'facts';
    return;
  }
  const overall = factSummary(data.facts, fact.id);
  const exercises = exerciseIds(data.facts, fact.id).map(skill => ({ skill: getSkill(skill), summary: factSummary(data.facts, fact.id, skill) }));
  const figures = [
    ['Attempts', overall.attempts], ['Correct first try', overall.correct], ['Incorrect first try', overall.incorrect],
    ['Skipped', overall.skipped], ['Revealed', overall.revealed], ['Accuracy', percent(overall.accuracy)],
    ['Average time', seconds(overall.average)], ['Median correct', seconds(overall.median)], ['Fastest correct', seconds(overall.fastest)],
    ['Most recent', seconds(overall.last)], ['Average when correct', seconds(overall.averageCorrect)], ['Average when incorrect', seconds(overall.averageIncorrect)],
    ['Correct streak', overall.streak], ['Last practised', overall.lastDate ? new Date(overall.lastDate).toLocaleDateString() : '—']
  ];
  app.innerHTML = `<a class="back" href="#facts">All facts</a>
    ${heading('MATHEMATICAL FACT', `${fact.table} × ${fact.multiplier} = ${fact.product.toLocaleString('en-US')}`)}
    ${overall.attempts ? '' : '<p class="muted">You have not practised this fact yet.</p>'}
    <section class="panel"><h2>Overall ${marker(overall.status)}</h2>
      <dl class="figures">${figures.map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join('')}</dl>
      ${overall.falseMisses ? `<p class="muted">${overall.falseMisses} of the incorrect answers were on false examples. These do not count towards the “Needs attention” marker.</p>` : ''}
    </section>
    ${exercises.length ? `<section class="panel"><h2>By exercise</h2>
      <table class="facts"><thead><tr><th>Exercise</th><th>Attempts</th><th>Accuracy</th><th>Avg. time</th></tr></thead><tbody>
      ${exercises.map(({ skill, summary }) => `<tr class="row-${summary.status}"><td>${skill.name}<small>${skill.kind === 'recall' ? 'Direct recall' : 'Recognition'}</small>${marker(summary.status)}</td><td>${summary.attempts}</td><td>${percent(summary.accuracy)}</td><td>${seconds(summary.average)}</td></tr>`).join('')}
      </tbody></table></section>
    <section class="panel"><h2>Recent attempts</h2><div class="review-list">
      ${overall.recent.map(item => `<div><span>${esc(item.prompt)}<small>${getSkill(item.skill).name} · ${new Date(item.at).toLocaleString()}</small></span><strong>${item.result}${item.ms === undefined ? '' : ` · ${seconds(item.ms)}`}</strong></div>`).join('')}
    </div></section>` : ''}`;
}
