// The layer over the page: one fixed host element that lets every click through, with a
// ShadowRoot that holds the canvas, a small pointer target over each companion (a press there
// holds the companion, and the page under it never gets that click), the settings opener and the
// settings sheet. Empty page areas keep their clicks, scrolling, text selection and hover.
import { addStyles } from '../ui/styles.js';
import { language, tr } from '../engine/i18n.js';
import { documentElementOf } from './dom.js';

const CSS = `
:host { all: initial; }
@media print { :host { display: none !important; } }
[hidden] { display: none !important; }
.stage { position: absolute; left: 0; top: 0; pointer-events: none; }
.targets { position: absolute; inset: 0; pointer-events: none; }
.target {
  appearance: none; background: transparent; padding: 0; border: 0;
  position: absolute; pointer-events: auto; touch-action: none; cursor: grab;
  -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
}
.target:active { cursor: grabbing; }
.target:focus-visible { background: #d7775766; }
div.target { touch-action: auto; }
.opener {
  position: absolute;
  width: 36px; height: 36px; padding: 0; margin: 0; box-sizing: border-box; display: grid; place-items: center;
  border-radius: 50%; border: 1px solid rgba(239, 230, 220, .14); background: rgba(30, 26, 23, .7);
  box-shadow: 0 2px 10px rgba(0, 0, 0, .18); cursor: pointer; pointer-events: auto;
  transition: background .15s, border-color .15s; -webkit-tap-highlight-color: transparent;
}
.opener:hover, .opener:focus-visible { background: rgba(30, 26, 23, .92); border-color: rgba(239, 230, 220, .3); }
.opener:focus-visible { outline: 2px solid #d77757; outline-offset: 2px; }
.opener canvas { width: 30px; height: 30px; display: block; }
@media (prefers-reduced-motion: reduce) { .opener { transition: none; } }
`;

const OPENER = 30;                                  // the opener's portrait, in CSS pixels

const el = (tag, className) => Object.assign(document.createElement(tag), className ? { className } : {});

export function createOverlay({ nonce, mount, body, button = true, nameOf = id => id, activate, onOpen = () => {}, onTouch, warn = () => {} } = {}) {
  const host = document.createElement('companions-overlay');
  // Inline CSSOM styles win over anything the page says about this element (and a CSP allows them). All but `translate`, which a
  // script or an animation of the page can change (see `placed`; what its rules say about everything in its body doesn't count):
  // so each by its name, as an `all` that is important would hold `translate`, too.
  const OWN = { position: 'fixed', inset: '0', 'z-index': '2147483000', 'pointer-events': 'none', overflow: 'clip' };
  host.style.cssText = [...getComputedStyle(documentElementOf(document))].filter(name => !/^(translate|direction|unicode-bidi|--.*|inset.*|overflow-[xybi].*)$/.test(name)).map(name => `${name}: initial !important`).join('; ');
  for (const [name, value] of Object.entries(OWN)) host.style.setProperty(name, value, 'important');
  host.style.setProperty('translate', 'none');
  const root = host.attachShadow({ mode: 'open' });
  const removeStyles = addStyles(root, CSS, { nonce });
  const canvas = el('canvas', 'stage');
  canvas.setAttribute('aria-hidden', 'true');
  const targets = el('div', 'targets');
  targets.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') onTouch?.(); }, { capture: true, passive: true });
  root.append(canvas, targets);

  let opener = null, portrait = null;
  if (button) {
    opener = el('button', 'opener');
    opener.hidden = true;
    opener.type = 'button';
    opener.setAttribute('aria-haspopup', 'dialog');
    const dpr = globalThis.devicePixelRatio || 1;
    portrait = el('canvas');
    portrait.width = portrait.height = Math.round(OPENER * dpr);
    portrait.setAttribute('aria-hidden', 'true');
    opener.append(portrait);
    opener.addEventListener('click', () => onOpen(opener));
    root.append(opener);
  }
  // On the page: at the end of its body, also of another one that a router has put there since (Turbo, htmx). One that it puts back
  // for Back or Forward can hold a copy of this element, which is empty and goes. The settings were open on the page before: they
  // close (out of the page a dialog is no modal one any more). In a `mount` of the page's own nothing is put back.
  function attach() {
    if (mount || host.isConnected) return;
    const to = body();
    to?.querySelectorAll(host.localName).forEach(copy => copy.remove());
    to?.append(host);
    root.querySelector('dialog')?.close();
  }
  if (mount) mount.append(host); else attach();

  function label() {
    targets.lang = language();
    if (!opener) return;
    opener.lang = targets.lang;
    opener.title = tr('menu.tray.settings', 'Settings…');
    opener.setAttribute('aria-label', opener.title);
  }

  // One target per companion, from the runtime's hit regions (logical canvas pixels = client pixels): the
  // box around it, cut to its parts that take clicks. Everything between them stays the page's.
  // Pointer presses go through the runtime's gesture handling. The button also gets
  // clicks without a pointer from the keyboard and assistive technology.
  const byId = new Map();
  function setRegions(regions) {
    const seen = new Set();
    for (const { id, x, y, width, height, parts, exact } of regions) {
      seen.add(id);
      let target = byId.get(id);
      if (!target) {
        // Snow has pointer targets only. A companion also takes a keyboard or assistive click.
        const name = !exact && nameOf(id);
        target = el(name ? 'button' : 'div', 'target');
        if (name) {
          target.type = 'button';
          target.addEventListener('click', e => { if (!e.detail) activate(id); });
          // The focus is for the keyboard: after a press Space scrolls the page as before.
          target.addEventListener('focus', () => { if (!target.matches(':focus-visible')) target.blur(); });
          target.setAttribute('aria-label', name);
        }
        targets.append(target);
        byId.set(id, target);
      }
      const s = target.style;
      s.left = x + 'px'; s.top = y + 'px'; s.width = width + 'px'; s.height = height + 'px';
      s.clipPath = `path("${parts.map(p => `M${p.x - x} ${p.y - y}h${p.width}v${p.height}h${-p.width}z`).join('')}")`;
    }
    for (const [id, target] of byId) if (!seen.has(id)) { target.remove(); byId.delete(id); }
  }
  // A thing that isn't among them any more takes no press from now on: the snow gives way to a link the pointer has just come to, and the press
  // can be there before the next picture is. (A companion's target stays until that one, as its picture does.)
  function dropThings(regions) {
    for (const [id, target] of byId) if (!target.hasAttribute('aria-label') && !regions.some(r => r.id === id)) { target.remove(); byId.delete(id); }
  }

  // The page and all hit tests use client pixels. A containing block that moves or scales the
  // layer, or an invisible ancestor, makes those clicks unsafe.
  let aligned = false, hidden = false, next = 0, since;           // since: when it was last seen to be off its place
  const show = () => {
    const off = hidden || !aligned;
    if (canvas.hidden !== off) canvas.hidden = targets.hidden = off;
  };
  function layout(view, inset, freeCorner, now, floor) {
    const r = inset.probe.getBoundingClientRect();
    // Where a `translate` of its own puts it is its place, too: our own page moves the whole layer along with its windows. (Nothing a page can count on.)
    const isAt = (x, y) => Math.abs(r.x - x) < 1 && Math.abs(r.y - y) < 1, isMoved = () => { const [x, y = '0'] = getComputedStyle(host).translate.split(' '); return isAt(parseFloat(x), parseFloat(y)); };
    const placed = Math.abs(r.width - inset.left - inset.right - 32) < 0.05 && Math.abs(r.height - inset.bottom - 32) < 0.05 && (isAt(0, 0) || isMoved());
    // (Not at once: a page may only slide in. One that isn't shown has no size, and a page's script may move this very layer.)
    if (placed || !r.width) since = null;
    else if (now - (since ??= now) > 2000 && getComputedStyle(host).translate === 'none') warn('something around them moves or scales their layer (a transform, filter or zoom of the body, say), so they stay hidden. Start them with a `mount` outside of it.');
    aligned = placed && host.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false;
    show();
    if (!opener) return;
    // Both ends of the floor are kept free for the button, wherever it is just now and also while there is none: a floor that
    // got another start would disturb everybody on it (watchFloor in runtime/index.js).
    if (floor) {
      const end = Math.min(56, (floor.x2 - floor.x1) / 4);
      floor.x1 += end; floor.x2 -= end;
    }
    if (!aligned || opener.disabled) { opener.hidden = true; next = 0; return; }
    if (!floor || now >= next) {
      next = now + 200;
      const left = view.l + inset.left + 12, right = view.r - inset.right - 48, bottom = view.b - inset.bottom - 48;
      const corner = right >= left && bottom >= view.t + 12 && freeCorner([[left, bottom], [right, bottom], [left, view.t + 12], [right, view.t + 12]]);
      opener.hidden = !corner;
      if (corner) { opener.style.left = corner[0] + 'px'; opener.style.top = corner[1] + 'px'; }
    }
  }

  return {
    host, root, canvas, targets, opener, portrait, attach, setRegions, dropThings, layout, label,
    setHidden(on) { hidden = on; show(); },
    destroy() { setRegions([]); removeStyles(); host.remove(); },
  };
}
