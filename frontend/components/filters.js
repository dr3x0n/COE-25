import { el, html, debounce } from '../js/utils/dom.js';

export function tabs(options, onChange, label = 'Filter') {
  const node = el(html`<div class="tabs" role="group" aria-label="${label}">
    ${options.map((o, i) => html`<button type="button" class="sm" aria-pressed="${!i}" data-value="${o}">${o}</button>`)}</div>`);
  node.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    node.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    onChange(b.dataset.value);
  });
  return node;
}

export function searchBox(what, onChange) {
  const input = el(html`<input type="search" placeholder="Search ${what}" aria-label="Search ${what}">`);
  input.addEventListener('input', debounce(() => onChange(input.value.trim())));
  return input;
}

export function select(label, options, onChange) {
  const node = el(html`<select aria-label="${label}">${options.map(([v, t]) => html`<option value="${v}">${t}</option>`)}</select>`);
  node.addEventListener('change', () => onChange(node.value));
  return node;
}

export const toolbar = (...nodes) => { const d = el('<div class="toolbar"></div>'); d.append(...nodes.filter(Boolean)); return d; };
