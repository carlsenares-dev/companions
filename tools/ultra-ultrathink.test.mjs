// Clawd's other last resort in a fight (engine/abilities/ultrathink.js), alone on a stand-in screen: the beam goes through everyone it is for, once,
// wherever they stand and however many they are, it is over in good time, and nothing of it stays behind, also when it is cut short.
//   node --test tools/ultra-ultrathink.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { play as playAlone, nothingLeft, between, eight, HIGH, PLACES, SMALL, LARGE } from './lib/ultra-alone.mjs';

const { env } = await import('../engine/core.js');
const { clockNow } = await import('../engine/clock.js');
const { props } = await import('../engine/stage.js');
const { cast } = await import('../engine/companion.js'), { hooks } = await import('../engine/hooks.js');
const { default: ultrathink } = await import('../engine/abilities/ultrathink.js'), { default: wrath } = await import('../engine/abilities/wrath.js');
const play = options => playAlone({ move: ultrathink, kind: 'ultrathink', ...options });

for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) test(`everyone is struck once and it is over in good time, on a ${size} screen`, async t => {
  for (const [what, where] of Object.entries(PLACES)) {
    const got = await play({ ...screen, ...where }), said = `${size}, ${what}`, first = got.struck[0].at, last = got.struck.at(-1).at;
    assert.deepEqual(new Set(got.struck.map(q => q.foe)), new Set(got.others), said);
    assert.equal(got.struck.length, got.others.length, said);
    assert.ok(got.over > 7000 && got.over < 10000, `${said}: ${got.over} ms`);
    assert.ok(first / got.over > 0.5 && last / got.over < 0.7 && last - first < 520, `${said}: struck from ${first} to ${last} of ${got.over} ms`);
    assert.ok(got.struck.every(q => q.down), `${said}: whoever is struck stands on the ground`);
    nothingLeft(got, said);
    if (what === 'to its right' || what === 'eight') t.diagnostic(`${said}: struck from ${first} to ${last} of ${got.over} ms`);
  }
});

test('cut short at any of 60 moments nothing of it is left', async () => {
  for (let i = 0; i < 60; i++) {
    const cut = 40 + i * 134, got = await play({ ...(i % 2 ? { ...SMALL, ...PLACES.three } : { ...LARGE, ...PLACES['it stands at the edge'] }), cut });
    assert.ok(got.over <= cut + 60, `it stops at ${cut} ms`);
    assert.ok(got.leap < 14 * SMALL.S, `after ${cut} ms: nobody is somewhere else from one picture to the next (${got.leap} pixels)`);
    nothingLeft(got, `after ${cut} ms`);
  }
});

test('with every ray it is larger, all of them go into it, and the beam goes through each as it is struck', async t => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const what of ['to its right', 'to its left', 'right beside it', 'one high above', 'one at the edge', 'three', 'eight']) {
    const said = `${size}, ${what}`, off = [];
    let was = 0, largest = 0, most = 0, down = 0;
    await play({ ...screen, ...PLACES[what], watch(S, now, others) {
      const me = S.owner, { x, y } = S.heart();
      if (now < S.shotAt && S.t0) {
        assert.ok(me.s >= was, `${said}: it never gets smaller while they come`);
        was = me.s; largest = Math.max(largest, me.s);
        most = Math.max(most, S.crew.filter(k => k.seen && now > k.at).length);
      }
      for (const one of S.hold) if (one.struck && !one.told) {
        one.told = true; down++;
        const dx = one.at.x - x, dy = one.at.y - y;
        off.push(Math.abs(Math.sin(Math.atan2(dy, dx) - S.angle)) * Math.hypot(dx, dy));
        assert.ok(Math.cos(Math.atan2(dy, dx) - S.angle) > 0, `${said}: it is before the beam, not behind it`);
      }
      // (Nobody it is for leaves the ground it stands on.)
      for (const one of S.hold) if (one.on && !one.struck) assert.ok(one.foe.x >= 0 && one.foe.x <= screen.W && one.foe.y === one.on.geom().y, `${said}: on its ground`);
    } });
    assert.equal(down, PLACES[what].foes.length, said);
    assert.ok(Math.max(...off) < 0.1 * screen.H, `${said}: at most ${Math.round(Math.max(...off))} pixels from the middle of the beam`);
    assert.ok(largest * 12 > 0.17 * screen.W, `${said}: ${largest * 12} wide`);
    assert.ok(most > 45, `${said}: ${most} of them at once`);
    if (what === 'to its right') t.diagnostic(`${said}: ${most} of them, it is ${largest * 12} pixels wide in the end`);
  }
});

test('it goes up from wherever it stands, also from a window near the top, and is never over the one it is for', async () => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const on of ['floor', HIGH]) for (const [x, foe] of [[0.3, 0.34], [0.35, 0.6], [0.7, 0.3], [0.72, 0.67]]) {
    const said = `${size}, ${on}, from ${x} with one at ${foe}`;
    let nearest = Infinity, before = null, from = null, lowest = -Infinity, up = 0;
    await play({ ...screen, x, on, foes: [[foe, on]], watch(S, now, [one]) {
      const { y } = S.heart();
      from ??= y; before ??= between(S.owner, one);
      if (now >= S.shotAt) return;
      nearest = Math.min(nearest, between(S.owner, one)); lowest = Math.max(lowest, y); up = Math.max(up, from - y);
      assert.ok(y - S.owner.s * 2.5 > 0, `${said}: it is on the screen`);
    } });
    assert.ok(lowest - from < 3 * screen.S && up > 3 * screen.S, `${said}: ${Math.round(up)} pixels up, ${Math.round(lowest - from)} down`);
    assert.ok(nearest > Math.min(before, 0) - 1.5 * screen.S, `${said}: ${Math.round(nearest)} pixels between them, ${Math.round(before)} as it began`);
  }
});

test('whoever it is for runs from it meanwhile', async () => {
  for (const screen of [SMALL, LARGE]) {
    let first = null, far = 0, steps = new Set(), rests = 0, longest = 0, last = null;
    await play({ ...screen, x: 0.3, foes: [0.6], watch(S, now, [foe]) {
      if (S.hold[0].struck || !S.hold[0].on) return;
      first ??= foe.x; far = Math.max(far, Math.abs(foe.x - first)); steps.add(foe.pose.legs);
      rests = foe.x === last ? rests + 16 : 0; longest = Math.max(longest, rests); last = foe.x;
    } });
    assert.ok(far > 8 * screen.S && steps.size === 2 && longest < 200, `${Math.round(far)} pixels, ${[...steps]}, at rest for ${longest} ms`);
  }
});

test('one it is for that something else begins with is left alone from then on, and nothing flies up where it was', async () => {
  for (const [what, takes] of Object.entries({ 'picked up': foe => { foe.held = true; }, gone: foe => { foe.alpha = 0; cast.splice(cast.indexOf(foe), 1); }, 'another run': () => {} })) for (const at of [500, 2200, 4400]) {
    let begun = null, taken = null, near = 0;                 // (taken: where it stood)
    const was = hooks.effectBehind;
    hooks.effectBehind = (x, y) => { if (taken && what === 'gone' && Math.hypot(x - taken.x, y - taken.y) < 24 * LARGE.S) near++; };
    try {
      const got = await play({ ...LARGE, x: 0.5, foes: [0.72, 0.12], watch(S, now, others) {
        const foe = others[1];
        begun ??= now;
        if (!taken && now - begun >= at) {
          taken = { x: foe.x, y: foe.y };
          foe.gen++;
          Object.assign(foe, { anchor: null, moving: true, rot: 0.5, x: 300, y: 500 });
          takes(foe);
        } else if (taken) assert.deepEqual([foe.x, foe.y, foe.rot, foe.moving, foe.anchor], [300, 500, 0.5, true, null], `${what} at ${at} ms`);
      } });
      assert.deepEqual(got.errors.map(String), []);
      // (Its dust would be dozens. The bits of light that go into Clawd come from everywhere, and one may be there by chance.)
      assert.ok(near < 5, `${what} at ${at} ms: ${near} bits where it was`);
    } finally { hooks.effectBehind = was; }
  }
});

test('in any skin, evil, and up on a window as narrow as itself', async () => {
  for (const skin of ['black', 'white', 'rainbow', 'lava', 'galaxy']) nothingLeft(await play({ ...SMALL, skin }), skin);
  nothingLeft(await play({ ...SMALL, evil: true }), 'evil');
  nothingLeft(await play({ ...SMALL, x: 0.26, on: HIGH, foes: [[0.74, HIGH]] }), 'at the end of a window');
});

test('it paints less in a frame than the storm of Ares', async t => {
  const worst = async (what, move, who) => { const { worst: n, most } = await playAlone({ ...LARGE, foes: what === 'one' ? [0.75] : eight, move, who }); t.diagnostic(`${who}, ${what}: ${n} squares in the fullest frame, ${most} with the drawings it makes`); return n; };
  for (const what of ['one', 'eight']) assert.ok(await worst(what, ultrathink, 'clawd') < await worst(what, wrath, 'ares'), what);
});

// Record the actual strips of the rainbow (120 by 45 source), in the coordinates the canvas receives.
test('the drawn beam reaches the body on the very frame of each hit, including recoil at the far edge and a wide sweep', async () => {
  for (const foes of [[0.985], [0.015], eight]) {
    let hit, pen, transform, far = 0, contacts = 0;
    const stack = [], pieces = [];
    const got = await play({ ...SMALL, x: foes[0] < 0.1 ? 0.75 : 0.25, foes, accepts(foe, now) {
      assert.ok(!hit);
      hit = { foe, now };
      return true;
    }, watch(S, now) {
      if (!pen) {
        pen = env.ctx;
        transform = { x: 0, y: 0, flip: 1, angle: 0 };
        const draw = pen.drawImage;
        Object.assign(pen, {
          save() { stack.push({ ...transform }); }, restore() { transform = stack.pop(); },
          translate(x, y) { transform.x = x; transform.y = y; },
          scale(k) { transform.flip = k; }, rotate(a) { transform.angle = a; },
          drawImage(canvas, ...args) {
            draw(canvas, ...args);
            if (canvas.width === 120 && canvas.height === 45) {
              const [x, y, w, h] = args.slice(-4);
              pieces.push({ ...transform, start: x, end: x + w, top: y, bottom: y + h });
            }
          },
        });
      }
      if (hit) {
        assert.equal(hit.now, now);
        const { foe } = hit;
        const x = foe.x, y = foe.y - (foe.shape.leg + foe.shape.bh / 2) * foe.s;
        assert.ok(pieces.some(p => {
          const dx = (x - p.x) * p.flip, dy = y - p.y, c = Math.cos(p.angle), s = Math.sin(p.angle);
          const along = dx * c + dy * s, across = dy * c - dx * s;
          far = Math.max(far, along);
          return along >= p.start && along <= p.end && across >= p.top && across <= p.bottom;
        }), `no contact at ${x},${y} in frame ${now}`);
        contacts++; hit = null;
      }
      pieces.length = 0;
    } });
    assert.equal(contacts, foes.length);
    if (foes.length === 1) assert.ok(far >= 594, `only ${far} px`);
    nothingLeft(got, 'sweep');
  }
});

test('a refused beam runs out with no burst or cracks and never aims at a new run', async () => {
  for (const leaves of [false, true]) {
    let declined = 0, gone, continued = false;
    const got = await play({ ...SMALL, accepts(foe, now) { declined = now; return false; }, watch(S, now, [foe]) {
      const [one] = S.hold;
      if (leaves && !gone && one.on) {
        gone = { ...one.at };
        Object.assign(foe, { gen: foe.gen + 1, x: -3000, y: 200, along: null });
      } else if (gone) assert.deepEqual(one.at, gone);
      assert.equal(S.bursts.length, 0);
      assert.ok(![...props].some(p => p.kind === 'cracks' || p.kind === 'shockwave'));
      if (declined && now > declined + 150 && now < S.leavesAt) continued = true;
    } });
    assert.equal(got.struck.length, 1);
    assert.ok(continued && (!leaves || gone));
  }
});

test('on a miss the beam ends at the old place and Clawd sinks empty', async () => {
  for (const on of [HIGH, 'floor']) {
    let old, blow, fired = false, calls = 0;
    const got = await play({ ...SMALL, on, foes: [[0.55, HIGH]], slips(foe, ms) {
      calls++;
      assert.ok(foe.anchor && !foe.moving);
      old = { x: foe.x, y: foe.y };
      blow = clockNow() + ms;
      Object.assign(foe, { anchor: null, x: 680, moving: true });
      return old;
    }, watch(S, now, [foe]) {
      if (!old) return;
      assert.equal(foe.x, 680);
      assert.ok(!S.bursts.length && !S.late);
      if (now >= blow && now < S.leavesAt) {
        const { x, y } = S.heart();
        assert.ok(Math.abs(x + S.far * Math.cos(S.angle) - old.x) < 20);
        assert.ok(Math.abs(y + S.far * Math.sin(S.angle) - old.y) < 35);
        fired = true;
      }
    } });
    assert.deepEqual([calls, fired, got.struck.length, got.after, got.left], [1, true, 0, got.before, false]);
    assert.ok(got.over + 1016 - blow <= 1200);
  }
});

test('a watcher running on a window falls from there when it closes during the charge', async () => {
  const { scene, feet } = await import('./lib/ultra-bystanders.mjs');
  await scene('clawd', async ({ world, C, D, floorY }) => {
    await world.until(() => C.moving && D.ultra.claimed.has(C));
    assert.equal(C.along?.id, 'shelf');
    const y = feet(C), gen = C.gen;
    world.screen.surfaces.length = 0;
    await world.frame();
    assert.ok(Math.abs(feet(C) - y) < 4 * C.s);
    await world.until(() => C.gen !== gen && feet(C) > y + 10);
    assert.ok(feet(C) < floorY);
    await world.until(() => !D.ultra.on, 13000);
    assert.ok(!D.ultra.struck.has(C));
    assert.deepEqual(world.errors.map(String), []);
  }, { name: 'ultrathink' });
});
