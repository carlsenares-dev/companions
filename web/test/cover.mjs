// What a companion's body covers on the page, for the checks (web/check.mjs, web/test/floor.mjs).
// COVER is a script for the page (DevTools evaluates it, so the page's CSP doesn't apply). It defines
// window.__cover(regions): for each of Companions.regions(), { id, covers }, where covers names the first
// thing found under its body (a word, a field, a control's icon) or is null.
//
// - Text counts by its ink: each word's box from a Range, its top and bottom from canvas text metrics
//   in the word's own font (a fragment's rectangle is the font's ascent and descent, taller than its
//   letters; the page world measures a whole node, so its ink is never lower than a word's).
// - Fields (text inputs, selects, text areas) count by their box, and so do links and buttons without
//   text (an icon) and the pictures inside a link or button (its icon). Their text counts as text.
// - Only what shows: hidden by an ancestor's opacity or visibility, clipped by a scroll box, or under
//   something opaque (a fixed header over the text) doesn't count.
// - The body is the region less its 4 pixels of padding, and a pixel for rounding.

function install() {
  const ctx = document.createElement('canvas').getContext('2d'), range = document.createRange(), metrics = new Map();
  const SKIP = 'script, style, noscript, template, companions-overlay, companions-probe';
  const FIELDS = 'input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=image]), select, textarea';
  const CONTROLS = 'a[href], button, [role=button], summary, input[type=button], input[type=submit], input[type=reset], input[type=checkbox], input[type=radio], input[type=image]';
  const ICONS = ['img', 'svg', 'canvas', 'video', 'picture'].flatMap(m => ['a[href]', 'button', '[role=button]'].map(c => `${c} ${m}`)).join(', ');
  const meets = (p, q) => p.l < q.r && p.r > q.l && p.t < q.b && p.b > q.t;
  const boxOf = q => ({ l: q.left, t: q.top, r: q.right, b: q.bottom });
  const shows = el => el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true;

  // How far below a fragment's top the word's ink starts and ends.
  function ink(word, cs) {
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const text = cs.textTransform === 'uppercase' ? word.toUpperCase() : word;
    const key = font + '\n' + text;
    let m = metrics.get(key);
    if (!m) {
      ctx.font = font;
      const t = ctx.measureText(text);
      m = { top: t.fontBoundingBoxAscent - t.actualBoundingBoxAscent, bottom: t.fontBoundingBoxAscent + t.actualBoundingBoxDescent };
      metrics.set(key, m);
    }
    return m;
  }
  // Whether el shows at point (x, y): it (or something inside it) is reached before anything opaque.
  // Its own ancestors don't hide it; reached first, they only mean it isn't there (clipped away).
  function showsAt(el, x, y) {
    for (const hit of document.elementsFromPoint(x, y)) {
      if (hit.localName === 'companions-overlay') continue;
      if (hit === el || el.contains(hit)) return true;
      if (hit.contains(el)) continue;
      const cs = getComputedStyle(hit), bg = /rgba?\(([^)]*)\)/.exec(cs.backgroundColor);
      const alpha = !bg ? 0 : (bg[1].split(/[\s,/]+/).filter(Boolean)[3] ?? '1');
      if (parseFloat(alpha) >= 0.5 || cs.backgroundImage !== 'none' || ['img', 'video', 'canvas', 'iframe'].includes(hit.localName)) return false;
    }
    return false;                                    // clipped away (a scroll box): not under the point at all
  }
  const middle = (p, q) => ({ x: (Math.max(p.l, q.l) + Math.min(p.r, q.r)) / 2, y: (Math.max(p.t, q.t) + Math.min(p.b, q.b)) / 2 });

  window.__cover = regions => {
    const bodies = regions.map(r => ({ id: r.id, l: r.x + 5, t: r.y + 5, r: r.x + r.width - 5, b: r.y + r.height - 5, covers: null }));
    const open = () => bodies.filter(b => !b.covers);
    const test = (el, box, what) => {
      for (const body of open()) {
        if (!meets(body, box)) continue;
        const at = middle(body, box);
        if (showsAt(el, at.x, at.y)) body.covers = what;
      }
    };
    // Words, in the blocks a body touches.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n && open().length; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || !/\S/.test(n.data) || el.closest(SKIP)) continue;
      const outer = boxOf(el.getBoundingClientRect());
      if (!open().some(b => meets(b, outer)) || !shows(el)) continue;
      const cs = getComputedStyle(el);
      for (const m of n.data.matchAll(/\S+/g)) {
        range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
        const k = ink(m[0], cs);
        for (const q of range.getClientRects()) {
          if (q.width < 1) continue;
          test(el, { l: q.left, r: q.right, t: q.top + k.top, b: q.top + k.bottom }, `text "${m[0].slice(0, 24)}"`);
        }
      }
    }
    // Fields, controls without text, and the icons of links and buttons.
    const boxes = [...document.querySelectorAll(FIELDS)].map(el => [el, 'field'])
      .concat([...document.querySelectorAll(CONTROLS)].filter(el => !el.textContent.trim()).map(el => [el, 'control']))
      .concat([...document.querySelectorAll(ICONS)].map(el => [el, 'icon']));
    for (const [el, kind] of boxes) {
      if (!open().length) break;
      if (el.closest(SKIP) || !shows(el)) continue;
      const q = el.getBoundingClientRect();
      if (q.width < 1 || q.height < 1) continue;
      test(el, boxOf(q), `${kind} <${el.localName}${el.id ? '#' + el.id : el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''}>`);
    }
    return bodies.map(b => ({ id: b.id, covers: b.covers }));
  };
}

export const COVER = `(${install})();`;
