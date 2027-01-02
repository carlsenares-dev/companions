// How often the figures from books, paintings and old games get a friend into something: each of them once in a while,
// whichever of its moves it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, ability, loadAbilities, hooks } from './lib/pretend-stage.mjs';

const { gatherings } = await import('../engine/activity.js');
const WITH_FRIENDS = { 'cheshire-cat': ['allmad'], 'white-rabbit': ['fallin', 'herald'], 'humpty-dumpty': ['greatfall', 'paysextra'], pinocchio: ['fibs'], nutcracker: ['walnut'], sherlock: ['footprints', 'violin'], dracula: ['noglass', 'nightmusic', 'supper'],
  frankenstein: ['learnswords'], scream: ['silentscream', 'jarscream'], snake: ['framed'], mine: ['minefield', 'nextdoor'],
  cthulhu: ['oldonecall', 'oldonetap'], 'mona-lisa': ['monapaints', 'monastill', 'monastolen'], 'nota-bot': ['notaask'], 'robin-hood': ['robinshare'], 'don-quixote': ['dulcinea'], 'tin-man': ['silkheart'], scarecrow: ['toomuchstraw'], 'red-hood': ['bigeyes'], 'puss-in-boots': ['carabas'],
  'lucky-cat': ['kobancall'] };
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));

for (const [id, moves] of Object.entries(WITH_FRIENDS)) test(`${id}: ${moves.join(', ')}`, async () => {
  const design = read(id), stage = makeStage({ s: 3, w: 400, h: 160 }), friend = read('duck');
  await loadAbilities([design, friend]);
  const me = stage.add(design, 'floor', 180);
  stage.add(friend, 'floor', 215);
  const real = hooks.playWith;
  let asked = 0;
  hooks.playWith = () => { asked++; return true; };
  // Whether it asks its friend when it gets round to this move now. (Some leave it to chance: eight times.)
  const asks = async move => {
    const before = asked;
    for (let k = 0; k < 8 && asked === before; k++) {
      stage.run(me, async g => { me.idle = true; await ability(move).idle(g); });
      await stage.play(200);
      stage.run(me, async () => {});                                  // (whatever it does alone ends here)
      await stage.play(200);
    }
    return asked > before;
  };
  try {
    for (const first of moves) {
      for (const one of [me, ...moves.map(ability)]) delete one.metAt;
      assert.equal(await asks(first), true, `${first}: a friend is there`);
      // (When that was is kept by who asked, or by the move for all who can start it.)
      const keeps = ability(first).metAt === undefined ? me : ability(first), since = keeps.metAt;
      for (const next of moves) {
        keeps.metAt = since - 5.5 * 60000 * gatherings().wait;
        assert.equal(await asks(next), false, `${next}, five and a half minutes after ${first}`);
        keeps.metAt = since - 8 * 60000 * gatherings().wait;
        assert.equal(await asks(next), true, `${next}, eight minutes after ${first}`);
      }
    }
    assert.deepEqual(stage.errors, []);
  } finally { hooks.playWith = real; }
});
