// How much of their time companions spend with the snow: some of them live on a pretend desktop for two hours (or `--minutes`), with somebody at the
// computer, a shower after five minutes and another one in the second hour. It counts the snowballs thrown up, the fights, the flakes caught and the
// snowmen really begun and finished, while it falls, while snow lies and when it is long gone, and looks at everybody at the end: nobody may be left tilted, hidden or with a thing in
// the hand, and no snowman once the weather is switched off.
//
//   node tools/soak/snow.mjs 5 [--who fox,dino] [--minutes 120] [--seed a] [--never] [--off] [--bottom] [--activity lively]
//
// Of those with a way of their own in the snow ("weather" in a design's moves) it counts how often they did that and how often it was a ball.
// --who: these instead of so many of all kinds. --never: a host on which nobody gets together. --off: no weather at all. --bottom: with snow at the bottom of the screen, too.
// Exit 1 when a rule was broken, also when they hardly played in it at all.
import { live, ids, designs } from '../lib/live.mjs';
import { ability } from '../../engine/abilities.js';
import { FLOOR } from '../../engine/world.js';
import { LEAN_ROT } from '../../engine/companion.js';
import { hooks } from '../../engine/hooks.js';
import { fightDue } from '../../engine/abilities/snowballfight.js';
import { props } from '../../engine/stage.js';
import { nextSnow } from '../../engine/weather/showers.js';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';

const MINUTE = 60000, { playing, melting, building, snowman, without } = SNOW_WEATHER;
const FIRST = 5 * MINUTE, SECOND = 75 * MINUTE;                      // when somebody asks for a shower
// (At a time of day at which it doesn't also snow by itself.)
let NOON = Date.UTC(2026, 11, 22, 12);
while (nextSnow(NOON, NOON + 3 * 60 * MINUTE, 'rarely', 0) < NOON + 3 * 60 * MINUTE) NOON += 60 * MINUTE;

// `count` of them, as different as they come, the Snowman (who has fights of his own) among them from five on.
export const crowd = count => {
  const some = ids.filter(id => id !== 'snowman'), every = some.length / count;
  const who = Array.from({ length: count }, (_, i) => some[Math.floor((i + 0.5) * every)]);
  return count >= 5 ? ['snowman', ...who.slice(1)] : who;
};

// Turned otherwise than its rest turns it: one that leans on a wall stands a little crooked, always the same.
const tilted = me => !!me.rot && !(me.anchor?.rest === 'lean' && Math.abs(me.rot) === LEAN_ROT);

// (Several pages one after the other: each one's clock begins later than the last one ended, unless `start` says when. When the last fight was goes for all of them, and one that lay in the future would keep them from the next.)
let next = 100000;
export async function hours(who, { minutes = 120, seed = 'a', never = false, off = false, bottom = false, activity = 'normal', start = next } = {}) {
  const wallNow = Date.now, windows = [[60, 560, 520], [700, 1180, 380], [1220, 1560, 640]];
  const world = await live(who, { alive: true, seed, start, weather: () => import('../../engine/weather/index.js'), options: { activity, gatherings: never ? 'never' : 'normal' },
    surfaces: windows.map(([x1, x2, y], i) => ({ id: `w${i}:top`, ownerId: `w${i}`, kind: 'edge', x1, x2, y })),
    occluders: windows.map(([l, r, t], i) => ({ id: `w${i}`, l, r, t, b: Math.min(860, t + 220), z: i + 1 })) });
  const from = world.now, wall = () => NOON + world.now - from, asked = [];
  const got = { who, minutes, throws: [], fights: [], flakes: [], own: [], men: [], begun: 0, gifts: 0, time: 0, all: 0, wrong: [], errors: world.errors };
  const phase = () => {
    const t = wall() - NOON, last = asked.at(-1);
    if (last === undefined) return 'before';
    return t < last + 5 * MINUTE ? 'falling' : t < last + 5 * MINUTE + playing.after ? 'lying' : t < last + 5 * MINUTE + melting.lies ? 'lying long' : 'gone';
  };
  const ways = new Map();
  try {
    Date.now = wall;
    // What they do because of the snow, from its beginning to its end, whatever ends it.
    const busy = new Map(), timed = (me, script) => async g => { busy.set(me, world.now); try { await script(g); } finally { loose(me); got.time += world.now - (busy.get(me) ?? world.now); busy.delete(me); } };
    // (However it ends: nothing of it is left on anybody. One that is on its way to somebody flies on by itself.)
    const loose = me => { const air = hooks.weather?.throws?.()?.air ?? [], kinds = [...props].filter(o => o.owner === me && ['snowball', 'flake'].includes(o.kind) && !air.includes(o)); if (tilted(me) || me.jump || me.pose.grip || kinds.length) got.wrong.push(`${me.design.id} after ${Math.round((world.now - from) / 1000)} s: ${me.rot} (${me.anchor?.rest}), ${me.jump}, ${me.pose.grip}, ${kinds.length}`); };
    const wrapped = new WeakSet();
    // What only they do there. (One that finds no room for it says false, and does something else.)
    for (const id of who) for (const name of designs[id].moves?.weather ?? []) {
      const way = ability(name);
      if (!way?.snow || ways.has(way)) continue;
      const { snow } = way;
      ways.set(way, snow);
      way.snow = async g => { const one = { id: g.me.design.id, at: world.now - from, phase: phase() }; got.own.push(one); const did = await snow(g); if (did === false) got.own.splice(got.own.indexOf(one), 1); return did; };
    }
    const listen = () => {
      const w = hooks.weather;
      if (!w || wrapped.has(w)) return;
      wrapped.add(w);
      const { things, notice } = w;
      // (How deep it lies: this deep everywhere a while after it began, unless the weather says it itself.)
      w.depthAt ??= () => { const t = wall() - NOON, last = asked.at(-1); return last !== undefined && t > last + 20000 && t < last + 5 * MINUTE + melting.lies ? 3 : 0; };
      w.things = me => things(me).map(([id, share, act, rest, ...details], i) => [id, share, i ? act : g => { got.throws.push({ id: me.design.id, at: world.now - from, phase: phase() }); return timed(me, act)(g); }, rest, ...details]);
      // (What it is told as it rests can also be a ball for the pointer, or one at it.)
      w.notice = me => { const script = notice(me), flake = script?.id === 'flake'; return script && Object.assign(g => { if (flake) got.flakes.push({ id: me.design.id, at: world.now - from }); return timed(me, script)(g); }, script); };
    };
    // The snowmen there are now: each once, by whom and when it was begun, how large, whether it is one `beside` a big one, whether somebody made it of a ball that the person didn't take (`gift`: endings.js), and whether it was finished
    // (one that is begun and broken off between two looks is only counted).
    const stand = new Map(), gifts = { n: 0, at: -Infinity };
    const looks = ms => {
      const { men, claimed, finished } = hooks.weather?.snowmen?.() ?? { men: [] };
      if (men.length > snowman.most) got.wrong.push(`${men.length} snowmen after ${Math.round((world.now - from) / 1000)} s`);
      for (const man of men) { const its = men.filter(({ heap }) => heap === man.heap).map(({ look }) => look.size); if (its.length > 1 && its.join() !== 'big,tiny') got.wrong.push(`${its} on one edge after ${Math.round((world.now - from) / 1000)} s`); }
      const { snowman: given = 0 } = hooks.weather?.gifts?.() ?? {};
      if (given > gifts.n) gifts.at = world.now;
      if (given !== gifts.n) { got.gifts += Math.max(0, given - gifts.n); gifts.n = given; }
      for (const man of men) {
        if (!stand.has(man)) { const one = { ids: man.who.map(me => me.design.id), at: world.now - from, phase: phase(), size: man.look.size, beside: !!man.beside, gift: !man.beside && man.who.length === 1 && world.now - gifts.at < 3000, stands: false }; stand.set(man, one); got.men.push(one); }
        if (!man.site) stand.get(man).stands = true;
        else if (man.who.length === 1) got.time += ms;        // (one alone does it without playWith)
      }
      if (claimed !== undefined) Object.assign(got, { begun: claimed, finished });
    };
    // Two that go up into the snow together (goingup.js) have a fight there, build a snowman, or neither: it's a fight from when one begins, and then none is due any more. (There's one such way at a time.)
    let climbs = null, due = true;
    const { playWith } = hooks;
    hooks.playWith = (me, others, script) => {
      // (`his`: the Snowman's own game, which he begins all year round, at his own pace.)
      const { stack } = new Error(), inSnow = stack.includes('/engine/weather/'), builds = stack.includes('/engine/weather/building.js'), goesUp = stack.includes('/engine/weather/goingup.js'), his = /idle \(.*snowballfight\.js/.test(stack);
      return playWith(me, others, !inSnow && !his ? script : async gs => {
        const it = { ids: gs.map(g => g.me.design.id), his };
        if (goesUp) climbs = it; else if (!builds) { got.fights.push({ ...it, at: world.now - from, phase: phase() }); due = false; }
        if (!inSnow) { await script(gs); return; }
        for (const g of gs) busy.set(g.me, world.now);
        try { await script(gs); } finally { if (climbs === it) climbs = null; for (const g of gs) { if (builds && g.n === g.me.gen) loose(g.me); got.time += world.now - busy.get(g.me); busy.delete(g.me); } }
      });
    };
    for (let second = 0; second < minutes * 60; second++) {
      const t = second * 1000;
      if (second % 10 === 0) world.touch();
      if (!off) for (const start of [FIRST, SECOND]) if (t === start) { asked.push(wall() - NOON); world.runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: wall(), bottom } }); }
      await world.play(1000 - 1000 % 16);
      listen();
      looks(992);
      if (due && !fightDue() && climbs) got.fights.push({ ...climbs, at: world.now - from, phase: phase() });
      due = fightDue();
      got.all += who.length * 992;
    }
    // Then they stop where they are, all of them, and stand as if there had never been any snow.
    world.runtime.setOptions({ alive: false });
    for (const id of who) world.runtime.commands.run(world.me(id), async () => {});
    await world.play(1500);
    for (let k = 0; k < 20 && who.some(id => !world.me(id).idle); k++) await world.play(500);      // (one that had lost its place is on its way to another)
    for (const id of who) {
      const me = world.me(id), p = me.pose, left = [...props].filter(o => o.owner === me && ['snowball', 'flake'].includes(o.kind)).map(o => o.kind);
      if (tilted(me) || me.jump || me.sink || me.alpha < 1 || p.grip || p.armsFront || left.length) got.wrong.push(`${id} at the end: ${[me.rot, me.jump, me.sink, me.alpha, p.grip && 'grip', ...left]}; ${me.idle ? 'idle' : 'busy'}${me.atHome ? ', at home' : ''}${me.riding ? ', riding' : ''}${me.moving ? ', moving' : ''}, on ${me.anchor?.ledge.kind} (${me.anchor?.rest}), with ${[...props].filter(o => o.owner === me).map(o => o.kind).join(' ') || 'nothing'}`);
    }
    // Nothing of a snowman is being built any more, and switched off they are gone with the snow.
    if (hooks.weather?.snowmen?.().men.some(man => man.site)) got.wrong.push('a snowman is being built by nobody');
    const { weather } = hooks;
    world.runtime.setOptions({ weather: { kind: 'off' } });
    await world.play(12000);
    const last = weather?.snowmen?.();
    if (last?.men.length || last?.air.length) got.wrong.push(`${last.men.length} snowmen and ${last.air.length} pieces of them are left`);
    got.showers = asked;
    got.clock = [from, world.now];
    got.surface = who.map(id => world.me(id).anchor && (world.me(id).anchor.ledge === FLOOR ? 'floor' : world.me(id).anchor.ledge.kind));
    return got;
  } finally { for (const [way, snow] of ways) way.snow = snow; Date.now = wallNow; await world.close(); next = Math.max(next, world.now + 60 * MINUTE); }
}

// What must hold however it goes: fights apart (the Snowman's own longer), at most so many in a snowfall, whoever begins them, none but the Snowman's own in its first minute, one snowman in each (and a tiny one beside a big one) and none in its first
// 80 seconds, nothing long after the last snow. (One made of a ball that the person didn't take waits for neither: it only needs snow.)
export function broken({ who, minutes, showers, throws, fights, flakes, men, begun, gifts, wrong, errors }, { never = false, wait = 1 } = {}) {
  const others = fights.filter(({ his }) => !his), out = [...errors.map(String), ...wrong], besides = men.filter(({ beside }) => beside).length, late = [...throws, ...others, ...men].filter(e => !['falling', 'lying'].includes(e.phase));
  if (late.length) out.push(`${late.length} things in the snow when there was none, or long after`);
  if (never && fights.length) out.push(`${fights.length} fights where nobody gets together`);
  if (never && men.some(({ ids: { length } }) => length > 1)) out.push('two built a snowman where nobody gets together');
  if (begun - besides - gifts > showers.length) out.push(`${begun - besides - gifts} snowmen begun in ${showers.length} snowfalls`);
  if (besides > men.filter(({ size }) => size === 'big').length) out.push(`${besides} tiny ones beside big ones`);
  for (const start of showers) {
    const these = others.filter(f => f.at >= start && f.at < start + 60 * MINUTE), his = fights.filter(f => f.his && f.at >= start && f.at < start + 60 * MINUTE && ['falling', 'lying'].includes(f.phase));
    if (these.length + his.length > playing.fights) out.push(`${these.length + his.length} fights in the snowfall from minute ${Math.round(start / MINUTE)}`);
    if (these.some(f => f.at < start + playing.first)) out.push(`a fight before it had snowed for ${playing.first / 1000} s`);
    const built = men.filter(m => !m.beside && !m.gift && m.at >= start && m.at < start + 60 * MINUTE);
    if (built.length > 1) out.push(`${built.length} snowmen in the snowfall from minute ${Math.round(start / MINUTE)}`);
    if (built.some(m => m.at < start + building.first)) out.push(`a snowman before it had snowed for ${building.first / 1000} s`);
  }
  // And the snow has to be good for something: in every snowfall somebody plays in it, five or more catch a flake there (with too many of them on the page none are drawn), and build a snowman in one of two.
  const whole = showers.filter(start => start + 20 * MINUTE <= minutes * MINUTE), many = who.length >= 5;
  for (const start of whole) {
    const here = list => list.filter(e => e.at >= start && e.at < start + 60 * MINUTE).length;
    if (!here(throws) && !here(others) && !here(men)) out.push(`nobody played in the snow that fell from minute ${Math.round(start / MINUTE)} on`);
    if (many && who.length <= without.companions && !here(flakes)) out.push(`nobody caught a flake from minute ${Math.round(start / MINUTE)} on`);
  }
  if (many && whole.length > 1 && !begun) out.push('nobody began a snowman');
  fights.forEach((f, i) => { if (i && f.at - fights[i - 1].at < (f.his ? 3 * MINUTE : playing.rematch[0]) * wait) out.push(`two fights within ${Math.round((f.at - fights[i - 1].at) / 1000)} s`); });
  return out;
}

if (process.argv[1]?.endsWith('soak/snow.mjs')) {
  const args = process.argv.slice(2), value = (name, or) => (args.includes(name) ? args[args.indexOf(name) + 1] : or);
  const options = { minutes: +value('--minutes', 120), seed: value('--seed', 'a'), never: args.includes('--never'), off: args.includes('--off'), bottom: args.includes('--bottom'), activity: value('--activity', 'normal') };
  const got = await hours(value('--who')?.split(',') ?? crowd(Number(args[0]) || 5), options), wrong = broken(got, { never: options.never });
  const in_ = (list, phase) => list.filter(e => e.phase === phase).length, n = got.who.length;
  console.log(`${n} for ${options.minutes} minutes (showers at ${got.showers.map(at => Math.round(at / MINUTE)).join(' and ')}): ${(100 * got.time / got.all).toFixed(2)} % of their time in the snow`);
  console.log(`  by themselves: ${got.throws.length} (${in_(got.throws, 'falling')} while it falls, ${in_(got.throws, 'lying')} while it lies), ${(got.throws.length / n).toFixed(1)} each`);
  const some = got.who.filter(id => designs[id].moves?.weather);
  if (some.length) console.log(`  of these a way of their own: ${some.map(id => `${id} ${got.own.filter(e => e.id === id).length} of ${got.throws.filter(e => e.id === id).length}`).join(', ')}`);
  console.log(`  fights: ${got.fights.length}, the Snowman's own ${got.fights.filter(({ his }) => his).length}${got.fights.map(f => `  ${f.ids.join(' and ')} at ${(f.at / MINUTE).toFixed(1)}`).join(',')}`);
  console.log(`  snowmen: ${got.begun} begun, ${got.finished ?? 0} finished${got.men.map(m => `  ${m.beside ? 'beside it a' : m.gift ? 'of a ball nobody took a' : 'a'} ${m.size} one by ${m.ids.join(' and ')} at ${(m.at / MINUTE).toFixed(1)}${m.stands ? '' : ' (broken off)'}`).join(',')}`);
  console.log(`  flakes caught: ${got.flakes.length}`);
  for (const text of wrong) console.log('  WRONG ' + text);
  process.exit(wrong.length ? 1 : 0);
}
