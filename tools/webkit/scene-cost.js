// The page clock measures elapsed time. Only the player uses the clock stepped below.
const { loadScene } = await import('/tools/lib/scene-loads.mjs');
const { effective } = await import('/runtime/own.js');
const { ability } = await import('/engine/abilities.js');
const { playName } = await import('/engine/play-pictures.js');
const { playHere } = await import('/engine/plays.js');
const { arrive, cast, drawWhole, makeCompanion } = await import('/engine/companion.js');
const { useClock } = await import('/engine/clock.js');
const { env, startRun } = await import('/engine/core.js');
const { initWorld, FLOOR } = await import('/engine/world.js');
const { bit } = await (await import('/engine/designs.js')).loadDesigns(['bit']);
const ctx = document.querySelector('canvas').getContext('2d'), results = [];
Object.assign(env, { ctx, W: 1800, H: 1000, dpr: 2 });
ctx.scale(2, 2);
initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H, dpr: 2 }, floor: { x1: 0, x2: env.W, y: 960 }, surfaces: [], occluders: [] }) });

let now = 0, pending = [];
useClock({ now: () => now, frame: cb => pending.push(cb) });
async function advance(ms) {
  now += ms;
  for (const wake of pending.splice(0)) wake(now);
  await Promise.resolve();   // nextFrame wakes tick
  await Promise.resolve();   // tick wakes the player
}
function draw(group) {
  ctx.clearRect(0, 0, env.W, env.H);
  for (const me of group) drawWhole(me, now);
  ctx.getImageData(1800, 1700, 1, 1);   // finish the canvas work in both halves of a pair
}

// Outside the timing, count new canvases and repainted offscreen squares on a repeated frame.
async function repeated(group) {
  const { createElement } = document, proto = CanvasRenderingContext2D.prototype, { fillRect } = proto;
  let made = 0, fills = 0;
  document.createElement = function (tag, ...args) { if (tag === 'canvas') made++; return createElement.call(this, tag, ...args); };
  proto.fillRect = function (...args) { if (this !== ctx) fills++; fillRect.apply(this, args); };
  try { await advance(0); draw(group); } finally { document.createElement = createElement; proto.fillRect = fillRect; }
  return { made, fills };
}

const median = values => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
const MOST = 10;                                               // ms a frame, about a third of what there is at 30 frames a second. (On a computer without a graphics card it's more.)
const rounded = value => Math.round(value * 1000) / 1000;
async function measure(kind, scale, count) {
  env.S = scale;
  const scene = loadScene(kind), { design } = effective(bit, { scenes: [scene] }), name = playName(design, design.plays[0]);
  const group = () => Array.from({ length: count }, (_, i) => {
    const me = makeCompanion(design, scale);
    arrive(me, { ledge: FLOOR, dx: env.W * (i + 1) / (count + 1), rest: 'stand' });
    me.askedFor = name;
    return me;
  });
  const standing = group(), playing = group(), runs = [];
  // Measure even combinations beyond the screen budget. Ask the player with everyone present first, then start each independently.
  let allowed = true;
  for (const me of playing) {
    cast.push(...playing);
    if (!playHere(me, name)) allowed = false;
    cast.length = 0;
    runs.push(ability(name).idle(startRun(me)));
    if (!me.around) throw new Error(`${kind} did not start at scale ${scale}`);
  }
  cast.push(...playing);
  const pixels = playing.reduce((sum, me) => sum + me.around.pixels, 0);
  const batch = async (group, frames) => {
    const start = performance.now();
    for (let i = 0; i < frames; i++) {
      if (group === playing) await advance(33);
      draw(group);
    }
    return (performance.now() - start) / frames;
  };
  await batch(standing, 8);
  await batch(playing, 8);
  const { made, fills } = await repeated(playing), base = [], withScene = [];
  for (let i = 0; i < 5; i++) {
    for (const group of i % 2 ? [playing, standing] : [standing, playing]) {
      (group === playing ? withScene : base).push(await batch(group, 32));
    }
  }
  const extra = median(withScene.map((ms, i) => ms - base[i]));
  const complete = playing.every(me => me.around) && pending.length === count;
  await advance(20000);
  await Promise.all(runs);
  cast.length = 0;
  results.push({ what: `${kind}, scale ${scale}, ${count} playing${allowed ? '' : ' (above budget)'}`,
    ok: complete && !made && !fills && (!allowed || extra <= MOST), pixels, made, fills, complete,
    ms: { standing: rounded(median(base)), playing: rounded(median(withScene)), extra: rounded(extra) } });
}
for (const kind of new URLSearchParams(location.search).getAll('part')) {
  for (const scale of [4, 5, 10]) for (const count of [1, 2, 4]) await measure(kind, scale, count);
}
return JSON.stringify(results);
