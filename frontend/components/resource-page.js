// The one list screen behind most pages: tabs, search, scope picker, create modal, table or cards.
import { el, html } from '../js/utils/dom.js';
import { can, scopesFor } from '../js/auth/permissions.js';
import { ROLE_PERMISSIONS } from '../js/auth/roles.js';
import { itemsOf } from '../js/services/api.js';
import { dataView } from './data-view.js';
import { dataTable } from './table.js';
import { cardGrid, button, row } from './ui.js';
import { tabs, searchBox, select, toolbar } from './filters.js';
import { createForm } from './form.js';
import { openModal, confirmModal } from './modal.js';
import { toast, toastError } from './toast.js';

/** Scopes to choose between. Empty when the user holds an unscoped (platform-wide) grant. */
function scopeOptions(session, perm) {
  if (!session || !perm) return [];
  const grants = (r) => ROLE_PERMISSIONS[r]?.some((p) => p === '*' || p === perm);
  if (session.assignments.some((a) => !a.scope && grants(a.role))) return [];
  return ['class', 'club', 'department', 'course'].flatMap((t) => scopesFor(session, perm, t));
}

export function resourcePage(cfg, ctx) {
  const state = { tab: cfg.tabs?.[0], q: '' };
  const scopes = scopeOptions(ctx.session, cfg.scopePerm || ctx.route.perm);
  if (scopes.length) { state.scope_id = scopes[0].id; state.scope_type = scopes[0].type; }
  const allowed = (perm) => !perm || can(ctx.session, perm, state.scope_id);

  const done = (msg) => { toast(msg, 'success'); view.reload(); };
  const run = async (fn, msg) => { try { await fn(); done(msg); } catch (e) { toastError(e); } };

  const formModal = (title, submitLabel, fields, values, save) => {
    const form = createForm({ fields, submitLabel, panel: false, onSubmit: async (v, fd) => {
      if (scopes.length) { v.scope_id = state.scope_id; v.scope_type = state.scope_type; fd.set('scope_id', v.scope_id); fd.set('scope_type', v.scope_type); }
      await save(fields.some((f) => f.type === 'file') ? fd : v);
      modal.close();
      done('Saved.');
    } });
    form.setValues(values);
    const modal = openModal(title, form);
  };

  const rowActions = () => (cfg.actions || []).filter((a) => allowed(a.perm)).map((a) => ({
    label: a.label,
    run: (item) => {
      if (a.kind === 'edit') formModal(`Edit ${cfg.noun}`, 'Save changes', cfg.fields, item, (body) => cfg.api.update(item.id, body));
      else if (a.kind === 'delete') confirmModal(a.label, `${a.label} this ${cfg.noun}? This cannot be undone.`, a.label,
        () => run(() => cfg.api.remove(item.id), 'Removed.'));
      else if (a.confirm) confirmModal(a.label, a.confirm, a.label, () => run(() => cfg.api.action(item.id, a.name), 'Done.'));
      else run(() => cfg.api.action(item.id, a.name), 'Done.');
    },
  }));

  const columns = cfg.columns;
  const view = dataView({
    load: () => cfg.api.list({ q: state.q, filter: state.tab && state.tab !== 'All' ? state.tab.toLowerCase() : '', scope_id: state.scope_id, scope_type: state.scope_type }),
    empty: cfg.empty,
    // Tables keep their headings and show the state inside the body.
    wrap: columns ? (n) => dataTable({ columns, caption: cfg.plural, placeholder: n }) : undefined,
    render: (data) => {
      const items = itemsOf(data);
      if (columns) return dataTable({ columns, rows: items, actions: rowActions(), caption: cfg.plural });
      const actions = rowActions();
      return cardGrid(items.map((item) => ({
        ...cfg.card(item),
        actions: actions.map((a) => button(a.label, () => a.run(item), 'alt small')),
      })));
    },
  });

  const top = [
    cfg.create && allowed(cfg.createPerm) && button(cfg.create, () =>
      formModal(cfg.create, cfg.create, cfg.fields, {}, (body) => (cfg.submit || cfg.api.create)(body)), '', 'plus'),
    ...(cfg.extra?.({ reload: view.reload, run }) || []),
  ].filter(Boolean);

  const controls = toolbar(
    cfg.search !== false && searchBox(cfg.plural, (q) => { state.q = q; view.reload(); }),
    scopes.length > 1 && select('Choose scope', scopes.map((s) => [s.id, s.name || s.id]), (id) => {
      state.scope_id = id; state.scope_type = scopes.find((s) => s.id === id).type; view.reload();
    }),
  );
  return [
    scopes.length ? el(html`<p class="lead">Managing: ${scopes.map((s) => s.name || s.id).join(', ')}</p>`) : null,
    cfg.tabs ? tabs(cfg.tabs, (t) => { state.tab = t; view.reload(); }) : null,
    controls.children.length ? controls : null,
    top.length ? row(...top) : null,
    view.node,
  ];
}
