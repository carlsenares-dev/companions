// Both ends of the live preview together without a browser: the editor's (maker/stage-link.js) and the frame's
// (maker/stage-show.js, with the real runtime), the messages between them, and one pretend clock for all of it.
//   const { stage, pass, me, told, hang, again } = whole(t);
//   stage: what createStage gives. pass(n): n frames go by. me(): the companion on the stage, if any. drawn(each): each is
//   called after every frame. hang(): the frame stops answering, for good. again(): it asks to be loaded again
import { setImmediate } from 'node:timers/promises';
import { PaintedCanvas, design, pretendClock } from '../live-runtime.mjs';
import { createShow } from '../../maker/stage-show.js';
import { createStage } from '../../maker/stage-link.js';

export function whole(t, { size: [width, height] = [340, 220], check = async (d, scenes) => ({ design: d, notes: [], scenes }) } = {}) {
  const { clock, step, now } = pretendClock(), were = {}, told = [], seers = new Set(), consoleError = console.error;
  const put = (name, value) => { were[name] = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); };
  let hear = null, frame = null, ending = Promise.resolve();
  console.error = () => {};
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  put('performance', { now });
  put('location', { origin: 'https://app.test' });
  put('addEventListener', (_, listener) => { hear = listener; });
  put('removeEventListener', () => {});
  put('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  put('document', { hidden: false, addEventListener() {}, removeEventListener() {}, createElement: tag => (tag === 'iframe' ? page() : new PaintedCanvas()) });

  // The page in a frame: as maker/stage.js, without what only a browser shows.
  function page() {
    const inbox = [], own = { style: {}, hung: false, show: null, getBoundingClientRect: () => ({ left: 0, top: 0, width, height }), contentWindow: { postMessage: data => inbox.push(structuredClone(data)) } };
    let beats = null, resting = false;
    const tell = (type, data) => { if (!own.hung && !own.gone) out.push([own, { stage: Number(own.src.split('#')[1]), type, design: own.show.current(), ...data }]); };
    own.load = async () => {
      await ending;                                            // (a page has one runtime: the last frame's has to be gone)
      if (own.gone) return;
      const show = own.show = createShow({ canvas: new PaintedCanvas(), clock, check, view: () => ({ width, height, dpr: 1, unit: 1 }), scenery() {}, tell, bring: async ids => Object.fromEntries(ids.map(id => [id, design(id)])) });
      own.does = { design: m => show.show(m.design, m.text, m.begins, m.scenes), play: m => show.play(String(m.key), m.call), loop: m => show.loop(m.id, m.design, m.call, m.picture), wear: m => show.wear(m), blink: () => show.blink(), pointer() {}, ground() {}, tour: m => show.tour(m.on), rest: m => { resting = !!m.on; show.rest(resting); } };
      beats = setInterval(() => { if (!resting) tell('beat'); }, 1000);
      tell('ready');
    };
    own.take = () => { if (own.does && !own.hung) for (const m of inbox.splice(0)) if (m.stage === Number(own.src.split('#')[1]) && Object.hasOwn(own.does, m.type)) own.does[m.type](m); };
    own.remove = () => { own.gone = true; clearInterval(beats); if (own.show) ending = own.show.destroy(); if (frame === own) frame = null; };
    own.again = () => { if (own.show) tell('again'); };
    return own;
  }
  const out = [], over = Object.assign(new EventTarget(), { append: one => { frame = one; one.load(); } });
  const stage = createStage(over, { check, onState: m => told.push(m), onRefused: m => told.push({ state: 'refused', ...m }), onFailed: m => told.push({ ...m, state: 'failed' }) });
  const me = () => frame?.show?.runtime()?.inspect.cast.find(c => c.design.id === 'stage');
  async function pass(n = 1) {
    for (let i = 0; i < n; i++) {
      frame?.take();
      await step();
      t.mock.timers.tick(33);
      for (const [from, data] of out.splice(0)) hear({ source: from.contentWindow, origin: 'https://app.test', data: structuredClone(data) });
      await setImmediate();
      const c = me();
      for (const each of seers) each(c);
    }
  }
  t.after(async () => {
    stage.destroy();
    for (let i = 0; i < 20; i++) await step();
    await ending;
    console.error = consoleError;
    for (const [name, was] of Object.entries(were)) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name];
  });
  return { stage, pass, me, told, drawn(each) { seers.add(each); return () => seers.delete(each); }, hang() { if (frame) frame.hung = true; }, again: () => frame?.again(), frame: () => frame };
}
