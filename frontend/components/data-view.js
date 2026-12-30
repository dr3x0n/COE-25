import { el } from '../js/utils/dom.js';
import { loadingState, errorState, emptyState } from './states.js';

const NOT_CONNECTED = 'Backend not connected: no live data can be shown.';

/** Loads data and shows exactly one of: loading, error, empty, content. */
export function dataView({ load, render, empty, isEmpty = (d) => !(Array.isArray(d) ? d : d?.items)?.length, wrap = (n) => n }) {
  const node = el('<div aria-live="polite"></div>');
  let latest = 0;
  const show = (child) => node.replaceChildren(child);
  async function reload() {
    const run = ++latest;
    show(wrap(loadingState()));
    try {
      const data = await load();
      if (run !== latest) return;
      show(isEmpty(data) ? wrap(emptyState(empty)) : render(data));
    } catch (err) {
      if (run !== latest) return;
      if (err.name === 'NotConnectedError') show(wrap(emptyState({ ...empty, note: NOT_CONNECTED })));
      else show(wrap(errorState(err.message, reload)));
    }
  }
  reload();
  return { node, reload };
}
