// All-target ultras on a pretend screen. Use --attack=ares to run one design.
// --cut=attacker-remove --mutation=tint (or sink, anchor) checks a broken copy.
import assert from 'node:assert/strict';
import test from 'node:test';
import { designs } from './lib/live.mjs';
import { attacks, bodyHeight, feet, scene, trace } from './lib/ultra-bystanders.mjs';

const { spotPoint } = await import('../engine/companion.js');
const argument = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split('=')[1];
const attack = argument('attack'), onlyCut = argument('cut'), mutation = argument('mutation');
const chosen = attacks.filter(id => !attack || attack === id);
assert.ok(chosen.length, `no ultra for ${attack}`);
const idOf = me => me.design.id;
const point = box => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const pointsOf = (s, me) => (s.regions().find(({ id }) => id === idOf(me))?.parts ?? []).map(point);
const pointer = (s, type, at) => s.world.send({ type, pointerId: 1, ...at });

function press(s, me) {
  for (const at of pointsOf(s, me)) {
    const hit = pointer(s, 'down', at);
    if (hit === idOf(me)) return at;
    if (hit) pointer(s, 'cancel', at);
  }
  return null;
}

function grab(s, me, relocate = false) {
  let at = press(s, me);
  if (!at) {
    // At some cut frames the target has no click region. Use the host's
    // existing drag handoff at its current position so the cut is on time.
    at = { x: me.x, y: feet(me) - bodyHeight(me) };
    assert.ok(s.runtime.commands.hold(idOf(me), { ...at, pointerId: 1 }), 'host took the drag');
    s.handoffs++;
  }
  pointer(s, 'move', { x: at.x + 8, y: at.y - 8 });
  s.hand = { me, at, relocate };
}

const remove = (s, me) => {
  s.runtime.setOnScreen(idOf(me), false);
  assert.ok(!s.runtime.inspect.cast.includes(me), 'removed through the screen switch');
  s.removed = me;
};

const cuts = {
  'attacker-pick-up': s => grab(s, s.A),
  'attacker-remove': s => remove(s, s.A),
  'opponent-pick-up': s => grab(s, s.B),
  'opponent-remove': s => remove(s, s.B),
  'spectator-relocate': s => grab(s, s.C, true),
  'spectator-remove': s => remove(s, s.C),
  'still-and-show-me': s => {
    s.runtime.setCompanion(idOf(s.C), { activity: 'still' });
    s.runtime.showMe.play(idOf(s.E), 'near').then(answer => { s.show = answer; });
  },
  'window-close': s => {
    s.windowUnder = s.C.anchor?.ledge.id === s.world.screen.surfaces[0].id;
    s.world.screen.surfaces.length = 0;
  },
  'duel-off': s => { s.D.over = true; }, // End both duel tokens at once.
  'pause-resume': async s => {
    if (!s.runtime.pause || !s.runtime.resume) return false;
    const started = s.draws;
    s.runtime.pause();
    s.world.pass(1000);
    await s.world.frame();
    assert.equal(s.draws, started, 'the runtime rested');
    s.runtime.resume();
  },
};
assert.ok(!onlyCut || Object.hasOwn(cuts, onlyCut), `unknown cut ${onlyCut}`);

const defects = {
  tint: me => { me.tint = () => '#ec004b'; },
  sink: me => { me.sink = 1; },
  anchor: me => { me.anchor = null; },
};
assert.ok(!mutation || (Object.hasOwn(defects, mutation) && attack === 'ares' && onlyCut === 'attacker-remove'),
  'a mutation needs --attack=ares --cut=attacker-remove');

function read(me) {
  return { x: me.x, y: feet(me), held: me.held, alpha: me.alpha };
}

const HOPS = ['normal', 'squash', 'stretch', 'side', 'sideSquash', 'sideStretch'];
function ownShape(me, sitting, strict) {
  const { bw, bh, leg } = me.shape;
  const sh = me.view === 'side' ? me.shapes.side : me.shapes.normal;
  if (bw === sh.bw && bh === sh.bh && (leg === sh.leg || (sitting && leg === 0))) return true;
  if (strict) return false;
  // Walking, hopping, sitting down and getting back up can pass through
  // intermediate sizes between the design's own shapes.
  const poses = HOPS.map(name => me.shapes[name]).filter(Boolean);
  return ['bw', 'bh', 'leg'].every(field => {
    const sizes = poses.map(pose => pose[field]);
    if (sitting && field === 'leg') sizes.push(0);
    return me.shape[field] >= Math.min(...sizes) && me.shape[field] <= Math.max(...sizes);
  });
}

function restored(s, me, { full, moving, falling, jumping }, issue) {
  const { shape, view, anchor } = me, own = s.own.get(me);
  const sh = view === 'side' ? me.shapes.side : me.shapes.normal;
  const sitting = ['sit', 'lounge', 'chair'].includes(anchor?.rest);
  const ground = anchor && spotPoint(me, anchor);
  const supported = ground && Math.hypot(me.x - ground.x, me.y - ground.y) <= 3 &&
    (Math.abs(me.jump) <= 1 || jumping);
  const traveling = moving && me.moving && ((me.dest && spotPoint(me, me.dest)) || me.along?.geom());
  if (me.alpha !== 1) issue('alpha', `alpha ${me.alpha}`);
  if ((me.sink ?? 0) !== 0) issue('sink', `sink ${me.sink}`);
  if ((me.tint ?? null) !== own.tint && (typeof me.tint !== 'function' ||
      ['#655f64', '#dcfa00', '#0000ff'].some(color => me.tint(color) !== color))) issue('tint', 'tint still visible');
  if (me.look.color !== own.color) issue('color', 'its own colors changed');
  if (me.s !== own.s) issue('size', `size ${me.s} instead of ${own.s}`);
  if (!full) return;
  if ((me.pose.form ?? null) !== own.form) issue('form', `form ${me.pose.form}`);
  if (!ownShape(me, sitting, me.idle || me.held)) {
    issue('shape', `shape ${shape.bw}×${shape.bh}+${shape.leg} instead of ${sh.bw}×${sh.bh}+${sh.leg}`);
  }
  const rotation = Math.abs(Math.atan2(Math.sin(me.rot), Math.cos(me.rot)));
  if (rotation > 0.001 && !traveling && !jumping && anchor?.rest !== 'hang' && anchor?.rest !== 'lean') {
    issue('rotation', `turned ${me.rot.toFixed(2)} radians`);
  }
  if (!me.held && !supported && !traveling && !falling) {
    issue('support', `in the air with no support or fall at (${Math.round(me.x)}, ${Math.round(feet(me))})`);
  }
  if (!me.held && me.alpha === 1 && !pointsOf(s, me).length) issue('hit', 'no place to pick it up where it shows');
}

function moveHand(s, elapsed) {
  if (!s.hand?.relocate || s.hand.released) return;
  const { at } = s.hand;
  const progress = Math.max(0, Math.min(1, (elapsed - 512) / 480));
  const to = { x: at.x + 8 - 180 * progress, y: at.y - 8 - 20 * progress };
  pointer(s, 'move', to);
  if (progress === 1) {
    pointer(s, 'up', to);
    s.hand.released = true;
  }
}

async function trial(id, cut, ms) {
  return scene(id, async s => {
    const { world, runtime, D, A, B, C, E, at } = s;
    const cast = [A, B, C, E], failures = new Map(), missing = new Set(), returned = new Map();
    const label = `${id}/${designs[id].fight.ultra} ${cut} at ${ms} ms`;
    const record = (who, kind, message, elapsed) => {
      const faults = failures.get(who) ?? new Map();
      if (!faults.has(kind)) faults.set(kind, `${message} (+${elapsed} ms)`);
      failures.set(who, faults);
    };
    s.handoffs = s.draws = 0;
    const rendered = new Map(cast.map(me => [me, read(me)])), leaps = new Map();
    let observing = false;
    runtime.on('drawn', () => {
      s.draws++;
      for (const me of runtime.inspect.cast) {
        const before = rendered.get(me), now = read(me);
        const height = s.own.get(me).s * (me.shapes.normal.bh + me.shapes.normal.leg);
        const distance = Math.hypot(now.x - before.x, now.y - before.y);
        if (observing && now.alpha > 0 && before.alpha > 0 && now.held === before.held && distance > height + 1 && !leaps.has(me)) {
          leaps.set(me, { distance, height, at: world.now });
        }
        rendered.set(me, now);
      }
    });
    if (ms) await world.play(ms);
    assert.ok(world.now === at + ms && D.ultra.on, 'replayed the cut inside the ultra');
    const last = new Map(cast.map(me => [me, read(me)]));
    const moved = new Map(), wentDown = new Map(), wentUpOrDown = new Map();
    observing = true;
    if (await cuts[cut](s) === false) return { skipped: true };
    const resumedAt = world.now;
    let remaining = 8000, propsGoneBy = 6000, ultraEnd, acquired = false;
    for (let elapsed = 0; elapsed < remaining;) {
      moveHand(s, elapsed);
      await world.frame();
      elapsed = world.now - resumedAt;
      if (!D.ultra.on) ultraEnd ??= elapsed;
      remaining = 8000;
      for (const me of cast) {
        const who = idOf(me), issue = (kind, what) => record(who, kind, what, elapsed);
        if (!runtime.inspect.cast.includes(me)) {
          if (me !== s.removed) issue('removed', 'disappeared from the on-screen list');
          continue;
        }
        const before = last.get(me), now = read(me);
        if (Math.hypot(now.x - before.x, now.y - before.y) > 0.05) moved.set(me, elapsed);
        if (now.y - before.y > 0.05) wentDown.set(me, elapsed);
        if (Math.abs(now.y - before.y) > 0.05) wentUpOrDown.set(me, elapsed);
        last.set(me, now);
        const hand = s.hand?.me === me && !s.hand.released;
        if (hand) {
          acquired ||= me.held;
          if (!me.held && (acquired || elapsed >= 512)) issue('hand', acquired ? 'came out of the hand' : 'never reached the hand');
        }
        if (D.ultra.struck.has(me) && me.alpha === 0 && !hand) missing.add(me);
        if (missing.has(me) && me.alpha === 1) returned.set(me, returned.get(me) ?? elapsed);
        // A defeated companion may pop back after six seconds. Allow the
        // return and brief dizziness, then observe the same two seconds.
        const deadline = missing.has(me) && !hand && !failures.get(who)?.has('alpha')
          ? Math.max(6000, Math.min(12000, (returned.get(me) ?? 12000) + 1000)) : 6000;
        remaining = Math.max(remaining, deadline + 2000);
        if (elapsed >= deadline || (hand && elapsed >= 512)) restored(s, me, {
          full: elapsed >= deadline, moving: elapsed - moved.get(me) < 112,
          falling: elapsed - wentDown.get(me) < 112, jumping: elapsed - wentUpOrDown.get(me) < 112,
        }, issue);
      }
      if (ultraEnd !== undefined) propsGoneBy = Math.max(6000, Math.min(9000, ultraEnd + 3000));
      if (elapsed >= propsGoneBy) {
        const props = [...runtime.inspect.props].filter(prop => prop.owner === A);
        if (props.length) record(id, 'props', `${D.ultra.on ? 'attack still running with' : 'attack left'} props ${[...new Set(props.map(prop => prop.kind))].join(', ')}`, elapsed);
      }
    }
    for (const [me, { distance, height, at }] of leaps) {
      record(idOf(me), 'jump', `jumped ${Math.round(distance)} px in a drawn frame (body ${height} px)`, at - resumedAt);
    }
    if (cut === 'still-and-show-me' && s.show?.played !== true) record(idOf(E), 'show', `Show me did not play (${s.show?.reason ?? 'pending'})`, remaining);
    // Probe the actual screen input once the observation is complete. A held
    // companion uses the one pointer until then.
    if (s.hand && !s.hand.released) pointer(s, 'cancel', s.hand.at);
    for (const me of runtime.inspect.cast) {
      const hit = press(s, me);
      if (hit) pointer(s, 'cancel', hit);
      else record(idOf(me), 'hit', 'could not press its visible body', remaining);
    }
    return {
      failures: [...failures], errors: world.errors, label, handoffs: s.handoffs, windowUnder: s.windowUnder,
    };
  }, defects[mutation]);
}

for (const id of chosen) {
  let sampled;
  for (const cut of Object.keys(cuts).filter(cut => !onlyCut || cut === onlyCut)) {
    test(`${id}/${designs[id].fight.ultra} ${cut}`, { timeout: 60000 }, async t => {
      sampled ??= trace(id);
      const { span, moments } = await sampled;
      const times = mutation ? [moments[2]] : moments;
      let failed = 0, handoffs = 0, under = 0;
      for (const ms of times) {
        try {
          const result = await trial(id, cut, ms);
          if (result.skipped) { t.skip('runtime has no pause and resume'); return; }
          const { failures, errors, label } = result;
          handoffs += result.handoffs;
          under += Number(!!result.windowUnder);
          if (errors.length) failures.push(['runtime', new Map(errors.map(e => [String(e), String(e).replace(/\s+/g, ' ')]))]);
          if (failures.length) failed++;
          for (const [who, faults] of failures) t.diagnostic(`${label} ${who} — ${[...faults.values()].join(', ')}`);
        } catch (error) {
          failed++;
          t.diagnostic(`${id}/${designs[id].fight.ultra} ${cut} at ${ms} ms fixture — ${String(error).replace(/\s+/g, ' ')}`);
        }
      }
      t.diagnostic(`${times.length} cuts across ${span} ms${handoffs ? `, ${handoffs} host drag handoffs` : ''}${cut === 'window-close' ? `, ${under} with the spectator still on that window` : ''}`);
      assert.equal(failed, 0, `${failed} of ${times.length} cut moments failed`);
    });
  }
}
