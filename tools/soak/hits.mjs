// Cuts short what a snowball or falling snow does to a companion, and looks for what stays behind. It really hits them, by the runtime's own `strike`
// (tools/lib/snow-hits.mjs), waits until the reaction has begun, and ends it: before its first wait is over, and at a random moment later.
//
//   node tools/soak/hits.mjs [<id>,<id>...] [options]      (no id: everyone, in an order the seed decides)
//     --sample 6      so many cuts per companion, at random over the reactions, the ways to end them and the moments (default: all of them)
//     --for 540       stop after about that many real seconds, and say how far it got
//     --seed 1        another seed, other moments and another sample
//     --verbose       a line for every cut, also the good ones
//
// How it's ended: it's picked up and let go (grab), the window it's on goes away (window), it's taken off the screen and put back (off), it's asked for
// in a duel (duel) or for a party (party). Afterwards it has to rest somewhere upright, whole and with its hands free, what the reaction changed is put
// back exactly once, and the next ball hits it again. The ball it made to throw it back lies somewhere then, or there is none. A reaction that never began, and one that was over before it was cut, is a finding as well.
// Exit code 1 with a finding.
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { snowy, leftOn, MIDDLE, SHELF } from '../lib/snow-hits.mjs';
import { readOptions, refuse } from './options.mjs';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';

const { props } = await import('../../engine/stage.js');
const SMALL = 2, BIG = MIDDLE + 1, LARGE = SNOW_WEATHER.hits.large + 1, FRAME = 33, AGAIN = 4200;       // ms after which it can be hit again
const UNDER = { id: 'under', ownerId: null, x1: 250, x2: 750, y: 100, room: 290 };
const UNSEEN = Symbol('unseen');         // (what flies there is something else, like Athena's owl: a ball goes through)
const frames = ms => Math.ceil(ms / FRAME);

// What happens to it: begin(w, id) hits it, `lasts` is how long that goes on at least (ms).
const thrice = async (w, id, size) => { for (let i = 0; i < 3; i++) { if (i) await w.live.step(frames(6500)); w.log.length = 0; w.throwAt(id, size); } };
export const REACTIONS = {
  flinches: { lasts: 1300, begin: (w, id) => w.throwAt(id, SMALL) },
  'is bowled over': { lasts: 2800, begin: (w, id) => w.throwAt(id, BIG, { dir: -1 }) },
  'falls off the edge': { lasts: 1200, begin: async (w, id) => { const me = w.place(id, 'shelf', 500); w.place(id, 'shelf', SHELF.x2 - me.shape.bw / 2 * me.s - 12); await w.live.step(); w.throwAt(id, BIG); } },
  'is knocked out of the air': { lasts: 700, begin: async (w, id) => { await w.letGo(id, 1000, 160, 1); return w.host.hittable(w.me(id)) === 'no' ? UNSEEN : w.throwAt(id, BIG); } },
  'swings': { lasts: 2100, begin: async (w, id) => { w.hang(id); await w.live.step(3); w.throwAt(id, SMALL); } },
  'wakes with a start': { lasts: 2800, begin: async (w, id) => { w.sleep(id); await w.live.step(3); w.throwAt(id, BIG); } },
  'ducks': { lasts: 18000, begin: (w, id) => thrice(w, id, SMALL) },
  'goes along in a large one': { lasts: 2600, begin: (w, id) => w.rollAt(id, LARGE) },
  'throws one back': { lasts: 2800, begin: async (w, id) => {
    // (The person's pointer has been there for a while. It is cut once it looks at that.)
    w.live.input({ type: 'move', x: 800, y: 200, pointerId: 2 });
    await w.live.step(frames(SNOW_WEATHER.back.rests + 100));
    w.throwAt(id, SMALL, { thrown: true });
    if (!await w.live.until(() => [...props].some(o => o.kind === 'glint' && o.owner === w.me(id)), 200)) throw new Error("it doesn't throw one back");
  } },
  'is buried': { lasts: 2200, begin: (w, id) => { w.drop(id, [6, 6, 6]); } },
};
const touch = (w, id) => { const { l, r, t, b } = w.me(id).bbox; return { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 }; };
export const CUTS = {
  async grab(w, id) {
    // (By the host, which works for one whose middle can't be touched as well.)
    const at = touch(w, id);
    w.live.runtime.commands.hold(id, at);
    for (let i = 1; i <= 6; i++) { w.live.input({ type: 'move', ...at, x: at.x + 6 * i, y: at.y - 8 * i, pressed: true }); await w.live.step(); }
    if (!w.me(id).held) throw new Error("it isn't in the hand");
    w.live.input({ type: 'up', ...at, x: at.x + 36, y: at.y - 48 });
  },
  window(w) { w.live.screen.surfaces = []; w.live.screen.undersides = []; },
  async off(w, id) { w.live.runtime.setOnScreen(id, false); await w.live.step(20); w.live.runtime.setOnScreen(id, true); },
  duel(w, id) { w.shown = w.live.runtime.showMe.play(id, 'fight.duel', { with: w.friend }); },
  party(w, id) { w.shown = w.live.runtime.showMe.play(id, 'party.host'); },
};

// One cut: { wrong: [...], at: how far into it (ms), unseen: it wasn't there to be hit }. `late`: 0 cuts it before its first wait is over, up to 1 near its end.
export async function cut(id, reaction, how, { late = 0, seed = 1 } = {}) {
  const friend = id === 'duck' ? 'bit' : 'duck', { begin, lasts } = REACTIONS[reaction], wrong = [];
  const w = await snowy({ ids: [id, friend], surfaces: [{ ...SHELF }], undersides: [{ ...UNDER }] }), { live } = w;
  let at = 0;
  try {
    w.friend = friend;
    Math.random = randomFrom(seedOf(`${id}:${reaction}:${how}:${seed}`));
    w.place(id, 'shelf', 500); w.place(friend, 'floor', 300);
    await live.step(3);
    if (await begin(w, id) === UNSEEN) return { at, wrong, unseen: true };
    if (!await live.until(() => w.log.includes('begins'), 60)) return { at, wrong: ['it never began'] };
    // (One that hangs or flies has no window to lose, but everybody else has.)
    const wait = Math.round(frames(lasts) * late);
    await live.step(wait); at = wait * FRAME;
    if (w.log.length > 1) wrong.push(`over before it was cut (${w.log})`);
    let over = true;
    await CUTS[how](w, id);
    if (w.shown) { over = false; w.shown.then(() => { over = true; }); w.shown = null; }
    const ended = () => over && live.cast.includes(w.me(id)) && w.me(id).idle;
    if (!await live.until(ended, 6000)) wrong.push('it never gets free');
    await live.step(frames(3000));
    // (What it did after that by itself may leave something for a moment, like the rings on the water it skipped over.)
    if (!await live.until(() => ended() && !leftOn(w.me(id)).length, 900)) wrong.push(...leftOn(w.me(id)));
    const back = w.log.filter(what => what === 'put back').length, begun = w.log.filter(what => what === 'begins').length;
    if (begun !== 1 || back !== 1) wrong.push(`put back ${back} times (${w.log})`);
    for (const prop of props) if (['specks', 'snowHeap', 'dizzy', 'snowball'].includes(prop.kind)) wrong.push(`${prop.kind} left`);
    if (w.ball()?.rider) wrong.push('the ball still has it');
    if (!['lying', undefined].includes(w.ball()?.state)) wrong.push(`the ball is ${w.ball().state}`);
    await live.step(frames(AGAIN));
    if (w.throwAt(id, SMALL) !== 'stop') wrong.push('the next ball flies through it');
    for (const e of live.errors) wrong.push(String(e?.stack ?? e).split('\n').slice(0, 3).join(' | '));
    for (const { id: who } of live.failed()) wrong.push(`${who} was taken away: it failed`);
  } catch (e) { wrong.push(`thrown: ${String(e?.stack ?? e).split('\n').slice(0, 3).join(' | ')}`); }
  finally { await live.stop(); }
  return { wrong, at };
}

export async function soak({ names = [], sample = Infinity, for: seconds = Infinity, seed = 1, verbose = false }, say = console.log) {
  const all = JSON.parse(readFileSync(new URL('../../companions/index.json', import.meta.url))), random = randomFrom(seedOf(`hits:${seed}`)), t0 = Date.now();
  const mixed = list => list.map(one => [random(), one]).sort((a, b) => a[0] - b[0]).map(([, one]) => one);
  const who = names.length ? names : mixed(all), got = { cuts: 0, bad: 0, who: 0, of: who.length, unseen: new Set() };
  for (const id of who) {
    if ((Date.now() - t0) / 1000 > seconds) break;
    got.who++;
    const plan = Object.keys(REACTIONS).flatMap(reaction => Object.keys(CUTS).flatMap(how => [0, 0.1 + 0.85 * random()].map(late => ({ reaction, how, late }))));
    for (const { reaction, how, late } of mixed(plan).slice(0, sample)) {
      const { wrong, at, unseen } = await cut(id, reaction, how, { late, seed });
      if (unseen) { got.unseen.add(id); continue; }
      got.cuts++; got.bad += wrong.length > 0;
      if (verbose || wrong.length) say(`${id} ${reaction}, ${how} after ${at} ms: ${wrong.join('; ') || 'clean'}`);
    }
  }
  return got;
}

async function main() {
  const usage = 'node tools/soak/hits.mjs [<id>,<id>...] [--sample 6] [--for seconds] [--seed 1] [--verbose]';
  const options = readOptions(usage, { sample: 'count', for: 'seconds', seed: 'seed', verbose: 'flag' }, process.argv.slice(2), { names: true });
  const known = JSON.parse(readFileSync(new URL('../../companions/index.json', import.meta.url))), odd = options.names.find(id => !known.includes(id));
  if (odd) refuse(`${odd}: there is no such companion.`, usage);
  const { cuts, bad, who, of, unseen } = await soak(options);
  if (unseen.size) console.log(`Not to be hit in the air, since they aren't seen there: ${[...unseen].join(', ')}`);
  console.log(`${cuts} reactions cut short, of ${who} of ${of} companions: ${bad ? `${bad} findings` : 'nothing left behind'}`);
  process.exitCode = bad || !cuts ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
