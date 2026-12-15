// A modal sheet (bottom sheet on phones, side panel on desktop), styled like the Rules & Tips guide.
import { esc } from '../ui.js';

const closeIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

export function openSheet({ title, subtitle = '', html = '', onClose }) {
  document.querySelector('dialog.sheet')?.close();
  const dialog = document.createElement('dialog');
  dialog.className = 'guide sheet';
  dialog.setAttribute('aria-labelledby', 'sheet-title');
  dialog.innerHTML = `<header class="rg-head"><div><h2 id="sheet-title">${esc(title)}</h2>${subtitle ? `<p class="muted">${esc(subtitle)}</p>` : ''}</div>
    <button type="button" class="icon" data-close aria-label="Close">${closeIcon}</button></header>
    <div class="rg-scroll sheet-body">${html}</div>`;
  document.body.append(dialog);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    window.removeEventListener('hashchange', leave);
    dialog.remove();
    onClose?.();
  };
  const leave = () => {
    dialog.close();
    finish();
  };
  dialog.querySelector('[data-close]').onclick = leave;
  dialog.addEventListener('click', e => {
    if (e.target === dialog) leave();
  });
  dialog.addEventListener('close', finish);
  window.addEventListener('hashchange', leave);
  dialog.showModal();
  return { dialog, body: dialog.querySelector('.sheet-body'), close: leave };
}

// A short message with an optional action, such as Undo. It never blocks anything.
export function toast(message, { label, action, ms = 9000 } = {}) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(message)}</span>${label ? `<button type="button">${esc(label)}</button>` : ''}`;
  document.body.append(el);
  const timer = setTimeout(() => el.remove(), ms);
  el.querySelector('button')?.addEventListener('click', () => {
    clearTimeout(timer);
    el.remove();
    action();
  });
}
