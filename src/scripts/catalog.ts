import type { RuntimeId } from '../lib/plugins';
import { skillInput } from '../lib/skillInput';
import { searchRank } from '../lib/searchRank';

const catalog = document.querySelector<HTMLElement>('[data-catalog]')!;
const search = catalog.querySelector<HTMLInputElement>('[data-catalog-search]')!;
const runtime = catalog.querySelector<HTMLSelectElement>('#runtime')!;
const filters = Array.from(catalog.querySelectorAll<HTMLInputElement>('input[type=radio]'));
const toggle = catalog.querySelector<HTMLButtonElement>('#toggle-filters')!;
const summary = catalog.querySelector<HTMLElement>('[data-catalog-count]')!;
const clear = catalog.querySelector<HTMLButtonElement>('[data-catalog-clear]')!;
const empty = catalog.querySelector<HTMLElement>('[data-catalog-empty]')!;
const excluded = catalog.querySelector<HTMLElement>('#excluded')!;
const list = catalog.querySelector<HTMLElement>('#catalog-grid')!;
const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-catalog-item]'), row => {
  const name = row.querySelector<HTMLElement>('.name')!;
  const { type, group, plugin, portable } = row.dataset;
  const title = name.textContent!;
  const description = row.querySelector<HTMLElement>('.desc')!.dataset.description;
  return {
    row, name, title, portable, facets: { type, group, plugin },
    text: `${description} ${group} ${plugin}`,
    claude: group === 'reference' ? `use ${title}` : title,
  };
});

const url = new URL(location.href);
const params = url.searchParams;
// Older catalog links also exposed agents as a namespace.
if (params.get('group') === 'agent') params.set('type', 'agent');
search.value = params.get('q') ?? '';
runtime.value = Array.from(runtime.options).find(o => o.value === params.get('runtime'))?.value ?? 'claude-code';
for (const radio of filters) {
  if (radio.value === params.get(radio.name)?.toLowerCase()) radio.checked = true;
}

const keys = ['type', 'plugin', 'group'] as const;
type Key = typeof keys[number];

function update() {
  const query = search.value.trim().toLowerCase();
  const active = filters.filter(r => r.checked && r.value !== 'all');
  const ranked = rows.map(item => ({
    ...item,
    rank: searchRank(query, item.title, item.portable, item.text),
  })).filter(item => item.rank);
  const matches = runtime.value === 'claude-code' ? ranked : ranked.filter(item => item.portable);

  // A facet counts matches with the other filters applied, never its own selection.
  for (const key of keys) {
    const others = active.filter(r => r.name !== key);
    const candidates = matches.filter(item => others.every(r => item.facets[r.name as Key] === r.value));
    for (const radio of filters.filter(r => r.name === key)) {
      const count = radio.value === 'all' ? candidates.length
        : candidates.filter(item => item.facets[key] === radio.value).length;
      radio.disabled = !count && !radio.checked && radio.value !== 'all';
      radio.parentElement!.querySelector('.count')!.textContent = String(count);
    }
  }

  const selected = (item: typeof rows[number]) => active.every(r => item.facets[r.name as Key] === r.value);
  const results = matches.filter(selected).sort((a, b) => b.rank - a.rank);
  const hidden = ranked.filter(selected).length - results.length;
  excluded.hidden = !hidden;
  excluded.querySelector('span')!.textContent = hidden === 1 ? '1 match requires Claude Code.' : `${hidden} matches require Claude Code.`;
  for (const item of rows) item.row.hidden = true;
  for (const item of results) {
    item.row.hidden = false;
    list.append(item.row);
  }
  summary.textContent = `${results.length} ${results.length === 1 ? 'result' : 'results'}`;
  empty.hidden = results.length > 0 || hidden > 0;
  clear.hidden = !active.length && !query;
  toggle.querySelector('span')!.textContent = active.length ? `Filters (${active.length})` : 'Filters';
  catalog.querySelector<HTMLElement>('#selected')!.textContent = active.map(r => r.dataset.label).join(' · ');

  for (const key of keys) params.delete(key);
  for (const radio of active) params.set(radio.name, radio.value);
  if (query) params.set('q', search.value.trim()); else params.delete('q');
  if (runtime.value !== 'claude-code') params.set('runtime', runtime.value); else params.delete('runtime');
  if (url.href !== location.href) history.replaceState(null, '', url);
}

function changeRuntime() {
  const id = runtime.value as RuntimeId;
  for (const { row, name, claude, portable } of rows) {
    name.textContent = portable ? skillInput(id, claude, portable) : claude;
    const button = row.querySelector('button')!;
    if (button.textContent !== 'Copy') button.textContent = 'Copy';
  }
  catalog.dataset.runtime = id;
  update();
}

function openFilters(open: boolean) {
  toggle.setAttribute('aria-expanded', String(open));
  catalog.toggleAttribute('data-expanded', open);
}

toggle.addEventListener('click', () => openFilters(!catalog.hasAttribute('data-expanded')));
catalog.querySelector('#apply-filters')!.addEventListener('click', () => {
  openFilters(false);
  toggle.focus();
});
catalog.querySelectorAll('[data-catalog-clear]').forEach(button => button.addEventListener('click', () => {
  for (const radio of filters) radio.checked = radio.value === 'all';
  search.value = '';
  openFilters(false);
  update();
  search.focus();
}));
for (const radio of filters) {
  radio.addEventListener('change', update);
  radio.addEventListener('keydown', event => {
    if (event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const enabled = filters.filter(r => r.name === radio.name && !r.disabled);
    const target = enabled[event.key === 'Home' ? 0 : enabled.length - 1];
    target.focus();
    target.click();
  });
}
search.addEventListener('input', update);
runtime.addEventListener('change', changeRuntime);
excluded.querySelector('button')!.addEventListener('click', () => {
  runtime.value = 'claude-code';
  changeRuntime();
  runtime.focus();
});
changeRuntime();
catalog.setAttribute('data-ready', '');
