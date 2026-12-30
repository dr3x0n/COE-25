import { el, html } from '../js/utils/dom.js';

/** columns: [[key, heading]]; actions: [{ label, run(row) }] */
export function dataTable({ columns, rows = [], actions = [], caption, placeholder }) {
  const node = el(html`<div class="scroll" tabindex="0"><table><caption class="sr-only">${caption}</caption>
    <thead><tr>${columns.map(([, h]) => html`<th scope="col">${h}</th>`)}${actions.length && rows.length ? html`<th scope="col">Actions</th>` : ''}</tr></thead>
    <tbody></tbody></table></div>`);
  const body = node.querySelector('tbody');
  if (placeholder) {
    const tr = el('<tr><td class="state"></td></tr>');
    tr.firstElementChild.colSpan = columns.length;
    tr.firstElementChild.append(placeholder);
    body.append(tr);
  }
  for (const item of rows) {
    const tr = el(html`<tr>${columns.map(([k]) => html`<td>${Array.isArray(item[k]) ? item[k].join(', ') : item[k] ?? '—'}</td>`)}</tr>`);
    if (actions.length) {
      const td = el('<tr><td></td></tr>').firstElementChild;
      for (const a of actions) {
        const b = el(html`<button type="button" class="btn alt small">${a.label}</button>`);
        b.addEventListener('click', () => a.run(item));
        td.append(b);
      }
      tr.append(td);
    }
    body.append(tr);
  }
  return node;
}
