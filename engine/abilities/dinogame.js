// Its game, now and then, right where it stands. Dino turns to the side with room and blinks, then
// off it runs on the spot: the ground rolls by under its feet with its bumps, dashes and pebbles, a
// cloud drifts over and the score counts up (flashing at every hundred). Cacti pop up out of the
// ground ahead and come at it, and it jumps them; a pterodactyl flaps in at head height and it
// ducks under it. The prize a skin brings comes along too (its "prize" item: Birthday a cake,
// Fossil a big bone, Cactus a watering can), and it runs right into it. Now and then it doesn't
// make a jump: GAME OVER, its stare and the restart arrow; else it slows to a stop. Its best score
// shows as HI the next time.
//
// With a friend on screen and free, they play it together: the friend comes and stands behind it,
// says "No internet" and presses space to start, then either presses space for every jump (the key
// over its head goes down and Dino jumps) or watches and cheers each one. After a GAME OVER the
// friend presses space once more and the game resets. A game with a friend is rare (at most one
// every few minutes, as the screen's pace for getting together says).
//
// It needs a stretch of its surface with room, in view and not a line of text; with none it just
// jumps on the spot. Playing together needs the host's hooks.playWith (runtime/index.js) and only
// what every companion has. game() and together() are the game alone and with a friend (both run
// tokens, Dino's first), for the gallery to show.

import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { may, tick, wait, animate, rand, chance, isCurrent } from '../core.js';
import { cast, setShape, fits, groundLift } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { itemArt } from '../rig.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { runLook, showLook, spriteJump } from './runner.js';
import { groundPx, cactusPx, cactusSize, pteroPx, cloudPx, textPx, scoreText, RESTART, overlay } from './runnergame.js';
import { free } from './company.js';

const AGAIN = 4 * 60000;       // with a friend, at most one game in this long (ms), at normal activity
const BACK = 12, AHEAD = 64;   // the game's ground, behind its middle and ahead of it (its pixels)
const FRIEND = 26;             // the friend's place, behind its middle
const APART = ['chrome', 'android'];   // Google's own marks stay out of its game
const SPEED = 32;              // how fast the game rolls by (its pixels per second)
const STEP = 2.4;              // its pixels per frame of its legs
const JUMP = 760, HIGH = 22;   // its jump over a cactus: ms in the air, and how high (its pixels)
const LEAP_AT = 11;            // it jumps as a cactus's middle gets this close
const BIRD = 13;               // how high the pterodactyl's belly flies: over it ducking, into its head standing
const WING = 7;                  // the pterodactyl's ends, from its middle
const FRONT = 6;               // its front, from its middle
const POINTS = 9;              // the score per second
const KEY = { K: '#4A4540', W: '#FFFDF8', S: '#CFC6BA' };   // the friend's space bar

const at = (ledge, x) => { const q = ledge.geom(); return q && { ledge, dx: x - q.x1, rest: 'stand' }; };

// A stretch of its surface for the game, toward the side with more room (with a friend, room for
// it behind too): { ledge, dir }, or null.
function trackFor(me, base, friend = false) {
  const q = base?.geom(), s = me.s;
  if (!q || base.kind === 'text') return null;
  const lo = q.x1 + 4 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 4 * s, behind = friend ? FRIEND + 9 : BACK;
  const first = hi - me.x >= me.x - lo ? 1 : -1;
  for (const dir of [first, -first]) {
    const a = me.x - dir * behind * s, b = me.x + dir * AHEAD * s;
    if (Math.min(a, b) < lo || Math.max(a, b) > hi) continue;
    if ([a, me.x, b].every(x => visibleOn(base, x, q.y, s))) return { ledge: base, dir };
  }
  return null;
}

// What comes at it, one after another (at the times they pop up, in ms): cacti, at most one
// pterodactyl (never first), the prize its skin brings, and a cactus last.
function lineUp(n, prize) {
  const list = [];
  let t = 500;
  for (let i = 0; i < n; i++) {
    const last = i === n - 1;
    const type = !last && i > 0 && !list.some(o => o.type === 'ptero') && chance(0.35) ? 'ptero' : chance(0.3) ? 'big' : 'small';
    list.push({ type, t });
    t += rand(1700, 2300);
  }
  if (prize) list[Math.min(1, n - 2)].type = 'prize';
  return list;
}

// The game where it stands: the rolling ground, what comes at it and a cloud, all on its surface
// (a prop that keeps its place on it); x along the game is its pixels from its middle, + ahead.
function scene(me, base, dir) {
  const s = me.s, q = base.geom(), sc = { kind: 'dinogame', owner: me, ledge: base, dx: me.x - q.x1, x: me.x, y: q.y, alpha: 0, roll: 0, cloud: AHEAD * 0.75, things: [] };
  // The prize its outfit brings into the game (its "prize" item), standing on the ground.
  const prize = itemArt(me.look.design || me.design, 'prize'), bottom = prize ? Math.max(...prize.px.map(([, r]) => r)) : 0;
  sc.prize = prize && prize.px.map(([c, r, t]) => [c, r - bottom - 1, t]);
  // Inside the game only: what's past its ends isn't drawn.
  const inside = (px, ox) => px.filter(([c]) => { const u = dir * (c + ox); return u >= -BACK && u < AHEAD; });
  sc.draw = now => {
    const left = sc.x - (dir > 0 ? BACK : AHEAD - 1) * s;
    blit(groundPx(BACK + AHEAD, sc.roll * dir), left, sc.y, s, now, me.look);
    blit(inside(cloudPx(), dir * sc.cloud), sc.x + dir * sc.cloud * s, sc.y - 27 * s, s, now, me.look);
    for (const o of sc.things) {
      if (o.gone) continue;
      const ox = Math.round(dir * o.at);
      const px = o.type === 'ptero' ? pteroPx(now, -dir).map(([c, r, t]) => [c, r - BIRD, t])
        : o.type === 'prize' ? sc.prize : cactusPx(o.type, o.rise);
      blit(inside(px, ox), sc.x + ox * s, sc.y, s, now, me.look);
    }
  };
  props.add(sc);
  return sc;
}

// Text over the game, kept to it: its top middle `along` its pixels from its middle (+ ahead) and
// `up` above the ground; px(now) gives its pixels.
const caption = (me, sc, along, up, px) => overlay(me, () => ({ x: sc.x + along * me.s, y: sc.y - up * me.s }), px);

// ---------- the friend's part ----------
// The space bar over its head, up or pressed down.
function keyPx(down) {
  const rows = down ? ['.............', '.KKKKKKKKKKK.', 'KWWWWWWWWWWWK', 'KSSSSSSSSSSSK', '.KKKKKKKKKKK.']
    : ['.KKKKKKKKKKK.', 'KWWWWWWWWWWWK', 'KWWWWWWWWWWWK', 'KSSSSSSSSSSSK', '.KKKKKKKKKKK.'];
  return rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 6, r, KEY[ch]]])));
}
const headOf = C => (C.bbox ? C.bbox.t : C.y - 16 * C.s);
function spaceBar(C) {
  const key = { kind: 'spacebar', owner: C, down: false, alpha: 1 };
  key.drawFront = now => {
    blit(keyPx(key.down), C.x, headOf(C) - 8 * C.s, C.s, now, null);
  };
  props.add(key);
  return key;
}
// It presses space: a little bounce, an arm up, and the key goes down.
async function press(gC, key) {
  const C = gC.me;
  C.pose.armR = 'up';
  key.down = true;
  await animate(200, gC, t => { C.jump = 4 * 1.5 * C.s * t * (1 - t); });
  C.jump = 0;
  key.down = false;
  C.pose.armR = 'side';
}
// It cheers a jump: up with both arms, and a star.
async function cheer(gC) {
  const C = gC.me;
  Object.assign(C.pose, { armL: 'up', armR: 'up', eyes: 'closed' });
  fx.star(C.x + rand(-4, 4) * C.s, headOf(C) - 2 * C.s, 500);
  await animate(300, gC, t => { C.jump = 4 * 2.5 * C.s * t * (1 - t); });
  C.jump = 0;
  Object.assign(C.pose, { armL: 'side', armR: 'side', eyes: 'center' });
}

// ---------- the game ----------
// One game on `track`. friend: the friend's run token (mode 'press' or 'cheer'); crash: it misses the
// last cactus.
async function play(g, { ledge, dir }, { friend = null, mode = 'cheer', crash = false } = {}) {
  const me = g.me, p = me.pose, s = me.s, gC = friend, C = gC?.me;
  let sc = null, key = null, score = 0, flashTo = 0;
  const busy = new Set();                                  // the friend's moves under way
  const meanwhile = job => { if (!gC || !isCurrent(gC)) return; const j = job().catch(() => {}); busy.add(j); j.finally(() => busy.delete(j)); };
  const texts = [];
  setShape(me, 'side', 'side', dir);
  await wait(250, g);
  me.moving = true;                                        // it plays on its spot (its surface may move)
  let shift = 0;                                           // how far ducking moved it (its back end stays put)
  try {
    sc = scene(me, ledge, dir);
    await animate(300, g, t => { sc.alpha = t; });
    const hi = me.hiScore || 0;
    texts.push(caption(me, sc, dir * (AHEAD - 24), 36, now => {
      if (now < flashTo && Math.floor(now / 125) % 2) return [];
      return textPx((hi ? `HI ${scoreText(hi)}  ` : '') + scoreText(score));
    }));
    // The start screen: it blinks, and the friend (with one) says why and presses space.
    if (gC && mode === 'press') key = spaceBar(C);
    if (gC) {
      C.pose.eyes = dir > 0 ? 'right' : 'left';
      await say(gC, 'No internet', 1100).catch(() => {});
    }
    for (let k = 0; k < 2; k++) { p.blink = true; await wait(130, g); p.blink = false; await wait(260, g); }
    if (key) await press(gC, key).catch(() => {});
    // Run.
    const queue = lineUp(gC ? 5 : rand(3, 5.99) | 0, !!sc.prize);
    const t0 = clockNow();
    let last = t0, stride = 0, jumpAt = null, ducking = false, crashed = false, lastPassed = null;
    for (;;) {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!ledge.geom()) return;                           // its surface went away
      sc.roll += SPEED * dt;
      sc.cloud -= SPEED * 0.2 * dt;
      if (sc.cloud < -BACK - 6) sc.cloud = AHEAD + 6;
      const before = score;
      score += POINTS * dt;
      if (Math.floor(score / 100) > Math.floor(before / 100)) flashTo = now + 1000;   // every hundred, as in the game
      stride += SPEED * dt / STEP;
      while (queue.length && now - t0 >= queue[0].t) {
        const o = queue.shift();
        sc.things.push({ ...o, at: AHEAD - 6, rise: 0, w: o.type === 'ptero' || o.type === 'prize' ? 6 : cactusSize(o.type).w, last: !queue.length });
      }
      for (const o of sc.things) {
        if (o.gone) continue;
        o.at -= SPEED * (o.type === 'ptero' ? 1.15 : 1) * dt;
        o.rise = Math.min(1, o.rise + dt * 4);
        if (o.type === 'prize' && o.at <= 5) {             // it runs into the prize: a burst in its colors, and a heart
          o.gone = true;
          const colors = [...new Set(sc.prize.map(([, , tag]) => me.look.color(tag, 0, 0, now))), '#FFFFFF'];
          fx.burst(sc.x + dir * 6 * s, sc.y - 5 * s, s, colors, 18, 12, 30, 700);
          fx.heart(sc.x + dir * 4 * s, sc.y - 17 * s, s);
        } else if (o.type === 'ptero') {                   // under the pterodactyl
          if (!ducking && o.at - WING <= FRONT + 4 && o.at + WING > -FRONT) { ducking = true; shift += showLook(me, 'duck', { keepBack: true }); }
          if (ducking && o.at + WING < -FRONT - 3) { ducking = false; shift += showLook(me, null, { keepBack: true }); }
        } else if (o.type !== 'prize' && !o.jumped) {     // over a cactus, or into the last one
          if (o.last && crash) { if (o.at - o.w / 2 <= FRONT - 2) crashed = true; }
          else if (o.at <= LEAP_AT && jumpAt === null) {
            o.jumped = true; jumpAt = now;
            if (key) meanwhile(() => press(gC, key));
          }
        }
        if (!o.cheered && o.at + o.w / 2 < -FRONT) {
          o.cheered = true; lastPassed = now;
          if (gC && mode === 'cheer' && o.type !== 'prize') meanwhile(() => cheer(gC));
        }
      }
      if (crashed) break;
      // Its legs: the two running frames, or ducking's, or still in the air.
      if (jumpAt !== null) {
        const t = (now - jumpAt) / JUMP;
        if (t >= 1) { jumpAt = null; me.jump = 0; } else { me.jump = 4 * HIGH * s * t * (1 - t); p.variant = null; }
      }
      if (jumpAt === null) p.variant = ducking ? (Math.floor(stride * 0.7) % 2 ? 'duck2' : 'duck') : runLook(stride);
      me.x = sc.x + shift; me.y = sc.y;
      if (!queue.length && sc.things.every(o => o.gone || o.cheered) && lastPassed !== null && now - lastPassed > 700 && jumpAt === null) break;
    }
    me.hiScore = Math.max(hi, Math.floor(score));
    if (crashed) await gameOver(g, sc, texts, { gC, key });
    else {
      // It slows to a stop, back on the start screen, and blinks.
      p.variant = null; me.jump = 0;
      if (gC) meanwhile(async () => { await cheer(gC); for (let k = 0; k < 3; k++) fx.heart(C.x + rand(-4, 4) * C.s, headOf(C), C.s); });
      await wait(300, g);
      for (let k = 0; k < 2; k++) { p.blink = true; await wait(130, g); p.blink = false; await wait(300, g); }
    }
    await Promise.all(busy);
    await animate(400, g, t => { sc.alpha = 1 - t; for (const o of texts) o.alpha = 1 - t; if (key) key.alpha = 1 - t; });
  } finally {
    me.x -= shift;
    showLook(me, null);                                    // standing again at once, arms and all
    for (const o of [sc, key, ...texts]) if (o) props.delete(o);
    p.blink = false; me.jump = 0; me.moving = false;
    if (C) { C.jump = 0; Object.assign(C.pose, { armL: 'side', armR: 'side', eyes: 'center' }); }
  }
  setShape(me, 'normal', 'front');
  await wait(150, g);
}

// GAME OVER: it stops dead with its stare, the words and the restart arrow come up over the game.
// The friend (pressing) presses space again and the game resets; cheering, it's sad for a moment
// and sends a heart.
async function gameOver(g, sc, texts, { gC, key }) {
  const me = g.me, p = me.pose, s = me.s, dir = me.face;
  p.variant = 'dead'; me.jump = 0;
  const mid = dir * (AHEAD - BACK) / 2 + dir * 6;
  await wait(250, g);
  texts.push(caption(me, sc, mid, 29, () => textPx('GAME OVER', { gap: 2 })));
  const button = caption(me, sc, mid, 21, () => RESTART);
  texts.push(button);
  await wait(1400, g);
  if (gC && isCurrent(gC)) {
    if (key) { await press(gC, key).catch(() => {}); }
    else {
      gC.me.pose.eyes = 'down';
      await wait(500, g);
      gC.me.pose.eyes = dir > 0 ? 'right' : 'left';
      fx.heart(gC.me.x, headOf(gC.me), gC.me.s);
    }
  } else {
    // The restart arrow, clicked.
    for (let k = 0; k < 2; k++) { button.alpha = 0.3; await wait(120, g); button.alpha = 1; await wait(120, g); }
  }
  p.variant = null;
  p.blink = true; await wait(130, g); p.blink = false;
  await wait(250, g);
}

// Two low hops, then it leans forward to see where the cactus went.
async function lowHops(g) {
  const me = g.me, p = me.pose;
  const { target, rot, rotAround, jump } = me, { eyes } = p;
  setShape(me, 'side', 'side');
  try {
    await wait(600, g);
    for (const height of [3, 5]) {
      await animate(1500, g, t => { me.jump = height * me.s * Math.sin(Math.PI * t) ** 2; });
      me.jump = 0;
      await wait(900, g);
    }
    me.rotAround = 'center';
    p.eyes = 'down';
    await animate(3000, g, t => {
      me.rot = me.face * 0.24 * Math.sin(Math.PI * t);
      me.jump = groundLift(me, me.rot) * me.s;
    });
    me.target = target;
    await wait(400, g);
  } finally {
    Object.assign(me, { target, rot, rotAround, jump });
    p.eyes = eyes;
  }
}

export default {
  label: 'Dino game',
  size: 'small',
  needs: { floor: Math.ceil((AHEAD + 10) / 0.6) },
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!may(g, 'big')) return lowHops(g);
    const base = me.anchor && baseOf(me.anchor);
    // With a friend about now and then (asked to, by Show me, it always tries): the nearest one.
    const due = !me.idle || clockNow() - (me.dinoGameAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = !due || g.together || !base || !trackFor(me, base, true) ? []
      : cast.filter(o => free(me, o) && !APART.includes(o.design.id) && fits(o, base))
        .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
    if (friends.some(o => roomToPlay(me, o, trackFor(me, base, true)) && hooks.playWith?.(me, [o], ([gD, gC]) => together(gD, gC)))) {
      me.dinoGameAt = clockNow();
      return;                                              // the game takes over from here
    }
    await game(g);
  },
};

// A game on its own (crash: it misses the last cactus); with no room for one, a jump on the spot.
export async function game(g, { crash = chance(1 / 3) } = {}) {
  const me = g.me, track = trackFor(me, me.anchor && baseOf(me.anchor));
  if (!track) { await spriteJump(g, { x: me.x, y: me.y }, { over: 12 }); return; }
  await play(g, track, { crash });
}

function roomToPlay(D, C, track) {
  const s = D.s, spot = D.x - track.dir * FRIEND * s;
  return canMakeRoom([D, C, { x: spot, y: D.y }, { x: D.x + track.dir * AHEAD / 2 * s, y: D.y }, { x: D.x + track.dir * AHEAD * s, y: D.y }], 14 * s);
}

// The game with a friend: it comes and stands behind Dino, and they play (mode: the friend
// 'press'es space for it or 'cheer's it on).
export async function together(gD, gC, { mode = chance(0.6) ? 'press' : 'cheer', crash = chance(0.4) } = {}) {
  const D = gD.me, C = gC.me, s = D.s;
  standHere(D); standHere(C);
  const base = D.anchor && baseOf(D.anchor), track = trackFor(D, base, true);
  if (!track || !fits(C, base)) return;
  const spot = D.x - track.dir * FRIEND * s;
  if (hooks.makeRoom?.([D, C, { x: spot, y: D.y }, { x: D.x + track.dir * AHEAD / 2 * s, y: D.y }, { x: D.x + track.dir * AHEAD * s, y: D.y }], 14 * s) === false) return;
  D.pose.eyes = 'center';
  await travelTo(at(base, spot), gC);
  if (!C.anchor || baseOf(C.anchor).id !== base.id) return;    // it couldn't get there
  setShape(C, 'normal', 'front');
  await play(gD, track, { friend: gC, mode, crash });
}
