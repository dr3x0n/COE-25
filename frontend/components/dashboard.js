// Dashboard layout: titled sections of link cards, with optional live stats from the API.
import { el, html } from '../js/utils/dom.js';
import { api } from '../js/services/api.js';
import { cardGrid, heading } from './ui.js';
import { dataView } from './data-view.js';

/** cards: [path, title, text, iconName] */
export const cardSection = (title, cards) => [
  title ? heading(title) : null,
  cardGrid(cards.map(([path, t, text, iconName]) => ({ path, title: t, text, iconName }))),
];

/** Backend shape: { stats: [{ label, value }] } */
export const statsView = (area, params) => dataView({
  load: () => api.dashboard(area, params),
  isEmpty: (d) => !d?.stats?.length,
  empty: { title: 'No activity yet', text: 'Figures appear here when there is real data.', iconName: 'chart' },
  render: (d) => el(html`<div class="grid">${d.stats.map((s) => html`<div class="card"><h3>${s.value}</h3><p>${s.label}</p></div>`)}</div>`),
}).node;
