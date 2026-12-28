// The settings sheet: the shared menu in a dialog over the page, with its head: the name, the Pause control (Moving, Still, Hidden), the
// language (a globe) and close. A window in the middle on a desktop, a sheet along the bottom on a phone, in the menu's own look, light or
// dark as somebody has it there. Escape, the close button or a click beside it closes it, and focus goes back to where it was. The menu is
// mounted the first time the sheet opens.
//
// Which menu that is, and how the head around it looks: sheet-new.js, or sheet-old.js for the one there was before. That one word is all
// there is to change, and only the one that stands here is in a build (web/build.mjs --menu old builds the other one).
import { CSS, dress, icon, mountSettings } from './sheet-new.js';
import { addStyles } from '../ui/styles.js';
import { languageList } from '../ui/languages.js';
import { keepInside } from './keep-inside.js';
import { t } from '../ui/strings.js';
import { language } from '../engine/i18n.js';

// The Pause control: [value, label key, hint key]. The choice lasts for the visit (embed.js).
const MOTIONS = [['moving', 'motionMoving', 'motionMovingHint'], ['still', 'motionStill', 'motionStillHint'], ['hidden', 'motionHidden', 'motionHiddenHint']];

// What this host has and hasn't, for either menu (each leaves alone what only the other one knows). No name and no Pause of its own:
// they are in the head. How often they get together is the page's to say (`gatherings`). A Show me plays on this very page.
const HERE = { brand: false, pause: false, together: false, playsHere: true };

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

// showMe(id, key, options): how the page plays a Show me (embed.js), a promise of { played, reason }; the runtime's own without one.
export function createSheet({ root, runtime, nonce, motion, setMotion, showMe, onToggle = () => {} }) {
  const removeStyles = addStyles(root, CSS, { nonce });
  const listeners = new AbortController(), signal = listeners.signal;
  const dialog = el('dialog', 'sheet');
  dress(dialog, runtime);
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
  keepInside({ root, dialog, signal });

  // Its texts, in the language now (again after the language changes).
  function texts() {
    dialog.lang = language();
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
  const mountPanel = () => { panel = mountSettings({ root: body, runtime, nonce, showMe, themeRoot: dialog, keysFrom: dialog, ...HERE }); };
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
