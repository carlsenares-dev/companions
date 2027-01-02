// The part for trying things in a test version (app/trials/): what was chosen gets through the app whole, and what couldn't be
// done is said. The fights themselves stand in here.
import './as-staged.mjs';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

globalThis.heard = [];
const STANDS_IN = {
  'fight-choices.js': 'export const options = (designs, choice) => ({ choice, things: [], who: { left: [], right: [] } });',
  'fight-trials.js': `export const createFightTrials = () => ({ start: async choice => { heard.push(choice); return choice.do === 'armor' ? { ok: false, why: 'busy', who: 'bit' } : { ok: true }; } });
    export const createModeTrials = () => ({ spread: async () => { heard.push('spread'); return { ok: false, why: 'mode' }; } });`,
};
registerHooks({
  // (In the app the menu's folder is beside app/, here it is beside desktop/: scripts/stage.mjs.)
  resolve: (specifier, context, next) => (specifier.startsWith('../../ui/') ? next(`../${specifier}`, context) : Object.keys(STANDS_IN).some(file => specifier.endsWith(file)) ? { url: new URL(specifier, context.parentURL).href, format: 'module', shortCircuit: true } : next(specifier, context)),
  load: (url, context, next) => { const file = Object.keys(STANDS_IN).find(one => url.endsWith(one)); return file ? { format: 'module', source: STANDS_IN[file], shortCircuit: true } : next(url, context); },
});
const { pack, unpack } = await import('../app/trials/choice.js');
const { play } = await import('../app/trials/play.js');
const { createTrials } = await import('../app/trials/part.js');

test('what was chosen gets through in 64 characters, also with the longest words and ids', () => {
  const most = { do: 'twelve-signs', by: 'right', which: 'twelve-signs', brings: null, covers: null, end: null, third: 'my-abcdefghijkl' };
  assert.ok(pack(most).length <= 64, `${pack(most).length}`);
  assert.deepEqual(unpack(pack(most)), most);
  const beds = { do: 'beds', by: null, which: null, brings: 'twelve-signs', covers: 'twelve-signs', end: 'twelve-signs', third: null };
  assert.ok(pack(beds).length <= 64, `${pack(beds).length}`);
  assert.deepEqual(unpack(pack(beds)), beds);
});

test('it is asked of the one on the left with the one on the right, and answers as a Show me does', async () => {
  heard.length = 0;
  const on = (choice, id = 'clawd', partner = 'bit') => play({}, { id, with: partner, what: pack(choice) });
  assert.deepEqual(await on({ do: 'friend', by: 'left', third: 'duck' }), { played: true, reason: null });
  assert.deepEqual([heard[0].left, heard[0].right, heard[0].third, heard[0].do, heard[0].by], ['clawd', 'bit', 'duck', 'friend', 'left']);
  assert.deepEqual(await on({ do: 'armor' }), { played: false, reason: 'busy:bit' });
  assert.deepEqual(await on({ do: 'spread' }, 'clawd', null), { played: false, reason: 'mode' });
  assert.equal(heard.at(-1), 'spread');
});

function menu(answer) {
  const asked = [], trials = createTrials({ designs: () => ({ bit: {}, clawd: {}, duck: {} }), nameOf: id => id.toUpperCase(), isOn: id => id === 'clawd',
    ask: async (...how) => { asked.push(how); return answer; } });
  return { trials, asked };
}

test('it is asked for once, whoever is on the screen: nobody is switched on for it', async () => {
  const { trials, asked } = menu({ played: true, reason: null });
  trials.choose({ do: 'friend', left: 'duck', right: 'bit', third: 'clawd' });
  await trials.start();
  assert.equal(asked.length, 1);
  assert.deepEqual([...asked[0].slice(0, 2), asked[0][2].with, unpack(asked[0][2].what).third], ['duck', 'trial', 'bit', 'clawd']);
  assert.equal(trials.said(), 'There it is.');
});

test('it says what was in the way', async () => {
  for (const [answer, says] of [[{ played: false, reason: 'busy:bit' }, /^BIT is busy/], [{ played: false, reason: 'elsewhere:duck' }, /^DUCK is on another screen/], [{ played: false, reason: 'absent:duck' }, /^DUCK couldn't come/],
    [{ played: false, reason: 'impossible' }, /can't do that/], [{ played: false, reason: 'paused' }, /hidden or paused/], [{ played: false, reason: 'odd' }, /\(odd\)/], [false, /\(error\)/]]) {
    const { trials, asked } = menu(answer);
    trials.choose({ do: 'big', left: 'clawd', right: 'bit' });
    await trials.start();
    assert.match(trials.said(), says);
    assert.equal(asked.length, 1);
  }
});

test('the calm modes need nobody chosen: whoever is there is asked', async () => {
  const { trials, asked } = menu({ played: false, reason: 'mode' });
  trials.choose({ do: 'spread', left: 'bit', right: 'duck' });
  await trials.start();
  assert.deepEqual([asked[0][0], asked[0][2].with, unpack(asked[0][2].what).do], ['clawd', null, 'spread']);
  assert.match(trials.said(), /Ruhig/);
});
