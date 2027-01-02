// The Ambient idle envelope, in the same units as idle-recording.mjs.
// For two on a ledge the gap is already on it. Measure past the outer feet.
import { makeStage, hooks, cast, ability, loadAbilities } from './pretend-stage.mjs';
import { testDesign } from '../skin/test-design.mjs';
import { setMode } from '../../engine/modes.js';
import { admit, open, handOn } from '../../engine/records.js';

export const skins = ['gardener', 'keeper', 'courier', 'knight'].map(testDesign);
await loadAbilities(skins);
// (One that says itself where there's room has no entry in the table, and is measured in a test of its own: playerfishing.test.mjs.)
export const smallIdles = skins[0].moves.idle.filter(id => [ability(id).size].flat().includes('small') && !ability(id).room);
const apart = { playerbows: 22, playerswap: 29, playercake: 35 };

const { findOne } = await import('../../engine/abilities/playerpockets.js');

async function reachOf(id, { face, s, seed, pair = false, find = false }) {
  const stage = makeStage({ seed, s, fps: 60, windows: [{ id: 'w', x1: 10, x2: 240, rise: 50 }] });
  const skin = seed % skins.length;
  const me = stage.add(skins[skin], 'w', 120);
  const friend = pair && stage.add(skins[(skin + 1) % skins.length], 'w', 120 + face * apart[id]);
  const floor = me.y, feet = cast.map(o => o.x);
  let up = 0, left = 0, right = 0, joined = false, frames = 0;
  try {
    setMode('ambient', cast);
    me.face = me.target.face = face;
    if (friend) friend.face = friend.target.face = -face;
    const together = hooks.playWith;
    hooks.playWith = (who, others, script) => {
      const decision = admit(who, id, others);
      if (!decision) return false;
      const record = handOn([who, ...others], decision);
      return together(who, others, tokens => {
        open(tokens, decision, record);
        return script(tokens);
      });
    };
    stage.run(me, g => {
      open([g], admit(me, id));
      return find ? findOne(g, false) : ability(id).idle(g);
    });
    const done = await stage.play(20000, () => cast.every(o => !o.busy), ([l, t, r]) => {
      frames++;
      joined ||= !!friend?.busy;
      up = Math.max(up, (floor - t) / s);
      // Cover both where they began and where they stand now.
      for (const xs of [feet, cast.map(o => o.x)]) {
        left = Math.max(left, (Math.min(...xs) - l) / s);
        right = Math.max(right, (r - Math.max(...xs)) / s);
      }
    });
    if (stage.errors.length) throw stage.errors[0];
    if (!done || frames < 20 || pair !== joined) throw new Error(id + ' did not play');
    return { up, left, right };
  } finally { setMode(null); stage.done(); }
}

export async function* recordings(id) {
  for (const face of [-1, 1]) for (const [seed, s] of [1, 1, 1, 1, 2, 3, 4, 8].entries()) {
    const options = { face, s, seed: seed + (face > 0 ? 8 : 0) };
    if (id !== 'playerswap') yield await reachOf(id, options);
    if (apart[id]) yield await reachOf(id, { ...options, pair: true });
    if (id === 'playerpockets') yield await reachOf(id, { ...options, find: true });
  }
}
