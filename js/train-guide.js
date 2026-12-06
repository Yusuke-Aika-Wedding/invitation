/* Expand the route recommendations supplied for the invitation. */
(() => {
  'use strict';
  const toggle = document.getElementById('trainGuideToggle');
  const panel = document.getElementById('trainGuidePanel');
  if (!toggle || !panel) return;
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    panel.inert = !open;
    panel.setAttribute('aria-hidden', String(!open));
    panel.classList.toggle('is-open', open);
  });
})();
