// Teams' little call controls, status marks and reactions. No words are painted into a control.
import { env } from '../core.js';
import { pointOf } from '../companion.js';
import { sprite, blit } from '../pixels.js';
import { props } from '../stage.js';
import { heartPx } from './hearts.js';

const INK = { W: '#FFFFFF', P: '#D9D3FF', M: '#635B85', V: '#AFA6CC', R: '#D94A64', Y: '#FFD67A', y: '#DDA64E', S: '#FFE8AA' };
const art = rows => sprite(rows.join('\n'), INK, -Math.floor(rows[0].length / 2), -Math.floor(rows.length / 2));
export const PHONE = art(['.WWWWW.', 'WW...WW', 'WW...WW', '.......']);
export const CAMERA = art(['WWWWW..', 'WPPPW.W', 'WPPPWWW', 'WPPPW.W', 'WWWWW..']);
export const MIC = art(['..VM...', '..VM...', '..MM...', 'M.MM.M.', 'M....M.', '.MMMM..', '...M...', '..MMM..']);
export const MUTED = [...MIC, ...art(['R......', '.R.....', '..R....', '...R...', '....R..', '.....R.', '......R', '.......'])];
export const HAND = art(['.Y.Y.Y.', '.Y.Y.YY', '.YYYYYY', 'SYYYYYY', 'SYYYYYy', '.YYYYyy', '..Yyyy.']);
export const THUMB = art(['...YY..', '...YY..', '..SYY..', '.YYYYYY', 'YYYYYYY', 'YYYYYYy', '.YYYYyy']);
export const CLAP = art(['...Y.Y.', '..YYYYY', '.SYYYYy', 'SYYYYy.', 'SYYYy..', '.YYY...', '..y....']);
export const HEART = heartPx(2, ['#FFE1EB', '#EB6487', '#BC3F67']);
export const LAUGH = art(['..YYYYY..', '.SYYYYYY.', 'YYMYYYMYY', 'YMYYYYYMY', 'YYYYYYYYy', 'YMMMMMMMy', '.YMRRRMy.', '.yYMMMyy.', '..yyyyy..']);
export const topOf = o => o.bbox?.t ?? o.y - (o.shape.bh + o.shape.leg) * o.s;
export const above = (o, up = 5) => ({ x: o.x, y: topOf(o) - up * o.s });

// Persistent marks are props so they are drawn every frame and counted by idle-reach.
export function mark(me, pixels, at = () => above(me), size = 0.7) {
  const prop = { kind: 'teams-mark', owner: me, art: pixels, at, k: 1, alpha: 1, angle: 0,
    drawFront(now) {
      const p = prop.at(), u = Math.max(1, Math.round(me.s * size));
      const ctx = env.ctx;
      ctx.save(); ctx.translate(Math.round(p.x), Math.round(p.y)); ctx.rotate(prop.angle);
      ctx.scale(prop.k, prop.k);
      blit(prop.art, -u / 2, -u / 2, u, now, null, null, ctx);
      ctx.restore();
    } };
  props.add(prop);
  return prop;
}

const STATUS = {
  available: { color: '#3B9B61', cells: [[-1, 0], [0, 1], [1, 0], [2, -1]] },
  busy: { color: '#C84750', cells: [[-1, 0], [0, 0], [1, 0]] },
  away: { color: '#DCAA37', cells: [[0, -1], [0, 0], [1, 0]] },
};
export function status(me, state) {
  const dot = { kind: 'teams-status', redraw: 'still', owner: me, state, drawFront(now) {
    const [w, h] = [me.design.body.art[0].length, me.design.body.art.length];
    const at = pointOf(me, [w - 1, h - 2]), u = Math.max(1, Math.round(me.s * 0.7));
    const { color, cells } = STATUS[dot.state], pixels = [];
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) {
      if (Math.abs(c) === 2 && Math.abs(r) === 2) continue;
      pixels.push([c, r, color]);
    }
    for (const [c, r] of cells) pixels.push([c, r, '#FFFFFF']);
    blit(pixels, at.x, at.y, u, now, null);
  } };
  props.add(dot); return dot;
}

// A phone pill with a pair of ringing strokes. The call stays at its owner's surface.
export function callControl(me, at = () => above(me, 5)) {
  const prop = mark(me, PHONE, at);
  prop.kind = 'teams-call'; prop.ringing = true; prop.connected = false;
  const drawPhone = prop.drawFront;
  prop.drawFront = now => {
    const p = at(), s = me.s, ctx = env.ctx, u = Math.max(1, Math.round(s * 0.7));
    ctx.fillStyle = prop.connected ? '#3B9B61' : '#6254CB';
    ctx.fillRect(Math.round(p.x - 5 * u), Math.round(p.y - 3 * u), 10 * u, 6 * u);
    drawPhone(now);
    if (prop.ringing && Math.floor(now / 180) % 3 !== 2) {
      ctx.fillStyle = '#A798ED';
      for (const dir of [-1, 1]) {
        ctx.fillRect(Math.round(p.x + dir * 7 * u), Math.round(p.y - 2 * u), u, 4 * u);
        ctx.fillRect(Math.round(p.x + dir * 9 * u), Math.round(p.y - u), u, 2 * u);
      }
    }
  };
  return prop;
}
