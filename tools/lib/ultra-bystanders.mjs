import assert from 'node:assert/strict';
import { live, designs, ids } from './live.mjs';
import { duelOn } from '../../engine/duel.js';
import { testDesign } from '../skin/test-design.mjs';

const { duel, watch } = await import('../../engine/fights.js');
const { ability, ultrasOf } = await import('../../engine/abilities.js');

// Whoever has an ultra (one made from a player skin too), and every ultra there is: { id: whose, name: which of its }.
// (Its giant comes against another one of those only.)
const skin = testDesign('gardener'), rival = testDesign('keeper');
Object.assign(designs, { [skin.id]: skin, [rival.id]: rival });
export const attacks = [...ids.filter(id => designs[id].fight?.ultra), skin.id];
export const ultras = attacks.flatMap(id => ultrasOf(designs[id]).map(name => ({ id, name })));
export const FRAME = 16;
const WINDOW = { id: 'shelf', kind: 'edge', x1: 80, x2: 1520, y: 460 };

export const bodyHeight = me => (me.shape.bh + me.shape.leg) * me.s;
export const feet = me => me.y - me.jump + me.bob;

// How far each of them goes from one drawn frame to the next, where it is seen: far(me, pixels). In the person's hand, out of sight and in
// its first frame there it doesn't count.
export function steps(world, cast, far) {
  const last = new Map();
  const look = () => {
    for (const me of cast) {
      const at = me.alpha > .5 && !me.held && world.runtime.inspect.cast.includes(me) ? [me.x, feet(me)] : null, was = last.get(me);
      last.set(me, at);                      // (first: far() may throw)
      if (at && was) far(me, Math.hypot(at[0] - was[0], at[1] - was[1]));
    }
  };
  look();
  return world.runtime.on('drawn', look);
}

// Keep the cast and the random stream identical when replaying a cut. (name: which of its ultras, its first one if not said.)
// all: false when the attack is aimed at the opponent only. aims: how many it is aimed at in the end. screen: another size ([width, height]).
export async function scene(id, play, { defect, ultra, prepare, during, shelfId, all = true, aims = all ? 3 : 1, name = ultrasOf(designs[id])[0], screen: [width, height] = [1600, 900] } = {}) {
  const [foe, shelf, floor] = [id === skin.id ? rival.id : 'bit', shelfId ?? 'duck', shelfId === 'byte' ? 'duck' : 'byte', 'chrome'].filter(other => other !== id);
  const at = x => x * width / 1600;
  const world = await live([id, foe, shelf, floor], {
    surfaces: [{ ...WINDOW, x1: at(WINDOW.x1), x2: at(WINDOW.x2), y: WINDOW.y * height / 900 }], width, height, seed: `bystanders:${id}`, options: { gatherings: 'never' },
  });
  const { runtime } = world, [A, B, C, E] = [id, foe, shelf, floor].map(world.me);
  let regions = [], D, allTargets = false;
  const random = Math.random, move = ability(name), original = move?.ultra, barred = move?.barred;
  runtime.on('hitRegions', list => { regions = list; });
  try {
    assert.ok([A, B, C, E].every(me => runtime.inspect.cast.includes(me)), 'all four companions are on screen');
    world.place(id, 'floor', at(450));
    world.place(foe, 'floor', at(810));
    world.place(shelf, WINDOW.id, at(1120));
    world.place(floor, 'floor', at(1400));
    await world.until(() => [A, B, C, E].every(me => me.idle));
    prepare?.({ world, runtime, A, B, C, E });
    const own = new Map([A, B, C, E].map(me => [me, {
      s: me.s, tint: me.tint ?? null, color: me.look.color, form: me.pose.form ?? null,
      main: me.look.color('@main', 0, 0, 0),
      front: { ...me.shapes.normal }, side: { ...me.shapes.side },
    }]));
    assert.equal(C.anchor?.ledge.id, WINDOW.id);
    assert.equal(E.anchor?.ledge.id, 'floor');
    const floorY = E.anchor.ledge.geom().y;
    assert.equal(typeof original, 'function', 'design has a playable ultra');
    // (Of two giants the one that wins is let loose, and that is drawn: here it is A's.)
    if (id === skin.id) move.barred = () => false;
    if (ultra) move.ultra = ultra;
    else if (defect) {
      // Copy the registered move into a test wrapper and leave one cleanup mistake
      // behind on the window spectator as the interrupted move unwinds.
      move.ultra = async (...args) => {
        try { return await original(...args); }
        finally { defect(C); }
      };
    }

    // The last stand starts after the bow. Watch with real runtime run tokens
    // while unrelated autonomous actions are disabled.
    Math.random = () => {
      if (!D?.ultra && D?.f.get(A).doing === 'last stand' && !allTargets) {
        allTargets = true;
        return all ? 0 : .99; // unleash's one-in-three choice
      }
      return random();
    };
    // (A god ends it with its own as the time is up. Anybody else does so by itself once it has next to nothing left.)
    const timeUp = () => { if (D.favor?.god) D.endAt = world.now; };
    runtime.commands.runPair(A, B, (gA, gB) => {
      const done = duel(gA, gB, { shown: true, hits: [1, 9], beds: false, plan: { big: true, together: false } });
      D = duelOn();
      Object.assign(D.f.get(A), { stands: !during, ultra: name });
      if (during) for (const f of D.f.values()) f.calm = true;
      for (const me of [C, E]) runtime.commands.run(me, g => watch(g, D));
      return done;
    });
    if (during) {
      await world.until(() => D?.endAt < Infinity);
      await during({ world, D, A, B, C, E });
      const f = D.f.get(A);
      f.stands = true;
      if (f.act) f.act.cut = true;
    } else await world.until(() => D?.endAt < Infinity || D?.ultra);
    timeUp();
    await world.until(() => D?.ultra, 5000);
    await world.until(() => D.ultra.targets.length === aims, 550);
    Math.random = random;
    const began = world.now;
    assert.ok(D.ultra.on && D.ultra.by === A && allTargets, 'last stand began');
    if (aims === 3) assert.deepEqual(D.ultra.targets.map(me => me.design.id).sort(), [foe, shelf, floor].sort(), 'all three targets');
    return await play({ world, runtime, A, B, C, E, D, own, at: began, floorY, regions: () => regions });
  } finally {
    if ((defect || ultra) && original) move.ultra = original;
    if (id === skin.id) move.barred = barred;
    await world.close();
  }
}

function appearance(me) {
  const { anchor, shape } = me;
  return [me.alpha, me.sink, me.tint, anchor?.ledge.id, anchor?.rest, anchor?.dx, me.s, shape.bw, shape.bh, shape.leg];
}

export async function trace(id, name) {
  return scene(id, async ({ world, D, at, B, C, E }) => {
    const cast = [D.ultra.by, B, C, E];
    let before = cast.map(appearance);
    const changes = [];
    while (D.ultra.on && world.now - at < 30000) {
      await world.frame();
      const after = cast.map(appearance);
      if (D.ultra.on) {
        const weight = after.reduce((sum, state, i) => sum + state.reduce(
          (n, value, j) => n + (value !== before[i][j] ? (j < 3 ? 3 : j === 5 ? 1 : 2) : 0), 0), 0);
        if (weight) changes.push({ frame: (world.now - at) / FRAME, weight });
      }
      before = after;
    }
    assert.ok(!D.ultra.on, 'uninterrupted attack ended within 30 seconds');
    assert.equal(world.errors.length, 0, world.errors.map(String).join(', '));
    const frames = (world.now - at) / FRAME;
    assert.ok(frames >= 24, `attack has ${frames} frames for 24 cuts`);
    // Six consecutive pairs near transitions in separate stretches of the attack.
    // Fill the other twelve slots by splitting the widest gaps.
    const moments = new Set([0, frames - 1]);
    for (let part = 0; part < 6; part++) {
      const candidates = changes.filter(({ frame }) =>
        Math.floor(frame * 6 / frames) === part && !moments.has(frame - 1) && !moments.has(frame));
      const change = candidates.sort((a, b) => b.weight - a.weight)[0];
      if (change) { moments.add(change.frame - 1); moments.add(change.frame); }
    }
    while (moments.size < 24) {
      const sorted = [...moments].sort((a, b) => a - b);
      let widest = 0, middle;
      for (let i = 1; i < sorted.length; i++) {
        const gap = sorted[i] - sorted[i - 1];
        if (gap > widest) { widest = gap; middle = sorted[i - 1] + Math.floor(gap / 2); }
      }
      moments.add(middle);
    }
    return { span: frames * FRAME, moments: [...moments].sort((a, b) => a - b).map(frame => frame * FRAME) };
  }, { name });
}
