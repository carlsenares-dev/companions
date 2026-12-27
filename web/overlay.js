// The layer over the page: one fixed host element that lets every click through, with a
// ShadowRoot that holds the canvas, a small pointer target over each companion (a press there
// holds the companion, and the page under it never gets that click), the settings opener and the
// settings sheet. Empty page areas keep their clicks, scrolling, text selection and hover.
import { addStyles } from '../ui/styles.js';
import { language, tr } from '../engine/i18n.js';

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

export function createOverlay({ nonce, mount, button = true, nameOf = id => id, activate, onOpen = () => {} } = {}) {
  const host = document.createElement('companions-overlay');
  // Inline CSSOM styles win over anything the page says about this element (and a CSP allows them).
  for (const [name, value] of [['all', 'initial'], ['position', 'fixed'], ['inset', '0'], ['z-index', '2147483000'], ['pointer-events', 'none'], ['overflow', 'clip']]) {
    host.style.setProperty(name, value, 'important');
  }
  const root = host.attachShadow({ mode: 'open' });
  const removeStyles = addStyles(root, CSS, { nonce });
  const canvas = el('canvas', 'stage');
  canvas.setAttribute('aria-hidden', 'true');
  const targets = el('div', 'targets');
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
  mount.append(host);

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
    for (const { id, x, y, width, height, parts } of regions) {
      seen.add(id);
      let target = byId.get(id);
      if (!target) {
        target = el('button', 'target');
        target.type = 'button';
        target.addEventListener('click', e => { if (!e.detail) activate(id); });
        target.setAttribute('aria-label', nameOf(id));
        targets.append(target);
        byId.set(id, target);
      }
      const s = target.style;
      s.left = x + 'px'; s.top = y + 'px'; s.width = width + 'px'; s.height = height + 'px';
      s.clipPath = `path("${parts.map(p => `M${p.x - x} ${p.y - y}h${p.width}v${p.height}h${-p.width}z`).join('')}")`;
    }
    for (const [id, target] of byId) if (!seen.has(id)) { target.remove(); byId.delete(id); }
  }

  // The page and all hit tests use client pixels. A containing block that moves or scales the
  // layer, or an invisible ancestor, makes those clicks unsafe.
  let aligned = false, hidden = false, next = 0, corner;
  const show = () => {
    const off = hidden || !aligned;
    if (canvas.hidden !== off) canvas.hidden = targets.hidden = off;
  };
  function layout(view, inset, freeCorner, now, floor) {
    const r = inset.probe.getBoundingClientRect();
    aligned = Math.abs(r.x) < 1 && Math.abs(r.y) < 1 && Math.abs(r.width - inset.left - inset.right - 32) < 0.05 && Math.abs(r.height - inset.bottom - 32) < 0.05
      && host.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false;
    show();
    if (!opener) return;
    if (!aligned || opener.disabled) { opener.hidden = true; next = 0; return; }
    if (!floor || now >= next) {
      next = now + 200;
      const left = view.l + inset.left + 12, right = view.r - inset.right - 48, bottom = view.b - inset.bottom - 48;
      corner = right >= left && bottom >= view.t + 12 && freeCorner([[left, bottom], [right, bottom], [left, view.t + 12], [right, view.t + 12]]);
      opener.hidden = !corner;
      if (corner) { opener.style.left = corner[0] + 'px'; opener.style.top = corner[1] + 'px'; }
    }
    if (floor && corner && corner[1] > view.t + 12) {
      if (corner[0] < view.width / 2) floor.x1 = Math.max(floor.x1, corner[0] + 44);
      else floor.x2 = Math.min(floor.x2, corner[0] - 8);
    }
  }

  return {
    host, root, canvas, targets, opener, portrait, setRegions, layout, label,
    setHidden(on) { hidden = on; show(); },
    destroy() { setRegions([]); removeStyles(); host.remove(); },
  };
}
