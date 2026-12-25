// Napping like a fresh-baked cookie, on a baking tray or in a cookie jar. A baking tray lined with
// baking paper appears under him in a puff of flour, and he lies down on it to cool, a wisp of
// warmth rising off him now and then. Or a glass cookie jar with a red lid appears around him, he
// hops in among the cookies at its bottom, curls up, and the lid comes down: clink. Waking, he sits
// up and hops off the tray, or the lid pops off and out he jumps, and the tray or jar is gone.

import { env, wait, animate, rand, pick, easeInOut, lerp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

// A prop of his standing at x where he is, kept on his surface if it moves (stage.js).
function onSurface(me, prop, x) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  Object.assign(prop, { x, y: me.y }, q ? { ledge: base, dx: x - q.x1 } : {});
  props.add(prop);
  return prop;
}

const art = (rows, colors, top) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - row.length / 2, top + r, colors[ch]]])));

// ---------- the baking tray ----------
// Its bottom middle at (0, 0): baking paper on top, the tray's rim ends, its metal and its shade.
const TRAY = art([
  'RPPPPPPPPPPPPPPPPPPPPPPR',
  'MMMMMMMMMMMMMMMMMMMMMMMM',
  '.mmmmmmmmmmmmmmmmmmmmmm.',
], { R: '#D3D9DF', P: '#F4E6C9', M: '#AAB3BD', m: '#727C87' }, -3);
const TRAY_TOP = 3;                // rows from the ground to the paper he lies on
const LIE = 9;                     // how far he reaches either side of his middle, lying on his side, arms and all (his pixels)
const FLOUR = ['#FFFFFF', '#F6F0E6', '#EDE4D6'];
const WARM = ['#FFFFFF', '#FFF4E6'];

// The tray under him, a little toward his feet's end as he'll lie (dir: his head's way).
function trayProp(me, dir) {
  const t = { kind: 'bakingTray', redraw: 'still', owner: me, alpha: 1 };
  t.draw = now => blit(TRAY, t.x, t.y, me.s, now, null);
  return onSurface(me, t, me.x - dir * 2 * me.s);
}

// Lying on his side on it (dir 1: head to the right), or sitting up again (k: 0 up, 1 down): a
// smooth turn of his whole drawing around his middle, lifted so he lies on the paper (his lowest
// point, turned, is the far side of his drawing: his body's edge or a hand).
function lieOn(me, dir, k) {
  const s = me.s, middle = (me.shape.leg + me.shape.bh / 2) * s;   // his middle, above his feet
  const rig = me.rig, reach = rig ? (dir > 0 ? Math.max(rig.R0 + 1, rig.hand.R[0] + 1.5) : Math.max(-rig.L0, 1.5 - rig.hand.L[0])) : LIE;
  me.rotAround = 'center';
  me.rot = dir * Math.PI / 2 * k;
  me.jump = lerp(0, (TRAY_TOP + reach) * s - middle, k);
}

// ---------- the cookie jar ----------
// A glass jar with a red lid, its bottom middle at (0, 0). Its glass (G, its highlights H) goes in
// front of him, see-through; its back and the cookies at its bottom behind him; the lid (L, l, its
// knob K) in front, lifted `lid` rows (and `lidAside` columns to the side).
const GLASS = '#CFE7F2', BACK = '#E2F2F8', HIGH = '#FFFFFF';
const JAR = [
  '..G..........G..',
  '.GG..........GG.',
  'G..............G',
  'G.H............G',
  'G.H............G',
  'G.H.........H..G',
  'G.H.........H..G',
  'G.H............G',
  'G..............G',
  'G..............G',
  'G..............G',
  'G..............G',
  'G..............G',
  '.GGGGGGGGGGGGGG.',
];
const JAR_FRONT = art(JAR, { G: GLASS, H: HIGH }, -JAR.length);
const LID = art(['......KKKK......', '...LLLLLLLLLL...', '..LLLLLLLLLLLL..', '..llllllllllll..'], { K: '#F7F3EC', L: '#E5534B', l: '#B73B35' }, -JAR.length - 4);
const COOKIES = art(['.cCc.......cCc..', 'cCkCc.....cCCkc.'], { c: '#B9773F', C: '#D19357', k: '#6B3E26' }, -3);
const INNER = { l: -7, r: 6, top: -JAR.length + 1, bottom: -2 };   // where its inside is (columns and rows)
const SITS = 1;                    // rows of glass under him
const HUG = -1.45;                 // his arms across his front, curled up in it

function jarProp(me) {
  const j = { kind: 'cookieJar', owner: me, lid: 0, lidAside: 0, lidOn: true, alpha: 1 };
  // Its inside, misted over `a` much.
  const mist = (s, a) => {
    const ctx = env.ctx, k = ctx.globalAlpha;
    ctx.globalAlpha = k * a;
    ctx.fillStyle = BACK;
    ctx.fillRect(Math.round(j.x + INNER.l * s), Math.round(j.y + INNER.top * s), (INNER.r - INNER.l + 1) * s, (INNER.bottom - INNER.top + 1) * s);
    ctx.globalAlpha = k;
  };
  // Behind him: its back, and the cookies at its bottom.
  j.draw = now => { mist(me.s, 0.35); blit(COOKIES, j.x, j.y, me.s, now, null); };
  // In front of him: a faint sheen over him, the glass, and the lid.
  j.drawFront = now => {
    const ctx = env.ctx, a = ctx.globalAlpha, s = me.s;
    mist(s, 0.28);
    ctx.globalAlpha = a * 0.85;
    blit(JAR_FRONT, j.x, j.y, s, now, null);
    ctx.globalAlpha = a;
    if (j.lidOn) blit(LID, j.x + Math.round(j.lidAside) * s, j.y - Math.round(j.lid) * s, s, now, null);
  };
  return onSurface(me, j, me.x);
}

const naps = new WeakMap();        // what he's sleeping on or in

// A little jump (h: his pixels), fn(t) alongside.
const hop = (g, h, ms, fn = () => {}) => animate(ms, g, t => { g.me.jump = 4 * h * g.me.s * t * (1 - t); fn(t); }).then(() => { g.me.jump = 0; });

export default {
  label: 'Naps on a baking tray or in a cookie jar',
  sleep: {
    zeds(me) {
      const nap = naps.get(me), s = me.s;
      if (nap?.jar) return { x: nap.jar.x + 5 * s, y: nap.jar.y - (JAR.length + 5) * s };
      if (nap?.tray) return { x: me.x + nap.dir * 6 * s, y: me.y - (TRAY_TOP + 2 * LIE + 2) * s };
      return null;
    },
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      naps.delete(me);
      standHere(me);
      setShape(me, 'normal', 'front');
      Object.assign(p, { sit: false, legs: 'stand', armL: 'side', armR: 'side' });
      const kind = me.napIn || (Math.random() < 0.5 ? 'tray' : 'jar');
      if (kind === 'tray') {
        // A tray appears under him in a puff of flour as he hops, and he lies down on it.
        const dir = Math.random() < 0.5 ? 1 : -1, nap = { tray: null, dir };
        naps.set(me, nap);
        await hop(g, 6, 480, t => {
          if (t > 0.3 && !nap.tray) {
            nap.tray = trayProp(me, dir);
            fx.burst(me.x, me.y - s, s, FLOUR, 12, 9, 10, 520);
          }
        });
        pulse(me, 'squash');
        await wait(200, g);
        p.variant = 'tray';
        await animate(560, g, t => lieOn(me, dir, easeInOut(t)));
      } else {
        // A cookie jar appears around him (its lid off); in he hops and curls up, and down comes the lid.
        const jar = jarProp(me);
        naps.set(me, { jar });
        jar.alpha = 0; jar.lidOn = false;
        fx.puff(me.x, me.y - 6 * s, s);
        await animate(260, g, t => { jar.alpha = t; });
        await hop(g, 12, 620, t => {
          if (t > 0.55 && me.shape.bh === me.shapes.normal.bh) {
            me.shape = { ...me.shapes.lie }; me.target = { ...me.shapes.lie, view: 'front', face: me.face };
            Object.assign(p, { legs: 'none', armsFront: true, armL: HUG, armR: HUG });
          }
        });
        me.jump = SITS * s;
        await wait(200, g);
        jar.lidOn = true;
        await animate(300, g, t => { jar.lid = 7 * (1 - t * t); });
        jar.lid = 0;
        fx.star(jar.x - 5 * s, jar.y - (JAR.length + 2) * s, 360);
      }
    },
    // On the tray, warmth rises off him now and then; in the jar he stays sitting on its glass bottom.
    sleeping(me, now) {
      const nap = naps.get(me), s = me.s;
      if (nap?.jar) { me.jump = SITS * s; return; }
      if (!nap?.tray || now < (nap.warm || 0)) return;
      nap.warm = now + rand(700, 1300);
      fx.emit({ kind: 'square', x: me.x + rand(-6, 4) * s, y: me.y - (TRAY_TOP + 2 * LIE) * s, vx: rand(-1, 1) * s, vy: -rand(4, 7) * s,
        life: rand(900, 1400), size: rand(0.5, 0.8), color: pick(WARM), fade: 0.5, wobble: true, shrink: true, redraw: 'drift' });
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, nap = naps.get(me);
      naps.delete(me);
      if (nap?.tray) {
        // He sits up, hops off, and the tray's gone in a puff of flour.
        await animate(420, g, t => lieOn(me, nap.dir, 1 - easeInOut(t)));
        p.variant = null;
        me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
        Object.assign(p, { armL: 'side', armR: 'side' });
        await hop(g, 7, 480, t => {
          if (t > 0.4 && props.has(nap.tray)) {
            props.delete(nap.tray);
            fx.burst(nap.tray.x, nap.tray.y - s, s, FLOUR, 12, 9, 10, 520);
          }
        });
      } else if (nap?.jar) {
        // Pop goes the lid, and out he jumps; the jar's gone in a puff.
        const jar = nap.jar;
        const aside = Math.random() < 0.5 ? 1 : -1;
        await animate(320, g, t => { jar.lid = 7 * Math.sin(Math.PI / 2 * t); jar.lidAside = aside * 12 * t * t; });
        fx.star(jar.x, jar.y - (JAR.length + 8) * s, 380);
        p.eyes = 'wide';
        const from = me.jump;
        Object.assign(p, { legs: 'stand', armsFront: false, armL: 'up', armR: 'up' });
        setShape(me, 'normal', 'front');
        me.shape = { ...me.shapes.normal };
        await animate(620, g, t => {
          me.jump = from + 4 * 13 * s * t * (1 - t) - from * t;
          if (t > 0.45 && props.has(jar)) { props.delete(jar); fx.puff(jar.x, jar.y - 7 * s, s); }
        });
        me.jump = 0;
        pulse(me, 'squash');
      }
      props.delete(nap?.tray);
      props.delete(nap?.jar);
      Object.assign(p, { variant: null, legs: 'stand', armsFront: false, armL: 'side', armR: 'side' });
      me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
      setShape(me, 'normal', 'front');
    },
  },
};
