// A big attack that misses (engine/abilities/miss.js), by itself: each of them asks once, in time, and once whoever it is for has got away it never
// touches that one again, comes down on the empty place, is over soon and leaves nothing behind. And with nobody getting away it's the same as before
// it could miss, frame by frame (EARLIER=<commit>: one from before that).
//   node --test tools/ultra-missed.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTACKS, NEEDED, attackFrames } from './lib/attack-frames.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import { LoggedCanvas } from './lib/logged-canvas.mjs';
import { makeStage, crooked, props, cast, fx, hooks, ability, loadAbilities, env, Cancelled } from './lib/pretend-stage.mjs';
import { designs } from './lib/live.mjs';
import { emptyPlace, lastSeen } from '../engine/abilities/miss.js';

globalThis.document = { createElement: () => new LoggedCanvas() };
await loadAbilities(designs);
const SIZES = { '1920 by 1080': { w: 384, h: 216, s: 5 }, '760 by 480': { w: 253, h: 160, s: 3 } };
// Where the one stands and the other (along the screen), and how high up (of the screen).
const PLACES = { 'on the right': [0.3, 0.7], 'on the left': [0.75, 0.25], 'close by': [0.5, 0.57], 'at the edge': [0.4, 0.97], 'on a window': [0.3, 0.7, 0.45] };
const LONGEST = 1200, PAUSE = 900;            // ms: how long after its blow it may go on, and when its last sparks have gone out as well
const TICK = '#2FA45B';                       // (Clawd's, over the head of whoever is done)
const FIELDS = ['x', 'y', 'rot', 'rotAround', 'jump', 'bob', 'sink', 's', 'alpha', 'tint', 'moving', 'anchor', 'view', 'face', 'form', 'dest', 'steady'];
const placed = me => JSON.stringify([FIELDS.map(k => (k === 'anchor' ? me.anchor?.dx : me[k])), { ...me.pose, blink: false, eyes: null }]);
const asIs = me => JSON.stringify([placed(me), me.target, me.pose.eyes]);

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

// One on a window and one on the floor, and strike says yes or no to both. What is drawn is the same up to there.
async function struck(who, says) {
  const canvas = new LoggedCanvas(), pen = canvas.getContext(), colors = new Set();
  canvas.getContext = () => new Proxy(pen, { set(to, key, value) { if (key === 'fillStyle') colors.add(value); to[key] = value; return true; } });
  const { w, h } = SIZES['1920 by 1080'], stage = makeStage({ ...SIZES['1920 by 1080'], canvas, seed: `${who} strikes`, windows: [{ id: 'shelf', x1: 0.6 * w, x2: 0.95 * w, rise: 0.4 * h }] });
  const marks = {}, before = new Set(), asked = new Map(), after = new Map(), touched = [];
  try {
    const me = stage.add(designs[who], 'floor', 0.3 * w), others = [stage.add(designs.terminal, 'shelf', 0.78 * w), stage.add(designs.duck, 'floor', 0.52 * w)];
    await stage.play(300);
    let over = false;
    stage.run(me, async g => {
      await ability(ATTACKS[who]).ultra(g, others, target => { asked.set(target, [...asked.get(target) ?? [], stage.now()]); return says; });
      over = true;
    });
    assert.ok(await stage.play(20000, () => {
      for (const p of props) if (!before.has(p)) { before.add(p); marks[p.kind] = (marks[p.kind] ?? 0) + 1; }
      // (A moment later, when it has let go of whoever it had hold of. Its place, turn and color: whoever is near starts when the ground shakes.)
      for (const [o, [at]] of asked) if (stage.now() - at > 100) { if (after.has(o)) { if (after.get(o) !== placed(o)) touched.push(o.design.id); } else after.set(o, placed(o)); }
      return over;
    }), `${ATTACKS[who]} never ended`);
    return { asked: others.map(o => asked.get(o)?.length), marks, ticked: colors.has(TICK), touched: [...new Set(touched)], errors: stage.errors.map(e => e.stack ?? String(e)) };
  } finally { stage.done(); }
}
// What each leaves on whoever it strikes: cracks under it, scorched ground. (The spears stick in the ground all the same: there only the one on the
// window has cracks of its own. And of Artemis' only the first one she aims at has any. Hades' come twice: as the fist shuts, and as each lands.)
const MARKS = { zeus: { cracks: 2, scorch: 2 }, poseidon: { cracks: 2 }, clawd: { cracks: 2 }, ares: { cracks: 1 }, artemis: { cracks: 1 }, bastet: { cracks: 1 }, hades: { cracks: 4 } };
for (const [who, name] of Object.entries(ATTACKS)) test(`${name}: asks once for each whether it is struck, and with a no nothing of that is to be seen on it`, async () => {
  const no = await struck(who, false), yes = await struck(who, true);
  assert.deepEqual([no.errors, yes.errors], [[], []]);
  assert.deepEqual([no.asked, yes.asked], [[1, 1], [1, 1]], 'once for each');
  for (const kind of ['cracks', 'scorch']) assert.equal((yes.marks[kind] ?? 0) - (no.marks[kind] ?? 0), MARKS[who]?.[kind] ?? 0, `${kind}: ${no.marks[kind]} with a no, ${yes.marks[kind]} with a yes`);
  assert.deepEqual([no.ticked, yes.ticked], [false, who === 'clawd'], 'a tick on its head');
  assert.deepEqual(no.touched, [], 'and it is left alone from then on');
});

// One of two is picked up and carried off, far beside the screen, as soon as `when` says so (null: never). Then nothing goes there after it.
const OFF = -3000;
async function carriedOff(who, which, when, says = () => true) {
  const { w, h } = SIZES['1920 by 1080'], stage = makeStage({ ...SIZES['1920 by 1080'], canvas: new LoggedCanvas(), seed: `${who} loses ${which}`, windows: [{ id: 'shelf', x1: 0.6 * w, x2: 0.95 * w, rise: 0.4 * h }] });
  const after = [], struck = new Set();
  let taken = false;
  hooks.effectBehind = x => { if (taken && x < OFF / 2) after.push(Math.round(x)); };            // (asked for every spark and star: particles.js)
  try {
    const me = stage.add(designs[who], 'floor', 0.3 * w), others = [stage.add(designs.terminal, 'shelf', 0.78 * w), stage.add(designs.duck, 'floor', 0.52 * w)], its = others[which];
    await stage.play(300);
    let over = false;
    const from = stage.now();
    stage.run(me, async g => { await ability(ATTACKS[who]).ultra(g, others, target => { struck.add(target); return says(target, its); }); over = true; });
    assert.ok(await stage.play(20000, () => {
      if (!taken && when?.({ its, struck, ms: stage.now() - from })) { taken = true; stage.pickUp(its); its.x = OFF; }
      return over;
    }), `${ATTACKS[who]} never ended`);
    assert.ok(taken || !when, `${ATTACKS[who]}: it was never carried off`);
    return { after, errors: stage.errors.map(e => e.stack ?? String(e)) };
  } finally { delete hooks.effectBehind; stage.done(); }
}
for (const [who, name] of Object.entries(ATTACKS)) test(`${name}: whoever is carried off right after the blow takes nothing of it along`, async () => {
  for (const which of [0, 1]) {
    const { after, errors } = await carriedOff(who, which, ({ its, struck }) => struck.has(its));
    assert.deepEqual(errors, []);
    assert.equal(after.length, 0, `${which ? 'on the floor' : 'on the window'}: ${after.length} sparks at ${after[0]}`);
  }
});
test('the sky breaks open, and a spear comes down, where somebody was last, not where they are carried', async () => {
  const parts = kind => [...props].filter(p => p.kind === kind);
  // Whether the attack has aimed at it for the last time but one, and where it is going to come down (screen pixels).
  const HOW = {
    zeus: { aimed: which => parts('sky')[0]?.rifts[which].down, at: which => { const [{ u, rifts }] = parts('sky'), { c, it } = rifts[which]; return c[it] * u; } },
    ares: { aimed: which => parts('greatSpear')[1 - which]?.peek > 0.5, at: which => parts('greatSpear')[1 - which].x },     // (the nearer one first)
  };
  for (const [who, { aimed, at }] of Object.entries(HOW)) for (const which of [0, 1]) {
    let before = null, blow = null;
    const { errors } = await carriedOff(who, which, () => { if (!aimed(which)) return false; before = at(which); return true; }, (target, its) => { if (target === its) blow = at(which); return target !== its; });
    assert.deepEqual(errors, []);
    assert.ok(Math.abs(blow - before) < 2, `${who}, ${which ? 'on the floor' : 'on the window'}: ${Math.round(before)} before, ${Math.round(blow)} at the blow`);
  }
  // Also when it is carried off long before that: it comes down where it does with nobody carried off.
  for (const [who, { aimed, at }] of Object.entries(HOW)) for (const which of [0, 1]) {
    const comesDown = async when => {
      let blow = null;
      const { errors } = await carriedOff(who, which, when, (target, its) => { if (target === its) blow = at(which); return target !== its || !when; });
      assert.deepEqual(errors, []);
      return blow;
    };
    const stays = await comesDown(null);
    for (const early of [100, 1000, 2500]) {
      const blow = await comesDown(({ ms }) => { if (ms < early) return false; assert.ok(!aimed(which), 'not aimed at yet'); return true; });
      assert.ok(Math.abs(blow - stays) < 2, `${who}, ${which ? 'on the floor' : 'on the window'}, carried off after ${early} ms: at ${Math.round(blow)}, not at ${Math.round(stays)}`);
    }
  }
});

test('where somebody was last: as it is while it is there, and from the moment it is taken away as it was', () => {
  const foe = { gen: 3, x: 10, y: 20, jump: 0, s: 4, alpha: 1, shape: { bw: 9, bh: 8, leg: 2 }, bbox: null, held: false };
  for (const [how, away] of [['in a hand', { held: true }], ['doing something else', { gen: 4 }]]) {
    cast.splice(0, cast.length, foe);
    Object.assign(foe, { gen: 3, x: 10, held: false });
    const at = lastSeen(foe);
    foe.x = 12;
    assert.deepEqual([at().x, at().here], [12, true]);
    Object.assign(foe, { x: 500 }, away);
    assert.deepEqual([at().x, at().here], [12, false], how);
    Object.assign(foe, { gen: 3, held: false });
    assert.equal(at().here, false, `${how}: and never again the attack's`);
  }
  cast.length = 0;
  assert.deepEqual([lastSeen(foe)().here, lastSeen(foe)().x], [false, 500], 'gone from the screen');
  const place = emptyPlace(() => ({ x: 7, y: 8 }), { s: 1, face: 1, anchor: null, shape: {} }, 400), at = lastSeen(place)();
  assert.deepEqual([at.x, at.y], [7, 8], 'an empty place stays where it is');
});

test('an attack that is given no way to ask hits as always', () => {
  assert.equal(emptyPlace(undefined, { s: 1, face: 1, anchor: null, shape: {}, x: 5, y: 5 }, 400), null);
});

test('with nobody getting away each is the same as before, frame by frame', async t => {
  const app = process.env.EARLIER && await earlierApp(process.env.EARLIER, NEEDED);
  if (!app) return t.skip('EARLIER=<commit>: a version from before it could miss');
  try {
    const before = await attackFrames(app.load), now = await attackFrames();
    for (const [said, sums] of Object.entries(before)) assert.deepEqual(now[said], sums, said);
  } finally { await app.close(); }
});
