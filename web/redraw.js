// What a page put in the place of what it took away. Pages often draw a part of themselves anew (innerHTML, a framework,
// a copy in place of the element), and to the eye nothing happened. page-world.js lets the new elements go on as the old
// ones, so whoever sits on one stays there.
//
//   redrawn(records, known)   // Map of old element -> new one, for the old ones known(element) says yes to
//
// A new element stands for an old one when these changes of the page (MutationRecords: all since the last look) took the
// old one off the page and brought the new one, the two are equal (isEqualNode), and they have the same place under the
// same parent: between the same neighbors, and several equal ones in the same order. What is in them goes side by side,
// open shadow roots too.
// An element that was on the page all along never stands for another, and one that only looks alike elsewhere neither. In
// a new element that differs nothing is looked for, though parts of it may be as they were: whoever sits there falls.
const MOST = 250000;          // comparisons in one parent's children (500 old ones by 500 new ones); beyond that only its first and last ones in a row are told

export function redrawn(records, known) {
  const pairs = new Map(), parents = new Map();
  for (const r of records) {
    if (r.type !== 'childList') continue;
    if (!parents.has(r.target)) parents.set(r.target, []);
    parents.get(r.target).push(r);
  }
  for (const [parent, list] of parents) {
    // (Only where something known went and something new came: a page that redraws much pays little.)
    if (parent.isConnected && list.some(r => some(r.addedNodes, isElement))
      && list.some(r => some(r.removedNodes, n => isElement(n) && !n.isConnected && holds(n, known)))) align(before(parent, list), [...parent.children]);
  }
  return pairs;

  // Pairs up the children a parent had and those it has.
  function align(old, now) {
    const were = new Set(old), gone = n => !n.isConnected, fresh = n => !were.has(n);
    const same = (a, b) => a === b || (gone(a) && fresh(b) && a.isEqualNode(b));
    let start = 0, a = old.length, b = now.length;
    while (start < a && start < b && same(old[start], now[start])) sideBySide(old[start], now[start++]);
    while (a > start && b > start && same(old[a - 1], now[b - 1])) sideBySide(old[--a], now[--b]);
    const left = old.slice(start, a), right = now.slice(start, b), width = right.length + 1;
    if (!left.length || !right.length || left.length * right.length > MOST) return;
    // What is left, in the order that keeps the most of them (the longest common subsequence). One that stayed on the page
    // is only the same as itself; the others are told by their HTML, so nobody is compared with everybody.
    const numbers = new Map(), number = key => { if (!numbers.has(key)) numbers.set(key, numbers.size); return numbers.get(key); };
    const x = left.map(n => number(gone(n) ? n.outerHTML : n)), y = right.map(n => number(fresh(n) ? n.outerHTML : n));
    const most = new Uint16Array((left.length + 1) * width);
    for (let p = left.length - 1; p >= 0; p--) for (let q = right.length - 1; q >= 0; q--) {
      most[p * width + q] = x[p] === y[q] ? most[(p + 1) * width + q + 1] + 1 : Math.max(most[(p + 1) * width + q], most[p * width + q + 1]);
    }
    for (let p = 0, q = 0; p < left.length && q < right.length;) {
      if (x[p] === y[q]) sideBySide(left[p++], right[q++]);
      else if (most[(p + 1) * width + q] >= most[p * width + q + 1]) p++;
      else q++;
    }
  }
  function sideBySide(a, b) {
    if (a === b) return;
    if (known(a) && !known(b)) pairs.set(a, b);
    for (let p = a.firstElementChild, q = b.firstElementChild; p && q; p = p.nextElementSibling, q = q.nextElementSibling) sideBySide(p, q);
    if (a.shadowRoot && b.shadowRoot) align([...a.shadowRoot.children], [...b.shadowRoot.children]);
  }
}

const isElement = n => n.nodeType === 1;
const some = (list, is) => { for (const n of list) if (is(n)) return true; return false; };
const holds = (el, known) => known(el) || some(el.children, n => holds(n, known)) || (!!el.shadowRoot && some(el.shadowRoot.children, n => holds(n, known)));

// The elements a parent had before these changes of its children: from those it has, back through every record. Each one
// says between which two neighbors nodes went and came. (null stands before the first and after the last.)
function before(parent, records) {
  const next = new Map(), link = (list, from, to) => { for (const n of list) { next.set(from, n); from = n; } next.set(from, to); };
  link(parent.childNodes, null, null);
  for (let i = records.length - 1; i >= 0; i--) link(records[i].removedNodes, records[i].previousSibling, records[i].nextSibling);
  const had = [], take = n => { const after = next.get(n); next.delete(n); return after; };   // (each link once: this ends whatever the records say)
  for (let n = take(null); n; n = take(n)) if (isElement(n)) had.push(n);
  return had;
}
