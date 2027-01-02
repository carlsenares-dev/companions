// How fights come out under the rule of who wins (engine/who-wins.js): what was settled at the bow, and what was then seen of it. The same numbers
// give the same fights.
//   node tools/fights/rule.mjs --gods 2000 [--from 0] [--part 1 --of 4]     a god against somebody who isn't one, with a friend of that one and one who
//                                                                           watches, after zero to four wins of the gods in a row
//   node tools/fights/rule.mjs --pair 650                                   Bit or Byte against a god, with the other one of the two there
//   node tools/fights/rule.mjs --strong 600                                 those who could stand up to a god against the others, with ODDS.strong at 0.75
//   node tools/fights/rule.mjs --tell a.log b.log                           what several of these found, together
import { readFileSync } from 'node:fs';
import { live, designs, ids } from '../lib/live.mjs';
import { testDesign } from '../skin/test-design.mjs';
import { duelOn } from '../../engine/duel.js';
import { watch } from '../../engine/fights.js';
import { friendsOf } from '../../engine/friends.js';
import { ODDS, isStrong } from '../../engine/who-wins.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const args = process.argv.slice(2), option = (name, or = 0) => Number(args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : or);
const SKIN = testDesign('gardener');
designs[SKIN.id] = SKIN;
const as = id => ({ design: designs[id] }), GODS = ids.filter(id => designs[id].fight?.god), OTHERS = ids.filter(id => !designs[id].fight?.god);
const STRONG = [...ids, SKIN.id].filter(id => isStrong(as(id))), ORDINARY = OTHERS.filter(id => !STRONG.includes(id));
const edge = (id, x1, x2, y) => ({ id, kind: 'edge', x1, x2, y }), SURFACES = [edge('left', 60, 1000, 330), edge('right', 1060, 1860, 430)];

async function fight(a, b, seed, wins, others) {
  const rnd = randomFrom(seedOf(`rule:${seed}:${a}:${b}`)), pickOf = list => list[Math.floor(rnd() * list.length)];
  const storage = new Map([['gods.wins', String(wins)]]), all = [a, b, ...others];
  const w = await live(all, { width: 1920, height: 1080, size: 5, surfaces: SURFACES, storage, seed: `${a}:${b}:${seed}`, options: { gatherings: 'never' } });
  try {
    const where = pickOf(['floor', 'floor', 'left', 'right']), [from, to] = { floor: [420, 1500], left: [200, 860], right: [1160, 1760] }[where];
    w.place(a, where, from + (to - from) * 0.35 * rnd()); w.place(b, where, to - (to - from) * 0.35 * rnd());
    others.forEach((id, i) => w.place(id, i ? 'floor' : where, i ? 150 : rnd() < 0.5 ? from - 90 : to + 90));
    await w.play(300);
    w.runtime.commands.startDuel(w.me(a), w.me(b));
    await w.until(duelOn, 5000);
    const D = duelOn(), t0 = w.now, { god, winner, wins: count, lastHit, checked, onGodResult, ...plan } = D.favor ?? {};
    for (const id of others) w.runtime.commands.run(w.me(id), g => watch(g, D));
    let struck = null;
    while (duelOn() && w.now - t0 < 120000) { await w.frame(); if (!struck && D.ultra?.struck.has(D.ultra.targets[0])) struck = D.ultra.targets[0].design.id; }
    const two = !!D.ultra?.friend;
    return { a, b, seed, wins, plan, planned: winner?.design.id ?? null, winner: D.result?.winner?.design.id ?? null, end: Object.keys(D.result ?? { never: 1 })[0], big: struck && { by: D.ultra.by.design.id, on: struck, two },
      came: D.help?.me.design.id ?? null, hit: !!D.help?.hit, rescue: !!D.help?.rescue, after: storage.get('gods.wins'), ms: w.now - t0, errors: w.errors.map(e => String(e.stack ?? e).split('\n').slice(0, 4).join(' | ')) };
  } finally { await w.close(); }
}

const pct = (n, of) => (of ? `${(100 * n / of).toFixed(1)} % (${n} of ${of})` : '-');
function tell(every) {
  const isGod = id => GODS.includes(id), gods = every.filter(r => isGod(r.a) || isGod(r.b)), others = every.filter(r => !gods.includes(r));
  for (const r of every.filter(r => r.errors.length || r.end === 'never').slice(0, 10)) console.log('!!', r.a, r.b, r.seed, r.end, r.errors[0] ?? '');
  console.log(`${every.length} fights, ${every.filter(r => r.errors.length).length} with an error, called off ${every.filter(r => r.end === 'off').length}, a draw ${every.filter(r => r.end === 'draw').length}, peace ${every.filter(r => r.end === 'peace').length}`);
  if (gods.length) {
    const godOf = r => (isGod(r.a) ? r.a : r.b), lost = gods.filter(r => r.winner && r.winner !== godOf(r)), byBig = r => r.big?.on === godOf(r);
    console.log(`A god against somebody who isn't one: ${gods.length}. The god beaten ${pct(lost.length, gods.length)}, without a big attack that hit it ${lost.filter(r => !byBig(r) && !r.rescue).length}, and with a hit but not beaten ${gods.filter(r => byBig(r) && r.winner === godOf(r)).length}`);
    console.log(`The count wrong after it: ${gods.filter(r => r.winner && !r.rescue && Number(r.after) !== (r.winner === godOf(r) ? r.wins + 1 : 0)).length}`);
    const of = (name, its, seen) => console.log(`  ${name}: settled in ${pct(its.length, gods.length)}, seen in ${pct(its.filter(seen).length, its.length)} of those`);
    const sole = r => !r.plan.help && !(r.pair && r.plan.pair);
    of('the big attack, with nobody to help', gods.filter(r => sole(r) && r.plan.big), r => r.big?.by === godOf(r));
    of('a blow, with nobody to help', gods.filter(r => sole(r) && !r.plan.big), r => r.winner === godOf(r) && !r.big);
    of('somebody comes to help', gods.filter(r => r.plan.help && !(r.pair && r.plan.pair)), r => r.hit);
    for (let wins = 0; wins < ODDS.help.length; wins++) { const its = gods.filter(r => r.wins === wins); console.log(`  after ${wins}: help settled in ${pct(its.filter(r => r.plan.help).length, its.length)}, and somebody came in ${pct(its.filter(r => r.plan.help && r.came).length, its.filter(r => r.plan.help).length)} of those`); }
    const pair = gods.filter(r => r.pair);
    if (pair.length) {
      console.log(`  two with an attack of their own there: ${pair.length}, settled to do it in ${pct(pair.filter(r => r.plan.pair).length, pair.length)}`);
      for (const what of ['hits', 'dodged', 'blocked', 'returned']) { const its = pair.filter(r => r.plan.pair === what); console.log(`    ${what}: ${pct(its.length, pair.filter(r => r.plan.pair).length)}, the god beaten in ${pct(its.filter(r => r.winner && r.winner !== godOf(r)).length, its.length)} of those`); }
    }
  }
  if (others.length) {
    const strong = r => (isStrong(as(r.a)) ? r.a : r.b);
    console.log(`A strong one against the others: ${others.length}, it won ${pct(others.filter(r => r.winner === strong(r)).length, others.length)}; whoever was to win did in ${pct(others.filter(r => r.winner === r.planned).length, others.length)}`);
    for (const id of STRONG) { const its = others.filter(r => strong(r) === id); console.log(`  ${id}: won ${pct(its.filter(r => r.winner === id).length, its.length)}`); }
  }
}

if (args[0] === '--tell') tell(args.slice(1).flatMap(f => readFileSync(f, 'utf8').split('\n').filter(l => l.includes('@rule ')).map(l => JSON.parse(l.slice(l.indexOf('@rule ') + 6)))));
else {
  const jobs = [], rnd = randomFrom(seedOf('rule')), one = list => list[Math.floor(rnd() * list.length)];
  for (let k = 0; k < option('gods'); k++) {
    const god = GODS[k % GODS.length], other = one(OTHERS.filter(id => !designs[id].fight?.godmode)), friends = friendsOf(other).filter(id => designs[id] && !GODS.includes(id) && id !== other);
    const friend = friends.length ? one(friends) : null, fan = one(ORDINARY.filter(id => id !== other && id !== friend));
    jobs.push([...(k % 2 ? [other, god] : [god, other]), k, Math.floor(k / GODS.length) % 5, [friend, fan].filter(Boolean), {}]);
  }
  for (let k = 0; k < option('pair'); k++) {
    const god = GODS[k % GODS.length], [one, friend] = k % 4 < 2 ? ['bit', 'byte'] : ['byte', 'bit'];
    jobs.push([...(k % 2 ? [one, god] : [god, one]), 20000 + k, Math.floor(k / GODS.length) % 5, [friend], { pair: true }]);
  }
  for (let k = 0; k < option('strong'); k++) { const strong = STRONG[k % STRONG.length], other = one(ORDINARY); jobs.push([...(k % 2 ? [other, strong] : [strong, other]), 50000 + k, 0, [], {}]); }
  if (option('strong')) ODDS.strong = 0.75;
  const found = [], from = option('from'), end = Date.now() + 60000 * option('minutes', 50);
  for (const [i, [a, b, seed, wins, others, more]] of jobs.slice(from).entries()) {
    if (i % option('of', 1) !== option('part', 1) - 1) continue;
    if (Date.now() > end) { console.log(`Out of time after ${found.length}`); process.exitCode = 1; break; }
    const r = { ...await fight(a, b, seed, wins, others), ...more };
    found.push(r);
    console.log(`@rule ${JSON.stringify(r)}`);
  }
  tell(found);
}
