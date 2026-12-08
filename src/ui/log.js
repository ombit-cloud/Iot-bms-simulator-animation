import { $ } from '../core/utils.js';

/* event log */
function logEvent(text, kind = '', tag = '') {
  const box = $('#log');
  const d = document.createElement('div');
  d.className = kind;
  d.innerHTML = (tag ? `<b>${tag}</b>` : '') + text;
  box.prepend(d);
  while (box.children.length > 7) box.lastChild.remove();
  setTimeout(() => {
    d.style.transition = 'opacity .8s';
    d.style.opacity = '0';
    setTimeout(() => d.remove(), 900);
  }, 9000);
}

export { logEvent };
