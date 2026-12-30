import { el, html, raw } from '../js/utils/dom.js';
import { icon } from '../js/icons.js';

export function emptyState({ title, text, note, iconName = 'inbox', actions = [] }) {
  const node = el(html`<div class="empty">${raw(icon(iconName))}<h3>${title}</h3><p>${text}</p>
    ${note ? html`<p class="note">${note}</p>` : ''}<div></div></div>`);
  node.lastElementChild.append(...actions.filter(Boolean));
  return node;
}
export const loadingState = (label = 'Loading…') =>
  el(html`<div class="empty" role="status">${raw(icon('loader', 'spin'))}<p>${label}</p></div>`);

export function errorState(message, retry) {
  const node = emptyState({ title: 'Something went wrong', text: message, iconName: 'alert',
    actions: retry ? [el('<button type="button" class="btn">Try again</button>')] : [] });
  node.setAttribute('role', 'alert');
  node.querySelector('button')?.addEventListener('click', retry);
  return node;
}
