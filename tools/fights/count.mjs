// Many fights by chance, without drawing them, and what can be counted in them. The same numbers give the same fights.
//   node tools/fights/count.mjs --chance 100 --each 10 --from 0       fights of pairs picked by chance, and of each pair in FIXED
//   node tools/fights/count.mjs --tell a.log b.log                    what several of these found, together
//   node tools/fights/count.mjs --who                                 which plain blows each companion has (engine/blows.js)
// Every fight is printed as a line of its own ("@fight {...}"), what they come to at the end.
import { readFileSync, readdirSync } from 'node:fs';

export const FIXED = [['ares', 'artemis'], ['bit', 'chrome'], ['clawd', 'cerberus'], ['snowman', 'jack-o-lantern'], ['bee', 'dino']];
const args = process.argv.slice(2), WHO = args[0] === '--who', option = (name, or) => (args.includes(`--${name}`) ? Number(args[args.indexOf(`--${name}`) + 1]) : or);
const S = 6, W = 1920, H = 1080;                                     // a big screen at the usual size, twice as fine
const win = (id, x1, x2, y, b, z) => ({ surface: { id: `${id}:top`, ownerId: id, kind: 'edge', x1: x1 + 4, x2: x2 - 4, y, weight: 2 }, occluder: { id, l: x1, r: x2, t: y, b, z } });
const WINDOWS = [win('browser', 58, 1018, 270, 890, 1), win('writer', 1056, 1862, 390, 930, 2)];

// What it is doing, by its name alone ("quick: Swings at it, back").
const moveOf = doing => String(doing).replace(/^(quick|big): /, '').replace(/, \w*$/, '');

async function fight({ live }, { duelOn }, { rangeOf }, { randomFrom, seedOf }, { overlap }, { ability }, { attackStyle }, a, b, seed) {
  const rnd = randomFrom(seedOf(`place:${seed}:${a}:${b}`)), pickOf = list => list[Math.floor(rnd() * list.length)];
  const world = await live([a, b], { surfaces: WINDOWS.map(w => w.surface), occluders: WINDOWS.map(w => w.occluder), width: W, height: H, size: S, seed: `${a}:${b}:${seed}`, options: { gatherings: 'never' } });
  const r = { a, b, seed, ms: 0, frames: 0, over: 0, deep: 0, held: 0, wide: [], attacks: [], caught: 0, back: 0, winner: null, end: null, errors: 0 };
  try {
    // Mostly on the same surface to begin with, or each on its own.
    const [s1, s2] = pickOf([['browser:top', 'browser:top'], ['writer:top', 'writer:top'], ['floor', 'floor'], ['browser:top', 'writer:top'], ['writer:top', 'browser:top']]);
    const x = (s, k) => ({ 'browser:top': [120, 960], 'writer:top': [1110, 1810], floor: [200, 1700] })[s].reduce((lo, hi) => lo + (hi - lo) * (s1 === s2 ? (k ? 0.68 + 0.3 * rnd() : 0.02 + 0.3 * rnd()) : rnd()));
    world.place(a, s1, x(s1, 0)); world.place(b, s2, x(s2, 1));
    await world.play(300);
    const pair = [world.me(a), world.me(b)], [A, B] = pair, kinds = pair.map(rangeOf), seen = new Map(), t0 = world.now;
    r.kinds = kinds.join();
    r.single = pair.filter(me => !ability(attackStyle(me.design))?.moves).map(me => me.design.id);
    world.runtime.commands.startDuel(A, B);
    let D = null, n = 0, caught = null;
    const gap = () => (Math.abs(A.x - B.x) - (A.shapes.normal.bw * A.s + B.shapes.normal.bw * B.s) / 2) / S, level = () => Math.abs(A.y - B.y) < 8 * S;
    world.runtime.on('drawn', now => {
      if (!D || n % 3) return;
      r.frames++;
      if (!D.over && pair.some(me => D.f.get(me).heldBy)) { r.held++; return; }
      const o = overlap(A, B, now);
      if (o.n >= 3) { r.over++; r.wide.push(o.wide); if (o.share >= 0.2) r.deep++; }
    });
    for (;;) {
      await world.frame();
      D ??= duelOn(); n++;
      if (D) for (const me of pair) {
        const at = D.f.get(me).attack, foe = D.f.get(me === A ? B : A);
        if (at && !seen.has(at)) { const one = { by: me.design.id, t: Math.round(world.now - t0), hit: false, dodged: false, gap: Math.round(gap()), move: moveOf(D.f.get(me).doing), own: moveOf(D.f.get(me).doing) === attackStyle(me.design) }; seen.set(at, one); r.attacks.push(one); }
        if (at && foe.dodging) seen.get(at).dodged = true;
      }
      for (const [at, one] of seen) if (at.connected) one.hit = true;
      if (D && !D.over) for (const [i, me] of pair.entries()) if (kinds[i] === 'far' && kinds[1 - i] === 'near' && me.alpha > 0.5 && pair[1 - i].alpha > 0.5) {
        // One that shoots, with the other right on it: has it its distance back within four seconds?
        if (!caught && level() && gap() < 9) { caught = world.now; r.caught++; }
        else if (caught && (gap() >= 26 || !level()) && me.anchor) { r.back++; caught = null; }
        else if (caught && world.now - caught > 4000) caught = null;
      }
      const age = world.now - t0;
      if ((age > 1500 && pair.every(me => me.idle)) || age > 90000) { r.ms = Math.round(age); if (age > 90000) r.end = 'never'; break; }
    }
    if (D) { r.end ??= Object.keys(D.result ?? { none: 1 })[0]; r.winner = D.result?.winner?.design.id ?? null; }
    r.errors = world.errors.length;
    if (r.errors) r.error = String(world.errors[0]?.stack).split('\n').slice(0, 4).join(' | ');
  } finally { await world.close(); }
  return r;
}

// How much the same companion repeats itself in a duel, and how many different things it shows. (own: by one with a single attack
// of its own, that attack.)
function repeats(l) {
  let again = 0, ownAgain = 0, all = 0, own = 0, single = 0, most = 0;
  const kinds = [];
  for (const r of l) for (const id of [r.a, r.b]) {
    const did = r.attacks.filter(q => q.by === id);
    for (let i = 1; i < did.length; i++) { all++; if (did[i].move === did[i - 1].move) { again++; ownAgain += did[i].own; } }
    if (did.length) kinds.push(new Set(did.map(q => q.move)).size);
    if (did.some(q => q.own)) most = Math.max(most, did.filter(q => q.own).length);
    if (r.single?.includes(id)) { single += did.length; own += did.filter(q => q.own).length; }
  }
  kinds.sort((a, b) => a - b);
  return `The same again ${pct(again, all)} (its own attack ${ownAgain} times). Different ones each shows ${kinds[kinds.length >> 1]} (one in ten ${kinds[Math.floor(kinds.length / 10)]} or fewer). `
    + `Of one with a single attack that is ${pct(own, single)}, at the most ${most} a fight.`;
}
const sum = (l, f) => l.reduce((n, x) => n + f(x), 0), pct = (a, b) => (b ? `${(100 * a / b).toFixed(1)} %` : '-');
function line(name, l) {
  if (!l.length) return;
  const at = (list, p) => [...list].sort((a, b) => a - b)[Math.floor(list.length * p)] ?? 0, wide = l.flatMap(r => r.wide), tries = l.flatMap(r => r.attacks), ms = l.map(r => r.ms / 1000);
  const wins = {}; for (const r of l) wins[r.winner ?? r.end] = (wins[r.winner ?? r.end] || 0) + 1;
  console.log(`${name}: ${l.length} fights. Over each other in ${pct(sum(l, r => r.over), sum(l, r => r.frames))} of the pictures, by a fifth of the smaller one or more in ${pct(sum(l, r => r.deep), sum(l, r => r.frames))}, ${at(wide, 0.5)} pixels wide (one in ten ${at(wide, 0.9)}); in a hold ${pct(sum(l, r => r.held), sum(l, r => r.frames))}. `
    + `Attacks ${(tries.length / l.length).toFixed(1)}, hit ${pct(tries.filter(a => a.hit).length, tries.length)}, dodged ${pct(tries.filter(a => a.dodged && !a.hit).length, tries.length)}. `
    + `Caught ones that shoot got their distance back ${pct(sum(l, r => r.back), sum(l, r => r.caught))} of ${sum(l, r => r.caught)}. Seconds ${[0.1, 0.5, 0.9].map(p => at(ms, p).toFixed(0)).join('/')}. Errors ${sum(l, r => r.errors)}.${name === 'by chance' || name === 'all' ? '' : ` ${JSON.stringify(wins)}`}`);
  if (tries.some(a => a.move)) console.log(`    ${repeats(l)}`);
}
function tell(fights) {
  for (const [a, b] of FIXED) line(`${a} and ${b}`, fights.filter(r => r.a === a && r.b === b && r.seed < 1000));
  line('by chance', fights.filter(r => r.seed >= 1000)); line('all', fights);
  const mixed = fights.filter(r => r.seed >= 1000 && r.winner && ['far,near', 'near,far'].includes(r.kinds)), far = r => (r.kinds === 'far,near' ? r.a : r.b);
  console.log(`One that shoots against one up close: ${mixed.length}, the one that shoots won ${pct(mixed.filter(r => r.winner === far(r)).length, mixed.length)}`);
  for (const r of fights.filter(r => r.errors || r.end === 'never').slice(0, 12)) console.log('!!', r.a, r.b, r.seed, r.end, r.error ?? '');
}

async function who({ live, ids }, _, { plains, rangeOf }) {
  const sets = new Map(), many = {};
  for (let i = 0; i < ids.length; i += 8) {
    const some = ids.slice(i, i + 8), world = await live(some, { size: S, width: W, height: H, seed: 'who' });
    for (const me of some.map(world.me)) {
      const own = plains(me, false).map(m => m.id), sh = me.shapes.normal;
      console.log(`${me.design.id} ${sh.bw} by ${sh.bh + sh.leg}, ${rangeOf(me)}: ${own.join(', ')}`);
      own.forEach(id => { many[id] = (many[id] || 0) + 1; });
      const key = [...own].sort().join(', '); sets.set(key, (sets.get(key) || 0) + 1);
    }
    await world.close();
  }
  console.log(JSON.stringify(many), `${sets.size} different sets, the one most have: ${Math.max(...sets.values())}`);
}

if (args[0] === '--tell') tell(args.slice(1).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(l => l.startsWith('@fight ')).map(l => JSON.parse(l.slice(7)))));
else {
  const tools = await Promise.all(['../lib/live.mjs', '../../engine/duel.js', '../../engine/fights.js', '../../preview/gallery/random.js', './squares.mjs', '../../engine/abilities.js', '../../engine/catalog.js'].map(f => import(f)));
  if (WHO) { await who(...tools); process.exit(0); }
  const [{ ids }, , , { randomFrom, seedOf }] = tools, from = option('from', 0), rnd = randomFrom(seedOf(`pairs:${from}`)), jobs = [], fights = [];
  for (const [a, b] of FIXED) for (let k = 0; k < option('each', 0); k++) jobs.push([a, b, from + k]);
  for (let k = 0; k < option('chance', 0); k++) { const a = ids[Math.floor(rnd() * ids.length)]; let b; do b = ids[Math.floor(rnd() * ids.length)]; while (b === a); jobs.push([a, b, 1000 + from + k]); }
  const began = Date.now(), most = option('minutes', 9) * 60000;
  for (const [a, b, seed] of jobs) {
    if (Date.now() - began > most) { console.log(`Out of time after ${fights.length} of ${jobs.length}`); break; }
    try { const r = await fight(...tools, a, b, seed); fights.push(r); console.log(`@fight ${JSON.stringify(r)}`); }
    catch (e) { console.log('FAILED', a, b, seed, e.stack?.split('\n').slice(0, 4).join(' | ')); process.exitCode = 1; }
  }
  tell(fights);
  console.log(`${Math.round((Date.now() - began) / 1000)} s`);
}
