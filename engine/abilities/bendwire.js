// Bending into shapes (Clippy). A picture comes up over its head, a heart, and it bends itself into one: not bad at all.
// A swan: well, a two. A bicycle: no. So it straightens out, and is a long straight wire. All it has to do now is be a
// paperclip again, and that goes the way it always goes: like this, no, like that, no, and now there's a knot in it. It
// shakes itself, boing, and is Clippy. Its eyebrows go up, as if nothing had been the matter.
//
// Every shape is a look of its design ("heart", "swan", "bike", "wire", "zigzag", "spiral", "knot").

import { env, may, wait, animate, easeInOut, easeOut, isCurrent, lerp } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { raiseBrows } from './brows.js';
import { sizeTo } from './glyphlooks.js';
import { lookalike, rearrange } from './lookalikes.js';
import { tip } from './straighten.js';
import { footing } from './footing.js';

const PICTURES = {
  heart: { sky: '#FFFFFF', px: sprite(`
.rr...rr.
rprr.rrrr
rrrrrrrrr
.rrrrrrr.
..rrrrr..
...rrr...
....r....
`, { r: '#E5484D', p: '#FFC2C5' }, -4, -3) },
  swan: { sky: '#CDE9F7', px: sprite(`
..www......
.wkww......
oow.w......
....w...ww.
...ww.wwwww
...wwwwwww.
...wwwwwww.
bbbbbbbbbbb
bbbbbbbbbbb
`, { w: '#FFFFFF', k: '#1E1E24', o: '#F08A24', b: '#5FB4DD' }, -5, -4) },
  bike: { sky: '#FFFFFF', px: sprite(`
.......kk..
..kkk..k...
...r...r...
...rrrrr...
.gg.r.rr.g.
g..grr.g..g
g..g...g..g
.gg.....gg.
`, { r: '#2F8F5B', k: '#1E1E24', g: '#4A5461' }, -5, -4) },
};
const SPARKS = ['#FFFFFF', '#CCCCFF', '#9999CC'];

// The picture on a small card over its head, at k of its size.
function cardProp(me) {
  const card = { kind: 'wishcard', owner: me, what: 'heart', k: 0, up: 0, rot: 0, alpha: 1, drawFront(now) {
    if (card.k <= 0) return;
    const u = Math.max(1, Math.round(me.s * 0.8)), ctx = env.ctx, { sky, px } = PICTURES[card.what];
    ctx.save();
    ctx.translate(Math.round(me.x), Math.round(me.y - (27 + card.up) * me.s));
    ctx.rotate(card.rot); ctx.scale(card.k, card.k);
    ctx.fillStyle = '#B9BED6'; ctx.fillRect(-8 * u, -6 * u, 17 * u, 13 * u); ctx.fillRect(-7 * u, -7 * u, 15 * u, 15 * u);
    ctx.fillStyle = sky; ctx.fillRect(-7 * u, -6 * u, 15 * u, 13 * u);
    blit(px, 0, 0, u, now, null);
    ctx.restore();
  } };
  props.add(card);
  return card;
}

// It opens into a heart, holds it proudly, then folds back into a paperclip.
async function quiet(g) {
  const me = g.me, p = me.pose, heart = me.design.body.variants?.heart;
  standHere(me);
  if (!me.anchor || !heart) return;
  const alpha = me.alpha, eyes = p.eyes, { bw, bh, leg } = me.shapes.normal;
  const wide = heart.art[0].length, high = heart.art.length;
  let k = 0;
  const bent = lookalike(me, c => {
    c.pose.variant = 'heart';
    c.shape = { bw: Math.round(lerp(bw, wide, k)), bh: Math.round(lerp(bh, high, k)), leg };
  });
  bent.alpha = 0;
  const bend = t => { k = easeInOut(t); bent.alpha = alpha * k; me.alpha = alpha * (1 - k); };
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'up';
    await animate(1950, g, bend);
    p.eyes = 'closed';
    await wait(2600, g);
    p.eyes = 'center';
    await animate(1950, g, t => bend(1 - t));
    await wait(450, g);
  } finally {
    props.delete(bent);
    me.alpha = alpha;
    p.eyes = eyes;
  }
}

export default {
  label: 'Makes shapes',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s, looks = me.design.body.variants || {};
    standHere(me);
    if (!me.anchor || !looks.wire) return;
    const card = cardProp(me), own = footing(me);
    // Into another shape, all of it at once.
    const bend = (name, ms) => { p.eyes = 'center'; return rearrange(g, () => { p.variant = name; sizeTo(me, looks[name].art[0].length, looks[name].art.length); }, ms); };
    const picture = async (what, ms) => {
      card.what = what;
      p.eyes = 'up';
      await animate(220, g, t => { card.k = popIn(t); });
      await wait(ms, g);
    };
    const shake = async (ms, by) => {
      await animate(ms, g, t => { own.by((Math.floor(t * ms / 40) % 2 ? by : -by) * s); });
      own.by(0);
    };
    const sway = (ms, by) => animate(ms, g, t => tip(me, by * Math.sin(t * Math.PI * 2) * (1 - t)));
    try {
      setShape(me, 'normal', 'front');
      // A heart. That's a heart.
      await picture('heart', 340);
      await raiseBrows(g, 260);
      await bend('heart', 400);
      p.eyes = 'up'; await wait(300, g);
      p.eyes = 'closed';
      fx.heart(me.x - 5 * s, me.y - 15 * s, s); fx.heart(me.x + 6 * s, me.y - 16 * s, s);
      await animate(520, g, t => { me.jump = Math.abs(Math.sin(t * Math.PI * 2)) * 2 * s; });
      me.jump = 0;
      await animate(140, g, t => { card.k = 1 - t; });
      // A swan.
      await picture('swan', 300);
      await bend('swan', 400);
      p.eyes = 'up'; await wait(360, g);
      p.eyes = 'down'; await wait(360, g);
      p.eyes = 'center'; await wait(400, g);
      await animate(140, g, t => { card.k = 1 - t; });
      // A bicycle?
      await picture('bike', 160);
      p.eyes = 'wide'; await wait(520, g);
      await bend('bike', 440);
      p.eyes = 'center';
      await sway(640, 0.14);
      p.eyes = 'up'; await wait(320, g);
      const drop = animate(520, g, t => { card.up = -18 * t * t; card.rot = 0.5 * t; card.alpha = 1 - t; });
      p.eyes = 'down';
      await drop;
      card.k = 0;
      await wait(180, g);
      // Out straight.
      await bend('wire', 360);
      pulse(me, 'stretch'); sizeTo(me, looks.wire.art[0].length, looks.wire.art.length);
      fx.star(me.x, me.y - 24 * s, 420);
      p.eyes = 'center';
      await sway(520, 0.07);
      p.eyes = 'down'; await wait(360, g);
      p.eyes = 'closed'; await wait(160, g);
      // And back into a paperclip. No. No. No.
      for (const [name, eyes, ms] of [['zigzag', 'left', 380], ['spiral', 'right', 360], ['knot', 'wide', 560]]) {
        await bend(name, 210);
        fx.burst(me.x, me.y - 6 * s, s, SPARKS, 5, 8, 0, 260);
        p.eyes = eyes;
        await wait(ms, g);
        p.eyes = 'closed';
        if (name !== 'knot') await shake(130, 0.5);
      }
      await shake(360, 0.5);
      await shake(460, 1);
      // Boing.
      p.variant = null;
      setShape(me, 'normal', 'front'); snapShape(me);
      pulse(me, 'stretch');
      p.eyes = 'wide';
      fx.burst(me.x, me.y - 9 * s, s, SPARKS, 16, 14, 0, 480);
      await animate(420, g, t => { me.jump = 4 * 8 * s * t * (1 - t); me.rotAround = 'center'; me.rot = 2 * Math.PI * easeOut(t); });
      Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
      pulse(me, 'squash');
      await wait(260, g);
      p.eyes = 'center';
      await raiseBrows(g, 320); await wait(130, g); await raiseBrows(g, 620);
    } finally {
      props.delete(card);
      if (isCurrent(g)) {
        own.by(0);
        Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
        Object.assign(p, { variant: null, eyes: 'center' });
        setShape(me, 'normal', 'front'); snapShape(me);
      }
    }
  },
};
