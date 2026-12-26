// Both ends of the menu's big picture joined, without a browser: the menu's (maker/scene-link.js) and the frame's
// (maker/scene-show.js) with the real runtime, on one pretended time. Messages, checks and what has to be loaded take some frames,
// each time another number of them, but the same with every start: for orders of events nobody would think of.
//   const it = open(t);   const picture = await it.picture(seed);
//   picture.scene is the menu's end. run(n): n frames. done(): it's closed, and the next one can be opened
//   cast(), me(id), scenery, states, errors: what is there and what was said. pick(list), upTo(n): by the start's own chance
import { PaintedCanvas, design, pretendClock } from '../live-runtime.mjs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { createScene } from '../../maker/scene-link.js';
import { createSceneShow } from '../../maker/scene-show.js';

const FRAME = 33, SPACE = { width: 866, height: 284, dpr: 1, unit: 1, floorHigh: 18 };
const MESSAGE = 2, CHECK = 8, LOAD = 12, OPENS = 2;            // frames these take at most, and those until a new frame is ready

export function open(t) {
  let time = 0, hear = null, make = null;
  const were = {}, put = (name, value) => { were[name] = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); };
  const { random } = Math, created = document.createElement;
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  t.mock.method(console, 'warn', () => {});
  put('performance', { now: () => time });
  put('location', { origin: 'https://app.test' });
  put('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  put('addEventListener', (_, listener) => { hear = listener; });
  put('removeEventListener', () => {});
  Object.assign(document, { hidden: false, addEventListener() {}, removeEventListener() {}, createElement: tag => (tag === 'iframe' ? make() : new PaintedCanvas()) });
  t.after(() => {
    Math.random = random; document.createElement = created;
    for (const [name, was] of Object.entries(were)) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name];
  });

  async function picture(seed) {
    const chance = randomFrom(seedOf(`order ${seed}`)), upTo = n => Math.floor(chance() * (n + 1)), pick = list => list[upTo(list.length - 1)];
    const { clock, step } = pretendClock(), states = [], errors = [], scenery = {}, due = [];
    const report = t.mock.method(console, 'error', (...said) => errors.push(said.map(one => one?.stack ?? String(one)).join(' ')));
    let tick = 0, frame = null, show = null, last = [0, 0];
    Math.random = randomFrom(seedOf(`chance ${seed}`));
    const later = (frames, does) => due.push({ at: tick + frames, does }), after = frames => new Promise(done => later(frames, done));
    // (Messages come in the order in which they were sent.)
    const send = (way, does) => { last[way] = Math.max(last[way], tick + upTo(MESSAGE)); later(last[way] - tick, does); };
    make = () => (frame = { style: {}, remove() { frame = null; }, contentWindow: { postMessage(data) { const copy = structuredClone(data); send(0, () => show && DOES[copy.type]?.(copy)); } } });
    const tell = (type, data) => { if (!frame) return; const copy = structuredClone({ stage: Number(new URL(frame.src).hash.slice(1)), type, ...data }); send(1, () => frame && hear({ source: frame.contentWindow, origin: location.origin, data: copy })); };
    const inCanvas = at => at && { x: at[0], y: at[1] };
    const DOES = { design: ({ id, n, text }) => show.design(id, n, text), show: wants => show.show(wants), wear: ({ id, settings }) => show.wear(id, settings), play: ({ id, key, how, call }) => show.play(id, key, how, call),
      halt: () => show.halt(), snow: ({ on }) => show.snow(on), pointer: ({ at }) => show.pointer(inCanvas(at)), rest: ({ on }) => show.rest(on) };
    const scene = createScene({ append() { later(OPENS, () => { show = createSceneShow({ canvas: new PaintedCanvas(), clock, view: () => SPACE, scenery: (boxes, floor) => Object.assign(scenery, { boxes, floor }), tell,
      check: async one => { await after(upTo(CHECK)); if (one.name === 'Bad') throw new Error('bad'); return one; },
      bring: async ids => { await after(upTo(LOAD)); return Object.fromEntries(ids.map(id => [id, design(id)])); } }); tell('ready', {}); }); } },
    { check: async one => { if (one.name === 'Refused') throw new Error('refused'); return one; }, onState: state => states.push(state) });
    async function run(frames) {
      for (let i = 0; i < frames; i++) {
        tick++; time += FRAME;
        if (show && tick % 30 === 0) tell('beat', {});
        for (let n = due.findIndex(({ at }) => at <= tick); n >= 0; n = due.findIndex(({ at }) => at <= tick)) { due.splice(n, 1)[0].does(); await setImmediate(); }
        t.mock.timers.tick(FRAME);
        await setImmediate();
        await step();
      }
    }
    return { scene, run, states, errors, scenery, pick, upTo, chance,
      cast: () => show?.runtime()?.inspect.cast.map(me => me.design.id) ?? [], me: id => show?.runtime()?.inspect.all[id],
      async done() { scene.destroy(); let gone = false; show?.destroy().then(() => { gone = true; }); while (show && !gone) await run(1); report.mock.restore(); } };
  }
  return { picture };
}
