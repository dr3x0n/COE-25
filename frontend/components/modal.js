import { el, html, raw } from '../js/utils/dom.js';
import { icon } from '../js/icons.js';
import { button } from './ui.js';

export function openModal(title, content) {
  const dialog = el(html`<dialog aria-label="${title}"><div class="panel">
    <div class="dialog-head"><h3>${title}</h3><button type="button" class="icon-btn" aria-label="Close">${raw(icon('x'))}</button></div></div></dialog>`);
  dialog.firstElementChild.append(content);
  dialog.querySelector('.icon-btn').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
export const closeModals = () => document.querySelectorAll('dialog').forEach((d) => d.close());

export function confirmModal(title, message, confirmLabel, onConfirm) {
  const body = el(html`<div><p>${message}</p><br></div>`);
  const ok = button(confirmLabel, async () => {
    ok.disabled = true;
    try { await onConfirm(); dialog.close(); } finally { ok.disabled = false; }
  });
  body.append(ok, button('Cancel', () => dialog.close(), 'alt'));
  const dialog = openModal(title, body);
}
