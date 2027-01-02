// Interrupt a move while it has something on screen, before it can finish or fade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, stage, run } from './soak/interrupt.mjs';

const E = await open();
await E.loadAbilities(E.designs);
const { wait, tick, clockNow, animate } = await import('../engine/core.js');
const { sleep } = await import('../engine/acts.js');
const { show } = await import('../engine/abilities/goo.js');
const until = async check => assert.ok(await run(30000, check), String(check));
const stop = (rt, me) => rt.commands.run(me, async () => {});
const prop = kind => [...E.props].find(p => p.kind === kind);

async function scene(ids, check) {
  const { rt, input } = await stage(E, ids, 'interrupt', 0.5);
  const failures = [];
  rt.on('change', change => { if (change.type === 'failed') failures.push(change); });
  try {
    await until(() => rt.inspect.cast.every(o => o.idle));
    await check(rt, ids.map(id => rt.inspect.all[id]), input);
    assert.deepEqual(failures, []);
  } finally {
    let done = false;
    rt.destroy().then(() => { done = true; });
    await until(() => done);
  }
}

for (const asleep of [false, true]) test('Slime keeps its find when cut ' + (asleep ? 'asleep' : 'melting'), () =>
  scene(['slime'], async (rt, [me]) => {
    show(me, 'duck');
    const before = me.pose.swap;
    rt.commands.run(me, g => sleep(g, () => false));
    await until(() => asleep ? me.sleeping : prop('find'));
    assert.notDeepEqual(me.pose.swap, before);
    stop(rt, me);
    await run(500);
    assert.deepEqual(me.pose.swap, before);
  }));

const { asOne } = await import('../engine/core.js');
const { coat } = await import('../engine/abilities/paintover.js');
const idle = name => g => E.ability(name).idle(g);
const pair = (rt, members, script) => rt.commands.runGroup(members, asOne(script));
const attack = name => ([g, other]) => E.ability(name).moves[1].move.attack(g, { foe: other.me, connected: true, x: other.me.x, y: other.me.y, s: other.me.s });

for (const cut of ['remove', 'replace', 'hold']) test('Paint loses its friend at the brush: ' + cut, () =>
  scene(['paint', 'duck'], async (rt, [me, o]) => {
    rt.commands.run(me, idle('paintover'));
    await until(() => prop('brush'));
    if (cut === 'remove') rt.commands.remove('duck');
    if (cut === 'replace') stop(rt, o);
    if (cut === 'hold') rt.commands.hold('duck', { x: o.x, y: o.y, pointerId: 2 });
    assert.equal(await run(5000, () => !!o.look.coat), false);
  }));

const { touch } = await import('../engine/abilities/hornmagic.js');
const { goldenTouch } = await import('../engine/abilities/midastouch.js');
const { admire } = await import('../engine/abilities/secretcolors.js');
const { thinking } = await import('../engine/abilities/noodling.js');
const { knighted } = await import('../engine/abilities/newrole.js');
for (const [id, script, solo = false] of [
  ['unicorn', gs => touch(...gs)], ['midas', gs => goldenTouch(...gs)],
  ['mantis-shrimp', admire], ['clawd', ([g]) => thinking(g, { big: true }), true], ['discord', knighted],
  ['discord', ([g]) => idle('newrole')(g), true], ['usb', attack('usbfight')], ['gingerbread', attack('gumdrop')],
]) test(id + ' leaves no incomplete coat ' + (solo ? 'on itself' : 'on a friend'), () =>
  scene(solo ? [id] : [id, 'duck'], async (rt, members) => {
    const target = members.at(-1), before = target.look;
    pair(rt, members, script);
    await until(() => target.look.coat?.progress >= 0.4);
    assert.ok(target.look.coat.progress < 1);
    stop(rt, id === 'unicorn' ? target : members[0]);
    await run(100);
    assert.equal(target.look, before);
  }));

// Paint never takes over its friend's run. The two can be interrupted independently.
for (const cut of ['painter', 'friend']) test('paint stops mid-stroke on a change of ' + cut, () =>
  scene(['paint', 'duck'], async (rt, [me, o]) => {
    const before = o.look;
    rt.commands.run(me, idle('paintover'));
    await until(() => o.look.coat?.progress >= 0.4);
    assert.ok(o.look.coat.progress < 1);
    stop(rt, cut === 'painter' ? me : o);
    await run(100);
    assert.equal(o.look, before);
  }));
// Walking on is no interruption: its rest was just over.
const walksOn = when => async g => { while (!when()) await tick(g); await E.travel.travelTo({ ...g.me.anchor, dx: 300, rest: 'stand' }, g, 'walk'); };
test('a friend that walks on under the brush gets all of its coat', () => scene(['paint', 'duck'], async (rt, [me, o]) => {
  rt.commands.run(o, walksOn(() => o.look.coat?.progress >= 0.4));
  rt.commands.run(me, idle('paintover'));
  await until(() => o.look.coat?.progress >= 0.4);
  const { coat } = o.look;
  await until(() => o.moving);
  assert.ok(coat.progress < 1);
  await until(() => coat.progress === 1);
  assert.equal(o.look.coat, coat);
}));
test('a container whose friend walks on before it lands opens all the same, and fades', () => scene(['docker', 'duck'], async (rt, [me, o]) => {
  rt.commands.run(o, walksOn(() => prop('container')));
  rt.commands.run(me, idle('ship'));
  await until(() => prop('container'));
  const box = prop('container');
  let least = 1;
  await until(() => { least = Math.min(least, box.alpha); return !E.props.has(box); });
  assert.ok(least < 0.1, `it went at ${least}`);
  assert.equal(o.pose.eyes, 'center');
}));

test('finished paint stays through the bow and fades on its own clock', () => scene(['paint', 'duck'], async (rt, [me, o]) => {
  const before = o.look;
  rt.commands.run(me, idle('paintover'));
  await until(() => o.look.coat?.progress === 1);
  const coat = o.look.coat;
  stop(rt, me);
  await run(500);
  assert.equal(o.look.coat, coat);
  await run(coat.until - clockNow() + 200);
  assert.equal(o.look, before);
}));

test('an interrupted coat cannot remove a later one', () => scene(['paint', 'duck'], async (rt, [me, o]) => {
  rt.commands.run(me, idle('paintover'));
  await until(() => o.look.coat?.progress > 0.3);
  const fresh = coat(o, 'gold', 5000);
  fresh.progress = 1;
  stop(rt, me);
  await run(500);
  assert.equal(o.look.coat, fresh);
}));

const replace = (rt, o, eyes = 'wide') => rt.commands.run(o, g => {
  o.pose.eyes = eyes;
  o.rot = 0.4;
  o.bob = 20;
  return wait(20000, g);
});
test('a domino leaves during the wink', () => scene(['panda', 'duck', 'clawd'], async (rt, [me, o]) => {
  rt.commands.run(me, idle('dominoes'));
  await until(() => me.pose.blink && !o.idle && !o.moving && o.pose.eyes !== 'center' && me.pose.eyes === 'center');
  replace(rt, o);
  await run(1500);
  assert.deepEqual([o.rot, o.pose.eyes], [0.4, 'wide']);
}));

const { carryOff } = await import('../engine/abilities/rounds.js');
const { filed } = await import('../engine/abilities/filefriend.js');
const { travelTo } = await import('../engine/travel.js');
const door = ([g]) => travelTo({ ledge: E.world.FLOOR, dx: 900, rest: 'stand' }, g, 'paintdoor');
for (const [ids, move] of [[['paint'], door], [['krampus', 'duck'], gs => carryOff(...gs)], [['explorer', 'byte'], filed]]) {
  test(ids[0] + ' restores size in the hand', () => scene(ids, async (rt, members, input) => {
    const o = members.at(-1);
    pair(rt, members, move);
    await until(() => o.s < 5);
    assert.ok(rt.commands.hold(o.design.id, { x: 700, y: 400, pointerId: 2 }));
    assert.equal(o.y, 400 + (o.shape.bh + o.shape.leg) * 5);
    await run(500);
    assert.ok(o.held);
    assert.equal(o.s, 5);
    rt.setOptions({ size: 6 });
    await run(100);
    assert.equal(o.s, 6);
    input({ type: 'up', x: 700, y: 400, pointerId: 2 });
    await until(() => o.idle && !!o.anchor);
    assert.equal(o.s, 6);
  }));
  // (The host's hold sets the size itself; a press goes another way.)
  test(ids[0] + ' restores size under the mouse', () => scene(ids, async (rt, members, input) => {
    const o = members.at(-1);
    pair(rt, members, move);
    await until(() => o.s < 4.5 && o.alpha > 0.5);
    const at = { x: o.x, y: o.y - 3 * o.s, pointerId: 2, pointerType: 'mouse', button: 0 };
    input({ ...at, type: 'move' }); input({ ...at, type: 'down' });
    input({ ...at, type: 'move', x: at.x + 30, y: at.y - 30 });
    await run(100);
    assert.ok(o.held);
    assert.equal(o.s, 5);
  }));
}

test('a new design comes where a move was carrying the old one', () => scene(['duck'], async (rt, [me]) => {
  const from = me.x;
  rt.commands.run(me, async g => { me.moving = true; await animate(20000, g, t => { me.x = from + 400 * t; }); });
  await until(() => me.x > from + 150);
  let done = false;
  rt.replaceDesign('duck', E.designs.duck).then(() => { done = true; });
  await until(() => done);
  const now = rt.inspect.all.duck;
  assert.notEqual(now, me);
  assert.ok(Math.abs(now.x - me.x) < 20, `${now.x} instead of ${me.x}`);
}));

const { chase } = await import('../engine/pointer-moves.js');
const { ledBy } = await import('../engine/core.js');
const { createMotion } = await import('../desktop/app/pacing.js');
for (const event of [{ type: 'key' }, { type: 'activity' }, { type: 'activity', wheel: true }]) {
  test('Cursor stops drawing its trail after ' + (event.wheel ? 'scroll' : event.type), () => scene(['cursor'], async (rt, [me], input) => {
    const point = { x: me.x + 300, y: me.y - 100, pointerType: 'mouse' };
    input({ ...point, type: 'move' });
    rt.commands.run(me, g => chase(g));
    await until(() => prop('pointerTrail')?.ghosts.length);
    input({ ...point, ...event });
    await until(() => me.idle);
    await run(500);
    assert.ok(!prop('pointerTrail'));
    const level = createMotion({ inspect: rt.inspect, now: clockNow });
    level();
    await run(500);
    assert.ok(!['active', 'fast'].includes(level()));
  }));
}

const { charge, runDown } = await import('../engine/abilities/robotparts.js');
const nap = g => sleep(g, () => false);
test('Beep unplugs even when the first battery reading is much later', () => scene(['robot'], async (rt, [me]) => {
  runDown(me, 0.1);
  rt.commands.run(me, nap);
  await until(() => me.sleeping && me.nextSpark > 0);
  rt.pause();
  stop(rt, me);
  await run(100);
  rt.resume();
  await run(16000);
  assert.ok(charge(me) < 0.2);
  assert.equal(me.nextSpark, 0);
}));

test('Clawd leaves before Ferris arrives', () => scene(['ferris', 'clawd'], async (rt, [me, o]) => {
  E.travel.arrive(me, { ...me.anchor, dx: 120 });
  rt.commands.run(me, idle('race'));
  await until(() => me.moving && o.moving);
  await until(() => !o.moving && me.moving);
  replace(rt, o);
  await until(() => me.idle);
  assert.equal(o.pose.eyes, 'wide');
}));

test('the countdown ends when Clawd leaves the starting line', () => scene(['ferris', 'clawd'], async (rt, [me, o]) => {
  rt.commands.run(me, idle('race'));
  await until(() => o.moving);
  await until(() => !o.moving && !me.moving);
  await run(500);
  E.fx.clear();
  replace(rt, o);
  assert.equal(await run(2000, () => E.fx.count() > 0), false);
  assert.equal(o.pose.eyes, 'wide');
}));

for (const [id, key] of [['docker', 'ship'], ['discord', 'ping'], ['packet', 'pingpong']]) {
  test(id + ' releases only its own glance on cancellation', () => scene([id, 'duck'], async (rt, [me, o]) => {
    o.pose.eyes = 'down';
    rt.commands.run(me, idle(key));
    await until(() => o.pose.eyes !== 'down');
    stop(rt, me);
    await run(300);
    assert.equal(o.pose.eyes, 'down');
  }));
  test(id + ' leaves a later gaze alone', () => scene([id, 'duck'], async (rt, [me, o]) => {
    rt.commands.run(me, idle(key));
    await until(() => o.pose.eyes !== 'center');
    if (key === 'pingpong') await until(() => prop('pong')?.k > 0);
    replace(rt, o, 'up');
    await run(200);
    if (key !== 'ship') stop(rt, me);
    await run(2500);
    assert.equal(o.pose.eyes, 'up');
  }));
  test(id + ' loses its recipient before landing', () => scene([id, 'duck'], async (rt, [me, o]) => {
    rt.commands.run(me, idle(key));
    await run(350);
    replace(rt, o);
    await run(100);
    assert.equal(await run(3000, () => o.pose.eyes !== 'wide'), false);
  }));
}

const { shakeEveryone } = await import('../engine/abilities/quake.js');
for (const next of [true, false]) test('a later bob survives shaking and its cleanup in ' + (next ? 'another run' : 'the same run'), () => scene(['poseidon', 'duck'], async (rt, [me, o]) => {
  rt.commands.run(me, g => shakeEveryone(me, g, 2000));
  await until(() => o.bob);
  if (next) replace(rt, o);
  else o.bob = 20;
  await run(500);
  assert.equal(o.bob, 20);
  stop(rt, me);
  await run(200);
  assert.equal(o.bob, 20);
}));

const { startle } = await import('../engine/abilities/warcry.js');
const { lookUp } = await import('../engine/abilities/playerfirework.js');
for (const [reaction, eyes] of [[startle, 'wide'], [lookUp, 'up']]) {
  for (const next of [eyes, 'down']) test(reaction.name + ' leaves the next run looking ' + next, () => scene(['clawd', 'duck'], async (rt, [me, o]) => {
    reaction(me);
    assert.equal(o.pose.eyes, eyes);
    replace(rt, o, next);
    await run(1200);
    assert.equal(o.pose.eyes, next);
  }));
}
test('a second startle gets its full time', () => scene(['clawd', 'duck'], async (rt, [me, o]) => {
  startle(me);
  await run(500);
  startle(me);
  await run(550);
  assert.equal(o.pose.eyes, 'wide');
  await run(500);
  assert.equal(o.pose.eyes, 'center');
}));

const { duckOff } = await import('../engine/abilities/playerplunge.js');
for (const replaced of [false, true]) test('the duck leaves an occupied arm alone' + (replaced ? ' after replacement' : ''), () =>
  scene(['clawd', 'duck'], async (rt, [me, o]) => {
    const duck = { owner: me, at: () => ({ x: me.x, y: me.y - 60 }) };
    rt.commands.run(me, g => duckOff(g, duck));
    await run(155);
    if (replaced) { replace(rt, o); await run(50); }
    o.pose.armL = 'hold';
    await run(1400);
    if (replaced) { assert.ok(!duck.on); assert.equal(o.pose.eyes, 'wide'); }
    else assert.equal(duck.on, o);
    assert.equal(o.pose.armL, 'hold');
  }));

for (const sleeper of [true, false]) test('Baku loses ' + (sleeper ? 'a sleeper' : 'a volunteer') + ' on the way', () =>
  scene(['baku', 'duck'], async (rt, [me, o]) => {
    if (sleeper) o.sleeping = true;
    rt.commands.run(me, idle('dreameat'));
    await until(() => me.moving);
    if (sleeper) rt.commands.remove('duck'); else replace(rt, o);
    assert.equal(await run(8000, () => !!prop('dream')), false);
    assert.equal(o.dreamAt, undefined);
  }));

test('an Android antenna twitch is never a Baku visit', () => scene(['baku', 'android'], async (rt, [me, o]) => {
  for (let i = 0; i < 2; i++) {
    rt.commands.run(o, nap);
    await until(() => o.sleeping);
    assert.equal(o.dreamAt, undefined);
    if (!i) { stop(rt, o); await run(500); assert.ok(!o.twitchAt && !o.twitchEnd); }
  }
  rt.commands.run(me, idle('dreameat'));
  await until(() => !!o.dreamAt);
}));

test('a scent stops when its sleeper leaves', () => scene(['coffee', 'duck'], async (rt, [me, o]) => {
  o.sleeping = true;
  rt.commands.run(me, idle('aroma'));
  await until(() => prop('scent'));
  await run(400);
  rt.commands.remove('duck');
  await run(100);
  assert.ok(!prop('scent'));
  await run(3000);
  assert.ok(!o.wakeRequest);
}));

test('a removed passenger is free even before returning', () => scene(['krampus', 'duck'], async (rt, members) => {
  const o = members[1];
  pair(rt, members, gs => carryOff(...gs));
  await until(() => o.s < 5 && o.carrier);
  rt.commands.remove('duck');
  await run(500);
  assert.deepEqual([o.moving, o.carrier, o.s], [false, null, 5]);
  rt.setOnScreen('duck', true);
  await until(() => rt.inspect.cast.includes(o) && o.idle);
  rt.commands.run(o, nap);
  await until(() => o.sleeping);
  rt.commands.remove('duck');
  assert.equal(o.sleeping, false);
  rt.setOnScreen('duck', true);
  await until(() => rt.inspect.cast.includes(o) && o.idle);
  assert.ok(!o.sleeping && !o.moving && !o.carrier);
}));

const { peelOn } = await import('../engine/abilities/bananapeel.js');
for (const removed of [true, false]) test('an ownerless peel goes on ' + (removed ? 'departure' : 'hidden expiry'), () => scene(['raccoon', 'duck'], async (rt, [me]) => {
  const peel = Object.assign(peelOn(me), { owner: null, me });
  if (removed) rt.commands.remove('raccoon'); else me.alpha = 0;
  await run(removed ? 200 : 7000);
  assert.ok(!E.props.has(peel));
}));

const { share } = await import('../engine/abilities/robinshare.js');
test('the bush and the third companion are released during pause', () => scene(['robin-hood', 'duck', 'clawd'], async (rt, members) => {
  rt.commands.runGroup(members, ledBy(share));
  await until(() => prop('bush'));
  rt.pause();
  const gen = members[2].gen;
  stop(rt, members[1]);
  await run(100);
  assert.ok(!prop('bush'));
  assert.ok(members[2].gen > gen);
  rt.resume();
}));

const { slipIn } = await import('../engine/abilities/mimic.js');
for (const rising of [false, true]) test('Dusk loses its model while ' + (rising ? 'rising' : 'approaching'), () => scene(['loose-shadow', 'duck'], async (rt, [me, o]) => {
  let shadow;
  rt.commands.run(me, async g => { shadow = await slipIn(g, o, -1); });
  await until(() => rising ? prop('shadowOf') : me.moving);
  replace(rt, o);
  await until(() => me.idle);
  assert.equal(shadow, null);
  assert.ok(!prop('shadowOf'));
  assert.equal(me.alpha, 1);
}));

test('Dusk releases the spot under a departed friend', () => scene(['loose-shadow', 'duck'], async (rt, [me, o]) => {
  rt.commands.run(me, nap);
  await until(() => me.sleeping && me.beneath === o);
  rt.commands.remove('duck');
  await run(100);
  assert.equal(me.beneath, null);
}));

const { createLooks } = await import('../engine/apart.js');
test('a new run can step aside even over a sleeping shadow', () => scene(['loose-shadow', 'duck'], async (rt, [me, o]) => {
  rt.commands.run(me, nap);
  await until(() => me.sleeping && me.beneath === o);
  const look = createLooks(who => who === o ? 2 : 0);
  const check = () => {
    o.staysUntil = 0;
    me.bbox = o.bbox;
    for (let i = 0; i < 3; i++) look(clockNow() + i * 700);
    return o.aside;
  };
  assert.equal(check(), false);
  stop(rt, o);
  await run(2200);
  assert.equal(check(), true);
}));

const { exchange, giftOf } = await import('../engine/abilities/playergift.js');
for (const index of [0, 1]) test('no exchanged block survives the departure of player ' + index, () => scene(['clawd', 'duck'], async (rt, members) => {
  exchange(...members);
  const id = members[index].design.id;
  rt.commands.remove(id);
  rt.setOnScreen(id, true);
  await until(() => rt.inspect.cast.includes(members[index]));
  for (const o of members) assert.equal(giftOf(o), null);
}));

const { gift } = await import('../engine/abilities/knit.js');
const { wearAWhile } = await import('../engine/abilities/wearawhile.js');
for (const id of ['spider', 'axolotl']) for (const competing of [false, true]) test(id + ' loses a gift in flight to ' + (competing ? 'another gift' : 'a departure'), () =>
  scene([id, 'duck'], async (rt, [me, o]) => {
    rt.commands.run(me, id === 'spider' ? g => gift(g, o) : idle('regrow'));
    if (id === 'spider') { await until(() => prop('woolhat')); await run(700); }
    else {
      await until(() => prop('gill'));
      const px = prop('gill').px;
      await until(() => prop('gill') && prop('gill').px !== px);
    }
    if (competing) wearAWhile(o, o, [[0, 0, '#FFFFFF']], 6000);
    else { rt.commands.remove('duck'); await run(75); rt.setOnScreen('duck', true); }
    await run(1600);
    assert.equal([...E.props].filter(p => p.kind === 'worn').length, Number(competing));
    assert.ok(!me.gaveAt);
  }));

const { lateHello } = await import('../engine/abilities/latereply.js');
for (const leaves of [true, false]) test('Lag has a late reply after ' + (leaves ? 'no departure only' : 'an ordinary action'), () =>
  scene(['lag', 'duck'], async (rt, members) => {
    const [me] = members;
    pair(rt, members, lateHello);
    await until(() => prop('loadingRing'));
    await until(() => me.idle);
    if (leaves) { rt.commands.remove('lag'); await run(75); rt.setOnScreen('lag', true); }
    else stop(rt, me);
    assert.equal(await run(40000, () => prop('speech')?.owner === me), !leaves);
  }));

const { court } = await import('../engine/abilities/catcourt.js');
const { fallInARow } = await import('../engine/abilities/dominoes.js');
const { spell } = await import('../engine/abilities/spellword.js');
const { nothingThere } = await import('../engine/abilities/justalog.js');
const { danse } = await import('../engine/abilities/dansemacabre.js');
const { hooks } = await import('../engine/acts.js');

for (const [ids, move, during] of [
  [['panda', 'duck', 'clawd'], fallInARow, me => Math.abs(me.rot) > 0.1],
  [['bastet', 'duck', 'clawd'], court, (me, o) => o.moving],
  [['glyph'], gs => spell(gs, 'HI'), () => prop('letterTile')?.glow === 1],
]) test(ids[0] + ' emits nothing after the leader leaves the group', () => scene(ids, async (rt, members) => {
  rt.commands.runGroup(members, ledBy(move));
  await until(() => during(...members));
  E.fx.clear();
  stop(rt, members[0]);
  await run(100);
  assert.equal(E.fx.count(), 0);
}));

for (const friend of [true, false]) test('Nessie can finish the joke only if ' + (friend ? 'the friend leaves' : 'the leader stays'), () =>
  scene(['nessie', 'duck'], async (rt, members) => {
    const [me, o] = members;
    rt.commands.runGroup(members, ledBy(nothingThere));
    const speaking = () => prop('speech')?.owner === o;
    await until(speaking);
    await until(() => !speaking());
    await until(speaking);
    E.fx.clear();
    stop(rt, friend ? o : me);
    await run(200);
    assert.equal(E.fx.count() > 0, friend);
  }));

for (const [id, move] of [['bastet', court], ['skeleton', danse]]) test(id + ' skips a replaced guest on later beats', () =>
  scene([id, 'duck', 'clawd'], async (rt, members) => {
    const [me, o] = members;
    rt.commands.runGroup(members, ledBy(move));
    if (move === court) {
      await until(() => o.moving);
      await until(() => !o.moving && me.pose.eyes === 'closed');
    } else await until(() => me.moving && o.moving);
    const xs = [], behind = hooks.effectBehind;
    hooks.effectBehind = (x, y) => { xs.push(x); return behind?.(x, y); };
    try {
      rt.commands.run(o, g => {
        E.travel.arrive(o, { ...me.anchor, dx: 50 });
        return wait(5000, g);
      });
      await run(1500);
      assert.ok(xs.length);
      assert.equal(o.x, 250);
      assert.ok(!xs.includes(o.x));
    } finally { hooks.effectBehind = behind; }
  }));

const { giggle } = await import('../engine/abilities/spook.js');
const { laugh } = await import('../engine/abilities/snowballfight.js');
for (const [move, at] of [[giggle, 75], [giggle, 400], [laugh, 75]]) test(move.name + ' cannot emit after a cut at ' + at, () => scene(['ghost'], async (rt, [me]) => {
  rt.commands.run(me, g => move(g));
  await run(at);
  E.fx.clear();
  rt.commands.run(me, g => {
    E.travel.arrive(me, { ...me.anchor, dx: 100 });
    return wait(2000, g);
  });
  assert.equal(await run(800, () => E.fx.count() > 0), false);
}));

for (const n of [1, 2]) test('a later nap gets no leftover Zs after ' + n, () => scene(['lag'], async (rt, [me]) => {
  rt.commands.run(me, nap);
  await until(() => me.sleeping);
  E.fx.clear();
  await until(() => E.fx.count() >= n);
  E.fx.clear();
  rt.commands.run(me, g => { me.sleeping = true; return wait(1000, g); });
  assert.equal(await run(450, () => E.fx.count() > 0), false);
}));

const { onNaughty } = await import('../engine/abilities/nicelist.js');
test('Santa drops a name that left at the cross', () => scene(['santa', 'duck'], async (rt, [me, o]) => {
  const calls = [], tell = (...args) => calls.push(args);
  onNaughty.add(tell);
  // With autonomous play off, the director ends every spell before each drawing.
  const endSpell = rt.on('frame', () => { o.evil = { until: Infinity }; });
  try {
    rt.commands.run(me, idle('nicelist'));
    await until(() => prop('list')?.crosses.length);
    endSpell();
    rt.commands.remove('duck');
    assert.equal(await run(2500, () => !!prop('speech') || !!prop('coal')), false);
    assert.equal(calls.length, 0);
  } finally { endSpell(); onNaughty.delete(tell); }
}));

test('Cursor brings its own bin if Binny leaves during the grab', () => scene(['cursor', 'recycle-bin'], async (rt, [me]) => {
  const mite = { alive: true, x: me.x + 75, y: me.y, s: me.s, alpha: 1 };
  rt.commands.run(me, g => E.ability('clickaway').moves.find(m => m.id === 'bin').move.attack(g, mite));
  await until(() => me.pose.variant === 'grab');
  assert.ok(!prop('bin'));
  rt.commands.remove('recycle-bin');
  await until(() => prop('bin'));
  const bin = prop('bin');
  await until(() => !mite.alive);
  assert.equal(mite.x, bin.x);
}));

test('the count skips the second friend if it leaves', () => scene(['bat', 'duck', 'clawd'], async (rt, [me]) => {
  rt.commands.run(me, idle('countoff'));
  await until(() => prop('count')?.words.length === 1);
  const { words } = prop('count');
  rt.commands.remove('duck');
  await until(() => me.idle);
  assert.equal(words[0].text, '1');
  assert.ok(!words.some(w => w.text === '2'));
}));

for (const [id, field] of [
  ['docker', 'nextBubble'], ['spark', 'nextSpeck'], ['baby-dragon', 'nextWisp'], ['midas', 'nextClink'],
  ['nessie', 'bubbleAt'], ['firefox', 'nextEmber'], ['spotify', 'nextLullaby'],
]) test(id + ' starts a new nap without an old deadline', () => scene([id], async (rt, [me]) => {
  rt.commands.run(me, nap);
  await until(() => me.sleeping && me[field] > clockNow());
  stop(rt, me);
  await until(() => me.idle);
  assert.ok(!me[field]);
  await run(5000);
  rt.commands.run(me, nap);
  await until(() => me.sleeping);
  assert.ok(!me[field] || me[field] > clockNow());
  await until(() => me[field] > clockNow());
}));

const { caughtOut } = await import('../engine/abilities/halfasleep.js');
test('Heinzel blinks again when the friend watching him leaves', () => scene(['heinzel', 'duck'], async (rt, members) => {
  const [me, o] = members, prior = me.nextBlink = clockNow() + 40000;
  pair(rt, members, caughtOut);
  await until(() => prop('broom')?.held === 1);
  assert.notEqual(me.nextBlink, prior);
  stop(rt, o);
  await run(100);
  assert.equal(me.nextBlink, prior);
}));

const { stick, unstick } = await import('../engine/abilities/lagparts.js');
test('two hitches on one walk release the original blink clock', () => scene(['lag'], async (rt, [me]) => {
  const prior = me.nextBlink = clockNow() + 8000;
  let again = false;
  rt.commands.run(me, async g => {
    await unstick(g, stick(g));
    stick(g);
    again = true;
    await wait(2000, g);
  });
  await until(() => again);
  assert.notEqual(me.nextBlink, prior);
  stop(rt, me);
  await run(100);
  assert.equal(me.nextBlink, prior);
}));

for (const [id, move] of [['heinzel', idle('halfasleep')], ['lag', nap]]) test(id + ' releases the blink clock', () => scene([id], async (rt, [me]) => {
  const prior = me.nextBlink = clockNow() + 8000;
  rt.commands.run(me, move);
  await until(() => id === 'lag' ? prop('loadingRing') : me.nextBlink > clockNow() + 10000);
  assert.notEqual(me.nextBlink, prior);
  stop(rt, me);
  await run(100);
  assert.equal(me.nextBlink, prior);
}));

for (const id of ['byte', 'usb', 'jack-o-lantern', 'chicken-hut', 'almost', 'excel', 'obsidian', 'vscode', 'spark', 'steam', 'corner', 'rgb', 'word', 'apollo']) {
  test(id + ' releases its drawing function even before the next frame', () => scene([id], async (rt, [me]) => {
    const drawing = () => [me.pose.swap, me.pose.patch, me.tint].filter(f => typeof f === 'function');
    const before = drawing();
    rt.commands.run(me, nap);
    await until(() => drawing().some(f => !before.includes(f)));
    rt.pause();
    stop(rt, me);
    await run(100);
    assert.deepEqual(drawing(), before);
    rt.resume();
  }));
}

for (const [name, move] of [
  ...['stuck99', 'timeleft', 'needapush', 'fullatlast'].map(name => [name, idle(name)]),
  ['fillup', g => travelTo({ ...g.me.anchor, dx: 900 }, g, 'walk')],
  ['transfer', g => travelTo({ ledge: E.world.FLOOR, dx: 900, rest: 'stand' }, g, 'transfer')],
  ['lastpercent', g => E.ability('lastpercent').attack(g, { x: g.me.x + 120 })],
]) test(name + ' releases both drawing functions', () => scene(['almost'], async (rt, [me]) => {
  rt.commands.run(me, move);
  await until(() => typeof me.pose.patch === 'function' && typeof me.pose.swap === 'function');
  stop(rt, me);
  await run(150);
  assert.ok(!me.pose.patch && !me.pose.swap);
}));

for (const cut of [false, true]) test('the fill lasts through a hop until ' + (cut ? 'pickup' : 'landing right on the goal'), () =>
  scene(['almost'], async (rt, [me]) => {
    let hopping = false;
    rt.commands.run(me, async g => {
      const ledge = me.anchor.ledge;
      const spot = me.dest = { ledge: E.world.FLOOR, dx: 900, rest: 'stand' };
      me.moving = true;
      me.anchor = null;
      await E.travel.walkOn(ledge, me.x + 60, g);
      hopping = true;
      await wait(500, g);
      E.travel.arrive(me, spot);
    });
    await until(() => hopping);
    assert.ok(me.pose.swap() && me.pose.patch());
    if (cut) rt.commands.hold('almost', { x: 700, y: 400, pointerId: 2 });
    await run(600);
    assert.ok(!me.pose.patch && !me.pose.swap);
  }));

test('ending an old fill cannot clear the new one', () => scene(['almost'], async (rt, [me]) => {
  rt.commands.run(me, idle('stuck99'));
  await until(() => typeof me.pose.patch === 'function');
  const next = me.pose.patch = () => null;
  stop(rt, me);
  await run(150);
  assert.equal(me.pose.patch, next);
  assert.ok(!me.pose.swap);
}));

const { plumpUp } = await import('../engine/abilities/drydown.js');
const { meetFriend } = await import('../engine/abilities/standtall.js');
const { sneakUp } = await import('../engine/abilities/spook.js');
const { lickAndBoo } = await import('../engine/abilities/licksurprise.js');

async function cutBeforeStars(rt, me) {
  E.fx.clear();
  rt.commands.run(me, g => {
    E.travel.arrive(me, { ...me.anchor, dx: 120 });
    return wait(1500, g);
  });
  assert.equal(await run(550, () => E.fx.count() > 0), false);
}

test('no stars follow a replaced Tardigrade', () => scene(['tardigrade'], async (rt, [me]) => {
  rt.commands.run(me, g => plumpUp(g, null, { bow: false }));
  await until(() => me.idle);
  await cutBeforeStars(rt, me);
}));

for (const friend of [true, false]) test('no stars follow Red Panda after ' + (friend ? 'a scare' : 'a belly flop'), () =>
  scene(friend ? ['red-panda', 'panda'] : ['red-panda'], async (rt, members) => {
    const [me] = members;
    if (friend) pair(rt, members, gs => meetFriend(...gs));
    else rt.commands.run(me, g => E.ability('bellyflop').attack(g, { x: me.x + 45, y: me.y, alive: false }));
    const talking = () => prop('speech')?.owner === me;
    await until(talking);
    await until(() => !talking());
    await until(talking);
    await cutBeforeStars(rt, me);
  }));

for (const friend of [false, true]) test('no hearts follow the reader of a letter ' + (friend ? 'in company' : 'alone'), () =>
  scene(friend ? ['mail', 'duck'] : ['mail'], async (rt, members) => {
    const reader = members.at(-1);
    rt.commands.run(members[0], idle('letters'));
    await until(() => prop('letter')?.look === 'open');
    const random = Math.random;
    try {
      Math.random = () => 0.3;            // a love letter
      await until(() => reader.pose.eyes === 'closed');
    } finally { Math.random = random; }
    await cutBeforeStars(rt, reader);
  }));

for (const [id, move] of [['ghost', sneakUp], ['kasa-obake', lickAndBoo]]) test(id + ' cannot send hearts to a replaced friend', () =>
  scene([id, 'duck'], async (rt, members) => {
    const [, o] = members;
    pair(rt, members, gs => move(...gs));
    await until(() => prop('boo'));
    const random = Math.random;
    try {
      Math.random = () => 0.3;            // the friend laughs it off
      await until(() => o.pose.eyes === 'wide');
      await until(() => o.pose.eyes === 'closed' && o.jump > 0);
    } finally { Math.random = random; }
    await cutBeforeStars(rt, o);
  }));
