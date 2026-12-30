// Client-side checks are for usability only. The backend must validate everything again.
export function validate(values, fields) {
  const errors = {};
  for (const f of fields) {
    const v = values[f.name];
    const text = typeof v === 'string' ? v.trim() : v;
    const empty = f.type === 'file' ? !(v && v.size) : !text;
    if (f.required !== false && empty) errors[f.name] = `${f.label} is required.`;
    else if (empty) continue;
    else if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) errors[f.name] = 'Enter a valid email address.';
    else if (f.minLength && String(v).length < f.minLength) errors[f.name] = `Use at least ${f.minLength} characters.`;
    else if (f.match && v !== values[f.match]) errors[f.name] = 'Passwords do not match.';
    else if (f.type === 'file' && f.maxMb && v.size > f.maxMb * 1048576) errors[f.name] = `File must be under ${f.maxMb} MB.`;
  }
  return errors;
}
