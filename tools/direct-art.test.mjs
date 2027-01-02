// Moves that read a companion's drawing square by square, or copy the squares it's drawn with, show what a person
// painted on it (engine/ink.js). Read from the code: a new move that forgets it is named here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const engine = new URL('../engine/', import.meta.url).pathname;
const files = fs.readdirSync(engine, { recursive: true }).filter(f => f.endsWith('.js')).sort();
const codeOf = f => fs.readFileSync(path.join(engine, f), 'utf8').replace(/(^|\s)\/\/.*$/gm, '$1');
const code = new Map(files.map(f => [f, codeOf(f)]));
const abilities = files.filter(f => path.dirname(f) === 'abilities');

// These read a drawing's letters and draw none of its squares.
const PLACES = {
  usbparts: 'looks for where a letter is', snowdrift: 'how high each column is', snowcurl: 'how high each column is', firepounce: 'where its top is', foxparts: 'where frost lies on the world', twinkle: 'which row is the widest',
  manetoss: 'where the mane is; its sparks have the mane\'s general colors',
  snowglobe: 'where water and air are in the bowl; it draws only the flakes in them',
};

// Whether it goes through the letters of a body's drawing (only its size doesn't count).
export function readsLetters(text) {
  const sizes = text.replace(/\bart\??\.length\b/g, '').replace(/\bart(\?\.)?\[0\]\??\.length\b/g, '');
  const named = /\{[^{}]*\bart\b[^{}]*\} = (body|side|designOf|\w+\.body)|\bart = [^;,]*?(body|side|variants|look)\b[^;,]*\.art\b/.test(sizes);
  return /(body|side|variants(\?\.)?(\[[^\]]+\]|\.\w+)|designOf\(me\)[\w.]*)\??\.art(\.(forEach|flatMap|map|find|findIndex|some|every|filter|reduce)\b|\?\.\[|\[)/.test(sizes)
    || named && /(^|[^.\w])art(\?)?(\.(forEach|flatMap|map|find|findIndex|some|every|filter|reduce)\b|\?\.\[|\[)|\.\.\.art\b/.test(sizes);
}

// Whether it goes through the letters of an arm, a leg or a tail (how long one is doesn't count), by the design's own fields or
// as armOf (arms.js) has it.
export function readsLimbs(text) {
  const limb = '(?:arms?|legs?|tail|tip)\\??', drawn = '(?:art|artR|sideArt)\\b';
  const left = text.replace(new RegExp(`\\b${limb}\\.${drawn}(?:\\??\\.?\\[0\\])?\\??\\.length\\b`, 'g'), '').replace(/\bArray\.isArray\([^()]*\)/g, '');
  return new RegExp(`\\b${limb}\\.${drawn}`).test(left) || new RegExp(`\\{[^{}]*\\b${drawn}[^{}]*\\} = [^;]*?\\b${limb}(?=[;,\\s])`).test(left) || /\{[^{}]*\brows\b[^{}]*\} = armOf\(|\barmOf\([^()]*\)\??\.rows\b/.test(left);
}

test('a move that reads a drawing square by square asks for the paint on it', () => {
  const readers = abilities.filter(f => readsLetters(code.get(f))).map(f => path.basename(f, '.js'));
  const asks = f => /\b(squareColor|inkAt)\(/.test(code.get(`abilities/${f}.js`));
  assert.ok(readers.length >= 10, `${readers.length} found`);
  assert.deepEqual(readers.filter(f => !asks(f) && !PLACES[f]), [], 'reads the letters of a drawing and gives its squares their colors without the paint: squareColor (skins.js), or inkAt for blit');
  assert.deepEqual(Object.keys(PLACES).filter(f => !readers.includes(f) || asks(f)), [], 'no longer an exception');
});

test('a move that draws an arm, a leg or a tail itself asks for the paint on it', () => {
  // (endColor in playerbedparts.js asks for it.)
  const readers = abilities.filter(f => readsLimbs(code.get(f))).map(f => path.basename(f, '.js')), asks = f => /\b(squareColor|inkAt|endColor)\(/.test(code.get(`abilities/${f}.js`));
  assert.ok(['loosearm', 'playerfort'].every(f => readers.includes(f)), `${readers}`);
  assert.deepEqual(readers.filter(f => !asks(f)), [], 'reads the letters of an arm, a leg or a tail and gives its squares their colors without the paint: inkAt with its key (ink.js)');
  for (const text of ['me.design.body.arms.artR.flatMap(row => 0)', 'const { art, artR = art, width: w } = me.design.body.arms;', 'const drawings = [legs.art, legs.artR || legs.art];', 'rowsPx(body.legs.art)', 'const { art } = body.side.tail, w = 2;', 'piece(tail.tip.art)',
    'const { rows, key } = armOf(body.arms, side)', 'armOf(arms, \'L\').rows.map(row => 0)']) assert.ok(readsLimbs(text), text);
  for (const text of ['const n = tail.art.length - tail.art[0].length', 'tail.tip ? tail.tip.art.length : 0', 'Array.isArray(legs.art?.[0])', 'const { row, width } = armOf(arms, \'L\')', 'const { art } = body.side.variants.nap;', 'body.arms.row', 'const { px } = legs;']) assert.ok(!readsLimbs(text), text);
});

test('it is found however it reads the drawing', () => {
  for (const text of ['me.design.body.art.forEach((row, r) => 0)', 'const art = me.design.body.art; art.forEach(row => 0)', 'const { art } = body; const ch = art[r]?.[c];', 'const art = (me.look.design || me.design).body.variants[name].art, x = art[r];'])
    assert.ok(readsLetters(text), text);
  for (const text of ['const art = me.design.body.side.variants.nap.art; me.target = { bw: art[0].length, bh: art.length }', 'me.design.body.art[0].length / 2', 'fish.art.map(q => q)'])
    assert.ok(!readsLetters(text), text);
});

test('a look laid over another takes the paint along', () => {
  // look.color = (tag, c, r, now, ink) => ... and every color(tag, c, r, now) in it.
  for (const [f, text] of code) {
    assert.doesNotMatch(text, /\bcolor\s*[=:]\s*\(tag, c, r, now\) =>/, f);
    if (/\bcolor\s*[=:]\s*\(tag, c, r, now, ink\) =>/.test(text)) assert.doesNotMatch(text, /\.color\(tag, c, r, now\)/, f);
    assert.doesNotMatch(text, /\bcolorOf\(tag, c, r, now, [^,()]+\)/, f);
  }
});

test('nobody draws a body without what its skin has of its own', () => {
  for (const [f, text] of code) assert.doesNotMatch(text, /\bbuildCompanion\((?!look\.)\w+\.design\b/, `${f}: (look.design || me.design)`);
});

test('whoever copies the squares it is drawn with copies four values', () => {
  const wrong = [];
  for (const [f, text] of code) for (const line of text.split('\n')) {
    // rig.px and the like, taken apart into three.
    if (/\b(rig|layers?|body)\??\.px\b.*\(?\[\w+, \w+, \w+\]/.test(line) && !/ink\b/.test(line)) wrong.push(`${f}: ${line.trim()}`);
  }
  assert.deepEqual(wrong, []);
});

test('a move that has squares with their paint moves, turns and centers them with it', () => {
  // (Taken apart into three and put together again: the fourth is gone. square in pixels.js takes it along.)
  const loses = text => /\(\[\w+, \w+, \w+\]\) => (\[|\{\s*$)/m.test(text), has = /\b(inkAt|armCells|toolArt|piecesOf|buildCompanion)\(/;
  const copies = abilities.filter(f => has.test(code.get(f)));
  assert.ok(copies.length >= 20, `${copies.length} found`);
  assert.deepEqual(copies.filter(f => loses(code.get(f))), []);
  for (const text of ['armCells(me).map(([j, k, t]) => [j, -k - 1, t])', 'px.map(([j, k, t]) => {\n  return [j, k, t]; })']) assert.ok(loses(text), text);
  for (const text of ['px.map(([c, r, t, ink]) => square(c, r + 1, t, ink))', 'cells.map(([c, r, color]) => ({ c, r, color }))']) assert.ok(!loses(text), text);
});
