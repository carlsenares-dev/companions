// The small drawings of the menu and the editor (ui/svg.js), on a page that takes no markup.   node --test tools/svg.test.mjs
import './lib/pretend-page.mjs';                              // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { drawIcons, icon } from '../ui/dom.js';
import { ICONS } from '../ui/menu/icons.js';
import { svgFrom } from '../ui/svg.js';
import { EDITOR_ICONS, icon as editorIcon } from '../maker/editor/icons.js';

function markup(node) {
  const has = [...node.attributes].map(([name, value]) => ` ${name}="${value}"`).join('');
  return node.childNodes.length ? `<${node.tag}${has}>${node.childNodes.map(markup).join('')}</${node.tag}>` : `<${node.tag}${has}/>`;
}

test('a drawing is what its markup says, one in another, each with what it has', () => {
  const says = '<svg viewBox="0 0 16 16" focusable="false"><g transform="rotate(90 8 8)"><path d="M8 2v12" stroke-dasharray="1.6 2.2"/><circle cx="4" cy="4" r=".9"/></g><rect x="1" y="1" width="2" height="2"/></svg>';
  assert.equal(markup(svgFrom(says)), says);
  assert.equal(markup(svgFrom('<svg>\n  <path d="M0 0"/>\n</svg>')), '<svg><path d="M0 0"/></svg>');
});

test('what it can’t draw as it is written, it says', () => {
  for (const wrong of ['', 'x', '<svg>', '<svg><path></svg>', '<svg>text</svg>', '<svg viewBox=1/>', '<svg/>x', '<svg a=\'1\'/>']) assert.throws(() => svgFrom(wrong), /can't be drawn/, wrong);
});

test('every icon is drawn: those the shared parts bring, the menu’s own and the editor’s', async () => {
  const [, list] = (await readFile(new URL('../ui/dom.js', import.meta.url), 'utf8')).split('const ICONS = {');
  const shared = [...list.split('\n};')[0].matchAll(/([\w-]+): svg\(/g)].map(([, name]) => name);
  assert.ok(shared.length >= 10 && Object.keys(EDITOR_ICONS).length > 60, `${shared.length}, ${Object.keys(EDITOR_ICONS).length}`);
  function drawing(node) {
    const [svg] = node.childNodes;
    assert.ok(svg?.tag === 'svg' && svg.childNodes.length > 0);
    return svg;
  }
  for (const name of shared) drawing(icon(name));
  // (What an icon says can be several shapes beside each other.)
  const inside = svg => svg.childNodes.map(markup).join('');
  for (const [name, says] of Object.entries(EDITOR_ICONS)) assert.equal(inside(drawing(editorIcon(name, 'more'))), says);
  drawIcons(ICONS);
  try {
    for (const [name, says] of Object.entries(ICONS)) assert.equal(inside(drawing(icon(name))), says);
  } finally { drawIcons(null); }
  assert.deepEqual(icon('nobody').childNodes, []);
});
