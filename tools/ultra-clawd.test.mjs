// Clawd's last resort in a fight (engine/abilities/ultracode.js), alone on a stand-in screen: whoever it is for is struck once,
// wherever they stand and however many they are, it is over in good time, and nothing of it stays behind, also when it is cut short.
//   node --test tools/ultra-clawd.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { play as playAlone, nothingLeft, between, eight, HIGH, PLACES, SMALL, LARGE } from './lib/ultra-alone.mjs';

const { props } = await import('../engine/stage.js');
const { env } = await import('../engine/core.js');
const { cast } = await import('../engine/companion.js'), { hooks } = await import('../engine/hooks.js'), { lightness } = await import('../engine/color.js');
const { default: ultracode } = await import('../engine/abilities/ultracode.js'), { default: wrath } = await import('../engine/abilities/wrath.js');
const play = options => playAlone({ move: ultracode, kind: 'ultracode', ...options });

for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) test(`everyone is struck once and it is over in good time, on a ${size} screen`, async () => {
  for (const [what, where] of Object.entries(PLACES)) {
    const got = await play({ ...screen, ...where }), said = `${size}, ${what}`, first = got.struck[0].at, last = got.struck.at(-1).at;
    assert.deepEqual(new Set(got.struck.map(q => q.foe)), new Set(got.others), said);
    assert.equal(got.struck.length, got.others.length, said);
    assert.ok(got.over > 7000 && got.over < 11000, `${said}: ${got.over} ms`);
    assert.ok(first / got.over > 0.55 && last / got.over < 0.75 && last - first < 350, `${said}: struck from ${first} to ${last} of ${got.over} ms`);
    nothingLeft(got, said);
  }
});

test('cut short at any of 60 moments nothing of it is left', async () => {
  for (let i = 0; i < 60; i++) {
    const cut = 60 + i * 177, got = await play({ ...(i % 2 ? { ...SMALL, ...PLACES.three } : { ...LARGE, ...PLACES['it stands at the edge'] }), cut });
    assert.ok(got.over <= cut + 60, `it stops at ${cut} ms`);
    assert.ok(got.leap < 14 * SMALL.S, `after ${cut} ms: nobody is somewhere else from one picture to the next (${got.leap} pixels)`);
    nothingLeft(got, `after ${cut} ms`);
  }
});

test('while they are juggled each of them stays on the screen and is seen, every hit is on it, and it is struck when the giant has brought it down', async t => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const what of ['to its right', 'right beside it', 'one high above', 'it stands at the edge', 'one at the edge', 'three', 'eight']) {
    const said = `${size}, ${what}`, seen = new Set(), kinds = new Set();
    let most = 0, highest = Infinity, tall = 0, down = 0;
    const got = await play({ ...screen, ...PLACES[what], watch(S, now, others) {
      const { u, hold, crew, giant } = S;
      for (const one of hold) {
        const { foe, wide, high } = one;
        if (one.landed && !one.told) { one.told = true; down++; assert.ok(S.front && now >= S.swingAt && !!foe.anchor && !foe.jump, `${said}: it lands under the giant's blow`); }
        if (!one.from || one.landed) continue;
        assert.ok(others.includes(foe) && foe.x - wide >= 0 && foe.x + wide <= screen.W && foe.y - high >= 0 && foe.y <= screen.H, `${said}: on the screen, at ${foe.x},${foe.y}`);
        highest = Math.min(highest, foe.y);
        const near = (k, more) => Math.abs(k.seen.x - foe.x) < wide + (4 + more) * u && k.seen.y > foe.y - high - more * u && k.seen.y - 4 * u < foe.y + more * u;
        const mine = crew.filter(k => k.one === one && k.seen);
        most = Math.max(most, mine.filter(k => near(k, 0)).length);
        for (const k of mine) if (k.hit && now >= k.at && !seen.has(k)) { seen.add(k); kinds.add(k.kind); assert.ok(near(k, k.kind === 'throw' ? 26 : 5), `${said}: ${k.kind} hits it`); }
      }
      if (now > S.standsAt && now < S.fallAt) tall = giant.h;
    } });
    assert.equal(down, got.others.length, said);
    assert.ok(got.struck.every(q => q.down), `${said}: struck on the ground, not on the way there`);
    assert.equal(kinds.size, 5, `${said}: ${[...kinds]}`);
    assert.ok(most >= 1 && most <= 5, `${said}: ${most} at once`);
    assert.ok(tall > 0.72 * screen.H, `${said}: the giant is ${tall} high`);
    t.diagnostic(`${said}: ${seen.size} hits, at most ${most} touch one at once, up to ${Math.round(highest)} of ${screen.H}, the giant ${tall} high`);
  }
});

const FLASH = ['#FFFFFF', '#FFF3A0', '#FFD84A'], plain = '#C06040', colored = c => (typeof c.tint === 'function' ? c.tint(plain) : plain);
test('every hit of a little one flashes where it hits and sparks fly off, and each of those who are hit is pale for a moment', async () => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const what of ['to its right', 'three']) {
    const said = `${size}, ${what}`, seen = new Set(), was = hooks.effectBehind;
    let pen = null, squares = [], sparks = [], all = 0, pale = null, lit = null;
    hooks.effectBehind = (x, y) => { sparks.push([x, y]); };          // (asked for each of them: particles.js)
    const got = await play({ ...screen, ...PLACES[what], watch(S, now, others) {
      const { u, hold } = S;
      if (!pen) {
        pen = env.ctx;
        const fill = pen.fillRect;
        pen.fillRect = (x, y, w, h) => { if (FLASH.includes(pen.fillStyle) && w === 2 * u && h === w) squares.push([x + u, y + u]); fill(x, y, w, h); };
      }
      all = hold.reduce((n, { hits }) => n + hits.length, 0);
      for (const { foe, from, landed, wide, high, hits } of hold) for (const hit of hits) {
        if (!from || landed || now < hit.at || now - hit.at >= 130) continue;
        const flew = sparks.filter(at => Math.hypot(at[0] - foe.x, at[1] - foe.y + high / 2) < 1).length;
        assert.ok(seen.has(hit) || flew >= 3, `${said}: ${flew} sparks with a hit (${hit.kind})`);
        seen.add(hit);
        // (From below at its feet, from above on its head, else at the side it comes from.)
        const x = foe.x + (['under', 'head'].includes(hit.kind) ? 0 : hit.d * wide), y = foe.y - ({ under: 0, head: high }[hit.kind] ?? 0.45 * high);
        const near = squares.filter(at => Math.hypot(at[0] - x, at[1] - y) < 5.5 * u).length;
        assert.ok(near >= 8, `${said}: ${near} squares ${now - hit.at} ms after a hit (${hit.kind})`);
      }
      pale ??= others.map(() => []); lit ??= others.map(() => 0);
      if (now < S.litAt) others.forEach((o, i) => { if (colored(o) !== plain) lit[i] += 16; else if (lit[i]) { pale[i].push(lit[i]); lit[i] = 0; } });
      squares = []; sparks = [];
    } }).finally(() => { hooks.effectBehind = was; });
    assert.ok(all >= 30 && seen.size === all, `${said}: ${seen.size} of ${all} hits`);
    // (About 70 ms, a picture more or less, and again and again.)
    assert.equal(pale.length, got.others.length, said);
    for (const each of pale) assert.ok(each.length >= 4 && each.every(ms => ms >= 64 && ms <= 80), `${said}: pale for ${pale.map(each => `[${each}]`)} ms`);
  }
});

test('on its way up it goes over the head of whoever stands right beside it, not through them, on the ground and on a window near the top', async () => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const [what, on] of [['on the ground', 'floor'], ['high up', HIGH]]) for (const [x, foe] of [[0.35, 0.42], [0.62, 0.55], [0.35, 0.6]]) {
    let nearest = Infinity, went = 0;
    await play({ ...screen, x, on, foes: [[foe, on]], watch(S, now, [one]) {
      if (now >= S.fullAt || S.hold[0].from) return;
      nearest = Math.min(nearest, between(S.owner, one)); went = Math.max(went, S.owner.jump);
      assert.ok(S.owner.y - S.owner.jump - 5 * S.owner.s > -screen.S, `${size}, ${what}: it stays on the screen`);
    } });
    assert.ok(went > 0 && nearest > -1.5 * screen.S, `${size}, ${what}, from ${x} with one at ${foe}: ${Math.round(nearest)} pixels between them`);
  }
});

test('one on a window who may get away and stays is struck as ever, and Clawd gets to the head of the giant without passing before it', async () => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const [x, foe] of [[0.28, 0.4], [0.7, 0.6]]) {
    const said = `${size}, from ${x} with one at ${foe}`, near = [];
    let beside = null, off = null, room = Infinity;
    const got = await play({ ...screen, x, on: HIGH, foes: [[foe, HIGH]], slips: () => null, watch(S, now, [other]) {
      if (now < S.fullAt) beside = (S.owner.x - other.x) * (x - foe) > 0;
      if (now >= S.standsAt) off ??= Math.abs(S.owner.x - S.stage.middle);
      if (now >= S.fullAt && !S.hold[0].landed) room = Math.min(room, between(S.owner, other));
      near.push(S.owner.x);
    } });
    assert.ok(beside && off < 1, `${said}: at first on the side it comes from, then ${off} pixels from the middle of the giant`);
    assert.ok(room > -2 * screen.S, `${said}: ${-room} pixels over each other`);
    assert.ok(near.slice(1).every((at, i) => Math.abs(at - near[i]) < 8 * screen.S), `${said}: never somewhere else from one picture to the next`);
    assert.equal(got.struck.length, 1, said);
    nothingLeft(got, said);
  }
});

test('on a screen so small that there are too few little ones for everyone, everyone is struck all the same', async () => {
  const got = await play({ W: 1500, H: 240, S: 8, foes: eight });
  assert.deepEqual(new Set(got.struck.map(q => q.foe)), new Set(got.others));
  nothingLeft(got, 'tiny');
});

test('in any skin, and evil', async () => {
  for (const skin of ['black', 'white', 'rainbow', 'lava', 'galaxy']) nothingLeft(await play({ ...SMALL, skin }), skin);
  nothingLeft(await play({ ...SMALL, evil: true }), 'evil');
});

test('it paints no more in a frame than the storm of Ares', async t => {
  const worst = async (what, move, who) => { const { worst: n, most } = await play({ ...LARGE, foes: what === 'one' ? [0.75] : eight, move, who }); t.diagnostic(`${who}, ${what}: ${n} squares in the fullest frame, ${most} with the drawings it makes`); return n; };
  for (const what of ['one', 'eight']) assert.ok(await worst(what, ultracode, 'clawd') < await worst(what, wrath, 'ares'), what);
});

test('before the giant each of them is seen, the darkest, one as orange as Clawd and a white one, and afterwards it has its own colors', async t => {
  const kinds = ['cerberus', 'ferris', 'ghost'];
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) {
    const nearest = {};
    let looks = 0;
    const got = await play({ ...screen, x: 0.4, foes: [0.15, 0.55, 0.8], kinds, watch(S, now, others) {
      if (!(now >= S.standsAt && now < S.swingAt)) return;   // (they aren't set at first)
      looks++;
      // (Its chest, seen from afar: all but a part of it is Clawd's own color.)
      const chest = lightness(S.giant.chest ?? '#B3644A');
      others.forEach((o, i) => {
        const { palette, main } = o.design.body, own = palette[main], shown = lightness(typeof o.tint === 'function' ? o.tint(own) : own);
        nearest[kinds[i]] = Math.min(nearest[kinds[i]] ?? 1, Math.abs(shown - chest));
      });
    } });
    assert.ok(looks > 20, `${looks} pictures with the giant`);
    for (const id of kinds) assert.ok(nearest[id] > 0.15, `${size}, ${id}: ${nearest[id].toFixed(2)} lighter or darker than what is behind it`);
    nothingLeft(got, size);
    t.diagnostic(`${size}: ${kinds.map(id => `${id} ${nearest[id].toFixed(2)}`).join(', ')}`);
  }
});

test('the giant trembles smoothly with its blow, it doesn\'t jump from side to side', async () => {
  let was = 0, most = 0, far = 0;
  await play({ ...LARGE, watch(S) { most = Math.max(most, Math.abs(S.shake - was)); far = Math.max(far, Math.abs(S.shake)); was = S.shake; } });
  assert.ok(far >= LARGE.S - 1, `it trembles: ${far}`);
  assert.ok(most <= 0.6 * LARGE.S, `${most} from one picture to the next`);
});

test('one who watches and is picked up as it is hit, or as the giant lights up or stands, has its own colors again', async () => {
  for (const light of ['a hit', 'building', 'the giant']) for (const which of [1, 2]) {
    let taken = null, spots = 0;
    const said = `${light}, ${which}`, got = await play({ ...LARGE, ...PLACES.three, foes: [0.1, 0.6, 0.8], watch(S, now, others) {
      const one = others[which];
      if (taken) {
        assert.deepEqual([one.x, one.y], taken, `${said}: it stays in the hand`);
        if (++spots > 8) assert.equal(colored(one), plain, `${said}: and the light has gone out`);
        return;
      }
      if (colored(one) === plain || now < { building: S.litAt + 80, 'the giant': S.standsAt }[light]) return;
      Object.assign(one, { held: true, gen: one.gen + 1 }); taken = [one.x, one.y];
    } });
    assert.ok(taken && spots > 60, `${said}: it was picked up, and it goes on without it`);
    assert.deepEqual(got.errors.map(String), []);
  }
});

test('the crew and its flashes stop at a change of run, even while the companion stays on screen', async () => {
  for (const take of [false, true]) {
    let taken = false, arrived = false, hits = 0, flashes = 0, bursts = 0, following = 0, pen;
    const got = await play({ ...LARGE, foes: [0.7], accepts() { arrived = true; return !take; }, watch(S, now, [foe]) {
      if (!pen) {
        pen = env.ctx;
        const draw = pen.drawImage;
        pen.drawImage = (image, ...args) => {
          if (arrived && args.length === 4 && image.width === image.height && args[2] > 100) bursts++;
          draw(image, ...args);
        };
        const fill = pen.fillRect;
        pen.fillRect = (x, y, w, h) => {
          if (pen.fillStyle === FLASH[1] && w === 2 * S.u && h === w) { if (taken) following++; else if (arrived) flashes++; else hits++; }
          fill(x, y, w, h);
        };
      }
      const [{ hits: due }] = S.hold;
      if (taken && S.crew.some(k => k.seen)) following++;
      if (take && !taken && due.length > 6 && now > due[2].at + 30) {
        taken = true;
        Object.assign(foe, { gen: foe.gen + 1, x: 120, y: 380 });
      }
    } });
    assert.deepEqual([got.errors.map(String), got.struck.length, taken, hits > 0, flashes > 0, bursts > 0, following], [[], 1, take, true, !take, !take, 0]);
  }
});

test('one who is taken away once it has landed gets no tick any more', async () => {
  const ticks = async takes => {
    let seen = 0, pen = null, taken = false;
    const got = await play({ ...LARGE, foes: [0.7], watch(S, now, [foe]) {
      if (!pen) {
        pen = env.ctx;
        env.ctx = new Proxy(pen, { set: (to, key, value) => { if (key === 'fillStyle' && value === '#2FA45B') seen++; to[key] = value; return true; } });
      }
      if (takes && !taken && S.hold[0].struck) { taken = true; Object.assign(foe, { held: true, anchor: null, gen: foe.gen + 1, x: foe.x - 900 }); }
    } });
    assert.deepEqual([got.errors.map(String), taken], [[], takes]);
    return seen;
  };
  const [stays, taken] = [await ticks(false), await ticks(true)];
  assert.ok(stays > 0 && taken === 0, `${stays} for one who stays, ${taken} for one in a hand`);
});

test('one who watches and leaves before they come: nothing flies up and nothing lands where it would be', async () => {
  const flies = async leaves => {
    let its = null, left = false, near = 0;
    const was = hooks.effectBehind;
    hooks.effectBehind = (x, y) => { if (its?.at && Math.hypot(x - its.at.x, y - its.at.y) < 40 * LARGE.S) near++; };     // (asked for each of them: particles.js)
    try {
      const got = await play({ ...LARGE, x: 0.5, foes: [0.62, 0.12], watch(S, now, others) {
        its = S.hold.find(({ foe }) => foe === others[1]);
        if (leaves && !left) { left = true; cast.splice(cast.indexOf(others[1]), 1); Object.assign(others[1], { alpha: 0, gen: others[1].gen + 1 }); }
      } });
      assert.deepEqual(got.errors.map(String), []);
      return near;
    } finally { hooks.effectBehind = was; }
  };
  const [stays, leaves] = [await flies(false), await flies(true)];
  assert.ok(stays > 10 && leaves === 0, `${stays} where one is, ${leaves} where one was`);
});

test('on a refusal the arm finishes its swing without a landing flash, burst, cracks or check mark', async () => {
  for (const yes of [false, true]) {
    let calls = 0, sparks = 0, ticks = 0, swings = 0, pen;
    const marks = new Set(), turns = new Set();
    const got = await play({ ...SMALL, accepts() { calls++; return yes; }, watch(S, now) {
      if (!pen) {
        pen = env.ctx;
        const draw = pen.drawImage;
        pen.drawImage = (image, ...args) => {
          if (calls && args.length === 4 && image.width === image.height && args[2] > 100) sparks++;
          draw(image, ...args);
        };
        env.ctx = new Proxy(pen, { set(to, k, v) {
          if (k === 'fillStyle' && v === '#2FA45B') ticks++;
          if (k === 'fillStyle' && v === FLASH[1] && S.front) assert.ok(calls && yes);
          to[k] = v; return true;
        } });
      }
      for (const p of props) if (p.kind === 'cracks' || p.kind === 'shockwave') {
        assert.ok(calls && yes);
        marks.add(p.kind);
      }
      if (calls && S.front && now < S.fallAt) { swings++; turns.add(S.turn); }
      if (calls && !yes) assert.equal(S.strip.done, Infinity);
    } });
    nothingLeft(got, 'landing');
    assert.equal(marks.size, yes ? 2 : 0);
    assert.ok(turns.size > 4);
    assert.deepEqual([calls, sparks > 0, ticks > 0, swings > 8], [1, yes, yes, true]);
  }
});

test('the giant preserves the opacity of Green slime shading', async () => {
  let lit = false;
  await play({ ...SMALL, kinds: ['ghost'], watch(S, now, [ghost]) {
    if (typeof ghost.tint !== 'function') return;
    const shade = ghost.tint('#2FB54AE6');
    assert.equal(shade.slice(7), 'E6');
    if (shade !== '#2FB54AE6') {
      if (now >= S.standsAt) lit = true;
    }
  } });
  assert.ok(lit);
});

test('both attacks keep sparks with Clawd and clip the impact above the dock', async () => {
  const { default: beam } = await import('../engine/abilities/ultrathink.js');
  for (const [kind, move] of [['ultracode', ultracode], ['ultrathink', beam]]) {
    const was = hooks.effectBehind, owners = new Set(), marks = new Set();
    hooks.effectBehind = (x, y, owner) => { owners.add(owner); };
    let clawd;
    try {
      await playAlone({ ...SMALL, kind, move, watch(S) {
        clawd = S.owner;
        for (const p of props) if ([kind, 'cracks', 'shockwave'].includes(p.kind)) {
          assert.ok(p.aboveFloor);
          marks.add(p.kind);
        }
      } });
      assert.deepEqual([...owners], [clawd]);
      assert.equal(marks.size, 3);
    } finally { hooks.effectBehind = was; }
  }
});
