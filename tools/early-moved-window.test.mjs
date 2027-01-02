// A window can be moved in the middle of a move, to the side or up. Whoever stands, sits or walks on it goes along: they
// are never left where it was, nor at a place on it where the move doesn't take them, and at the end everybody is on their
// place, upright and whole. What they have put down there goes along too. And with a very small one beside a very big one,
// nobody stands inside the other.
// Runs on the real runtime (tools/lib/live.mjs): node --test tools/early-moved-window.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { ability } from '../engine/abilities.js';
import { env } from '../engine/core.js';
import { props } from '../engine/stage.js';
import { spotPoint } from '../engine/companion.js';
import { travelTo, baseOf } from '../engine/travel.js';
import { goAlong } from '../engine/abilities/goalong.js';
import { spawnPest } from '../engine/pestkinds.js';
import { discoverLedges } from '../engine/world.js';

const MOVES = {
  clawd: ['headfull', 'littlehelpers', 'mayi', 'noodling', 'todosteps'],
  chrome: ['closetab', 'guessload', 'nobodyatall', 'skipstone', 'toomanytabs'],
  terminal: ['cursorloose', 'lettertrain', 'pipeworks', 'remotecontrol', 'typeaway'],
  explorer: ['bottomless', 'filedunder', 'filefriend', 'secondcopy', 'zipparcel'],
  clippy: ['bendwire', 'loosesheets', 'magnet', 'wireseat'],
  'recycle-bin': ['bringsback', 'forgood', 'goodasnew', 'throwsitself'],
  paint: ['onegap', 'paintdoor', 'paintsback', 'pipette'],
  spotify: ['notechoir', 'onegroove', 'onelongnote', 'sharedbuds'],
  discord: ['dothop', 'newrole', 'playsitself', 'typesforages'],
  clock: ['beforeitleft', 'latecuckoo', 'stopwatch', 'tentoten', 'windup'],
  firefox: ['catchtheworld', 'foxaway', 'foxscarf', 'nightside'],
  vscode: ['mergeconflict', 'multicursor', 'stepthrough', 'straighten'],
  mail: ['attachment', 'postage', 'postpile', 'unsend'],
  tux: ['dinnerserved', 'eggonfeet', 'icefloe', 'startsup'],
  docker: ['boxinbox', 'breach', 'landahoy', 'onemorebox'],
  gopher: ['afteryou', 'handalong', 'lastminute', 'seesaw'],
  'cheshire-cat': ['allmad', 'grinbite', 'grinlast', 'grinstays'],
  'white-rabbit': ['bylate', 'downwell', 'eatme', 'fallin', 'herald'],
  'humpty-dumpty': ['greatfall', 'grinmeets', 'kingshorse', 'offthewall', 'paysextra'],
  nutcracker: ['mouseking', 'toycannon', 'walnut', 'walnutshot'],
  coffee: ['steamballoon'],
  ferris: ['alwayssideways'],
  pinocchio: ['birdnose', 'fibs', 'nosepoke', 'noseride'],
  'tin-man': ['funnelcatch', 'kindtree', 'ladybird', 'oilshimself', 'silkheart'],
  scarecrow: ['birdlift', 'birdscare', 'brightidea', 'chewsstraw', 'haystack', 'toomuchstraw'],
  'don-quixote': ['bigbook', 'dulcinea', 'helmettest', 'lanceround', 'smallgiant', 'windmill'],
  sherlock: ['burningglass', 'deduce', 'footprints', 'threepipes', 'threeyears', 'violin'],
  dracula: ['enterfreely', 'facedown', 'nightmusic', 'noglass', 'supper'],
  frankenstein: ['learnswords', 'patpat', 'sewover', 'wrongstitch'],
  scream: ['blownaway', 'inthepainting', 'jarscream', 'recoil', 'silentscream'],
  snake: ['boxedin', 'framed', 'rightangles', 'tailbite'],
  mine: ['blast', 'fiftyfifty', 'minefield', 'nextdoor', 'stepon'],
  'nota-bot': ['notaask', 'notacross', 'notagrid', 'notatiles', 'notaword'],
  cthulhu: ['oldonecall', 'oldonerise', 'oldoneshadow', 'oldonestars', 'oldonetap'],
  'mona-lisa': ['monaframe', 'monamissing', 'monapaints', 'monastill', 'monastilllife', 'monastolen'],
  'lucky-cat': ['kobancall', 'kobanrepair', 'kobanroll', 'kobanslide'],
  'robin-hood': ['robinbush', 'robingold', 'robinrope', 'robinshare', 'robinshots'],
  'red-hood': ['baddisguise', 'bigeyes', 'wolfgulp', 'wolfride'],
  'puss-in-boots': ['bagtrap', 'bootsfirst', 'bootshine', 'carabas', 'claimsit', 'ogremouse'],
  unread: ['inboxzero'],
  snail: ['snailrace'],
  dino: ['littlemeteor'],
  frog: ['puddleblink'],
};
// Those that also have a way of going with a friend.
const TOGETHER = ['allmad', 'attachment', 'bigeyes', 'carabas', 'dinnerserved', 'fallin', 'fibs', 'filefriend', 'footprints', 'foxscarf', 'framed', 'goodasnew', 'greatfall', 'handalong', 'herald', 'jarscream', 'kobancall',
  'landahoy', 'learnswords', 'littlehelpers', 'mayi', 'minefield', 'monapaints', 'monastill', 'monastolen', 'multicursor', 'newrole', 'nextdoor', 'nightmusic', 'nobodyatall', 'noglass', 'notaask', 'oldonecall',
  'oldonetap', 'paysextra', 'pipette', 'remotecontrol', 'robinshare', 'sharedbuds', 'silentscream', 'stopwatch', 'straighten', 'supper', 'violin', 'walnut', 'wireseat'];
// What a move puts down on the window, or holds there: its kind.
const THINGS = { attachment: 'bigclip', forgood: 'binthing', puddleblink: 'pool', stopwatch: 'stillDust' };
const FRAME = 16, LATE = 300;                             // ms: a frame, and how long somebody may be late
const HERE = { id: 'here', kind: 'edge', x1: 200, x2: 1200, y: 560 }, THERE = { id: 'there', kind: 'edge', x1: 900, x2: 1400, y: 260 };
const BY = { side: q => { q.x1 += 200; q.x2 += 200; }, up: q => { q.y -= 140; } };

// Where a thing is: what it says itself, or else the first square it draws.
function placeOf(p) {
  if (p.x !== undefined) return p;
  const { ctx } = env;
  let first = null;
  env.ctx = { fillRect(x, y) { first ??= { x, y }; } };
  try { p.draw(env.now); } finally { env.ctx = ctx; }
  return first;
}

// Plays the move `key` of `id` once, with `friend` or alone. `change`: how the window `which` is moved, in frame `at`.
async function played(id, key, { friend = null, change = null, which = 'here', at = -1, sizes = null } = {}) {
  const world = await live(friend ? [id, friend] : [id], { surfaces: [HERE, THERE], seed: key }), move = ability(key);
  try {
    const all = [id, friend].filter(Boolean).map(world.me), [me] = all, frames = [];
    all.forEach((o, i) => { o.size = sizes?.[i] ?? 0; });
    world.place(id, 'here', 600); if (friend) world.place(friend, 'here', 840);
    await world.play(500);
    const spot = { ledge: discoverLedges().find(l => l.id === 'there'), dx: 250, rest: 'stand' };
    world.runtime.commands.run(me, move.idle ? g => move.idle(g) : move.travel ? g => travelTo(spot, g, key)
      : async g => { const mite = spawnPest(g, me.anchor, 'bug'); delete mite.rise; await move.attack(g, mite); });
    await world.play(64);
    for (let n = 0; !all.every(o => o.idle); n++) {
      assert.ok(n < 2500, `${key} has no end`);
      if (n === at) BY[change](world.screen.surfaces.find(q => q.id === which));
      await world.play(FRAME);
      const { x1, y } = world.screen.surfaces[0], things = [...props].filter(p => p.kind === THINGS[key]).map(placeOf).map(p => p && [p.x - x1, p.y - y]);
      frames.push(Object.assign(all.map((o, i) => {
        const q = Object.fromEntries(world.screen.surfaces.map(l => [l.id, { x: o.x - l.x1, y: o.y - l.y, w: l.x2 - l.x1 }]));
        return { q, on: (o.anchor || o.dest) && baseOf(o.anchor || o.dest).id, x: o.x, seen: o.alpha > 0.5, walks: !move.travel && o.moving && !!(o.along || (!i && o.dest)), up: o.jump, tall: (o.shape.bh + o.shape.leg) * o.s, half: o.shape.bw * o.s / 2 };
      }), { things }));
    }
    await world.play(500);
    assert.deepEqual(world.errors, []);
    return { all, frames, left: [...props].map(p => p.kind).sort(), end: all.map(o => {
      const spot = o.anchor && spotPoint(o, o.anchor);
      return { on: o.anchor && baseOf(o.anchor).id, x: spot && o.x - spot.x, y: spot && o.y - spot.y, rot: o.rot, jump: o.jump, bob: o.bob, sink: o.sink || 0, alpha: o.alpha, s: o.s,
        moving: o.moving, variant: o.pose.variant, swap: typeof o.pose.swap === 'function' ? 'asked for each time' : o.pose.swap ?? null, legs: o.pose.legs, armL: o.pose.armL, armR: o.pose.armR };
    }) };
  } finally { await world.close(); }
}
// What is wrong for longer than somebody may be late: bad(n) for each frame from `first` on, or null.
function lasting(frames, first, bad) {
  let since = null;
  for (let n = first; n < frames.length; n++) {
    const what = bad(n);
    if (!what) { since = null; continue; }
    since ??= n;
    if ((n - since + 1) * FRAME > LATE) return `${what}, from ${since * FRAME} ms on`;
  }
  return null;
}

// A move as it goes when nothing is moved, played once.
const wholes = new Map();
const wholeMove = (id, key, friend) => {
  if (!wholes.has(key + friend)) wholes.set(key + friend, played(id, key, { friend }));
  return wholes.get(key + friend);
};

// Where somebody stands on `ledge` in the whole move: their places on it, by the frame they're there and all together.
const stands = (f, ledge) => f.seen && Math.abs(f.q[ledge].y) < 2 && f.q[ledge].x >= -2 && f.q[ledge].x <= f.q[ledge].w + 2;

async function movedUnder(id, key, friend) {
  const whole = await wholeMove(id, key, friend), wrong = [], { travel } = ability(key);
  for (const which of travel ? ['here', 'there'] : ['here']) for (const change of ['side', 'up']) for (const part of [1 / 3, 2 / 3]) {
    const at = Math.floor(whole.frames.length * part), got = await played(id, key, { friend, change, which, at });
    const say = what => wrong.push(`${key}${friend ? ` with ${friend}` : ''}, ${which === 'there' ? 'the window it goes to' : 'its window'} moved ${change} at ${at * FRAME} of ${whole.frames.length * FRAME} ms: ${what}`);
    whole.all.forEach((o, i) => {
      const who = i ? 'the friend' : 'it', places = Object.fromEntries(['here', 'there'].map(l => [l, whole.frames.map(f => f[i]).filter(f => stands(f, l)).map(f => f.q[l].x)]));
      const late = lasting(got.frames, at + 1, n => {
        const f = got.frames[n][i], was = whole.frames[Math.min(n, whole.frames.length - 1)][i], ledge = ['here', 'there'].find(l => stands(was, l));
        if (!f.seen || !ledge || f.walks) return null;                 // (walking over to a friend is travel.js's: it turns round first, and hops after its window)
        const q = f.q[ledge], off = Math.max(Math.abs(q.y), -q.x, q.x - q.w);
        if (off > f.tall) return `${who} is ${Math.round(off)} off`;
        const near = Math.min(...places[ledge].map(x => Math.abs(x - q.x)));
        return near > f.half ? `${who} is ${Math.round(near)} from anywhere it stands in the whole move` : null;
      });
      if (late) say(late);
      const { x, y, ...end } = got.end[i], { x: x0, y: y0, ...own } = whole.end[i];
      if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) say(`${who} ends ${x}, ${y} from its place`);
      try { assert.deepEqual(end, own); } catch { say(`${who} ends as ${JSON.stringify(end)}, not ${JSON.stringify(own)}`); }
    });
    const lost = lasting(got.frames, at + 1, n => {
      const off = got.frames[n].things.map((p, i) => [p, whole.frames[n]?.things[i]]).find(([p, was]) => p && was && Math.hypot(p[0] - was[0], p[1] - was[1]) > 12);
      return off && `the ${THINGS[key]} is at ${off[0].map(Math.round)} on the window, not at ${off[1].map(Math.round)}`;
    });
    if (lost) say(lost);
    const more = got.left.filter(k => !whole.left.includes(k));
    if (more.length) say(`it leaves ${more}`);
  }
  return wrong;
}

for (const [id, keys] of Object.entries(MOVES)) test(`${id}: whoever is on a window goes along when it is moved`, async () => {
  const wrong = [];
  for (const key of keys) for (const friend of TOGETHER.includes(key) ? [null, id === 'clawd' ? 'gopher' : 'clawd'] : [null]) wrong.push(...await movedUnder(id, key, friend));
  assert.deepEqual(wrong, []);
});

// A few steps in the middle of a move (abilities/goalong.js), each in its own way of walking: some end with a turn or a jerk on
// the spot, and the window can be moved just then.
test('a few steps end where they were going, whenever the window is moved', async () => {
  const wrong = [];
  for (const id of ['pinocchio', 'sherlock', 'frankenstein', 'mine']) {
    const world = await live([id], { surfaces: [HERE, THERE], seed: id }), me = world.me(id), here = world.screen.surfaces[0], x1 = here.x1;
    try {
      let steps = null;
      for (let at = -1; at < (steps ?? 1); at += at < 0 ? 1 : 3) {
        here.x1 = x1; here.x2 = HERE.x2;
        world.place(id, 'here', 500);
        await world.play(100);
        let n = 0;
        world.runtime.commands.run(me, g => goAlong(g, baseOf(me.anchor), here.x1 + 420).then(() => { g.me.stepped = true; }));
        for (me.stepped = false; !me.stepped; n++) {
          assert.ok(n < 600, `${id} gets nowhere`);
          if (n === at) BY.side(here);
          await world.play(FRAME);
        }
        await world.play(100);
        steps ??= n;
        const off = me.x - here.x1 - 420;
        if (Math.abs(off) > 1) wrong.push(`${id}, moved in frame ${at} of ${steps}: ${Math.round(off)} off`);
      }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
  assert.deepEqual(wrong, []);
});

// How far two bodies stand in each other, when both are on the ground.
const inside = ([a, b]) => (a.seen && b.seen && !a.up && !b.up && stands(a, 'here') && stands(b, 'here') ? a.half + b.half - Math.abs(a.x - b.x) : 0);

test('a very small one and a very big one beside each other', async () => {
  const wrong = [];
  for (const [id, keys] of Object.entries(MOVES)) for (const key of keys.filter(k => TOGETHER.includes(k))) {
    const friend = id === 'clawd' ? 'gopher' : 'clawd', same = await wholeMove(id, key, friend);
    if (lasting(same.frames, 0, n => inside(same.frames[n]) > 2 && 'in it')) continue;                        // (that's how it goes)
    for (const sizes of [[-2, 4], [4, -2]]) {
      const got = await played(id, key, { friend, sizes }), bad = lasting(got.frames, 0, n => inside(got.frames[n]) > 2 && `${Math.round(inside(got.frames[n]))} inside each other`);
      if (bad) wrong.push(`${key}, ${sizes[0] < 0 ? 'small beside big' : 'big beside small'}: ${bad}`);
    }
  }
  assert.deepEqual(wrong, []);
});
