import { el, html, raw } from '../js/utils/dom.js';
import { validate } from '../js/utils/validate.js';
import { toast, toastError } from './toast.js';

let uid = 0;
const control = (f, id) => {
  const attrs = raw(`id="${id}" name="${f.name}" aria-describedby="${id}-e"${f.required === false ? '' : ' required'}`);
  if (f.type === 'textarea') return html`<textarea ${attrs} rows="3"></textarea>`;
  if (f.type === 'select') return html`<select ${attrs}><option value="">Choose…</option>${f.options.map((o) => {
    const [v, t] = Array.isArray(o) ? o : [o, o];
    return html`<option value="${v}">${t}</option>`;
  })}</select>`;
  return html`<input ${attrs} type="${f.type || 'text'}" autocomplete="${f.autocomplete || 'off'}" accept="${f.accept || ''}">`;
};

/**
 * fields: [{ name, label, type, required, options, minLength, match, maxMb, value }]
 * onSubmit(values, formData) must throw on failure; input is then kept.
 */
export function createForm({ fields, submitLabel, onSubmit, success, extra = [], panel = true, reset = false }) {
  const prefix = `f${++uid}`;
  const form = el(html`<form class="${panel ? 'panel' : ''}" novalidate>
    ${fields.map((f) => html`<label for="${prefix}-${f.name}">${f.label}${f.required === false ? ' (optional)' : ''}
      ${control(f, `${prefix}-${f.name}`)}<span class="field-error" id="${prefix}-${f.name}-e"></span></label>`)}
    <button type="submit" class="btn">${submitLabel}</button></form>`);
  form.append(...extra);
  const setValues = (values) => {
    for (const f of fields) if (f.type !== 'file' && values?.[f.name] != null) form.elements[f.name].value = values[f.name];
  };
  setValues(Object.fromEntries(fields.filter((f) => f.value != null).map((f) => [f.name, f.value])));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    const data = new FormData(form);
    const values = Object.fromEntries(data);
    const errors = validate(values, fields);
    for (const f of fields) {
      form.elements[f.name].setAttribute('aria-invalid', String(Boolean(errors[f.name])));
      form.querySelector(`#${prefix}-${f.name}-e`).textContent = errors[f.name] || '';
    }
    const first = Object.keys(errors)[0];
    if (first) return form.elements[first].focus();
    submit.disabled = true;
    try {
      await onSubmit(values, data);
      if (success) toast(success, 'success');
      if (reset) form.reset();
    } catch (err) {
      toastError(err);
    } finally {
      submit.disabled = false;
    }
  });
  form.setValues = setValues;
  return form;
}
