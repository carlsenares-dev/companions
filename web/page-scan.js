// Discovery for the page world: one bounded walk over the page finds what companions can stand on
// (text, headings, boxes, images, buttons, search fields) and what they must not cover. The
// rectangles read here only decide what counts; page-world.js re-reads them every frame.
//
// Owners are the engine's "windows". Text belongs to a group (a card, an article, a nav, a scroll
// box, the page), so a companion can hop between the lines and headings of one group; boxes,
// images, controls and search fields own themselves. z follows the page: higher up is above, a
// child is above its parent, sticky and fixed bars are above everything.
//
// `dom` is how the page's nodes are read (dom.js): never el.children and the like, which a form's fields can hide.

const SKIP = new Set(['script', 'style', 'noscript', 'template', 'head', 'link', 'meta', 'title', 'br', 'wbr',
  'option', 'optgroup', 'datalist', 'map', 'area', 'track', 'source', 'param']);
const MEDIA = new Set(['img', 'svg', 'video', 'canvas', 'iframe', 'object', 'embed']);
const GROUPS = new Set(['article', 'aside', 'nav', 'dialog']);
const NAV_ROLES = new Set(['navigation', 'toolbar', 'menubar', 'tablist']);
const EDITOR = '.CodeMirror, .cm-editor, .monaco-editor, .ace_editor, [role=textbox], [role=combobox], [role=slider], [role=spinbutton]';
const BUTTON_INPUTS = new Set(['button', 'submit', 'reset', 'image']);
const TEXT_INPUTS = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number', '']);
const INLINE = /^(inline|ruby)/;   // display values laid out on the parent's lines
const DEEP = 512;                  // levels of elements looked into. A page's HTML has no more (browsers stop there); a script can nest thousands, too many to walk down
const HIDDEN = 1 / 4;              // what an element nothing of which shows (hidden, a script, a line break) counts against the budget: it costs little,
                                   // and a page can have more of these than of the others

// ---------- colors: is this box visible against what is behind it? ----------
function parseColor(text) {
  const m = /^rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\)$/.exec(text);
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]];
  if (text === 'transparent') return [0, 0, 0, 0];
  return null;                                        // a color space we don't parse (oklch...): treated as visible
}
const over = (top, under) => {
  const a = top[3];
  return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a)).concat(1);
};
const differs = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) >= 18;

// The background of the page itself: the root's, else the body's (CSS propagates it), else white.
function pageBackground(doc, dom) {
  for (const el of [dom.documentElement(doc), dom.body(doc)]) {
    if (!el) continue;
    const c = parseColor(dom.style(el).backgroundColor);
    if (c && c[3] > 0.5) return over(c, [255, 255, 255, 1]);
  }
  return [255, 255, 255, 1];
}

// Visible background, a top border or a shadow: it reads as a box. Returns what is behind its
// children, and whether the box itself shows.
function boxLook(cs, behind) {
  const bg = parseColor(cs.backgroundColor);
  let shows = cs.backgroundImage !== 'none' || cs.boxShadow !== 'none', next = behind;
  if (!bg) shows = true;
  else if (bg[3] > 0.04) { next = over(bg, behind); if (bg[3] >= 0.12 && differs(next, behind)) shows = true; }
  if (!shows && parseFloat(cs.borderTopWidth) >= 1 && cs.borderTopStyle !== 'none' && cs.borderTopStyle !== 'hidden') {
    const c = parseColor(cs.borderTopColor);
    shows = !c || (c[3] > 0.15 && differs(over(c, next), next));
  }
  // A bar that hides what scrolls under it, even when it has the page's own color.
  const opaque = !bg || bg[3] >= 0.5 || cs.backgroundImage !== 'none' || (cs.backdropFilter || 'none') !== 'none';
  return { shows, opaque, behind: next };
}

// Paints nothing: no background, border or shadow, no text of its own, no ::before or ::after that
// shows (a link stretched over a whole tile, an empty click catcher).
const clear = cs => {
  const bg = parseColor(cs.backgroundColor);
  if (!bg || bg[3] >= 0.04 || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none' || (cs.backdropFilter || 'none') !== 'none') return false;
  return ['Top', 'Right', 'Bottom', 'Left'].every(side => !(parseFloat(cs[`border${side}Width`]) > 0)
    || cs[`border${side}Style`] === 'none' || cs[`border${side}Style`] === 'hidden' || (parseColor(cs[`border${side}Color`])?.[3] ?? 1) < 0.04);
};
// The color an element shows behind its content, '#RRGGBB' (the octopus's camouflage): its own
// background, else that of what holds it (out of a shadow tree too), down to the page's own, with
// see-through backgrounds mixed over what's behind them. Null where a picture, an image or a
// gradient shows, or a color it can't read.
export function backgroundAt(el, doc, dom) {
  const layers = [];
  for (let n = el, up = 0; n && up < DEEP; n = dom.up(n), up++) {
    const cs = dom.style(n), c = parseColor(cs.backgroundColor);
    if (MEDIA.has(dom.localName(n)) || cs.backgroundImage !== 'none' || !c) return null;
    if (c[3] > 0.04) layers.push(c);
    if (c[3] >= 0.99) break;
  }
  let color = layers.at(-1)?.[3] >= 0.99 ? layers.pop() : pageBackground(doc, dom);
  while (layers.length) color = over(layers.pop(), color);
  return '#' + color.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function seeThrough(el, dom) {
  if (MEDIA.has(dom.localName(el)) || isControl(el, dom) || isEditor(el, dom)) return false;
  const cs = dom.style(el);
  if (parseFloat(cs.opacity) < 0.05) return true;
  if (!clear(cs)) return false;
  for (let n = dom.firstChild(el); n; n = dom.nextSibling(n)) if (dom.nodeType(n) === 3 && /\S/.test(dom.nodeValue(n))) return false;
  for (const pseudo of ['::before', '::after']) {
    const p = dom.style(el, pseudo);
    if (p.content !== 'none' && p.content !== 'normal' && (p.content !== '""' || !clear(p))) return false;
  }
  return true;
}

// ---------- what an element is ----------
function isEditor(el, dom) {
  return dom.editable(el) || dom.localName(el) === 'textarea' || dom.matches(el, EDITOR);
}
const roleOf = (el, dom) => dom.getAttribute(el, 'role');
const typeOf = (el, dom) => (dom.getAttribute(el, 'type') || '').toLowerCase();
function isSearch(el, inSearch, dom) {
  if (roleOf(el, dom) === 'searchbox') return true;
  if (dom.localName(el) !== 'input') return false;
  const type = typeOf(el, dom);
  return type === 'search' || (inSearch && TEXT_INPUTS.has(type));
}
function isControl(el, dom) {
  const name = dom.localName(el);
  if (name === 'button' || name === 'select' || roleOf(el, dom) === 'button') return true;
  return name === 'input';
}
const buttonInput = (el, dom) => roleOf(el, dom) === 'button' || BUTTON_INPUTS.has(typeOf(el, dom));   // (of an <input>)
const isHeading = (el, dom) => /^h[1-6]$/.test(dom.localName(el)) || roleOf(el, dom) === 'heading';
// A link styled as a button: its text is its label, not a line to sit at the end of. (A link has no fields.)
const buttonish = (el, name, cs, look, rect) => name === 'a' && rect.height >= 18 && rect.height <= 64
  && (look.shows || /^inline-(block|flex|grid)$/.test(cs.display)) && !el.querySelector('h1,h2,h3,h4,h5,h6,p,li,img,picture,video');

// Whether anything of an element (with this style) is to be seen and looked into: it isn't hidden, nor left out by the page.
const isShown = (el, cs, dom) => cs.display !== 'none' && dom.getAttribute(el, 'aria-hidden') !== 'true' && !dom.hasAttribute(el, 'data-companions-ignore')
  && !(parseFloat(cs.opacity) < 0.05) && cs.contentVisibility !== 'hidden';

// The text that belongs to this block's own lines: its text nodes and plain inline elements,
// not atomic inline boxes (badges, buttons) or controls. (Nor what lies too deep in such elements, or past `left.most`.)
function ownText(node, dom, left, depth = 0) {
  const type = dom.nodeType(node);
  if (type === 3) return /\S/.test(dom.nodeValue(node));
  if (type !== 1 || depth > DEEP) return false;
  const cs = SKIP.has(dom.localName(node)) || dom.getAttribute(node, 'aria-hidden') === 'true' ? null : dom.style(node), inline = cs?.display === 'inline' && cs.visibility === 'visible';
  if ((depth && (left.most -= inline ? 1 : HIDDEN) < 0) || !inline || isControl(node, dom) || isEditor(node, dom)) return false;
  for (let n = dom.firstChild(node); n && left.most >= 0; n = dom.nextSibling(n)) if (ownText(n, dom, left, depth + 1)) return true;
  return false;
}

// Runs of the block's own inline children, split by block children: [first, last] node pairs. No more than `most` elements
// are looked at (a list can have tens of thousands), those nothing of which shows counted as HIDDEN; `cut` on the runs:
// there is more, so where the last one ends isn't known.
export function textRuns(el, dom, most = Infinity, start = dom.firstChild(el)) {
  const runs = [], left = { most };
  let first = null, last = null, text = false;
  const close = () => { if (first && text) runs.push([first, last]); first = last = null; text = false; };
  for (let node = start; node; node = dom.nextSibling(node)) {
    const type = dom.nodeType(node);
    if (type === 1) {
      const cs = SKIP.has(dom.localName(node)) ? null : dom.style(node), display = cs?.display ?? 'none';
      if ((left.most -= cs && isShown(node, cs, dom) ? 1 : HIDDEN) < 0) { runs.cut = true; break; }
      if (display === 'none') continue;
      if (!INLINE.test(display) && display !== 'contents') { close(); continue; }
    } else if (type !== 3) continue;
    first ??= node; last = node;
    if (!text && ownText(node, dom, left)) text = true;
  }
  close();
  return runs;
}

// Children as the page renders them, one after the other: an open shadow root replaces the light children, a slot
// shows what is assigned to it, text too. (A slot has no fields; one inside SVG or MathML is none.)
function* renderedChildren(el, dom, start) {
  const assigned = dom.localName(el) === 'slot' && el.assignedNodes?.({ flatten: true });
  if (assigned?.length) { yield* assigned; return; }
  for (let n = start || dom.firstChild(dom.shadowRoot(el) || el); n; n = dom.nextSibling(n)) yield n;
}

// ---------- the walk ----------
// band: { top, bottom } in client coordinates; whole subtrees outside it are skipped.
export function scanPage({ root, doc, dom, exclude, idOf, band, budget = 5000, view }) {
  const owners = [], blocks = [], items = [], shadowRoots = new Set();
  let skipped = false;
  let visited = 1;                                 // elements looked at, against the budget (those nothing of which shows: HIDDEN)
  const html = dom.documentElement(doc), body = root === doc ? dom.body(doc) || html : root;
  const page = dom.style(html).overflowY === 'visible' ? body : html;   // what the window scrolls: a body on an <html> that scrolls or clips by itself is a box like others
  const vw = view.width, vh = view.height;

  function addItem(rec) { rec.index = items.length; items.push(rec); return rec; }
  function addOwner(el, type, c, rect, extra = {}) {
    const fixedLike = c.layer > 0 && c.layerRoot === el;
    const o = addItem({ el, id: idOf(el), type, parent: fixedLike ? null : c.owner, layer: c.layer, rect,
      ctx: c.ctx, clips: c.clips, anc: c.anc, frame: c.frame, scope: c.frame, children: [], z: 0, near: true, edge: null, covered: false,
      fixed: c.layer > 0, ...extra });
    (o.parent ? o.parent.children : owners.roots).push(o);
    owners.push(o);
    return o;
  }
  owners.roots = [];
  const childAnc = (c, o) => ({ ...c, anc: new Set(c.anc).add(o.index) });
  const outside = node => { for (const host of exclude) if (host === node || host.contains(node)) return false; return true; };
  // A fixed layer drawn behind the page (a negative z-index), or a big one the pointer never reaches
  // and that nothing on screen shows on top: a backdrop, not a bar companions must keep out of.
  function behind(el, cs, rect) {
    if (parseFloat(cs.zIndex) < 0) return true;
    if (rect.width * rect.height < 0.3 * vw * vh) return false;
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.3], [0.75, 0.7]]) {
      const x = Math.min(vw - 1, Math.max(0, rect.left + fx * rect.width)), y = Math.min(vh - 1, Math.max(0, rect.top + fy * rect.height));
      const top = doc.elementsFromPoint(x, y).find(outside);
      if (top && (top === el || dom.contains(el, top))) return false;
    }
    return true;
  }

  // Whether what an element above the band holds comes down to it, past its own box: all of a page does with body { height: 100% }.
  // (What clips its inside doesn't let it.)
  const reaches = (el, cs, rect) => (el === page || cs.overflowY === 'visible') && rect.top + dom.scrollHeight(el) >= band.top;

  function visit(el, cs, c, depth) {
    if (depth > DEEP) return;
    const name = dom.localName(el);
    const rect = dom.getBoundingClientRect(el);
    const pos = cs.position, fixedHere = pos === 'fixed', stickyHere = pos === 'sticky';
    if (!fixedHere && !stickyHere && c.layer === 0 && rect.height > 0 && (rect.top > band.bottom || (rect.bottom < band.top && !reaches(el, cs, rect)))) return;
    if ((fixedHere || stickyHere) && c.layer === 0 && behind(el, cs, rect)) return;   // a backdrop or decoration, not a bar
    if (fixedHere || stickyHere) {
      c = { ...c, layer: fixedHere ? 2 : Math.max(c.layer, 1), layerRoot: el, ctx: el,
        clips: fixedHere ? [] : c.clips };
    }
    const shown = cs.visibility === 'visible';
    const big = rect.width >= 48 && rect.height >= 20;

    // Leaves: editors and text fields, search fields, controls, media. Nothing inside them counts.
    if (name === 'pre' || isEditor(el, dom) || (name === 'input' && !isSearch(el, c.inSearch, dom) && !buttonInput(el, dom))) {
      if (shown && rect.width > 2 && rect.height > 2) addOwner(el, 'control', c, rect);
      return;
    }
    if (isSearch(el, c.inSearch, dom)) {
      if (shown && big) addOwner(el, 'search', c, rect, { edge: { weight: 4 }, dir: cs.direction,
        radius: radiusOf(cs, rect), input: name === 'input' ? el : null });
      return;
    }
    if (isControl(el, dom)) {
      if (shown && rect.width > 2 && rect.height > 2) {
        addOwner(el, 'control', c, rect, { edge: rect.width >= 56 && rect.height >= 24 ? { weight: 1.2 } : null, radius: radiusOf(cs, rect) });
      }
      return;
    }
    if (MEDIA.has(name)) {
      if (shown && rect.width >= 24 && rect.height >= 16) {
        addOwner(el, 'media', c, rect, { edge: rect.width >= 48 && rect.height >= 24 ? { weight: 1.6 } : null, radius: radiusOf(cs, rect) });
      }
      return;
    }

    const look = boxLook(cs, c.behind);
    if (shown && buttonish(el, name, cs, look, rect)) {
      addOwner(el, 'control', c, rect, { edge: rect.width >= 56 && rect.height >= 24 ? { weight: 1.2 } : null, radius: radiusOf(cs, rect) });
      return;
    }
    let next = { ...c, behind: look.behind };
    const role = roleOf(el, dom);
    if (role === 'search' || name === 'search') next.inSearch = true;
    const clips = cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || /paint|strict|content/.test(cs.contain);
    if (clips && el !== page && el !== html) {
      if (rect.width <= 2 || rect.height <= 2) return;                  // visually hidden text (sr-only)
      // Its inside is cut to its box; only a box that scrolls moves its inside on its own.
      next = { ...next, clips: [...next.clips, el], ctx: /auto|scroll|overlay/.test(cs.overflowX + cs.overflowY) ? el : next.ctx };
    }

    // A box, a hint, a bar, a scroll box or a sectioning element gets an owner of its own.
    const hint = dom.hasAttribute(el, 'data-companions-surface');
    const box = shown && (hint || (look.shows && big && el !== body) || (c.layerRoot === el && look.opaque && big));
    const group = el === body || GROUPS.has(name) || NAV_ROLES.has(role) || role === 'dialog'
      || c.layerRoot === el || (clips && el !== html);
    let owner = null;
    if (box) {
      const area = rect.width * rect.height, background = !hint && c.layer === 0 && (rect.height > 0.6 * vh || area > 0.4 * vw * vh);
      owner = addOwner(el, 'box', c, rect, { background, hint, edge: { weight: hint ? 3 : background ? 1 : 2 }, radius: radiusOf(cs, rect) });
    } else if (group) {
      owner = addOwner(el, 'group', c, rect);
    }
    if (owner) {
      next = { ...next, owner, group: owner };
      if (owner.type !== 'group') next = childAnc(next, owner);
      if (owner.type !== 'group' && !owner.background) next.frame = owner;   // what is inside it stays inside it
    }

    // A flat list longer than the walk: start near the screen. If the rows aren't in order
    // this is only a guess, so the floor and air are unverified just as for any other cut.
    const shadow = dom.shadowRoot(el);
    let first;
    if (!shadow && (rect.top < band.top || (clips && dom.scrollHeight(el) > vh * 3))) {
      const rows = dom.children(el);
      if (rows.length > budget && !INLINE.test(dom.style(rows[0]).display)) {
        let lo = 0, hi = rows.length;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (dom.getBoundingClientRect(rows[mid]).bottom < band.top) lo = mid + 1; else hi = mid;
        }
        if (lo && lo < rows.length) { first = rows[lo]; skipped = true; }
      }
    }
    // Text: a block with lines of its own.
    if (shown && !INLINE.test(cs.display) && cs.display !== 'contents') {
      const runs = textRuns(el, dom, budget - visited, first);
      if (runs.length) addBlock(el, cs, next, rect, runs, false);
    }
    // A nav bar or toolbar without a box: companions stand on its row of links.
    if (shown && !box && (name === 'nav' || NAV_ROLES.has(role)) && rect.width >= 80 && rect.height <= 160) {
      addBlock(el, cs, next, rect, [[null, null]], true);
    }

    if (shadow) shadowRoots.add(shadow);
    for (const child of renderedChildren(el, dom, first)) {
      if (dom.nodeType(child) !== 1) continue;
      const ccs = SKIP.has(dom.localName(child)) || exclude.has(child) ? null : dom.style(child), shown = ccs && isShown(child, ccs, dom);
      if ((visited += shown ? 1 : HIDDEN) > budget) return;
      if (shown) visit(child, ccs, next, depth + 1);
      if (visited > budget) return;
    }
  }

  function addBlock(el, cs, c, rect, runs, nav) {
    const fs = parseFloat(cs.fontSize) || 16;
    const heading = nav || isHeading(el, dom) || (fs >= 22 && rect.height < fs * 3.2);
    blocks.push(addItem({ el, id: idOf(el), owner: c.group, runs, nav, heading, ends: !nav, fs,
      scale: Math.max(2, Math.min(8, Math.round(fs / 4.6))), dir: cs.direction, rect,
      ctx: c.ctx, clips: c.clips, anc: c.anc, frame: c.frame, scope: c.frame, layer: c.layer, near: true, covered: false, lines: null }));
  }

  const start = { owner: null, group: null, frame: null, layer: 0, layerRoot: null, ctx: null, clips: [], anc: new Set(),
    behind: pageBackground(doc, dom), inSearch: false };
  const rootCs = dom.style(body);
  if (rootCs.display !== 'none') visit(body, rootCs, start, 0);
  overlays(owners, items);
  stack(owners);
  return { owners, blocks, items, shadowRoots, truncated: skipped || visited > budget, visited };
}

// Rounded corners: companions keep off the curve.
function radiusOf(cs, rect) {
  const r = cs.borderTopLeftRadius, v = parseFloat(r) || 0;
  return Math.min(r.endsWith('%') ? (v / 100) * rect.width : v, rect.height / 2);
}

// Text, boxes and buttons lying on an image (a hero title over a photo) are drawn over it: the
// image counts as their parent, so it neither hides them nor cuts their spots.
function overlays(owners, items) {
  const area = o => o.rect.width * o.rect.height;
  const media = owners.filter(o => o.type === 'media' && o.layer === 0 && area(o) > 2000);
  if (!media.length) return;
  const inside = (a, b) => a.left >= b.left - 2 && a.right <= b.right + 2 && a.top >= b.top - 2 && a.bottom <= b.bottom + 2;
  const hostFor = rect => media.reduce((best, m) => (inside(rect, m.rect) && (!best || area(m) < area(best)) ? m : best), null);
  const groups = new Map();                                            // one text group per owner and image
  for (const item of items) {
    if (item.layer !== 0 || item.type === 'media' || item.type === 'group') continue;
    const host = hostFor(item.rect);
    if (!host) continue;
    item.anc = new Set(item.anc).add(host.index);
    item.frame ??= host;
    const parent = item.runs ? item.owner : item.parent;
    if (parent && parent !== host && parent.type !== 'group' && inside(parent.rect, host.rect)) continue;   // its box lies on the image
    if (item.runs) {
      const key = `${item.owner?.id}|${host.id}`;
      let group = groups.get(key);
      if (!group) {
        group = { el: item.el, id: `${item.owner?.id ?? item.id}:on${host.id}`, type: 'group', parent: host, layer: 0, rect: item.rect,
          ctx: item.ctx, clips: item.clips, anc: item.anc, children: [], z: 0, near: true, edge: null, covered: false, fixed: false, index: -1 };
        groups.set(key, group); host.children.push(group); owners.push(group);
      }
      item.owner = group;
    } else if (item.parent !== host) {
      const from = item.parent ? item.parent.children : owners.roots;
      from.splice(from.indexOf(item), 1);
      item.parent = host; host.children.push(item);
    }
  }
}

// z: a parent, then its children (each above the parent), then its next sibling up the page.
// Lower on the page comes first (below); sticky, then fixed, last (above everything).
function stack(owners) {
  let z = 1;
  const order = list => list.sort((a, b) => (a.layer - b.layer) || (b.rect.top - a.rect.top) || (b.rect.left - a.rect.left));
  const assign = o => { o.z = o.layer === 2 ? 1e6 + z++ : o.layer === 1 ? 5e5 + z++ : z++; for (const c of order(o.children)) assign(c); };
  for (const o of order(owners.roots)) assign(o);
}
