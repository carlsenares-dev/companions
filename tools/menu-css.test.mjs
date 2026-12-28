// The styles and the texts of the menu's pages (ui/menu/css, ui/menu/texts): a file for each page, and what must hold for all of them, so
// that several people can work on several pages.   node --test tools/menu-css.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PARTS, css } from '../ui/menu/css/index.js';
import look, { COLORS, LOOK_CSS, PLATE } from '../ui/menu/css/look.js';
import { PARTS as ALONE, css as aloneCss } from '../ui/menu/css/picker.js';
import picture from '../ui/menu/css/picture.js';
import { PAGES, TEXTS } from '../ui/menu/texts/index.js';
import { STRINGS } from '../ui/strings.js';
import { LOOK } from '../ui/theme.js';

// (The grid that stands alone has rules of its own, which aren't in the menu's: the same holds for them.)
const { picker } = ALONE, ALL = { ...PARTS, picture, picker };
const folder = path => readdirSync(new URL(`../${path}/`, import.meta.url)).filter(file => file.endsWith('.js') && file !== 'index.js').map(file => file.slice(0, -3)).sort();
const bare = text => text.replace(/\/\*[\s\S]*?\*\//g, '');
const declarations = text => [...bare(text).matchAll(/([-\w]+)\s*:\s*([^;{}]+)(?=[;}])/g)].map(([, name, value]) => [name, value.trim()]);

test('every page’s styles are joined', () => {
  assert.deepEqual(Object.keys(ALL).sort(), folder('ui/menu/css'));
  assert.ok(!css.includes(picker.trim().split('\n')[0]) && !('picker' in PARTS), 'the grid’s own are only in its own');
  for (const [name, text] of Object.entries(ALL)) assert.equal(text.split('{').length, text.split('}').length, `${name}: a bracket is missing`);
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
  for (const [name, text] of Object.entries(ALL)) {
    // (An iPhone zooms in at a field whose letters are smaller than 16 pixels, whatever the look says.)
    assert.deepEqual(own(text).filter(([what, value]) => !(['frame', 'picker'].includes(name) && what === 'font-size' && value === '16px')), [], `in ${name}.js`);
  }
  for (const bad of ['a { color: #fff; }', 'a { background: rgba(0, 0, 0, .1); }', 'a { transition: opacity .2s; }', 'a { font-size: 13px; }', 'a { border-radius: 6px; }', 'a { box-shadow: 0 0 2px black; }']) assert.equal(own(bad).length, 1, bad);
  for (const good of ['a { color: var(--ink); }', 'a { transition: opacity var(--quick); }', 'a { border-radius: 0; }', 'a { mask-image: linear-gradient(#000, transparent); }']) assert.equal(own(good).length, 0, good);
});

// (Before the menu is there, the desktop app's window has only these: another one would flash.)
test('the app’s window begins in the color the menu stands on when nobody has chosen one, light and dark', () => {
  const read = path => readFileSync(new URL(`../desktop/${path}`, import.meta.url), 'utf8'), grounds = ['light', 'dark'].map(mode => COLORS[LOOK.color[0]][mode].ground.toLowerCase());
  const rust = [...read('src-tauri/src/panel.rs').matchAll(/^const BACKGROUND_(?:LIGHT|DARK): .*?Color\(0x(\w\w), 0x(\w\w), 0x(\w\w), 0xff\);$/gm)].map(([, ...parts]) => `#${parts.join('')}`);
  const page = [...bare(read('app/settings.css')).matchAll(/html \{\s*background: (#\w{6});/g)].map(([, color]) => color.toLowerCase());
  assert.notEqual(grounds[0], grounds[1]);
  assert.deepEqual([rust, page], [grounds, grounds]);
});

test('every value that is asked for is one the look has, or one the page sets itself', () => {
  const has = new Set(declarations(LOOK_CSS).map(([name]) => name).filter(name => name.startsWith('--')));
  // (Set from code, for one element: parts.js, the pages.)
  const fromCode = new Set(['--at', '--mark', '--by', '--long']);
  for (const [name, text] of Object.entries(ALL)) {
    const sets = new Set(declarations(Object.values(ALL).join('\n')).map(([one]) => one));
    // (With a second value it says itself what holds without it.)
    const asked = [...bare(text).matchAll(/var\((--[\w-]+)\)/g)].map(([, one]) => one);
    assert.deepEqual([...new Set(asked)].filter(one => !has.has(one) && !fromCode.has(one) && !sets.has(one)), [], `in ${name}.js`);
  }
});

// What the look gives an element that has this color and this theme, on a computer that is light or dark, or has a few colors of its own for
// everything: of the rules that hold for it the one that weighs most, and of two that weigh the same the later one, as a browser does it.
const RULES = (() => {
  const rules = [];
  let when = null;
  for (const [all, media, selector, body] of bare(LOOK_CSS).matchAll(/@media \(([^)]*)\) \{|([^{}@]+)\{([^{}]*)\}|\}/g)) {
    if (all === '}') when = null; else if (media) when = media; else rules.push({ when, selector: selector.trim(), values: declarations(`{${body}}`) });
  }
  return rules;
})();
function lookOf({ color, theme, isDark = false, isForced = false }) {
  const its = { color, theme }, won = {};
  for (const { when, selector, values } of RULES) {
    if (when && !{ 'prefers-color-scheme: dark': isDark, 'forced-colors: active': isForced }[when]) continue;
    const asked = [...selector.matchAll(/(:not\()?\[data-(color|theme)="(\w+)"\]/g)], weighs = asked.length + selector.split('.companions-look').length - 1;
    assert.match(selector, /^(?:\.companions-look)+(?:\[data-\w+="\w+"\]|:not\(\[data-\w+="\w+"\]\))*$/);
    if (asked.every(([, not, what, value]) => (its[what] === value) !== !!not)) for (const [name, value] of values) if (weighs >= (won[name]?.weighs ?? 0)) won[name] = { weighs, value };
  }
  return Object.fromEntries(Object.entries(won).map(([name, { value }]) => [name.replace(/^--/, ''), value]));
}
const LISTS = Object.entries(COLORS).flatMap(([color, its]) => ['light', 'dark'].map(mode => ({ name: `${color}, ${mode}`, color, mode, values: its[mode] })));

test('five colors, each with a list for light and one for the dark: the same names in all ten, and every value written out', () => {
  assert.deepEqual(Object.keys(COLORS), LOOK.color);
  assert.equal(LISTS.length, 10);
  const names = Object.keys(COLORS.sky.light).sort();
  for (const { name, values } of LISTS) {
    assert.deepEqual(Object.keys(values).sort(), names, name);
    assert.deepEqual(Object.entries(values).filter(([, value]) => !/^#[0-9A-F]{6}$/.test(value)), [], name);
  }
  assert.equal(new Set(LISTS.map(({ values }) => values.stage)).size, 10, 'and no two of them are the same');
});

test('what is seen is the color that was chosen, light or dark as the menu says or else the computer; one that doesn’t exist is the first', () => {
  for (const color of [...LOOK.color, 'stone', undefined]) for (const theme of ['system', 'light', 'dark', undefined]) for (const isDark of [false, true]) {
    const mode = theme === 'light' || theme === 'dark' ? theme : isDark ? 'dark' : 'light', seen = lookOf({ color, theme, isDark }), list = (COLORS[color] ?? COLORS.sky)[mode];
    assert.deepEqual(Object.fromEntries(Object.keys(list).map(name => [name, seen[name]])), list, `${color}, ${theme}, on a ${isDark ? 'dark' : 'light'} computer`);
    assert.equal(seen['color-scheme'], mode);
  }
});

test('light and dark have the same colors, also beside the lists, so none is forgotten in one of them', () => {
  const light = lookOf({ theme: 'light' }), dark = lookOf({ theme: 'dark' });
  for (const [name, value] of Object.entries(light)) if (COLOR.test(value) && name !== 'paper') assert.notEqual(dark[name], value, `${name} is the same in the dark`);
});

test('where the system has colors of its own for everything, none of the look’s is left, whichever was chosen', () => {
  for (const color of LOOK.color) for (const theme of ['system', 'light', 'dark']) for (const isDark of [false, true]) {
    const seen = lookOf({ color, theme, isDark, isForced: true });
    assert.deepEqual([...Object.keys(COLORS.sky.light), 'dot-edge'].filter(name => !/^(?:Canvas|CanvasText|GrayText|Highlight|HighlightText)$/.test(seen[name])), [], `${color}, ${theme}`);
  }
});

// What is read, and what is only seen (a switch, a mark, a frame, the keyboard's ring), each against everything it can stand on.
const READ = {
  sheet: ['ink', 'ink-2', 'ink-3'], ground: ['ink', 'ink-2', 'ink-3'], list: ['ink', 'ink-2', 'ink-3'], 'hover-on-ground': ['ink', 'ink-2'], hover: ['ink', 'ink-2', 'ink-3', 'plate-ink'], pop: ['ink', 'ink-3'],
  field: ['ink', 'ink-2', 'ink-3'], 'field-hover': ['ink', 'ink-2', 'ink-3'], plate: ['plate-ink'], 'plate-hover': ['plate-ink'], stage: ['stage-ink'], cloud: ['stage-ink'],
  set: ['set-ink'], 'set-hover': ['set-ink'], ink: ['sheet', 'pop'],
};
const SEEN = {
  sheet: ['off', 'set', 'track', 'ring', 'focus', 'play'], ground: ['off', 'set', 'focus'], list: ['off', 'set', 'focus'], 'hover-on-ground': ['off', 'set', 'focus', 'ink-3'], hover: ['focus'], pop: ['focus'], field: ['play', 'focus'],
  stage: ['floor', 'shelf', 'off', 'set', 'focus'], cloud: ['shelf', 'off', 'set', 'focus'], plate: ['check-on-plate', 'play-on-plate', 'ring', 'set', 'focus'], 'plate-hover': ['check-on-plate', 'ring', 'set', 'focus'],
};
const bright = hex => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map(part => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)).reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i], 0);
const apart = (one, other) => { const [high, low] = [bright(one), bright(other)].sort((a, b) => b - a); return (high + 0.05) / (low + 0.05); };
test('whatever is read stands out from what it stands on, 4.5 to 1, and marks, switches and rings 3 to 1, in all ten lists', () => {
  assert.equal(apart('#FFFFFF', '#000000'), 21);
  const wrong = LISTS.flatMap(({ name, values }) => [[READ, 4.5], [SEEN, 3]].flatMap(([pairs, least]) => Object.entries(pairs).flatMap(([ground, all]) => all.map(one => [one, ground, apart(values[one], values[ground])]).filter(([,, much]) => !(much >= least)))
    .map(([one, ground, much]) => `${name}: ${one} on ${ground} ${much.toFixed(2)}`)));
  assert.deepEqual(wrong, []);
});

test('no value is left over that nothing asks for', () => {
  const pages = readdirSync(new URL('../ui/menu/', import.meta.url), { recursive: true }).filter(file => file.endsWith('.js')).map(file => readFileSync(new URL(`../ui/menu/${file}`, import.meta.url), 'utf8')).join('\n').replace(/export const COLORS = \{\n[\s\S]*?\n\};/, '');      // (its lists only say what there is)
  const names = new Set(declarations(LOOK_CSS).map(([name]) => name).filter(name => name.startsWith('--')));
  // (The big picture has a list of those it takes along.)
  assert.deepEqual([...names].filter(name => !pages.includes(`var(${name}`) && !pages.includes(`'${name.slice(2)}'`)), []);
});

test('the frame with the living picture takes every value that the menu gives it, and has one of its own until then', () => {
  const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), [, given] = /const TOKENS = \{(.*)\};/.exec(read('ui/menu/picture.js')), [, taken] = /const DRESS = \{(.*)\};/.exec(read('maker/scene.js')), css = read('maker/scene.css');
  const names = [...given.matchAll(/'([\w-]+)'/g)].map(([, name]) => name);
  assert.ok(names.includes('cloud') && names.length > 8);
  assert.deepEqual(names.filter(name => !new RegExp(`(?:^|[ '])${name}'?: '`).test(taken)), []);
  assert.deepEqual(names.filter(name => name !== 'stage-shade' && !css.includes(`--${name}: `)), []);      // (that one is for the canvas)
});

// One lies over the other, and for a moment only the lower one is seen: a cloud that stood elsewhere would jump.
test('the place under the living picture has the same ground as its frame: the same clouds, in the same places', () => {
  const css = readFileSync(new URL('../maker/scene.css', import.meta.url), 'utf8'), { clouds } = lookOf({}), [, frame] = /^body \{.* background: (.*); \}$/m.exec(css), [, place] = /^& \.stage \{.* background: (.*); \}$/m.exec(PARTS.frame);
  assert.equal(clouds.split('linear-gradient').length - 1, 8);
  assert.equal(frame, `${clouds}, var(--stage)`);
  assert.equal(place, 'linear-gradient(var(--floor) 0 0) 0 100% / 100% var(--floor-high) no-repeat, var(--clouds), var(--stage)');
});

test('a long name on the big picture breaks between its buttons: they keep their width, so none is pushed out of the window', () => {
  const rule = selector => { const line = PARTS.frame.split('\n').find(one => one.startsWith(`${selector} {`)); assert.ok(line, selector); return line.slice(selector.length); };
  for (const selector of ['& .back', '& .head .right', '& .stage .head small']) assert.match(rule(selector), /[{ ]flex: none;/, selector);
  assert.match(rule('& .stage h1'), /min-width: 0;.*overflow-wrap: anywhere;/);
  assert.doesNotMatch(rule('& .stage h1'), /nowrap/);
});

test('on a touch screen no field somebody writes in has letters so small that an iPhone zooms in, whatever kind of field it is', () => {
  const files = readdirSync(new URL('../ui/', import.meta.url), { recursive: true }).filter(file => file.endsWith('.js'));
  const kinds = new Set(files.flatMap(file => [...readFileSync(new URL(`../ui/${file}`, import.meta.url), 'utf8').matchAll(/type: '(text|search|email|number|url|tel|password)'/g)].map(([, kind]) => kind)));
  const [, large] = /@media \(pointer: coarse\).*[{}]\s*([^{}]+?) \{ font-size: 16px; \}/.exec(PARTS.frame);
  assert.ok(kinds.size > 1);
  assert.deepEqual([...kinds].filter(kind => !large.includes(`[type="${kind}"]`)), []);
});

// (A file for each page, joined one after the other: of two rules that weigh the same the later one wins, and nothing says so.)
test('what holds in a small window, or for whoever asked for it, isn’t taken back by a later rule that always holds', () => {
  const rules = [], lost = [];
  let when = null;
  for (const [all, question, selectors, body] of bare(Object.values(PARTS).join('\n')).matchAll(/@(?:container|media) ([^{]*)\{|([^{}]+)\{([^{}]*)\}|\}/g)) {
    if (all === '}') when = null; else if (question) when = question.trim();
    else for (const selector of selectors.split(/,(?![^(]*\))/)) rules.push({ when, selector: selector.trim(), names: declarations(`{${body}}`).map(([name]) => name) });
  }
  const covers = (whole, part) => part === whole || part.startsWith(`${whole}-`);
  rules.forEach(({ when, selector, names }, at) => {
    if (when) for (const later of rules.slice(at + 1)) if (!later.when && later.selector === selector) for (const name of names) if (later.names.some(one => covers(one, name))) lost.push(`${selector}: ${name} (${when})`);
  });
  assert.ok(rules.filter(one => one.when).length > 40);
  assert.deepEqual(lost, []);
});

// Every plate, switch and box is made of areas of one color. On a screen with one and a quarter or one and a half dots to a pixel each of them can
// end up to half a dot early, and a line shows between two that only touch. So with every area that much smaller there is still no hole in it.
test('what is made of several areas has no line through it on a screen with a broken number of dots', () => {
  const wide = 60, high = 34, small = 0.5, step = 0.25, found = [];
  const pixels = (text, room) => (text === 'center' ? room / 2 : (/100%/.test(text) ? room : 0) + (/calc/.test(text) ? -1 : 1) * Number(/([\d.]+)px/.exec(text)?.[1] ?? 0));
  const areas = (rule, color) => [...rule.matchAll(/linear-gradient\(var\((--\w+)\) 0 0\) (center|(?:calc\([^)]*\)|\S+) (?:calc\([^)]*\)|\S+)) \/ (calc\([^)]*\)|\S+) (calc\([^)]*\)|\S+) no-repeat/g)].filter(([, its]) => its === color).map(([, , at, w, h]) => {
    const size = [pixels(w, wide), pixels(h, high)], [x, y] = at === 'center' ? [at, at] : at.match(/calc\([^)]*\)|\S+/g);
    return [pixels(x, wide - size[0]), pixels(y, high - size[1]), ...size];
  });
  const line = name => { const its = bare(look).split('\n').find(one => one.startsWith(name)); assert.ok(its, name); return its; };
  for (const [name, rule, color] of [['a plate', PLATE, '--fill'], ['its frame', PLATE, '--frame'], ['a switch', line('& :is(.sw, .check > span) { background'), '--fill']]) {
    const all = areas(rule, color), isIn = (less, x, y) => all.some(([left, top, w, h]) => x >= left + less && x <= left + w - less && y >= top + less && y <= top + h - less);
    assert.ok(all.length > 1, `${name}: ${all.length} areas`);
    // (Its outer edge may well be that much further in: only a point with some of it on every side, and across every corner, counts.)
    const isInside = (x, y) => [-1, 0, 1].every(dx => [-1, 0, 1].every(dy => isIn(0, x + dx * 2 * small, y + dy * 2 * small)));
    for (let x = 0; x <= wide; x += step) for (let y = 0; y <= high; y += step) if (isInside(x, y) && !isIn(small, x, y)) found.push(`${name} at ${x}, ${y}`);
  }
  assert.deepEqual(found.slice(0, 4), []);
});

test('the dashed frame around the menu while a file is held over it lies on the veil, not under it', () => {
  const rule = which => new RegExp(`^& \\.drop-here::${which} \\{(.*)\\}`, 'm').exec(bare(PARTS.frame))?.[1] ?? '';
  assert.match(rule('before'), /background: var\(--sheet\); opacity/);
  assert.match(rule('after'), /border: var\(--ring-wide\) dashed var\(--ring\)/);
  assert.doesNotMatch(rule('before') + rule('after'), /z-index/);
});

test('left and right are the beginning and the end of a line, so that it can be read from right to left', () => {
  const sided = Object.entries(ALL).flatMap(([name, text]) => bare(text).split('\n').filter(line => /(?:margin|padding|border)-(?:left|right)\b|text-align: (?:left|right)|(?<![-\w])(?:float|clear):/.test(line)
    || (/(?<![-\w])(?:left|right): /.test(line) && !/left: 50%|left: 0; right: 0|left: \d+px; right: \d+px/.test(line))).map(line => `${name}: ${line.trim()}`));
  assert.deepEqual(sided, []);
});

test('in WebKit the bar of a page has its place from the start: one that comes later leaves a grid’s rows too low', () => {
  // (The tour of the texts in WebKit, with scroll bars, sees the names. This is for a computer without one.)
  assert.match(bare(PARTS.frame), /@supports \(font: -apple-system-body\) \{ & \.scroll \{ overflow-y: scroll; \} \}/);
});

test('no rule reaches out of the menu: each begins with & or one of its own classes', () => {
  const selectors = [...bare(css + aloneCss).replace(/@(?:media|container|supports)[^{]*\{/g, '').matchAll(/(?:^|[}\n])\s*([^{}@]+?)\s*\{/g)].flatMap(([, all]) => all.replace(/\([^)]*\)/g, '()').split(',')).map(one => one.trim());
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

// One word in English and several in other languages, where “new” follows what is new: new companions (frame.newOnes), a new skin, a new animation.
const APART = ['looks.newSkin', 'moves.own.new'];
test('a sentence that is there already is used, not written again', () => {
  const old = new Map(Object.entries(STRINGS).filter(([key]) => !(key in TEXTS)).map(([key, text]) => [text, key]));
  assert.deepEqual(Object.entries(TEXTS).filter(([, text]) => old.has(text)).map(([key, text]) => `${key} is ${old.get(text)}`), []);
  const own = Object.entries(TEXTS).filter(([key, text]) => typeof text === 'string' && !APART.includes(key)).map(([, text]) => text);
  assert.equal(new Set(own).size, own.length, 'two pages say the same');
});
