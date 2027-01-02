// Bastet's last resort (engine/abilities/greatpaw.js) as it comes in a duel: she wins against anybody who is no god (engine/who-wins.js),
// whoever it strikes flies off the side of the screen and is back on it afterwards, also one that is evil and those who watch.
// (By itself: tools/ultra-bastet.test.mjs. Another god's: tools/gods-finish.test.mjs.)
//   node --test tools/ultra-bastet-duel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { rollFor } from './lib/rolls.mjs';

const { duelOn } = await import('../engine/duel.js'), { duel, watch } = await import('../engine/fights.js'), { props } = await import('../engine/stage.js'), { env, tick } = await import('../engine/core.js');
const { default: greatpaw } = await import('../engine/abilities/greatpaw.js');

// A duel that is as good as over, decided by `roll`; everybody in `fans` watches. Gives what was seen of it.
async function fought({ foe = 'bit', roll = 0.5, evil = false, fans = [], at = [600, 1000], seed = 'paw', during = null, more = {} }) {
  const world = await live(['bastet', foe, ...fans], { seed, size: 4, alive: evil, options: { gatherings: 'never' }, ...more });
  const { ultra } = greatpaw;
  try {
    world.place('bastet', 'floor', at[0]); world.place(foe, 'floor', at[1]);
    fans.forEach((id, i) => world.place(id, 'floor', 160 + 150 * i));
    await world.play(200);
    const her = world.me('bastet'), other = world.me(foe), all = [other, ...fans.map(world.me)], saw = { out: new Set(), hidden: new Set(), popped: new Set(), strikes: [], paw: false, larger: 0 }, last = new Map();
    greatpaw.ultra = (g, targets, strike, slips) => ultra(g, targets, Object.assign(target => {
      const { x, y } = target, took = strike(target);
      saw.strikes.push({ id: target.design.id, x, y, took, at: world.now });
      return took;
    }, { claim: strike.claim }), slips);
    if (evil) other.evil = { until: Infinity, chased: new Set() };
    const random = Math.random;
    world.runtime.commands.runPair(her, other, (a, b) => { Math.random = () => roll; try { return duel(a, b); } finally { Math.random = random; } });
    await world.until(() => duelOn()?.endAt < Infinity);
    const D = saw.D = duelOn();
    for (const id of fans) world.runtime.commands.run(world.me(id), g => watch(g, D));
    if (fans.length) await world.until(() => D.watchers.size === fans.length);
    for (const me of D.fighters) D.f.get(me).hp = 1;
    D.endAt = world.now;
    if (fans.length) Math.random = () => (D.ultra ? random() : 0.3);                      // (it is for everybody)
    try {
      await world.until(() => {
        const paw = [...props].find(p => p.kind === 'greatPaw');
        saw.paw ||= !!paw; saw.larger = Math.max(saw.larger, her.s);
        if (paw) for (const me of all) {
          const { id } = me.design;
          // (A small one is past the edge in less than a frame: then it was right at it.)
          if (me.alpha >= 0.5) last.set(me, me.x);
          if (me.x < 0 || me.x > env.W || (me.alpha < 0.5 && (last.get(me) < 0.02 * env.W || last.get(me) > 0.98 * env.W))) saw.out.add(id);
          if (me.alpha < 0.5) (saw.out.has(id) ? saw.popped : saw.hidden).add(id);
        }
        if (during?.(world, her, other, D, paw)) return true;
        return !duelOn() && [her, ...all].every(me => me.idle);
      }, 60000);
    } finally { Math.random = random; }
    // (At Still nobody is evil: only now.)
    if (evil) for (const id of ['bastet', foe]) world.runtime.setCompanion(id, { activity: 'still' });
    await world.play(3000);
    assert.deepEqual([world.errors.map(e => e.stack ?? String(e)), [...props].map(p => p.kind)], [[], []]);
    saw.after = [her, ...all].map(me => [me.design.id, me.alpha, me.jump, me.tint ?? null, me.s, !!me.anchor && !me.moving, !!me.evil]);
    return saw;
  } finally { greatpaw.ultra = ultra; await world.close(); }
}
const well = ids => ids.map(id => [id, 1, 0, null, 4, true, false]);

test('the gods\' rule holds for her: she wins, with the paw or with a blow', async () => {
  const won = await fought({ roll: rollFor({ big: true, together: false, help: false }, { god: 'bastet' }) });
  assert.equal(won.D.favor.god.design.id, 'bastet');
  assert.deepEqual([won.D.favor.winner.design.id, won.D.result.winner.design.id, won.paw, won.D.ultra.by.design.id], ['bastet', 'bastet', true, 'bastet']);
  assert.deepEqual([[...won.out], [...won.hidden], won.after], [['bit'], [], well(['bastet', 'bit'])], 'off the screen, never out of reach, and back');
  assert.equal(won.larger, 4, 'she stays as large as she is');
  assert.deepEqual(won.strikes.map(({ id, took, x }) => [id, took, x > 600 && x < 1400]), [['bit', true, true]], 'struck by the slap, where it stands');
  const blow = await fought({ roll: rollFor({ big: false, together: false, help: false }, { god: 'bastet' }) });
  assert.deepEqual([blow.D.favor.winner.design.id, blow.D.result.winner.design.id, blow.paw, blow.D.ultra], ['bastet', 'bastet', false, null]);
  assert.deepEqual(blow.after, well(['bastet', 'bit']));
});

test('between two frames it is where one sees it: the duel leaves it alone until it is back, and then it sits there', async () => {
  const places = [];
  let drawn = null, sat = false;
  const saw = await fought({ roll: 0.5, during(world, her, other, D, paw) {
    if (paw && !drawn) {
      drawn = [];
      paw.ahead.push(() => { drawn = [other.x, other.y - other.jump]; });
      // (Right before a frame is drawn, when clicks and what lies in front of whom have been worked out.)
      world.runtime.on('draw', () => { const grip = D.f.get(other).heldBy; if (grip && !grip.done) places.push([[other.x, other.y - other.jump], drawn]); });
    }
    if (D.f.get(other).down && D.ultra.on) { sat ||= !!other.pose.sit; assert.ok(other.anchor && !other.moving && other.alpha === 1 && other.x < env.W, 'on its feet again'); }
  } });
  assert.ok(places.length > 60, `${places.length} frames`);
  for (const [now, then] of places) assert.deepEqual(now, then);
  assert.ok(sat, 'dazed, once it is back');
  assert.deepEqual(saw.after, well(['bastet', 'bit']));
});

test('an evil opponent is hit on contact and cannot go down in the paw', async () => {
  let seen = null, watching = false;
  const saw = await fought({ foe: 'duck', roll: 0.5, evil: true, during(world, her, other, D, paw) {
    if (!paw || watching) return;
    watching = true;
    paw.ahead.push(() => { if (!seen && paw.light > 0) seen = [!!other.evil, other.alpha, other.pose.eyes, !!D.f.get(other).struck]; });
  } });
  assert.equal(saw.D.friendly, false);
  assert.deepEqual([saw.D.result.winner.design.id, saw.D.result.ko, [...saw.out], [...saw.hidden]], ['bastet', true, ['duck'], []], 'it is off the screen before it pops');
  assert.deepEqual(seen, [true, 1, 'closed', true], 'hit already and still flying as itself');
  assert.equal(saw.strikes.length, 1);
  assert.ok(saw.strikes[0].took && saw.strikes[0].x > 0 && saw.strikes[0].x < env.W, 'hit on screen');
  assert.deepEqual(saw.after, well(['bastet', 'duck']));
});

test('those who watch fly off with it, and come back by themselves', async () => {
  const fans = ['duck', 'terminal'], saw = await fought({ roll: 0.3, fans });
  assert.deepEqual([saw.D.ultra.targets.length, saw.D.ultra.struck.size], [3, 3]);
  assert.deepEqual(saw.out, new Set(['bit', ...fans]));
  assert.deepEqual([[...saw.hidden], saw.popped], [[], new Set(['bit', ...fans])], 'all of them themselves for as long as one sees them');
  assert.deepEqual(saw.after, well(['bastet', 'bit', ...fans]));
});

test('a watcher comes back to its feet if the duel is cut on the frame it would pop', async () => {
  const fan = 'terminal', options = { roll: 0.3, fans: [fan] };
  let poppedAt = null;
  await fought({ ...options, during(world) {
    if (world.me(fan).alpha === 0) poppedAt ??= world.now;
  } });
  assert.ok(poppedAt, 'the uninterrupted watcher goes out of sight');
  let cut = false;
  const saw = await fought({ ...options, during(world, her, other, D, paw) {
    if (cut || world.now < poppedAt - 16) return;
    assert.equal(world.me(fan).alpha, 1);
    assert.ok(paw && D.ultra.struck.has(world.me(fan)), 'the hit was decided before the flight');
    world.runtime.commands.run(her, async () => {});
    cut = true;
  } });
  assert.ok(cut);
  assert.deepEqual(saw.strikes.filter(({ id }) => id === fan).map(q => q.took), [true]);
  assert.deepEqual(saw.after.at(-1), well([fan])[0]);
});

test('a watcher that begins another run and returns is skipped at the slap and at the end', async () => {
  const fan = 'terminal';
  let began = 0, rejoined = false, changed = false, watchedThen = false;
  const saw = await fought({ roll: 0.3, fans: [fan], during(world, her, other, D) {
    if (!D.ultra) return;
    began ||= world.now;
    const watcher = world.me(fan);
    if (!changed && world.now - began >= 1200) {
      assert.ok(D.ultra.targets.includes(watcher));
      changed = true;
      world.runtime.commands.run(watcher, g => {
        world.place(fan, 'floor', 150);
        rejoined = true;
        return watch(g, D);
      });
    }
    if (rejoined && D.watchers.has(watcher)) assert.equal(watcher.alpha, 1);
    if (rejoined && D.ultra.struck.has(other)) watchedThen ||= D.watchers.has(watcher);
  } });
  assert.ok(watchedThen, 'the new watch run was active at the slap');
  assert.equal(saw.D.ultra.struck.has(saw.D.ultra.targets[1]), false, 'the duel refused the stale target');
  assert.deepEqual(saw.strikes.filter(({ id }) => id === fan).map(q => q.took), [false], 'asked once for the old run');
  assert.deepEqual(saw.after.at(-1), well([fan])[0]);
});

test('she is picked up in the middle of a bat, of the pull or of the slap: whoever is up there comes down once', async () => {
  for (const when of [1900, 3250, 4600]) {
    let falls = null, began = 0, up = 0;
    const saw = await fought({ roll: 0.5, more: { surfaces: [] }, during(world, her, other, D) {
      if (D.ultra) began ||= world.now;
      if (falls || !began || world.now < began + when || other.y - other.jump > 860) return false;
      falls = new Set(); up = other.y - other.jump;
      const drop = world.pickUp('bastet');
      let fall = other.fall;
      Object.defineProperty(other, 'fall', { configurable: true, enumerable: true, get: () => fall, set(to) { fall = to; if (to) falls.add(to); } });
      queueMicrotask(drop);
      return false;
    } });
    assert.ok(falls && up < 860, `${when}: it is up in the air as she is picked up`);
    assert.equal(falls.size, 1, `${when}: it falls ${falls.size} times`);
    assert.deepEqual(saw.after, well(['bastet', 'bit']));
  }
});

test('she is picked up or taken off while the other is beyond the edge: it is back on the screen', async () => {
  for (const [how, where] of [['picked', 'half out'], ['picked', 'out of sight'], ['removed', 'half out'], ['removed', 'out of sight']]) {
    let cut = false, home = 0;
    const saw = await fought({ roll: 0.5, more: { surfaces: [] }, during(world, her, other) {
      if (cut) { home ||= other.x > 0 && other.x < env.W && other.alpha === 1 ? world.now : 0; return how === 'removed' && !duelOn() && other.idle; }
      if (where === 'half out' ? other.x <= env.W - 20 : other.alpha === 1) return false;
      cut = true;
      if (how === 'picked') queueMicrotask(world.pickUp('bastet')); else world.runtime.setOnScreen('bastet', false);
      return false;
    } });
    assert.ok(cut && home, `${how}, ${where}`);
    assert.deepEqual(saw.after[1], well(['bit'])[0], `${how}, ${where}`);
  }
});

// Whether it shines, whatever its own colors are.
const shines = me => !!me.tint && ['#3366CC', '#FFD040', '#FFFBEA'].some(color => me.tint(color) !== color);
test('the light of the hit comes with the slap, not with the pat before it', async () => {
  for (const more of [{ roll: 0.5 }, { foe: 'duck', roll: 0.5, evil: true }, { roll: 0.3, fans: ['duck', 'terminal'] }]) {
    const pats = new Map(), slaps = new Map();
    let slapped = false;
    const saw = await fought({ ...more, during(world, her, other, D, paw) {
      if (!paw || !D.ultra) return;
      slapped ||= paw.blur;
      for (const me of D.ultra.targets) if (D.ultra.struck.has(me) && me.alpha > 0.5 && D.ultra.on) {
        const seen = slapped ? slaps : pats, all = seen.get(me) ?? seen.set(me, []).get(me);
        // (In the paw's last frames of the slap it gets to one after the other.)
        if (!slapped || me.pose.eyes === 'closed') all.push(shines(me));
      }
    } });
    const ids = [more.foe ?? 'bit', ...more.fans ?? []];
    assert.deepEqual(new Set([...pats.keys()].map(me => me.design.id)), new Set(ids));
    for (const [me, all] of pats) assert.ok(all.length > 60 && !all.some(Boolean), `${me.design.id} only plays in ${all.length} frames, and shines in ${all.filter(Boolean).length} of them`);
    for (const [me, all] of slaps) assert.ok(all.length > 5 && all.slice(0, 5).every(Boolean), `${me.design.id} is slapped, and shines: ${all.slice(0, 5)}`);
    assert.equal(slaps.size, ids.length);
    assert.deepEqual(saw.after, well(['bastet', ...ids]));
  }
});

test('one that watches and gets something else to do in the paw, or as it is slapped, keeps no light', async () => {
  const fan = 'terminal';
  for (const when of ['pat', 'slap']) {
    let since = 0, left = null;
    const saw = await fought({ roll: 0.3, fans: [fan], during(world, her, other, D, paw) {
      const me = world.me(fan);
      if (!since && paw && D.ultra.struck.has(me) && (when === 'pat' || (paw.blur && shines(me)))) {
        since = world.now;
        world.runtime.commands.run(me, async g => { for (const t0 = world.now; world.now < t0 + 3000;) await tick(g); });
      }
      if (since && world.now > since + 100 && world.now < since + 2900) left ??= me.tint ?? 'none';
    } });
    assert.ok(since, when);
    assert.equal(left, 'none', `called away at the ${when}`);
    assert.deepEqual(saw.after.at(-1), well([fan])[0]);
  }
});
