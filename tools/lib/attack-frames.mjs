// The gods' big attacks by themselves, frame by frame as they are drawn, without a browser: { 'wrath, one on the right': [a sum for every tenth
// frame, ...] }. The same sums mean the same pixels. With the modules of another version of the app (load(path)), to compare the two.
//   node tools/lib/attack-frames.mjs          prints them
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { setImmediate as breathe } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { LoggedCanvas, emptyLog, drawnSoFar } from './logged-canvas.mjs';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

export const ATTACKS = { ares: 'wrath', aphrodite: 'heartquake', apollo: 'sunwheel', artemis: 'moonbow', bastet: 'greatpaw', hades: 'handfrombelow', anubis: 'heartscale', cupid: 'heartloop', hermes: 'express', persephone: 'queenbloom', athena: 'owlfall', medusa: 'stonestill', poseidon: 'whitehorses', zeus: 'skybreak', clawd: 'ultracode' };
// Where its own companion stands, and the others: [how far along the floor, how far up (0: on the floor)] of the screen.
const SCENES = { 'one on the right': [0.3, [[0.75, 0]]], 'one on the left': [0.7, [[0.2, 0]]], 'one close by': [0.5, [[0.56, 0]]], 'one high up': [0.4, [[0.8, 0.5]]], three: [0.45, [[0.75, 0], [0.12, 0], [0.62, 0.35]]] };
const SIZES = [[1600, 900, 4], [760, 480, 3]];
const root = new URL('../../', import.meta.url), MODULES = ['clock', 'core', 'world', 'stage', 'particles', 'companion', 'abilities'].map(name => `engine/${name}.js`), FILES = Object.fromEntries(Object.values(ATTACKS).map(name => [name, `engine/abilities/${name}.js`]));
export const NEEDED = [...MODULES, ...Object.values(FILES)];

export async function attackFrames(load = path => import(new URL(path, root).href)) {
  const { document, window } = globalThis, random = Math.random, sums = {};
  globalThis.document = { createElement: () => new LoggedCanvas() };
  globalThis.window = { devicePixelRatio: 1 };
  try {
    const [clock, core, world, stage, fx, companion, abilities] = await Promise.all(MODULES.map(load)), { env } = core;
    const file = id => new URL(`companions/${id}/design.json`, root);
    const designs = Object.fromEntries(readdirSync(new URL('companions/', root)).filter(id => existsSync(file(id))).map(id => [id, JSON.parse(readFileSync(file(id), 'utf8'))])), attacks = {};
    abilities.registerDesigns(designs);
    for (const [name, path] of Object.entries(FILES)) attacks[name] = (await load(path)).default;
    let now = 1000, frames = [], timers = [];
    clock.useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms = 0) => timers.push({ at: now + ms, cb }) });
    for (const [W, H, S] of SIZES) for (const [who, name] of Object.entries(ATTACKS)) for (const [where, [x, others]] of Object.entries(SCENES)) {
      const said = `${name}, ${where}, ${W}`, own = [];
      Math.random = randomFrom(seedOf(said));
      stage.props.clear(); fx.clear(); frames = []; timers = [];
      Object.assign(env, { ctx: new LoggedCanvas(W, H, { counts: true }).getContext(), S, W, H, MIN_S: 1, MAX_S: 8, unit: 1 });
      world.initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: H - 6, x1: 0, x2: W },
        surfaces: others.flatMap(([at, up], i) => (up ? [{ id: `shelf${i}`, ownerId: null, kind: 'edge', x1: (at - 0.12) * W, x2: (at + 0.12) * W, y: H - 6 - up * H }] : [])), occluders: [] }) });
      const put = (id, at, ledge) => { const me = companion.makeCompanion(designs[id], S); companion.arrive(me, { ledge, dx: at * W - ledge.geom().x1, rest: 'stand' }); companion.snapShape(me); return me; };
      const me = put(who, x, world.FLOOR), foes = others.map(([at, up], i) => put(['terminal', 'duck', 'chrome'][i], at, up ? world.discoverLedges().find(l => l.id === `shelf${i}`) : world.FLOOR));
      companion.cast.splice(0, companion.cast.length, me, ...foes);
      const draw = () => { stage.drawStage(now); for (const c of companion.cast) companion.drawCompanion(c, now); stage.drawStageFront(now); fx.draw(now); };
      emptyLog();
      draw();
      let done = false, failed = null;
      attacks[name].ultra(core.startRun(me), foes, () => true).then(() => { done = true; }, e => { failed = e; done = true; });
      for (let n = 1; !done; n++) {
        now += 16;
        for (const t of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(t), 1); t.cb(); }
        const due = frames; frames = [];
        for (const cb of due) cb(now);
        await breathe();
        for (const c of companion.cast) companion.morph(c, now);
        draw();
        if (n % 10 === 0) own.push(drawnSoFar().slice(0, 24));
        if (n > 2000) throw new Error(`${said}: it never ends`);
      }
      if (failed) throw new Error(`${said}: ${failed.stack}`);
      sums[said] = [...own, drawnSoFar()];
    }
    clock.useClock(null);
    return sums;
  } finally { Math.random = random; Object.assign(globalThis, { document, window }); }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) for (const [said, sums] of Object.entries(await attackFrames())) console.log(`FRAMES ${said}: ${sums.join(' | ')}`);
