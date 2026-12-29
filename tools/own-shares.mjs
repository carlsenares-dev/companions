// How often a drawn attack comes, by kind of fighter: node tools/own-shares.mjs <kind> <duels>
import { live, designs } from './lib/live.mjs';
import { fightOf } from './lib/drawn-fights.mjs';
import { designOf, small } from './lib/drawn-skins.mjs';
import { layOwn } from '../engine/own-play.js';
import { withPlays } from '../engine/plays.js';
const { duelOn } = await import('../engine/duel.js'), { env } = await import('../engine/core.js'), { spanOf } = await import('../engine/companion.js'), { isPlayName } = await import('../engine/plays-here.js');
const MADE = 'my-000000000001';
const plain = { ...designOf(small()), id: 'bit' };
const SOME = { single: ['chrome', 'bit', 'fox', 'dino'], several: ['clawd'], god: ['ares', 'zeus', 'hades'], shoots: ['artemis', 'snowman', 'mail'], made: [MADE] }, FOES = ['dino', 'cat', 'panda', 'bee', 'android'];
const [kind, count, how = 'one'] = process.argv.slice(2), sets = { one: [{}], two: [{}, { times: [300, 200, 200], arm: 3 }], slow: [{ times: [2400, 200, 200] }], quick: [{ times: [300, 200, 200] }] };
designs[MADE] = { ...plain, id: MADE };
if (how !== 'none') designs[MADE] = withPlays({ ...layOwn(plain, sets[how].map((one, n) => ({ for: 'bit', ...fightOf(plain, { n: n + 1, ...one }) }))).design, id: MADE });
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s, r = { could: 0, came: 0, all: 0, drawn: 0, hit: 0, out: 0, wins: 0, last: 0, errors: 0, three: 0, first: 0, seconds: 0, never: 0 };
for (let i = 0; i < Number(count); i++) {
  const a = SOME[kind][i % SOME[kind].length], b = FOES.filter(id => id !== a)[i % (FOES.length - 1)];
  const world = await live([a, b], { surfaces: [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }], width: 1920, height: 1080, size: 6, seed: `shares ${how} ${i}`, options: { gatherings: 'never' } });
  try {
    if (how !== 'none' && a !== MADE) world.runtime.setOwn(a, { animations: sets[how].map((one, n) => fightOf(designs[a], { n: n + 1, ...one })) });
    world.place(a, 'left', 300); world.place(b, i % 4 ? 'left' : 'right', i % 4 ? 760 : 1300);
    await world.play(200);
    const [A, B] = [a, b].map(world.me), t0 = world.now, did = [];
    world.runtime.commands.startDuel(A, B);
    let D = null, close = false, last = null;
    while (world.now - t0 < 120000 && !(world.now - t0 > 1500 && A.idle && B.idle)) {
      await world.frame();
      D ??= duelOn();
      const f = D?.f.get(A), S = f?.attack;
      if (D) close ||= Math.abs(A.y - B.y) < 8 * env.S && Math.abs(A.x - B.x) - wide(A) - wide(B) < 12 * env.S;
      if (S && S !== last) { last = S; did.push([f.lastMove, S, S.fate]); }
    }
    const mine = did.filter(([id]) => isPlayName(id));
    if (world.now - t0 >= 120000) r.never++;
    if (did.length >= 3) { r.three++; if (close) { r.could++; if (mine.length) r.came++; } }
    r.all += did.length; r.drawn += mine.length; r.hit += mine.filter(([, S]) => S.connected).length; r.out += mine.filter(([,, fate]) => fate === 'out').length;
    r.first += did.slice(0, 3).some(([id]) => isPlayName(id)) ? 1 : 0; r.seconds += (world.now - t0) / 1000;
    if (D?.result?.winner === A) { r.wins++; if (isPlayName(did.at(-1)?.[0] ?? '')) r.last++; }
    r.errors += world.errors.length; if (world.errors.length) console.log(String(world.errors[0]?.stack).split('\n').slice(0, 5).join(' | '));
  } finally { await world.close(); }
}
console.log('@shares', kind, how, count, JSON.stringify(r));
