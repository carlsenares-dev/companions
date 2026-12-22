// Which new element stands for which old one when a page draws a part of itself anew (web/redraw.js). Without a browser: a
// few lines below do what the DOM does with children, and write down each change as a MutationObserver would.
// (What the companions make of it, in Chrome: the page "redraw" of web/check-world.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { redrawn } from '../web/redraw.js';

// ---------- a small DOM ----------
let records = [], serial = 0;
class Node {
  childNodes = []; parentNode = null; shadowRoot = null; id = ++serial;
  constructor(localName, text = '') { this.localName = localName; this.data = text; this.nodeType = localName === '#text' ? 3 : localName === '#shadow' ? 11 : 1; }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get firstElementChild() { return this.children[0] ?? null; }
  get nextElementSibling() { const list = this.parentNode?.children ?? []; return list[list.indexOf(this) + 1] ?? null; }
  get isConnected() { for (let n = this; n; n = n.parentNode ?? n.host) if (n === page) return true; return false; }
  get outerHTML() { return this.nodeType === 3 ? this.data : `<${this.localName}>${this.childNodes.map(n => n.outerHTML).join('')}</>`; }
  isEqualNode(other) { return this.outerHTML === other.outerHTML; }
  // Puts `fresh` in the place of the `count` children from `at` on, in one change.
  splice(at, count, ...fresh) {
    for (const n of fresh) n.remove();
    const previousSibling = this.childNodes[at - 1] ?? null, nextSibling = this.childNodes[at + count] ?? null;
    const removedNodes = this.childNodes.splice(at, count, ...fresh);
    for (const n of removedNodes) n.parentNode = null;
    for (const n of fresh) n.parentNode = this;
    records.push({ type: 'childList', target: this, addedNodes: fresh, removedNodes, previousSibling, nextSibling });
  }
  remove() { this.parentNode?.splice(this.parentNode.childNodes.indexOf(this), 1); }
  before(...fresh) { this.parentNode.splice(this.parentNode.childNodes.indexOf(this), 0, ...fresh); }
  append(...fresh) { this.splice(this.childNodes.length, 0, ...fresh); }
  replaceWith(...fresh) { this.parentNode.splice(this.parentNode.childNodes.indexOf(this), 1, ...fresh); }
  replaceChildren(...fresh) { this.splice(0, this.childNodes.length, ...fresh); }
}
const make = (name, ...inner) => { const el = new Node(name); for (const n of inner) { const node = typeof n === 'string' ? new Node('#text', n) : n; node.parentNode = el; el.childNodes.push(node); } return el; };
const li = text => make('li', text), copy = n => { const c = new Node(n.localName, n.data); for (const inner of n.childNodes) { const q = copy(inner); q.parentNode = c; c.childNodes.push(q); } return c; };
const shadow = (host, ...inner) => { host.shadowRoot = make('#shadow', ...inner); host.shadowRoot.host = host; return host; };

let page;
// A page with these in it. change() makes one batch of changes and gives which new element stands for which old one, in the
// words of are() below. Known is all that was on the page, unless it's told otherwise. (As text: comparing the elements themselves would walk through the whole page, and find copies equal.)
function open(...inner) {
  page = make('body', ...inner);
  return (act, { known } = {}) => { const had = new Set(all(page)); records = []; act(); known ??= n => had.has(n); return [...redrawn(records, known)].map(([old, now]) => told(old, now)).sort(); };
}
const told = (old, now) => `${old.outerHTML.slice(0, 40)} ${old.id} is ${now.id}`;
const are = (old, now) => { assert.equal(old.length, now.length); return old.map((n, i) => told(n, now[i])).sort(); };
const all = el => [el, ...[...el.children, ...(el.shadowRoot?.children ?? [])].flatMap(all)];

// ---------- the tests ----------
test('a copy in the place of an element stands for it, and what is in it for what was', () => {
  const card = make('div', make('h2', 'A title'), ' ', make('p', 'Words and ', make('b', 'more'))), after = li('after'), change = open(li('before'), card, after), again = copy(card);
  assert.deepEqual(change(() => card.replaceWith(again)), are(all(card), all(again)));
});

test('so it does when it is taken out and put in by itself, in either order', () => {
  for (const act of [(old, now, next) => { old.remove(); next.before(now); }, (old, now) => { old.before(now); old.remove(); }]) {
    const old = li('one'), next = li('two'), change = open(li('zero'), old, next), now = copy(old);
    assert.deepEqual(change(() => act(old, now, next)), are([old], [now]));
  }
});

test('a list drawn anew, with several equal entries: each stands for the one in its place', () => {
  const entries = ['a', 'x', 'x', 'b', 'x'].map(li), list = make('ul', ...entries), change = open(list), again = entries.map(copy);
  assert.deepEqual(change(() => list.replaceChildren(...again)), are(entries, again));
  // One by one, the way frameworks do: all out from the end, then in from the start.
  const third = again.map(copy);
  assert.deepEqual(change(() => { for (const n of [...again].reverse()) n.remove(); for (const n of third) list.append(n); }), are(again, third));
});

test('an entry less, or one more: the others keep theirs, and none stands for one from elsewhere in the list', () => {
  const names = ['a', 'x', 'c', 'x', 'd', 'e'];
  for (let out = 0; out < names.length; out++) {
    const entries = names.map(li), list = make('ul', ...entries), change = open(list), rest = entries.filter((_, i) => i !== out), again = rest.map(copy);
    assert.deepEqual(change(() => list.replaceChildren(...again)), are(rest, again), `without entry ${out}`);
  }
  const entries = names.map(li), list = make('ul', ...entries), change = open(list), again = [li('new'), ...entries.map(copy), li('last')];
  assert.deepEqual(change(() => list.replaceChildren(...again)), are(entries, again.slice(1, -1)), 'one more at each end');
});

test('only what was taken away gives its place: equal ones that stay are themselves', () => {
  const [a, b, c] = ['x', 'x', 'x'].map(li), list = make('ul', a, b, c), change = open(list);
  assert.deepEqual(change(() => a.remove()), [], 'the others move up');
  assert.deepEqual(change(() => { b.remove(); list.append(li('x')); }), [], 'an equal one at the end of the list is another one');
  const last = list.children.at(-1), now = li('x');
  assert.deepEqual(change(() => last.replaceWith(now)), are([last], [now]));
});

test('one that differs stands for nothing, and one that is equal elsewhere neither', () => {
  const old = li('one'), other = make('ul', li('two')), change = open(make('ul', old, li('three')), other);
  assert.deepEqual(change(() => old.replaceWith(li('One'))), []);
  const two = other.children[0];
  assert.deepEqual(change(() => { two.remove(); page.children[0].append(li('two')); }), [], 'under another parent');
  const three = page.children[0].children[1];
  assert.deepEqual(change(() => page.append(three)), [], 'the element itself, moved');
});

test('in one batch: drawn twice, or a part of what is new changed afterwards', () => {
  const old = make('ul', li('one'), li('two')), change = open(old), first = copy(old), second = copy(old);
  assert.deepEqual(change(() => { old.replaceWith(first); first.replaceWith(second); }), are(all(old), all(second)));
  const third = make('ul');
  assert.deepEqual(change(() => { second.replaceWith(third); third.append(li('one')); third.append(li('two')); }), are(all(second), all(third)));
});

test('shadow roots: a change inside one, and a host put in the place of its equal', () => {
  const inside = make('h3', 'In here'), host = shadow(make('open-card'), inside, make('p', 'Words')), change = open(host), now = copy(inside);
  assert.deepEqual(change(() => inside.replaceWith(now)), are([inside], [now]));
  // (To isEqualNode two hosts are equal whatever is in their shadow roots.)
  const other = shadow(make('open-card'), copy(now), make('p', 'Other words'));
  assert.deepEqual(change(() => host.replaceWith(other)), are([host, now], [other, other.shadowRoot.children[0]]));
});

test('only what is known counts, and a new element that has an id already keeps it', () => {
  const card = make('div', make('p', 'one'), make('p', 'two')), change = open(card), again = copy(card), two = card.children[1];
  assert.deepEqual(change(() => card.replaceWith(again), { known: n => n === two }), are([two], [again.children[1]]));
  assert.deepEqual(change(() => again.replaceWith(copy(again)), { known: () => false }), []);
  const third = page.children[0], fourth = copy(third);
  // (Known: all of the old one, and the first in the new one.)
  assert.deepEqual(change(() => third.replaceWith(fourth), { known: n => all(third).includes(n) || n === fourth.children[0] }), are([third, third.children[1]], [fourth, fourth.children[1]]));
});

test('a long list with a new entry at both ends is told, a far too long one drawn in another order only by its ends', () => {
  const long = (n, act) => {
    const entries = Array.from({ length: n }, (_, i) => li(`entry ${i}`)), list = make('ul', li('first'), ...entries, li('last')), change = open(list), again = entries.map(copy);
    return [change(() => list.replaceChildren(...act(again))), entries, again];
  };
  const [pairs, entries, again] = long(400, list => [li('new'), ...list, li('newer')]);
  assert.deepEqual(pairs, are(entries, again));
  assert.equal(long(1000, list => [li('first'), ...[...list].reverse(), li('last')])[0].length, 2);
});
