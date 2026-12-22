// The long random run that cuts moves short (tools/soak/interrupt.mjs) sees a move that crashes, and counts only
// what really tested something. Its moves here are broken ones, put in the place of a companion's own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, soak, trial, verdict } from './soak/interrupt.mjs';

const E = await open();
await E.loadAbilities(E.designs);
const { wait } = await import('../engine/core.js');
const company = ['duck'];
// An own thing of this companion's, played by `idle` for as long as `job` takes.
const [mover, key] = E.ids.map(id => [id, E.catalog.ownIdle(E.designs[id]).find(k => E.ability(k)?.idle && !E.ability(k).partners)]).find(([, k]) => k);
async function broken(idle, job) {
  const move = E.ability(key), was = move.idle, lines = [];
  move.idle = idle;
  try { return await job(line => lines.push(line), lines); } finally { move.idle = was; }
}
const options = { names: [mover], moves: [key], kinds: ['clicked'], times: 2, with: company };

test('a move that crashes is a finding, not one that can\'t be shown', () => broken(async g => { await wait(300, g); throw new Error('the lid is stuck'); }, async (say, lines) => {
  const got = await soak(E, options, say), { ok } = verdict(got);
  assert.ok(got.bad >= 1, 'a finding');
  assert.match(lines.join('\n'), /whole: .*the lid is stuck/);
  assert.deepEqual([got.runs, got.wholes, got.cuts, ok], [1, 0, 0, false], 'and it is not cut short');
}));

test('a crash only when it is cut short is a finding too, also beside an error of the whole move', () => {
  const crash = async g => {
    console.error(new Error('said by the whole move'));
    try { await wait(3000, g); } catch (e) { throw Object.assign(new Error('its cleanup broke'), { cause: e }); }
  };
  return broken(crash, async (say, lines) => {
    const got = await soak(E, options, say), text = lines.join('\n');
    assert.match(text, /whole: .*said by the whole move/);
    assert.match(text, /clicked at [\d. s,]+: .*its cleanup broke/);
    assert.doesNotMatch(text, /clicked at .*said by the whole move/, 'what the whole move says is said once');
    assert.equal(got.cuts, 2);
  });
});

test('a sound move is played whole and cut short, and nothing is found', () => broken(async g => { await wait(3000, g); }, async (say, lines) => {
  const got = await soak(E, options, say);
  assert.deepEqual([got.runs, got.wholes, got.cuts, got.bad], [3, 1, 2, 0], lines.join('\n'));
  assert.equal(verdict(got).ok, true);
}));

test('a move that can\'t be shown tested nothing, and a run of only those is red', async () => {
  const got = await soak(E, { ...options, moves: ['nosuchmove'] }, () => {});
  assert.deepEqual([got.runs, got.wholes, got.cuts, got.bad], [1, 0, 0, 0]);
  assert.deepEqual(got.wasted, { "can't be shown: unknown": 1 });
  assert.equal(verdict(got).ok, false);
});

test('a cut after the move is over, or one that doesn\'t happen, tested nothing', () => broken(async g => { await wait(500, g); }, async () => {
  const late = await trial(E, mover, key, { kind: 'clicked', when: 1, length: 5000, company, seed: 1 });
  assert.deepEqual([late.tested, late.note, late.errors], [false, 'over already', []]);
  const alone = await trial(E, mover, key, { kind: 'partner', when: 1, length: 200, company: [], seed: 1 });
  assert.deepEqual([alone.tested, alone.note, alone.errors], [false, 'nobody else there', []]);
  const cut = await trial(E, mover, key, { kind: 'picked', when: 1, length: 200, company, seed: 1 });
  assert.deepEqual([cut.tested, cut.note, cut.errors], [true, null, []]);
}));

test('letters left swapped by a cut are a finding, the colors a companion wears anyway are not', async () => {
  const { nextColor, colorsOf } = await import('../engine/abilities/edgecolors.js');
  const corner = 'cornerdrift', own = E.ability(corner), was = own.idle;
  const play = async cut => {
    const lines = [];
    // (Whole, it goes once round all its colors and ends with the one it had.)
    own.idle = async g => {
      try { await wait(3000, g); } catch (e) { cut(g.me); throw e; }
      for (let i = colorsOf(g.me).length; i > 0; i--) nextColor(g.me);
    };
    await soak(E, { ...options, names: ['corner'], moves: [corner] }, line => lines.push(line));
    return lines.join('\n');
  };
  try {
    // (At its first color no letters are swapped, at any other some are.)
    let cuts = 0;
    const text = await play(me => { cuts++; do nextColor(me); while (me.edge % colorsOf(me).length); });
    assert.ok(cuts > 0, 'it was cut short');
    assert.doesNotMatch(text, /clicked at/);
    assert.match(await play(me => { me.pose.swap = { L: 'K' }; }), /clicked at .*corner\.pose\.swap/);
  } finally { own.idle = was; }
});
