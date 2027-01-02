// A falling star (Dino)! How lovely. It hops for joy. Then it remembers something that runs in the family, and here comes
// another one, and that one comes this way. It gets brighter and brighter, there is nowhere to hide, and Dino makes itself as
// small as a T-Rex can. Then: plink. It is as large as a pea. Dino opens one eye, looks up, looks round, and has a sniff at it.
// It is nice and warm. Nobody saw any of that, and Dino keeps it.

import { env, wait, animate, lerp, rand, clamp, easeOut, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, handPoint } from '../companion.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import { standHere } from '../acts.js';
import { blit, sprite } from '../pixels.js';
import { spoken } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { roomierSide } from './endsof.js';
import { sceneRoom } from './sceneroom.js';
import { asLongAs, footing } from './footing.js';
import { keptSquares } from './keptsquares.js';
import { glowProp } from './headglow.js';
import { showLook, runLook } from './runner.js';

const HIGH = 36;                 // so high up they come from (its pixels)
const LANDS = 15;                // where it comes down, from its middle
const SHINES = 12;               // so far to each side of there the ground is lit
const NEEDS = { ahead: LANDS + SHINES + 1, behind: 11, high: HIGH + 4 };
const NOSE = 9.5;                // the tip of its nose as it lies there

const GOLD = ['#FFF6D0', '#FFE08A', '#FFC24A'], DOTS = GOLD.map(color => [[0, 0, color]]);
const STAR = [[0, 0, '#FFFFFF'], [-1, 0, GOLD[1]], [1, 0, GOLD[1]], [0, -1, GOLD[1]], [0, 1, GOLD[1]]];
const FIRE = { core: '#FFF6D0', mid: '#FFC94F', rim: '#FF8A3D', tail: ['#FFB347', '#FF8A3D', '#E8603A'] };
const PEA = [['#B98567', 0, 0], ['#8A5A44', 1, 0], ['#8A5A44', 0, 1], ['#5E3B2E', 1, 1]];
// What it remembers: one of its own, and something large on its way.
const MEMORY = sprite(`
..eeeeeeeeeeeee..
.ewwwwwwwwwwwwwe.
ewwwwwwwwwwwooowe
ewwwwwwwwwwoOOOoe
ewwwwwwwwwroOYOoe
ewwwwGGwwrwoOOOoe
ewwwwGGGwwwrooowe
ewGwGGwwwwrwwwwwe
ewGGGGwwwwwwwwwwe
ewwGwGwwwwwwwwwwe
.ewwwwwwwwwwwwwe.
..eewweeeeeeeee..
....ewe..........
.....e...........`, { e: '#CFC8D8', w: '#FFFFFF', G: '#8C8C8C', o: '#FF8A3D', O: '#FFC94F', Y: '#FFF6D0', r: '#FFC7A0' }, -4, -13);

// Where it comes down, if there is room for all of it: where Dino looks anyway.
const place = me => sceneRoom(me, NEEDS, roomierSide(me, me.face));

// What is in the sky and what comes of it, from where Dino stood when it began (at), at x, y (its pixels, up is less): the star
// that only goes by, the fire, the light of it on the ground, and the pea.
function skyOf(me, at, dir) {
  const [tails, balls, peas] = Array.from({ length: 3 }, keptSquares);
  const S = { kind: 'littlemeteor', owner: me, star: null, fire: null, light: 0, pea: null, word: null, memory: 0, draw() {
    if (S.light <= 0) return;
    const { x, y } = at(), s = me.s, ctx = env.ctx, before = ctx.globalAlpha, wide = Math.round(lerp(4, SHINES, S.light));
    ctx.fillStyle = FIRE.mid;
    for (let c = -wide; c <= wide; c++) {
      const X = Math.round(x + (dir * LANDS + c) * s);
      ctx.globalAlpha = before * 0.7 * S.light * (1 - (Math.abs(c) / (wide + 1)) ** 2);
      ctx.fillRect(X, Math.round(y - s), s, s);
    }
    ctx.globalAlpha = before;
  }, drawFront(now) {
    const { x, y } = at(), s = me.s, ctx = env.ctx, before = ctx.globalAlpha, dot = (px, X, Y, alpha = 1, size = s) => { ctx.globalAlpha = before * alpha; blit(px, x + X * s, y + Y * s, size, now, null); ctx.globalAlpha = before; };
    const one = S.star;
    if (one) {
      for (let k = 10; k > 0; k--) dot(DOTS[Math.min(2, k >> 2)], one.x - dir * k, one.y - k * 0.5, one.alpha * (1 - k / 11));
      dot(STAR, one.x, one.y, one.alpha);
    }
    const f = S.fire;
    if (f) {
      const tenths = Math.round(f.r * 10), r = tenths / 10;
      for (let k = Math.round(5 + r * 3); k > 0; k--) {
        const w = Math.max(0, Math.round(r * (1 - k / (7 + r * 3)))), hot = Math.min(2, Math.floor(k / (2 + r)));
        dot(tails(w * 3 + hot, () => Array.from({ length: 2 * w + 1 }, (_, c) => [c - w, 0, FIRE.tail[hot]])), f.x + dir * k * 0.28 + 0.5 * Math.sin(k * 0.9 - now / 130), f.y - k, 0.85 * (1 - k / (8 + r * 3)));
      }
      dot(balls(tenths, () => {
        const n = Math.ceil(r), px = [];
        for (let b = -n; b <= n; b++) for (let c = -n; c <= n; c++) { const d = Math.hypot(b, c); if (d <= r + 0.3) px.push([c, b, d < r * 0.4 ? FIRE.core : d < r * 0.78 ? FIRE.mid : FIRE.rim]); }
        return px;
      }), f.x, f.y);
    }
    if (S.pea) {
      const { held } = S.pea, q = held ? held() : { x: x + S.pea.x * s, y: y + S.pea.y * s }, warm = Math.round(S.pea.warm * 20), up = held ? 1 : 2;
      blit(peas(warm * 3 + up, () => PEA.map(([color, c, b]) => [c - 1, b - up, blendHex(color, FIRE.mid, 0.85 * warm / 20)])), q.x, q.y, s, now, null);
    }
    if (S.memory > 0) { ctx.globalAlpha = before * S.memory; blit(MEMORY, me.x + dir * 3 * s, me.y - (me.shape.bh + me.shape.leg + 1) * s, s, now, null); ctx.globalAlpha = before; }
    if (S.word) { const text = spoken('Plink').toUpperCase(), u = Math.max(1, Math.round(s * 0.6)); ctx.globalAlpha = before * S.word.alpha; drawText(ctx, text, Math.round(x + dir * (LANDS + 1) * s - textWidth(text) * u / 2), Math.round(y - S.word.up * s), u, '#8A6A56'); ctx.globalAlpha = before; }
  } };
  props.add(S);
  return S;
}

export default {
  label: 'Little meteor',
  size: 'medium',
  room: me => !!place(me),
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const spot = place(me);
    if (!spot) return;
    [g] = asLongAs([g], spot.holds);
    const dir = spot.side, feet = footing(me), S = skyOf(me, feet.at, dir), tint = me.tint;
    const glow = glowProp(me, { power: 0, r: 0, pulse: 0.05, colors: [FIRE.mid, FIRE.rim], at: () => { const q = feet.at(), f = S.fire ?? { x: dir * LANDS, y: -2 }; return S.pea?.held ? S.pea.held() : S.pea ? { x: q.x + S.pea.x * s, y: q.y + S.pea.y * s } : { x: q.x + f.x * s, y: q.y + f.y * s }; } });
    const faces = async (d, ms) => { setShape(me, 'side', 'side', d); await wait(ms, g); };
    const nods = (to, ms) => { const from = me.rot; return animate(ms, g, t => { me.rot = lerp(from, -me.face * to, easeInOut(t)); }); };
    me.rotAround = 'feet';
    try {
      await faces(dir, 300);
      // Oh!
      S.star = { x: 0, y: 2 - HIGH, alpha: 0 };
      let next = 0;
      const passes = animate(1250, g, t => {
        Object.assign(S.star, { x: dir * lerp(0, 20, t), y: lerp(2 - HIGH, 14 - HIGH, t * t * 0.4 + t * 0.6), alpha: Math.min(1, t * 6, (1 - t) * 5) });
        if (clockNow() < next) return;
        next = clockNow() + 90;
        fx.emit({ kind: 'square', x: feet.at().x + S.star.x * s, y: feet.at().y + S.star.y * s, vx: rand(-2, 2) * s, vy: rand(1, 4) * s, life: 900, size: 0.6, color: GOLD[Math.floor(rand(0, 3))], shrink: true });
      }).then(() => { S.star = null; });
      passes.catch(() => {});
      await wait(200, g);
      await nods(0.2, 320);
      await passes;
      for (let k = 0; k < 2; k++) await animate(300, g, t => { me.jump = 4 * 4 * s * t * (1 - t); });
      me.jump = 0;
      fx.heart(me.x + dir * 4 * s, me.y - 17 * s, s);
      await wait(700, g);
      // ... Wait.
      await nods(0, 350);
      p.blink = true; await wait(130, g); p.blink = false; await wait(200, g);
      await animate(260, g, t => { S.memory = t; });
      await wait(750, g);
      p.eyes = 'wide';
      await wait(600, g);
      await animate(220, g, t => { S.memory = 1 - t; });
      S.memory = 0;

      // It comes this way.
      S.fire = { x: dir * (LANDS + 4), y: 4 - HIGH, r: 0.8 };
      const comes = animate(3800, g, t => {
        const k = t ** 1.5, near = clamp(k * 1.25, 0, 1);
        Object.assign(S.fire, { x: dir * lerp(LANDS + 4, LANDS, k), y: lerp(4 - HIGH, -7, k), r: lerp(0.8, 3.6, near) });
        glow.power = lerp(0.3, 1, near); glow.r = lerp(5, 13, near);
        S.light = near ** 2;
        me.tint = color => (color.length === 7 ? blendHex(color, FIRE.mid, 0.38 * S.light) : color);
      });
      comes.catch(() => {});
      await wait(350, g);
      await nods(0.18, 350);
      await wait(350, g);
      await nods(0, 200);
      await faces(-dir, 480);
      await faces(dir, 420);
      p.eyes = 'center';
      showLook(me, 'duck');
      await wait(480, g);
      showLook(me, 'lie');
      await comes;
      await wait(120, g);
      // All of that was light. Plink.
      const { x: X } = S.fire;
      await animate(320, g, t => { S.fire.r = lerp(3.6, 0.5, easeInOut(t)); glow.r = lerp(13, 7, t); glow.power = lerp(1, 0.8, t); });
      S.pea = { x: X, y: -7, warm: 1 }; S.fire = null;
      for (let k = 0; k < 7; k++) fx.emit({ kind: 'square', x: feet.at().x + X * s, y: feet.at().y - 7 * s, vx: rand(-5, 5) * s, vy: -rand(2, 8) * s, life: 620, size: rand(0.6, 1), color: ['#D9D2C8', '#C4BBAF'][k % 2], shrink: true, fade: 0.8 });
      const darkens = animate(900, g, t => { S.light = (1 - t) ** 2; glow.power = lerp(0.8, 0.55, easeOut(t)); glow.r = lerp(7, 4, easeOut(t)); me.tint = color => (color.length === 7 ? blendHex(color, FIRE.mid, 0.38 * S.light) : color); });
      darkens.catch(() => {});
      await animate(200, g, t => { S.pea.y = lerp(-7, 0, t * t); });
      S.word = { up: 11, alpha: 1 };
      const said = animate(1000, g, t => { S.word.up = 11 + 3 * easeOut(t); S.word.alpha = Math.min(1, (1 - t) * 3); }).then(() => { S.word = null; });
      said.catch(() => {});
      await animate(260, g, t => { S.pea.y = -3.5 * 4 * t * (1 - t); S.pea.x = X - dir * t; });
      await animate(170, g, t => { S.pea.y = -1.4 * 4 * t * (1 - t); S.pea.x = X - dir * (1 + 0.5 * t); });
      S.pea.y = 0;
      await said;
      me.tint = tint;

      // Is it over?
      await wait(350, g);
      showLook(me, 'duck'); await wait(380, g);
      p.blink = true; await wait(120, g); p.blink = false; await wait(280, g);
      showLook(me, null);
      await nods(0.2, 350); await wait(400, g);
      await nods(0, 240);
      await faces(-dir, 450); await faces(dir, 350);
      // A few steps over, and down with its nose.
      const way = LANDS - 1.5 - NOSE - 1;
      let gone = 0;
      const steps = async (to, ms) => { const from = gone; await animate(ms, g, t => { gone = lerp(from, to, t); feet.by(dir * gone * s); p.variant = runLook(gone / 1.6); }); p.variant = null; };
      await steps(way, 650);
      showLook(me, 'lie');
      await wait(350, g);
      const x0 = S.pea.x;
      await animate(280, g, t => { S.pea.x = x0 + dir * 2.5 * easeOut(t); });              // (a sniff, and it rolls)
      await wait(220, g);
      await animate(450, g, t => { S.pea.x = x0 + dir * 2.5 * (1 - easeInOut(t)); });      // (and back)
      await wait(300, g);

      // Up with it, and from its nose into its hands. They are long enough for that.
      // (Asked for whenever it is drawn, so the pea goes along with Dino at once.)
      const mouth = () => ({ x: me.x + dir * 7 * s, y: me.y - 9.5 * s }), hand = () => { const q = handPoint(me, 'R'); return { x: q.x + dir * s, y: q.y }; };
      showLook(me, null);
      S.pea.held = mouth;
      await wait(350, g);
      p.armR = -1.5;
      await wait(120, g);
      await animate(240, g, t => { S.pea.held = () => { const a = mouth(), b = hand(); return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t * t) }; }; });
      S.pea.held = hand;
      await animate(400, g, t => { S.pea.warm = lerp(1, 0.6, t); });
      p.blink = true;
      fx.heart(me.x + dir * 6 * s, me.y - 15 * s, s);
      await animate(1300, g, t => { me.rot = dir * 0.05 * Math.sin(t * Math.PI * 4); });
      me.rot = 0; p.blink = false;
      // Did anybody see?
      await faces(-dir, 480); await faces(dir, 350);
      await animate(360, g, t => { S.pea.held = () => { const a = hand(); return { x: a.x - dir * 5 * s * t, y: a.y }; }; glow.power = 0.55 * (1 - t); p.armR = -1.5 * (1 - t); });
      S.pea = null; p.armR = 'side';
      fx.star(me.x + dir * s, me.y - 7 * s, 520);
      await animate(300, g, t => { me.jump = 4 * 3 * s * t * (1 - t); });
      me.jump = 0;
      await wait(250, g);
    } finally {
      props.delete(S); props.delete(glow);
      me.tint = tint; me.rot = 0; me.jump = 0;
      showLook(me, null);
      Object.assign(p, { eyes: 'center', blink: false, armL: 'side', armR: 'side' });
      setShape(me, 'normal', 'front');
    }
  },
};
