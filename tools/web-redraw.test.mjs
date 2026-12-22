// Which new element stands for which old one when a page draws a part of itself anew (web/redraw.js). Without a browser: a
// few lines below do what the DOM does with children, and write down each change as a MutationObserver would.
// (What the companions make of it, in Chrome: the page "redraw" of web/check-world.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { redrawn, reading } from '../web/redraw.js';

// ---------- a small DOM ----------
// What a node is lies where only the DOM's own getters reach it, as in a browser: a page can hang a "parentNode" of its
// own on an element (a form with a field of that name does), and the getter of the prototype still tells the truth.
let records = [], serial = 0, compared = 0, page;
class Node {
  #kids = []; #parent = null; #shadow = null; #host = null; #type; #name; #data; #attrs;
  id = ++serial;
  constructor(name, data = null, attrs = {}) { this.#name = name; this.#data = data; this.#attrs = attrs; this.#type = name === '#text' ? 3 : name === '#shadow' ? 11 : 1; }
  get nodeType() { return this.#type; }
  get nodeName() { return this.#name; }
  get nodeValue() { return this.#data; }
  get parentNode() { return this.#parent; }
  get firstChild() { return this.#kids[0] ?? null; }
  get nextSibling() { const list = this.#parent?.#kids ?? []; return list[list.indexOf(this) + 1] ?? null; }
  get isConnected() { return this.#onPage(); }
  #onPage() { for (let n = this; n; n = n.#parent ?? n.#host) if (n === page) return true; return false; }
  #place() { return this.#parent.#kids.indexOf(this); }
  get localName() { return this.#name; }
  get namespaceURI() { return 'html'; }
  get prefix() { return null; }
  get attributes() {
    compared++;
    const list = Object.entries(this.#attrs).map(([localName, value]) => ({ namespaceURI: null, localName, value }));
    return Object.assign(list, { getNamedItemNS: (space, name) => list.find(a => a.localName === name) ?? null });
  }
  get shadowRoot() { return this.#shadow; }
  get host() { if (!this.#host) throw new TypeError('Illegal invocation'); return this.#host; }
  // For the tests' own use (redraw.js reads none of these).
  get childNodes() { return [...this.#kids]; }
  get children() { return this.#kids.filter(n => n.#type === 1); }
  get outerHTML() { return this.#type === 3 ? this.#data : `<${this.#name}${Object.entries(this.#attrs).map(([k, v]) => ` ${k}="${v}"`).join('')}>${this.#kids.map(n => n.outerHTML).join('')}</>`; }
  set(name, value) { this.#attrs[name] = value; return this; }
  // Puts `fresh` in the place of the `count` children from `at` on, in one change. Only changes on the page are written down.
  #splice(at, count, fresh) {
    const previousSibling = this.#kids[at - 1] ?? null, nextSibling = this.#kids[at + count] ?? null;
    const removedNodes = this.#kids.splice(at, count, ...fresh);
    for (const n of removedNodes) n.#parent = null;
    for (const n of fresh) n.#parent = this;
    if (this.#onPage()) records.push({ type: 'childList', target: this, addedNodes: fresh, removedNodes, previousSibling, nextSibling });
  }
  remove() { this.#parent?.#splice(this.#place(), 1, []); }
  before(...fresh) { for (const n of fresh) n.remove(); this.#parent.#splice(this.#place(), 0, fresh); }
  append(...fresh) { for (const n of fresh) n.remove(); this.#splice(this.#kids.length, 0, fresh); }
  replaceWith(...fresh) { for (const n of fresh) n.remove(); this.#parent.#splice(this.#place(), 1, fresh); }
  replaceChildren(...fresh) { for (const n of fresh) n.remove(); this.#splice(0, this.#kids.length, fresh); }
  put(child) { child.#parent = this; this.#kids.push(child); return child; }   // (for building off the page: no questions asked)
  attachShadow(...inner) { this.#shadow = make('#shadow', ...inner); this.#shadow.#host = this; return this; }
  copy() { const c = new Node(this.#name, this.#data, { ...this.#attrs }); c.#kids = this.#kids.map(n => { const q = n.copy(); q.#parent = c; return q; }); return c; }
}
const prototype = (...names) => ({ prototype: Object.defineProperties({}, Object.fromEntries(names.map(name => [name, Object.getOwnPropertyDescriptor(Node.prototype, name)]))) });
const win = { Node: prototype('nodeType', 'nodeName', 'nodeValue', 'parentNode', 'firstChild', 'nextSibling', 'isConnected'),
  Element: prototype('localName', 'namespaceURI', 'prefix', 'attributes', 'shadowRoot'), ShadowRoot: prototype('host') };
const dom = reading(win);
const make = (name, ...inner) => { const el = new Node(name); el.append(...inner.map(n => (typeof n === 'string' ? new Node('#text', n) : n))); return el; };
const li = text => make('li', text), copy = n => n.copy();
const shadow = (host, ...inner) => host.attachShadow(...inner);

// A page with these in it. change() makes one batch of changes and gives which new element stands for which old one, in the
// words of are() below. Known is all that was on the page, unless it's told otherwise. (As text: comparing the elements
// themselves would walk through the whole page, and find copies equal.)
function open(...inner) {
  page = make('body', ...inner);
  return (act, { known, most } = {}) => {
    known ??= all(page);
    records = []; act();
    const pairs = redrawn(records, () => new Set(known), dom, most);
    assert.equal(new Set(pairs.values()).size, pairs.size, 'no new element stands for two old ones');
    return [...pairs].map(([old, now]) => told(old, now)).sort();
  };
}
const told = (old, now) => `${old.outerHTML.slice(0, 40)} ${old.id} is ${now.id}`;
const are = (old, now) => { assert.equal(old.length, now.length); return old.map((n, i) => told(n, now[i])).sort(); };
const all = el => [el, ...[...el.children, ...(el.shadowRoot?.children ?? [])].flatMap(all)];

// ---------- the rule ----------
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

test('as many as before, some of them others: those in the same place that are equal keep theirs', () => {
  const entries = ['a', 'b', 'c', 'd', 'e'].map(li), list = make('ul', ...entries), change = open(list), again = ['a', 'B', 'c', 'D', 'e'].map(li);
  assert.deepEqual(change(() => list.replaceChildren(...again)), are([entries[0], entries[2], entries[4]], [again[0], again[2], again[4]]));
  const turned = [...again].reverse().map(copy);
  assert.deepEqual(change(() => list.replaceChildren(...turned)), are([again[2]], [turned[2]]), 'in another order: only the one whose place is the same');
});

test('an entry less, or more at one end: the others keep theirs, and none stands for one from elsewhere in the list', () => {
  const names = ['a', 'x', 'c', 'x', 'd', 'e'];
  for (let out = 0; out < names.length; out++) {
    const entries = names.map(li), list = make('ul', ...entries), change = open(list), rest = entries.filter((_, i) => i !== out), again = rest.map(copy);
    assert.deepEqual(change(() => list.replaceChildren(...again)), are(rest, again), `without entry ${out}`);
  }
  for (const [where, more] of [['first', list => [li('new'), ...list]], ['last', list => [...list, li('new'), li('newer')]]]) {
    const entries = names.map(li), list = make('ul', ...entries), change = open(list), again = entries.map(copy);
    assert.deepEqual(change(() => list.replaceChildren(...more(again))), are(entries, again), `new ones ${where}`);
  }
  // Counted from either end every place is another one: all of them are new.
  const entries = names.map(li), list = make('ul', ...entries), change = open(list);
  assert.deepEqual(change(() => list.replaceChildren(li('new'), ...entries.map(copy), li('last'))), [], 'one more at each end');
});

test('only what was taken away gives its place: equal ones that stay are themselves', () => {
  const [a, b, c] = ['x', 'x', 'x'].map(li), list = make('ul', a, b, c), change = open(list);
  assert.deepEqual(change(() => a.remove()), [], 'the others move up');
  assert.deepEqual(change(() => { b.remove(); list.append(li('x')); }), [], 'an equal one at the end of the list is another one');
  const last = list.children.at(-1), now = li('x');
  assert.deepEqual(change(() => last.replaceWith(now)), are([last], [now]));
});

test('nothing is told across one that stayed, so nobody jumps to the other side of it', () => {
  const stays = li('stays'), row = li('x'), list = make('ul', stays, row), change = open(list), now = li('x');
  assert.deepEqual(change(() => { row.remove(); stays.before(now); }), [], 'taken out after it, an equal one put in before it');
  const [a, b, c, d] = ['x', 'y', 'x', 'z'].map(li), other = make('ul', a, b, c, d), turn = open(other), fresh = li('x');
  assert.deepEqual(turn(() => { a.remove(); d.before(fresh); }), [], 'two between it and where it was');
  // The staying ones in another order: no stretch between them is what it was.
  const [p, q, r] = ['p', 'x', 'r'].map(li), third = make('ul', p, q, r), swap = open(third), x = li('x');
  assert.deepEqual(swap(() => { q.replaceWith(x); third.append(p); }), []);
});

test('one that differs stands for nothing, and one that is equal elsewhere neither', () => {
  const old = li('one'), other = make('ul', li('two')), change = open(make('ul', old, li('three')), other);
  assert.deepEqual(change(() => old.replaceWith(li('One'))), []);
  const two = other.children[0];
  assert.deepEqual(change(() => { two.remove(); page.children[0].append(li('two')); }), [], 'under another parent');
  const three = page.children[0].children[1];
  assert.deepEqual(change(() => page.append(three)), [], 'the element itself, moved');
});

test('equal means node by node: attributes, and how a text is cut into nodes', () => {
  const plain = () => [li('before'), make('li', 'one text'), li('after')];
  for (const [what, other] of [['two text nodes that read the same', make('li', 'one ', 'text')], ['another attribute', make('li', 'one text').set('class', 'new')], ['an element more', make('li', 'one text', make('b'))]]) {
    const entries = plain(), list = make('ul', ...entries), change = open(list);
    assert.deepEqual(change(() => list.replaceChildren(li('Before'), other, li('After'))), [], what);
  }
  const marked = make('li', 'one text').set('class', 'a').set('title', 'b'), change = open(make('ul', marked)), again = copy(marked);
  assert.deepEqual(change(() => marked.replaceWith(again)), are([marked], [again]), 'the same attributes');
});

test('in one batch: drawn twice, or a part of what is new changed afterwards', () => {
  const old = make('ul', li('one'), li('two')), change = open(old), first = copy(old), second = copy(old);
  assert.deepEqual(change(() => { old.replaceWith(first); first.replaceWith(second); }), are(all(old), all(second)));
  const third = make('ul');
  assert.deepEqual(change(() => { second.replaceWith(third); third.append(li('one')); third.append(li('two')); }), are(all(second), all(third)));
});

test('one id stays one element\'s: a row moved into the new card and replaced there has one that stands for it, not two', () => {
  const row = li('x'), twin = li('x'), card = make('div', row, twin), change = open(card), next = make('div'), now = li('x');
  // (The page shows [x, x], then a card with the one x that is new. Both old rows could claim it.)
  const pairs = change(() => { next.append(row); card.replaceWith(next); row.replaceWith(now); });
  assert.equal(pairs.filter(p => p.endsWith(` is ${now.id}`)).length, 1, pairs.join('; '));
});

test('shadow roots: a change inside one, and a host put in the place of its equal', () => {
  const inside = make('h3', 'In here'), host = shadow(make('open-card'), inside, make('p', 'Words')), change = open(host), now = copy(inside);
  assert.deepEqual(change(() => inside.replaceWith(now)), are([inside], [now]));
  const other = shadow(make('open-card'), copy(now), make('p', 'Words'));
  assert.deepEqual(change(() => host.replaceWith(other)), are([host, ...host.shadowRoot.children], [other, ...other.shadowRoot.children]));
  // Where somebody known is inside, the new host needs an equal shadow root; else only what is in it doesn't matter.
  const third = shadow(make('open-card'), make('h3', 'In here'), make('p', 'Other words')), heading = other.shadowRoot.children[0];
  assert.deepEqual(change(() => other.replaceWith(third), { known: [other, heading] }), []);
  const fourth = shadow(make('open-card'), make('p', 'Nothing alike'));
  assert.deepEqual(change(() => third.replaceWith(fourth), { known: [third] }), are([third], [fourth]));
  assert.deepEqual(change(() => fourth.replaceWith(make('open-card')), { known: all(fourth) }), [], 'no shadow root');
});

test('only what is known counts, and a new element that is known already is itself', () => {
  const card = make('div', make('p', 'one'), make('p', 'two')), change = open(card), again = copy(card), two = card.children[1];
  assert.deepEqual(change(() => card.replaceWith(again), { known: [two] }), are([two], [again.children[1]]));
  assert.deepEqual(change(() => again.replaceWith(copy(again)), { known: [] }), []);
  const third = page.children[0], fourth = copy(third);
  // (Known: all of the old one, and the first in the new one.)
  assert.deepEqual(change(() => third.replaceWith(fourth), { known: [...all(third), fourth.children[0]] }), are([third, third.children[1]], [fourth, fourth.children[1]]));
});

// ---------- on other people's pages ----------
test('what a page hangs on its elements changes nothing: the DOM\'s own getters are asked', () => {
  const own = el => {
    for (const name of ['parentNode', 'firstChild', 'nextSibling', 'isConnected', 'nodeType', 'attributes', 'shadowRoot', 'children', 'localName'])
      Object.defineProperty(el, name, { get() { throw new Error(`the page's own ${name}`); } });
    el.isEqualNode = () => { throw new Error('the page\'s own isEqualNode'); };
    return el;
  };
  const form = own(make('form', own(make('input')), make('p', 'Words'))), list = own(make('div', li('before'), form)), change = open(list), again = own(copy(form));
  assert.deepEqual(change(() => form.replaceWith(again), { known: [form, form.childNodes[1]] }), are([form, form.childNodes[1]], [again, again.childNodes[1]]));
});

test('it never throws: when the page\'s nodes can\'t be read, or anything else goes wrong, nobody stands for anybody', () => {
  assert.equal(reading({}), null);
  assert.equal(reading({ Node: { prototype: {} }, Element: { prototype: {} }, ShadowRoot: { prototype: {} } }), null);
  const old = li('one'), change = open(old), now = li('one');
  old.replaceWith(now);
  assert.equal(redrawn(records, () => new Set([old]), null).size, 0);
  assert.equal(redrawn(records, () => { throw new Error('no'); }, dom).size, 0);
  assert.equal(redrawn([{ type: 'childList', target: page, removedNodes: [old], addedNodes: [now] }, { type: 'childList' }], () => new Set([old]), dom).size, 0, 'a record that is none');
  assert.equal(redrawn(records, () => new Set([old]), { ...dom, attributes: () => { throw new Error('no'); } }).size, 0);
  assert.equal(redrawn(records, () => new Set([old]), dom).size, 1);
  assert.deepEqual(change(() => {}), []);
});

// A chain of elements this deep, each in the one before, with a text at the bottom. (Built and read without recursion.)
function deep(levels) {
  const top = make('div'), within = [top];
  for (let i = 1; i < levels; i++) within.push(within.at(-1).put(new Node('div')));
  within.at(-1).put(new Node('#text', 'at the bottom'));
  return within;
}
test('a very deep part of the page is walked without recursion, and one too deep for a look is left alone', () => {
  const old = deep(30000), now = deep(30000);
  page = make('body', old[0]); records = [];
  old[0].replaceWith(now[0]);
  const pairs = redrawn(records, () => new Set([old.at(-1)]), dom, 1e6);
  assert.deepEqual([...pairs], [[old.at(-1), now.at(-1)]]);
  assert.equal(redrawn(records, () => new Set([old.at(-1)]), dom).size, 0, 'more than a look may touch');
});

test('a list of 10,000 equal rows drawn anew: only the rows somebody is on are compared, and a look has a limit', () => {
  const rows = n => Array.from({ length: n }, () => make('li', make('a', 'A row'), ' like the others'));
  const old = rows(10000), list = make('ul', ...old), change = open(list), again = rows(10000), known = [old[17], old[5000], old[9999]];
  compared = 0;
  assert.deepEqual(change(() => list.replaceChildren(...again), { known, most: 1e6 }), are(known, [again[17], again[5000], again[9999]]));
  assert.ok(compared <= 12, `${compared} elements compared for three rows of two elements`);
  // One row less: every row up to the one somebody is on has to be compared. That is too much for one look.
  const third = rows(9999), on = [again[9000]];
  compared = 0;
  assert.deepEqual(change(() => list.replaceChildren(...third), { known: on, most: 30000 }), []);
  assert.ok(compared <= 30000, `${compared} elements compared`);
  // And a look that is cut short gives nothing at all, not the part it got to.
  const [a, b] = rows(2), small = make('ul', a, b), both = open(small), [c, d] = rows(2);
  assert.deepEqual(both(() => small.replaceChildren(c, d), { most: 12 }), []);
  assert.deepEqual(both(() => small.replaceChildren(a, b), { known: [c, d, ...all(c), ...all(d)], most: 100 }).length, 4);
});
