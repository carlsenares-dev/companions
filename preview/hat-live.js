// The living companions of the page for hats (hat.js), with the real engine: one of them large in its box, walking up and down with the
// hat somebody is making, or all of them as large as they are on a screen, along the lower edge of the page.
import { STILL } from '../engine/activity.js';
import { ROWS } from '../maker/editor/hat-work.js';
import { putIn, sizeOf } from '../maker/editor/hat-pictures.js';
import { createRuntime } from '../runtime/index.js';
import { createBrowserInput } from '../runtime/input.js';

const FLOOR = 4, WALK = 5, FIRST = 900, PAUSE = [1400, 2600];  // the line under its feet; squares it can walk to each side at least; ms until it goes, and between two walks
const SIZE = 5;                                                // what a companion is large on a screen
const NAMES = 500;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function createLive(canvas) {
  let runtime = null, large = null, on = null, turns = 0, hats = 0, asked = 0, last = Promise.resolve();
  // large: who is in the box, on: the hat it wears. One after the other: there is one runtime on a page.
  function next(open) {
    const mine = ++asked;
    last = last.then(async () => {
      if (mine !== asked) return;                              // (something newer is asked for already)
      await runtime?.destroy();
      runtime = large = null;
      await open();
    }).catch(error => console.error(error));
    return last;
  }
  function world(room) {
    const listeners = new Set(), look = () => { const { width, height } = room(); return { viewport: { width, height, dpr: devicePixelRatio || 1 }, floor: { x1: 0, x2: width, y: height - FLOOR }, surfaces: [], occluders: [] }; };
    let now = look();
    const watch = new ResizeObserver(() => { now = look(); for (const listener of listeners) listener(); });
    watch.observe(canvas.parentElement);
    return { snapshot: () => now, subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); watch.disconnect(); }; } };
  }
  const quiet = { get: (_, other) => other, set() {} };        // (nothing of it is kept: hat.js does that)
  const spots = ids => Object.fromEntries(ids.map((id, i) => [id, { surfaceId: 'floor', at: (i + 1) / (ids.length + 1) }]));

  // Each stroke makes another hat of it for the engine, which keeps drawings and heights by its name. (The names come round again long after
  // nothing is kept of them.)
  const put = hat => (hat ? putIn(hat, `worn-${++hats % NAMES}`) : 'none');
  async function walk(mine) {
    for (let ms = FIRST; ; ms = PAUSE[0] + Math.random() * (PAUSE[1] - PAUSE[0])) {
      await new Promise(resolve => { setTimeout(resolve, ms); });
      if (mine !== turns || !runtime) return;
      if (!calm.matches && !document.hidden) await runtime.showMe.play(large, 'far').catch(() => {});
      if (mine !== turns) return;
    }
  }
  return {
    // One, in the element the canvas is in, as large as leaves room for the highest hat and a few steps.
    one(design) {
      const box = canvas.parentElement;
      return next(async () => {
        const { side, high } = sizeOf(design), { clientWidth: width, clientHeight: height } = box;
        const scale = Math.max(2, Math.floor(Math.min((height - FLOOR - 4) / (high + ROWS), width / (2 * (side + WALK)))));
        large = design.id;
        runtime = await createRuntime({ canvas, world: world(() => ({ width: box.clientWidth, height: box.clientHeight })), storage: quiet, designs: { [design.id]: design },
          options: { companions: [design.id], pixelScale: scale / SIZE, size: SIZE, gatherings: 'never', language: 'en', initialSpots: spots([design.id]) } });
        runtime.setCompanion(design.id, { activity: STILL, skin: 'original', outfit: { head: put(on), body: 'none' } });
        runtime.start();
        walk(++turns);
      });
    },
    wear(hat) {
      on = hat;
      if (large && runtime) runtime.setCompanion(large, { outfit: { head: put(hat) } });
    },
    // All of them, each with its hat: Map design -> the key of one the engine has.
    all(worn) {
      return next(async () => {
        const designs = [...worn.keys()], ids = designs.map(({ id }) => id);
        turns++;
        runtime = await createRuntime({ canvas, world: world(() => ({ width: document.documentElement.clientWidth, height: innerHeight })), storage: quiet, input: createBrowserInput({ target: document.documentElement }),
          designs: Object.fromEntries(designs.map(design => [design.id, design])), options: { companions: ids, size: SIZE, activity: 'lively', gatherings: 'never', language: 'en', initialSpots: spots(ids) } });
        for (const [{ id }, head] of worn) runtime.setCompanion(id, { skin: 'original', outfit: { head, body: 'none' } });
        runtime.start();
      });
    },
    puts(id, head) { runtime?.setCompanion(id, { outfit: { head } }); },
    now: () => runtime,
  };
}
