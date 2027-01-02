// Exercise the records in isolation. Change just the answer, never the caller.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const source = readFileSync(new URL('../engine/records.js', import.meta.url), 'utf8')
  .replace("import { clockNow } from './clock.js';", 'const clockNow = () => 1;')
  .replaceAll("from './", "from '" + new URL('../engine/', import.meta.url).href)
  .replace('function limits(me, what, others, outer) {', `
    export const questions = [];
    let no;
    export function refuse(id) { no = id; questions.length = 0; }
    function limits(me, what, others, outer) {
      questions.push([me, what, others]);
      if (what.id === no) return 'mode';
    `);
const { admit, open, doing, during, close, effect, questions, refuse } =
  await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const free = {
  1: 'look', 2: 'lounge', 3: 'sunglasses', 6: 'hang letGo', 7: 'aside', 36: 'makeRoom', 45: 'keepAway',
  49: 'fall follow moveOn hide return', 50: 'ride', 51: 'hit shake', 52: 'intoSight', 53: 'arrive enter',
  54: 'click pickUp drop firstWords scene',
};
const starts = {
  4: 'typeaway', 5: 'playerarmor', 8: 'nap', 9: 'down', 10: 'bed', 11: 'shareBed', 12: 'alarm',
  13: 'shuffle', 14: 'near', 15: 'far travel', 16: 'wander', 17: 'chair', 18: 'think', 19: 'bug glitch', 20: 'babies',
  21: 'snowball', 22: 'snowFight', 23: 'snowman', 24: 'up', 25: 'offer', 26: 'stack', 27: 'company', 28: 'tease',
  29: 'throw', 30: 'flake', 31: 'pointer', 32: 'game', 33: 'rounds', 34: 'wake startle quake', 35: 'lateReply',
  37: 'party.host', 38: 'party.join', 39: 'basketball.throw', 40: 'fight.duel', 41: 'help', 42: 'watch',
  43: 'fight.evil', 44: 'hunt flee', 46: 'shower', 47: 'firstFlakes', 48: 'leave', 55: 'giveBed', 56: 'dream',
  57: 'cheer', 58: 'poisonpen notaask paperslip seasons foxaway catchme kithara nicelist chainrattle tilesaver ribtune tailchase castleagain nekowash nekoscratch nekoyawn',
  59: 'topple',
};
const effects = new Set([34, 35, 46, 47, 57]);
for (let row = 1; row <= 59; row++) for (const id of (starts[row] ?? free[row]).split(' ')) {
  test(row + ' ' + id, () => {
    const me = { gen: 1 }, friend = { gen: 2 }, g = { me, n: 1 }, other = { me: friend, n: 2 };
    const parent = open([g, other], admit(me, { id: 'outside', turn: true }, [friend]));
    const actor = row === 18 || row === 59 ? other : g;
    let played = 0;
    const script = () => {
      played++;
      const child = doing(actor.me);
      assert.equal(child.id, id);
      assert.equal(child.outer, parent);
      assert.equal(child.by, me);
      return 123;
    };
    const start = () => effects.has(row) ? effect(row === 46 ? null : me, id) : during(actor, id, script);
    refuse(id);
    if (free[row]) {
      assert.equal(start(), 123);
      assert.equal(questions.length, 0);
    } else {
      assert.equal(start(), effects.has(row) ? false : undefined);
      assert.equal(questions.length, 1);
      assert.equal(played, 0);
      assert.equal(doing(me), parent);
      assert.equal(doing(friend), parent);
      assert.equal(parent.turn.owner, parent);
      refuse(null);
      assert.equal(start(), effects.has(row) ? true : 123);
      assert.equal(questions.length, 1);
      refuse(id);
      assert.equal(admit(me, { id, asked: true }).asked, true);
    }
    assert.equal(played, effects.has(row) ? 0 : 1);
    assert.equal(doing(actor.me), parent);
    close(parent, g);
    assert.equal(doing(friend), null);
  });
}

test('a decision carries the participants and intent through a cut without a second question', () => {
  const me = { gen: 1 }, a = {}, b = {}, g = { me, n: 1 };
  refuse(null);
  const decision = admit(me, { id: 'race', by: a, turn: true }, [a, b]);
  assert.deepEqual(decision.members, [me, a, b]);
  assert.deepEqual(questions[0][2], [a, b]);
  assert.equal(questions[0][1].by, a);
  assert.equal(questions[0][1].asked, false);
  refuse('race');
  assert.equal(during(g, decision, () => doing(me).by), a);
  assert.equal(questions.length, 0);
});

test('a refused thought leaves the pose alone and Show me can still play it', async t => {
  const { live } = await import('./lib/live.mjs');
  const records = await import('../engine/records.js');
  const { think } = await import('../engine/acts.js');
  const w = await live(['clawd', 'bit'], { options: { mode: 'ambient' } });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors, []); });
  const me = w.me('clawd'), friend = w.me('bit');
  await w.until(() => me.idle && friend.idle);
  const g = { me, n: me.gen };
  assert.equal(records.admit(me, 'think')?.size, 'small');
  me.does = { ...me.does, think: false };
  for (const by of [me, friend]) {
    const pose = { ...me.pose };
    records.during(g, { id: 'look', by, asked: false }, () => {
      const parent = records.doing(me);
      assert.equal(records.during(g, 'think', think), undefined);
      assert.equal(records.doing(me), parent);
    });
    assert.equal(me.think, false);
    assert.deepEqual(me.pose, pose);
  }
  let result;
  w.runtime.showMe.play('clawd', 'think').then(answer => { result = answer; });
  await w.until(() => me.think, 5000);
  assert.equal(records.doing(me).asked, true);
  assert.equal(me.pose.eyes, 'up');
  await w.until(() => result && me.idle && !me.think, 6000);
  assert.deepEqual(result, { played: true, reason: null });
  assert.equal(me.pose.eyes, 'center');
});
