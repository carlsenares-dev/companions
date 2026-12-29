// How long the player skins keep their own armor on, over many random runs (only to compare two versions).
import test from 'node:test';
import { makeStage, loadAbilities } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
const { dress } = await import('../engine/abilities/playerarmor.js'), { aliveLoop } = await import('../engine/acts.js');
(await import('../engine/abilities/playerextras.js')).DRAWN.id = null;
const skins = Object.keys(TEST_SKINS).map(testDesign);
await loadAbilities(Object.fromEntries(skins.map(d => [d.id, d])));
test('days in armor', async () => {
  const wore = [], late = [];
  for (let n = 0; n < 60; n++) {
    const stage = makeStage({ s: 3, seed: `a day in armor, ${n}` }), me = stage.add(skins[n % skins.length], 'floor', 400);
    me.does = Object.fromEntries(['playerhide', 'playerpillows', 'playerrace'].map(id => [id, false]));
    let on = 0, off = 0, live = false, meant = 0;
    stage.run(me, dress);
    await stage.play(400000, () => {
      if (!live && me.over?.until) { live = true; on = stage.now(); stage.run(me, g => aliveLoop(g, { alive: () => true, chatOpen: () => false, idleFor: () => 0, wakeUp: () => true })); }
      if (me.over?.until) meant = me.over.until;
      if (live && !me.over) off ||= stage.now();
      return off > 0;
    });
    if (stage.errors.length) throw stage.errors[0];
    wore.push(off ? Math.round((off - on) / 1000) : -1); late.push(Math.round((off - meant) / 1000)); stage.done();
  }
  const by = a => [...a].sort((x, y) => x - y), at = (a, q) => by(a)[Math.floor(q * (a.length - 1))], five = [];
  for (let k = 0; k < wore.length; k += 5) five.push(wore.slice(k, k + 5).filter(x => x <= 120).length);
  console.log(`DAYS worn: least ${at(wore, 0)}, half ${at(wore, .5)}, 90 % ${at(wore, .9)}, most ${at(wore, 1)}; after its time: half ${at(late, .5)}, 90 % ${at(late, .9)}, most ${at(late, 1)}; over 120 s: ${wore.filter(x => x > 120).length} of ${wore.length}; of each five up to 120 s: ${five.join(' ')}`);
});
