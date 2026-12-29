// Duels against those that hover: how high up they are when a blow reaches them. "high" is 4 of their squares and more, where a plain blow up
// close goes past. node tools/own-high.mjs <duels>
import { live, ids, designs } from './lib/live.mjs';
import { fightOf } from './lib/drawn-fights.mjs';
import { leaningOf } from './lib/our-plays.mjs';
import { mainOf } from '../engine/at-rest.js';
import { LARGEST } from '../engine/made-source.js';
const { duelOn } = await import('../engine/duel.js'), { possible } = await import('../engine/catalog.js'), { isPlayName } = await import('../engine/plays-here.js'), { floats } = await import('../engine/abilities/anybody.js');
const tall = (rows, i) => (i === 1 ? rows.map(row => row.replace(/([^.])(\.+)$/, (_, ink, gap) => ink + ink.repeat(gap.length))) : rows);
// (As long as a picture has room for: no drawing is more than 48 squares wide, in the editor either, and the fox with its tail is a wide one.)
const longest = design => Math.min(14, (LARGEST - leaningOf(design, 'fight', { view: mainOf(design, 'side') ? 'side' : 'front' }).play.pictures[0].art[0].length) >> 1);
const SHAPES = { 'an arm': {}, 'a long arm': design => ({ arm: longest(design) }), 'the first picture': { hit: 0 }, 'all of it': { art: tall } }, WHO = ['bit', 'chrome', 'fox', 'dino', 'clawd'], fly = ids.filter(id => possible(designs[id], 'fight.duel') && floats({ design: designs[id] }));
console.log('@high who hovers:', fly.join(' '), '| long arms:', WHO.map(id => `${id} ${longest(designs[id])}`).join(', '));
const none = () => ({ blows: 0, landed: 0, high: 0, highLanded: 0, most: 0 });
for (const [what, shape] of Object.entries(SHAPES)) {
  const drawn = none(), plain = none();
  let errors = 0, never = 0;
  for (let i = 0; i < Number(process.argv[2]); i++) {
    const a = WHO[i % WHO.length], b = fly[i % fly.length];
    const world = await live([a, b], { surfaces: [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }], width: 1920, height: 1080, size: 6, seed: `high ${what} ${i}`, options: { gatherings: 'never' } });
    try {
      world.runtime.setOwn(a, { animations: [fightOf(designs[a], typeof shape === 'function' ? shape(designs[a]) : shape)] });
      world.place(a, 'left', 300); world.place(b, 'left', 760);
      await world.play(200);
      const [A, B] = [a, b].map(world.me), t0 = world.now, seen = [];
      world.runtime.commands.startDuel(A, B);
      while (world.now - t0 < 120000 && !(world.now - t0 > 1500 && A.idle && B.idle)) {
        await world.frame();
        const f = duelOn()?.f.get(A), S = f?.attack;
        if (!S || S.firstAt !== undefined || seen.some(one => one.S === S)) continue;
        const one = { S, id: f.lastMove, up: null }; seen.push(one);
        // (As the blow is judged: a frame later it may have been knocked down.)
        let at;
        Object.defineProperty(S, 'firstAt', { configurable: true, enumerable: true, get: () => at, set(t) { at = t; one.up = B.jump / B.s; one.close = S.close; } });
      }
      if (world.now - t0 >= 120000) never++;
      for (const { S, id, up, close } of seen) {
        if (up === null || (!isPlayName(id) && !close)) continue;
        const r = isPlayName(id) ? drawn : plain;
        r.blows++; r.most = Math.max(r.most, Math.round(up * 10) / 10);
        if (S.connected) r.landed++;
        if (up >= 4) { r.high++; if (S.connected) r.highLanded++; }
      }
      errors += world.errors.length; if (world.errors.length) console.log(String(world.errors[0]?.stack).split('\n').slice(0, 5).join(' | '));
    } finally { await world.close(); }
  }
  console.log('@high', what, JSON.stringify({ drawn, plain, errors, never }));
}
