import { readFileSync, writeSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve, sep } from 'node:path';
import { Canvas, coordinate } from './canvas.mjs';
import { byName, plain } from './state.mjs';
import { installLoader, hearRandom, observers } from './observe.mjs';
import { watchRecords } from '../lib/watch-records.mjs';
import { snowSteps } from './snow.mjs';
import { scenes, fps } from './scenes.mjs';

const [tree, scene, seconds, output, path, file] = process.argv.slice(2);
const root = pathToFileURL(resolve(tree) + sep);
const spec = scenes[scene], maximum = Number(seconds) * fps;
const canvas = new Canvas(), moves = [], random = [], stored = [], sounds = [], inputLog = [], errors = [];
const sight = observers(canvas, moves);
const records = watchRecords(root);
installLoader(root, path && { path, file }, process.env.RECORD_WEB_RECORDS === '1');
const app = path => import(new URL(path, root).href);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));

let time = 0, index = 0, serial = 0, send = () => {}, callbacks = new Map();
const epoch = Date.UTC(2026, 11, 22, 12, spec.hour ? 0 : 12);
Date.now = () => epoch + Math.floor(time);
Object.defineProperty(performance, 'now', { value: () => time });
Object.assign(globalThis, {
  window: globalThis, devicePixelRatio: 1,
  document: { createElement: () => new Canvas() },
  ImageData: class ImageData {
    constructor(data, width, height) { Object.assign(this, { data, width, height }); }
  },
  Audio: class Audio {
    constructor(src = '') { this.src = src; }
    play() { sounds.push(['play', this.src]); return Promise.resolve(); }
    pause() { sounds.push(['pause', this.src]); }
  },
});
const timers = new Map();
globalThis.setTimeout = (fn, delay = 0, ...args) => {
  timers.set(++serial, { at: time + Number(delay), fn: () => fn(...args) });
  return serial;
};
globalThis.clearTimeout = id => timers.delete(id);
console.error = (...parts) => errors.push(parts.map(part => String(part?.message ?? part)).join(' '));
const clock = {
  now: () => time,
  requestFrame: fn => { callbacks.set(++serial, fn); return serial; },
  cancelFrame: id => callbacks.delete(id),
  onError: error => errors.push(String(error?.message ?? error)),
};
const { randomFrom, seedOf } = await app('preview/gallery/random.js');
hearRandom(root, randomFrom(seedOf(`recording ${scene}`)), random);

const ids = read('companions/index.json');
const { createRuntime } = await app('runtime/index.js');
const { registerDesigns } = await app('engine/abilities.js');
const { actionsFor, attackMoves, can } = await app('engine/catalog.js');
const { nap, hooks } = await app('engine/acts.js');
const { arrive, baseOf, snapShape } = await app('engine/companion.js');
const { travelTo } = await app('engine/travel.js');
const { discoverLedges } = await app('engine/world.js');
const { partyOn } = await app('engine/party.js');
const { duelOn } = await app('engine/duel.js');

const storage = {
  values: new Map(Object.entries(spec.saved ?? {}).map(([name, value]) => [name, JSON.stringify(value)])),
  get(name) { return this.values.get(name) ?? null; },
  set(name, value) { stored.push([name, value]); this.values.set(name, value); },
  remove(name) { stored.push([name, null]); this.values.delete(name); },
};
const page = spec.page;
const options = page
  ? { ...(await app('web/embed.js')).choose(page, ids, storage, false), looks: page.looks, alive: true,
      startOn: 'surfaces', checkInitialSpots: true, ride: false }
  : { size: 3, companions: spec.cast, ...spec.options };
const designs = Object.fromEntries(ids.map(id => [id, read(`companions/${id}/design.json`)]));
if (options.companions.includes('skin-gardener')) {
  const { testDesign } = await app('tools/skin/test-design.mjs');
  designs['skin-gardener'] = testDesign('gardener');
}
registerDesigns(designs);

const browser = { id: 'browser', l: 32, r: 568, t: 170, b: 532, z: 1 };
const writer = { id: 'writer', l: 612, r: 1164, t: 236, b: 607, z: 2 };
const edge = ({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t });
const pageSurfaces = [
  { id: 'heading', kind: 'edge', x1: 180, x2: 1020, y: 145, sit: false },
  { id: 'image', kind: 'edge', x1: 340, x2: 1000, y: 370 },
  { id: 'caption', kind: 'text', x1: 630, x2: 1000, y: 620, s: 3 },
];
const desktopSurfaces = [edge(browser), edge(writer),
  { id: 'browser:line', ownerId: 'browser', kind: 'text', x1: 185, x2: 530, y: 350, s: 3 }];
const weather = spec.snow ? await app('engine/weather/index.js') : null;
let full = false, offset = 0, riding = false, shakeAt = -Infinity;
function movingText() {
  const box = full ? { id: 'editor', z: 1, l: 0, r: 1200, t: 0, b: 720 } : { ...browser, l: browser.l + offset, r: browser.r + offset };
  if (time - shakeAt < 3000) {
    const k = ((time - shakeAt) * 3 / 1000) % 1;
    const dx = 600 * Math.min(k, 1 - k);
    box.l += dx; box.r += dx;
    box.look = { at: time, x: box.l, y: box.t, w: box.r - box.l, h: box.b - box.t };
  }
  return { keepFree: true, floor: { y: 708, z: 90 }, occluders: [box],
    surfaces: full ? [] : [{ ...edge(box), riding }, { ...desktopSurfaces[2], x1: 185 + offset, x2: 530 + offset, room: 100 }] };
}
const runtime = await createRuntime({
  canvas, clock, storage, languages: { preferred: () => ['en'] },
  designs: Object.fromEntries(options.companions.map(id => [id, designs[id]])),
  world: { snapshot: () => ({
    viewport: { width: 1200, height: 720, dpr: 1 }, floor: { y: 708 },
    surfaces: page ? pageSurfaces : desktopSurfaces, occluders: page ? [] : [browser, writer], layered: !page,
    ...(spec.keepFree && movingText()),
    ...(spec.clearFloor && { surfaces: [], occluders: [] }),
    ...(spec.hour && { undersides: [{ id: 'below', ownerId: 'browser', x1: 38, x2: 560, y: 532, room: 150 }] }),
  }) },
  ...(spec.snow && { weather: async () => weather }),
  input: { subscribe(listener) { send = listener; return () => { send = () => {}; }; } },
  options: { language: 'en', ...options },
});
const sharedBed = spec.steps?.some(step => step[1] === 'share') ? await app('engine/abilities/playerbedshare.js') : null;
const nights = spec.hour && { ...await app('engine/abilities/hang.js'), ...await app('engine/wander.js'),
  ...await app('engine/duel.js'), ...await app('engine/outfits.js'), ...await app('engine/abilities.js') };
const { all, cast, props, state } = runtime.inspect;
const first = {}, typeOf = new WeakMap(), propIds = new WeakMap(), switchCache = new WeakMap();
let propNumber = 0, crossFrom, lastParty = null, picture = null;
const mark = (event, id) => { first[event] ??= [index, id]; };
const surface = spot => spot ? baseOf(spot)?.id ?? null : null;
const sort = entries => entries.sort(([a], [b]) => byName(a, b));

function switches(me, events) {
  const old = switchCache.get(me);
  const signature = JSON.stringify([me.does, events]);
  if (old?.signature === signature) return old.value;
  const value = Object.fromEntries(sort([...actionsFor(me.design), ...attackMoves(me.design)].map(({ id }) => [id, can(me, id)])));
  switchCache.set(me, { signature, value });
  return value;
}

function companion(me, events) {
  return {
    x: coordinate(me.x), y: coordinate(me.y), jump: coordinate(me.jump), tilt: coordinate(me.rot),
    pivot: me.rotAround, scale: coordinate(me.s), alpha: coordinate(me.alpha), face: me.face, view: me.view,
    pose: plain(me.pose), picture: sight.pictures.get(me), surface: surface(me.anchor), destination: surface(me.dest),
    clothing: plain({ skin: me.chosen.skin, outfit: me.outfit, forNow: me.wornForNow, parachute: me.parachute, over: me.over }),
    activity: me.activity, switches: switches(me, events),
    asleep: !!me.sleeping, napping: !!me.napping, evil: !!me.evil,
    babies: me.babies.map(({ c }) => [c.design.id, sight.pictures.get(c)]),
  };
}
function snapshot() {
  const party = partyOn(), duel = duelOn();
  if (party !== lastParty) {
    if (lastParty) sounds.push(['visual stop', 'party beat', lastParty.host.design.id]);
    if (party) sounds.push(['visual start', 'party beat', party.host.design.id]);
    lastParty = party;
  }
  if (party?.on) mark('party', party.host.design.id);
  if (duel) mark('duel', duel.fighters.map(me => me.design.id).join('/'));
  if (duel?.help?.g) mark('helper', duel.help.me.design.id);
  if (cast.some(me => me.napping && me.sleeping)) mark('nap', cast.find(me => me.napping && me.sleeping).design.id);
  if (cast.some(me => me.evil)) mark('evil', cast.find(me => me.evil).design.id);
  const things = {};
  for (const prop of props) {
    if (!propIds.has(prop)) propIds.set(prop, ++propNumber);
    if (prop.kind === 'pest' && prop.type === 'bug') mark('bug', prop.owner?.design.id);
    if (prop.kind === 'playerbed' && prop.sleepers?.size >= 2 && [...prop.sleepers.keys()].every(me => me.sleeping)) {
      mark('shared bed', [...prop.sleepers.keys()].map(me => me.design.id).join('/'));
    }
    const before = typeOf.get(prop);
    if (before !== prop.kind && (prop.kind === 'sound' || before === 'sound')) sounds.push(['visual', prop.kind, prop.owner?.design.id]);
    typeOf.set(prop, prop.kind);
    const { owner, kind, x, y, ...rest } = prop;
    things[propIds.get(prop)] = { kind, owner: owner?.design?.id, x: coordinate(x), y: coordinate(y),
      state: plain(rest, 3), picture: sight.props.get(prop) && { ...sight.props.get(prop) } };
  }
  const who = cast.find(me => me.design.id === 'bit');
  if (crossFrom && surface(who?.anchor) === 'writer:top') { mark('two-window trip', 'bit'); crossFrom = null; }
  const counts = runtime.inspect.weatherCounts();
  if (counts?.flakes > 0) mark('snow', 'screen');
  const options = runtime.getOptions();
  if (spec.snow && all.bit?.activity === 'lively' && all.chrome?.activity === 'still') mark('individual levels', 'bit/chrome');
  if (spec.snow && options.activity === 'normal') mark('level change', 'screen');
  return {
    companions: Object.fromEntries(cast.map(me => [me.design.id, companion(me, options.events)])),
    props: things, options: plain(options), duel: duel?.fighters.map(me => me.design.id) ?? null,
    party: party?.host.design.id ?? null, canvas: canvas.context.picture, weather: plain(counts),
  };
}
runtime.on('frame', () => { picture = snapshot(); });
runtime.on('change', change => { if (change.type === 'failed') errors.push(change.reason ?? change.id); });
runtime.on('showMe', ({ id, key, playing }) => {
  moves.push([playing ? 'begin' : 'end', 'Show me', key, id]);
  if (playing) mark('Show me', `${id}/${key}`);
});

const person = randomFrom(seedOf(`person ${scene}`));
let touched = spec.person === 'away' ? -3600000 : 0, nextInput = 1;
function personAt() {
  if (spec.person === 'active' && index >= nextInput) {
    const x = Math.round(130 + person() * 900), y = Math.round(420 + person() * 150);
    const type = person() < 0.6 ? 'move' : 'key';
    const input = type === 'move' ? { type, x, y, pointerId: 1, pressed: false } : { type, guess: true };
    send(input); inputLog.push(input); touched = time;
    nextInput = index + fps * (2 + Math.floor(person() * 17));
  }
  if (index % fps === 0 || index === 1) send({ type: 'idle', ms: time - touched, worked: time - touched });
  // Eight seconds beside each of them in turn, with eight away between.
  if (spec.restingPointer && index % (8 * fps) === 0) {
    const visit = index / (8 * fps) - 1, box = visit % 2 ? null : cast[visit / 2 % cast.length]?.bbox;
    send(box ? { type: 'move', pointerId: 1, pointerType: 'mouse', x: box.r + 24, y: box.t + 4 } : { type: 'out' });
  }
}
function put(me, id, x) {
  const ledge = discoverLedges().find(ledge => ledge.id === id);
  arrive(me, { ledge, dx: x - ledge.geom().x1, rest: 'stand' });
  snapShape(me);
}
const speech = spec.clearFloor && await app('engine/speech.js');
const hand = spec.piles && await snowSteps(app, runtime, input => send(input), hooks, put);
function command(action, ...args) {
  inputLog.push([action, ...args]);
  const run = (me, script, what) => runtime.commands.run(me, script, { what });
  const sleep = me => run(me, g => nap(g, state), 'nap');
  const line = ids => ids.forEach((id, i) => put(all[id], 'floor', 210 + 104 * i));
  switch (action) {
    case 'shake': shakeAt = time; break;
    case 'click': runtime.commands.activate(args[0]); break;
    case 'firstWords': run(all[args[0]], g => speech.say(g, args[1], 7000), 'firstWords'); break;
    case 'friendsDuel':
      // Leave the route to the far side of Ares clear for Byte.
      put(all.byte, 'floor', 230);
      put(all.ares, 'floor', 550);
      put(all.bit, 'floor', 700);
      runtime.setPreference('gods.wins', '4');
      runtime.commands.startDuel(all.ares, all.bit);
      break;
    case 'rescue':
      line(['byte', 'santa', 'krampus', 'ares', 'bit']);
      runtime.setPreference('gods.wins', '4');
      runtime.commands.startDuel(all.ares, all.bit);
      break;
    case 'hand': hand(...args); break;
    case 'move': offset = args[0]; break;
    case 'full': full = args[0]; break;
    case 'ride': riding = args[0]; break;
    case 'put': put(all[args[0]], args[1], args[2]); break;
    case 'line': line(args); break;
    case 'leave': runtime.commands.leave(args[0], 'right'); break;
    case 'enter': runtime.commands.enter(args[0], { side: 'left' }); break;
    case 'hold': runtime.commands.hold(args[0], { x: 430, y: 85, pointerId: 1 }); break;
    case 'drop': send({ type: 'up', pointerId: 1 }); break;
    case 'alone': for (const me of [...cast]) if (me !== all.terminal) runtime.commands.remove(me.design.id); break;
    case 'pointer': send({ type: 'move', pointerId: 1, x: 485, y: 510, pressed: false }); break;
    case 'list':
      line(['santa', 'bit', 'krampus']);
      runtime.commands.turnEvil(all.bit);
      runtime.showMe.play('santa', 'nicelist');
      break;
    case 'duel':
      runtime.commands.startDuel(all.zeus, all.aphrodite);
      break;
    case 'scare':
      line(['bit', 'clawd', 'chrome']);
      runtime.commands.turnEvil(all.bit);
      break;
    case 'room':
      line(['clawd', 'chrome']);
      hooks.makeRoom([all.clawd], 160);
      break;
    case 'sleep': sleep(all[args[0]]); break;
    case 'wake': send({ type: 'key' }); break;
    case 'gift':
      line(['skin-gardener', 'chrome', 'baku']);
      sleep(all['skin-gardener']); sleep(all.chrome);
      break;
    case 'lion': {
      const me = all['skin-gardener'], match = { live: () => true, f: new Map([[me, { hp: 3, max: 3 }]]) };
      me.over = { key: 'lionarmor' };
      nights.duelBegins(match);
      try { nights.wornNow(me, me.look.wear, time); match.result = { winner: me }; }
      finally { nights.duelEnds(match); }
      nights.wornNow(me, me.look.wear, time + 2000);
      break;
    }
    case 'armor': run(all['skin-gardener'], g => nights.ability('playerarmor').idle(g), 'playerarmor'); break;
    case 'air':
      send({ type: 'idle', ms: 3600000, worked: 3600000 });
      arrive(all.spark, nights.airSpot(all.spark, 600, 110));
      runtime.setOptions({ alive: true });
      break;
    case 'hang': run(all.bat, g => {
      const spot = nights.hangSpot(g.me);
      if (spot) arrive(g.me, spot);
    }, 'hang'); break;
    case 'aside': all.chrome.aside = true; break;
    case 'show': {
      const [id, name, options] = args;
      const key = name === 'pest' ? 'pests:bug' : name;
      runtime.showMe.play(id, key, options).then(result => {
        if (!result.played) errors.push(`Show me ${id} ${key}: ${result.reason ?? 'did not play'}`);
      }, error => errors.push(String(error?.message ?? error)));
      break;
    }
    case 'cross':
      runtime.commands.run(all.bit, g => {
        put(g.me, 'browser:top', 430);
        const ledge = discoverLedges().find(ledge => ledge.id === 'writer:top');
        crossFrom = true;
        return travelTo({ ledge, dx: 160, rest: 'stand' }, g);
      });
      break;
    case 'nap': {
      put(all['skin-gardener'], 'browser:top', 216);
      put(all.clawd, 'browser:top', 321);
      runtime.commands.run(all['skin-gardener'], g => nap(g, state));
      break;
    }
    case 'share': {
      const me = all['skin-gardener'], guest = sharedBed.guestFor(me);
      if (guest?.o !== all.clawd || !sharedBed.asks(me, guest, () => state.wakeUp(me))) {
        throw new Error('The other sleeper could not join the bed');
      }
      break;
    }
    case 'alive': runtime.setOptions({ alive: true }); break;
    case 'dress': runtime.setCompanion('bit', { skin: 'gold' }); break;
    case 'level': runtime.setOptions({ activity: args[0] }); break;
    case 'mode': runtime.commands.setMode(...args); break;
    case 'own': runtime.commands.setModeOf(...args); break;
    case 'events': runtime.setOptions({ events: args[0] }); break;
    case 'does': runtime.setCompanion(args[0], { does: args[1] }); break;
    case 'pointerCalm': runtime.setOptions({ pointer: { calm: args[0] } }); break;
    case 'weather': runtime.setOptions({ weather: args[0] }); break;
    case 'more': runtime.commands.moreSnow(); break;
    case 'evil': runtime.commands.turnEvil(all[args[0]]); break;
    case 'snow': runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: Date.now(), bottom: true } }); break;
  }
}

// Diff one field at a time. Null erases an entity; field values are ordinary JSON.
function changed(before, after) {
  const delta = {};
  for (const [key, value] of Object.entries(after)) {
    if (JSON.stringify(value) !== JSON.stringify(before?.[key])) delta[key] = value ?? null;
  }
  for (const key of Object.keys(before ?? {})) {
    if (!Object.hasOwn(after, key)) delta[key] = null;
  }
  return delta;
}
let before = {}, lines = [], second = 0, totalRandom = 0;
const fd = Number(output);
async function write(text) {
  if (fd !== 1) writeSync(fd, text);
  else if (!process.stdout.write(text)) await once(process.stdout, 'drain');
}
// RECORD_DIGEST: each second's hash alone, and how many random numbers were drawn by then.
const digest = process.env.RECORD_DIGEST === '1';
async function flush() {
  const block = lines.join(''), hash = createHash('sha256').update(block).digest('hex');
  await write(digest ? JSON.stringify([scene, second, hash, totalRandom]) + '\n' : JSON.stringify([scene, second, hash, Buffer.byteLength(block)]) + '\n' + block);
  lines = [];
}
async function capture() {
  const nextSecond = Math.floor(index / fps);
  if (nextSecond !== second) { await flush(); second = nextSecond; }
  const saved = stored.splice(0), chance = random.splice(0), action = moves.splice(0), sound = sounds.splice(0), input = inputLog.splice(0);
  totalRandom += chance.length;
  const row = {};
  if (saved.length) row.storage = saved;
  if (chance.length) { row.random = chance; row.randomCount = totalRandom; }
  if (action.length) row.actions = action;
  if (input.length) row.input = input;
  if (sound.length) row.sound = sound;
  for (const group of ['companions', 'props']) {
    const changes = {};
    for (const [who, current] of Object.entries(picture[group])) {
      const delta = changed(before[group]?.[who], current);
      if (Object.keys(delta).length) changes[who] = delta;
    }
    for (const who of Object.keys(before[group] ?? {})) if (!Object.hasOwn(picture[group], who)) changes[who] = null;
    if (Object.keys(changes).length) row[group] = changes;
  }
  const { companions, props, ...rest } = picture;
  const { companions: previousCast, props: previousProps, ...previous } = before;
  Object.assign(row, changed(previous, rest));
  before = picture;
  if (Object.keys(row).length) lines.push(JSON.stringify([index, row]) + '\n');
}

async function advance(ms) {
  time = ms;
  const ready = [...timers].filter(([, timer]) => timer.at <= time).sort((a, b) => a[1].at - b[1].at);
  for (const [id, timer] of ready) if (timers.delete(id)) timer.fn();
  const due = callbacks; callbacks = new Map();
  for (const callback of due.values()) callback(time);
  await setImmediate();
}

try {
  picture = snapshot();
  runtime.start();
  await setImmediate();
  await capture();
  const steps = new Map(spec.steps?.map(([sec, ...args]) => [Math.round(sec * fps), args]));
  for (index = 1; index <= maximum; index++) {
    time = index * 1000 / fps;
    personAt();
    if (steps.has(index)) command(...steps.get(index));
    await advance(time);
    await capture();
  }
  await flush();
  if (records.starts.size) process.stderr.write(scene + ' actions: ' + [...records.starts].sort().join(' ') + '\n');
  if (errors.length) throw new Error(errors.join('\n'));
  process.stderr.write(`${scene} ${Object.entries(first).map(([event, [frame, id]]) => `${event}=${(frame / fps).toFixed(2)}s (${id})`).join(', ')}\n`);
} finally {
  const gone = runtime.destroy();
  await setImmediate();
  for (let t = 0; t < 10 && timers.size; t++) await advance(time + 100);
  await gone;
}
