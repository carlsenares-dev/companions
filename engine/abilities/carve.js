// Carving itself a new face (the Jack-o'-lantern): out comes a little carving knife in its vine
// hand, and it blows its candle out, pff. In the dark it carves away at its face, scritch-scratch,
// bits of pumpkin flying, then puts the knife away. A spark, the candle catches and flares up, and
// there's its new face: a happy grin, a wink, heart eyes, a spooky one or the classic again. It
// keeps that face (a form, shapeshift.js's way) until it carves the next one, and shows it off.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, pick, may, easeInOut } from '../core.js';
import { blendHex } from '../color.js';
import { setShape, handPoint } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { light, sputter, smoke, flare, faceOf, lightColors } from './candlelight.js';
import { giggle } from './spook.js';

// Its faces: the classic one it starts with (null), and the ones it carves ("variants" in its design).
export const FACES = [null, 'happy', 'wink', 'heart', 'spooky'];
const KNIFE = { blade: '#E3E8EE', edge: '#AEB7C2', handle: '#7A4A26' };
const CHIPS = ['#F5891F', '#FFB04E', '#FBF1D6'];

// The knife in its hand, pointing at its face: a handle in its fist and a little blade beyond.
// tip() is where the blade ends, on screen.
function knifeProp(me) {
  const k = { kind: 'knife', owner: me, alpha: 1, tip: () => handPoint(me, 'R') };
  const cells = () => {
    const s = me.s, h = handPoint(me, 'R'), f = faceOf(me), d = Math.hypot(f.x - h.x, f.y - h.y) || 1, ux = (f.x - h.x) / d, uy = (f.y - h.y) / d;
    return [[0, KNIFE.handle], [1, KNIFE.edge], [2, KNIFE.blade], [3, KNIFE.blade]].map(([i, color]) => ({ x: h.x + ux * i * s, y: h.y + uy * i * s, color }));
  };
  k.tip = () => cells()[3];
  k.drawFront = () => {
    const s = me.s, ctx = env.ctx;
    ctx.globalAlpha = k.alpha;
    for (const c of cells()) { ctx.fillStyle = c.color; ctx.fillRect(Math.round(c.x - s / 2), Math.round(c.y - s / 2), s, s); }
    ctx.globalAlpha = 1;
  };
  props.add(k);
  return k;
}

// The candle dims with its eyes shut, then comes up on a new face.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { eyes, form, swap } = p, tint = me.tint;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const candle = light(me, 'steady');
  let done = false;
  const burn = level => {
    const now = clockNow(), [hot] = lightColors(me), dark = me.look.color('@k', 0, 0, now);
    const flame = blendHex(dark, hot, level);
    me.tint = c => {
      const color = c === hot ? flame : c;
      return tint ? tint(color) : color;
    };
  };
  try {
    await animate(2400, g, t => { burn(1 - easeInOut(t)); });
    p.eyes = 'closed';
    await wait(950, g);
    p.form = pick(FACES.filter(f => f !== (form || null)));
    await wait(750, g);
    p.eyes = eyes;
    await animate(2450, g, t => { burn(easeInOut(t)); });
    await wait(2300, g);
    done = true;
  } finally {
    candle.done();
    p.swap = swap;
    p.eyes = eyes;
    if (!done) p.form = form;
    me.tint = tint;
  }
}

export default {
  label: 'New face',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(250, g);
    const candle = light(me), was = p.form || null;
    let knife = null;
    try {
      // Out comes the knife, up to its face.
      p.armsFront = true;
      p.armR = -1.9;
      await wait(200, g);
      knife = knifeProp(me);
      fx.star(handPoint(me, 'R').x, handPoint(me, 'R').y - s, 360);
      await wait(450, g);
      // Pff: the candle out, a curl of smoke.
      candle.level = sputter('low', 'ember', 0.5);
      await wait(300, g);
      candle.level = 'out';
      for (let k = 0; k < 4; k++) { smoke(me); await wait(100, g); }
      await wait(250, g);
      // Scritch-scratch, all over its face, bits of pumpkin flying.
      const t0 = clockNow();
      await animate(1700, g, t => {
        p.armR = -1.9 - 0.35 * Math.sin(t * Math.PI * 7) - 0.2 * Math.sin(t * Math.PI * 3);
        me.rot = 0.025 * Math.sin(t * Math.PI * 14);
        if (clockNow() - t0 > 60 && Math.random() < 0.25) {
          const q = knife.tip();
          fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-12, 12) * s, vy: -rand(4, 14) * s, g: 70 * s, life: rand(300, 500), size: rand(0.4, 0.7), color: pick(CHIPS), fade: 1 });
        }
      });
      me.rot = 0;
      // The new face, still dark. The knife goes away.
      p.form = pick(FACES.filter(f => f !== was));
      fx.puff(knife.tip().x, knife.tip().y, s);
      props.delete(knife); knife = null;
      Object.assign(p, { armR: 'side', armsFront: false });
      await wait(450, g);
      // A spark, a sputter, and it catches: there's its new face.
      fx.star(faceOf(me).x, faceOf(me).y - 4 * s, 380);
      candle.level = sputter('ember', 'out', 0.5, 80);
      await wait(380, g);
      candle.level = 'bright';
      await flare(g, 700, 0.9);
      candle.level = 'full';
      // Showing it off: a twinkle, and a happy hop (a spooky face: a giggle at itself).
      const [hot] = lightColors(me);
      for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - rand(5, 12) * s, vy: -rand(4, 9) * s, life: 600, size: 0.6, color: hot, fade: 0.9 });
      if (p.form === 'spooky') await giggle(g, 900);
      else await happyHop(g, p.form === 'heart' ? 2 : 1);
    } finally {
      if (knife) props.delete(knife);
      candle.done();
      Object.assign(p, { armR: 'side', armsFront: false });
      me.rot = 0;
    }
  },
};
