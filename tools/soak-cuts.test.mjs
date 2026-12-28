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
  assert.deepEqual([got.runs, got.wholes, got.cuts], [1, 0, 0]);
  assert.deepEqual(got.wasted, { "can't be shown: unknown": 1 });
  assert.equal(verdict(got).ok, false);
});

test('a move nobody has is a finding, also beside one that is fine', () => broken(async g => { await wait(3000, g); }, async (say, lines) => {
  const got = await soak(E, { ...options, moves: [key, 'nosuchmove'] }, say);
  assert.equal(got.cuts, 2);
  assert.equal(got.bad, 1);
  assert.match(lines.join('\n'), /nosuchmove: none of them has it/);
}));

test('a cut counts only while the move is still going, to the very frame', () => {
  let done = false;
  return broken(async g => { done = false; await wait(500, g); done = true; }, async () => {
    const { took } = await trial(E, mover, key, { company, seed: 1 }), counted = [];
    for (let ms = took - 150; ms <= took + 50; ms += 25) {
      const got = await trial(E, mover, key, { kind: 'clicked', when: 1, length: ms, company, seed: 1 });
      assert.equal(got.tested, !done, `at ${ms} of ${took} ms`);
      counted.push(got.tested);
    }
    assert.ok(counted[0] && !counted.at(-1), 'some were in time and some were not');
  });
});

test('a cut after the move is over, or one that doesn\'t happen, tested nothing', () => broken(async g => { await wait(500, g); }, async () => {
  const late = await trial(E, mover, key, { kind: 'clicked', when: 1, length: 5000, company, seed: 1 });
  assert.deepEqual([late.tested, late.note, late.errors], [false, 'over already', []]);
  const alone = await trial(E, mover, key, { kind: 'partner', when: 1, length: 200, company: [], seed: 1 });
  assert.deepEqual([alone.tested, alone.note, alone.errors], [false, 'nobody else in it then', []]);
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

test('with --all every key Show me has is played, file basketball too, though it has no switch', async t => {
  let late = false;                                              // (out of time once it knows what to play: then it says what it didn't)
  const now = performance.now;
  performance.now = () => (late ? Infinity : now.call(performance));
  t.after(() => { performance.now = now; });
  const asked = async id => {
    late = false;
    const { unreached } = await soak(E, { names: [id], all: true, for: 600 }, () => { late = true; });
    return unreached.map(text => text.slice(id.length + 1));
  };
  const throws = await asked('terminal');
  for (const key of ['near', 'pests:bug', 'dance.step', 'party.join', 'lettertrain', 'lean', 'basketball.throw']) assert.ok(throws.includes(key), `${key} is missing: ${throws.join(', ')}`);
  assert.ok((await asked('kasa-obake')).includes('basketball.catch'));
  assert.ok(!(await asked('bit')).some(key => key.startsWith('basketball')), 'Bit takes no part in it');
});

// ---------- what stays on purpose ----------
const { props } = await import('../engine/stage.js');
const { lookFor } = await import('../engine/skins.js');
const { clockNow } = await import('../engine/clock.js');
const found = lines => lines.filter(l => /whole: | at [\d. s,]+: /.test(l)).join('\n');
// A thing put down that says it stays for `ms`, and does for `really` ms.
const putDown = (kind, ms, really) => async g => {
  const thing = { kind, owner: null, until: clockNow() + ms, draw(now) { if (now > thing.until - ms + really) props.delete(thing); } };
  props.add(thing);
  await wait(300, g);
};

test('something that says how long it stays has that long, and is a finding if it stays on', async () => {
  await broken(putDown('egg', 60000, 60000), async (say, lines) => { await soak(E, options, say); assert.equal(found(lines), ''); });
  await broken(putDown('egg', 60000, Infinity), async (say, lines) => { await soak(E, options, say); assert.match(found(lines), /whole: a prop stays: egg/); });
  props.clear();
  // (And only that waits: something else that's left lying about is seen at once, though it's gone by then.)
  await broken(async g => { await putDown('egg', 60000, 60000)(g); const at = clockNow(); const bubble = { kind: 'bubble', owner: null, draw(now) { if (now > at + 20000) props.delete(bubble); } }; props.add(bubble); },
    async (say, lines) => { await soak(E, options, say); assert.match(found(lines), /whole: a prop stays: bubble/); assert.doesNotMatch(found(lines), /egg/); });
  await broken(async g => { props.add({ kind: 'crumb', owner: null, draw() {} }); await wait(300, g); }, async (say, lines) => { await soak(E, options, say); assert.match(found(lines), /whole: a prop stays: crumb/); });
  props.clear();
});

test('each thing has its own time, also beside one that stays longer, and so has what it leaves in its place', async () => {
  const both = async g => { await putDown('berry', 20000, 42000)(g); await putDown('egg', 60000, 60000)(g); };
  await broken(both, async (say, lines) => { await soak(E, options, say); assert.match(found(lines), /whole: a prop stays: berry/); assert.doesNotMatch(found(lines), /egg/); });
  // (An egg, and the chick that comes out of it, which goes when it said it would.)
  const hatches = async g => {
    const egg = { kind: 'egg', owner: null, until: clockNow() + 20000, draw(now) {
      if (now <= egg.until) return;
      props.delete(egg);
      const chick = { kind: 'chick', owner: null, until: now + 30000, draw(t) { if (t > chick.until) props.delete(chick); } };
      props.add(chick);
    } };
    props.add(egg);
    await wait(300, g);
  };
  await broken(hatches, async (say, lines) => { await soak(E, options, say); assert.equal(found(lines), ''); });
  props.clear();
});

test('one that only stands by takes no part: what happens to it tested nothing', () => broken(async g => { await wait(3000, g); }, async () => {
  for (const kind of ['friendclicked', 'friend', 'friendwin', 'partner']) {
    const got = await trial(E, mover, key, { kind, when: 1, length: 1000, company, seed: 1 });
    assert.deepEqual([got.tested, got.note, got.helpers], [false, 'nobody else in it then', []], kind);
  }
}));

test('a coat of paint has the time it lasts, a look that just stays on is a finding', async () => {
  const { coat } = await import('../engine/abilities/paintover.js');
  await broken(async g => { coat(g.me, 'gold', 30000).progress = 1; await wait(300, g); }, async (say, lines) => { await soak(E, options, say); assert.equal(found(lines), ''); });
  await broken(async g => { g.me.look = lookFor(g.me.design, 'gold'); await wait(300, g); }, async (say, lines) => { await soak(E, options, say); assert.match(found(lines), /whole: .*another look/); });
});

test('a season is remembered, but a change of it stopped halfway is a finding', async () => {
  const { lookIn } = await import('../engine/abilities/seasons.js');
  const seasons = E.ability('seasons'), was = seasons.idle, play = async idle => {
    const lines = [];
    seasons.idle = idle;
    try { await soak(E, { ...options, names: ['cactus'], moves: ['seasons'] }, l => lines.push(l)); } finally { seasons.idle = was; }
    return lines.join('\n');
  };
  const turned = await play(async g => { g.me.look = lookIn(g.me, 'winter'); await wait(300, g); });
  assert.match(turned, /remembers cactus\.season/);
  assert.equal(found(turned.split('\n')), '');
  assert.match(await play(async g => { g.me.look = Object.create(lookIn(g.me, 'winter')); await wait(300, g); }), /whole: cactus: another look/);
  // (Also one that says it is the winter look and isn't.)
  const wrong = async g => { const spring = g.me.look; g.me.look = Object.assign(Object.create(spring), { season: 'winter', spring, color: () => '#FF00FF' }); await wait(300, g); };
  assert.match(await play(wrong), /whole: cactus: another look/);
});

test('what a companion wears on its drawing for good is no finding, on anyone else it is', async () => {
  const swapped = async (id, key, letters = { L: 'K' }) => {
    const move = E.ability(key), was = move.idle, lines = [];
    move.idle = async g => { if (typeof letters === 'function') letters(g.me); else g.me.pose.swap = letters; await wait(300, g); };
    try { await soak(E, { ...options, names: [id], moves: [key] }, l => lines.push(l)); } finally { move.idle = was; }
    return found(lines);
  };
  const { show } = await import('../engine/abilities/goo.js'), { showCharge } = await import('../engine/abilities/robotparts.js'), { worriesOf } = await import('../engine/abilities/worries.js');
  const wears = [['slime', 'lostfound', me => show(me, 'key')], ['robot', 'oilcan', me => showCharge(me)], ['unread', 'deepbreath', me => worriesOf(me)]];
  for (const [id, move, letters] of wears) {
    assert.doesNotMatch(await swapped(id, move, letters), /pose\.swap/, `${id} wears it`);
    assert.match(await swapped(id, move), /pose\.swap/, `${id} with a stray letter`);
  }
  assert.match(await swapped('slime', 'lostfound', me => { show(me, 'key'); me.find = 'duck'; }), /slime\.pose\.swap/);
  assert.match(await swapped(mover, key), /pose\.swap/);
});

test('one that has turned evil and hasn\'t begun its hunt can still be cut short', async () => {
  const got = await trial(E, 'clawd', 'fight.evil', { kind: 'clicked', when: 1, length: 1900, company, seed: 1 });
  assert.equal(got.tested, true, got.note);
});

test('a move that a sample left out isn\'t one that nobody has', () => broken(async g => { await wait(3000, g); }, async (say, lines) => {
  await soak(E, { ...options, moves: [key, 'near'], times: 1, sample: 1 }, say);
  assert.match(lines.join('\n'), /(near|\w+): not in the sample/);
  assert.doesNotMatch(lines.join('\n'), /none of them has it/);
}));

const interrupted = kind => trial(E, mover, key, { kind, when: 1, length: 600, company, seed: 1 });

test('an unfinished timed coat and an empty drawing function are seen before expiry', async () => {
  const { coat } = await import('../engine/abilities/paintover.js');
  await broken(async g => {
    coat(g.me, 'gold', 3000).progress = 0.3;
    g.me.pose.patch = () => null;
    await wait(3000, g);
  }, async () => {
    const { left } = await interrupted('clicked');
    assert.match(left.join(' '), /unfinished coat/);
    assert.match(left.join(' '), /patch function/);
  });
});

test('a change of size seen only in the hand is a finding', async () => {
  const { later } = await import('../engine/clock.js');
  await broken(async g => {
    later(() => { if (g.me.held) g.me.s = 3; }, 950);
    await wait(3000, g);
  }, async () => assert.match((await interrupted('picked')).left.join(' '), /size 3 in the hand/));
});

test('a missing find is seen even after Slime leaves', async () => {
  const { show } = await import('../engine/abilities/goo.js');
  const move = E.ability('lostfound'), was = move.idle;
  move.idle = async g => {
    show(g.me, 'key');
    g.me.find = 'duck';
    await wait(3000, g);
  };
  try {
    const got = await trial(E, 'slime', 'lostfound', { kind: 'removed', when: 1, length: 600, company, seed: 1 });
    assert.match(got.left.join(' '), /lost its find off screen/);
  } finally { move.idle = was; }
});

for (const gaze of [true, false]) test('a bystander can lose its new ' + (gaze ? 'gaze' : 'pose') + ' before everyone rests', async () => {
  const { cast } = E.companion;
  await broken(async g => {
    const o = cast.find(o => o !== g.me);
    o.pose.eyes = 'left';
    await wait(1250, g);
    if (gaze) o.pose.eyes = 'center';
    else o.bob = 0;
    await wait(500, g);
  }, async () => assert.match((await interrupted('friendclicked')).left.join(' '), gaze ? /lost its new gaze/ : /lost its new pose/));
});
