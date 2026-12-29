// How the website script reads a page whose forms have fields named like the DOM's own properties (web/dom.js), and
// elements nested deeper than a page's HTML can be (web/page-scan.js). Without a browser: tools/lib/small-dom.mjs.
// (The same with every name there is, and with companions on such a form, in Chrome: "forms" of web/check-world.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { reading, runningScript, scriptsOf } from '../web/dom.js';
import { backgroundAt, scanPage, textRuns } from '../web/page-scan.js';
import { deep, make, Node, pageOf, state } from './lib/small-dom.mjs';

// A field of this name in the form: what the form says for the name is that field from then on.
function field(form, name) {
  const input = make('input').set('name', name);
  form.append(input);
  Object.defineProperty(form, name, { value: input, configurable: true });
  return input;
}
// A booking form around a heading, a line, a button and words of its own, with one field of this name.
function booking(name) {
  const form = make('form', 'Your stay', make('h2', 'Two nights'), make('p', 'You and ', make('b', 'a friend')), make('button', 'Book'));
  field(form, name);
  const doc = pageOf(make('h1', 'Book a room'), form, make('p', 'The last line'));
  return { form, doc, dom: reading(doc) };
}
// What a discovery finds, in words: owners with their z, blocks with their kind and how many runs of text they have.
function found(doc, dom) {
  const ids = new Map(), idOf = el => { if (!ids.has(el)) ids.set(el, `${Node.kindOf(el)}${ids.size}`); return ids.get(el); };
  state.styles = 0;
  const scan = scanPage({ root: doc, doc, dom, exclude: new Set(), idOf, view: { width: 800, height: 600 }, band: { top: -1200, bottom: 1800 } });
  return { scan, told: [scan.visited, scan.owners.map(o => `${o.id} ${o.type} ${o.z}`), scan.blocks.map(b => `${b.id} ${b.heading} ${b.runs.length}`)] };
}
// (All that the script reads, and a few more.)
const NAMES = ['id', 'style', 'tagName', 'childNodes', 'children', 'ownerDocument', 'querySelector', ...Object.keys(reading(pageOf()))];

test('dom.js gives what the DOM says of a form, whatever its fields are called', () => {
  const { form, dom } = booking('guests'), names = Object.keys(dom).filter(name => !['body', 'documentElement'].includes(name));
  const ask = name => { const said = dom[name](form, name === 'contains' ? form.childNodes[1] : 'role'); return name === 'style' ? said.display : name === 'attributes' ? said.length : name === 'children' ? said[0] : said; };
  const before = names.map(ask);
  for (const name of names) field(form, name);
  assert.ok(form.nodeType.nodeName === 'input' && form.getAttribute.nodeName === 'input', 'the form itself gives its fields');
  names.forEach((name, i) => assert.deepEqual(ask(name), before[i], name));
});

test('a form with a field of any of these names is discovered like one without', () => {
  const plain = booking('guests'), { told } = found(plain.doc, plain.dom);
  assert.ok(told[1].some(o => o.startsWith('button')) && told[2].length === 5, `the lines and the button in the form are found (${told})`);
  for (const name of NAMES) {
    const { doc, dom } = booking(name);
    assert.deepEqual(found(doc, dom).told, told, name);
  }
});

test('the script that runs is the one the DOM says, whatever a picture or a form on the page is called', () => {
  const ours = { src: 'https://shop.example/js/companions.min.js' }, theirs = { src: 'https://other.example/x/a.png' };
  class Page { get currentScript() { return ours; } get scripts() { return [ours]; } }
  const doc = Object.assign(Object.create(class extends Page {}.prototype));
  for (const name of ['currentScript', 'scripts']) Object.defineProperty(doc, name, { value: theirs });
  assert.equal(doc.currentScript, theirs);
  assert.equal(runningScript(doc), ours);
  assert.deepEqual(scriptsOf(doc), [ours]);
});

test('the way up from a form ends, whatever its fields are called', () => {
  // (To the page's color, and with none up to the document, which has a form named "host" here.)
  for (const [color, seen] of [['rgb(16, 32, 48)', '#102030'], ['rgba(0, 0, 0, 0)', '#FFFFFF']]) {
    for (const name of ['parentElement', 'parentNode', 'getRootNode', 'host']) {
      const { form, doc, dom } = booking(name);
      doc.documentElement.css = { backgroundColor: color };
      Object.defineProperty(doc, 'host', { value: form });
      state.styles = 0;
      assert.equal(backgroundAt(form.childNodes[2], doc, dom), seen, name);
      assert.ok(state.styles < 20, `${name}: ${state.styles} styles read`);
    }
  }
});

test('the document is asked the same way: a form named "body" is not the body', () => {
  const { form, doc, dom } = booking('guests'), { told } = found(doc, dom), { body, documentElement } = doc;
  for (const name of ['body', 'documentElement']) Object.defineProperty(doc, name, { value: form });
  assert.equal(dom.body(doc), body);
  assert.equal(dom.documentElement(doc), documentElement);
  assert.deepEqual(found(doc, dom).told, told);
});

test('elements nested thousands deep: the text in them counts for nothing, and the rest of the page is found', () => {
  for (const name of ['b', 'div']) {
    const chain = deep(20000, name), line = make('p', 'A line'), nested = make('p', 'Words ', chain[0]);
    const doc = pageOf(nested, line), { scan } = found(doc, reading(doc));
    assert.ok(scan.blocks.some(b => b.el === line) && scan.blocks.some(b => b.el === nested), `the lines beside it (${name})`);
    assert.ok(!scan.truncated && scan.visited < 1000, `${scan.visited} elements looked at (${name})`);
  }
  const inP = levels => { const p = make('p', deep(levels, 'b')[0]); return textRuns(p, reading(pageOf(p))).length; };
  assert.deepEqual([1, 100, 500, 1000, 20000].map(inP), [1, 1, 1, 0, 0], 'as deep as HTML gets it has text of its own, deeper it has none');
});
