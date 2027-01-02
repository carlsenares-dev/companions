import { animate, easeInOut, lerp, wait } from '../core.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import { screenShift } from './endsof.js';
import { CRUMPLE } from './burp.js';
import { rim, thing } from './binparts.js';

const INK = { P: '#EBEDF0', S: '#D5DBE1', T: '#374459', l: '#84919F', d: '#A5AFB9',
  B: '#81BAD2', M: '#426F81', W: '#FFFFFF' };
const FRONT = sprite(`
PPPPPPPPPPSPPPPPPPPPP
PTTTTTTTTPSPTTTTTTTTP
PPPPPPPPPPSPPPPPPPPPP
PBBBBPlllPSPlllPllllP
PBMWBPPPPPSPPPPPPPPPP
PMMMMPlllPSPllPPllllP
PPPPPPPPPSdSPPPPPPPPP
ddddddddd.d.ddddddddd
`, INK, -10, -8);

const NEXT = sprite(`
PPPPPPPPPPSPPPPPPPPPP
PTTTTTTTPPSPTTTTTTTTP
PPPPPPPPPPSPPPPPPPPPP
PlllPllllPSPBBBBPlllP
PPPPPPPPPPSPBWMBPPPPP
PllPPllllPSPMMMMPlllP
PPPPPPPPPSdSPPPPPPPPP
ddddddddd.d.ddddddddd
`, INK, -10, -8);

// A corner rises and the sheet turns about the crease.
function turning(t) {
  const edge = Math.round(10 * Math.cos(Math.PI * t));
  const page = [...FRONT.filter(([c]) => c <= 0), ...NEXT.filter(([c]) => c > 0)];
  const side = edge < 0 ? -1 : 1;
  for (const [c, r, color] of side > 0 ? FRONT : NEXT) {
    if (c * side <= 0 || Math.abs(c) > Math.abs(edge)) continue;
    const rise = Math.round(Math.sin(Math.PI * t) * (1 + Math.abs(c) / 3));
    page.push([c, r - rise, c === edge ? INK.d : color]);
  }
  return page;
}

export default {
  label: 'Old news',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { jump } = me;
    const { eyes, variant, armL, armR, blink } = p;
    let x = 0, up = -4;
    const paper = thing(me, CRUMPLE, me.x, me.y, { at: () => {
      const q = rim(me), s = me.s;
      const aside = paper.px === CRUMPLE ? 0 : screenShift(me, 11, 5);
      return { x: q.x + (x + aside) * s, y: Math.min(me.y - (paper.turn ? s : 0), q.y - up * s) };
    } });
    paper.alpha = 0;
    const unfold = (amount, page) => {
      const span = Math.round(2 + 8 * amount), rows = Math.round(3 + 5 * amount);
      me.jump = jump + Math.round(2 * amount) * me.s;
      up = -10 - Math.round(2 * amount);
      paper.px = amount < 0.12 ? CRUMPLE : page.filter(([c, r]) => Math.abs(c) <= span && r >= -rows);
    };
    const f = me.face || 1;
    try {
      p.eyes = 'up';
      await wait(550, g);
      p.variant = 'open';
      paper.alpha = 1;
      paper.front = false;
      await animate(1950, g, t => {
        const k = easeInOut(t);
        paper.front = k > 0.19;
        up = Math.round(lerp(-4, -10, k) + 11 * Math.sin(Math.PI * k));
        x = f * Math.round(5 * Math.sin(Math.PI * k));
        paper.turn = f * 0.45 * Math.sin(Math.PI * Math.min(1, k * 1.2));
      });
      paper.turn = 0;
      p.variant = 'empty';
      p.eyes = 'down';
      p.armL = p.armR = 'hold';
      await animate(1600, g, t => unfold(easeInOut(t), FRONT));
      const read = async () => {
        for (const look of ['left', 'down', 'right']) {
          p.eyes = look;
          await wait(550, g);
        }
      };
      await read();
      await animate(1350, g, t => {
        paper.px = turning(easeInOut(t));
        if (t > 0.5) p.eyes = 'left';
      });
      paper.px = NEXT;
      await read();
      p.eyes = 'down';
      await animate(1200, g, t => unfold(1 - easeInOut(t), NEXT));
      p.variant = 'open';
      Object.assign(p, { armL, armR, blink });
      await animate(1400, g, t => {
        const k = easeInOut(t);
        paper.front = k < 0.81;
        up = Math.round(lerp(-10, -4, k) + 11 * Math.sin(Math.PI * k));
        x = f * Math.round(6 * Math.sin(Math.PI * k) * (1 - k));
      });
      paper.alpha = 0;
      await wait(400, g);
    } finally {
      props.delete(paper);
      me.jump = jump;
      Object.assign(p, { eyes, variant, armL, armR, blink });
    }
  },
};
