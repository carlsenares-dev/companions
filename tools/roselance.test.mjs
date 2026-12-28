import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { steps } from './lib/ultra-bystanders.mjs';
import { ability, loadAbilities } from '../engine/abilities.js';
import { duelOn, bigAttack } from '../engine/duel.js';
import { togetherOnce } from '../engine/fights.js';
import { togetherOf } from '../engine/fight-help.js';
import { wait, env, startRun } from '../engine/core.js';
import { props } from '../engine/stage.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { drawCompanion, handPoint } from '../engine/companion.js';
import { fireOf } from '../engine/abilities/fire.js';
import { overlap } from './fights/squares.mjs';
import { OUTFITS } from '../engine/outfits.js';

const pair = ['aphrodite', 'ares'];
const screens = [[760, 480, 3], [1920, 1080, 4], [2560, 1440, 5]];
const scene = () => [...props].find(o => o.kind === 'roselance');
await loadAbilities(designs);
const move = ability('roselance').together;

async function stage({ screen = screens[0], opponents = ['bit'], reverse = false, window = false, at }, run) {
  const [width, height, size] = screen, ids = [...pair, ...opponents];
  const ledge = { id: 'shelf', kind: 'edge', x1: width / 2 - 62 * size, x2: width / 2 + 62 * size, y: height * .38 };
  const world = await live(ids, { width, height, size, surfaces: [ledge], layered: true,
    floor: { y: height - 46 }, options: { gatherings: 'never' } });
  try {
    world.screen.attacksInFront = true;
    const [p, a, ...targets] = ids.map(world.me);
    // On the window he comes from beyond the opponent, as in a duel. (`at`: other places, seen from the middle.)
    const spots = at || window ? (at ?? [-38, 44, 2]).map(x => width / 2 + x * size) : [.31 * width, .15 * width, width - 15];
    ids.forEach((id, i) => {
      const x = spots[i] ?? (i - 2) * width / opponents.length;
      world.place(id, window ? ledge.id : 'floor', reverse ? width - x : x);
    });
    await world.play(96);
    await run(world, p, a, targets);
    assert.deepEqual(world.errors.map(String), []);
    assert.ok(!scene(), 'the spear leaves the stage');
  } finally { await world.close(); }
}

function inspectPicture(ctx) {
  const ink = new Set();
  let painting = false, squares = 0, top, depth = 0, peak = 0, darkest = 0;
  for (const method of ['save', 'restore', 'scale', 'rotate', 'translate', 'fillRect', 'drawImage']) {
    const draw = ctx[method];
    ctx[method] = function (...args) {
      if (painting === 'front') {
        assert.ok(args.slice(method === 'drawImage' ? 1 : 0).every(Number.isFinite), method);
        if (method === 'save') depth++;
        if (method === 'restore') depth--;
        if (method === 'fillRect') { squares++; ink.add(ctx.fillStyle); }
        if (method === 'translate' && depth === 1) top = Math.min(top, args[1]);
      } else if (painting === 'sky' && method === 'fillRect' && args[2] >= env.W) {
        darkest = Math.max(darkest, ctx.globalAlpha);
      }
      return draw.apply(this, args);
    };
  }
  return {
    ink,
    watch() {
      const prop = scene(), draw = prop.drawFront, sky = prop.draw;
      prop.draw = () => {
        painting = 'sky';
        try { sky(); } finally { painting = false; }
      };
      prop.drawFront = now => {
        painting = 'front';
        squares = depth = 0;
        top = Infinity;
        try { draw(now); } finally { painting = false; }
        assert.equal(depth, 0);
        peak = Math.max(peak, squares);
      };
    },
    get top() { return top; },
    get peak() { return peak; },
    get darkest() { return darkest; },
  };
}

async function throwOnce(options) {
  return stage(options, async (world, p, a, targets) => {
    assert.equal(togetherOf(a, p).owner, p);
    const hits = [], claims = [], seen = inspectPicture(env.ctx), [foe] = targets;
    let claimedAtHit, failure;
    const strike = o => {
      if (o === foe) claimedAtHit = [...claims];
      hits.push([o.design.id, scene().t]);
      return true;
    };
    strike.claim = o => claims.push(o.design.id);
    let done = false;
    // Reserve the targets too, as the duel does. An idle companion at the
    // very edge can otherwise start a new run to get back into sight.
    world.runtime.commands.runGroup([p, a, ...targets], async ([g, friend]) => {
      try {
        await move.play(g, friend, targets, strike);
      } catch (e) { failure = e; } finally { done = true; }
    });
    await world.until(scene, 2000);
    assert.equal(scene().owner, p);
    assert.equal(scene().aboveFloor, true);
    seen.watch();
    const start = world.now, dir = Math.sign(foe.x - p.x), floor = a.y, ground = foe.y;
    let leap = false, met = false, high = false, close = false, thrown = false;
    while (!done && world.now - start < 8100) {
      await world.frame(32);
      const t = scene()?.t;
      if (t < 500 && floor - a.y > 9 * a.s && !a.jump) leap = true;
      if (t > 1300 && t < 2100 && (a.x - p.x) * dir > 0 && a.face === -dir && p.face === dir) met = true;
      if (t > 3000 && t < 4300 && seen.top < a.y * .45) high = true;
      if (t > 4650 && a.face === -dir && p.face === dir) close = true;
      if (t > 4600 && ground - foe.y > 8 * foe.s && !foe.jump && Math.abs(foe.rot) > 2) thrown = true;
    }
    if (failure) throw failure;
    assert.deepEqual(world.errors.map(String), []);
    assert.ok(done && world.now - start >= 5000 && world.now - start <= 8000,
      JSON.stringify({ options, done, elapsed: world.now - start, hits }));
    assert.ok(leap && met && high && close, JSON.stringify({ leap, met, high, close }));
    assert.ok(thrown && move.thrown, 'the blow itself throws the opponent once');
    assert.deepEqual(claimedAtHit, [foe.design.id]);
    assert.deepEqual(claims, [foe.design.id]);
    assert.ok(seen.peak > 270 && seen.peak < 1500, 'wings and blade fit a frame');
    assert.ok(seen.darkest > 0 && seen.darkest <= 1 / 3, 'the desktop stays readable at dusk');
    assert.deepEqual(hits.map(([id]) => id), targets.map(o => o.design.id));
    assert.ok(hits.every(([, t]) => t >= 4600 && t < 4640), 'one pass at the end of the dive');
  });
}

test('the shield, kiss, flight and single hit work either way, close and at the edge', async () => {
  for (const screen of screens) for (const reverse of [false, true]) {
    await throwOnce({ screen, reverse });
    await throwOnce({ screen, reverse, window: true, opponents: ['zeus'] });
    await throwOnce({ screen, reverse, opponents: ['byte', 'bit', 'duck', 'terminal', 'clawd', 'cat', 'chrome', 'snail'] });
  }
});

test('both outfits contribute their colors to the flight', async () => {
  const colors = new Set();
  for (const id of pair) for (const skin of skinsFor(designs[id])) {
    await stage({}, async (world, p, a, targets) => {
      const wearer = id === 'ares' ? a : p;
      wearer.look = lookFor(wearer.design, skin);
      const seen = inspectPicture(env.ctx);
      let done = false;
      world.runtime.commands.runPair(p, a, async (g, friend) => {
        try { await move.play(g, friend, targets, () => true); } finally { done = true; }
      });
      await world.until(scene, 2000);
      seen.watch();
      await world.play(3200, 80);
      seen.ink.clear();
      await world.play(800, 80);
      colors.add([...seen.ink].sort().join());
      await world.until(() => done, 3000);
    });
  }
  assert.ok(colors.size >= 6, 'the fire and feathers change with the outfits');
});

test('the point reaches every opponent at the screen edge in every outfit', async t => {
  const foes = Object.keys(designs).filter(id => !pair.includes(id));
  const clothes = Object.keys(OUTFITS.head).flatMap(head => Object.keys(OUTFITS.body).map(body => ({ head, body })));
  let checked = 0;
  for (const [i, id] of foes.entries()) await stage({ opponents: [id], reverse: i % 2 }, async (world, p, a, [foe]) => {
    let done = false;
    world.runtime.commands.runPair(p, a, async (g, friend) => {
      try { await move.play(g, friend, [foe], () => true); } finally { done = true; }
    });
    await world.until(scene, 2000);
    await world.frame(2900 - scene().t);
    await world.frame(4599 - scene().t);
    // The first translation of the flying spear puts its tip on the canvas.
    const { ctx } = env, translate = ctx.translate;
    let tip;
    ctx.translate = (x, y) => { tip ??= { x, y }; translate.call(ctx, x, y); };
    try { scene().drawFront(world.now); } finally { ctx.translate = translate; }
    const { look, outfit } = foe;
    const check = () => {
      drawCompanion(foe, world.now);
      const { l, r, t, b } = foe.bbox;
      assert.ok(tip.x >= l && tip.x <= r && tip.y >= t && tip.y <= b,
        JSON.stringify({ id, tip, box: foe.bbox, outfit: foe.outfit, skin: foe.look.key }));
      checked++;
    };
    for (const wear of clothes) { foe.outfit = wear; check(); }
    foe.outfit = outfit;
    for (const skin of skinsFor(foe.design)) { foe.look = lookFor(foe.design, skin); check(); }
    foe.look = look;
    await world.frame(700);
    await world.until(() => done, 1000);
  });
  t.diagnostic(`${foes.length} opponents, ${checked} looks`);
});

test('only an accepted blow showers a spectator, and only in the same run', async () => {
  for (const accept of [false, true]) await stage({ opponents: ['bit', 'duck'] }, async (world, p, a, [foe, watcher]) => {
    let done = false;
    world.runtime.commands.runPair(p, a, async (g, friend) => {
      try { await move.play(g, friend, [foe, watcher], o => o === watcher && accept); }
      finally { done = true; }
    });
    await world.until(scene, 2000);
    await world.play(4750, 50);
    const count = () => {
      let n = 0;
      const { ctx } = env, translate = ctx.translate;
      ctx.translate = (x, y) => { if (Math.abs(x - watcher.x) <= 15 * watcher.s) n++; translate.call(ctx, x, y); };
      try { scene().draw(); } finally { ctx.translate = translate; }
      return n;
    };
    assert.equal(count() > 0, accept);
    startRun(watcher);
    assert.equal(count(), 0, 'no more petals on the new run');
    await world.until(() => done, 2000);
  });
});

// The two and an opponent, as far as that goes without a duel. each(t) after every frame.
async function thrown(world, p, a, foe, each) {
  let done = false;
  world.runtime.commands.runGroup([p, a, foe], async ([g, friend]) => {
    try { await move.play(g, friend, [foe], () => true); } finally { done = true; }
  });
  await world.until(scene, 2000);
  while (!done) {
    await world.frame();
    if (scene()) each(scene().t);
  }
}

test('one who stands in front of her already stays there and she comes up behind him', async () => {
  for (const reverse of [false, true]) for (const gap of [12, 40]) {
    await stage({ screen: screens[1], reverse, at: [-60, gap - 60, 60] }, async (world, p, a, [foe]) => {
      const x = a.x, dir = Math.sign(foe.x - p.x);
      let looked = 0;
      await thrown(world, p, a, foe, t => {
        if (t < 1100 || t > 3500) return;
        looked++;
        assert.ok(Math.abs(a.x - x) < 2, 'he keeps his place');
        const behind = (a.x - p.x) * dir / a.s;
        assert.ok(behind > 25 && behind < 27, `she is ${behind.toFixed(1)} of his pixels behind him`);
      });
      assert.ok(looked > 50);
    });
  }
});

test('the opponent lunges at her with a shot of its own colors, and only then is it in awe', async () => {
  for (const id of ['bit', 'zeus', 'cthulhu']) for (const reverse of [false, true]) {
    await stage({ screen: screens[1], opponents: [id], reverse, at: [-38, 44, 2] }, async (world, p, a, [foe]) => {
      const seen = inspectPicture(env.ctx), dir = Math.sign(foe.x - p.x), x = foe.x;
      const own = ['@~main', '@main', '@+main'].map(tag => foe.look.color(tag, 0, 0, world.now)), his = fireOf(a);
      let watched = false, back = 0, lunge = 0, raised = 0, awe = 0;
      await duelAt(world, p, a, foe, undefined, undefined, undefined, t => {
        if (!watched) { watched = true; seen.watch(); }
        const up = foe.pose.armL === 'up' && foe.pose.armR === 'up';
        if (t < 600) { back = Math.max(back, (foe.x - x) * dir); lunge = Math.max(lunge, (x - foe.x) * dir); if (t > 16 && up) raised++; }
        if (t > 1700 && t < 4500 && up) awe++;
        if (t > 340 && t < 600) {
          for (const color of own) assert.ok(seen.ink.has(color), `${id}: ${color} at ${t}`);
          assert.ok(his.every(color => own.includes(color) || !seen.ink.has(color)), 'none of his fire');
        }
        seen.ink.clear();
      });
      assert.ok(back > foe.s && lunge > 3 * foe.s, JSON.stringify({ id, back, lunge }));
      assert.equal(raised, 0, 'no trembling with its arms up while it attacks');
      assert.ok(awe > 150);
    });
  }
});

test('the spear flies back into his hand, and the two walk apart instead of sliding', async () => {
  for (const at of [[-38, 44, 2], [-86, -4, -46]]) for (const reverse of [false, true]) {
    await stage({ screen: screens[0], reverse, at }, async (world, p, a, [foe]) => {
      const { ctx } = env, { translate, drawImage } = ctx;
      let last, spears = [], ended, walked = 0, caught = 0, slid = 0, looks;
      ctx.translate = function (x, y) { last = { x, y }; translate.call(this, x, y); };
      ctx.drawImage = function (...args) { spears.push(last); drawImage.apply(this, args); };
      try {
        await duelAt(world, p, a, foe, undefined, undefined, undefined, t => {
          if (t > 4670 && t < 5260) {
            assert.equal(a.pose.grip, 'none');
            spears = [];
            scene().drawFront(world.now);
            assert.equal(spears.length, 1, `his spear in the air at ${t}`);
            const hand = handPoint(a, 'R'), q = spears[0], far = Math.hypot(q.x - hand.x, q.y - hand.y);
            if (t < 4700) assert.ok(far > 20 * a.s, 'it starts where it struck');
            if (t > 5250) assert.ok(far < 3 * a.s, `${far} px from his hand`);
          }
          if (t > 5290) { assert.equal(a.pose.grip, 'spear'); caught++; }
          if ([p, a].some(o => o.pose.legs === 'walk')) walked++;
          ended = [p.x, a.x];
          looks = [p, a].map(o => o.face * Math.sign(foe.x - p.x));
        }, () => { slid = Math.max(slid, Math.abs(p.x - ended[0]), Math.abs(a.x - ended[1])); });
      } finally { Object.assign(ctx, { translate, drawImage }); }
      assert.ok(caught > 5 && walked > 20, JSON.stringify({ caught, walked }));
      assert.ok(slid <= 2 * a.s, `${slid} px without a step`);
      assert.deepEqual(looks, [1, -1], 'they look at each other');
    });
  }
});

test('he leaps over any opponent, not through it', async () => {
  for (const [i, id] of ['bit', 'zeus', 'cthulhu', 'cerberus', 'nessie', 'octopus'].entries()) {
    await stage({ screen: screens[1], opponents: [id], reverse: i % 2, at: [-38, 52, 2] }, async (world, p, a, [foe]) => {
      const far = (foe.x - p.x) * (a.x - p.x) > 0 && Math.abs(a.x - p.x) > Math.abs(foe.x - p.x);
      assert.ok(far, 'he comes from beyond it');
      let over = 0;
      await duelAt(world, p, a, foe, undefined, undefined, undefined, t => {
        if (t > 700) return;
        if (Math.abs(a.x - foe.x) < 6 * a.s) over++;
        const { n } = overlap(a, foe, world.now);
        assert.ok(n <= 6, `${id}: ${n} squares in common at ${t}`);
      });
      assert.ok(over > 2, 'right over it');
    });
  }
});

test('in a rescue one leap after his first blow brings him in front of her', async () => {
  let rescues = 0;
  for (const seed of [1, 3, 4, 5]) for (const side of [1, -1]) {
    const ids = ['bit', ...pair], world = await live(ids, { seed: 'm' + seed, surfaces: [], storage: new Map([['gods.wins', '0']]), options: { gatherings: 'never' } });
    try {
      const [foe, p, a] = ids.map(world.me);
      [95, -95, -330].forEach((x, i) => world.place(ids[i], 'floor', 800 + side * x));
      await world.play(250);
      world.runtime.commands.startDuel(foe, p);
      await world.until(duelOn, 3000);
      const D = duelOn();
      await world.until(() => Number.isFinite(D.endAt), 6000);
      D.f.get(p).hp = 1;
      D.f.get(foe).hp = 2;
      for (const f of D.f.values()) f.stands = false;
      let leaps = 0, air = false, began = false;
      await world.until(() => {
        if (D.help?.hit && (!began || scene()?.t < 900)) {
          const floor = foe.anchor?.ledge.geom()?.y ?? p.y, up = floor - a.y + a.jump > 14 * a.s;
          if (up && !air) leaps++;
          air = up;
        }
        if (scene() && !began) {
          began = true;
          assert.ok((a.x - foe.x) * (p.x - foe.x) < 0, 'it begins with him beyond the opponent');
        }
        return D.result;
      }, 60000);
      if (began) { rescues++; assert.equal(leaps, 1, `${seed} ${side}`); }
    } finally { await world.close(); }
  }
  assert.ok(rescues >= 6, `${rescues} rescues`);
});

// Use the actual duel tokens. The attack and its net share responsibility for
// stopping it, letting go of the pose, and returning everyone to their feet.
// each(t): after every frame of the full throw, and after() for a while once it's over.
async function duelAt(world, p, a, foe, cut, who, how = 'remove', each = () => {}, after = () => {}) {
  let complete = false, ended, tumble = false, second = false, over;
  const { commands } = world.runtime;
  commands.run(a, async friend => {
    commands.runPair(p, foe, async (g, opponent) => {
      try { ended = await togetherOnce(g, friend, opponent); } finally { complete = true; }
    });
    while (!complete) await wait(16, friend);
  });
  await world.until(scene, 4000);
  const D = duelOn();
  assert.ok([p, a, foe].every(me => bigAttack().includes(me)));
  const faults = [];
  if (who) {
    if (how === 'remove') {
      if (cut) await world.frame(cut);
      assert.ok(scene());
      world.runtime.setOnScreen(who, false);
    } else {
      // Draw the last two frames at normal speed. The duel remembers the
      // last one it drew, which can be a tick behind the move.
      if (cut > 32) await world.frame(cut - 32);
      await world.play(32);
      assert.ok(scene());
      const me = world.me(who);
      const watch = cast => steps(world, cast, (o, px) => {
        if (px > 20) faults.push(`${how} ${who} at ${cut}: ${o.design.id} moved ${px} px`);
      });
      watch([p, a, foe].filter(o => how !== 'hand' || o !== me));
      if (how === 'hand') {
        const release = world.pickUp(who);
        await world.play(300);
        assert.ok(me.held, who);
        release();
        await world.frame();
        watch([me]);
      } else if (how === 'click') {
        const { l, r, t, b } = me.bbox;
        const at = { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 };
        assert.equal(world.send({ type: 'down', ...at }), who);
        world.send({ type: 'up', ...at });
      } else commands.run(me, async () => {});
    }
  }
  while (!complete) {
    await world.frame();
    if (scene()) {
      tumble ||= Math.abs(foe.rot) > 2;
      each(scene().t);
      over = world.now;
    } else {
      second ||= Math.abs(foe.rot) > 2;
      if (over && world.now - over < 320) after();
    }
    if (world.errors.length) throw world.errors[0];
    assert.ok(world.now < 120000, 'the three runs finish');
  }
  if (!who) {
    assert.ok(ended && tumble && !second && !D.bowed, 'the spear knocks a god over once');
    assert.deepEqual([...D.ultra.struck], [foe]);
  }
  await world.until(() => world.runtime.inspect.cast.every(me => me.idle), 5000);
  assert.deepEqual(faults, []);
  for (const me of world.runtime.inspect.cast) {
    assert.equal(me.alpha, 1);
    const label = `${who || 'full throw'} at ${cut ?? 'end'}: ${me.design.id}`;
    assert.deepEqual([me.rot, me.jump, !!me.tint, me.sink], [0, 0, false, 0], label);
    assert.ok(me.anchor && !me.moving, label);
  }
}

test('the pair knocks Zeus out on a narrow window', async () => {
  for (const reverse of [false, true]) await stage({ window: true, reverse, opponents: ['zeus'] },
    (world, p, a, [foe]) => duelAt(world, p, a, foe));
});

for (const how of ['hand', 'click', 'new run']) for (const who of [...pair, 'bit']) {
  test(`${how} interrupts ${who} without dropping anyone`, async () => {
    for (let i = 0; i < 30; i++) {
      const cut = 90 + 180 * i;
      await stage({ window: true }, (world, p, a, [foe]) => duelAt(world, p, a, foe, cut, who, how));
    }
  });
}

for (const who of [...pair, 'bit']) test('taking away ' + who + ' at any stage releases the other two', async () => {
  const turns = [60, 570, 620, 910, 940, 1420, 1630, 2180, 2300, 2890, 4040, 4190, 4600, 4980, 5180, 5270, 5598];
  for (const cut of [...Array.from({ length: 64 }, (_, i) => i * 87), ...turns.flatMap(t => [t - 1, t + 1])]) {
    await stage({ window: true }, (world, p, a, [foe]) => duelAt(world, p, a, foe, cut, who));
  }
});
