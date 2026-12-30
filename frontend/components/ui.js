// Small shared elements: buttons, links, cards, photo slot, document panel.
import { el, html, raw } from '../js/utils/dom.js';
import { icon } from '../js/icons.js';

export function button(label, onClick, variant = '', iconName) {
  const b = el(html`<button type="button" class="btn ${variant}">${iconName ? raw(icon(iconName)) : ''}${label}</button>`);
  b.addEventListener('click', onClick);
  return b;
}
export const link = (path, label, variant = '') => el(html`<a class="btn ${variant}" href="#${path}">${label}</a>`);
export const row = (...nodes) => { const d = el('<div></div>'); d.append(...nodes.filter(Boolean)); return d; };

/** cards: [{ path?, title, text, iconName?, actions? }] */
export function cardGrid(cards) {
  const grid = el('<div class="grid"></div>');
  for (const c of cards) {
    const tag = c.path ? 'a' : 'article';
    const node = el(html`<${raw(tag)} class="card">${c.iconName ? raw(icon(c.iconName)) : ''}<h3>${c.title}</h3><p>${c.text || ''}</p></${raw(tag)}>`);
    if (c.path) node.href = `#${c.path}`;
    if (c.actions?.length) { const a = el('<div class="actions"></div>'); a.append(...c.actions); node.append(a); }
    grid.append(node);
  }
  return grid;
}
export const photo = (label) => el(html`<div class="photo">${label} – DIT photo slot</div>`);
export const lead = (text) => el(html`<p class="lead">${text}</p>`);
export const heading = (text) => el(html`<h2>${text}</h2>`);
export const docPanel = (sections) => el(html`<div class="panel doc"><p><b>Draft outline.</b> Needs review before launch.</p>
  ${sections.map(([h, p]) => html`<h3>${h}</h3><p>${p}</p>`)}</div>`);
