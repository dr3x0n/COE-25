import { el, html, raw } from '../js/utils/dom.js';
import { icon } from '../js/icons.js';
import { can } from '../js/auth/permissions.js';
import { PREVIEWS, previewAllowed } from '../js/auth/preview.js';

export function renderNavbar(host, session, { onPreview }) {
  host.replaceChildren(el(html`<nav class="topbar" aria-label="Top">
    <button type="button" class="sm" id="burger" aria-label="Menu" aria-controls="sidebar" aria-expanded="false">${raw(icon('menu'))}</button>
    <a class="brand" href="#/">COE25 HUB</a>
    ${previewAllowed() ? html`<select class="sm" id="preview" aria-label="Preview layout as role">
      ${Object.entries(PREVIEWS).map(([k, t]) => html`<option value="${k}">${matchMedia('(max-width:480px)').matches ? '' : 'View as: '}${t}</option>`)}</select>` : ''}
    ${!session ? html`<a class="sm" href="#/login">Log in</a>` : html`
      ${can(session, 'notifications.view') ? html`<a class="sm" href="#/app/notifications" aria-label="Notifications">${raw(icon('bell'))}</a>` : ''}
      <a class="sm" href="#/app/profile" aria-label="My profile">${raw(icon('user'))}</a>`}
  </nav>`));
  const select = host.querySelector('#preview');
  if (select) {
    select.value = session?.preview || 'guest';
    select.addEventListener('change', () => onPreview(select.value));
  }
}
