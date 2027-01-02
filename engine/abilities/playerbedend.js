// What becomes of whoever is beaten in a duel with beds (playerbedfight.js): a bed at the blow gets it one trip home. Then how a bed goes,
// and how all of it ends. Not an ability itself.

import { blendHex } from '../color.js';
import { clockNow } from '../clock.js';
import { Cancelled, clamp, env, isCurrent, lerp, rand, stoppable, wait, animate, tick, easeOut } from '../core.js';
import { resetPose, setShape, snapShape } from '../companion.js';
import { BANG } from '../props.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ownColor } from './playerblocks.js';
import { BLOCK } from './playercover.js';
import { CHIPS, drawBedBreaks, toolOf } from './playerbaseparts.js';
import { TAU, getsUp, hold, inHand, paint, press, sits, smooth } from './playersewing.js';
import { FALLS as FLIES, READY, SPEED } from './playerbedfeet.js';
import { dust } from './playerbox.js';

const DOWN = ['#FFFFFF', '#E9E4DA'], BREAKS = 650, ALL = 4500, GOLD = ['#FFE680', '#FFC93C', '#FFF6CF', '#FFFFFF'];
const CHEER = 1080, ROW = 105, KEEPS = 4300;  // ms with both covers, between rows and until the last bed goes
const FALLS = 380, FORMS = 330;  // ms to tip and burst, and to form above the roof and land

export function makeEnds(F) {
  const { D, ground, feet, bedAt, stands, tell } = F, light = (q, n) => ownColor(q.me, n % 2 ? 'bright' : 'main', n);

  // ---------- beaten, and back ----------
  // The duel has put its usual light on a hit. For these two it is red.
  function flashes(q, now) {
    const blow = q.f.seen;
    if (!blow?.connected) return;
    if (q.flashed === blow) {
      // The ordinary tumble lights the loser a second time when the
      // turn starts. Keep the red flash running from the actual impact.
      if (q.state === 'down' && q.f.down) q.me.tint = q.flash;
      return;
    }
    q.flashed = blow;
    const ms = q.state === 'up' ? 240 : FALLS, red = '#FF3928';
    q.me.tint = q.flash = c => {
      const t = clamp(2 * (1 - (clockNow() - now) / ms), 0, 1);
      return !t ? c : c[0] === '#' ? blendHex(c.slice(0, 7), red, 0.72 * t) : t > 0.4 ? red : c;
    };
  }
  // Gone, in all its colors.
  function pops({ me }) {
    const s = me.s, y = me.y - me.jump - 7 * s;
    for (let i = 0; i < 24; i++) {
      const a = (i + rand(-0.2, 0.2)) / 24 * TAU, far = i % 2 ? 1 : 0.6, v = rand(8, 12) * far * s;
      fx.emit({ kind: 'square', x: me.x + Math.cos(a) * 4 * far * s, y: y + Math.sin(a) * 6 * far * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2 * s, g: 16 * s,
        life: rand(380, 560), size: rand(1.2, 2.1), color: ownColor(me, ['main', 'second', 'bright'][i % 3], i), shrink: true, fade: 1 });
    }
    for (const way of [-1, 1]) fx.star(me.x + way * 6 * s, y - 5 * s, 420);
  }
  // It flies off from the blow and is gone, a small light goes over to its bed, and it comes down onto the cover.
  async function comesBack(g, q) {
    const { me, b } = q, s = me.s, t0 = q.since, all = F.late(t0) ? F.RULES.back[1] : F.RULES.back[0];
    me.pose.eyes = 'closed'; me.pose.armL = 'up';
    b.turns = null; b.flung = false;
    me.rotAround = 'center';
    const away = Math.sign(b.vx || me.x - q.foe.me.x) || -q.dir;
    // Below the window the fall itself was the wind-up. Burst right
    // there and let the light have the rest of the trip home.
    while (b.on && clockNow() - t0 < FALLS) {
      await tick(g);
      me.rot = away * 1.48 * easeOut(clamp((clockNow() - t0 - 35) / 300, 0, 1));
    }
    pops(q);
    const from = { x: me.x, y: me.y - me.jump - 7 * s };
    b.on = false;
    resetPose(me);
    Object.assign(me, { alpha: 0, jump: 0, tint: null });
    feet.grabs(q, 'sword');
    const spark = { ...from }, to = top(q);
    let last = clockNow();
    // Ease the destination itself along when a step vanishes under the
    // light. The arc from the fighter to that destination keeps its pace.
    function follows() {
      const now = clockNow(), goal = top(q), dx = goal.x - to.x, dy = goal.y - to.y;
      const distance = Math.hypot(dx, dy);
      const k = distance ? Math.min(1, (now - last) * 0.19 * s / distance) : 1;
      last = now;
      to.x += k * dx; to.y += k * dy;
      return k === 1;
    }
    const it = { kind: 'light', owner: null, x: from.x, y: from.y, drawFront() {
      paint(spark.x, spark.y, Math.PI / 4, s, box => { box(-2, -2, 4, 4, light(q, 0)); box(-1.1, -1.1, 2.2, 2.2, '#FFFFFF'); });
      fx.emit({ kind: 'square', x: spark.x + rand(-1, 1) * s, y: spark.y + rand(-1, 1) * s, vy: 3 * s, life: rand(200, 360), size: rand(0.8, 1.4), color: light(q, Math.floor(rand(0, 2))), shrink: true, fade: 1 });
    } };
    props.add(it);
    try {
      await wait(80, g);
      const left = all - (clockNow() - t0) - FORMS, hover = clamp(left - 850, 0, 550);
      const long = Math.max(120, left - hover);
      await animate(long, g, t => { const e = smooth(t); follows(); spark.x = it.x = lerp(from.x, to.x, e); spark.y = it.y = lerp(from.y, to.y, e * e) - 4 * 9 * env.S * e * (1 - e); });
      // Gather above the roof before taking shape. Follow a moving
      // window and any blocks the miner takes out from underneath.
      for (const t = clockNow();;) {
        const settled = follows(), elapsed = clockNow() - t;
        spark.x = it.x = to.x;
        spark.y = it.y = to.y - (elapsed < hover ? 2 * s * Math.sin(Math.PI * elapsed / hover) : 0);
        if (elapsed >= hover && (settled || elapsed >= hover + 180)) break;
        await tick(g);
      }
    } finally { props.delete(it); }
    const here = () => Object.assign(b, { on: true, vx: 0, vy: 0, go: 0, air: false, off: false, stun: 0, still: 0 });
    // Above the top of it, on the side it goes off from; a little to the side where the other one is up there.
    const { x, l, r, ledge } = top(q);
    ground.puts(me, x, { ledge });
    Object.assign(me, { alpha: 0.2, jump: 8 * s });
    setShape(me, 'side', 'side', q.dir); snapShape(me);
    feet.aims(q, ...READY);
    fx.burst(me.x, me.y - 14 * s, s, [light(q, 0), light(q, 1), '#FFFFFF'], 14, 11, 20, 420);
    me.pose.eyes = 'closed';
    // (Who else is in that place is pushed aside.)
    const o = q.foe, aside = () => { const dx = o.me.x - me.x; if (o.b.on && !o.b.air && o.me.alpha === 1 && Math.abs(dx) < 10 * s && Math.abs(ground.feet(o.me) - ground.feet(me)) < 9 * s) o.b.vx = (Math.sign(dx) || q.dir) * 66; };
    await animate(FORMS, g, t => {
      q.forming = 1 - t;
      me.alpha = Math.min(1, 0.2 + 3.5 * t);
      if (me.anchor) me.jump = 8 * s * (1 - t * t);
      aside();
      if (t > 0.6) me.pose.eyes = 'center';
      if (Math.random() < 0.35) fx.emit({ kind: 'square', x: rand(l, r), y: me.y - me.jump, vy: -rand(8, 20) * s, life: 300, size: 1, color: light(q, Math.floor(rand(0, 2))), shrink: true, fade: 1 }); });
    q.forming = me.jump = 0;
    here();
    F.isBack(q);
  }
  // All is decided while it is away: there it stays, and at the end it is down in front of its cover, in one piece (popBack in engine/fights.js).
  function staysAway(q) {
    const { me, b } = q;
    if (me.alpha >= 0.5 && !me.sink) pops(q);
    feet.upright(q);
    b.on = false;
    resetPose(me);
    setShape(me, 'side', 'side', q.dir); snapShape(me);
    ground.puts(me, bedAt(q) + q.dir * (F.half + 9) * q.s, { ledge: F.base });
    Object.assign(me, { alpha: 0, sink: 0, jump: 0, rot: 0, rotAround: 'feet', tint: null });
  }
  function top(q) {
    // (And on the far side of it where the other one comes flying up there.)
    const o = q.foe.me, off = o.x - bedAt(q);
    const near = ground.feet(o) > 9 * q.s && Math.abs(off) < 14 * q.s;
    const side = F.kit.blastRider === q.foe ? -q.dir * 7 : F.kit.rider === q.foe ? -q.dir * 6 : near ? -(Math.sign(off) || q.dir) * 7 : q.dir * 4.5;
    // Try the other shoulder of the roof before the lower steps. A
    // narrow shaft may push the landing point back towards the miner.
    const { s, me } = q, away = -(Math.sign(off) || q.dir);
    let best, space = -1;
    for (const dx of [side, away * 7, away * 14, -away * 14, away * 23, -away * 23]) {
      const at = bedAt(q) + dx * s, { high, ledge } = ground.top(at), room = ground.free(me, ledge, at);
      const x = room ? clamp(at, room.lo, room.hi) : at;
      const gap = Math.abs(x - o.x);
      const safe = !q.foe.b.on || gap >= 11 * s || high - ground.feet(o) >= 17 * s;
      if (safe || gap > space) {
        best = { x, ledge, l: x - 4 * s, r: x + 4 * s, y: (F.base.geom()?.y ?? me.y) - high - 14 * s };
        if (safe) return best;
        space = gap;
      }
    }
    return best;
  }

  // ---------- a bed goes ----------
  // by: whose blow that was. For half a moment everything holds its breath: it bursts, and a light in its color goes along all they stand on.
  function breaks(o, by) {
    const now = clockNow(), s = o.s, at = () => ({ x: bedAt(o), y: F.base.geom()?.y ?? 0 });
    if (!F.counts() || !o.cover.breaks(now)) return;
    const pause = o.state === 'up' && !F.decided();
    tell('broken', o, { away: o.state === 'out', pause: pause ? F.RULES.breath : 0, by: by?.me.design.id, way: F.war?.on === o ? o.cover.route(o.dir, F.war.c).map(b => b.went) : [] });
    F.lost = o;
    F.breath = now + (pause ? F.RULES.breath : 0);
    if (pause) D.support.mark(o.me, BANG);
    // (With a bed of its own it takes that easy. Without one there is no time for it.)
    if (by && stands(by)) by.ready = by.next = F.breath + F.RULES.hands;
    // (And whoever it belonged to has nothing to keep any more: all or nothing, at once.)
    Object.assign(o, { next: 0, ready: 0, allIn: F.breath + ALL });
    D.hits++;
    if (pause) for (const q of F.pair) {
      if (q.b.on) q.b.still = F.breath;
      if (q.f.act && q.state === 'up') q.f.act.cut = true;
    }
    F.lookAt(at().x, at().y - 8 * s, 1500);
    for (let i = 0; i < 26; i++) { const a = -rand(0.06, 0.94) * Math.PI, v = rand(40, 85) * s, { x, y } = at(); fx.emit({ kind: 'square', x, y: y - 4 * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 38 * s, g: 95 * s, life: rand(700, 1400), size: rand(0.9, 1.7), color: i % 3 ? DOWN[i % 2] : o.cloth, wobble: true, fade: 1 }); }
    const bright = blendHex(o.cloth, '#FFFFFF', 0.5);
    const it = { kind: 'bedbreaks', owner: null, me: o.me, ledge: F.base, dx: o.at, x: at().x, y: at().y, drawFront(t1) {
      const t = (t1 - now) / BREAKS, q = F.base.geom();
      if (t >= 1 || !q) { props.delete(it); return; }
      const { x, y } = at(), { ctx } = env, far = (q.x2 - q.x1) * easeOut(Math.min(1, t * 1.6)), l = Math.max(q.x1, x - far), r = Math.min(q.x2, x + far);
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.85; ctx.fillStyle = o.cloth; ctx.fillRect(l, y - 1.5 * s, r - l, 1.5 * s);
      // Light over it, lower and fainter towards its ends (and light in color: over a dark bed's own it would be a gray box).
      ctx.globalAlpha = (1 - t) * 0.1; ctx.fillStyle = bright;
      for (let i = 1; i <= 4; i++) { const w = far * 0.11 * i, l1 = Math.max(l, x - w), high = (10.5 - 1.5 * i) * s; ctx.fillRect(l1, y - 1.5 * s - high, Math.min(r, x + w) - l1, high); }
      ctx.restore();
      drawBedBreaks(o.me, x, y, s, { dir: o.dir, cloth: o.cloth, t });
    } };
    props.add(it);
  }
  // Whoever it belongs to: its hands to its head, its eyes wide. The one that hit it throws a fist up.
  async function holdsBreath(g, q) {
    const { me } = q, mine = !stands(q) && q.cover && clockNow() < F.breath && F.lost === q;
    if (mine) { setShape(me, 'normal', 'front'); q.held.shown = false; Object.assign(me.pose, { armL: 2.75, armR: 2.75, eyes: 'wide' }); } else Object.assign(me.pose, { eyes: 'wide', armL: 'up' });
    try { while (clockNow() < F.breath) { if (mine) me.pose.armR = me.pose.armL = 2.75 + 0.12 * Math.sin(clockNow() / 45); await tick(g); } } finally { q.held.shown = true; feet.aims(q, ...READY); Object.assign(me.pose, { armL: 'side', eyes: 'center' }); }
  }

  // ---------- it is over ----------
  // (The covers go then, and nobody is up there any more when they do.)
  const under = me => F.pair.reduce((a, c) => (Math.abs(bedAt(c) - me.x) < Math.abs(bedAt(a) - me.x) ? c : a));
  // The last blow, up on a cover: off that it goes, over and over, down to the ground in front of it, and there it sits. (On the ground that is the duel's,
  // from the moment it is down there: until then its own feet move it, and both of them at once would send it up and up.)
  async function tumbles(g, q) {
    const { me, b, f } = q, high = ground.feet(me) / env.S;
    if (!b.on) return;
    if (high < 5) {
      b.vy = Math.min(b.vy, 0);
      await feet.lands(g, q);
      if (ground.feet(me) < env.S) { b.on = false; return; }
    }
    resetPose(me);
    Object.assign(me.pose, { eyes: 'closed', armL: 'up', armR: 'up' });
    // (As far as it takes to come down on the ground: past all that is built there, and past the other one.)
    const S = env.S, half = 5 * me.s, secs = (vy, from) => (vy + Math.sqrt(vy * vy + 2 * FLIES * from)) / FLIES;
    const bare = x => !ground.top(x - half).high && !ground.top(x + half).high && Math.abs(q.foe.me.x - x) > 11 * me.s;
    const far = (way, up) => [70, 80, 90, 100, 110, 120, 130, 60, 50, 40].find(v => { const x = me.x + way * v * secs(95, up) * S; return bare(x) && bare(x + way * 7 * S); }) ?? 70;
    // (A big one with a turn, and a small one. Another big one only where it still is up on something then.)
    let way = under(me).dir;
    for (let k = 0; k < 4; k++) {
      const up = ground.feet(me) / S, big = !k || up > 1, vy = big ? 95 : 45, turns = k ? 0 : 1;
      // The short bounce continues the flight even across the centre.
      // Only a landing on another stack can turn it round.
      if (k && big) way = under(me).dir;
      if (k > 1 && !big) break;
      feet.thrown(q, way * (big ? far(way, up) : 32), vy, turns ? 60 : 0);
      const long = 1000 * secs(vy, up), t0 = b.still;
      Object.assign(b, { rolls: true, up: true, stun: t0 + long + 60 });
      if (turns) me.rotAround = 'center';
      try { while (b.on && b.air && clockNow() - t0 < 2500) { me.rot = way * turns * TAU * clamp((clockNow() - t0) / long, 0, 1); await tick(g); } } finally { Object.assign(me, { rot: 0, rotAround: 'feet' }); b.rolls = false; }
      dust(me, () => me, 0, 3);
    }
    f.thrown = true; b.on = false;
  }
  // Whoever has won up on one gets down from it.
  async function comesOff(g, q) {
    const { me, b } = q, c = under(me);
    if (!b.on || ground.feet(me) < env.S) return;
    await feet.runs(g, q, () => bedAt(c) + c.dir * (F.half + 9) * c.s, { ms: 1200, until: () => !b.air && ground.feet(me) < env.S });
    await feet.lands(g, q);
  }
  // Keep both covers behind the first cheer. Take the rows from the
  // roof down, keeping the winning bed for the jump.
  function packs(q, keeps) {
    const { cover, me } = q, t0 = clockNow(), rest = cover.blocks.filter(b => b.there).sort((a, b) => b.up - a.up), s = q.s;
    const start = t0 + (D.settled.winner ? CHEER : 0);
    let bed = null;
    const it = { kind: 'packs', owner: null, x: bedAt(q), y: F.base.geom()?.y ?? 0, drawFront(now) {
      const o = F.base.geom();
      if (!o || !isCurrent(D.raw.get(me))) { it.ends(); return; }
      while (rest.length && now >= start + (cover.room - rest[0].up) * ROW) {
        const b = rest.shift(), x = o.x1 + q.at + (b.at - 0.5) * BLOCK * s, y = o.y - (b.up + 0.5) * BLOCK * s, dx = me.x - x, dy = me.y - 8 * s - y;
        Object.assign(b, { there: false, since: -Infinity });              // (as if it had never been there: no hole)
        if (b.near >= 0) for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y: y + rand(-3, 3) * s, vx: dx * 2.2 + rand(-6, 6) * s, vy: dy * 2.2 - rand(4, 18) * s, g: 24 * s, life: rand(260, 430), size: rand(1.2, 2.2), color: b.of === 'wool' ? q.cloth : CHIPS[b.of][i % 2], shrink: true, fade: 1 });
      }
      if (rest.length) return;
      if (keeps && !it.free && now - t0 < KEEPS) return;
      bed ??= now;
      if (now - bed > 160) it.ends();
    }, shrinks: () => (bed === null ? 1 : Math.max(0, 1 - (clockNow() - bed) / 160)), ends() { props.delete(it); cover.leaves(); } };
    q.packs = it;
    props.add(it);
  }
  // Along the ground, now that all of it is over: to x() on screen, or as far as the other one lets it.
  async function walks(g, x, fast = 1.1) {
    const { me } = g;
    let last = clockNow(), seen = { x: me.x, t: last };
    for (const t0 = last; clockNow() - t0 < 2500;) {
      const d = x() - me.x;
      if (Math.abs(d) < 1.5 * env.S) break;
      D.support.face(me, { x: x() });
      await tick(g);
      const now = clockNow(), way = Math.sign(d);
      if (now - seen.t > 100) { if ((me.x - seen.x) * way < 2 * env.S) break; seen = { x: me.x, t: now }; }
      const did = D.support.step(D, me, way * Math.min(Math.abs(d), SPEED * fast * env.S * Math.min(0.05, (now - last) / 1000)));
      last = now;
      me.rot = 0.07 * way;
      if (!did) break;
    }
    me.rot = 0; me.pose.legs = 'stand';
  }
  const hop = (g, x, up, ms, over) => { const { me } = g, x0 = me.x, j0 = me.jump; return animate(ms, g, t => { D.support.step(D, me, lerp(x0, x(), t) - me.x); me.jump = lerp(j0, up, t) + 4 * over * me.s * t * (1 - t); me.pose.legs = 'spread'; }); };
  // Its bed still stands: on it, and up and down.
  async function jumpsOnIt(g, q) {
    const { me, s } = q, x = () => bedAt(q), top = 5 * s, o = q.foe.me, way = Math.sign(x() - me.x);
    // (Over the other one, where that sits in the way.)
    const over = (o.x - me.x) * way > 0 && (x() - o.x) * way > 0;
    await walks(g, () => (over ? o.x - way * 14 * s : x() - way * 15 * s), 1.9);
    setShape(me, 'normal', 'front');
    await hop(g, x, top, Math.max(300, Math.min(620, Math.abs(x() - me.x) / s * 12)), over ? 17 : 7);
    for (let k = 0; k < 2; k++) {
      Object.assign(me.pose, { eyes: 'closed', armL: 'up', armR: 'up', legs: 'stand' });
      press(me, 2); await wait(55, g); snapNormal(me);
      fx.burst(me.x, me.y - 24 * s, s, GOLD, 8, 11, 26, 650);
      fx.star(me.x + rand(-9, 9) * s, me.y - rand(22, 29) * s, 480);
      await hop(g, x, top, 215, 6);
    }
    Object.assign(me.pose, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' });
    q.met = true;
    await thanks(g, q);
    await hop(g, () => x() + q.dir * 14 * s, 0, 195, 4);
    me.jump = 0; me.pose.legs = 'stand';
  }
  const snapNormal = me => { setShape(me, 'normal', me.view, me.face); if (me.view === 'side') setShape(me, 'side', 'side', me.face); snapShape(me); };
  // Down and up again, quickly, a few times: what they say to each other when it was a good one.
  async function thanks(g, q) {
    const { me } = q;
    D.support.face(me, q.foe.me);
    for (let k = 0; k < 3; k++) { press(me, 3); await wait(75, g); snapNormal(me); await wait(75, g); }
  }
  // One last life was enough. A small burst beside each leap, in
  // the two colors of the light that brought the winner back.
  async function celebrates(g, q) {
    const { me, s } = q, sword = inHand(g, toolOf(me, 'sword'));
    sword.size = 1;
    try {
      for (const side of [-1, 1]) {
        press(me, 2);
        hold(me, sword, 1.8, 0.6);
        await wait(65, g);
        snapNormal(me);
        Object.assign(me.pose, { eyes: 'closed', armL: 'up', legs: 'spread' });
        hold(me, sword, 2.8, 0.2);
        let lit = false;
        await animate(370, g, t => {
          me.jump = 4 * (side < 0 ? 11 : 14) * s * t * (1 - t);
          if (lit || t < 0.36) return;
          lit = true;
          const x = me.x + side * 16 * s, y = me.y - me.jump - 17 * s;
          for (let i = 0; i < 10; i++) {
            const a = i * TAU / 10 + side * 0.2;
            for (const v of [13, 24]) fx.emit({ kind: 'square', x, y, vx: Math.cos(a) * v * s, vy: Math.sin(a) * v * s, g: 19 * s, life: 440, size: v / 15, color: light(q, i), shrink: true, fade: 1 });
          }
          fx.star(x, y, 250);
        });
        me.pose.legs = 'stand';
      }
    } finally {
      props.delete(sword);
      me.jump = 0;
      Object.assign(me.pose, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' });
    }
  }

  // What each of them does when it is decided. The one that was beaten sits there until the other one comes.
  async function joy(g) {
    const q = F.of(g.me), { me } = q, o = q.foe, { result } = D, won = result.winner === me, there = () => isCurrent(D.raw.get(o.me));
    q.met = false;
    if (!won && result.winner && q.state === 'down') {
      sits(me); me.pose.eyes = 'closed';
      let star = 0;
      const t0 = clockNow();
      await animate(4000, stoppable(g, () => o.met || !there()), t => { if (t * 4000 > star * 85) { const a = star++ * 1.1; fx.star(me.x + Math.cos(a) * 6 * me.s, me.y - 17 * me.s + Math.sin(a) * 1.5 * me.s, 250); } }).catch(e => { if (!(e instanceof Cancelled)) throw e; });
      await tick(g);
      getsUp(me);
      if (!there()) return;
      q.met = true;
      await wait(120, g);
      await thanks(g, q);
      return;
    }
    if (won) {
      setShape(me, 'normal', 'front');
      // Both fists go up, then one pumps twice while the loser sits.
      await animate(CHEER, g, t => {
        me.pose.eyes = t > 0.14 ? 'closed' : 'wide';
        me.pose.armL = 2.95 * easeOut(Math.min(1, t * 6));
        me.pose.armR = me.pose.armL - 0.85 * Math.max(0, Math.sin((t - 0.22) * 5 * Math.PI));
        press(me, t < 0.12 ? 2 : 0);
      });
      Object.assign(me.pose, { eyes: 'center', armL: 'side', armR: 'side' });
    }
    if (won && stands(q)) {
      try {
        if (Math.abs(me.x - bedAt(q)) < (F.half + 12) * q.s) await wait(ROW * 2, g);
        await jumpsOnIt(g, q);
      } finally { if (q.packs) q.packs.free = true; }
      return;
    }
    if (won) await celebrates(g, q);
    else if (!result.winner) await walks(g, () => (bedAt(q) + bedAt(o)) / 2 - q.dir * 8 * env.S, 1.5);
    if (!there()) return;
    q.met = true;
    if (!won) await wait(140, g);
    await thanks(g, q);
  }

  return { flashes, comesBack, staysAway, tumbles, comesOff, pops, breaks, holdsBreath, packs, joy };
}
