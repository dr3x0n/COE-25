import { el, html, raw } from '../js/utils/dom.js';
import { icon } from '../js/icons.js';

const ICONS = { info: 'info', success: 'check', error: 'alert' };
export function toast(message, type = 'info') {
  const host = document.getElementById('toasts');
  const node = el(html`<div class="toast ${type}">${raw(icon(ICONS[type]))}<span>${message}</span></div>`);
  host.append(node);
  while (host.children.length > 3) host.firstElementChild.remove();
  setTimeout(() => node.remove(), 4500);
}

/** One wording for every failed action, so nothing ever looks like it succeeded. */
export function toastError(err) {
  if (err?.name === 'NotConnectedError') toast('Nothing was sent or saved: the backend is not connected yet.', 'error');
  else toast(err?.message || 'Something went wrong.', 'error');
}
