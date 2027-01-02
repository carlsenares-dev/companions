// Somebody who is taken along by somebody else (on its head, in its hand, inside it) is behind the same windows as that one: nothing of
// it is drawn over them, and a press on them isn't its own (engine/cover.js; holding and carries in engine/abilities/footing.js).
//   node --test tools/covered-carried.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { design, startLive } from './live-runtime.mjs';
import { arrive } from '../engine/companion.js';
import { unseen } from '../engine/cover.js';
import { ride } from '../engine/abilities/hitchhike.js';
import { attackOnce } from '../engine/fights.js';
import * as fx from '../engine/particles.js';
import { discoverLedges } from '../engine/world.js';
import { testDesign } from './skin/test-design.mjs';

const ABILITIES = new URL('../engine/abilities/', import.meta.url);

// A window they are on, one in front of it that they never come near, and one that is opened over all of the screen.
const OWN = { id: 'own', z: 1, l: 40, t: 500, r: 1160, b: 760 }, FAR = { id: 'far', z: 2, l: 1100, t: 20, r: 1190, b: 60 }, OVER = { id: 'over', z: 3, l: 0, t: 0, r: 1200, b: 800 };
const DESK = { x1: 0, x2: 1200, y: 790, z: 90 };
const edge = ({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 });
const show = (live, ...windows) => Object.assign(live.screen, { occluders: windows, surfaces: windows.filter(w => w === OWN).map(edge) });
const own = () => discoverLedges().find(l => l.ownerId === 'own');
const at = x => ({ ledge: own(), dx: x - own().geom().x1, rest: 'stand' });
const isCarried = me => !!me.carrier?.has();

// (skin-...: one made from a player skin.)
const drawn = id => (id.startsWith('skin-') ? testDesign(id.slice(5)) : design(id));
async function scene(ids, windows, job) {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, drawn(id)])), options: { gatherings: 'never', alive: false, companions: ids } });
  let regions = [];
  live.runtime.on('hitRegions', list => { regions = list; });
  try {
    Object.assign(live.screen, { layered: true, floor: DESK });
    show(live, ...windows);
    live.canvas.ctx.marks = [];
    await live.step(3);
    ids.forEach((id, i) => live.runtime.commands.run(live.all[id], async () => arrive(live.all[id], at(400 + 130 * i))));
    await live.step(12);
    await job({ ...live, regions: () => regions }, ...ids.map(id => live.all[id]));
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}

// Every ability in which one takes another along by hand: [who does, whom, the meeting with both run tokens in this order]. `covered`: the
// window is over them from the beginning (up in the air already as it opens, they are both in front of it).
const MEETINGS = {
  binraid: ['recycle-bin', 'raccoon', (m, g, o) => m.raid(o, g), { sparks: true }],
  bitride: ['robot', 'bit', (m, g, o) => m.giveRide(g, o)],
  clickfriend: ['cursor', 'bit', (m, g, o) => m.clickOn(g, o, 'lift'), { covered: true }],
  clipnote: ['sticky-note', 'clippy', (m, g, o) => m.clipped(g, o)],
  cornerperch: ['clawd', 'unread', (m, g, o) => m.perch([o, g])],
  dotbit: ['bit', 'glyph', (m, g, o) => m.dotBit(o, g)],
  filefriend: ['explorer', 'clawd', (m, g, o) => m.filed([g, o])],
  foxride: ['fox', 'gingerbread', (m, g, o) => m.ride(o, g)],
  greatpaw: ['bastet', 'bit', (m, g, o) => m.default.ultra(g, [o.me], () => {}), { sparks: true, down: true }],
  handfrombelow: ['hades', 'bit', (m, g, o) => m.default.ultra(g, [o.me], () => true), { covered: true }],
  heartscale: ['anubis', 'bit', (m, g, o) => m.default.ultra(g, [o.me], () => true), { down: true }],
  hitchhike: ['clawd', 'snail', (m, g, o) => m.ride(o, g, at(800))],
  landahoy: ['docker', 'clawd', (m, g, o) => m.voyage([g, o])],
  littlehelpers: ['clawd', 'bit', (m, g, o) => m.sentOut([g, o])],
  ninthbit: ['byte', 'bit', (m, g, o) => m.ninthBit(g, o)],
  owlfall: ['athena', 'bit', (m, g, o) => m.default.ultra(g, [o.me], () => {})],
  paperslip: ['jiangshi', 'sticky-note', (m, g, o) => m.calm([g, o])],
  payload: ['packet', 'bit', (m, g, o) => m.carry(g, o)],
  pegasusride: ['pegasus', 'bit', (m, g, o) => m.ride(g, o)],
  playergiantfight: ['skin-gardener', 'skin-keeper', (m, g, o) => m.default.ultra(g, [o.me], () => {}), { covered: true, sparks: true, down: true }],
  reminder: ['clawd', 'sticky-note', (m, g, o) => m.remind(o, g)],
  rounds: ['krampus', 'bit', (m, g, o) => m.carryOff(g, o)],
  ultracode: ['clawd', 'bit', (m, g, o) => m.default.ultra(g, [o.me], () => {}), { sparks: true, down: true }],
};

test('the list is complete: every ability that says it has somebody', () => {
  const those = readdirSync(ABILITIES).filter(file => /import \{[^}]*\b(holding|carries)\b[^}]*\} from '\.\/footing\.js'/.test(readFileSync(new URL(file, ABILITIES), 'utf8')));
  assert.deepEqual(those.map(file => file.replace('.js', '')).sort(), Object.keys(MEETINGS).sort());
});

// (What is painted past the edges of the screen, which that window covers all of, nobody sees, and nobody can click there.)
const on = ({ l, t, r, b }) => l < OVER.r && r > OVER.l && t < OVER.b && b > OVER.t;
// Plays the meeting, and looks at whom it takes along in every frame in which it does. The window over all of the screen is opened once that
// one is off the ground, which the other one is still on. `sparks`: some fly in it, and these aren't cut.
// `down`: it is set down while no edge but the floor's shows, and so on the floor.
const taken = ([who, whom, meeting, { covered = false, sparks = false, down = false } = {}]) => scene([who, whom], covered ? [OWN, FAR, OVER] : [OWN, FAR], async (live, by, me) => {
  let over = false, up = 0, after = covered ? 0 : null, empty = 0;
  live.runtime.commands.runPair(by, me, async (g, o) => { try { await meeting(g, o); } finally { over = true; } });
  for (let i = 0; i < 2500 && !over; i++) {
    await live.step();
    if (!isCarried(me)) { up = 0; continue; }
    assert.deepEqual(me.behind, by.behind, `frame ${i}`);
    if (after === null) {
      up = Math.abs(me.y - OWN.t) > 4 && Math.abs(by.y - OWN.t) <= 2 ? up + 1 : 0;
      if (up === 3) { show(live, OWN, FAR, OVER); after = 0; }
      continue;
    }
    if (++after < 2) continue;                             // (it is seen in the next frame)
    assert.ok(me.behind.includes('over') && unseen(me), `frame ${i}`);
    assert.deepEqual(live.regions().flatMap(({ parts }) => parts).filter(({ x, y, width, height }) => on({ l: x, t: y, r: x + width, b: y + height })), [], `frame ${i}`);
    if (sparks && fx.count()) continue;
    assert.equal(live.canvas.ctx.marks.filter(on).length, 0, `frame ${i}`);
    empty++;
  }
  assert.ok(over && empty > 8, `${after} frames behind the window, nothing to see in ${empty}`);
  assert.equal(isCarried(me), false);
  // Afterwards it is behind whatever is in front of its own place again.
  show(live, OWN, FAR); await live.step(2);
  assert.ok(await live.until(() => me.idle && me.anchor && !me.moving, 400));
  await live.step(2);
  if (!down) assert.deepEqual([me.anchor.ledge.ownerId, me.behind], ['own', ['far']]);
});

for (const [id, meeting] of Object.entries(MEETINGS)) test(`${id}: behind the same windows as whoever has it`, async () => {
  const module = await import(`../engine/abilities/${id}.js`), [who, whom, play, more] = meeting;
  await taken([who, whom, (g, o) => play(module, g, o), more]);
});

test('a duel: whoever the other has hold of', () => taken(['krampus', 'bit', (g, o) => attackOnce(g, o, { move: 'basketgrab', ledges: () => [own()] }), { sparks: true, down: true }]));

test('a duel from one window to another: whoever is wrapped up from afar stays behind the windows of its own', () => scene(['anansi', 'bit'], [OWN, FAR], async (live, by, me) => {
  // (Anansi's window is behind a second one, which is behind the one that Bit is on.)
  const back = { ...OWN, l: 20, t: 420, r: 700 }, mid = { id: 'mid', z: 2, l: 520, t: 150, r: 1180, b: 700 }, front = { id: 'front', z: 3, l: 600, t: 380, r: 1100, b: 650 };
  Object.assign(live.screen, { occluders: [back, mid, front], surfaces: [back, front].map(edge) });
  const on = id => discoverLedges().find(l => l.ownerId === id), put = (who, id, x) => live.runtime.commands.run(who, async () => arrive(who, { ledge: on(id), dx: x - on(id).geom().x1, rest: 'stand' }));
  put(by, 'own', 430); put(me, 'front', 720);
  await live.step(12);
  assert.deepEqual([by.behind, me.behind], [['mid', 'front'], []]);
  let over = false, held = 0;
  live.runtime.commands.runPair(by, me, async (g, o) => { try { await attackOnce(g, o, { ledges: () => [on('own'), on('front')] }); } finally { over = true; } });
  for (let i = 0; i < 1500 && !over; i++) {
    await live.step();
    if (me.moving) held++;
    assert.deepEqual(me.behind, [], `frame ${i}`);
  }
  assert.ok(over && held > 8, `held in ${held} frames`);
}));

// ---------- cut short ----------
// The snail rides along on Clawd's head, behind a window over all of the screen, and one of them is picked up.
// (Nothing to land on shows there but the floor.)
const riding = job => scene(['clawd', 'snail'], [OWN, FAR, OVER], async (live, clawd, snail) => {
  live.runtime.commands.runPair(clawd, snail, (g, o) => ride(o, g, at(900)));
  assert.ok(await live.until(() => isCarried(snail) && snail.y < OWN.t - 10, 600));
  await live.step(5);
  assert.ok(isCarried(snail) && unseen(snail) && unseen(clawd));
  await job(live, clawd, snail);
});
const pickUp = (live, me) => live.runtime.commands.hold(me.design.id, { x: me.x, y: me.y - 8 * me.s, pointerId: 1 });

test('picked up, it is in the hand in front of everything at once, and the other one stays behind', () => riding(async (live, clawd, snail) => {
  pickUp(live, snail);
  for (let i = 0; i < 30; i++) {
    await live.step();
    assert.deepEqual([isCarried(snail), snail.behind, clawd.behind], [false, [], ['far', 'over']], `frame ${i}`);
  }
}));

test('when whoever has it is picked up, it comes down behind the windows it was behind', () => riding(async (live, clawd, snail) => {
  pickUp(live, clawd);
  for (let i = 0; i < 90; i++) {
    await live.step();
    assert.deepEqual([clawd.behind, snail.behind], [[], ['far', 'over']], `frame ${i}`);
  }
  assert.ok(await live.until(() => !isCarried(snail) && snail.y === DESK.y, 300), 'it is down');
}));
