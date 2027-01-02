// The glass heart, on a pretend clock. Keep the pixels of the glass so we can check
// which corner actually touches the floor as it rolls, independently of its path.
import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { designs, ids, live } from './lib/live.mjs';
import { scene } from './lib/ultra-bystanders.mjs';
import { makeStage } from './lib/pretend-stage.mjs';
import { LoggedCanvas } from './lib/logged-canvas.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { env, startRun, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, morph, snapShape, arrive, cast, spanOf } = await import('../engine/companion.js');
const { initWorld, discoverLedges, FLOOR, floorY } = await import('../engine/world.js');
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const { skinsFor, lookFor } = await import('../engine/skins.js');
const { OUTFITS } = await import('../engine/outfits.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { duelOn } = await import('../engine/duel.js');
const { duel } = await import('../engine/fights.js');
const { findWay, getAway } = await import('../engine/getaway.js');
const fx = await import('../engine/particles.js');
await loadAbilities(designs);

const small = [760, 480, 3], big = [1920, 1080, 5];
const places = [[0.2, 0.7], [0.85, 0.3], [0.5, 0.51], [0.32, 0.79, 1], [0.74, 0.27, -1], [0.55, 0.02], [0.45, 0.98], [0.98, 0.96]];
const state = ({ x, y, s, tint, jump, alpha, sink, rot, rotAround, anchor, view, face, moving, pose, shape, target }) =>
  ({ x, y, s, tint, jump, alpha, sink, rot, rotAround, anchor, view, face, moving, pose: { ...pose }, shape: { ...shape }, target: { ...target } });

function counter() {
  const ctx = document.createElement('canvas').getContext('2d');
  let squares = 0, pictures = 0, angle, cx, cy;
  const count = { ctx, most: 0, images: 0, tallest: 0, contacts: 0, turns: [], hits: [], tips: new Map(), sides: new Map(), places: [],
    reset() { squares = pictures = 0; count.places = []; },
    end() { count.most = Math.max(count.most, squares); count.images = Math.max(count.images, pictures); },
  };
  // Count every screen square, even runs the renderer can merge at whole zoom.
  ctx.getTransform = undefined;
  ctx.fillRect = (...box) => {
    if (!box.every(Number.isFinite)) assert.fail('invalid square');
    squares++;
  };
  ctx.translate = (x, y) => { cx = x; cy = y; count.places.push([x, y]); };
  ctx.rotate = a => { angle = a; };
  ctx.drawImage = (image, ...args) => {
    assert.ok(image.width && image.height && args.every(Number.isFinite));
    pictures++;
    if (!image.rim) return;
    const [, , w, h] = args;
    assert.ok(Math.abs(w / image.width - h / image.height) < 0.0001);
    count.tallest = Math.max(count.tallest, h);
    const t = [...props].find(o => o.kind === 'heartquake')?.t;
    if (t < 2870 || t > 7900) return;
    count.tips.set(Math.round(t), cx - Math.sin(angle) * h / 2);
    // How far it reaches to both sides near the floor, as high as somebody there is.
    const k = h / image.height, sin = Math.sin(angle), cos = Math.cos(angle);
    const near = image.rim.filter(([x, y]) => cy + (x * sin + y * cos) * k > floorY() - 16 * env.S).map(([x, y]) => cx + (x * cos - y * sin) * k);
    count.sides.set(Math.round(t), [Math.min(...near), Math.max(...near)]);
    let low = -Infinity;
    for (const [x, y] of image.rim) low = Math.max(low, x * Math.sin(angle) + y * Math.cos(angle));
    assert.ok(Math.abs(cy + low * h / image.height - floorY()) < 1, `floating at ${t} ms`);
    count.contacts++;
    count.turns.push(angle);
  };
  return count;
}

// Only the extreme corners of each row can be lowermost.
function captureGlass(canvas) {
  const ctx = canvas.getContext('2d'), { fillRect } = ctx;
  ctx.fillRect = function (x, y, w, h) {
    if (canvas.width === 64 && canvas.height === 60) {
      const row = canvas.rim ??= [];
      for (const dx of [x, x + w]) for (const dy of [y, y + h]) row.push([dx - 32, dy - 30]);
    }
    return fillRect.call(this, x, y, w, h);
  };
  return canvas;
}

// Where the attack is in its story. (With less room for whoever runs from the glass, that goes on sooner than the clock.)
const told = () => [...props].find(o => o.kind === 'heartquake')?.t ?? Infinity;

let time = 0;
async function play({ screen = small, place = places[0], n = 1, who = 'aphrodite', cut = Infinity, remove = false,
  them, beside, skin, seated = false, reject = false, slips, moved = () => {}, sample = () => {}, drawn = () => {}, ended = () => {}, step = 32, measure = false } = {}) {
  const [W, H, S] = screen, [x, to, high] = place, draws = counter(), random = Math.random, make = document.createElement;
  const start = time += 100000, floor = H - 34;
  let frames = [], timers = [], over = false, failed;
  Math.random = randomFrom(seedOf('crushing kiss'));
  if (measure) document.createElement = tag => captureGlass(make(tag));
  useClock({ now: () => time, frame: cb => frames.push(cb), later: (cb, ms = 0) => timers.push({ cb, at: time + ms }) });
  try {
    props.clear(); fx.clear();
    Object.assign(env, { W, H, S, ctx: draws.ctx });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { x1: 0, x2: W, y: floor }, occluders: [],
      surfaces: [{ id: 'shelf', ownerId: 'win', kind: 'edge', x1: 0, x2: W, y: H * 0.23 }] }) });
    const stand = (id, x, up) => {
      const c = makeCompanion(designs[id], S), ledge = up ? discoverLedges().find(l => l.id === 'shelf') : FLOOR;
      arrive(c, { ledge, dx: x * W - ledge.geom().x1, rest: 'stand' }); snapShape(c);
      return c;
    };
    const me = stand(who, x, high < 0);
    if (skin) me.look = lookFor(me.design, skin);
    const foes = Array.from({ length: them?.length ?? n }, (_, i) => stand(them?.[i] ?? ['terminal', 'duck', 'clawd'][i % 3],
      i ? 0.06 + i * 0.12 : to, high > 0 && !i));
    if (seated) foes[0].pose.sit = true;
    const all = [...foes, me, ...(beside ? [stand('duck', beside)] : [])], before = all.map(state);
    cast.splice(0, cast.length, ...all);
    const attack = ability(me.design.fight.ultra);
    attack.ultra(startRun(me), foes, o => {
      draws.hits.push([foes.indexOf(o), time - start, o.x, o.y]);
      return !reject;
    }, slips).then(() => { over = true; }, e => { over = true; if (!(e instanceof Cancelled)) failed = e; });
    async function frame(delta) {
      time += delta;
      const due = frames; frames = [];
      for (const timer of timers.filter(t => t.at <= time)) timer.cb();
      timers = timers.filter(t => t.at > time);
      for (const cb of due) cb(time);
      await setImmediate();
      if (failed) throw failed;
      for (const c of cast) morph(c, time);
      if (time - start >= cut && !over && remove) { cast.splice(cast.indexOf(me), 1); clearProps(me); }
      draws.reset();
      moved(time - start, foes);
      drawStage(time);
      if (who === 'aphrodite') {
        for (const p of props) assert.equal(p.owner, me);
        sample(time - start, foes, draws);
      }
      for (const c of cast) drawCompanion(c, time);
      drawStageFront(time); fx.draw(time);
      drawn(time - start, foes);
      draws.end();
    }
    const fast = cut !== Infinity;
    if (fast) { await frame(Math.max(1, cut - 16)); if (cut > 16) await frame(16); }
    else while (!over && time - start < 14000) await frame(step);
    draws.ms = time - start;
    if (fast) { me.gen++; await frame(16); }
    assert.ok(over, 'finished on time');
    ended(foes);
    if (who === 'aphrodite') {
      assert.deepEqual([...props].map(p => p.kind), []);
      assert.equal(fx.count(), 0);
      assert.deepEqual(all.map(state), before);
      assert.equal(frames.length, 0);
    }
    return draws;
  } finally {
    useClock(null); Math.random = random; document.createElement = make;
    cast.length = 0; props.clear(); fx.clear();
  }
}

for (const screen of [small, big]) test(`one blow each from either side and on a window at ${screen[0]} wide`, async () => {
  for (const place of places) for (const n of [1, 3, 8]) {
    const { ms, hits } = await play({ screen, place, n, step: 48 });
    assert.ok(ms >= 7000 && ms <= 11000);
    assert.deepEqual(hits.map(([i]) => i).sort(), Array.from({ length: n }, (_, i) => i));
    for (const [i, t, x, y] of hits) {
      assert.ok(t > (n > 1 ? 0.6 : 0.52) * ms && t < 0.72 * ms && x > 0 && x < screen[0] && y === floorY(), `target ${i} at ${x},${y} after ${t}`);
    }
    assert.ok(hits.every(([, t], i) => !i || t > hits[i - 1][1]));
  }
});

test('breaking on the empty spot never startles someone beside her', async () => {
  let asked = 0, eyes;
  const { hits, ms } = await play({ place: [0.4, 0.5], step: 16,
    slips(foe, until) {
      asked++;
      assert.ok(until >= 350 && until <= 850);
      eyes = foe.pose.eyes;
      return { x: foe.x, y: foe.y };
    },
    sample(t, [foe]) {
      if (asked) assert.equal(foe.pose.eyes, eyes);
      assert.equal(fx.count(), 0);
    },
  });
  assert.deepEqual([asked, hits], [1, []]);
  assert.ok(ms < 3600);
});

test('on a window the leap stays clear of the spinning glass from either side', async () => {
  for (const [W, H] of [small, big]) for (const level of [0.12, 0.25, 0.4, 0.6]) for (const both of [false, true]) for (const dir of [-1, 1]) {
    const s = Math.min(W === 760 ? 3 : 5, Math.floor(level * H / 25)), w = W / s, h = H / s;
    const label = `${W}, y=${level}, both=${both}, direction=${dir}`;
    const canvas = new LoggedCanvas(), ctx = canvas.getContext('2d');
    const stage = makeStage({ w, h, s, canvas, windows: [{ id: 'edge', x1: 0, x2: w, rise: h * (1 - level) - 6 }] });
    try {
      const by = stage.add(designs.aphrodite, both ? 'edge' : 'floor', w * (0.5 - dir * 0.35));
      const foe = stage.add(designs.ares, 'edge', w * 0.5), attack = ability('heartquake');
      const kit = { span: (_, ledge) => ({ lo: 10 * s, hi: W - 10 * s, g: ledge.geom() }),
        crowded: () => false, face() {}, drop() { assert.fail('lost the window'); } };
      let center, angle, frames = 0, over = false, landed = false;
      ctx.translate = x => { center = x; };
      ctx.rotate = a => { angle = a; };
      ctx.drawImage = (image, x, y, width, height) => {
        if (image.width !== 64 || image.height !== 60 || ![...props].some(p => p.kind === 'kiss')) return;
        // Even the near corner of the rotated canvas must miss its body.
        const reach = (Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * height) / 2;
        assert.ok(dir * (foe.x - center) > reach + foe.shape.bw * foe.s / 2, `${label}, frame ${frames}`);
        frames++;
      };
      await stage.play(100);
      stage.run(by, async g => {
        await attack.ultra(g, [foe], () => assert.fail('struck'), (target, ms) => {
          const place = { x: target.x, y: target.y }, ways = attack.clear(by, target);
          const way = findWay(target, by, place, ways, kit);
          assert.ok(way, label);
          stage.run(target, async token => { await getAway(token, by, place, way, ms, kit); landed = true; });
          return place;
        });
        over = true;
      });
      await stage.play(5000, () => over && landed);
      assert.deepEqual(stage.errors.map(String), [], label);
      assert.ok(over && landed && frames > 40 && dir * (foe.x - W / 2) > 0, label);
    } finally { stage.done(); }
  }
});

test('the point meets each runner of an uneven row where it began', async () => {
  for (const [x, to] of [[0.44, 0.93], [0.56, 0.07]]) {
    const { hits, tips } = await play({ screen: big, place: [x, to], n: 3, step: 16, measure: true });
    assert.equal(hits.length, 3);
    for (const [i, t, at] of hits) {
      assert.ok(Math.abs(at - big[0] * (i ? 0.06 + i * 0.12 : to)) < 1, `runner ${i} moved to ${at}`);
      assert.ok(Math.abs(tips.get(t) - at) < 1, `point at ${tips.get(t)}, runner at ${at}`);
    }
  }
});

test('a single one runs ahead of the glass, further and further from her, and is caught where it is then', async () => {
  for (const [screen, place] of [[big, [0.3, 0.37]], [big, [0.7, 0.63]], [big, [0.5, 0.57]], [big, [0.4, 0.33, 1]], [small, [0.3, 0.44]], [small, [0.7, 0.56]]]) {
    const dir = Math.sign(place[1] - place[0]), label = `${screen[0]} wide, ${place}`, path = [], ahead = [];
    let half;
    const { hits, tips, sides, ms } = await play({ screen, place, step: 16, measure: true, sample(t, [foe], draws) {
      const at = told();
      if (at < 2870 || draws.hits.length) return;
      half ??= Math.max(...spanOf(foe).map(Math.abs)) * foe.s;
      path.push([t, foe.x, foe.face]);
      const [l, r] = draws.sides.get(Math.round(at)) ?? [];
      if (l !== undefined) ahead.push(dir * foe.x - half - (dir > 0 ? r : -l));
    } });
    const [[, hit, x]] = hits, thump = path[0][0], from = place[1] * screen[0], s = screen[2];
    // (It is startled first, and the point comes down on it in the last moments.)
    const run = path.filter(([t]) => t > thump + 550), way = run.slice(1).map(([, at], i) => dir * (at - run[i][1]));
    assert.ok(run.length > 30 && way.every(d => d > 0.5 * s && d < s), `${label}: ${Math.min(...way) / s} squares in a frame`);
    assert.ok(run.every(([, , face]) => face === dir), `${label}: it looks where it runs`);
    assert.ok(dir * (x - from) > 40 * s, `${label}: only ${dir * (x - from) / s} squares from where it stood`);
    const clear = ahead.slice(0, Math.floor(ahead.length * 0.85));
    assert.ok(clear.length > 60 && clear.every(d => d > 0), `${label}: the glass is on it, ${Math.min(...clear) / s} squares`);
    assert.ok(Math.abs(tips.get(Math.round([...tips.keys()].find(t => t >= 6230))) - x) < 1, `${label}: the point beside it`);
    assert.ok(ms <= 9696 && hit <= 6246, `${label}: ${ms}`);
  }
});

test('whoever has no room to run turns to the glass, looks up and is caught at once', async () => {
  for (const [screen, place] of [[big, [0.8, 0.99]], [big, [0.2, 0.01]], [small, [0.75, 0.97]], [small, [0.25, 0.03]]]) {
    const dir = Math.sign(place[1] - place[0]);
    let thump, faced, x;
    const { hits, ms } = await play({ screen, place, step: 16, sample(t, [foe], draws) {
      if (told() < 2870 || draws.hits.length) return;
      thump ??= t;
      if (foe.face === -dir && foe.view === 'side' && foe.pose.eyes === 'up') faced ??= t;
      if (t > thump + 550) assert.ok(Math.abs(foe.x - (x ??= foe.x)) < 1 && foe.face === -dir && foe.pose.legs === 'stand', `${place}: ${t}`);
    } });
    assert.ok(faced - thump < 500 && hits[0][1] - thump < 1200, `${place}: looks up after ${faced - thump}, caught after ${hits[0][1] - thump}`);
    assert.ok(hits[0][2] > 0 && hits[0][2] < screen[0] && ms > 7000 && ms < 7600);
  }
});

test('it never stops in the middle of somebody who only watches', async () => {
  for (const [x, to] of [[0.3, 0.4], [0.7, 0.6]]) {
    const { hits: [[, , open]] } = await play({ screen: big, place: [x, to] });
    const { hits } = await play({ screen: big, place: [x, to], beside: open / big[0] });
    assert.equal(hits.length, 1);
    const [[, , at]] = hits, off = Math.abs(at - open) / big[2];
    assert.ok(off >= 14 && off < 24, `${off} squares from it`);
  }
});

test('the light stays where the blow was when somebody is picked up right after it', async () => {
  for (const n of [1, 3]) {
    let seen = 0, stood;
    await play({ screen: big, place: [0.05, 0.1], n, step: 16,
      moved(t, [foe]) {
        if (told() < 6330) return;
        stood ??= { x: foe.x, y: foe.y };
        foe.held = true; foe.x = 60; foe.y = 90;
      },
      sample(t, foes, draws) {
        if (told() < 6330 || told() > 6600) return;
        const [, , x, y] = draws.hits.find(([i]) => i === 0);
        assert.ok(draws.places.filter(([a, b]) => a === Math.round(x) && b === Math.round(y)).length > 12, `no light at ${told()}`);
        seen++;
      },
      ended([foe]) { Object.assign(foe, stood, { held: false }); },
    });
    assert.ok(seen > 12);
  }
});

test('the glass rolls behind her and unhurt onlookers all the way out', async () => {
  let seen = 0;
  await play({ place: [0.55, 0.74], measure: true, step: 40, sample(clock, foes, draws) {
    const t = Math.round(told());
    if (t >= 6230 && t < 7900) {
      assert.ok(draws.tips.has(t), `glass missing behind companions at ${t}`);
      seen++;
    }
  } });
  assert.ok(seen > 40);
});

test('a refused blow rolls away past the edge without flattening the target', async () => {
  for (const place of places.slice(0, 2)) {
    const { hits, tips } = await play({ place, reject: true, step: 16, measure: true,
      sample(t, [foe], draws) {
        const at = Math.round(told());
        if (at >= 6230) assert.equal(foe.alpha, 1);
        if (at >= 6230 && at <= 7900) assert.ok(draws.tips.has(at), `glass vanished at ${at}`);
      },
    });
    assert.equal(hits.length, 1);
    const end = [...tips.values()].at(-1);
    assert.ok(place[0] < place[1] ? end > small[0] : end < 0, `point at ${end}`);
  }
});

test('both shoulders and the point roll on the floor, right up to full height', async () => {
  // (Once around less where the one it is for hasn't far to run.)
  for (const screen of [small, big]) for (const place of places.slice(0, 2)) for (const n of [1, 3]) {
    const { contacts, tallest, turns } = await play({ screen, place, n, measure: true });
    assert.ok(contacts > (n > 1 ? 145 : 75) && tallest > 0.85 * screen[1]);
    assert.ok(Math.abs(turns.at(-1) - turns[0]) > (n > 1 ? 4 : 3) * Math.PI);
  }
});

test('cut throughout, including each change of pose and each blow, with and without the stage cleared', async () => {
  const moments = [975, 1340, 1560, 2650, 2870, 3370, 4360, 6230, 6460, 6690, 7430, 7630, 7810, 8035, 8940, 9590];
  for (const cut of [...Array.from({ length: 60 }, (_, i) => 32 + 160 * i), ...moments.flatMap(t => [t - 1, t + 1])]) {
    for (const remove of [true, false]) for (const n of [1, 3]) await play({ cut, remove, n });
  }
});

test('a refused blow or a new run gets no paper heart or adoring face', async () => {
  for (const reject of [true, false]) for (const leave of [2300, 5130, 6330, 8360]) {
    let gone = false;
    const { hits } = await play({ n: 3, reject, moved(t, foes) {
      if (t >= leave && !gone) { gone = true; startRun(foes[1]); }
    }, sample(t, foes) {
      if (t > Math.max(leave + 32, 6750)) assert.equal(foes[1].alpha, 1);
      if (reject && t > 6750) assert.ok(foes.every(c => c.alpha === 1));
    } });
    assert.equal(hits.length, 3);
  }
});

test('putting an admirer down again never puts it back under the paper', async () => {
  await play({
    moved(t, [foe]) { foe.held = told() >= 6600 && told() < 6800; },
    sample(t, [foe]) { if (told() >= 6600) assert.equal(foe.alpha, 1); },
  });
});

test('the whole look including a hat disappears under the heart', async t => {
  let tried = 0;
  for (let j = 0; j < ids.length; j += 8) {
    const them = ids.slice(j, j + 8);
    await play({ them, step: 340, sample(ms, foes) {
      if (ms !== 7140) return;
      for (const c of foes) {
        const { outfit, look } = c;
        const check = () => {
          drawCompanion(c, time);
          assert.equal(c.bbox, null, c.design.id); tried++;
        };
        for (const head of Object.keys(OUTFITS.head)) for (const body of Object.keys(OUTFITS.body)) {
          c.outfit = { head, body }; check();
        }
        c.outfit = outfit;
        for (const skin of skinsFor(c.design)) { c.look = lookFor(c.design, skin); check(); }
        c.look = look;
      }
    } });
  }
  assert.ok(tried > ids.length);
  t.diagnostic(`${tried} looks`);
});

test('her own outfits can all blow the kiss', async () => {
  for (const skin of Object.keys(designs.aphrodite.skins)) await play({ skin, step: 80 });
});

test('a seated cat gets up to run and the admirer lands on its feet', async () => {
  let saw = false;
  await play({ them: ['cat'], seated: true, place: [0.2, 0.7, 1],
    sample(t, [cat]) {
      if (told() > 2700 && told() < 6200) assert.equal(cat.pose.sit, false);
    },
    drawn(t, [cat]) {
      if (told() > 8750 && told() < 8940) {
        saw = true;
        assert.ok(cat.bbox.b <= floorY(), `feet at ${cat.bbox.b} below ${floorY()}`);
      }
    },
  });
  assert.ok(saw);
});

test('turning to run keeps the stride and eases the lean through upright', async () => {
  for (const [n, from] of [[1, 3000], [3, 4200]]) {
    let last;
    await play({ n, step: 16, sample(t, [c]) {
      if (t < from || t > from + 300) return;
      if (last) {
        assert.ok(Math.abs(c.rot - last.rot) < 0.05, `lean at ${t}`);
        assert.ok(c.pose.stride > last.stride && c.pose.stride - last.stride < 0.3, `stride at ${t}`);
      }
      last = { rot: c.rot, stride: c.pose.stride };
    } });
    assert.ok(last.rot > 0.2);
  }
});

test('a spectator runs off the ledge and can be picked up where it appears', async () => {
  await scene('aphrodite', async ({ world, C, D }) => {
    await world.play(5010);
    assert.ok(C.moving && !C.anchor && C.hit && Math.abs(C.x - C.hit.x) < C.s);
    assert.ok(Math.abs(C.y - floorY()) < C.s && Math.abs(C.y - C.hit.y) <= 3 * C.s);
    const drop = world.pickUp(C.design.id);
    await world.until(() => C.held);
    await world.until(() => !D.ultra.on, 9000);
    assert.ok(C.held && !D.ultra.struck.has(C));
    drop();
    assert.deepEqual(world.errors, []);
  });
});

for (const friendly of [true, false]) test(`${friendly ? 'a friendly knockback' : 'whoever is beaten by an evil one'} stays with the paper and the admirer who springs out of it`, async () => {
  await scene('aphrodite', async ({ world, B, C, E, D }) => {
    D.friendly = friendly;
    await world.play(6704);
    assert.ok(D.ultra.struck.has(B));
    assert.ok(D.f.get(B).heldBy?.still);
    const watchers = [C, E].map(c => D.watchRuns.get(c));
    assert.ok(watchers.every(Boolean));
    // The animation advances again after the frame. Read the feet and the click area together.
    const offsets = [], high = new Set();
    const stop = world.runtime.on('frame', () => {
      for (const c of [B, C, E]) {
        offsets.push([c.design.id, c.hit?.x - c.x, c.hit?.y - c.y, c.jump, c.alpha, c.s]);
        if (c.y < floorY() - 6 * c.s) high.add(c);
      }
    });
    await world.play(1920);
    stop();
    assert.deepEqual([C, E].map(c => D.watchRuns.get(c)), watchers);
    assert.equal(high.size, 3);
    assert.ok(offsets.length > 300);
    for (const [id, x, y, jump, alpha, s] of offsets) {
      assert.deepEqual([jump, alpha], [0, 1], id);
      assert.ok(Math.abs(x) <= 9 * s && Math.abs(y) < 1, `${id} click offset ${x}, ${y}`);
    }
    assert.deepEqual([!!B.pose.sit, B.alpha], [false, 1], 'it goes down only when she lets go');
    await world.until(() => !D.watchRuns.has(C) && !D.watchRuns.has(E), 500);
    assert.ok(D.ultra.on && D.f.get(B).heldBy?.still, 'the watchers land and go down before the fighter');
    await world.until(() => !D.ultra.on);
    assert.equal(D.f.get(B).heldBy, null);
    await world.until(() => !C.alpha && !E.alpha, 5000);
    if (!friendly) await world.until(() => B.alpha === 0, 5000);                 // (and then it pops)
    assert.deepEqual(world.errors, []);
  });
});

test('peak screen rectangles and pictures per frame beside the storm of Ares', async t => {
  for (const screen of [small, big]) for (const n of [1, 8]) {
    const a = await play({ screen, n, step: 16 }), b = await play({ screen, n, who: 'ares', step: 16 });
    t.diagnostic(`${screen[0]} wide, ${n} targets. Aphrodite ${a.most} rectangles and up to ${a.images} pictures. Ares ${b.most} and up to ${b.images}.`);
    assert.ok(a.most < 3000 && a.most < b.most);
  }
});

test('the usual nine in ten against an ordinary opponent', async () => {
  for (const roll of [0.099, 0.1]) {
    const world = await live(['aphrodite', 'terminal'], { options: { gatherings: 'never' } });
    try {
      world.place('aphrodite', 'floor', 400); world.place('terminal', 'floor', 960);
      await world.play(200);
      const me = world.me('aphrodite'), foe = world.me('terminal');
      world.runtime.commands.runPair(me, foe, (a, b) => {
        const random = Math.random; Math.random = () => roll;
        try { return duel(a, b); } finally { Math.random = random; }
      });
      await world.until(() => duelOn()?.favor);
      assert.equal(duelOn().favor.god, me);
      assert.equal(duelOn().favor.winner, roll < 0.1 ? foe : me);
    } finally { await world.close(); }
  }
});
