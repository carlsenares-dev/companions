// trace.mjs <tree> [part of parts]: what every companion does in that tree on fixed seeds, one line per scene: a name, the frames, how often
// chance was asked and a sum over all that was seen (every companion's place, pose and look, and the props, in every frame).
// Two trees that decide the same with the same chance print the same lines.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const root = path.resolve(process.argv[2]), [part, parts] = (process.argv[3] ?? '1/1').split('/').map(Number);
const load = file => import(pathToFileURL(path.join(root, file)));
const { live, designs, ids } = await load('tools/lib/live.mjs');
const { randomFrom, seedOf } = await load('preview/gallery/random.js');
const { ACTIONS, ALWAYS, can, canByDefault, possible, ownTravel, ownIdle } = await load('engine/catalog.js');
const { props } = await load('engine/stage.js');
const { duelOn } = await load('engine/duel.js');
const { ability, loadAbilities } = await load('engine/abilities.js');
const { settingsOf } = await load('engine/settings.js');
await loadAbilities(designs);

const isGone = id => id === 'nap' || id.startsWith('dance.');          // (the switches that went on purpose)
const actionsOf = design => [...ownTravel(design), ...ownIdle(design), ...[...ACTIONS, ...ALWAYS].map(a => a.id)].filter(id => possible(design, id));
// Settings somebody could have saved: each switch changed one time out of four.
function savedFor(id, n) {
  const random = randomFrom(seedOf(`${id} ${n}`)), design = designs[id], does = {};
  if (n) for (const action of actionsOf(design)) if (!isGone(action) && !ALWAYS.some(a => a.id === action) && random() < 0.25) does[action] = !canByDefault(design, action);
  return { does };
}
const round = v => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : typeof v === 'object' && v ? 1 : typeof v === 'function' ? 'f' : v);
async function scene(name, cast, { saved = 0, ms, every = 33, options = {}, start = 100000, act = null, alive = true, touched = false }) {
  const store = new Map(cast.map(id => [`companion.${id}`, JSON.stringify(savedFor(id, saved))]));
  const world = await live(cast, { alive, seed: name, options, start, storage: { get: key => store.get(key) ?? null, set: (key, value) => { store.set(key, value); } } });
  const real = Math.random, sum = createHash('sha256'), seen = new Set();
  let asked = 0, frames = 0;
  Math.random = () => { asked++; return real(); };
  const note = () => {
    frames++;
    for (const me of world.runtime.inspect.cast) {
      sum.update([me.design.id, me.x, me.y, me.s, me.alpha, me.rot, me.dir, me.moving, me.idle, me.dancing ? 1 : 0, me.evil ? 1 : 0, me.lastMove, me.pose.variant, me.pose.eyes, me.pose.form, me.anchor?.rest, me.anchor?.ledge.id].map(round).join());
      if (me.dancing) seen.add('party'); if (me.evil) seen.add('evil');
    }
    if (duelOn()) seen.add('duel');
    for (const p of props) if (p.type === 'bug' || p.type === 'glitch') seen.add(p.type);
    sum.update(`${props.size} ${asked}`);
  };
  try {
    let over = !act;
    act?.(world).then(() => { over = true; }, e => { over = true; sum.update(String(e)); });
    for (const end = world.now + ms; world.now < end && !(act && over);) { if (touched && frames % Math.ceil(10000 / every) === 0) world.touch(); await world.frame(every); note(); }
    sum.update(world.errors.map(String).join());
    const kept = cast.map(id => settingsOf(world.me(id)).does);
    sum.update(JSON.stringify([kept, [...store]]));
    console.log(`${name}: ${frames} frames, chance ${asked}, ${[...seen].sort().join('+') || '-'}, errors ${world.errors.length}, ${sum.digest('hex').slice(0, 16)}`);
  } finally { Math.random = real; await world.close(); }
}
let n = 0;
const mine = () => n++ % parts === part - 1;

// Every switch of everybody, as saved in twelve ways.
if (part === 1) for (const id of ids) {
  const sum = createHash('sha256'); let yes = 0, all = 0;
  for (let k = 0; k < 12; k++) for (const action of new Set([...[...ACTIONS, ...ALWAYS].map(a => a.id), ...actionsOf(designs[id])])) { const does = can({ design: designs[id], ...savedFor(id, k) }, action); all++; yes += does; sum.update(`${action}${does}`); }
  console.log(`switches of ${id}: ${yes} of ${all}, ${sum.digest('hex').slice(0, 16)}`);
}
// Their life, three at a time, for two minutes: as they come, with somebody at the computer, and with switches changed and nobody there (so they nap).
for (let i = 0; i < ids.length; i += 3) for (const saved of [0, 1]) if (mine()) await scene(`life ${ids.slice(i, i + 3).join('+')} ${saved ? 'changed' : 'untouched'}`, ids.slice(i, i + 3), { saved, touched: !saved, ms: 120000, start: 1e6 * (i + 1) });
// A bug and a glitch for everybody, more often for one with several attacks.
for (const id of ids) if (mine()) {
  const times = (ability(designs[id].moves?.attack)?.moves?.length ?? 0) > 1 ? 6 : 1;
  for (let k = 0; k < times; k++) for (const type of ['bug', 'glitch']) await scene(`${type} ${id} ${k}`, [id], { alive: false, ms: 60000, act: world => world.runtime.showMe.play(id, `pests:${type}`) });
}
// A duel for each that has several attacks.
for (const id of ids) if ((ability(designs[id].moves?.attack)?.moves?.length ?? 0) > 1 && mine()) for (const k of [0, 1]) await scene(`duel ${id} ${k}`, [id, 'clawd'], { alive: false, ms: 120000, act: world => world.runtime.showMe.play(id, 'fight.duel', { with: 'clawd' }) });
// Three hours on one screen, a frame a second: parties, games, duels, evil ones.
for (const [k, cast] of [['clawd', 'bit', 'frog', 'duck'], ['spotify', 'ares', 'terminal', 'raccoon'], ['neko', 'explorer', 'elf', 'santa']].entries()) if (mine()) await scene(`three hours ${cast.join('+')}`, cast, { saved: k % 2, touched: true, ms: 3 * 3600000, every: 1000, start: 1e9 * (k + 1), options: { activity: 'lively', gatherings: 'often' } });
process.exit(0);
