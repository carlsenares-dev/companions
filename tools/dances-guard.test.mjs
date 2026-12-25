// A dance of pictures that goes wrong rests, and the companion dances on by itself: what runtime/own-guard.js makes of what plays one,
// played here by a pretend one. (Alone in a file: own-guard.js takes over whatever plays animations when it loads.)
//   node --test tools/dances-guard.test.mjs
import './live-runtime.mjs';                                  // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import '../engine/plays.js';
import { bringPlayer, playsFor } from '../engine/plays-here.js';

test('a dance that throws shows no picture any more, is told once, and what it leaves when it ends early is as it says', async () => {
  const dance = { id: 'my-000000000001', as: 'dance' }, other = { id: 'my-000000000002', as: 'dance' }, told = [], ended = [];
  let throws = false;
  bringPlayer({ ...playsFor({ plays: [dance] }), danceIn: play => ({
    frame(me, beat) { if (throws) throw new Error('a broken dance'); return [play.id, me.name, beat]; },
    cutShort(me) { ended.push([play.id, me.name]); },
  }) });
  const { guardPlays } = await import('../runtime/own-guard.js?alone'), me = { name: 'Bit', design: { plays: [dance, other] } };
  guardPlays((who, play, error) => { told.push([who, play.id, error.message]); who.design = { plays: who.design.plays.filter(one => one !== play) }; return true; });
  const its = playsFor(me.design).danceIn(dance);
  assert.deepEqual(its.frame(me, 3), [dance.id, 'Bit', 3]);
  throws = true;
  assert.deepEqual([its.frame(me, 4), told, me.design.plays], [false, [[me, dance.id, 'a broken dance']], [other]]);
  its.cutShort(me);
  assert.deepEqual(ended, [[dance.id, 'Bit']]);
  // Where nobody lets it rest, it's an error of the companion, as for one somebody made themselves.
  guardPlays(() => false);
  assert.throws(() => its.frame(me, 5), /a broken dance/);
  throws = false;
  assert.equal(its.frame(me, 6)[2], 6);
});
