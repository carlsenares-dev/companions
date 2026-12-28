// A big attack that misses (engine/abilities/miss.js), by itself: each of them asks once, in time, and once whoever it is for has got away it never
// touches that one again, comes down on the empty place, is over soon and leaves nothing behind. And with nobody getting away it's the same as before
// it could miss, frame by frame (EARLIER=<commit>: one from before that).
//   node --test tools/ultra-missed.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTACKS, NEEDED, attackFrames } from './lib/attack-frames.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import { LoggedCanvas } from './lib/logged-canvas.mjs';
import { makeStage, crooked, props, fx, ability, loadAbilities, env, Cancelled } from './lib/pretend-stage.mjs';
import { designs } from './lib/live.mjs';

globalThis.document = { createElement: () => new LoggedCanvas() };
await loadAbilities(designs);
const SIZES = { '1920 by 1080': { w: 384, h: 216, s: 5 }, '760 by 480': { w: 253, h: 160, s: 3 } };
// Where the one stands and the other (along the screen), and how high up (of the screen).
const PLACES = { 'on the right': [0.3, 0.7], 'on the left': [0.75, 0.25], 'close by': [0.5, 0.57], 'at the edge': [0.4, 0.97], 'on a window': [0.3, 0.7, 0.45] };
const LONGEST = 1200, PAUSE = 900;            // ms: how long after its blow it may go on, and when its last sparks have gone out as well
const FIELDS = ['x', 'y', 'rot', 'rotAround', 'jump', 'bob', 'sink', 's', 'alpha', 'tint', 'moving', 'anchor', 'view', 'face', 'form', 'dest', 'steady'];
const asIs = me => JSON.stringify([FIELDS.map(k => (k === 'anchor' ? me.anchor?.dx : me[k])), me.target, me.pose]);

// The one with the attack, and the other, who (where `cut` doesn't end it before) is somewhere else from the moment it is asked.
async function missed(who, size, [x, at, up = 0], { cut = Infinity } = {}) {
  const { w, h } = SIZES[size], foe = who === 'ares' ? 'zeus' : 'ares', on = up && { id: 'shelf', x1: (at - 0.12) * w, x2: (at + 0.12) * w, rise: up * h };
  const stage = makeStage({ ...SIZES[size], canvas: new LoggedCanvas(), seed: `${who}, ${size}, ${at}, ${up}`, windows: on ? [on] : [] }), saw = { asked: [], strikes: 0, touched: null };
  try {
    const me = stage.add(designs[who], 'floor', x * w), other = stage.add(designs[foe], on ? 'shelf' : 'floor', at * w), move = ability(ATTACKS[who]);
    for (const o of [me, other]) o.auraNext = Array(9).fill(Infinity);          // (no embers of their own: they never end)
    await stage.play(300);
    const ways = move.clear(me, other);
    assert.ok(ways.length && ways.every(({ side, over = 0, after = 0 }) => [-1, 0, 1].includes(side) && over >= 0 && after >= 0 && after < LONGEST), JSON.stringify(ways));
    let was = null, over = null, ended = false;
    const job = stage.run(me, async g => {
      await move.ultra(g, [other], () => { saw.strikes++; return true; }, (target, ms) => {
        const place = { x: target.x, y: target.y };
        saw.asked.push(stage.now()); saw.blow = stage.now() + ms; saw.lead = ms;
        Object.assign(target, { x: target.x < env.W / 2 ? env.W * 0.96 : env.W * 0.04, y: 60, anchor: null, moving: true });
        was = asIs(target);
        return place;
      });
      over = stage.now();
    });
    await stage.play(20000, () => {
      if (was && !saw.touched && asIs(other) !== was) saw.touched = [stage.now() - saw.asked[0], was, asIs(other)];
      if (was && stage.now() - saw.asked[0] >= cut) { me.gen++; return true; }
      return over;
    });
    if (over) saw.after = over - saw.blow;
    // (Cut short it needs a moment to end: nothing goes on by itself here.)
    job.then(() => { ended = true; });
    assert.ok(await stage.play(3000, () => ended), `${ATTACKS[who]} never ended`);
    await stage.play(over ? PAUSE : 3000, () => !(props.size + fx.count()));
    Object.assign(saw, { left: [[...props].map(p => p.kind), fx.count()], crooked: over ? crooked(me) : [], errors: stage.errors.filter(e => !(e instanceof Cancelled)).map(e => e.stack ?? String(e)) });
    return saw;
  } finally { stage.done(); }
}

for (const [who, name] of Object.entries(ATTACKS)) test(`${name}: whoever gets away in time is never touched, and it's soon over`, async t => {
  const wrong = [];
  for (const size of Object.keys(SIZES)) for (const [where, at] of Object.entries(PLACES)) {
    const said = `${name}, ${where}, ${size}`, saw = await missed(who, size, at);
    t.diagnostic(`${said}: asked ${Math.round(saw.lead)} ms before the blow, over ${Math.round(saw.after)} ms after it`);
    for (const [right, what] of [
      [!saw.errors.length, saw.errors], [saw.asked.length === 1, `asked ${saw.asked.length} times`], [!saw.strikes, 'it struck'], [!saw.touched, ['touched', saw.touched]],
      [saw.lead >= 350, `only ${saw.lead} ms to get away`], [saw.after > 0 && saw.after <= LONGEST + 20, `over ${saw.after} ms after the blow`],
      [!saw.left.flat().some(Boolean), ['left a moment later', saw.left]], [!saw.crooked.length, saw.crooked],
    ]) if (!right) wrong.push([said, what]);
  }
  assert.deepEqual(wrong, []);
});

test('cut short at any moment after somebody has got away, nothing stays', async () => {
  for (const who of Object.keys(ATTACKS)) for (const cut of [30, 200, 420, 600, 900, 1300]) {
    const said = `${ATTACKS[who]}, after ${cut} ms`, saw = await missed(who, '760 by 480', PLACES['on the right'], { cut });
    assert.deepEqual([saw.touched, saw.left, saw.errors], [null, [[], 0], []], said);
  }
});

test('with nobody getting away each is the same as before, frame by frame', async t => {
  const app = process.env.EARLIER && await earlierApp(process.env.EARLIER, NEEDED);
  if (!app) return t.skip('EARLIER=<commit>: a version from before it could miss');
  try {
    const before = await attackFrames(app.load), now = await attackFrames();
    for (const [said, sums] of Object.entries(before)) assert.deepEqual(now[said], sums, said);
  } finally { await app.close(); }
});
