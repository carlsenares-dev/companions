// Many fights by chance, without drawing them, and what can be counted in them. The same numbers give the same fights.
//   node tools/fights/count.mjs --chance 100 --each 10 --from 0       fights of pairs picked by chance, and of each pair in FIXED
//   node tools/fights/count.mjs --narrow 4                            two that shoot on one window of 90 to 260 pixels, so many times each: do they fight?
//   node tools/fights/count.mjs --gods 6 --among 20                   how often each god wins, against 40 others and against each other (so many times each pair)
//   node tools/fights/count.mjs --gods 6 --god ares                  count one god against those same kinds of opponents
//   node tools/fights/count.mjs --gods 6 --among 20 --part 2 --of 5   only a part of them, where all would take too long
//   node tools/fights/count.mjs --skins 2                             how often a companion made from a player skin wins (the test skins, against the same 40), so many times each
//   node tools/fights/count.mjs --skins 2 --weapon mace               ... with that one of its weapons only, or none (--weapon none)
//   node tools/fights/count.mjs --beds 200                            two player skins with their beds: beds.mjs beside this
//   node tools/fights/count.mjs --skins 2 --extra charm               ... with that beside its weapons every time: armor, quick, high, unseen, charm, or none
//   node tools/fights/count.mjs --skins 10 --among-skins              two of the test skins against each other instead, without their beds, so many times each pair
//   node tools/fights/count.mjs --equals 20                           two gods who end it with a big attack, so many times each pair: who wins, and how often the other's goes past first
//   node tools/fights/count.mjs --tell a.log b.log                    what several of these found, together
//   node tools/fights/count.mjs --who                                 which plain blows each companion has (engine/blows.js)
//   node tools/fights/count.mjs --streak 500 [--friend]               one count across three gods against Bit, optionally with Byte
//   node tools/fights/count.mjs --together 500 --case A              compare both runs of each seed with the same three on screen
//   node tools/fights/count.mjs --together 500 --case B              the same comparison with two gods able to pair up
// Every fight is printed as a line of its own ("@fight {...}"), what they come to at the end.
import { readFileSync, readdirSync } from 'node:fs';

export const FIXED = [['ares', 'artemis'], ['bit', 'chrome'], ['clawd', 'cerberus'], ['snowman', 'jack-o-lantern'], ['bee', 'dino']];
// Two that shoot, small and wide; and, to compare, one that shoots with one that fights up close, and two that do.
const SHOOTERS = [['snowman', 'jack-o-lantern'], ['artemis', 'cupid'], ['frog', 'android'], ['zeus', 'apollo'], ['mail', 'clock'], ['phoenix', 'koro'], ['santa', 'zombie']], MIXED = [['snowman', 'clawd'], ['bit', 'frog'], ['artemis', 'duck']], CLOSE = [['bit', 'chrome'], ['clawd', 'duck'], ['ares', 'cat']];
const WIDTHS = [90, 120, 160, 200, 260];
const GODS = ['ares', 'zeus', 'poseidon', 'hades', 'athena', 'artemis', 'hermes', 'apollo', 'aphrodite', 'cupid', 'persephone', 'bastet', 'anubis'];
const args = process.argv.slice(2), WHO = args[0] === '--who';
const arg = name => args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined;
const option = (name, or) => Number(arg(name) ?? or);
const S = 6, W = 1920, H = 1080;                                     // a big screen at the usual size, twice as fine
const win = (id, x1, x2, y, b, z) => ({ surface: { id: `${id}:top`, ownerId: id, kind: 'edge', x1: x1 + 4, x2: x2 - 4, y, weight: 2 }, occluder: { id, l: x1, r: x2, t: y, b, z } });
const WINDOWS = [win('browser', 58, 1018, 270, 890, 1), win('writer', 1056, 1862, 390, 930, 2)];
// One window so wide, at size 5. near: the floor is as far below it as a leap goes; else it is out of everybody's reach.
const narrow = (wide, near) => ({ width: 1600, height: near ? 900 : 1500, size: 5, surfaces: [{ id: 'narrow', kind: 'edge', x1: 600, x2: 600 + wide, y: 450 }], occluders: [], at: [['narrow', 640], ['narrow', 560 + wide]] });

// What it is doing, by its name alone ("quick: Swings at it, back").
const moveOf = doing => String(doing).replace(/^(quick|big): /, '').replace(/, \w*$/, '');

async function fight({ live }, { duelOn }, { rangeOf }, { randomFrom, seedOf }, { overlap }, { ability }, { attackStyle }, a, b, seed, { on = null, brief = false, storage, friend, friendAt = 200, off = {} } = {}) {
  const rnd = randomFrom(seedOf(`place:${seed}:${a}:${b}`)), pickOf = list => list[Math.floor(rnd() * list.length)];
  const desk = on ?? { surfaces: WINDOWS.map(w => w.surface), occluders: WINDOWS.map(w => w.occluder), width: W, height: H, size: S }, { size } = desk;
  const world = await live(friend ? [a, b, friend] : [a, b], { ...desk, storage, seed: `${a}:${b}:${seed}`, options: { gatherings: 'never' } });
  // (trace: where both were in every frame, as one number. Two fights with the same one were the same.)
  const r = { a, b, seed, trace: 0, ultra: null, ms: 0, frames: 0, over: 0, deep: 0, held: 0, wide: [], attacks: [], caught: 0, back: 0, winner: null, end: null, errors: 0 };
  try {
    // Mostly on the same surface to begin with, or each on its own.
    const [s1, s2] = on ? on.at.map(([s]) => s) : pickOf([['browser:top', 'browser:top'], ['writer:top', 'writer:top'], ['floor', 'floor'], ['browser:top', 'writer:top'], ['writer:top', 'browser:top']]);
    const x = (s, k) => ({ 'browser:top': [120, 960], 'writer:top': [1110, 1810], floor: [200, 1700] })[s].reduce((lo, hi) => lo + (hi - lo) * (s1 === s2 ? (k ? 0.68 + 0.3 * rnd() : 0.02 + 0.3 * rnd()) : rnd()));
    const [x1, x2] = on ? on.at.map(([, at]) => at) : [x(s1, 0), x(s2, 1)];
    world.place(a, s1, x1); world.place(b, s2, x2);
    if (friend) world.place(friend, 'floor', friendAt);
    await world.play(300);
    for (const [id, does] of Object.entries(off)) Object.assign(world.me(id).does, does);
    const pair = [world.me(a), world.me(b)], [A, B] = pair, kinds = pair.map(rangeOf), seen = new Map(), t0 = world.now;
    r.kinds = kinds.join();
    r.single = pair.filter(me => !ability(attackStyle(me.design))?.moves).map(me => me.design.id);
    let draws = 0;
    const random = Math.random;
    Math.random = () => { draws++; return random(); };
    world.runtime.commands.startDuel(A, B);
    let D = null, n = 0, caught = null, big = null;
    const gap = () => (Math.abs(A.x - B.x) - (A.shapes.normal.bw * A.s + B.shapes.normal.bw * B.s) / 2) / size, level = () => Math.abs(A.y - B.y) < 8 * size;
    world.runtime.on('drawn', now => {
      if (!D || brief || n % 3) return;
      r.frames++;
      if (!D.over && pair.some(me => D.f.get(me).heldBy)) { r.held++; return; }
      const o = overlap(A, B, now);
      if (o.n >= 3) { r.over++; r.wide.push(o.wide); if (o.share >= 0.2) r.deep++; }
    });
    for (;;) {
      await world.frame();
      D ??= duelOn(); n++;
      r.ultra ??= D?.ultra?.by.design.id ?? null;
      if (D?.gods && D.ultra && D.ultra !== big) { big = D.ultra; (r.big ??= []).push(Math.round(world.now - t0)); }
      if (D?.ultra?.friend) r.together = true;
      for (const me of pair) for (const v of [me.x, me.y, me.jump, me.rot * 100]) r.trace = (Math.imul(r.trace, 31) + Math.round(v)) | 0;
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
    r.draws = draws;
    r.errors = world.errors.length;
    if (r.errors) r.error = String(world.errors[0]?.stack).split('\n').slice(0, 4).join(' | ');
    if (D) r.began = Math.round(D.start - t0);
    // (A player skin: which weapons it had along, and how often each move of its hit, of how many.)
    // (And how often it held its cushions up, and how many of those took the blow.)
    for (const me of pair) {
      const kit = D?.f.get(me).kit, count = (all, name, hit) => { const [n, of] = all[name] ?? [0, 0]; all[name] = [n + hit, of + 1]; };
      if (!kit) continue;
      r.kit = kit.moves.filter(m => m.later).map(m => m.id).sort().join('+') || 'none'; r.hits = {};
      // (What it had beside those, whether it made use of it, and who else settled the fight.)
      if (kit.extra) Object.assign(r, { extra: kit.extra.id ?? 'none', used: kit.extra.used });
      r.settled = D.help ? 'a helper' : D.favor ? 'a god' : null;
      for (const [at, one] of seen) if (one.by === me.design.id) count(r.hits, at.id, one.hit); else if (at.way === 'block') count(r.hits, 'cushions held up', !!at.missed);
    }
    if (storage) Object.assign(r, { before: D?.favor?.wins, after: storage.get('gods.wins'), helped: !!D?.help, landed: !!D?.help?.hit });
    // (Two gods: when each big attack began is in `big`. Of two, the first one went past.)
    if (D?.gods) r.last = D.gods.last?.design.id ?? null;
    if (brief) for (const key of ['frames', 'over', 'deep', 'held', 'wide', 'attacks', 'caught', 'back', 'single']) delete r[key];
  } finally { await world.close(); }
  return r;
}

async function compareTogether(tools, kind, from, count) {
  const [{ designs }] = tools, { registerAbilities } = tools[5];
  const { hopWithFriend, name, withAttack } = await import('../lib/together-attack.mjs');
  const { wait } = await import('../../engine/core.js');
  const original = [designs.bit, designs.byte];
  const ultra = 'plainultra';
  const asGod = design => ({ ...design, fight: { ...design.fight, ultra, god: true } });
  const cast = kind === 'B' ? original.map(asGod) : original;
  const [bit, byte] = cast, friend = 'byte';
  registerAbilities({ [name]: hopWithFriend({ stand: 'across' }), [ultra]: { async ultra(g, targets, strike) {
    await wait(160, g);
    for (const target of targets) strike(target);
  } } });
  const first = kind === 'A' ? [820, 1010] : [820, 1040];
  const on = { width: W, height: H, size: S, surfaces: [], occluders: [], at: first.map(x => ['floor', x]) };
  const storage = [new Map([[ 'gods.wins', kind === 'A' ? '4' : '0' ]]), new Map([[ 'gods.wins', kind === 'A' ? '4' : '0' ]])];
  const part = option('part', 1), of = option('of', 1);
  let paired = 0, tried = 0, differences = 0;
  try {
    designs.byte = byte;
    for (let i = part - 1; i < count; i += of) {
      const [a, b] = kind === 'A' ? [GODS[i % 3], 'bit'] : ['bit', 'cat'];
      const seed = from + i, both = [];
      for (const [j, store] of storage.entries()) {
        designs.bit = j ? { ...bit, fight: { ...bit.fight, with: {} } } : withAttack(bit, friend);
        both.push(await fight(...tools, a, b, seed, { on, brief: true, storage: store, friend, friendAt: kind === 'A' ? 630 : 1220 }));
      }
      const [onPair, offPair] = both;
      tried++;
      paired += !!onPair.together;
      if (both.some(r => r.errors || !r.winner || r.end === 'never') || onPair.winner !== offPair.winner || onPair.after !== offPair.after) {
        differences++;
        console.log('DIFFERENT', JSON.stringify(both));
      }
    }
  } finally { [designs.bit, designs.byte] = original; }
  console.log(`Case ${kind}: ${tried} seeds compared, ${paired} paired attacks, ${differences} differences`);
  if (!paired || differences) process.exitCode = 1;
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
// Two that shoot where there is hardly room for two: how many never got to an attack, and how long it took the others from the duel's
// beginning (one in ten longer). `near`: with the floor in reach.
function tellNarrow(l) {
  for (const [name, some] of [['Two that shoot, the floor in reach', l.filter(r => r.near && r.shoot === 2)], ['Two that shoot, nothing in reach', l.filter(r => !r.near && r.shoot === 2)], ['One that shoots and one up close', l.filter(r => r.shoot === 1)], ['Two up close', l.filter(r => r.shoot === 0)]]) {
    if (!some.length) continue;
    const none = some.filter(r => !r.attacks.length), firsts = some.filter(r => r.attacks.length).map(r => (r.attacks[0].t - r.began) / 1000).sort((a, b) => a - b), ends = {};
    for (const r of some) ends[r.end] = (ends[r.end] || 0) + 1;
    console.log(`${name}: ${some.length} fights, ${none.length} without an attack (${WIDTHS.map(w => `${w}: ${none.filter(r => r.on === w).length}`).join(', ')}), ${(sum(some, r => r.attacks.length) / some.length).toFixed(1)} attacks each, hit ${pct(sum(some, r => r.attacks.filter(a => a.hit).length), sum(some, r => r.attacks.length))}. `
      + `The first after ${[0.5, 0.9, 0.999].map(p => firsts[Math.floor(firsts.length * p)]?.toFixed(1) ?? '-').join('/')} s. Seconds ${[0.1, 0.5, 0.9].map(p => some.map(r => r.ms / 1000).sort((a, b) => a - b)[Math.floor(some.length * p)].toFixed(0)).join('/')}. ${JSON.stringify(ends)} Errors ${sum(some, r => r.errors)}.`);
  }
}
// How each god does. An ultra is the big attack some have (the "ultra" in a design's "fight").
function tellGods(l) {
  const tellOne = (name, its, god) => {
    const n = its.length, of = f => pct(its.filter(f).length, n);
    if (n) console.log(`  ${name}: ${n} fights, won ${of(r => r.winner === god)}, lost ${of(r => r.winner && r.winner !== god)}, draw ${of(r => r.end === 'draw')}, peace ${of(r => r.end === 'peace')}, called off ${of(r => !r.winner && !['draw', 'peace'].includes(r.end))}, its ultra ${of(r => r.ultra === god)}`);
  };
  for (const among of [false, true]) {
    console.log(among ? 'Against the other gods:' : 'Against others:');
    for (const god of GODS) {
      const its = l.filter(r => r.gods === among && (r.a === god || r.b === god));
      tellOne(god, its, god);
      if (!among) for (const kind of ['ordinary', 'daring', 'godmode']) {
        tellOne(`  ${kind}`, its.filter(r => r.opponentKind === kind), god);
      }
    }
  }
}
// Two gods who end it with a big attack: how it ends for each and for each pair, when, and how often the other one's goes past first.
function tellEquals(l) {
  const seconds = its => [0.1, 0.5, 0.9].map(p => ([...its].sort((a, b) => a - b)[Math.floor(its.length * p)] / 1000 || 0).toFixed(0)).join('/');
  const tellOne = (name, its, god) => {
    const of = f => pct(its.filter(f).length, its.length), big = its.filter(r => r.big);
    console.log(`  ${name}: ${its.length} fights, ${god} won ${of(r => r.winner === god)}, lost ${of(r => r.winner && r.winner !== god)}, draw ${of(r => r.end === 'draw')}, called off ${of(r => !r.winner && r.end !== 'draw')}, `
      + `a big attack ended ${of(r => r.big)}, after ${seconds(big.map(r => r.big[0]))} s; one went past first in ${pct(big.filter(r => r.big.length > 1).length, big.length)}`);
  };
  console.log('Two gods, as equals:');
  tellOne('all', l, 'one of them');
  for (const god of new Set(l.flatMap(r => [r.a, r.b]))) tellOne(god, l.filter(r => r.a === god || r.b === god), god);
  for (const pair of new Set(l.map(r => [r.a, r.b].sort().join(' and ')))) tellOne(pair, l.filter(r => [r.a, r.b].sort().join(' and ') === pair), pair.split(' and ')[0]);
}
// How those made from a player skin do. (Its big attack: won when it came to it.)
function tellSkins(l) {
  for (const [name, its] of [['Player skins', l], ...[...new Set(l.map(r => r.skin))].map(id => [`  ${id}`, l.filter(r => r.skin === id)])]) {
    const of = (f, some = its) => pct(some.filter(f).length, some.length), big = its.filter(r => r.ultra === r.skin);
    console.log(`${name}: ${its.length} fights, won ${of(r => r.winner === r.skin)}, lost ${of(r => r.winner && r.winner !== r.skin)}, draw ${of(r => r.end === 'draw')}, neither ${of(r => !r.winner && r.end !== 'draw')}; `
      + `its big attack in ${pct(big.length, its.length)}, won ${of(r => r.winner === r.skin, big)} of those. Seconds ${[0.1, 0.5, 0.9].map(p => (its.map(r => r.ms / 1000).sort((a, b) => a - b)[Math.floor(its.length * p)] ?? 0).toFixed(0)).join('/')}. Errors ${its.filter(r => r.errors).length}`);
  }
  // What it had along, and how often each of its moves hit.
  const kits = new Map(), hits = new Map();
  for (const r of l) {
    kits.set(r.kit, [...(kits.get(r.kit) ?? []), r]);
    for (const [move, [hit, of]] of Object.entries(r.hits ?? {})) { const q = hits.get(move) ?? [0, 0, 0]; hits.set(move, [q[0] + hit, q[1] + of, q[2] + 1]); }
  }
  for (const [kit, its] of [...kits].sort()) console.log(`  with ${kit}: ${its.length} fights, won ${pct(its.filter(r => r.winner === r.skin).length, its.length)}, lost ${pct(its.filter(r => r.winner && r.winner !== r.skin).length, its.length)}`);
  // What it had beside its weapons: in the fights that were up to the two, then in those that a god or a helper settled.
  for (const settled of [null, 'a god', 'a helper']) for (const extra of ['armor', 'quick', 'high', 'unseen', 'charm', 'none', undefined]) for (const used of [true, false]) {
    const its = l.filter(r => (r.settled ?? null) === settled && r.extra === extra && !!r.used === used);
    if (its.length) console.log(`  ${settled ? `settled by ${settled}, ` : ''}${extra ?? 'not told'}${used || !extra || extra === 'none' ? '' : ' (no use for it)'}: ${its.length} fights, won ${pct(its.filter(r => r.winner === r.skin).length, its.length)}, seconds ${(its.reduce((n, r) => n + r.ms, 0) / its.length / 1000).toFixed(1)}`);
  }
  for (const [move, [hit, of, fights]] of [...hits].sort()) console.log(`  ${move}: ${of} times in ${fights} fights, hit ${pct(hit, of)}`);
}
function tell(every) {
  const skins = every.filter(r => r.skin), narrows = every.filter(r => r.on), equals = every.filter(r => r.equals), gods = every.filter(r => r.gods !== undefined), fights = every.filter(r => !r.on && !r.equals && !r.skin && r.gods === undefined);
  if (narrows.length) tellNarrow(narrows);
  if (gods.length) tellGods(gods);
  if (equals.length) tellEquals(equals);
  if (skins.length) tellSkins(skins);
  for (const r of [...narrows, ...gods, ...equals, ...skins].filter(r => r.errors || r.end === 'never').slice(0, 12)) console.log('!!', r.a, r.b, r.seed, r.on ?? '', r.end, r.error ?? '');
  if (!fights.length) return;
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

if (option('beds', 0)) await (await import('./beds.mjs')).default({ option, arg });
else if (args[0] === '--tell') tell(args.slice(1).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(l => l.startsWith('@fight ')).map(l => JSON.parse(l.slice(7)))));
else {
  const tools = await Promise.all(['../lib/live.mjs', '../../engine/duel.js', '../../engine/fights.js', '../../preview/gallery/random.js', './squares.mjs', '../../engine/abilities.js', '../../engine/catalog.js'].map(f => import(f)));
  if (WHO) { await who(...tools); process.exit(0); }
  const [{ ids, designs }, , , { randomFrom, seedOf }] = tools, from = option('from', 0), rnd = randomFrom(seedOf(`pairs:${from}`)), jobs = [], fights = [];
  if (option('together', 0)) {
    const kind = arg('case') ?? 'A';
    if (!['A', 'B'].includes(kind)) throw new Error('Choose case A or B');
    await compareTogether(tools, kind, from, option('together', 0));
  }
  if (option('streak', 0)) {
    const storage = new Map(), friend = args.includes('--friend') ? 'byte' : null;
    const on = { width: W, height: H, size: S, surfaces: [], occluders: [], at: [['floor', 820], ['floor', 1210]] };
    for (let i = 0; i < option('streak', 0); i++) {
      const god = GODS[i % 3], r = await fight(...tools, god, 'bit', from + i, { on, brief: true, storage, friend });
      fights.push(r);
      console.log(`@fight ${JSON.stringify(r)}`);
      if (r.errors || !r.winner || Number(r.after) !== (r.winner === god ? Math.min(99, r.before + 1) : 0)) process.exitCode = 1;
    }
    const helped = fights.filter(r => r.helped), wins = list => list.filter(r => r.a === r.winner).length;
    console.log(`With ${friend ?? 'nobody'}: gods won ${wins(fights)}/${fights.length}, with help ${wins(helped)}/${helped.length}, side blows ${helped.filter(r => r.landed).length}`);
  }
  for (const [a, b] of FIXED) for (let k = 0; k < option('each', 0); k++) jobs.push([a, b, from + k]);
  for (let k = 0; k < option('chance', 0); k++) { const a = ids[Math.floor(rnd() * ids.length)]; let b; do b = ids[Math.floor(rnd() * ids.length)]; while (b === a); jobs.push([a, b, 1000 + from + k]); }
  for (const wide of WIDTHS) for (const near of [true, false]) for (const pair of [...SHOOTERS, ...MIXED, ...CLOSE]) for (let k = 0; k < option('narrow', 0); k++) jobs.push([...pair, from + k, { on: narrow(wide, near) }, { on: wide, near, shoot: SHOOTERS.includes(pair) ? 2 : MIXED.includes(pair) ? 1 : 0 }]);
  if (option('gods', 0) || option('among', 0)) {
    const only = arg('god'), gods = only ? GODS.filter(id => id === only) : GODS;
    if (!gods.length) throw new Error(`Unknown god: ${only}`);
    // Include every daring opponent and Clawd. Use the same ordinary opponents for each god and each part.
    const kindOf = id => designs[id].fight?.godmode ? 'godmode' : designs[id].fight?.daring !== undefined ? 'daring' : 'ordinary';
    const by = randomFrom(seedOf('others')), sample = ids.filter(id => !GODS.includes(id)).map(id => [by(), id]).sort(([p], [q]) => p - q).map(([, id]) => id);
    const fixed = sample.filter(id => kindOf(id) !== 'ordinary');
    const others = [...fixed, ...sample.filter(id => kindOf(id) === 'ordinary')].slice(0, 40), all = [];
    for (let k = 0; k < option('gods', 0); k++) for (const id of others) for (const god of gods) all.push([...(k % 2 ? [id, god] : [god, id]), 5000 + from + k, { brief: true }, { gods: false, opponentKind: kindOf(id) }]);
    for (let k = 0; k < option('among', 0); k++) GODS.forEach((a, i) => GODS.slice(i + 1).filter(b => !only || a === only || b === only).forEach(b => all.push([...(k % 2 ? [b, a] : [a, b]), 5000 + from + k, { brief: true }, { gods: true }])));
    console.log(`Others: ${others.join(', ')}`);
    jobs.push(...all.filter((_, i) => i % option('of', 1) === option('part', 1) - 1));
  }
  if (option('skins', 0)) {
    const { TEST_SKINS } = await import('../skin/test-skins.mjs'), { testDesign } = await import('../skin/test-design.mjs'), skins = Object.keys(TEST_SKINS).map(testDesign), all = [];
    for (const design of skins) designs[design.id] = design;
    if (arg('extra')) (await import('../../engine/abilities/playerextras.js')).DRAWN.id = arg('extra') === 'none' ? null : arg('extra');
    const by = randomFrom(seedOf('others')), others = ids.filter(id => !GODS.includes(id)).map(id => [by(), id]).sort(([p], [q]) => p - q).map(([, id]) => id).slice(0, 40);
    const only = arg('weapon'), { MOVES } = await import('../../engine/abilities/playerfight.js'), does = only && Object.fromEntries(MOVES.filter(m => m.later && m.id !== only).map(m => [`attack.playerfight.${m.id}`, false]));
    for (let k = 0; k < option('skins', 0); k++) for (const id of others) for (const { id: skin } of skins) all.push([...(k % 2 ? [id, skin] : [skin, id]), 5000 + from + k, { brief: true, ...(only && { off: { [skin]: does } }) }, { skin }]);
    if (args.includes('--among-skins')) {
      (await import('../../engine/abilities/playerfight.js')).DRAWN.beds = false;
      all.length = 0;
      for (let k = 0; k < option('skins', 0); k++) skins.forEach(({ id: a }, i) => skins.slice(i + 1).forEach(({ id: b }) => all.push([...(k % 2 ? [b, a] : [a, b]), 6000 + from + k])));
    }
    jobs.push(...all.filter((_, i) => i % option('of', 1) === option('part', 1) - 1));
  }
  if (option('equals', 0)) {
    const { readyUltras, loadAbilities } = tools[5];
    await loadAbilities(designs);
    const gods = ids.filter(id => (designs[id].fight?.god || designs[id].fight?.godmode) && readyUltras(designs[id]).length), all = [];
    for (let k = 0; k < option('equals', 0); k++) gods.forEach((a, i) => gods.slice(i + 1).filter(b => designs[a].fight.god || designs[b].fight.god).forEach(b => all.push([...(k % 2 ? [b, a] : [a, b]), 7000 + from + k, { brief: true }, { equals: true }])));
    jobs.push(...all.filter((_, i) => i % option('of', 1) === option('part', 1) - 1));
  }
  const began = Date.now(), most = option('minutes', 9) * 60000;
  for (const [a, b, seed, how, more] of jobs) {
    if (Date.now() - began > most) { console.log(`Out of time after ${fights.length} of ${jobs.length}`); break; }
    try { const r = { ...await fight(...tools, a, b, seed, how), ...more }; fights.push(r); console.log(`@fight ${JSON.stringify(r)}`); }
    catch (e) { console.log('FAILED', a, b, seed, e.stack?.split('\n').slice(0, 4).join(' | ')); process.exitCode = 1; }
  }
  if (!option('streak', 0)) tell(fights);
  console.log(`${Math.round((Date.now() - began) / 1000)} s`);
}
