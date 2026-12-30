import { el, html, raw } from '../js/utils/dom.js';
import { icon } from '../js/icons.js';

const ORDER = ['Public', 'Authentication', 'Student', 'Leadership', 'Administration'];

/** Lists only routes the current session may open. */
export function renderSidebar(host, routes, activePath) {
  host.replaceChildren(el(html`<div>${ORDER.map((section) => {
    const items = routes.filter((r) => r.section === section);
    return items.length ? html`<h4>${section}</h4>${items.map((r) => html`
      <a href="#${r.path}" ${r.path === activePath ? raw('aria-current="page"') : ''}>${raw(icon(r.icon))}${r.title}</a>`)}` : '';
  })}</div>`));
}
