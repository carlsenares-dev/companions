// What a page put in the place of what it took away. Pages often draw a part of themselves anew (innerHTML, a framework,
// a copy in place of the element), and to the eye nothing happened. page-world.js lets the new elements go on as the old
// ones, so whoever sits on one stays there.
//
//   const dom = reading(window);          // once: how to read the page's nodes (null when that can't be done safely)
//   redrawn(records, known, dom)          // Map of old element -> new one, for the old ones in known() (a Set)
//
// The rule, for the children of one parent that is on the page, from these changes of the page (MutationRecords: all
// since the last look). Its children that were there before and still are stay what they are, and nothing is told across
// one of them. Between two that stayed (or the parent's ends), the elements that went and those that came:
//   - as many came as went: the first new one stands for the first old one if the two are equal, the second for the
//     second, and so on;
//   - another number: the first for the first, the second for the second as long as they are equal, and the same from
//     the last ones backwards.
// Whatever is left over is new, as is all of a parent whose staying children changed their order. Equal means node by
// node: the same elements, attributes and texts (as isEqualNode), and in two that are equal each part of the new one
// stands for the part in the same place of the old one. A shadow root is looked into only where something known is
// inside: the new host has to have an equal one.
//
// So nobody jumps: a new element only ever stands for one that went from the same stretch between the same neighbors,
// and counted from the same end. And one id stays one element's: every pair goes through pair(), which gives no old one
// two new ones and no new one two old ones. An element that was on the page all along never stands for another, and one
// that only looks alike elsewhere neither. In a new element that differs nothing is looked for, though parts of it may be
// as they were: whoever sits there falls.
//
// This runs on other people's pages, so it never throws and never takes long. It reads nodes only with the DOM's own
// getters (a form with a field named "parentNode", or an element with a method of its own, can't give another answer),
// it walks without recursion (a very deep page doesn't overflow the stack), and one look may touch MOST nodes: beyond
// that (a list of 10,000 rows drawn anew is), or when anything at all goes wrong, nobody stands for anybody, as if the page had drawn something new.
// Not looked for: an old element the page changed after taking it away (it is compared as it is at the look), and equal
// parts inside a new element that differs.
const MOST = 30000;           // nodes one look may touch: a list of 5,000 rows drawn anew took a look of up to 4 ms more (web/test/redraw-cost.mjs)

// The DOM's own way to read a node, whatever the page hung on it.
export function reading(win) {
  try {
    const getter = (proto, name) => { const get = Object.getOwnPropertyDescriptor(proto, name).get; return node => get.call(node); };
    const N = win.Node.prototype, E = win.Element.prototype, host = getter(win.ShadowRoot.prototype, 'host');
    return { type: getter(N, 'nodeType'), parent: getter(N, 'parentNode'), first: getter(N, 'firstChild'), next: getter(N, 'nextSibling'),
      connected: getter(N, 'isConnected'), name: getter(N, 'nodeName'), value: getter(N, 'nodeValue'),
      local: getter(E, 'localName'), space: getter(E, 'namespaceURI'), prefix: getter(E, 'prefix'), attributes: getter(E, 'attributes'), shadow: getter(E, 'shadowRoot'),
      host: node => { try { return host(node); } catch { return null; } } };   // (null for a fragment that is no shadow root)
  } catch { return null; }
}

export function redrawn(records, known, dom, most = MOST) {
  try { return dom ? look(records, known, dom, most) : new Map(); } catch { return new Map(); }
}

function look(records, known, dom, most) {
  const { type, parent, first, next, connected } = dom;
  const pairs = new Map(), taken = new Set();
  let left = most;
  const touch = () => { if (--left < 0) throw new Error('too much'); };
  const isElement = n => type(n) === 1;

  // Far too much for one look is given up before any node is read: about three are touched for each that went.
  let went = 0;
  for (const r of records) if (r.type === 'childList') went += 1 + r.removedNodes.length;
  if (3 * went > most) return pairs;
  // The elements that went (with the parents they went from), and each parent's changes.
  const gone = new Map(), changes = new Map();
  for (const r of records) {
    if (r.type !== 'childList') continue;
    touch();
    if (!changes.has(r.target)) changes.set(r.target, []);
    changes.get(r.target).push(r);
    for (let i = 0; i < r.removedNodes.length; i++) {
      touch();
      const n = r.removedNodes[i];
      if (!isElement(n) || connected(n)) continue;
      if (!gone.has(n)) gone.set(n, r.target); else if (gone.get(n) !== r.target) gone.set(n, null);   // (null: from more than one)
    }
  }
  if (!gone.size) return pairs;
  // Of what is known, what went with one of them: `wanted`, under `roots`, some of it through the shadow root of `hosts`.
  const all = known(), wanted = new Set(), roots = new Set(), hosts = new Set(), parents = new Set();
  for (const el of all) {
    touch();
    if (connected(el)) continue;
    let top = el;
    const through = [];
    for (;;) {                                                 // up to the top of what it went with, out of shadow roots too
      touch();
      const up = parent(top), host = up || type(top) !== 11 ? null : dom.host(top);
      if (host) through.push(host);
      if (!up && !host) break;
      top = up || host;
    }
    if (!gone.has(top)) continue;
    wanted.add(el); roots.add(top); parents.add(gone.get(top));
    for (const host of through) hosts.add(host);
  }
  if (!roots.size) return pairs;

  for (const [target, list] of changes) {
    if (!(parents.has(target) || parents.has(null)) || !connected(target)) continue;
    const old = before(target, list), now = [];
    for (let n = first(target); n; n = next(n)) { touch(); if (isElement(n)) now.push(n); }
    const was = new Set(old), here = new Set(now);
    // (The ones that stayed, in the same order: else there are no stretches between them to tell.)
    const stayed = now.filter(n => was.has(n));
    if (old.filter(n => here.has(n)).some((n, i) => n !== stayed[i])) continue;
    for (let i = 0, j = 0; i <= old.length;) {
      let a = i, b = j;
      while (a < old.length && !here.has(old[a])) a++;
      while (b < now.length && !was.has(now[b])) b++;
      between(old, i, a, now, j, b);
      i = a + 1; j = b + 1;
    }
  }
  return pairs;

  // One stretch between two children that stayed: old[i..a) went (or went elsewhere), now[j..b) came.
  function between(old, i, a, now, j, b) {
    const n = a - i, m = b - j, least = Math.min(n, m);
    if (!least) return;
    if (n === m) { for (let k = 0; k < n; k++) if (roots.has(old[i + k])) stands(old[i + k], now[j + k]); return; }
    // (Only as far as somebody known is.)
    let firstKnown = -1, lastKnown = -1;
    for (let k = 0; k < n; k++) if (roots.has(old[i + k])) { if (firstKnown < 0) firstKnown = k; lastKnown = k; }
    if (lastKnown < 0) return;
    let k = 0, e = 0;
    while (k < least && k <= lastKnown && stands(old[i + k], now[j + k])) k++;
    while (e < least - k && n - 1 - e >= firstKnown && stands(old[a - 1 - e], now[b - 1 - e])) e++;
  }
  // Whether the new element b is equal to the old one a, which went; then what is known in a gets its like in b.
  function stands(a, b) {
    const found = [];
    if (!gone.has(a) || !alike(a, b, found)) return false;
    for (let i = 0; i < found.length; i += 2) pair(found[i], found[i + 1]);
    return true;
  }
  function pair(old, now) {
    if (pairs.has(old) || taken.has(now) || all.has(now)) return;   // (one that is known already is itself)
    pairs.set(old, now); taken.add(now);
  }
  // Two trees node by node, in step; `found` gets each wanted node of a and the one in its place in b.
  function alike(a, b, found) {
    const todo = [a, b];
    while (todo.length) {
      const q = todo.pop(), p = todo.pop();
      let x = p, y = q, down = true;
      while (x) {
        if (down) {
          if (!y || !same(x, y)) return false;
          if (hosts.has(x)) { const s = dom.shadow(x), t = dom.shadow(y); if (!s || !t) return false; todo.push(s, t); }
          if (wanted.has(x)) found.push(x, y);
          const inX = first(x), inY = first(y);
          if (inX) { x = inX; y = inY; continue; }
          if (inY) return false;
        }
        if (x === p) break;
        const afterX = next(x), afterY = next(y);
        if (afterX) { x = afterX; y = afterY; down = true; continue; }
        if (afterY) return false;
        x = parent(x); y = parent(y); down = false;
      }
    }
    return true;
  }
  function same(x, y) {
    touch();
    const kind = type(x);
    if (kind !== type(y)) return false;
    if (kind !== 1) return dom.name(x) === dom.name(y) && dom.value(x) === dom.value(y);
    if (dom.local(x) !== dom.local(y) || dom.space(x) !== dom.space(y) || dom.prefix(x) !== dom.prefix(y)) return false;
    const mine = dom.attributes(x), theirs = dom.attributes(y);
    if (mine.length !== theirs.length) return false;
    for (let i = 0; i < mine.length; i++) {
      touch();
      const other = theirs.getNamedItemNS(mine[i].namespaceURI, mine[i].localName);
      if (!other || other.value !== mine[i].value) return false;
    }
    return true;
  }
  // The elements a parent had before these changes of its children: from those it has, back through every record. Each
  // one says between which two neighbors nodes went and came. (null stands before the first and after the last.)
  function before(target, list) {
    const after = new Map();
    let from = null;
    for (let n = first(target); n; n = next(n)) { touch(); after.set(from, n); from = n; }
    after.set(from, null);
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i];
      from = r.previousSibling;
      for (let k = 0; k < r.removedNodes.length; k++) { touch(); after.set(from, r.removedNodes[k]); from = r.removedNodes[k]; }
      after.set(from, r.nextSibling);
    }
    const had = [], take = n => { const then = after.get(n); after.delete(n); return then; };   // (each link once: this ends whatever the records say)
    for (let n = take(null); n; n = take(n)) if (isElement(n)) had.push(n);
    return had;
  }
}
