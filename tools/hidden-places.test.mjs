// A place that windows in front would hide somebody at (engine/cover.js, hiddenOn) is none: nobody comes down on it, is put down there or
// goes there. Whoever is there already stays.   node --test tools/hidden-places.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { arrive, bodyAt, bodyHere, heightOf } from '../engine/companion.js';
import { hiddenOn, unseen, without } from '../engine/cover.js';
import { discoverLedges, visibleOn, planRoute, inHops } from '../engine/world.js';
import { fallDown, hopStop } from '../engine/travel.js';
import { findSpots } from '../engine/acts.js';
import { spotBeside } from '../engine/pointer-moves.js';

const FLOOR_Y = 798, CEILING = 30;
const line = (owner, y, x1 = owner.l, x2 = owner.r) => ({ id: `${owner.id}:${y}:top`, ownerId: owner.id, kind: 'edge', x1: x1 + 4, x2: x2 - 4, y, weight: 2 });
const topOf = owner => line(owner, owner.t);

async function scene(ids, { windows, lines = [], ceiling = CEILING }, job) {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), options: { gatherings: 'never', alive: false, companions: ids } });
  const { screen, step, until, runtime, input } = live, me = live.all[ids[0]];
  const show = (list, more = lines) => Object.assign(screen, { layered: true, ceiling, floor: { x1: 0, x2: 1200, y: FLOOR_Y, z: 90, weight: 0.4 },
    occluders: list, surfaces: [...list.filter(w => w.t > ceiling).map(topOf), ...more] });
  const on = (who = me) => (who.anchor && !who.moving ? who.anchor.ledge.id : null);
  const put = async (who, id, x, rest = 'stand') => {
    runtime.commands.run(who, async () => { const ledge = discoverLedges({ byHand: true }).find(l => l.id === id); arrive(who, { ledge, dx: x - ledge.geom().x1, rest }); });
    await step(12);
    assert.equal(on(who), id);
  };
  // A person takes it (so far above its feet, in its pixels), holds it so that these are at (x, y), and lets go. Where it rests then; every surface it was
  // on until then.
  const letGo = async (who, x, y, up = 4) => {
    const at = { x: who.x, y: who.y - up * who.s }, to = (px, py) => { Object.assign(at, { x: px, y: py }); input({ type: 'move', ...at, pointerId: 1, pressed: true }); };
    input({ type: 'down', ...at, pointerId: 1, button: 0 });
    to(at.x + 20, at.y + 20);
    assert.ok(await until(() => who.held, 60), 'in the hand');
    await step(4);
    for (let n = 0; n < 4; n++) { to(at.x + x - who.x, at.y + y - who.y); await step(8); }
    assert.ok(Math.abs(who.y - y) < 0.5 && Math.abs(who.x - x) < 0.5, `its feet are at ${who.x}, ${who.y}`);
    input({ type: 'up', ...at, pointerId: 1 });
    const was = new Set();
    assert.ok(await until(() => { if (on(who)) was.add(on(who)); return !who.held && on(who) && who.idle; }, 1500), 'it comes to rest');
    await step(60);
    if (on(who)) was.add(on(who));
    return { on: on(who), was: [...was] };
  };
  try {
    show(windows);
    await step(3);
    await job({ ...live, me, show, put, letGo, on });
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}
test('a short route needs enough room on the middle ledge', () => {
  const lines = [500, 450, 400].map(y => line({ id: 'app' }, y, 100, 800));
  return scene(['clawd'], { windows: [], lines }, async ({ me }) => {
    const [from, , to] = discoverLedges();
    for (const room of [200, 1]) {
      lines[1].room = room;
      const route = planRoute(from, to, 5, 3, hopStop(me));
      assert.equal(route?.length ?? 0, room === 1 ? 0 : 2);
      assert.equal(inHops(from, [to], 5, 3, hopStop(me)).has(to.id), room !== 1);
    }
  });
});

// How much of its body shows where it is, 0 to 1.
const showing = (who, windows) => {
  const area = q => (q.r - q.l) * (q.b - q.t), body = bodyHere(who), z = windows.find(w => w.id === who.anchor.ledge.ownerId)?.z ?? Infinity;
  return without(body, windows.filter(w => w.z > z)).reduce((sum, q) => sum + area(q), 0) / area(body);
};

// A browser in full screen: the strip of its tabs, in front, its toolbar, one behind both, and its page, with an edge in that.
const TABS = { id: 'tabs', z: 4, l: 0, t: 30, r: 1200, b: 80 }, TOOLS = { id: 'tools', z: 3, l: 0, t: 80, r: 1200, b: 130 };
const BOTH = { id: 'both', z: 2, l: 0, t: 30, r: 1200, b: 170 }, PAGE = { id: 'page', z: 1, l: 0, t: 130, r: 1200, b: 800 };
const BROWSER = { windows: [TABS, TOOLS, BOTH, PAGE], lines: [line(PAGE, 500, 200, 1000)] };

// (Two that are short enough for the room between the toolbar's top and the menu bar, and one that isn't.)
for (const id of ['clawd', 'byte', 'dino']) {
  test(`${id}, let go near the top of a browser in full screen, comes down where it can be seen`, () => scene([id], BROWSER, async ({ me, put, letGo }) => {
    const tall = me.y - bodyAt(me, me.x, me.y).t;
    // From above the toolbar's top, at it exactly, within a few pixels of it, and with it across the body.
    for (const y of [CEILING + 10, 70, 78, 80, 82, 80 + Math.round(tall / 2)]) {
      await put(me, 'page:500:top', 600);
      const { on, was } = await letGo(me, 600, y);
      assert.deepEqual([on, was], ['page:500:top', ['page:500:top']], `with its feet at ${y}`);
      assert.equal(showing(me, BROWSER.windows), 1);
    }
  }));
}

// (Dino falls without a parachute from there, so what it falls onto is looked for anew in its first frame.)
for (const id of ['clawd', 'dino']) test(`${id}, let go near the end of a place, isn't moved in from there to where it can't be seen`, () => {
  // A window in front that hides all of the lower one's top but its left end.
  const OWN = { id: 'own', z: 1, l: 400, t: 400, r: 1100, b: 700 }, FRONT = { id: 'front', z: 2, l: 0, t: 200, r: 1200, b: 500 };
  return scene([id], { windows: [OWN] }, async ({ me, show, put, letGo, step }) => {
    const { l, r } = bodyAt(me, 600, 400), wide = r - l;
    for (const y of [380, 399, 400, 401]) {
      show([OWN]); await step(2); await put(me, 'floor', 200);
      const windows = [{ ...FRONT, l: OWN.l + 4 + wide / 3 }, OWN];
      show(windows);
      await letGo(me, OWN.l + 6, y);
      assert.ok(showing(me, windows) >= 0.5, `let go at ${y}: ${showing(me, windows)} of it shows on ${me.anchor.ledge.id}`);
    }
  });
});

test('nor does one that falls there by itself come down on it', () => scene(['clawd'], BROWSER, async ({ me, runtime, until, step, on }) => {
  for (const y of [60, 80]) {
    // (From the air, not from a place.)
    runtime.commands.run(me, async g => { Object.assign(me, { x: 600, y: y - 20, anchor: null }); await fallDown(g); });
    await step(2);
    assert.ok(await until(() => on() && me.idle, 1500));
    assert.equal(on(), 'page:500:top');
  }
}));

test('half of its body is the measure, by its real height', () => {
  const OWN = { id: 'own', z: 1, l: 100, t: 400, r: 1100, b: 700 };
  return scene(['bit', 'dino'], { windows: [OWN] }, async ({ all, show, put, letGo, step }) => {
    for (const me of [all.bit, all.dino]) {
      const { t, b } = bodyAt(me, 600, 400), tall = b - t;
      // A strip in front that hides its upper part down to `share` of it.
      const strip = share => ({ id: 'strip', z: 2, l: 0, t: t - 40, r: 1200, b: t + share * tall });
      for (const [share, takes] of [[0.4, true], [0.49, true], [0.51, false], [0.9, false]]) {
        show([OWN]); await step(2); await put(me, 'own:400:top', 600);
        const own = discoverLedges().find(l => l.id === 'own:400:top');
        await put(me, 'own:400:top', 300);
        show([strip(share), OWN]);
        const { on } = await letGo(me, 600, 398);
        assert.equal(on, takes ? 'own:400:top' : 'floor', `${me.design.id}, ${share} of it hidden`);
        assert.equal(hiddenOn(me, own, 600), !takes && on !== own.id);
      }
    }
  });
});

test('nobody goes there on their own, however tall they are', () => {
  const OWN = { id: 'own', z: 1, l: 100, t: 400, r: 1100, b: 700 };
  return scene(['bit', 'dino', 'snowman', 'clawd'], { windows: [OWN] }, async ({ all, show, step }) => {
    let only = 0;
    for (const me of Object.values(all)) {
      const { t, b } = bodyAt(me, 600, 400), own = discoverLedges().find(l => l.id === 'own:400:top');
      show([OWN]); await step(2);
      const goes = () => Array.from({ length: 12 }, () => findSpots(me)).flat().some(c => c.spot.ledge === own);
      assert.ok(goes(), 'with nothing in front');
      show([{ id: 'strip', z: 2, l: 0, t: t - 40, r: 1200, b: t + 0.55 * (b - t) }, OWN]); await step(2);
      assert.equal(goes(), false, me.design.id);
      // Nor to play with the pointer, which rests over that place.
      assert.equal(spotBeside(me, { x: 600, y: 390 }), null, `${me.design.id}, to the pointer`);
      only += visibleOn(own, 600, 400, me.s);
    }
    assert.ok(only > 0, 'one of them is so tall that only its real height tells');
  });
});

test('who gets covered where it is stays there, also when it lands on it again from a little hop', () => {
  const OWN = { id: 'own', z: 1, l: 100, t: 400, r: 1100, b: 700 }, tall = me => 400 - bodyAt(me, 600, 400).t;
  return scene(['bit'], { windows: [OWN] }, async ({ me, show, put, letGo, step, until, runtime, on }) => {
    await put(me, 'own:400:top', 600);
    // All of it; and most of it, but not its feet.
    for (const b of [600, 400 - 0.2 * tall(me)]) {
      show([{ id: 'strip', z: 2, l: 0, t: 200, r: 1200, b }, OWN]); await step(120);
      assert.equal(on(), 'own:400:top');
      assert.equal(unseen(me), b === 600);
    }
    // Something else begins for it while it is up in a hop.
    runtime.commands.run(me, async g => { me.anchor = null; me.y -= 12; await fallDown(g); });
    await step(2);
    assert.ok(await until(() => on() && me.idle, 600));
    assert.equal(on(), 'own:400:top');
    // Taken up and let go there it isn't the same: a person puts nobody where most of it is hidden.
    assert.equal((await letGo(me, 640, 400, 1)).on, 'floor');
  });
});

test('hand placement can ignore ordinary room but must clear the camera', () => {
  const app = { id: 'app', z: 1, l: 0, t: 200, r: 1200, b: 790 };
  const edge = { ...line(app, 500, 300, 900), room: 0, byHand: true };
  return scene(['clawd'], { windows: [app], lines: [edge] }, async ({ me, screen, put, letGo }) => {
    screen.byHand = true;
    for (const fits of [false, true]) {
      await put(me, 'app:200:top', 300);
      edge.clearance = heightOf(me) - (fits ? 0 : 1);
      assert.equal((await letGo(me, 600, 500)).on, fits ? edge.id : 'floor');
    }
  });
});

test('a small window over its own app, and an edge in that app', () => {
  // The way tools lie over a drawing program; the edge is one that only a person puts somebody on.
  const APP = { id: 'app', z: 1, l: 0, t: 200, r: 1200, b: 790 }, TOOL = { id: 'tool', z: 2, l: 500, t: 420, r: 700, b: 520 };
  const edge = { ...line(APP, 500, 100, 1100), byHand: true };
  return scene(['bit'], { windows: [TOOL, APP], lines: [edge] }, async ({ me, screen, step, put, letGo, on }) => {
    screen.byHand = true;
    await step(2);
    await put(me, 'app:200:top', 300);
    assert.equal((await letGo(me, 300, 495)).on, edge.id, 'beside it');
    await put(me, 'app:200:top', 300);
    assert.equal((await letGo(me, 600, 500)).on, 'floor', 'behind it: past it to what shows');
    await put(me, 'app:200:top', 300);
    assert.equal((await letGo(me, 600, 410)).on, 'tool:420:top', 'above it: on it');
    assert.equal(on(), 'tool:420:top');
  });
});
