// The same three as in own-beds.test.mjs, in the real runtime, where the person moves their window, makes it narrower or closes it,
// changes their hat or clicks on them meanwhile: what stands beside them goes along with the window, what is too wide for it goes, and
// what one sees of them takes the click.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { env } from '../engine/core.js';
import { sleep } from '../engine/acts.js';
import { travelTo } from '../engine/travel.js';
import { discoverLedges } from '../engine/world.js';
import { rigOf } from '../engine/companion.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const HERE = { id: 'here', kind: 'edge', x1: 120, x2: 670, y: 580 }, THERE = { id: 'there', kind: 'edge', x1: 850, x2: 1200, y: 360 };
async function on(id, surfaces, run, options = {}) {
  const w = await live([id], { surfaces, ...options });
  try {
    await w.play(120);
    await run(w, w.me(id), kind => [...w.runtime.inspect.props].find(p => p.kind === kind));
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
}
const move = (surface, dx, dy = 0) => { surface.x1 += dx; surface.x2 += dx; surface.y += dy; };

// ---------- the Kitsune's procession ----------
const sets = (w, me) => { w.place('kitsune', 'here', 500); w.runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'there'), dx: 120, rest: 'stand' }, g, 'foxfirewarp')); };
const PHASES = {
  'its lanterns light up': { of: 0, x: 500, when: (me, o) => o?.lanterns[1].up === 1 },
  'it fades to a shade': { of: 0, x: 500, when: (me, o) => o && me.pose.variant === 'bride' && !o.open },
  'the shade fades': { of: 1, x: 970, when: (me, o) => o && me.x === 970 && me.pose.variant === 'bride' },
  'the lanterns go out': { of: 1, x: 970, when: (me, o) => o?.lanterns[3].alpha < 1 },
};
for (const [name, { of, x, when }] of Object.entries(PHASES)) test(`the procession stands on its window when that is moved while ${name}`, () => on('kitsune', [HERE, THERE], async (w, me, prop) => {
  sets(w, me);
  await w.until(() => when(me, prop('procession')), 20000);
  move(w.screen.surfaces[of], 220, -50);
  await w.play(100);
  const o = prop('procession'), y = [HERE, THERE][of].y - 50;
  assert.ok(o, 'it is still there');
  assert.deepEqual([me.x, me.y], [x + 220, y], 'the fox');
  for (const l of o.lanterns) assert.ok(Math.abs(o.spot(l).x - me.x) < 25 * me.s && Math.abs(o.spot(l).y - y) < 1, `lantern ${l.i} at ${JSON.stringify(o.spot(l))}`);
}));
test('with the window it leaves closed before it has left, the lanterns are gone and it falls', () => on('kitsune', [HERE, THERE], async (w, me, prop) => {
  sets(w, me);
  await w.until(() => prop('procession')?.lanterns[1].up === 1);
  w.screen.surfaces.shift();
  await w.play(160);
  assert.deepEqual([!!prop('procession'), !!me.fall, me.alpha], [false, true, 1]);
}));

// ---------- clicks ----------
// Where on the screen the squares of a turned part are.
const places = (me, { px, ox, oy, pivot, angle }) => px.map(([c, r]) => {
  const x = c + 0.5 + ox, y = r + 0.5 + oy, cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: me.x + me.s * (pivot[0] + x * cos - y * sin), y: me.y + me.s * (pivot[1] + x * sin + y * cos) };
});
const limbs = (w, me, wide, long) => me.veil(rigOf(me, w.now), w.now).filter(l => l.limb?.w === wide && l.limb?.n === long).map(l => l.limb);
async function wakes(w, me, at) {
  const hit = w.send({ type: 'down', pointerId: 1, ...at });
  w.send({ type: 'up', pointerId: 1, ...at });
  await w.play(300);
  assert.deepEqual([hit, me.sleeping], [me.id ?? me.design.id, false], `a click at ${JSON.stringify(at)}`);
  await w.until(() => me.idle, 20000);
  assert.equal(me.lies ?? null, null, 'awake, clicks go by its own squares again');
}
for (const face of [1, -1]) test(`a click on the tail that has slipped off wakes the Kitsune (facing ${face})`, () => on('kitsune', [], async (w, me) => {
  w.place('kitsune', 'floor', 800);
  me.face = face;
  w.runtime.commands.run(me, g => sleep(g, () => me.wakeRequest, { minMs: 0 }));
  await w.until(() => me.sleeping && me.napGear.turn[0] < -0.9, 60000);
  const loose = limbs(w, me, 5, 11).find(l => Math.abs(l.angle - me.face * me.napGear.turn[0]) < 1e-6);
  await wakes(w, me, places(me, loose).sort((a, b) => me.face * (a.x - b.x))[2]);
}));
test('a click on the ear that listens wakes the Wolpertinger', () => on('wolpertinger', [], async (w, me) => {
  w.place('wolpertinger', 'floor', 800);
  w.runtime.commands.run(me, g => sleep(g, () => me.wakeRequest, { minMs: 0 }));
  await w.until(() => me.sleeping && me.napGear.ears.some(e => e.up === 1), 60000);
  await wakes(w, me, places(me, limbs(w, me, 2, 5)[me.napGear.which]).sort((a, b) => a.y - b.y)[0]);
}));

// ---------- the hat ----------
for (const [from, to] of [['none', 'tophat'], ['tophat', 'none']]) test(`the ears of the Wolpertinger go by the hat it has on now (${from}, then ${to})`, () => on('wolpertinger', [], async (w, me) => {
  const ears = () => limbs(w, me, 2, 5).length, want = head => (head === 'none' ? 2 : 0);
  w.place('wolpertinger', 'floor', 800);
  w.runtime.setCompanion('wolpertinger', { outfit: { head: from } });
  w.runtime.commands.run(me, g => sleep(g, () => false));
  await w.until(() => me.sleeping);
  assert.equal(ears(), want(from));
  w.runtime.setCompanion('wolpertinger', { outfit: { head: to } });
  await w.frame();
  assert.deepEqual([me.outfit.head, me.sleeping, ears()], [to, true, want(to)]);
}));

// ---------- the web ----------
// From where to where something is painted.
function across(thing, now) {
  const { ctx } = env, seen = [Infinity, -Infinity];
  env.ctx = { fillRect(x, y, wide) { seen[0] = Math.min(seen[0], x); seen[1] = Math.max(seen[1], x + wide); } };
  try { thing.draw(now); } finally { env.ctx = ctx; }
  return seen;
}
const naps = (w, me, x) => { w.place('anansi', 'here', x); w.runtime.commands.run(me, g => sleep(g, () => me.wakeRequest, { minMs: 0 })); };
const asBall = (me, web) => assert.deepEqual([me.anchor?.ledge.id, !!web, me.jump, me.rot, me.pose.variant, me.sleeping], ['here', false, 0, 0, 'ball', true]);

test('all of the web is over what he is on, or there is none', async () => {
  let webs = 0, balls = 0;
  for (const side of [-1, 1]) for (const far of [14, 17, 18, 19, 20, 20.4, 20.6, 21, 22, 24]) await on('anansi', [HERE], async (w, me, prop) => {
    naps(w, me, side < 0 ? HERE.x1 + far * me.s : HERE.x2 - far * me.s);
    await w.until(() => me.sleeping, 12000);
    const web = prop('orbweb');
    if (!web) { balls++; return asBall(me, web); }
    webs++;
    const [l, r] = across(web, w.now);
    assert.ok(l >= HERE.x1 && r <= HERE.x2, `${far} squares from the end (${side}): from ${l} to ${r}, on ${HERE.x1} to ${HERE.x2}`);
  });
  assert.ok(webs >= 4 && balls >= 4, `${webs} webs, ${balls} without`);
});
for (const [name, when] of [['asleep', (me, web) => web && me.sleeping], ['spinning', (me, web) => web?.spun > 0.4], ['in its middle', (me, web) => web?.drop > 0.5], ['tugging', (me, web) => web?.bendX < -1]]) {
  test(`a window that gets too narrow for the web (${name}): it goes, and he sleeps as a ball on the ground`, () => on('anansi', [HERE], async (w, me, prop) => {
    naps(w, me, 500);
    await w.until(() => when(me, prop('orbweb')), 60000);
    w.screen.surfaces[0].x2 = me.x + 12 * me.s;
    await w.play(500);
    assert.equal(!!prop('orbweb'), false, 'the web is gone');
    await w.until(() => me.sleeping, 3000);
    asBall(me, prop('orbweb'));
    await w.play(30000, 50);
    asBall(me, prop('orbweb'));
    w.runtime.commands.activate('anansi');
    await w.until(() => me.idle, 20000);
    assert.deepEqual([me.pose.variant, me.jump, me.rot, me.pose.armL, me.pose.armR], [null, 0, 0, 'side', 'side']);
  }));
  test(`a window that is only moved takes the web along (${name})`, () => on('anansi', [HERE], async (w, me, prop) => {
    naps(w, me, 500);
    await w.until(() => when(me, prop('orbweb')), 60000);
    move(w.screen.surfaces[0], 300, -60);
    await w.play(500);
    const [l, r] = across(prop('orbweb'), w.now);
    assert.deepEqual([me.x, Math.abs((l + r) / 2 - me.x) <= me.s], [800, true]);
  }));
}
test('too narrow while he winds it up: it goes at once, and he is himself again', () => on('anansi', [HERE], async (w, me, prop) => {
  naps(w, me, 500);
  await w.until(() => me.sleeping, 12000);
  await w.play(1000);
  w.runtime.commands.activate('anansi');
  await w.until(() => prop('yarn'), 10000);
  w.screen.surfaces[0].x2 = me.x + 12 * me.s;
  await w.play(500);
  assert.deepEqual([!!prop('orbweb'), !!prop('yarn')], [false, false]);
  await w.until(() => me.idle, 20000);
  assert.deepEqual([me.pose.variant, me.jump, me.rot, me.pose.armL, me.pose.armR, me.pose.eyes], [null, 0, 0, 'side', 'side', 'center']);
}));

// ---------- the grass ----------
test('no blade of the grass is over the end of the window', () => on('wolpertinger', [HERE], async (w, me, prop) => {
  w.place('wolpertinger', 'here', HERE.x1 + 8 * me.s);
  w.runtime.commands.run(me, g => sleep(g, () => false));
  await w.until(() => me.sleeping);
  await w.play(5000);
  assert.ok(across(prop('grass'), w.now)[0] >= HERE.x1);
  assert.ok(across({ draw: now => prop('grass').drawFront(now) }, w.now)[0] >= HERE.x1);
}));

// ---------- whatever comes ----------
// Six things happen to one of them while it goes to sleep, sleeps, wakes up or is on its way, each at some moment: the picture is right
// in every frame, and in the end nothing of it is left.
for (const id of ['anansi', 'kitsune', 'wolpertinger']) test(`whatever happens to its window and to itself (${id})`, async () => {
  const seen = { napping: 0, stands: 0, web: 0, ears: 0, parts: 0 };
  for (let n = 0; n < 24; n++) {
    const random = randomFrom(seedOf(`${id} ${n}`)), some = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), log = [];
    await on(id, [HERE, THERE], async (w, me, prop) => {
      const trip = id === 'kitsune' && n % 2, { surfaces } = w.screen, first = () => surfaces.find(q => q.id === (random() < 0.7 ? 'here' : 'there'));
      w.place(id, 'here', some(150, 640));
      w.runtime.commands.run(me, g => (trip ? travelTo({ ledge: discoverLedges().find(l => l.id === 'there'), dx: some(40, 300), rest: 'stand' }, g, 'foxfirewarp') : sleep(g, () => me.wakeRequest, { minMs: 0 })));
      const does = {
        move: () => { const q = first(); if (q) move(q, some(-90, 200), some(-60, 60)); },
        narrow: () => { const q = first(); if (q) q.x2 = Math.max(q.x1 + 160, Math.min(q.x2, Math.round(me.x) + some(9, 40) * 4)); },
        widen: () => { const q = first(); if (q) q.x2 += some(20, 200); },
        close: () => { if (random() < 0.3) surfaces.splice(some(0, surfaces.length - 1), 1); },
        size: () => w.runtime.setCompanion(id, { size: some(-1, 3) }),
        hat: () => w.runtime.setCompanion(id, { outfit: { head: random() < 0.5 ? 'tophat' : 'none' } }),
        click: () => { if (random() < 0.4) w.runtime.commands.activate(id); },
      };
      for (let k = 0; k < 6; k++) {
        for (let left = some(1, trip ? 60 : 250); left > 0; left--) {
          await w.frame(some(1, 4) * 16);
          const web = prop('orbweb'), o = prop('procession'), q = surfaces.find(q => q.id === me.anchor?.ledge.id);
          if (me.sleeping) seen.napping++;
          // (Standing, not on its way: on one of the two windows, and the lanterns beside it.)
          if (o && !o.open) {
            seen.stands++;
            assert.ok(surfaces.some(q => Math.abs(me.y - q.y) < 1 && me.x >= q.x1 - 2 && me.x <= q.x2 + 2), `${log.join()}: the fox at ${me.x}, ${me.y} on ${JSON.stringify(surfaces)}`);
            for (const l of o.lanterns) assert.ok(Math.abs(o.spot(l).x - me.x) < 25 * me.s && Math.abs(o.spot(l).y - me.y) < 1, `${log.join()}: lantern ${l.i}`);
          }
          if (me.veil && id === 'wolpertinger') { seen.ears++; assert.equal(limbs(w, me, 2, 5).length, me.outfit.head === 'none' ? 2 : 0, `${log.join()}: ears with ${me.outfit.head}`); }
          // (Every tail, ear and wing takes clicks where it was drawn: the move turns them on after the picture.)
          if (me.veil && id !== 'anansi' && !me.veil.drawn) {
            const own = me.veil, veil = me.veil = Object.assign(rig => { const layers = own(rig); veil.drawn = { layers, squares: me.lies ?? rig.px }; return layers; }, { paced: own.paced, drawn: {} });
          } else if (me.veil?.drawn?.layers && !(seen.parts++ % 5)) {
            const { layers, squares: px } = me.veil.drawn, squares = new Set(px.map(([c, r]) => `${c} ${r}`));
            for (const { limb } of layers.filter(l => l.limb)) {
              const at = places(me, limb).map(q => [(q.x - me.x) / me.s, (q.y - me.y) / me.s]), near = at.filter(([c, r]) => [-1, 0, 1].some(a => [-1, 0, 1].some(b => squares.has(`${Math.floor(c) + a} ${Math.floor(r) + b}`))));
              assert.equal(near.length, at.length, `${log.join()}: a part of ${limb.w} by ${limb.n}, turned ${limb.angle}`);
            }
          }
          if (web && !web.goes && q && me.idle === false) { seen.web++; const [l, r] = across(web, w.now); assert.ok(l >= q.x1 && r <= q.x2, `${log.join()}: the web from ${l} to ${r} on ${q.x1} to ${q.x2}`); }
          if (!me.veil) assert.equal(me.lies ?? null, null, log.join());
        }
        const what = Object.keys(does)[some(0, 6)];
        log.push(what);
        does[what]();
      }
      w.runtime.commands.activate(id);
      await w.until(() => { if (!me.idle && me.sleeping) w.runtime.commands.activate(id); return me.idle; }, 40000);
      await w.play(2500);
      assert.deepEqual([me.veil ?? null, me.lies ?? null, me.napGear ?? null, me.jump, me.rot, me.alpha, me.pose.variant ?? null, [...w.runtime.inspect.props].filter(p => p.owner === me).map(p => p.kind)],
        [null, null, null, 0, 0, 1, null, []], log.join());
    }, { seed: `${id} ${n}` });
  }
  const enough = { anansi: seen.web > 500, kitsune: seen.stands > 200 && seen.parts > 500, wolpertinger: seen.ears > 500 && seen.parts > 500 };
  assert.ok(seen.napping > 500 && enough[id], JSON.stringify(seen));
});
