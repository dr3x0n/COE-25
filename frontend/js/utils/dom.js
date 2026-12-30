// `html` escapes every interpolated value unless it is already Safe.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Safe(String(s));
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ESC[c]);
const part = (v) => {
  if (v == null || v === false) return '';
  if (Array.isArray(v)) return v.map(part).join('');
  return v instanceof Safe ? v.s : esc(v);
};
export const html = (strings, ...values) =>
  new Safe(strings.reduce((out, s, i) => out + s + (i < values.length ? part(values[i]) : ''), ''));

export function el(markup) {
  const t = document.createElement('template');
  t.innerHTML = String(markup).trim();
  return t.content.firstElementChild;
}
export function fragment(...nodes) {
  const f = document.createDocumentFragment();
  for (const n of nodes.flat()) {
    if (!n) continue;
    if (n instanceof Node) f.append(n);
    else { const t = document.createElement('template'); t.innerHTML = String(n); f.append(t.content); }
  }
  return f;
}
export function debounce(fn, ms = 300) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
