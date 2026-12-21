// The settings sheet: the shared menu (ui/panel.js) in a dialog over the page, with its head: the
// name, the Pause control (Moving, Still, Hidden), the language (a globe) and close. A window in
// the middle on a desktop, a sheet along the bottom on a phone, in the menu's own colors (its
// theme: ui/theme.js). Escape, the close button or a click beside it closes it, and focus goes back
// to where it was. The menu is mounted the first time the sheet opens.
import { addStyles } from '../ui/styles.js';
import { mountSettings } from '../ui/panel.js';
import { languageList } from '../ui/app-page.js';
import { THEME_CSS, readLook, applyTheme } from '../ui/theme.js';
import { icon } from '../ui/dom.js';
import { t } from '../ui/strings.js';
import { language } from '../engine/i18n.js';

// The Pause control: [value, label key, hint key]. The choice lasts for the visit (embed.js).
const MOTIONS = [['moving', 'motionMoving', 'motionMovingHint'], ['still', 'motionStill', 'motionStillHint'], ['hidden', 'motionHidden', 'motionHiddenHint']];

const CSS = THEME_CSS + `
.sheet {
  pointer-events: auto; box-sizing: border-box;
  width: min(1040px, calc(100vw - 32px)); max-width: none; height: min(744px, calc(100vh - 32px)); height: min(744px, calc(100dvh - 32px)); max-height: none;
  margin: auto; padding: 0; overflow: hidden; border: 0; border-radius: 18px; background: var(--frame); color: var(--ink);
  box-shadow: 0 24px 70px rgba(0, 0, 0, .35), 0 0 0 1px var(--line-2);
  font: 13.5px/1.45 "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif;
}
.sheet[open] { display: flex; flex-direction: column; }
.sheet::backdrop { background: rgba(12, 16, 24, .32); pointer-events: auto; }
.sheet-head { position: relative; z-index: 40; flex: none; display: flex; align-items: center; gap: 10px; padding: 10px 10px 4px 18px; }
.sheet-head h2 { flex: 1; margin: 0; font-size: 15px; font-weight: 700; }
.motion { display: inline-flex; gap: 2px; padding: 3px; border-radius: 11px; background: var(--top-seg); box-shadow: 0 0 0 1px var(--line); }
.motion label { position: relative; display: block; cursor: pointer; }
.motion input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.motion span { display: block; padding: 5px 11px; border-radius: 8px; font-size: 12.5px; color: var(--muted); white-space: nowrap; }
.motion label:hover span { color: var(--ink); }
.motion input:checked + span { color: var(--acc-text); font-weight: 600; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
.motion input:focus-visible + span { outline: 2px solid var(--acc-line); outline-offset: 1px; }
.icon-btn { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 8px; margin: 0; border: 0; border-radius: 10px;
  background: none; color: var(--muted); font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.icon-btn:hover, .icon-btn[aria-expanded="true"] { color: var(--ink); background: var(--hover); }
.icon-btn:focus-visible { outline: 2px solid var(--acc-line); outline-offset: 2px; }
.icon-btn .ic { display: inline-grid; }
.languages { position: absolute; right: 50px; top: 46px; width: min(340px, calc(100vw - 24px)); padding: 12px; display: grid; gap: 8px; border-radius: 14px;
  background: var(--popover); box-shadow: var(--shadow-pop), 0 0 0 1px var(--line-2); }
.languages[hidden] { display: none; }
.languages h3 { margin: 0; font-size: 13px; font-weight: 650; }
.languages .langs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.languages .lang-system { grid-column: 1 / -1; }
.languages .lang { width: 100%; display: flex; align-items: center; gap: 9px; padding: 8px 10px; border: 0; border-radius: 10px; color: var(--ink-2); font-family: inherit; font-size: 13px; text-align: left;
  background: var(--pop-well); cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.languages .lang i { flex: none; width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--dim); }
.languages .lang.on { color: var(--ink); font-weight: 600; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
.languages .lang.on i { box-shadow: inset 0 0 0 4px var(--acc); }
.languages .lang:focus-visible { outline: 2px solid var(--acc-line); outline-offset: 2px; }
.sheet-body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.sheet-loading { margin: 24px 20px; color: var(--muted); }
@media (max-width: 640px) {
  .sheet { width: 100%; max-width: 100%; height: 88vh; height: 88dvh; margin: auto 0 0; border-radius: 18px 18px 0 0; }
  .sheet-head { gap: 6px; padding: 10px 8px 6px 14px; }
  .sheet-head h2 { display: none; }
  .motion { flex: 1; }
  .motion label { flex: 1; }
  .motion span { padding: 5px 6px; text-align: center; }
  .languages { right: 8px; }
}
`;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

// The focused element, looking into open shadow roots (the page's own widgets, our opener).
function focused() {
  let node = document.activeElement;
  while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement;
  return node;
}

// showMe(id, key, options): how the page plays a Show me (embed.js); the runtime's own without one.
export function createSheet({ root, runtime, nonce, motion, setMotion, showMe, onToggle = () => {} }) {
  const removeStyles = addStyles(root, CSS, { nonce });
  const listeners = new AbortController(), signal = listeners.signal;
  const dialog = el('dialog', 'sheet');
  applyTheme(dialog, readLook(runtime));
  const title = el('h2', '');
  title.id = 'companions-sheet-title';
  dialog.setAttribute('aria-labelledby', title.id);

  const group = el('div', 'motion');
  group.setAttribute('role', 'radiogroup');
  const radios = MOTIONS.map(([value]) => {
    const input = el('input');
    Object.assign(input, { type: 'radio', name: 'companions-motion', value });
    input.addEventListener('change', () => { if (input.checked) setMotion(value); }, { signal });
    group.append(el('label', '', input, el('span', '')));
    return input;
  });
  // The language: a globe in the head, and the list of languages under it.
  const globe = el('button', 'icon-btn', icon('globe'), el('span', ''));
  globe.type = 'button';
  globe.setAttribute('aria-expanded', 'false');
  const languages = el('div', 'languages');
  languages.hidden = true;
  languages.setAttribute('role', 'dialog');
  const toggleLanguages = open => {
    languages.hidden = !open;
    globe.setAttribute('aria-expanded', String(open));
    if (open) {
      languages.replaceChildren(el('h3', '', t('language')), languageList(runtime, () => toggleLanguages(false)));
      languages.querySelector('.lang.on, .lang')?.focus();
    }
  };
  globe.addEventListener('click', () => toggleLanguages(languages.hidden), { signal });
  const close = el('button', 'icon-btn sheet-close', icon('close'));
  close.type = 'button';
  close.addEventListener('click', () => hide(), { signal });
  const body = el('div', 'sheet-body');
  dialog.append(el('div', 'sheet-head', title, group, globe, close, languages), body);
  root.append(dialog);

  // Its texts, in the language now (again after the language changes).
  function texts() {
    title.textContent = t('appName');
    group.setAttribute('aria-label', t('motion'));
    MOTIONS.forEach(([, label, hint], i) => {
      const item = radios[i].parentNode;
      item.title = t(hint);
      item.lastChild.textContent = t(label);
    });
    globe.title = t('language');
    globe.setAttribute('aria-label', t('language'));
    globe.lastChild.textContent = language().split('-')[0].toUpperCase();   // the language in effect
    close.title = t('close');
    close.setAttribute('aria-label', t('close'));
    languages.setAttribute('aria-label', t('language'));
  }
  texts();
  const offChange = runtime.on('change', change => { if (change.type === 'options') texts(); });

  let panel = null, loading = null, gone = false, returnTo = null, pressedBeside = false;
  const refresh = () => { for (const radio of radios) radio.checked = radio.value === motion(); };

  // The menu shows every companion's picture: their designs load the first time it opens (their
  // moves only when one goes on screen or its page opens).
  const mountPanel = () => { panel = mountSettings({ root: body, runtime, nonce, showMe, brand: false, pause: false, themeRoot: dialog }); };
  function mount() {
    if (panel || loading) return;
    const ids = runtime.getCompanions();
    if (ids.every(id => runtime.isReady(id, { moves: false }))) { mountPanel(); return; }
    const note = body.querySelector('.sheet-loading') || el('p', 'sheet-loading');
    note.textContent = t('loading');
    body.append(note);
    loading = runtime.ready(ids, { moves: false }).then(() => {
      note.remove();
      if (!gone) mountPanel();
    }, e => {
      note.textContent = t('loadFailed');
      console.error(e);
    }).finally(() => { loading = null; });
  }

  function show(opener) {
    if (dialog.open) return;
    returnTo = opener || focused();
    mount();
    refresh();
    dialog.showModal();
    close.focus();
    onToggle(true);
  }
  function hide() { if (dialog.open) dialog.close(); }
  function closed() {
    toggleLanguages(false);
    onToggle(false);
    const to = returnTo;
    returnTo = null;
    if (to?.isConnected) to.focus({ preventScroll: true });
  }
  dialog.addEventListener('close', closed, { signal });
  // Escape closes the list of languages first, then the sheet.
  dialog.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || languages.hidden) return;
    e.preventDefault();
    toggleLanguages(false);
    globe.focus();
  }, { signal });

  // A press and release beside the sheet (on its backdrop) closes it. Clicks made with the
  // keyboard have no position, so they're told apart by where the press was.
  const beside = e => {
    const r = dialog.getBoundingClientRect();
    return e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  dialog.addEventListener('pointerdown', e => { pressedBeside = beside(e); }, { signal });
  dialog.addEventListener('click', e => {
    if (pressedBeside && beside(e)) hide();
    else if (!languages.hidden && !languages.contains(e.target) && !globe.contains(e.target)) toggleLanguages(false);
    pressedBeside = false;
  }, { signal });

  return {
    open: show, close: hide, refresh,
    get isOpen() { return dialog.open; },
    destroy() {
      const wasOpen = dialog.open;
      gone = true;
      listeners.abort();
      offChange();
      if (wasOpen) { dialog.close(); closed(); }
      panel?.destroy();
      removeStyles();
      dialog.remove();
    },
  };
}
