// The player skins' moves, played over and over for as long as you like: the big ones with others, the ones
// they rest with, their weapons on somebody, whole duels with all they can have with them, and their rarer ways to travel, with random skins, sizes, windows, blocks and friends. About
// half is broken off: someone is picked up or taken off the screen, a window moves, gets narrower or goes away.
// The real engine runs on a pretend clock (tools/lib/pretend-stage.mjs), so nothing opens. Looked for: errors,
// runs that never end, someone left crooked or standing on nothing, and things left behind.
//
//   node tools/soak/player.mjs [--for 540] [--seed 1] [--moves playerrace,playertree]
//
// --for: stop after about that many seconds. Exit code 1 when it finds something; a finding starts with the
// move and its number, and --only <number> (with --moves and the same --seed) plays just that one again.
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { makeStage, crooked, props, cast, hooks, ability, loadAbilities, FLOOR, spotPoint } from '../lib/pretend-stage.mjs';
import { testDesign } from '../skin/test-design.mjs';
import { TEST_SKINS } from '../skin/test-skins.mjs';

const { discoverLedges } = await import('../../engine/world.js');
const { travelTo, baseOf } = await import('../../engine/travel.js');
const { attackOnce, duel } = await import('../../engine/fights.js');
const WAYS = { playertree: 'treeSpot', playerfirework: 'rocketSpot', playerbubble: 'bubbleSpot' };   // (what looks for room there)
const BIG = ['playergiant', 'ultra', 'playerpillows', 'playerrace', 'playercake', 'playerbalcony'];                  // ("ultra": two giants, in a duel)
const WEAPONS = ['mace', 'bow', 'rod', 'blocks'];                                                  // (one attack with it, as in a duel)
const FIGHTS = [...WEAPONS, 'duel'];                                                                 // (a whole one, with what it has drawn beside its weapons)
const RESTS = ['playerarmor', 'playerbows', 'playerfishing', 'playerlikeness', 'playerpockets', 'playerswap'];

const { values: options } = parseArgs({ options: { for: { type: 'string', default: '540' }, seed: { type: 'string', default: '1' }, moves: { type: 'string' }, only: { type: 'string' } } });
const until = performance.now() + 1000 * Number(options.for), all = [...BIG, ...FIGHTS, ...RESTS, ...Object.keys(WAYS)], moves = options.moves?.split(',') ?? all;
if (!Number.isFinite(until) || moves.some(m => !all.includes(m))) { console.error(`node tools/soak/player.mjs [--for seconds] [--seed 1] [--moves ${all}] [--only number]`); process.exit(2); }

const skins = Object.keys(TEST_SKINS).map(testDesign), friends = ['clawd', 'bit', 'chrome', 'cat', 'fox', 'snail', 'ghost', 'octopus', 'duck', 'bat'];
const others = await Promise.all(friends.map(async id => JSON.parse(await readFile(new URL(`../../companions/${id}/design.json`, import.meta.url), 'utf8'))));
await loadAbilities(Object.fromEntries([...skins, ...others].map(d => [d.id, d])));
const ways = Object.fromEntries(await Promise.all(Object.entries(WAYS).map(async ([file, room]) => [file, (await import(`../../engine/abilities/${file}.js`))[room]])));

const DESKS = [                                              // [width, height, windows], in companion pixels
  [300, 170, []],
  [330, 190, [{ id: 'a', x1: 20, x2: 120, rise: 80, foot: 20 }, { id: 'b', x1: 235, x2: 310, rise: 74, foot: 20 }]],
  [280, 180, [{ id: 'a', x1: 16, x2: 110, rise: 70, foot: 10 }]],
  [260, 150, [{ id: 'a', x1: 90, x2: 170, rise: 24 }]],
  [240, 160, [{ id: 'a', x1: 0, x2: 240, rise: 150 }]],
  [130, 90, [{ id: 'a', x1: 10, x2: 60, rise: 40, foot: 8 }]],
  [300, 160, [{ id: 'a', x1: 100, x2: 122, rise: 50 }]],
  [300, 160, [{ id: 'a', x1: 60, x2: 160, rise: 50, kind: 'text' }]],
];
const pick = list => list[Math.floor(Math.random() * list.length)], between = (a, b) => a + Math.random() * (b - a);
const count = Object.fromEntries(moves.map(m => [m, { runs: 0, cut: 0, together: 0, longest: 0 }])), findings = [];

// A trip its way has room for, on windows made up until there is one: { from, to } or null.
function tripFor(st, me, room, w, h) {
  const place = l => { const q = l.geom(); return { ledge: l, dx: between(9 * st.s, Math.max(9 * st.s, q.x2 - q.x1 - 9 * st.s)), rest: 'stand' }; };
  for (let k = 0; k < 3000; k++) {
    st.wins.splice(0, st.wins.length, ...[0, 1, 2, 3].map(n => { const len = 26 + Math.random() ** 2 * 190, x1 = between(0, w - len), rise = between(14, h - 36); return { id: `w${n}`, x1, x2: x1 + len, rise, foot: Math.random() < 0.5 ? 0 : between(0, rise * 0.7) }; }));
    const [from, to] = [0, 1].map(() => place(pick([FLOOR, ...discoverLedges()])));
    if (from.ledge.id === to.ledge.id) continue;
    st.stand(me, from);
    if (spotPoint(me, to) && room(me, to, from.ledge)) return { from, to };
  }
  return null;
}

// Somebody on the same surface, some way off.
function beside(st, me) {
  const base = baseOf(me.anchor), { x1, x2 } = base.geom(), far = between(12, 90) * me.s * pick([-1, 1]), x = [me.x + far, me.x - far].find(at => at > x1 + 9 * me.s && at < x2 - 9 * me.s) ?? (me.x - x1 > x2 - me.x ? x1 + 9 * me.s : x2 - 9 * me.s);
  return st.add(pick([...skins, ...others].filter(d => d.id !== me.design.id)), base.id, x / me.s);
}
// One attack of it on that one, which lands, or goes past, or is stopped (where the other one is a skin).
function strikes(me, foe, move) {
  const fate = pick(['hit', 'out']), way = fate === 'out' && foe.design.id.startsWith('skin-') && Math.random() < 0.6 ? 'block' : null;
  hooks.playWith(me, [foe], ([g, gF]) => attackOnce(g, gF, { move, fate, way, after: 300 }));
}

async function tryOne(move, k) {
  const trip = move in WAYS, [w, h, windows] = trip ? [260 + (k * 37) % 260, 150 + (k * 53) % 200, []] : DESKS[Math.floor(k / 5) % DESKS.length];
  const s = [2, 3, 4, 5, 8][k % 5], st = makeStage({ seed: `${options.seed}:${move}:${k}`, s, w, h, windows, fps: k % 3 ? 60 : 30 }), tally = count[move];
  const put = (design, more) => { const q = pick([{ id: 'floor', x1: 0, x2: w }, ...windows, ...windows]); return st.add(design, q.id, between(q.x1 + 9, q.x2 - 9), more); };
  const me = put(pick(skins), { skin: pick([undefined, undefined, 'gold', 'rainbow']), block: pick([undefined, 'linen', 'sleepy', 'parcel', 'gone']) });
  const company = FIGHTS.includes(move) ? [beside(st, me)] : trip ? [] : Array.from({ length: pick(BIG.includes(move) ? [0, 1, 1, 2, 4, 9] : [0, 1, 1]) || (BIG.includes(move) && move !== 'playergiant' ? 1 : 0) }, () => put(pick([...skins, ...others])));
  if (move === 'ultra') company.unshift(put(pick(skins.filter(d => d.id !== me.design.id))));           // (one skin against another)
  const cut = Math.random() < 0.55 ? between(100, trip ? 7000 : move === 'duel' ? 25000 : 12500) : Infinity, how = pick(['pick', 'pick', 'pickother', 'window', 'narrower', 'move', 'leave', 'leaveother', 'again']);
  let did = false, letGo = Infinity, over = 0, together = false;
  const bad = text => findings.push(`${move} ${k} (${me.design.id} at ${s}, ${w} by ${h}, with ${company.map(o => o.design.id).join(', ') || 'nobody'}${did ? `, ${how} at ${Math.round(cut)} ms` : ''}): ${text}`);
  try {
    const struck = new Set(), falling = new Set(), foes = company.slice(0, pick([1, 1, 4])), asked = k % 4 !== 0, t0 = st.now();
    if (trip) {
      const plan = tripFor(st, me, ways[move], w, h);
      if (!plan) return;
      st.run(me, g => travelTo(plan.to, g, move));
    } else if (move === 'ultra') st.run(me, g => ability('playergiantfight').ultra(g, foes, o => { struck.add(o); if (k % 7 === 3) return false; falling.add(o); return true; }));   // (now and then nobody takes the blow)
    else if (WEAPONS.includes(move)) strikes(me, company[0], move);
    else if (move === 'duel') hooks.playWith(me, company, ([g, gF]) => duel(g, gF));
    else st.run(me, async g => { me.idle = !asked; await ability(move).idle(g); });
    const ended = await st.play(move === 'duel' ? 120000 : 60000, () => {
      // (Struck, it does what a duel tells it once it's on something: here, stand.)
      for (const o of falling) if (!cast.includes(o) || o.held || o.anchor) { falling.delete(o); if (o.anchor && !o.held) st.run(o, async () => {}); }
      const el = st.now() - t0, other = pick(company.filter(o => cast.includes(o))) || me, win = pick(st.wins);
      if (!did && company.some(o => !o.idle)) together = true;
      if (!did && el > cut && me.busy) {
        did = true; tally.cut++;
        if (how === 'pick' || how === 'pickother') { st.pickUp(how === 'pick' ? me : other); letGo = el + 300; }
        else if (how === 'window' && win) st.wins.length = 0;
        else if (how === 'narrower' && win) win.x2 = win.x1 + Math.min(30, win.x2 - win.x1);
        else if (how === 'move' && win) { win.x1 += 25; win.x2 += 25; win.rise += 12; }
        else if (how === 'leave') st.leave(me);
        else if (how === 'leaveother' && other !== me) st.leave(other);
        else st.run(me, async () => {});
      }
      if (el > letGo) { letGo = Infinity; for (const o of [...cast]) if (o.held) st.letGo(o); }
      for (const o of cast) if (![o.x, o.y, o.rot, o.jump, o.sink, o.bob, o.s].every(Number.isFinite)) throw new Error(`${o.design.id}: not a number`);
      if (el <= 400 || cast.some(o => o.busy || o.held || !o.anchor)) return false;
      over ||= el;
      // What flies about has gone by then. A flower of the thorns' belongs to its place and folds up by itself, later.
      return el > over + 5000 && ![...props].some(p => p.kind === 'thornflower');
    });
    tally.runs++;
    if (!ended) bad('still going after all that time');
    if (together) tally.together++;
    if (!did) tally.longest = Math.max(tally.longest, Math.round(over));
    if (move === 'ultra' && !did && struck.size !== foes.length) bad(`struck ${struck.size} of ${foes.length}`);
    for (const e of st.errors.slice(0, 2)) bad(e.stack.split('\n').slice(0, 4).join(' | '));
    // (In a fight they walk, and one whose window goes falls just as it is. How far its legs had swung is nothing to see on one that stands, and every run begins without.)
    const left = o => crooked(o).filter(what => what !== 'stride' || !FIGHTS.includes(move));
    for (const o of cast) {
      if (!o.anchor) bad(`${o.design.id} stands on nothing`);
      else if (o.anchor.rest === 'stand' && left(o).length) bad(`${o.design.id} is left crooked: ${left(o).join(', ')}`);
    }
    if (move === 'duel') for (const o of cast) if (o.veil || o.leap || o.over) bad(`${o.design.id} keeps something of the duel: ${['veil', 'leap', 'over'].filter(k => o[k]).join(', ')}`);
    if (props.size) bad(`left behind: ${[...props].map(p => p.kind).join(', ')}`);
  } catch (e) { bad(e.stack.split('\n').slice(0, 5).join(' | ')); }
  finally { st.done(); }
}

if (options.only !== undefined) for (const move of moves) await tryOne(move, Number(options.only));
else for (let k = 0; performance.now() < until && findings.length < 40; k++) for (const move of moves) if (performance.now() < until) await tryOne(move, k);
for (const [move, t] of Object.entries(count)) console.log(`${move}: ${t.runs} runs, ${t.together} with others, ${t.cut} broken off; the longest whole one ${t.longest} ms`);
for (const f of findings) console.log(f.slice(0, 900));
console.log(findings.length ? `${findings.length} findings` : 'nothing wrong');
process.exitCode = findings.length || !Object.values(count).some(t => t.runs) ? 1 : 0;
