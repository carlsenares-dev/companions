// How whoever builds a snowman does it with the body it has (engine/weather/builders.js, building.js): what touches the ball it pushes, where that lies on its head, what it holds
// a thing with, and that nothing of it goes into the ground, hangs in the air or hides a face. Every companion builds one alone, of each size, in the real runtime with the real snow, and is
// looked at in each frame as it is drawn.
//   node --test tools/weather-builders.test.mjs         (ONLY=fox,snail: these alone; SIZE=tiny: only of that size; SHOW=1 tells what was seen of each)
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { designs, ids } from './lib/live.mjs';
import { only } from './lib/snow-sizes.mjs';
import { clockNow } from '../engine/clock.js';
import { handPoint, hoverBob } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { buildCompanion } from '../engine/rig.js';
import { floats } from '../engine/abilities/anybody.js';
import { bodyPoint } from '../engine/abilities/snooze.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { armOn, hasHands, mouthOf } from '../engine/weather/builders.js';
import { ballsOf } from '../engine/weather/manlook.js';

const { building } = SNOW_WEATHER, TOP = 520, which = process.env.ONLY?.split(',') ?? ids, SIZES = process.env.SIZE?.split(',') ?? Object.keys(building.sizes);
const LOW = ['clawd'];                                   // whose head isn't high enough for the last ball of a big one
let start = 3e10;

// These build one of that `size` on a window with a lot of snow; each(me, snowman) for everybody in every frame of that, and once more when they are done (`over`).
async function build(who, { at = [800, 1000], sizes = {}, size = who.length > 1 ? 'big' : 'small' } = {}, each = () => {}) {
  only(size);
  const desk = await snowballDesk(who, { windows: [[200, 1400, TOP]], snow: false, start: start += 1e8 }), all = who.map(desk.me);
  try {
    await desk.until(() => all.every(me => me.idle));
    all.forEach((me, i) => { me.size = sizes[who[i]] ?? me.size; desk.world.place(who[i], 'w0:top', at[i]); });
    desk.snows();
    await desk.until(() => hooks.weather);
    await desk.play(50);
    desk.world.pass(building.first + 10000);
    await desk.play(100);
    await desk.lie();
    const script = hooks.weather.builds(all[0], all[1] ?? null, 'any'), men = () => hooks.weather.snowmen();
    assert.ok(script, `${who} can build one`);
    desk.runtime.commands.run(all[0], async g => { await script(g); });
    for (let k = 0; k < 2600 && !men().finished; k++) {
      const [man] = men().men;
      if (man?.site) for (const me of all) each(me, man, false);
      await desk.world.frame();
    }
    assert.ok(men().finished, `${who} finish it`);
    await desk.until(() => all.every(me => me.idle), 10000);
    await desk.play(300);
    const [man] = men().men;
    for (const me of all) each(me, man, true);
    return { man, all };
  } finally { const said = desk.errors.map(String); await desk.close(); assert.deepEqual(said, []); }
}
// The middles of its pixels as they are on screen (one that hovers goes up and down there): its body with what hangs on that, without its arms and what it wears.
const none = { body: 'none', head: 'none' };
function drawn(me) {
  const rig = buildCompanion(me.design, { ...me.pose, ...me.shape, view: me.view, face: me.face, armL: 'none', armR: 'none', outfit: none }, clockNow());
  return placed(me, [rig.px, ...rig.layers.filter(one => one.px && !one.of && !one.limb).map(one => one.px)].flat());
}
function placed(me, px) {
  const { s } = me, X = Math.round(me.x), Y = me.y - me.jump + me.bob + hoverBob(me, clockNow()), cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  return px.map(([c, r]) => { const x = (c + 0.5) * s, y = (r + 0.5) * s; return { x: X + x * cos - y * sin, y: Y + x * sin + y * cos }; });
}
// How far something round is from them, in pixels of its own: less than none where it is in it.
const between = (me, cells, { x, y, across, tall = across }, s) => Math.min(...cells.map(q => (Math.hypot((q.x - x) / (across / 2 * s), (q.y - y) / (tall / 2 * s)) - 1) * across / 2 * s / me.s)) - 0.5;
const sizeOf = squares => [0, 1].map(k => Math.max(...squares.map(at => at[k])) - Math.min(...squares.map(at => at[k])) + 1);
const still = (a, b, s) => !!b && Math.abs(a.x - b.x) < 0.3 * s && Math.abs(a.y - b.y) < 0.3 * s;
const eyesOf = me => (me.design.body.eyes?.at ?? []).map(cell => bodyPoint(me, cell));

// What was seen of each, the worst of it, in pixels of its own (how long: in frames).
const seen = new Map();
before(async () => {
  for (const size of SIZES) for (const id of size === 'big' ? which.filter(id => !LOW.includes(id)) : which) {
    // (up: how high it hovers, from the middle of its going up and down.)
    const it = { size, rests: -9, ahead: 0, up: 0, sunk: 0, gap: 0, blind: 0, dug: 0, off: 0, hides: 0, covers: 0, front: 0, things: 0 };
    let last = {};
    await build([id], { size }, (me, man, over) => {
      if (over) { Object.assign(it, { left: leftOn(me), side: Math.sign(man.x - me.x), hands: hasHands(me), mouth: mouthOf(me) !== null, floats: floats(me) }); return; }
      const { s } = me, { site } = man, hands = hasHands(me) ? [-1, 1].map(side => handPoint(me, armOn(me, side))) : [], now = {}, stands = !me.jump && Math.abs(me.rot) < 0.02;
      let kept = null;
      const cells = () => (kept ??= drawn(me)), low = (all = cells()) => (Math.max(...all.map(q => q.y)) + s / 2 - me.y) / s;
      if (stands && it.rests < 0 && !it.floats) it.rests = Math.max(0, low());
      for (const one of site.rolling) {
        if (one.front && one.across > 5 && one.tall === one.across) { it.ahead = Math.max(it.ahead, between(me, cells(), one, man.s)); it.sunk = Math.max(it.sunk, low()); it.up = Math.max(it.up, hoverBob(me, clockNow()) / s - low()); }
        if (!one.held) continue;
        now[one.i] = { x: one.x, y: one.y };
        // (On its head, and not on the way there.)
        // (A tiny one's is in its hand.)
        if (stands && still(one, last[one.i], s)) { it.gap = Math.max(it.gap, between(me, size === 'tiny' ? cells().concat(hands) : cells(), one, man.s)); if (eyesOf(me).some(q => Math.hypot(q.x - one.x, q.y - one.y) < one.across / 2 * man.s - s)) it.blind++; }
      }
      if (hands.length && me.rig) it.dug = Math.max(it.dug, low(placed(me, me.rig.px)));
      for (const { x, y, part, front, squares } of site.things) {
        const from = now[part] = { x: x - me.x, y: y - me.y + me.jump, held: 0 }, [w, h] = sizeOf(squares).map(n => n / 2 * man.s), beside = (q, more = 0) => Math.hypot(Math.max(0, Math.abs(q.x - x) - w + more), Math.max(0, Math.abs(q.y - y) - h + more));
        it.things++;
        if (front) it.front++;
        // (It has it, and it isn't on the way.)
        if (still(from, last[part], s)) from.held = last[part].held + 1;
        if (from.held > 8 && stands) it.off = Math.max(it.off, Math.min(...cells().concat(hands).map(q => beside(q))) / s);
        if (front && eyesOf(me).some(q => !beside(q, 0.5))) it.hides++;
      }
      // (It stands beside a whole one.)
      const balls = ballsOf(man.look), head = balls.at(-1);
      if (stands && man.n === balls.length) it.covers = Math.max(it.covers, -between(me, cells(), { ...head, x: man.x + head.dc * man.s, y: man.y + (head.top + head.tall / 2) * man.s }, man.s));
      last = now;
    });
    seen.set(`${id} ${size}`, it);
    if (process.env.SHOW) console.log(id, size, JSON.stringify(it, (_, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
  }
});
const those = (is, say) => [...seen].filter(([, it]) => is(it)).map(([id, it]) => `${id}: ${say(it)}`);


test('the ball it pushes touches it, high up as well as at the ground: under a large head or before a tail there is no gap and no leap', () => {
  assert.deepEqual(those(it => it.ahead > 3.1, it => `${it.ahead} from its ball`), []);
});

test('whoever hovers comes down to the snow to push, and nobody goes into that', () => {
  assert.ok(process.env.ONLY || those(it => it.floats, () => '').length >= 6);
  assert.deepEqual(those(it => it.up > 2.7, it => `${it.up} above the ground`), []);
  assert.deepEqual(those(it => it.sunk > Math.max(0, it.rests) + 2.5, it => `${it.sunk} in the ground`), []);
});

test('a ball that is lifted lies on its head as that is drawn, between the ears or on what stands up there, and not before its eyes', () => {
  assert.deepEqual(those(it => it.gap > 2.1, it => `the ball ${it.gap} above it`), []);
  assert.deepEqual(those(it => it.blind, it => `the ball before its eyes, ${it.blind} frames long`), []);
});

// (What some of them put on it is before their eyes for half a second on its way there: which one that is goes by chance.)
test('what it has for the snowman it holds: in its hand, else in its mouth, before that, else on its head; and beside its eyes', () => {
  assert.deepEqual(those(it => !it.things || it.off > 2.9, it => `${it.off} from what it holds`), []);
  assert.deepEqual(those(it => it.mouth !== it.front > 0 || (it.mouth && it.hands), it => `mouth: ${it.mouth}, before it: ${it.front}, hands: ${it.hands}`), []);
  for (const id of ['dog', 'fox', 'snail', 'frog', 'bee', 'spider']) for (const size of SIZES) assert.ok(!seen.has(`${id} ${size}`) || seen.get(`${id} ${size}`).front, `${id} has it in its mouth`);
  assert.deepEqual(those(it => it.hides > 40, it => `that is before its eyes, ${it.hides} frames long`), []);
});

test('an arm longer than it is high goes out to the side for the snow, not into the ground, and back to how it hangs', () => {
  // (Bowed down to a tiny one its arms hang a row lower.)
  assert.deepEqual(those(it => it.dug > Math.max(0, it.rests) + (it.size === 'tiny' ? 3.5 : 2.5), it => `${it.dug} in the ground`), []);
});

test('the snowman\'s head is seen whole beside it, whatever sticks out of it, and it is itself again', () => {
  assert.deepEqual(those(it => it.covers > 2.5, it => `it covers ${it.covers} of that`), []);
  assert.deepEqual(those(it => it.left.length, it => it.left), []);
});

test('one alone has its tail behind it: a fox goes to the left of where its tail is, a cat too', async () => {
  // (Near the left end of the window, where one without a tail goes to the right.)
  for (const id of ['bit', 'fox', 'cat', 'ratatoskr']) {
    const { man, all: [me] } = await build([id], { at: [330] });
    if (id === 'bit') { assert.ok(man.x > me.x); continue; }
    assert.ok(man.x < me.x, `${id} pushed with its tail`);
  }
});

test('one that is drawn with a single arm holds everything with that, on either side, and mirrored', async () => {
  const drawnOn = { clawd: ['L', 'R', 'L', 'R'], dino: ['R', 'R', 'R', 'R'], 'lisp-alien': ['R', 'R', 'R', 'R'] };
  for (const [id, sides] of Object.entries(drawnOn)) assert.deepEqual([1, -1].flatMap(face => [-1, 1].map(side => armOn({ design: designs[id], face }, side))), sides, id);
  // (Two of them, so that it stands on the left: its back is to the side it takes things from.)
  let far = 0;
  await build(['dino', 'excel'], { at: [700, 1000] }, (me, man, over) => {
    if (over || me.design.id !== 'dino') return;
    for (const { x, y, part } of man.site.things) if (['carrot', 'hat'].includes(part) && x < me.x) far = Math.max(far, Math.min(...drawn(me).map(q => Math.hypot(q.x - x, q.y - y))) / me.s);
  });
  assert.ok(far < 6, `it hangs ${far} from it`);
});

test('one far taller than the snowman bows and lets the ball down onto it, with its feet on the ground', async () => {
  let up = 0, bows = 0, held = null, most = 0;
  const { man } = await build(['zeus', 'tux'], { at: [650, 1050], sizes: { zeus: 2, tux: -2 } }, (me, it, over) => {
    if (over || me.design.id !== 'zeus') return;
    const head = it.site.rolling.find(one => one.i === 2 && one.held);
    if (head) { up = Math.max(up, me.jump / me.s); bows = Math.max(bows, Math.abs(me.rot)); if (held) most = Math.max(most, Math.hypot(head.x - held.x, head.y - held.y) / me.s); }
    held = head ? { x: head.x, y: head.y } : null;
  });
  assert.equal(man.balls.length, 3);
  assert.ok(up < 2.2 && bows > 0.1 && most < 8, `${up} off the ground, turned by ${bows}, the ball goes ${most} in a frame`);
});
