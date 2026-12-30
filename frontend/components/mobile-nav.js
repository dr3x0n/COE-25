// Turns the sidebar into a drawer on small screens (same pattern as the design reference).
export function initMobileNav(sidebar, backdrop) {
  const burger = () => document.getElementById('burger');
  const setOpen = (open, refocus) => {
    sidebar.classList.toggle('open', open);
    backdrop.hidden = !open;
    burger()?.setAttribute('aria-expanded', String(open));
    if (open) sidebar.querySelector('a')?.focus({ preventScroll: true });
    else if (refocus) burger()?.focus();
  };
  document.addEventListener('click', (e) => { if (e.target.closest('#burger')) setOpen(!sidebar.classList.contains('open')); });
  backdrop.addEventListener('click', () => setOpen(false, true));
  sidebar.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sidebar.classList.contains('open')) setOpen(false, true); });
  matchMedia('(min-width:801px)').addEventListener('change', () => setOpen(false));
  return () => setOpen(false);
}
