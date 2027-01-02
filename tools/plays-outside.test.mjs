import assert from 'node:assert/strict';
import test from 'node:test';
import { startLive } from './live-runtime.mjs';
import { cleanDesign } from '../engine/design-check.js';
import { boxIn, playHere, withPlays } from '../engine/plays.js';
import { playName } from '../engine/play-pictures.js';
import { env } from '../engine/core.js';
import { duel, duelOn } from '../engine/fights.js';
import { arrive, baseOf, travelTo } from '../engine/travel.js';
import { holdIdle, makeCompanion, reachOf, snapShape } from '../engine/companion.js';
import { buildCompanion } from '../engine/rig.js';
import { holdSkins, lookFor } from '../engine/skins.js';
import { count as particles } from '../engine/particles.js';
import { discoverLedges } from '../engine/world.js';
import { createStill } from '../web/still.js';

const ID = 'my-paper0000001';
const playId = (n = 0) => 'my-play' + String(n).padStart(8, '0');
const art = (w, h, letter = 'K') => Array(h).fill(letter.repeat(w));
const marker = ['A', 'B', 'C'];
const MAIN = art(6, 6);
const VIEW = { id: 'desk', kind: 'edge', x1: 80, x2: 1100, y: 440, sit: false };
const sizeFields = { walk: { stride: 4.5 }, sleep: {}, attack: { hit: 1 }, idle: { times: 1 }, fly: {}, dance: {} };

function paper(kind = 'legs') {
  const legs = kind === 'floats' ? { style: 'none', length: 4 } :
    kind === 'legs' ? { cols: [1, 4], length: 2, color: '#543221' } : undefined;
  return {
    name: 'Paper cat',
    body: {
      kind: 'art', art: [...MAIN], palette: { K: '#657483', A: '#345672', B: '#456783', C: '#567894', E: '#812345' },
      eyes: { style: 'none', at: [], lenses: [[1, 2], [4, 2]] }, head: { cols: [1, 4], top: 1 },
      arms: { row: 3, color: '#324456' }, ...(legs && { legs }),
      side: { art: [...MAIN] }, variants: { curled: { art: art(6, 6, 'E') } },
    },
    moves: {
      walk: kind === 'floats' ? 'none' : kind === 'legs' ? 'profile' : 'scoot',
      travel: kind === 'floats' ? ['swim'] : [], sleep: 'sit', attack: 'sword',
    },
    skins: { red: { label: 'Red', colors: { K: '#aa2222' } } },
  };
}

function addPlay(design, {
  as = 'idle', id = playId(), view = as === 'walk' ? 'side' : 'front',
  durations = [99, 99, 99], w = as === 'fly' ? 6 : 8, h = as === 'fly' ? 6 : 9,
  back, ...fields
} = {}) {
  const drawn = view === 'side' ? design.body.side : design.body;
  drawn.variants ??= {};
  const steps = durations.map((ms, index) => {
    const name = id + '-' + index;
    drawn.variants[name] = { art: art(w, h, marker[index % marker.length]), arms: false, legs: [], hanging: false,
      ...(view === 'side' && { tail: false }) };
    return [name, ms];
  });
  const play = { id, label: 'Paper dance', as, view, ...sizeFields[as], ...(back !== undefined && { back }), steps, ...fields };
  (design.plays ??= []).push(play);
  return play;
}

const clean = design => cleanDesign(design, { made: true });
const playLookNames = design => [design.body, design.body.side].flatMap(view =>
  Object.keys(view?.variants ?? {}).filter(name => name.startsWith('my-')));
const withoutPlays = design => {
  const { plays, ...base } = design;
  for (const view of [base.body, base.body.side]) {
    if (!view?.variants) continue;
    for (const name of Object.keys(view.variants)) if (name.startsWith('my-')) delete view.variants[name];
    if (!Object.keys(view.variants).length) delete view.variants;
  }
  return base;
};

function check(design, expected, message) {
  let answer;
  assert.doesNotThrow(() => { answer = clean(design); }, message + ' should clean without throwing');
  const again = clean(answer.design);
  assert.deepEqual(again.design, answer.design, message + ' should stay the same when cleaned again');
  assert.deepEqual(again.notes, [], message + ' should need no repairs the second time');
  const kind = design.body.legs?.style === 'none' ? 'floats' : design.body.legs ? 'legs' : 'no legs';
  assert.deepEqual(withoutPlays(structuredClone(answer.design)), clean(paper(kind)).design,
    message + ' should leave the rest of the design intact');
  assert.deepEqual(answer.design.plays ?? [], expected, message + ' should keep just the whole expected plays');
  const named = [...new Set(expected.flatMap(play => play.steps.map(([name]) => name)))].sort();
  assert.deepEqual(playLookNames(answer.design).sort(), named, message + ' should keep just the named pictures');
  return answer;
}

const MISSING = Symbol('missing');
const proto = () => JSON.parse('{"__proto__":{"paperCat":true},"constructor":{"prototype":{"paperCat":true}}}');
const manyKeys = Object.freeze(Object.fromEntries(Array.from({ length: 10000 }, (_, n) => ['field' + n, n])));
const deep = () => {
  let value = [];
  for (let n = 0; n < 10000; n++) value = [value];
  return value;
};
const wrong = [
  ['missing', () => MISSING], ['null', () => null], ['NaN', () => NaN],
  ['a string number', () => '81'], ['a wrong primitive type', () => true],
  ['a prototype key', proto], ['a list of 10,000', () => Array(10000).fill(81)],
  ['an object with 10,000 keys', () => manyKeys], ['10,000 levels deep', deep],
];

function changeAt(root, path, value) {
  const parts = path.split('.');
  const key = parts.pop();
  const owner = parts.reduce((object, part) => object[part], root);
  if (value === MISSING) delete owner[key];
  else owner[key] = value;
}

// Each bad value has its own test so one refusal cannot hide the next.
function playField(path, { as = 'idle', valid = [], invalid = [], repair, options = {} } = {}) {
  const fixture = () => {
    const design = paper(as === 'fly' ? 'floats' : 'legs');
    const play = addPlay(design, { as, ...options });
    return { design, play };
  };
  for (const [description, value] of valid) {
    test(`check ${as} ${path} accepts ${description}`, () => {
      const { design, play } = fixture();
      changeAt(play, path, value);
      check(design, [play], description);
    });
  }
  for (const [description, makeValue] of [...invalid.map(([name, value]) => [name, () => value]), ...wrong]) {
    test(`check ${as} ${path} with ${description}`, () => {
      const { design, play } = fixture();
      const value = makeValue();
      const expected = structuredClone(play);
      changeAt(play, path, value);
      if (repair) changeAt(expected, path, repair(description, value));
      check(design, repair ? [expected] : [], description);
    });
  }
}

test('check keeps the whole play for the first and last allowed id characters', () => {
  for (const id of ['my-000000000000', 'my-zzzzzzzzzzzz']) {
    const design = paper();
    check(design, [addPlay(design, { id })], id);
  }
});
playField('id', { invalid: [['11 characters after my-', 'my-00000000000'], ['13 characters after my-', 'my-0000000000000'],
  ['an uppercase character', 'my-00000000000Z'], ['a non-ASCII character', 'my-00000000000é']] });
playField('label', {
  valid: [['one character', 'A'], ['24 characters', 'x'.repeat(24)]],
  invalid: [['no characters', ''], ['25 characters', 'x'.repeat(25)], ['only whitespace', ' \t ']],
  repair: (description, value) => typeof value === 'string' && value.trim() ? value.slice(0, 24) : 'Unnamed',
});
playField('as', { invalid: [['a move name', 'sword'], ['an empty name', ''], ['an uppercase name', 'Idle']] });
playField('view', { invalid: [['left', 'left'], ['an empty view', ''], ['an uppercase view', 'Front']] });
// It can be left out. Neither true nor false: the play goes, as with every other wrong field.
for (const [description, makeValue] of [['the text "true"', () => 'true'], ['one', () => 1], ...wrong]) {
  test(`check idle back with ${description}`, () => {
    const design = paper(), play = addPlay(design), value = makeValue();
    changeAt(play, 'back', value);
    check(design, value === MISSING || value === true ? [play] : [], description);
  });
}
test('check keeps a play that asks to play forwards only', () => {
  const design = paper(), play = addPlay(design, { back: false });
  const { design: answer } = clean(design);
  assert.equal(answer.plays?.length, 1, 'a false back should keep the play');
  assert.ok(!answer.plays[0].back, 'a false back should play forward only');
  check(design, [answer.plays[0]], 'a false back');
});
playField('stride', { as: 'walk', valid: [['2 squares', 2], ['96 squares', 96], ['4.5 squares', 4.5]],
  invalid: [['1 square', 1], ['97 squares', 97], ['infinity', Infinity]] });
playField('times', { valid: [['1 round', 1], ['20 rounds', 20]],
  invalid: [['0 rounds', 0], ['21 rounds', 21], ['part of a round', 1.5], ['infinity', Infinity]] });
playField('hit', { as: 'attack', valid: [['the first picture', 0], ['the last picture', 2]],
  invalid: [['a picture before the first', -1], ['a picture after the last', 3], ['part of a picture', 1.5], ['infinity', Infinity]] });
playField('steps', { invalid: [['no steps', []], ['a list containing a hole', [ , [playId() + '-1', 99]]]] });
playField('steps.0', { invalid: [['one entry', [playId() + '-0']], ['three entries', [playId() + '-0', 99, 'extra']]] });
playField('steps.0.0', { invalid: [['a regular look', 'curled'], ['a missing picture', playId() + '-7'],
  ['a picture of another play', playId(1) + '-0'], ['a prototype name', '__proto__']] });
playField('steps.0.1', { valid: [['80 ms', 80], ['5,000 ms', 5000]],
  invalid: [['79 ms', 79], ['5,001 ms', 5001], ['infinity', Infinity]] });

for (const as of Object.keys(sizeFields)) {
  const minimum = as === 'walk' || as === 'fly' ? 2 : 1;
  for (const count of [minimum - 1, minimum, 24, 25]) {
    test(`check ${as} with ${count} pictures`, () => {
      const design = paper(as === 'fly' ? 'floats' : 'legs');
      const play = addPlay(design, { as, durations: Array(count).fill(80), ...(as === 'attack' && { hit: 0 }) });
      check(design, count >= minimum && count <= 24 ? [play] : [], `${as} with ${count} pictures`);
    });
  }
}

for (const [as, limit] of [['idle', 20000], ['attack', 10000]]) {
  for (const back of [false, true]) {
    for (const beyond of [0, 1]) {
      test(`check ${as} total ${limit + beyond} ms ${back ? 'there and back' : 'forward'}`, () => {
        const design = paper();
        const durations = back ? [limit / 4, limit / 4, limit / 4 + beyond] :
          [limit / 4, limit / 4, limit / 4, limit / 4 - 80 + beyond, 80];
        const play = addPlay(design, { as, durations, ...(back && { back }) });
        check(design, beyond ? [] : [play], `${as} total ${limit + beyond} ms`);
      });
    }
  }
}

for (const kind of ['legs', 'no legs', 'floats']) {
  for (const as of ['walk', 'fly']) {
    test(`check ${as} on a body with ${kind}`, () => {
      const design = paper(kind), play = addPlay(design, { as });
      const fits = (as === 'fly') === (kind === 'floats');
      check(design, fits ? [play] : [], `${as} on a body with ${kind}`);
    });
  }
}

test('check keeps a valid last entry at the 16-record limit', () => {
  const design = paper(), play = addPlay(design);
  design.plays = [...Array(15).fill(null), play];
  check(design, [play], 'the play at entry 16');
});

test('check keeps the last possible hit index with 24 pictures', () => {
  const design = paper(), play = addPlay(design, { as: 'attack', durations: Array(24).fill(80), hit: 23 });
  check(design, [play], 'an attack hit on picture 24');
});

test('check keeps a single look named twice by the same play', () => {
  const design = paper(), play = addPlay(design, { durations: [80] });
  play.steps.push([play.steps[0][0], 5000]);
  check(design, [play], 'one picture reused with a different duration');
});

test('check counts idle repetitions in the 20 second limit', () => {
  for (const [ms, kept] of [[1000, true], [1001, false]]) {
    const design = paper(), play = addPlay(design, { times: 20, durations: [ms] });
    check(design, kept ? [play] : [], `20 rounds of ${ms} ms`);
  }
});

test('check refuses move names even when the picture names stay valid', () => {
  for (const name of ['sword', 'swim', 'constructor', '__proto__', ID + '.sword']) {
    const design = paper(), play = addPlay(design);
    play.id = name;
    check(design, [], `a play id of ${name}`);
  }
});

test('check builds fresh records and only copies the named fields', () => {
  const design = paper(), play = addPlay(design);
  const picture = design.body.variants[play.steps[0][0]];
  Object.defineProperty(design.body.variants, '__proto__', { enumerable: true, value: picture });
  Object.defineProperty(play, '__proto__', { enumerable: true, value: { forged: true } });
  Object.assign(picture, { code: 'sword', path: './knife.js' });
  const expected = { id: play.id, label: play.label, as: play.as, view: play.view, times: play.times, steps: play.steps };
  const answer = check(design, [expected], 'injected keys on a play and its pictures').design;
  assert.ok(!Object.hasOwn(answer.body.variants, '__proto__'), 'the look table should have no prototype key');
  assert.ok(!Object.hasOwn(answer.plays[0], '__proto__'), 'the play should have no prototype key');
  const cleaned = answer.body.variants[play.steps[0][0]];
  assert.ok(!Object.hasOwn(cleaned, 'code') && !Object.hasOwn(cleaned, 'path'), 'the picture should have no code or address fields');
  assert.equal(Object.prototype.forged, undefined, 'no global object prototype should gain a key');
});

for (const moved of [false, true]) {
  test(moved ? 'walk reaches the same place on a moving window' : 'walk reaches the exact place it was sent', async () => {
    const design = paper();
    addPlay(design, { as: 'walk' });
    await open(design, async live => {
      await ready(live);
      const me = companion(live), baseline = standing(me);
      const arrived = start(live, 'walk');
      await firstPicture(live, 'the walk');
      assert.equal(me.view, 'side', 'the walk should show the side view');
      await live.step(24);
      if (moved) {
        Object.assign(screen(live), { x1: VIEW.x1 + 74, x2: VIEW.x2 + 74, y: VIEW.y - 36 });
        await live.step(23);
        Object.assign(screen(live), { x1: VIEW.x1 + 123, x2: VIEW.x2 + 123, y: VIEW.y + 32 });
      }
      assert.ok(await live.until(() => arrived() && isFree(live), 550), 'the walk should arrive and finish');
      assert.deepEqual([me.x, me.y, me.anchor.dx],
        [GOAL + (moved ? 123 : 0), VIEW.y + (moved ? 32 : 0), GOAL - VIEW.x1], 'its feet should reach the requested point on the window');
      assertRested(me, baseline, 'the completed walk');
    });
  });
}

test('a bug takes one hit when the marked picture first shows', async () => {
  const design = paper();
  addPlay(design, { as: 'attack', back: true, hit: 1 });
  await open(design, async live => {
    await ready(live);
    const show = start(live, 'attack');
    const bug = () => [...live.runtime.inspect.props].find(p => p.kind === 'pest' && p.type === 'bug');
    assert.ok(await live.until(bug, 150), 'a bug should appear on the stage');
    const pest = bug(), blows = [];
    for (const key of ['hit', 'alive']) {
      let value = pest[key];
      Object.defineProperty(pest, key, {
        get: () => value,
        set(next) {
          value = next;
          if ((key === 'hit' && next === 1) || (key === 'alive' && next === false)) {
            blows.push({ key, picture: companion(live).pose.variant });
          }
        },
      });
    }
    await firstPicture(live, 'the bug attack');
    assert.deepEqual(blows, [], 'the bug should still be alive on the first picture');
    assert.ok(await live.until(() => isFree(live), 200), 'the bug attack should finish');
    assert.equal((await showResult(live, show)).played, true, 'Show me should play the attack');
    assert.deepEqual(blows, [{ key: 'alive', picture: playId() + '-1' }], 'the bug should take one hit at picture 2');
    assert.ok(!live.runtime.inspect.props.has(pest), 'the bug should leave the stage after the hit');
  });
});

// A duel begins with a plain blow or two: until its own attack comes, the one with the pictures. The other takes them all (calm).
async function ownAttack(live, attacker, other) {
  const fighter = () => duelOn()?.f.get(attacker);
  assert.ok(await live.until(() => duelOn()), 'the duel should begin');
  duelOn().f.get(other).calm = true;
  assert.ok(await live.until(() => pictureOn(attacker) >= 0 && fighter()?.attack?.fate === 'hit', 3600), 'the marked pictures should play in a real duel');
  assert.equal(pictureOn(attacker), 0, 'the duel attack should begin with picture 1');
  return fighter().attack;
}

test('a duel opponent takes one blow during the whole attack', async () => {
  const design = paper();
  const play = addPlay(design, { as: 'attack', back: true, hit: 1, durations: [80, 80, 80] });
  const foe = paper('no legs');
  await open(design, async live => {
    await ready(live);
    place(live, FOE, CENTRE + 62);
    const attacker = companion(live), other = live.all[FOE];
    live.runtime.commands.runPair(attacker, other, (a, b) => duel(a, b, { hits: [99, 99] }));
    const { power } = await ownAttack(live, attacker, other), fighter = duelOn().f.get(other), whole = fighter.hp;
    assert.ok(power >= 1, 'its own attack should count for a whole hit at least');
    let before = whole;
    const landed = [];
    for (let frame = 0; frame < 60 && pictureOn(attacker) >= 0; frame++) {
      await live.step();
      if (fighter.hp === before) continue;
      // (The picture it has now. The one drawn last can be the one before.)
      landed.push([play.steps.findIndex(([name]) => name === attacker.pose.variant) + 1, before - fighter.hp]);
      before = fighter.hp;
    }
    assert.equal(pictureOn(attacker), -1, 'the duel attack should finish its pictures');
    assert.deepEqual(landed, [[2, power]], 'the opponent should lose what one attack costs at picture 2');
    assert.equal(fighter.hp, whole - power, 'the opponent should have all its other hits when the attack ends');
  }, { foe });
});

test('a duel counts one blow even when the hit picture is visited again', async () => {
  const design = paper(), foe = paper('no legs');
  const play = addPlay(design, { as: 'attack', back: true, hit: 1, durations: [99, 99, 99] });
  await open(design, async live => {
    await ready(live);
    place(live, FOE, CENTRE + 62);
    const attacker = companion(live), other = live.all[FOE];
    live.runtime.commands.runPair(attacker, other, (a, b) => duel(a, b, { hits: [99, 99] }));
    const target = await ownAttack(live, attacker, other), match = duelOn(), theirs = match.f.get(other), before = match.hits, whole = theirs.hp;
    const pictures = [], blows = [];
    for (let frame = 0; frame < 60 && !target.done; frame++) {
      const current = attacker.pose.variant;
      if (current && current !== pictures.at(-1)) pictures.push(current);
      if (match.hits !== before + blows.length) blows.push(current);
      await live.step();
    }
    assert.equal(target.done, true, 'the own attack should finish');
    assert.deepEqual(pictures, [0, 1, 2, 1].map(n => play.steps[n][0]), 'the marked picture should show both ways');
    assert.deepEqual(blows, [play.steps[1][0]], 'the duel should count only the first showing of the marked picture');
    assert.equal(theirs.hp, whole - target.power, 'the opponent should lose what one attack costs, once');
  }, { foe });
});

test('back plays 1 2 3 2 in a round and repeats it', async () => {
  const design = paper();
  addPlay(design, { back: true, times: 2 });
  await open(design, async live => {
    await ready(live);
    const show = start(live, 'idle');
    await firstPicture(live, 'the idle play');
    const shown = [];
    for (let frame = 0; frame < 50 && pictureOn(companion(live)) >= 0; frame++) {
      shown.push(pictureOn(companion(live)) + 1);
      await live.step();
    }
    assert.deepEqual(shown, [1, 2, 3, 2, 1, 2, 3, 2].flatMap(picture => Array(99 / FRAME).fill(picture)),
      'each round should display 1 2 3 2 for 99 ms apiece');
    assert.ok(await live.until(() => isFree(live), 100), 'the idle should finish after two rounds');
    assert.equal((await showResult(live, show)).played, true, 'Show me should finish the idle');
  });
});

test('the reduced motion host starts no plays by itself and Show me still plays', async () => {
  const design = paper();
  for (const [n, as] of ['idle', 'walk', 'sleep', 'attack'].entries()) addPlay(design, { as, id: playId(n) });
  const still = createStill({ on: () => true });
  holdSkins(true);
  holdIdle(true);
  try {
    await open(design, async live => {
      assert.ok(await live.until(() => isFree(live), 100), 'the companion should be on screen and rest in Still');
      const me = companion(live), where = [me.x, me.y];
      for (let frame = 0; frame < 1800; frame++) {
        assert.equal(pictureOn(me), -1, `Still should show no own picture at ${frame * FRAME} ms`);
        assert.deepEqual([me.x, me.y], where, `Still should keep its place at ${frame * FRAME} ms`);
        await live.step();
      }
      holdSkins(false);
      holdIdle(false);
      const show = start(live, 'idle');
      await firstPicture(live, 'Show me from Still');
      assert.ok(await live.until(() => isFree(live), 100), 'Show me should finish in Still');
      assert.equal((await showResult(live, show)).played, true, 'Show me should run the idle in Still');
    }, { still, options: { alive: false, place: still.place } });
  } finally {
    holdSkins(false);
    holdIdle(false);
  }
});

test('missing plays and an empty plays list give the same walk and nap frames', async () => {
  async function frames(design) {
    const tape = [];
    await open(design, async live => {
      await ready(live);
      const me = companion(live);
      const record = async (label, done, most) => {
        for (let i = 0; i < most; i++) {
          await live.step();
          tape.push([label, me.x, me.y, me.face, me.sleeping, standing(me), me.rig.px]);
          if (done()) return;
        }
        assert.fail(label + ' should finish on the pretend clock');
      };
      const walked = start(live, 'walk', CENTRE + 70);
      await record('walk', () => walked() && isFree(live), 150);
      const nap = start(live, 'sleep');
      await record('fall asleep', () => me.sleeping, 150);
      await live.step(95);
      touch(live, false)();
      await record('wake up', () => isFree(live), 180);
      assert.equal((await showResult(live, nap)).played, true, 'the ordinary nap should finish');
    });
    return tape;
  }
  const absent = await frames(paper()), empty = await frames({ ...paper(), plays: [] });
  assert.equal(empty.length, absent.length, 'both designs should draw the same number of frames');
  for (const [frame, got] of empty.entries()) {
    assert.deepEqual(got, absent[frame], `an empty plays list should draw the same ${got[0]} frame ${frame + 1}`);
  }
});

function drawn(design, options = {}) {
  return buildCompanion(design, { bw: 6, bh: 6, leg: 0, view: 'front', face: 1, armL: 'none', armR: 'none', ...options }, 100000).px;
}

test('a side play uses its side picture on the drawn left and mirrors it', () => {
  const design = paper();
  design.body.side.left = { art: art(6, 6, 'E') };
  const play = addPlay(design, { as: 'walk', w: 6, h: 6 });
  const [name] = play.steps[0];
  design.body.side.variants[name].art = ['A.....', ...art(6, 5, 'K')];
  const look = face => drawn(design, { view: 'side', face, variant: name }).filter(([, , tag]) => tag === '@A');
  const right = look(1);
  assert.equal(right.length, 1, 'there should be one marked square on the right');
  assert.deepEqual(look(-1), right.map(([x, y, tag]) => [-1 - x, y, tag]), 'the same marked square should be mirrored on the left');
});

test('a picture leaves its arms, legs, hanging parts and body behind drawing out', () => {
  const design = paper();
  design.body.hanging = { parts: [{ at: [2, 3], art: ['E', 'E'] }] };
  design.body.behind = [[-3, 0, ['E']]];
  const play = addPlay(design, { w: 6, h: 6 });
  const options = { armL: 'side', armR: 'side', legs: 'stand', leg: 2 };
  const [name] = play.steps[0];
  assert.ok(drawn(design, options).some(([, , tag]) => tag === '@E'), 'the main drawing should draw its cape or fringe');
  assert.ok(drawn(design, options).some(([, , tag]) => ['@arms', '@legs', '@hands'].includes(tag)), 'the main drawing should draw its limbs');
  const px = drawn(design, { ...options, leg: 0, variant: name });
  assert.equal(px.length, 36, 'the whole picture should show');
  assert.ok(px.every(([, , tag]) => tag === '@A'), 'only the picture should be drawn');
  design.body.variants[play.steps[1][0]].behind = [[-3, 0, ['B']]];
  const withOwnBehind = drawn(design, { ...options, leg: 0, variant: play.steps[1][0] });
  assert.equal(withOwnBehind.filter(([, , tag]) => tag === '@B').length, 37, 'the picture should draw its own behind square');
});

for (const part of ['skin extra', 'hat', 'glasses']) {
  for (const head of [false, true]) {
    test(`${part} ${head ? 'moves with the picture head' : 'keeps its place from the feet without a picture head'}`, () => {
      const design = paper('no legs');
      // Without "legs" the engine draws a body one square above the ground, with this one on it, as `drawn` does.
      design.body.legs = { style: 'none', length: 0 };
      design.skins.red.extra = { front: [[2, -2, ['E']]] };
      const play = addPlay(design, { w: 8, h: 9 });
      const [name] = play.steps[0];
      if (head) design.body.variants[name].head = { cols: [3, 6], top: 2 };
      const wear = {
        'skin extra': { extra: lookFor(design, 'red').extra },
        hat: { outfit: { head: 'crown' } },
        glasses: { glasses: true },
      }[part];
      const pixelsOf = options => {
        const bare = new Set(drawn(design, options).map(pixel => JSON.stringify(pixel)));
        return drawn(design, { ...options, ...wear }).filter(pixel => !bare.has(JSON.stringify(pixel)));
      };
      const before = pixelsOf({});
      assert.ok(before.length, `the ${part} should draw on the main figure`);
      // The picture is one square wider on each side and three taller above the feet.
      // Its head mark goes two columns right and one row down in the picture grid.
      const [dx, dy] = head ? [1, -2] : [0, 0];
      const ordered = pixels => pixels.map(pixel => JSON.stringify(pixel)).sort();
      assert.deepEqual(ordered(pixelsOf({ bw: 8, bh: 9, variant: name })), ordered(before.map(([x, y, tag]) => [x + dx, y + dy, tag])),
        `the ${part} should move by ${dx} columns and ${dy} rows from the main drawing's feet`);
    });
  }
}

function pictureField(path, valid, invalid, { view = 'front', optional = false, marks } = {}) {
  for (const [description, value, keep] of [
    ...valid.map(([name, value]) => [name, () => value, true]),
    ...invalid.map(([name, value]) => [name, () => value, false]),
    ...wrong.map(([name, value]) => [name, value, name === 'missing' && optional]),
  ]) {
    test(`check picture ${path} with ${description}`, () => {
      const design = paper(), play = addPlay(design, { view });
      const variants = (view === 'side' ? design.body.side : design.body).variants;
      const picture = variants[play.steps[1][0]], valueToCheck = value();
      if (marks) Object.assign(picture, marks());
      changeAt(picture, path, valueToCheck);
      const answer = check(design, keep ? [play] : [], description);
      if (keep && valueToCheck !== MISSING) {
        const cleaned = (view === 'side' ? answer.design.body.side : answer.design.body).variants[play.steps[1][0]];
        const at = object => path.split('.').reduce((owner, part) => owner[part], object);
        assert.deepEqual(at(cleaned), at(picture), description + ' should be kept as drawn');
      }
    });
  }
}
pictureField('art', [], [['no rows', []], ['blank drawing', art(8, 9, '.')], ['an unknown letter', art(8, 9, 'Z')],
  ['one row shorter', [...art(8, 8), 'KK']], ['a different size within the play', art(8, 8)]]);
// A picture has the whole figure in it, so each says that no limb and nothing that hangs is drawn beside it.
pictureField('arms', [['false', false]], [['arms left on', true]]);
pictureField('legs', [['no columns', []]], [['a leg left on', [1]]]);
pictureField('hanging', [['false', false]], [['hanging parts left on', true]]);
pictureField('tail', [['false', false]], [['a tail left on', { at: [1, 1], art: ['K'] }]], { view: 'side' });
pictureField('eyes', [['no live eyes', []], ['eyes inside the picture', [[0, 0], [7, 8]]]],
  [['an eye past the right edge', [[8, 0]]], ['an eye above the picture', [[0, -1]]],
    ['a fractional eye', [[1.5, 2]]]], { optional: true });
// As in every look, a head may be named up to 16 squares outside the drawing.
pictureField('head', [['the first square', { cols: [0, 0], top: 0 }], ['the last square', { cols: [7, 7], top: 8 }],
  ['columns on both sides of the picture', { cols: [-1, 8], top: 0 }], ['a row above the picture', { cols: [1, 2], top: -1 }]],
  [['columns backwards', { cols: [4, 1], top: 0 }], ['a column far before the picture', { cols: [-17, 1], top: 0 }],
    ['a column far after the picture', { cols: [1, 30], top: 0 }], ['a row far above the picture', { cols: [1, 2], top: -17 }],
    ['a row far below the picture', { cols: [1, 2], top: 30 }]], { optional: true });

for (const [path, marks] of [
  ['art.0', undefined], ['eyes.0', () => ({ eyes: [[1, 2]] })],
  ['eyes.0.0', () => ({ eyes: [[1, 2]] })], ['eyes.0.1', () => ({ eyes: [[1, 2]] })],
  ['head.cols', () => ({ head: { cols: [1, 3], top: 1 } })],
  ['head.cols.0', () => ({ head: { cols: [1, 3], top: 1 } })],
  ['head.cols.1', () => ({ head: { cols: [1, 3], top: 1 } })],
  ['head.top', () => ({ head: { cols: [1, 3], top: 1 } })],
]) pictureField(path, [], [], { marks, optional: path === 'head.top' });

for (const [w, h, keep] of [[2, 1, false], [2, 2, true], [48, 48, true], [0, 1, false], [2, 0, false], [49, 48, false],
  [48, 49, false], [7, 9, false]]) {
  test(`check a play drawn ${w} by ${h} on an even-width body`, () => {
    const design = paper(), play = addPlay(design, { w, h });
    check(design, keep ? [play] : [], `${w} by ${h}`);
  });
}
test('check keeps small figures with four painted squares, the fewest a drawing may have', () => {
  for (const [w, h, keep = true] of [[4, 1], [2, 2], [1, 4], [1, 1, false], [1, 3, false], [3, 1, false]]) {
    const design = paper();
    if (w % 2) design.body.art = art(7, 6);
    const play = addPlay(design, { w, h });
    const { design: answer } = clean(design);
    assert.deepEqual(answer.plays ?? [], keep ? [play] : [], `a figure of ${w} by ${h} should ${keep ? 'keep' : 'lose'} its play`);
  }
});
for (const [w, h] of [[4, 6], [8, 6], [6, 5], [6, 7]]) {
  test(`check a flight drawn ${w} by ${h} on a 6 by 6 body`, () => {
    const design = paper('floats');
    addPlay(design, { as: 'fly', w, h });
    check(design, [], `fly at ${w} by ${h}`);
  });
}

for (const [description, makeValue] of wrong) {
  test(`check plays with ${description}`, () => {
    const design = paper();
    addPlay(design);
    changeAt(design, 'plays', makeValue());
    check(design, [], description);
  });
  test(`check one play with ${description} among valid plays`, () => {
    const design = paper(), first = addPlay(design), last = addPlay(design, { id: playId(2) });
    design.plays.splice(1, 0, null);
    changeAt(design, 'plays.1', makeValue());
    check(design, [first, last], description);
  });
}

test('check drops only the bad play and its pictures', () => {
  const design = paper(), keep = addPlay(design), drop = addPlay(design, { id: playId(1) });
  delete design.body.variants[drop.steps[1][0]];
  design.body.side.variants = { [playId(2) + '-0']: { art: MAIN, arms: false, legs: [], hanging: false } };
  check(design, [keep], 'a missing middle picture and an unused side picture');
});

test('check keeps one play when two have the same id', () => {
  const design = paper(), first = addPlay(design);
  design.plays.push({ ...first, label: 'Another dance', times: 2 });
  const answer = clean(design).design;
  assert.equal(answer.plays?.length, 1, 'one play should have the shared id');
  assert.ok(design.plays.some(play => play.label === answer.plays[0].label && play.times === answer.plays[0].times),
    'the label and round count should come from the same play');
  check(design, [answer.plays[0]], 'two plays with the same id');
});

for (const as of ['walk', 'fly', 'sleep', 'attack', 'idle', 'dance']) {
  const limit = as === 'idle' || as === 'dance' ? 12 : 1;
  test(limit > 1 ? `check allows up to 12 ${as} plays` : `check allows only one ${as} pick`, () => {
    const design = paper(as === 'fly' ? 'floats' : 'legs');
    const plays = Array.from({ length: limit }, (_, n) => addPlay(design, { as, id: playId(n) }));
    check(design, plays, `${limit} ${as} picks`);
    addPlay(design, { as, id: playId(limit) });
    assert.ok(check(design, plays, `one ${as} pick too many`).notes.length, 'the dropped pick should have a note');
  });
}

test('check 48 looks share a view and the next play is dropped with a limit note', () => {
  const design = paper(), keep = addPlay(design, { durations: Array(24).fill(80) });
  for (let n = 0; n < 22; n++) design.body.variants['look' + n] = { art: MAIN };
  const fit = addPlay(design, { id: playId(1), durations: [80] });
  assert.equal(Object.keys(clean(design).design.body.variants).length, 48, 'all 48 looks should fit');
  const drop = addPlay(design, { id: playId(2), durations: [80, 80] });
  const result = clean(design);
  assert.deepEqual(result.design.plays, [keep, fit], 'the play that would bring the view over 48 should go whole');
  assert.ok(drop.steps.every(([name]) => !Object.hasOwn(result.design.body.variants, name)), 'neither extra picture should stay');
  assert.ok(result.notes.some(note => note.code === 'limit'), 'the extra play should have a limit note');
  assert.deepEqual(clean(result.design), { design: result.design, notes: [] }, 'the 48 looks should clean the same twice');
});

test('check keeps a picture whose worn skin reaches beyond 112 squares', () => {
  const design = paper('no legs');
  design.body.art = art(48, 48);
  design.body.head = { cols: [0, 0], top: 0 };
  design.skins.red.extra = { front: [[47, 0, art(48, 1, 'E')]] };
  const inRed = one => Object.assign(makeCompanion(one, 1), { look: lookFor(one, 'red') }), own = reachOf(inRed(clean(design).design));
  const play = addPlay(design, { w: 48, h: 48, durations: [80] });
  design.body.variants[play.steps[0][0]].head = { cols: [47, 47], top: 0 };
  const answer = clean(design);
  assert.deepEqual(answer.design.plays, [play], 'the checker should keep this play');
  assert.deepEqual(answer.notes, [], 'the reach should need no repair');
  // How far the companion itself reaches is as without the animation, wherever that goes.
  const me = inRed(answer.design), [its] = me.design.plays, name = playName(me.design, its);
  assert.ok(own < 112, `${own}`);
  assert.equal(reachOf(me), own, 'the animation should make the companion itself no wider');
  // Where it would play, its own box is asked, in that skin. What lies further out than 112 squares takes no room there either.
  assert.equal(boxIn(me, its).right, 112);
  const { W } = env, fits = x => !!playHere(me, name, [{ x, y: 1000, s: 1, ledge: null }]);
  env.W = 500;
  try { assert.deepEqual([fits(500 - 112 + 2), fits(500 - 112 + 3)], [true, false], 'two squares may go over the side'); } finally { env.W = W; }
});

for (const id of ['sword', 'swim', '__proto__', 'constructor', 'paper.sword', 'my-play0000000/']) {
  test(`check play id ${id} cannot name a move`, () => {
    const design = paper();
    addPlay(design, { id });
    const { design: answer } = clean(design);
    assert.deepEqual(answer.plays ?? [], [], id + ' should name no play');
    assert.deepEqual(answer.moves, clean(paper()).design.moves, id + ' should give it no move');
    // "sword-0" is a name any look may have: its drawings stay as looks. The names of pictures go with the play.
    assert.deepEqual(playLookNames(answer), [], id + ' should leave no picture');
    assert.deepEqual(clean(answer), { design: answer, notes: [] }, id + ' should clean the same twice');
  });
}

test('check moves in a file cannot name even a valid play id', () => {
  const design = paper(), play = addPlay(design);
  design.moves = { walk: play.id, sleep: play.id, attack: play.id, travel: [play.id], idle: [play.id, ID + '.' + play.id] };
  const result = clean(design).design;
  assert.deepEqual(result.plays, [play], 'the play should still be kept');
  assert.ok(!JSON.stringify(result.moves ?? {}).includes(play.id), 'the file should grant no move by a play id');
});

test('check keeps valid picks in a list of 10,000 entries', () => {
  const design = paper(), first = addPlay(design), pastLimit = addPlay(design, { id: playId(1) });
  design.plays = [first, ...Array(9998).fill(null), pastLimit];
  assert.ok(check(design, [first], 'one play in the first 16 entries').notes.length, 'the oversized list should have a note');
});

for (const kind of ['legs', 'floats']) {
  test(`check all 15 compatible picks and a dance on a body with ${kind}`, () => {
    const design = paper(kind), roles = [kind === 'floats' ? 'fly' : 'walk', 'sleep', 'attack', ...Array(12).fill('idle'), 'dance'];
    const plays = roles.map((as, n) => addPlay(design, { as, id: playId(n), ...(as === 'dance' && { durations: [99] }) }));   // (48 looks share a view)
    check(design, plays, 'all compatible picks');
  });
}

test('check pictures against what a skin can actually show', () => {
  const design = paper(), play = addPlay(design, { as: 'sleep' });
  design.skins.red.colors = { A: '#aa222200', B: '#aa222200', C: '#aa222200' };
  const { design: answer } = clean(design);
  assert.deepEqual(answer.plays ?? [], [], 'a skin that hides every square should drop the play');
  assert.deepEqual(playLookNames(answer), [], 'there should be no pictures left from the invisible play');
  assert.equal(answer.name, design.name, 'the companion should stay');
  assert.ok(play.steps.length, 'the input should still have its pictures');
});

// Step the real runtime at the harness's 33 ms cadence. Each cut starts in a fresh runtime.
const FRAME = 33;
const CENTRE = 360;
const GOAL = 820;
const FOE = 'my-foe000000001';
const effective = (design, id = ID) => withPlays({ ...design, id });
const spot = (ledge, x) => ({ ledge, dx: x - ledge.geom().x1, rest: 'stand' });
const screen = live => live.surfaces[0];
const ledge = id => discoverLedges().find(s => s.id === id);
const companion = live => live.all[ID];
const isFree = live => live.runtime.inspect.free(companion(live));
const pictureOn = me => marker.findIndex(letter => me.rig?.px.some(([, , tag]) => tag === '@' + letter));
const standing = me => ({ shape: { ...me.shape }, target: { ...me.target }, view: me.view, rot: me.rot, size: me.s,
  jump: me.jump, sink: me.sink, bob: me.bob });

async function open(design, job, { foe, options = {}, still } = {}) {
  const surfaces = [{ ...VIEW }];
  const designs = { [ID]: effective(design), ...(foe && { [FOE]: effective(foe, FOE) }) };
  const live = await startLive({ designs, surfaces, options: {
    companions: Object.keys(designs), alive: false, gatherings: 'never', size: 4, language: 'en',
    initialSpots: { [ID]: { surfaceId: VIEW.id, at: 0.3 }, [FOE]: { surfaceId: VIEW.id, at: 0.5 } },
    ...options,
  } });
  live.surfaces = surfaces;
  try {
    still?.attach(live.runtime);
    await job(live);
    assert.deepEqual(live.failed().map(change => change.id), [], 'the runtime should keep every companion working');
    assert.deepEqual(live.errors.map(error => error?.message ?? String(error)), [], 'the runtime should report no errors');
  } finally {
    still?.destroy();
    await live.stop();
  }
}

function place(live, id = ID, x = CENTRE, surface = VIEW.id) {
  const me = live.all[id];
  arrive(me, spot(ledge(surface), x));
  snapShape(me);
}

async function ready(live) {
  assert.ok(await live.until(() => live.cast.length && live.cast.every(me => live.runtime.inspect.free(me)), 180),
    'everyone should be free before the test starts');
  place(live);
  await live.step();
}

function start(live, as, goal = GOAL) {
  const { runtime } = live, me = companion(live);
  if (as === 'idle') return runtime.showMe.play(ID, ID + '.' + playId());
  if (as === 'sleep') return runtime.showMe.play(ID, 'nap');
  if (as === 'attack') return runtime.showMe.play(ID, 'pests:bug');
  const from = baseOf(me.anchor);
  let arrived = false;
  runtime.commands.run(me, async g => {
    await travelTo(spot(from, goal), g, as === 'fly' ? 'swim' : 'walk');
    arrived = true;
  });
  return () => arrived;
}

async function showResult(live, show) {
  let answered = false;
  show.finally(() => { answered = true; }).catch(() => {});
  assert.ok(await live.until(() => answered, 30), 'Show me should answer after the action ends');
  return show;
}

async function firstPicture(live, what) {
  assert.ok(await live.until(() => pictureOn(companion(live)) >= 0, 180), what + ' should show a picture');
  assert.equal(pictureOn(companion(live)), 0, what + ' should begin with picture 1');
}

function touch(live, drag) {
  const { hit, bbox } = companion(live);
  const positions = [[(bbox.l + bbox.r) / 2, (bbox.t + bbox.b) / 2]];
  // If the middle is transparent, try the interior of the drawn bounds.
  for (let x = bbox.l + 2; x < bbox.r; x += 4) {
    for (let y = bbox.t + 2; y < bbox.b; y += 4) positions.push([x, y]);
  }
  assert.ok(hit, 'the live drawing should have something that takes a click');
  const pointerId = 1;
  const point = positions.find(([x, y]) => live.input({ type: 'down', pointerId, x, y }) === ID);
  assert.ok(point, 'pressing a painted square should reach the companion');
  const [x, y] = point;
  if (drag) live.input({ type: 'move', pointerId, x: x + 24, y: y - 64, pressed: true });
  return () => live.input({ type: 'up', pointerId });
}

const cuts = {
  'picked up': async live => {
    const release = touch(live, true);
    try { assert.ok(await live.until(() => companion(live).held, 12), 'its feet should leave for the hand'); }
    finally { release(); }
  },
  clicked: live => touch(live, false)(),
  'surface gone': live => { live.surfaces.length = 0; },
  'taken off screen': live => live.runtime.setOnScreen(ID, false),
  'play removed': (live, kind) => live.runtime.replaceDesign(ID, effective(paper(kind))),
  'skin changed': live => live.runtime.setCompanion(ID, { skin: 'red' }),
};

async function canNap(live, what) {
  const nap = start(live, 'sleep');
  assert.ok(await live.until(() => companion(live).sleeping, 180), what + ' should let the next nap start');
  await live.step(95);                     // A click can wake it once the nap's minimum time is up.
  touch(live, false)();
  assert.ok(await live.until(() => isFree(live), 180), what + ' should let the next nap end');
  assert.equal((await showResult(live, nap)).played, true, what + ' should finish the next nap');
}

function assertRested(me, baseline, message) {
  assert.deepEqual(standing(me), baseline, message + ' should restore its own size, turn and height');
  assert.equal(me.pose.variant ?? null, null, message + ' should take off the picture');
  assert.ok(!me.pose.fly, message + ' should stop drawing flight pictures');
}

async function cutAt(design, kind, as, how, frame, expected) {
  const what = `${as} ${how} on frame ${frame + 1} (picture ${expected + 1})`;
  await open(design, async live => {
    await ready(live);
    const old = companion(live), baseline = standing(old);
    start(live, as);
    await firstPicture(live, as);
    await live.step(frame);
    assert.equal(pictureOn(old), expected, what + ' should reach the intended frame before the interruption');
    await cuts[how](live, kind);
    await live.step(2);
    if (how === 'taken off screen' || how === 'play removed') {
      assert.ok(!live.cast.includes(old), what + ' should take the old companion off the screen');
      // Nobody sees which way it is turned there; back on the screen it faces the front again (below).
      assert.equal(old.pose.variant ?? null, null, what + ' should take the picture off the old companion');
      assert.ok(!old.pose.fly, what + ' should stop the flight pictures of the old companion');
      assert.deepEqual(old.shape, baseline.shape, what + ' should give the old companion its own size');
      assert.equal(live.runtime.inspect.props.size, 0, what + ' should remove its things from the stage');
      if (how === 'taken off screen') await live.runtime.setOnScreen(ID, true);
    }
    const me = companion(live);
    let most = 190;
    if (how === 'skin changed') {
      assert.equal(me.pose.variant ?? null, null, what + ' should take off the picture');
      assert.equal(pictureOn(me), -1, what + ' should draw no picture');
      // A walk or a flight goes on to its goal and a nap goes on, in its own drawing.
      if (as === 'walk' || as === 'fly') most = 550;
      if (as === 'sleep') { await live.step(95); touch(live, false)(); }
    }
    if (how === 'surface gone' && kind === 'floats') most = Math.ceil(12000 / FRAME);   // (it swims down slowly)
    assert.ok(await live.until(() => isFree(live), most), what + ' should leave it free for the next action');
    assertRested(me, baseline, what);
    if (how === 'surface gone') assert.equal(baseOf(me.anchor).id, 'floor', what + ' should land on the floor');
    const ground = baseOf(me.anchor).geom();
    assert.ok(Math.abs(me.y - ground.y) <= 1, what + ' should put its feet back at its own surface height');
    await live.step(61);                   // Allow the ordinary click, landing or waking effects to fade.
    assert.equal(live.runtime.inspect.props.size, 0, what + ' should leave no props on the stage');
    assert.equal(particles(), 0, what + ' should leave no effects on the stage');
    await canNap(live, what);
  });
}

// One round at every displayed clock tick, including each tick spent on a repeated picture.
for (const kind of ['legs', 'no legs', 'floats']) {
  const roles = ['sleep', 'attack', 'idle', kind === 'floats' ? 'fly' : 'walk'];
  for (const as of roles) {
    test(`cut ${as} on a body with ${kind} at every frame of a round`, async t => {
      const design = paper(kind);
      addPlay(design, { as, notIn: ['red'] });
      const frames = [];
      await open(design, async live => {
        await ready(live);
        start(live, as);
        await firstPicture(live, as);
        for (let n = 0; n < 60; n++) {
          const current = pictureOn(companion(live));
          if (current < 0 || (current === 0 && frames.includes(2))) break;
          frames.push(current);
          await live.step();
        }
      });
      assert.deepEqual([...new Set(frames)], [0, 1, 2], as + ' should show one whole round');
      assert.ok(frames.length < 60, as + ' should finish its first round within 60 clock ticks');
      for (const how of Object.keys(cuts)) {
        await t.test(how, async () => {
          const errors = new Map();
          for (const [frame, picture] of frames.entries()) {
            try { await cutAt(design, kind, as, how, frame, picture); }
            catch (error) {
              const reason = error.message.replace(/ on frame \d+ \(picture \d+\)/g, '').split('\n')[0];
              if (!errors.has(reason)) errors.set(reason, []);
              errors.get(reason).push(frame + 1);
            }
          }
          assert.deepEqual([...errors].map(([reason, at]) => reason + ' on frames ' + at.join(', ')), [],
            `${as} ${how} should clean up at each of its ${frames.length} clock ticks`);
        });
      }
    });
  }
}

test('changing to a skin in which an idle rests takes its picture off at the cut', async () => {
  const design = paper();
  addPlay(design, { durations: [500, 500, 500], notIn: ['red'] });
  await open(design, async live => {
    await ready(live);
    start(live, 'idle');
    await firstPicture(live, 'the idle play');
    cuts['skin changed'](live);
    assert.equal(live.runtime.getCompanion(ID).skin, 'red', 'the new skin should be selected');
    await live.step(2);
    assert.equal(pictureOn(companion(live)), -1, 'the picture should be off two clock ticks after changing skins');
    assert.ok(isFree(live), 'the companion should be free before the rest of the idle would play');
  });
});

test('fly pictures leave the way of travelling in charge of size, tilt and height', async () => {
  async function flight(design) {
    const seen = new Set(), track = [];
    await open(design, async live => {
      await ready(live);
      const moved = start(live, 'fly', CENTRE + 140), me = companion(live);
      for (let frame = 0; !moved() && frame < 160; frame++) {
        await live.step();
        seen.add(pictureOn(me));
        track.push([me.x, me.y, me.face, standing(me)]);
      }
      assert.ok(moved(), 'the flight should reach its destination');
    });
    return { seen, track };
  }
  const ordinary = await flight(paper('floats'));
  const design = paper('floats');
  addPlay(design, { as: 'fly' });
  const pictured = await flight(design);
  assert.deepEqual([...ordinary.seen], [-1], 'there should be no own pictures in the ordinary flight');
  for (const picture of [0, 1, 2]) assert.ok(pictured.seen.has(picture), `flight should show picture ${picture + 1}`);
  assert.equal(pictured.track.length, ordinary.track.length, 'both flights should take the same number of frames');
  for (const [frame, got] of pictured.track.entries()) {
    assert.deepEqual(got, ordinary.track[frame], `flight frame ${frame + 1} should keep the ordinary size, movement and turn`);
  }
});

for (const as of ['sleep', 'attack', 'idle', 'fly']) {
  test(`a floating body returns to rest after the swim down interrupts ${as}`, async () => {
    const design = paper('floats');
    addPlay(design, { as });
    await open(design, async live => {
      await ready(live);
      const me = companion(live), baseline = standing(me);
      start(live, as);
      await firstPicture(live, as);
      cuts['surface gone'](live);
      assert.ok(await live.until(() => isFree(live), Math.ceil(12000 / FRAME)), 'the swim down should finish within twelve seconds');
      assert.equal(baseOf(me.anchor).id, 'floor', 'the interrupted companion should settle above the floor');
      assertRested(me, baseline, 'the completed swim down');
      await live.step(61);
      assert.equal(live.runtime.inspect.props.size, 0, 'after the swim down there should be no props');
      assert.equal(particles(), 0, 'after the swim down there should be no particles');
      await canNap(live, 'the completed swim down');
    });
  });
}
