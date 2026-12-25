// How the menu draws a page (ui/menu/tree.js): only what differs is changed, and nobody loses what they have a hand on.
//   node --test tools/menu-tree.test.mjs
import { click, on, openPage, send, type } from './lib/pretend-page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { draw, h, kept, part } from '../ui/menu/tree.js';

// What the menu tells it: what somebody has a hand on. (down: what the pointer is down in)
let down = null;
const hands = (facts = []) => ({ facts, isHeld: node => node.contains(down), isTypedIn: node => ['text', 'color'].includes(on().getAttribute('type')) && node.contains(on()), isInUse: node => node.contains(on()) || node.contains(down) });
function begin() {
  const page = openPage(), root = document.createElement('div');
  down = null;
  page.body.append(root);
  return { root, find: page.find, all: page.all, put: (trees, facts) => draw(root, trees, hands(facts)) };
}
// What stands in the document, as text that can be compared.
function look(node) {
  if (node.nodeType === 3) return node.textContent;
  const has = [...node.attributes].sort(([a], [b]) => (a < b ? -1 : 1)), style = Object.entries(node.style).filter(([, value]) => typeof value === 'string').sort();
  return { tag: node.tag, has, style, value: node.value, checked: node.checked, shows: node.shows, in: node.childNodes.map(look) };
}

test('a page that is drawn again is the same page, element for element', () => {
  const { put, all } = begin(), page = size => [h('p', {}, `Size ${size}`), h('button', { class: 'more', 'aria-pressed': 'true' }, 'More')];
  put(page(3));
  const before = all('*');
  put(page(4));
  assert.deepEqual(all('*').map((node, i) => node === before[i]), before.map(() => true));
  assert.equal(all('p')[0].textContent, 'Size 4');
});

test('an attribute, a style and a listener that are gone are gone', () => {
  const { put, find } = begin(), heard = [];
  put(h('button', { class: 'on', title: 'Why', hidden: true, style: { '--at': 1, width: '20px' }, onclick: () => heard.push('first') }));
  const button = find('button');
  put(h('button', { style: { '--at': 2 } }));
  click(button);
  assert.deepEqual([button.className, button.hasAttribute('title'), button.hidden, button.style['--at'], button.style.width, heard], ['', false, false, '2', undefined, []]);
  put(h('button', { onclick: () => heard.push('second') }));
  put(h('button', { onclick: () => heard.push('third') }));
  click(button);
  assert.deepEqual(heard, ['third']);
});

test('one that goes takes nobody else with it, and the focus stays where it is, in whatever order they stand', () => {
  const { put, find } = begin(), row = id => h('div', { key: id, class: 'row' }, h('button', { 'data-focus': id }, id));
  put(['a', 'b', 'c', 'd'].map(row));
  const c = find('[data-focus="c"]');
  c.focus();
  for (const order of [['c', 'd'], ['a', 'b', 'c'], ['c', 'b', 'a'], ['d', 'x', 'c', 'y', 'b'], ['c'], ['b', 'c']]) {
    let left = false;
    c.addEventListener('focusin', () => { left = true; });
    put(order.map(row));
    assert.equal(find('[data-focus="c"]'), c, `${order}: the same button`);
    assert.equal(on(), c, `${order}: still has the focus`);
    assert.equal(left, false, `${order}: and never lost it`);
    assert.deepEqual(find('div').childNodes.map(one => one.textContent), order);
  }
});

test('a slider that is pulled stays under the finger while other changes arrive, and says what is so once it is let go', () => {
  const { put, find } = begin(), page = (size, others) => h('div', {}, others.map(one => h('p', { key: one }, one)), h('input', { type: 'range', key: 'size', value: String(size) }));
  put(page(3, []));
  const slider = find('input');
  slider.focus(); down = slider;
  slider.value = '6';                                          // (pulled, and the page hasn't taken it)
  assert.equal(put(page(3, ['Neko'])), true, 'it isn’t where the page has it, so it’s looked at again');
  assert.equal(slider.value, '6');
  assert.equal(put(page(4, ['Bit', 'Neko'])), true, 'it has to be drawn again');
  assert.deepEqual([find('input') === slider, slider.value, on() === slider], [true, '6', true]);
  down = null;
  assert.equal(put(page(4, ['Bit', 'Neko'])), false);
  assert.equal(slider.value, '4');
});

test('a field whose text changed elsewhere while the mouse was down in it says so once it is let go, though it still has the focus', () => {
  const { put, find } = begin(), page = value => h('input', { type: 'text', key: 'name', value });
  put(page('Moss'));
  const field = find('input');
  field.focus(); down = field;
  assert.equal(put(page('Fern')), true);
  assert.equal(field.value, 'Moss', 'nobody takes it out of the hand');
  down = null;
  put(page('Fern'));
  assert.equal(field.value, 'Fern');
  field.value = 'Fern and M';
  put(page('Fern'));
  assert.equal(field.value, 'Fern and M', 'what is written since stays');
});

test('one that can’t be drawn is missing, everything else is there, and the next drawing tries again', t => {
  const { put, find, root } = begin(), told = t.mock.method(console, 'error', () => {}), no = () => { throw new Error('its picture is gone'); };
  let works = true;
  const fails = () => { if (!works) no(); return document.createElement('section'); };
  const page = size => [h('p', { key: 'size' }, `Size ${size}`), part({ key: 'made', facts: [size], build: fails }), h('div', { key: 'row', class: 'row' }, h('canvas', { mark: `bit ${size}`, paint: () => { if (!works) no(); } }), h('button', {}, 'Bit')),
    h('button', { key: 'last', 'aria-checked': String(size > 3) }, 'Large')];
  put(page(3));
  const [row, last] = [find('.row'), find('[aria-checked]')];
  works = false;
  for (const size of [4, 5]) {
    put(page(size));
    assert.deepEqual([root.textContent, find('section'), find('canvas'), find('.row') === row, last.getAttribute('aria-checked')], [`Size ${size}BitLarge`, null, null, true, 'true']);
  }
  assert.deepEqual([told.mock.callCount(), told.mock.calls[0].arguments[0].message], [4, 'its picture is gone']);
  works = true;
  put(page(5));
  assert.deepEqual([!!find('section'), !!find('canvas'), find('.row') === row, find('[aria-checked]') === last], [true, true, true, true]);
  assert.deepEqual(root.childNodes.map(node => node.tag), ['p', 'section', 'div', 'button'], 'in their order, and nothing is left of those that failed');
});

test('what somebody writes stays when something else changes, and goes when the page empties the field', () => {
  const { put, find } = begin(), page = (value, more = '') => [h('input', { type: 'text', key: 'name', value }), h('p', {}, more)];
  put(page('Pip'));
  const field = find('input');
  field.focus(); type(field, 'Pippa');
  put(page('Pip', 'something else'));
  assert.equal(field.value, 'Pippa');
  put(page(''));
  assert.equal(field.value, '');
  type(field, 'never taken'); document.body.focus(); document.activeElement = document.body;
  put(page(''));
  assert.equal(field.value, '', 'left without a word, it says what is so');
});

test('an element that somebody else made is only put in its place', () => {
  const { put, find, root } = begin(), editor = document.createElement('section');
  editor.append(document.createElement('canvas')); editor.setAttribute('class', 'editor');
  put([h('p', {}, 'Behind'), kept('editor', editor)]);
  const inside = editor.firstChild;
  put([h('section', { class: 'mine' }, 'Mine'), kept('editor', editor), h('p', {}, 'Behind')]);
  assert.deepEqual([find('.editor') === editor, editor.firstChild === inside, editor.className], [true, true, 'editor']);
  put([h('div', { key: 'elsewhere' }, kept('editor', editor))]);
  assert.equal(editor.parentNode.parentNode, root);
  put([h('section', {}, 'Mine')]);
  assert.deepEqual([editor.isConnected, editor.childNodes.length, find('section') === editor], [false, 1, false]);
});

test('a part is made anew only when what it was made from is another', () => {
  const { put, find } = begin(), me = { design: { id: 'bit' } };
  let made = 0;
  const page = (one, facts, common) => put([h('p', {}, String(facts)), part({ key: 'colors', me: one, facts, build: () => { made++; const node = document.createElement('div'); node.setAttribute('class', `made ${made}`); return node; } })], common);
  page(me, [1], ['en', 0]);
  const first = find('.made');
  page(me, [1], ['en', 0]); page({ ...me }, [1], ['en', 0]);
  assert.deepEqual([made, find('.made') === first], [1, true]);
  for (const [one, facts, common] of [[me, [2], ['en', 0]], [me, [2], ['de', 0]], [me, [2], ['de', 1]], [{ design: { id: 'bit' } }, [2], ['de', 1]]]) { const was = made; page(one, facts, common); assert.equal(made, was + 1); }
});

test('a part is never made anew under a hand, but as soon as it has let go', () => {
  const { put, find } = begin();
  const page = fact => part({ key: 'colors', facts: [fact], build: () => { const node = document.createElement('div'), field = document.createElement('input'), button = document.createElement('button'); field.setAttribute('type', 'color'); node.append(fact, field, button); return node; } });
  put(page('one'));
  const [first, field, button] = [find('div div'), find('input'), find('button')];
  down = button;
  assert.equal(put(page('two')), true);
  assert.equal(find('div div'), first);
  down = null; field.focus();
  assert.equal(put(page('two')), true, 'a color is being picked');
  button.focus();
  assert.equal(put(page('two')), false, 'a button that was pressed waits for nobody: it is what made the change');
  assert.equal(find('div div').textContent, 'two');
  put(part({ key: 'colors', facts: ['three'], build: () => null }));
  assert.equal(find('div div'), null, 'and one with nothing to show is nothing');
});

test('a part whose field goes on in the next one is made anew also while somebody types in it, and the field stays theirs; not while it’s held', () => {
  const { put, find } = begin(), field = document.createElement('input');
  field.setAttribute('type', 'text');
  const page = (fact, goesOn = true) => part({ key: 'card', facts: [fact], goesOn, build: () => { const node = document.createElement('div'); node.append(field, fact); return node; } });
  put(page('one'));
  field.focus(); type(field, 'Pippa');
  assert.equal(put(page('two', false)), true, 'without that it waits');
  assert.equal(find('div div').textContent, 'one');
  assert.equal(put(page('two')), false);
  assert.deepEqual([find('div div').textContent, find('input') === field, field.value], ['two', true, 'Pippa']);
  down = field;
  assert.equal(put(page('three')), true, 'held, it waits all the same');
  assert.equal(find('div div').textContent, 'two');
});

test('a picture is painted anew only when it shows something else', () => {
  const { put } = begin(), painted = [];
  const page = (mark, w) => h('canvas', { mark, width: w, paint: node => painted.push([mark, node.getAttribute('width')]) });
  put(page('bit', 20)); put(page('bit', 20)); put(page('neko', 24));
  assert.deepEqual(painted, [['bit', '20'], ['neko', '24']]);
});

// ---------- a thousand changes ----------
// Pages by chance, one after another: each has to look as if it had been drawn into an empty place, and whatever has a key and is still
// among the same neighbors has to be the same element.
function dice(seed) { return () => { seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ (seed >>> 12)) >>> 0) / 2 ** 32; }; }
function pages(chance) {
  const any = list => list[Math.floor(chance() * list.length)], maybe = value => (chance() < 0.5 ? value : any([null, undefined, false]));
  const others = ['A', 'B'].map(name => { const node = document.createElement('aside'); node.append(name); return node; });
  function tree(deep, used) {
    const kind = chance(), left = others.filter(one => !used.has(one));
    if (kind < 0.12) return any(['text', 'more text', '7']);
    if (kind < 0.17 && left.length) { const node = any(left); used.add(node); return kept(node.textContent, node); }
    if (kind < 0.24) { const fact = any(['x', 'y']); return part({ key: 'part', facts: [fact], build: () => { const node = document.createElement('div'); node.append(fact); return node; } }); }
    const tag = any(['div', 'button', 'input', 'canvas', 'span']);
    const props = { class: maybe(any(['on', 'off'])), title: maybe('why'), hidden: maybe(true), 'aria-checked': maybe(String(chance() < 0.5)), style: maybe({ '--at': any([1, 2]), ...(chance() < 0.5 && { width: '3px' }) }) };
    if (tag === 'input') Object.assign(props, { type: 'text', value: any(['', 'a', 'b']) });
    if (tag === 'canvas') { props.mark = any(['m', 'n']); props.paint = node => { node.shows = props.mark; }; }
    if (tag === 'span' && chance() < 0.4) return h('span', { ...props, svg: '<svg></svg>' });
    return h(tag, props, ...(deep && !['input', 'canvas'].includes(tag) ? row(deep - 1, used) : []));
  }
  function row(deep, used) {
    const list = Array.from({ length: Math.floor(chance() * 6) }, () => { const one = tree(deep, used); if (one.tag && chance() < 0.6) one.props.key = any('abcdefgh'); return one; });
    const seen = new Set();
    return list.filter(one => { const key = one.props?.key; if (key === undefined) return true; if (seen.has(key)) return false; seen.add(key); return true; });
  }
  return () => row(3, new Set());
}
test('a thousand changes by chance each end as the page drawn fresh, with the same elements for the same things', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { root } = begin(), next = pages(dice(seed));
    let was = [];
    for (let i = 0; i < 250; i++) {
      const trees = next(), before = new Map(was.map((tree, at) => [tree.props?.key === undefined ? null : `${tree.tag ?? 'part'} ${tree.props.key}`, [root.childNodes[at], tree]]));
      draw(root, trees);
      const now = look(root);
      for (const [at, tree] of trees.entries()) {
        const [node, old] = (tree.tag && tree.props.key !== undefined && before.get(`${tree.tag} ${tree.props.key}`)) || [];
        if (node && old.tag === tree.tag) assert.equal(root.childNodes[at], node, `seed ${seed}, change ${i}: ${tree.tag} ${tree.props.key} is another element`);
      }
      const fresh = document.createElement('div');
      draw(fresh, trees);                                      // (this takes what somebody else made out of the first one, so it was looked at before)
      assert.deepEqual(now, look(fresh), `seed ${seed}, change ${i}`);
      draw(root, trees);                                       // (and gets it back)
      assert.deepEqual(look(root), now, `seed ${seed}, change ${i}: drawn once more it's the same`);
      was = trees;
    }
  }
});
