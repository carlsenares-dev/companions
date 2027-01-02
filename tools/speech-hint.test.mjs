// A speech bubble that has to be read ("Throw it!"): its letters, what it leaves free, a narrow page; the one with a button; and that every other bubble is drawn as before.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import './live-runtime.mjs';
import { env } from '../engine/core.js';
import { bubbleOf } from '../engine/speech.js';
import { setLanguage, SPOKEN } from '../engine/i18n.js';

const INK = '#1E1E24', GAP = 2;
afterEach(async () => { await setLanguage('en'); Object.assign(env, { S: 5, unit: 1 }); });

// Every rectangle that it's drawn with over (or beside) a companion whose box that is, and what they are together.
function drawn(text, bbox, { W = 600, H = 400, ...how } = {}) {
  const rects = [], ctx = { fillStyle: '', fillRect: (x, y, w, h) => { rects.push([x, y, w, h, ctx.fillStyle]); } };
  Object.assign(env, { ctx, W, H });
  bubbleOf({ alpha: 1, bbox }, text, how).drawFront();
  return rects;
}
function hint(text, bbox, thing, page) {
  const rects = drawn(text, bbox, { ...page, hint: true, clear: () => thing });
  return { rects: rects.map(([x, y, w, h]) => ({ l: x, t: y, r: x + w, b: y + h })), dot: rects.find(([, , , , color]) => color === INK)[2], l: Math.min(...rects.map(r => r[0])), t: Math.min(...rects.map(r => r[1])), r: Math.max(...rects.map(r => r[0] + r[2])), b: Math.max(...rects.map(r => r[1] + r[3])) };
}
const over = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
// Somebody that stands with its middle at x and its feet at y, and the ball on that side of it, held at that height over its feet (units).
const at = (x, y, side, { wide = 12, tall = 12, up = 6, r = 4 } = {}) => {
  const { S } = env, bbox = { l: x - wide / 2 * S, r: x + wide / 2 * S, t: y - tall * S, b: y }, mid = x + side * (wide / 2 + 0.5 * r + 1) * S;
  return [bbox, { l: mid - (r + 1) * S, r: mid + (r + 1) * S, t: y - (up + r + 1) * S, b: y - (up - r - 1) * S }];
};

test('its letters are at least two pixels to a dot at every size, and as large as in any other bubble from there on', () => {
  const dots = unit => [1, 2, 3, 4, 5, 6, 7, 8].map(size => { Object.assign(env, { S: Math.round(size * unit), unit }); return hint('Throw it!', ...at(500, 600, 1), { W: 1200, H: 900 }).dot; });
  assert.deepEqual(dots(1), [2, 2, 2, 2, 2, 2, 3, 3]);
  assert.deepEqual(dots(2), [4, 4, 4, 4, 4, 5, 6, 7]);
  assert.deepEqual(dots(1.5), [3, 3, 3, 3, 3, 4, 4, 5]);
});

test('it covers neither whoever says it nor the ball, and stays on the page, in every language, also on one 365 pixels wide', async () => {
  for (const language of SPOKEN) {
    if (language !== 'en') await setLanguage(language, JSON.parse(readFileSync(new URL(`../i18n/${language}.json`, import.meta.url), 'utf8')));
    for (const S of [2, 3, 4, 5]) {
      Object.assign(env, { S, unit: 1 });
      for (const [W, H] of [[365, 600], [1440, 900]]) for (const body of [{}, { wide: 17, tall: 5, up: 4 }, { wide: 6, tall: 5, up: 5 }, { wide: 22, tall: 34, up: 14 }, { wide: 20, tall: 14, up: 4 }]) {
        const half = (body.wide ?? 12) / 2 * S + 3, ball = 12 * S;
        for (const y of [H - 40, 36 * S, 20 * S]) for (const [x, side] of [[W / 2, 1], [W / 2, -1], [half, 1], [W - half, -1], [W - half - ball, 1], [half + ball, -1]]) {
          const [me, thing] = at(x, y, side, body), q = hint('Throw it!', me, thing, { W, H }), where = `${language}, size ${S}, ${JSON.stringify(body)} at ${Math.round(x)}, ${y} of ${W}, the ball ${side > 0 ? 'right' : 'left'}: ${[q.l, q.t, q.r, q.b]}`;
          if (thing.t < GAP || thing.l < 0 || thing.r > W) continue;      // (nobody holds one out there)
          assert.ok(q.l >= 0 && q.t >= 0 && q.r <= W && q.b <= H, `off the page: ${where}`);
          assert.ok(!q.rects.some(one => over(one, me)), `over whoever says it: ${where}`);
          assert.ok(!q.rects.some(one => over(one, thing)), `over the ball: ${where}`);
        }
      }
    }
  }
});

test('where it is it stays while whoever says it breathes and shifts a little', () => {
  Object.assign(env, { S: 3, unit: 1 });
  const rects = [], ctx = { fillStyle: '', fillRect: (x, y) => { rects.push([x, y]); } }, me = { alpha: 1 }, [bbox, thing] = at(200, 300, 1, { wide: 10, tall: 9, up: 6 });
  Object.assign(env, { ctx, W: 393, H: 500 });
  const bubble = bubbleOf(me, 'Throw it!', { hint: true, clear: () => thing }), all = [];
  for (let k = 0; k < 40; k++) { me.bbox = { ...bbox, t: bbox.t + (k % 8 < 4 ? 0 : 3) }; rects.length = 0; bubble.drawFront(); all.push(rects[0]); }
  assert.ok(Math.max(...all.map(([x]) => x)) - Math.min(...all.map(([x]) => x)) <= 1, 'to the side');
  assert.ok(Math.max(...all.map(([, y]) => y)) - Math.min(...all.map(([, y]) => y)) <= 3, 'up and down');
});

const NOTICE = /const FLASHING_NOTICE: &str = "([^"]+)";/.exec(readFileSync(new URL('../desktop/src-tauri/src/panel.rs', import.meta.url), 'utf8'))[1];
test('one with a button is on the screen with all of it, beside whoever says it, at every size and in every language', async () => {
  for (const language of SPOKEN) {
    if (language !== 'en') await setLanguage(language, JSON.parse(readFileSync(new URL(`../i18n/${language}.json`, import.meta.url), 'utf8')));
    for (const unit of [1, 1.5, 2]) for (let size = 1; size <= 8; size++) for (const [width, height] of [[1280, 720], [800, 500]]) {
      const S = Math.round(size * unit), W = width * unit, H = height * unit, rects = [];
      Object.assign(env, { S, unit, W, H, ctx: { fillStyle: '', fillRect(x, y, w, h) { rects.push({ l: x, t: y, r: x + w, b: y + h, color: this.fillStyle }); } } });
      for (const [x, y] of [[W / 2, H - 20], [6 * S, H - 20], [W - 6 * S, 40 * S], [W / 2, 14 * S], [W - 6 * S, 12 * S]]) {
        const me = { alpha: 1, bbox: { l: x - 6 * S, r: x + 6 * S, t: y - 12 * S, b: y } }, bubble = bubbleOf(me, NOTICE, { letters: 26, hint: true, button: 'Got it' });
        assert.equal(bubble.area(), null, 'not drawn yet');
        rects.length = 0; bubble.drawFront();
        const q = { l: Math.min(...rects.map(r => r.l)), t: Math.min(...rects.map(r => r.t)), r: Math.max(...rects.map(r => r.r)), b: Math.max(...rects.map(r => r.b)) };
        const at = bubble.area(), where = `${language}, size ${size} of ${unit} at ${x}, ${y} of ${W} x ${H}: ${JSON.stringify(q)}`, dot = rects.find(r => r.color === INK), word = rects.filter(r => r.color === '#FFFFFF');
        assert.ok(q.l >= 0 && q.t >= 0 && q.r <= W && q.b <= H, `off the screen: ${where}`);
        assert.ok(!rects.some(one => over(one, me.bbox)), `over whoever says it: ${where}`);
        assert.ok(dot.r - dot.l >= 2 * unit, `small letters: ${where}`);
        assert.ok(word.length && word.every(one => one.l > at.x && one.t > at.y && one.r < at.x + at.width && one.b < at.y + at.height), `the button is in it: ${where}`);
        assert.ok(at.x >= q.l && at.y >= q.t && at.x + at.width <= q.r && at.y + at.height <= q.b, `a click beside it: ${where}`);
        // While whoever says it breathes it stays right where it is.
        for (const up of [S, 0, S]) { me.bbox.t = y - 12 * S - up; bubble.drawFront(); assert.deepEqual(bubble.area(), at, where); }
      }
    }
  }
});

// (Drawn by the code as it was before there were any hints.)
test('every other bubble is drawn as before', () => {
  const all = [];
  for (const unit of [1, 2]) for (let size = 1; size <= 8; size++) {
    Object.assign(env, { S: size * unit, unit });
    for (const text of ['Hello!', 'It looks like you\'re writing a letter. Would you like help?']) for (const [x, t] of [[300, 300], [20, 300], [590, 300], [300, 20], [20, 20], [590, 20]]) {
      all.push(...drawn(text, { l: x - 6 * size, r: x + 6 * size, t, b: t + 12 * size }));
    }
  }
  assert.equal(createHash('sha256').update(JSON.stringify(all)).digest('hex').slice(0, 16), 'fbe4188512065250');
});
