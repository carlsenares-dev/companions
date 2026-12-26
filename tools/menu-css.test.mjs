// The styles and the texts of the menu's pages (ui/menu/css, ui/menu/texts): a file for each page, and what must hold for all of them, so
// that several people can work on several pages.   node --test tools/menu-css.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PARTS, css } from '../ui/menu/css/index.js';
import look, { LOOK_CSS } from '../ui/menu/css/look.js';
import picture from '../ui/menu/css/picture.js';
import { PAGES, TEXTS } from '../ui/menu/texts/index.js';
import { STRINGS } from '../ui/strings.js';

const folder = path => readdirSync(new URL(`../${path}/`, import.meta.url)).filter(file => file.endsWith('.js') && file !== 'index.js').map(file => file.slice(0, -3)).sort();
const bare = text => text.replace(/\/\*[\s\S]*?\*\//g, '');
const declarations = text => [...bare(text).matchAll(/([-\w]+)\s*:\s*([^;{}]+)(?=[;}])/g)].map(([, name, value]) => [name, value.trim()]);

test('every page’s styles are joined', () => {
  assert.deepEqual(Object.keys(PARTS).concat('picture').sort(), folder('ui/menu/css'));
  for (const [name, text] of Object.entries({ ...PARTS, picture })) assert.equal(text.split('{').length, text.split('}').length, `${name}: a bracket is missing`);
});

// It can stand in a ShadowRoot on somebody else's page: it finds what is its own from its own elements.
test('nothing in the menu looks for something in the whole page', () => {
  const files = readdirSync(new URL('../ui/menu/', import.meta.url), { recursive: true }).filter(file => file.endsWith('.js'));
  assert.ok(files.length > 30);
  for (const file of files) assert.doesNotMatch(readFileSync(new URL(`../ui/menu/${file}`, import.meta.url), 'utf8'), /document\.(?:querySelector|getElement|body|head|documentElement)|setAttribute\('style'|\bstyle="/, file);
});

// One that is written elsewhere stays as it is when the look is another one, and in the dark.
const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\(|\b(?:white|black|gr[ae]y|silver|red|green|blue|yellow|orange|purple|pink|brown|navy|teal|gold)\b/i, TIME = /(?:^|[\s,(])\.?\d[\d.]*m?s\b/;
test('a color, a size of letters, a corner or a time stands in look.js and nowhere else', () => {
  const own = text => declarations(text).filter(([name, value]) => (name.startsWith('mask') ? false : COLOR.test(value) || TIME.test(value) || (/^(font-size|border(-\w+)*-radius)$/.test(name) && /\d/.test(value.replace(/var\([^)]*\)/g, '')) && value !== '0')));
  for (const [name, text] of Object.entries({ ...PARTS, picture })) {
    // (An iPhone zooms in at a field whose letters are smaller than 16 pixels, whatever the look says.)
    assert.deepEqual(own(text).filter(([what, value]) => !(name === 'frame' && what === 'font-size' && value === '16px')), [], `in ${name}.js`);
  }
  for (const bad of ['a { color: #fff; }', 'a { background: rgba(0, 0, 0, .1); }', 'a { transition: opacity .2s; }', 'a { font-size: 13px; }', 'a { border-radius: 6px; }', 'a { box-shadow: 0 0 2px black; }']) assert.equal(own(bad).length, 1, bad);
  for (const good of ['a { color: var(--ink); }', 'a { transition: opacity var(--quick); }', 'a { border-radius: 0; }', 'a { mask-image: linear-gradient(#000, transparent); }']) assert.equal(own(good).length, 0, good);
});

// (Before the menu is there, the desktop app's window has only these: another one would flash.)
test('the app’s window begins in the color the menu stands on, light and dark', () => {
  const read = path => readFileSync(new URL(`../desktop/${path}`, import.meta.url), 'utf8'), grounds = [...LOOK_CSS.matchAll(/--ground: (#\w{6});/g)].map(([, color]) => color.toLowerCase());
  const rust = [...read('src-tauri/src/panel.rs').matchAll(/^const BACKGROUND_(?:LIGHT|DARK): .*?Color\(0x(\w\w), 0x(\w\w), 0x(\w\w), 0xff\);$/gm)].map(([, ...parts]) => `#${parts.join('')}`);
  const page = [...bare(read('app/settings.css')).matchAll(/html \{\s*background: (#\w{6});/g)].map(([, color]) => color.toLowerCase());
  assert.equal(new Set(grounds).size, 2);
  assert.deepEqual([rust, page], [[...new Set(grounds)], [...new Set(grounds)]]);
});

test('every value that is asked for is one the look has, or one the page sets itself', () => {
  const has = new Set(declarations(LOOK_CSS).map(([name]) => name).filter(name => name.startsWith('--')));
  // (Set from code, for one element: parts.js, the pages.)
  const fromCode = new Set(['--at', '--mark', '--n', '--more', '--by', '--long']);
  for (const [name, text] of Object.entries({ ...PARTS, picture })) {
    const sets = new Set(declarations(Object.values(PARTS).join('\n')).map(([one]) => one));
    // (With a second value it says itself what holds without it.)
    const asked = [...bare(text).matchAll(/var\((--[\w-]+)\)/g)].map(([, one]) => one);
    assert.deepEqual([...new Set(asked)].filter(one => !has.has(one) && !fromCode.has(one) && !sets.has(one)), [], `in ${name}.js`);
  }
});

test('light and dark have the same colors, so none is forgotten in one of them', () => {
  const [light, dark] = [LOOK_CSS.slice(0, LOOK_CSS.indexOf('@media')), LOOK_CSS.slice(LOOK_CSS.indexOf('[data-theme="dark"]'))].map(text => new Map(declarations(text)));
  for (const name of dark.keys()) assert.ok(light.has(name), `${name} is only in the dark`);
  for (const [name, value] of light) if (COLOR.test(value) && name !== '--paper') assert.ok(dark.has(name), `${name} is the same in the dark`);
});

// What is read against what it stands on, and what is only seen (a switch, a mark, a frame, the keyboard's ring).
const READ = { sheet: ['ink', 'ink-2', 'ink-3'], ground: ['ink', 'ink-2', 'ink-3', 'plate-ink'], 'hover-on-ground': ['ink', 'ink-2'], 'plate-hover': ['plate-ink'], field: ['ink', 'ink-2', 'ink-3'], 'field-hover': ['ink', 'ink-2', 'ink-3'], hover: ['ink', 'ink-2', 'ink-3'], pop: ['ink', 'ink-3'], set: ['set-ink'], 'set-hover': ['set-ink'], ink: ['sheet'], floor: ['sheet'] };
const SEEN = { sheet: ['off', 'set', 'ring', 'focus', 'play'], ground: ['off', 'set', 'ring', 'focus', 'check-on-plate', 'play-on-plate'], 'hover-on-ground': ['off'], field: ['play', 'focus'], stage: ['floor'], pop: ['focus'] };
test('whatever is read stands out from what it stands on, 4.5 to 1, and marks, switches and rings 3 to 1, light and dark', () => {
  const [light, dark] = [LOOK_CSS.slice(0, LOOK_CSS.indexOf('@media')), LOOK_CSS.slice(LOOK_CSS.indexOf('[data-theme="dark"]'))].map(text => Object.fromEntries(declarations(text))), wrong = [];
  for (const [mode, values] of Object.entries({ light, dark: { ...light, ...dark } })) {
    const hex = name => { const value = values[`--${name}`], [, other] = /^var\(--([\w-]+)\)$/.exec(value) ?? []; return other ? hex(other) : value; };
    const bright = name => [1, 3, 5].map(i => Number.parseInt(hex(name).slice(i, i + 2), 16) / 255).map(part => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)).reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i], 0);
    for (const [pairs, least] of [[READ, 4.5], [SEEN, 3]]) for (const [ground, names] of Object.entries(pairs)) for (const name of names) {
      const [high, low] = [bright(ground), bright(name)].sort((a, b) => b - a), much = (high + 0.05) / (low + 0.05);
      if (!(much >= least)) wrong.push(`${mode}: ${name} on ${ground} ${much.toFixed(2)}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('no value is left over that nothing asks for', () => {
  const pages = readdirSync(new URL('../ui/menu/', import.meta.url), { recursive: true }).filter(file => file.endsWith('.js')).map(file => readFileSync(new URL(`../ui/menu/${file}`, import.meta.url), 'utf8')).join('\n');
  const names = new Set(declarations(LOOK_CSS).map(([name]) => name).filter(name => name.startsWith('--')));
  // (The big picture has a list of those it takes along.)
  assert.deepEqual([...names].filter(name => !pages.includes(`var(${name}`) && !pages.includes(`'${name.slice(2)}'`)), []);
});

test('the frame with the living picture takes every value that the menu gives it, and has one of its own until then', () => {
  const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), [, given] = /const TOKENS = \{(.*)\};/.exec(read('ui/menu/picture.js')), [, taken] = /const DRESS = \{(.*)\};/.exec(read('maker/scene.js')), css = read('maker/scene.css');
  const names = [...given.matchAll(/'([\w-]+)'/g)].map(([, name]) => name);
  assert.ok(names.includes('stage-squares') && names.length > 8);
  assert.deepEqual(names.filter(name => !new RegExp(`(?:^|[ '])${name}'?: '`).test(taken)), []);
  assert.deepEqual(names.filter(name => name !== 'stage-shade' && !css.includes(`--${name}: `)), []);      // (that one is for the canvas)
});

test('on a touch screen no field somebody writes in has letters so small that an iPhone zooms in, whatever kind of field it is', () => {
  const files = readdirSync(new URL('../ui/', import.meta.url), { recursive: true }).filter(file => file.endsWith('.js'));
  const kinds = new Set(files.flatMap(file => [...readFileSync(new URL(`../ui/${file}`, import.meta.url), 'utf8').matchAll(/type: '(text|search|email|number|url|tel|password)'/g)].map(([, kind]) => kind)));
  const [, large] = /@media \(pointer: coarse\).*[{}]\s*([^{}]+?) \{ font-size: 16px; \}/.exec(PARTS.frame);
  assert.ok(kinds.size > 1);
  assert.deepEqual([...kinds].filter(kind => !large.includes(`[type="${kind}"]`)), []);
});

test('left and right are the beginning and the end of a line, so that it can be read from right to left', () => {
  const sided = Object.entries({ ...PARTS, picture }).flatMap(([name, text]) => bare(text).split('\n').filter(line => /(?:margin|padding|border)-(?:left|right)\b|text-align: (?:left|right)|(?<![-\w])(?:float|clear):/.test(line)
    || (/(?<![-\w])(?:left|right): /.test(line) && !/left: 50%|left: 0; right: 0|left: \d+px; right: \d+px/.test(line))).map(line => `${name}: ${line.trim()}`));
  assert.deepEqual(sided, []);
});

test('no rule reaches out of the menu: each begins with & or one of its own classes', () => {
  const selectors = [...bare(css).replace(/@(?:media|container)[^{]*\{/g, '').matchAll(/(?:^|[}\n])\s*([^{}@]+?)\s*\{/g)].flatMap(([, all]) => all.replace(/\([^)]*\)/g, '()').split(',')).map(one => one.trim());
  assert.ok(selectors.length > 200);
  assert.deepEqual(selectors.filter(one => !/^(?:\[dir="rtl"\] )?\.(?:companions-|little\b)/.test(one)), []);
  assert.ok(look.includes('& .tabs'));
});

test('no two pages have a text of the same name, and each begins with its page', () => {
  assert.deepEqual(Object.keys(PAGES).sort(), folder('ui/menu/texts'));
  const all = Object.entries(PAGES).flatMap(([page, texts]) => Object.keys(texts).map(key => [page, key]));
  for (const [page, key] of all) assert.ok(key.startsWith(`${page}.`), `${key} is in ${page}.js`);
  assert.equal(all.length, Object.keys(TEXTS).length);
  // (Written twice in one file, only the last counts, and nothing says so.)
  for (const page of Object.keys(PAGES)) {
    const keys = [...readFileSync(new URL(`../ui/menu/texts/${page}.js`, import.meta.url), 'utf8').matchAll(/^\s*'([\w.-]+)':/gm)].map(([, key]) => key);
    assert.equal(new Set(keys).size, keys.length, `${page}.js has a key twice`);
    assert.equal(keys.length, Object.keys(PAGES[page]).length, `${page}.js: a line for each`);
  }
  for (const key of Object.keys(TEXTS)) assert.equal(STRINGS[key], TEXTS[key]);
});

test('a sentence that is there already is used, not written again', () => {
  const old = new Map(Object.entries(STRINGS).filter(([key]) => !(key in TEXTS)).map(([key, text]) => [text, key]));
  assert.deepEqual(Object.entries(TEXTS).filter(([, text]) => old.has(text)).map(([key, text]) => `${key} is ${old.get(text)}`), []);
  const own = Object.values(TEXTS).filter(text => typeof text === 'string');
  assert.equal(new Set(own).size, own.length, 'two pages say the same');
});
