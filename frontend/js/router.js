import { checkAccess } from './auth/permissions.js';

export function parseHash(hash = location.hash) {
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  return { path: path.replace(/\/+$/, '') || '/', query: new URLSearchParams(query) };
}
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

export function matchRoute(routes, path) {
  for (const route of routes) {
    const names = [];
    const pattern = route.path.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; });
    const m = path.match(new RegExp(`^${pattern}$`));
    if (m) return { route, params: Object.fromEntries(names.map((n, i) => [n, safeDecode(m[i + 1])])) };
  }
  return null;
}
/** Routes to list in the sidebar for this session. */
export const navRoutes = (routes, session) => routes.filter((r) =>
  r.nav !== false && checkAccess(r, session) === 'ok' && (!r.when || (session && r.when(session))));
