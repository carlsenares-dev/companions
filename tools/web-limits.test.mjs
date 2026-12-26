// How much of a very large page the website script looks at (web/page-scan.js, web/page-world.js): its limits count before the
// work, not after it. Without a browser: tools/lib/small-dom.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { reading } from '../web/dom.js';
import { backgroundAt, scanPage, textRuns } from '../web/page-scan.js';
import { linesFrom } from '../web/page-world.js';
import { make, pageOf, state } from './lib/small-dom.mjs';

function discover(...inner) {
  const doc = pageOf(...inner), ids = new Map();
  state.styles = 0;
  const scan = scanPage({ root: doc, doc, dom: reading(doc), exclude: new Set(), idOf: el => { if (!ids.has(el)) ids.set(el, 'w' + ids.size); return ids.get(el); },
    view: { width: 800, height: 600 }, band: { top: -1200, bottom: 1800 } });
  return { scan, styles: state.styles };
}
const many = (n, one) => Array.from({ length: n }, (_, i) => one(i));

const HIDE = { display: 'none' }, hidden = (i, name = 'div') => Object.assign(make(name, 'Row ' + i), { css: HIDE });

test('of a list with tens of thousands of entries no more is read than the budget of a discovery', () => {
  for (const [kind, one] of Object.entries({ 'one below the other': i => make('div', 'Row ' + i), 'in a line': i => make('b', 'word ' + i) })) {
    const { scan, styles } = discover(make('p', 'Before'), make('div', ...many(20000, one)), make('p', 'After'));
    assert.ok(scan.truncated && scan.visited === 5001, `${kind}: ${scan.visited} elements`);
    assert.ok(styles < 10100, `${kind}: ${styles} styles read`);
    assert.ok(scan.blocks.length >= 1, `${kind}: what comes before it is found`);
  }
});

test('what is hidden, or nothing to see by itself, uses up little of the budget: all that shows after it is found', () => {
  const kinds = { 'display: none': i => hidden(i), 'aria-hidden': i => make('b', 'Row ' + i).set('aria-hidden', 'true'), 'line breaks': () => make('br'), scripts: () => make('script', '{}'),
    'see-through': i => Object.assign(make('div', 'Row ' + i), { css: { opacity: '0' } }), 'left out by the page': i => make('div', 'Row ' + i).set('data-companions-ignore', '') };
  for (const [kind, one] of Object.entries(kinds)) {
    const { scan } = discover(make('p', 'Before ', ...many(6000, one), 'and after'), make('div', ...many(6000, one), 'Own words'), ...many(300, i => make('p', 'Line ' + i)), make('button', 'Send'));
    assert.ok(!scan.truncated && scan.visited === 304 + 12000 / 4, `${kind}: ${scan.visited} elements`);
    assert.deepEqual([scan.blocks.length, scan.owners.filter(o => o.type === 'control').length], [302, 1], kind);
    assert.ok(scan.blocks.every(b => !b.runs.cut), `${kind}: no text is cut off`);
  }
});

test('so do line breaks and hidden parts inside a part of a text, and no more of them are read than the budget allows', () => {
  for (const one of [() => make('br'), () => make('b', 'x').set('aria-hidden', 'true')]) {
    const { scan } = discover(make('p', make('span', ...many(6000, one), 'words')), make('p', 'After'));
    assert.ok(!scan.truncated && scan.visited === 4 + 6000 / 4 && scan.blocks.length === 2, `${scan.visited} elements, ${scan.blocks.length} blocks`);
  }
  const p = make('p', make('span', ...many(30000, () => make('br')), 'words')), dom = reading(pageOf(p));
  let read = 0;
  textRuns(p, { ...dom, localName: n => { read++; return dom.localName(n); } }, 5000);
  assert.ok(read < 20100, `${read} names read`);
});

test('hidden elements have a limit too', () => {
  const { scan, styles } = discover(make('p', 'Before'), make('div', ...many(30000, i => hidden(i))), make('p', 'After'));
  assert.ok(scan.truncated && scan.blocks.length === 1 && styles < 40100, `${scan.blocks.length} blocks, ${styles} styles read`);
});

test('a page within the budget is found whole, a long line of its words too', () => {
  const words = make('p', ...many(2400, i => make('b', 'word ' + i))), { scan } = discover(make('div', ...many(2400, i => make('div', 'Row ' + i))), words, make('p', 'After'));
  assert.ok(!scan.truncated && scan.blocks.length === 2402);
  const [first, last] = scan.blocks.find(b => b.el === words).runs[0];
  assert.deepEqual([first, last], [words.childNodes[0], words.childNodes[2399]]);
  const cut = textRuns(words, reading(pageOf(words)), 100);
  assert.deepEqual([cut[0][1], cut.cut], [words.childNodes[99], true], 'with less left to look at, its text goes as far as that, and says so');
});

test('a slot that is given only text shows none of what it has by itself', () => {
  const slot = make('slot', make('button', 'By itself')), [text] = make('p', 'Given').childNodes;
  slot.assignedNodes = () => [text];
  assert.equal(discover(make('div', slot)).scan.owners.filter(o => o.type === 'control').length, 0);
  slot.assignedNodes = () => [];
  assert.equal(discover(make('div', slot)).scan.owners.filter(o => o.type === 'control').length, 1);
});

test('the way up through shadow trees ends where one says it belongs to something inside itself', () => {
  const inner = make('p', 'Inside'), host = make('div').attachShadow(inner), doc = pageOf(host);
  Object.defineProperty(host.shadowRoot, 'host', { value: inner });
  state.styles = 0;
  assert.equal(backgroundAt(inner, doc, reading(doc)), '#FFFFFF');
  assert.ok(state.styles < 1000, `${state.styles} styles read`);
});

// Lines as they come to be: each rectangle to the first line that it shares its middle with.
function plainly(rects) {
  const lines = [];
  for (const q of rects) {
    const mid = (q.top + q.bottom) / 2;
    const line = lines.find(L => (mid >= L.t && mid <= L.b) || ((L.t + L.b) / 2 >= q.top && (L.t + L.b) / 2 <= q.bottom));
    if (line) Object.assign(line, { l: Math.min(line.l, q.left), t: Math.min(line.t, q.top), r: Math.max(line.r, q.right), b: Math.max(line.b, q.bottom) });
    else lines.push({ l: q.left, t: q.top, r: q.right, b: q.bottom });
  }
  return lines.sort((p, q) => p.t - q.t);
}
const rect = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });

test('the lines of a text are the same however many there are, and found without comparing each with all', () => {
  let seed = 7;
  const random = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 300; round++) {
    // Words in lines of any height, some tall or small, some out of their line, in one or two columns.
    const rects = [], height = 10 + random(20), step = height + random(12) - 4, columns = 1 + random(2);
    for (let c = 0; c < columns; c++) for (let line = 0; line < 12; line++) for (let word = random(4); word >= 0; word--)
      rects.push(rect(c * 400 + word * 70, line * step + (random(5) ? 0 : random(30) - 15), 60, random(9) ? height : 2 + random(120)));
    assert.deepEqual(linesFrom(rects), plainly(rects), `round ${round}`);
  }
  // (A height that counts how often it's compared: a long poem, two words in each line.)
  let compared = 0;
  const counted = v => ({ valueOf: () => { compared++; return v; } });
  const poem = many(6000, i => { const top = (i >> 1) * 20; return { left: i % 2 * 80, right: i % 2 * 80 + 70, top: counted(top), bottom: counted(top + 22) }; });
  assert.equal(linesFrom(poem).length, 3000);
  assert.ok(compared < 6000 * 60, `${compared} comparisons`);
});
