// Drifting on the wind like a speck of dust, the water bear's way far: it dries up into its little barrel
// (drydown.js), light as anything, a breeze picks it up, turns it over and over and carries it across, and
// sets it down with a small knock where it wanted to go. There a drop comes down, and it's back. Real ones
// get about like that too, blown along dry: it's no trouble to be nowhere for a while.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, rand, pick, easeInOut } from '../core.js';
import { spotPoint, snapShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { dryUp, plumpUp, backToFull } from './drydown.js';

const DUST = ['#F3E8CB', '#E2D0A3', '#CDB784'];
const AIR = ['#DCE9F2', '#C6DBEA', '#EEF5FA'];

// The breeze: long thin curls of air that come along with it, one behind the other, over ms.
function breeze(me, dir) {
  const s = me.s, curls = [], o = { kind: 'breeze', owner: me, blowing: true, drawFront(now) {
    const ctx = env.ctx;
    if (o.blowing && (!curls.length || now > curls[curls.length - 1].born + 190)) {
      curls.push({ born: now, x: me.x - dir * rand(4, 20) * s, y: me.y - me.jump - rand(-4, 16) * s, size: rand(2.5, 4.5) * s, ms: rand(620, 900), color: pick(AIR), curls: curls.length % 3 !== 1 });
    }
    ctx.save(); ctx.lineWidth = Math.max(1, s * 0.7); ctx.lineCap = 'round';
    for (const c of curls) {
      const t = (now - c.born) / c.ms;
      if (t >= 1) continue;
      // A line that runs along and rolls itself up at its end.
      const path = u => (u < 0.7 || !c.curls ? { x: c.x + dir * u * 34 * s, y: c.y + Math.sin(u * 5) * 1.5 * s }
        : { x: c.x + dir * (0.7 * 34 * s + Math.sin((u - 0.7) / 0.3 * 5) * c.size), y: c.y + Math.sin(3.5) * 1.5 * s - (1 - Math.cos((u - 0.7) / 0.3 * 5)) * c.size });
      const a = Math.max(0, t * 1.5 - 0.5), z = Math.min(1, t * 1.5);
      ctx.globalAlpha = 0.9 * Math.min(1, (1 - t) * 3); ctx.strokeStyle = c.color; ctx.beginPath();
      for (let k = 0; k <= 16; k++) { const q = path(lerp(a, z, k / 16)); k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }
      ctx.stroke();
    }
    ctx.restore();
    if (!o.blowing && curls.every(c => now > c.born + c.ms)) props.delete(o);
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Dries up and drifts on the wind',
  async travel(spot, g) {
    const me = g.me, s = me.s, goal = () => spotPoint(me, spot);
    let end = goal();
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1;
    let dry = null, wind = null;
    try {
      dry = await dryUp(g, { tempo: 0.5 });
      wind = breeze(me, dir);
      // It rocks, once, twice, and it's off.
      me.rotAround = 'feet';
      await animate(620, g, t => { me.rot = dir * 0.22 * Math.abs(Math.sin(t * Math.PI * 2)) * (0.5 + t); });
      me.rot = 0;
      me.rotAround = 'center';
      const x0 = me.x, y0 = me.y, far = Math.hypot(end.x - x0, end.y - y0), ms = clamp(900 + far / s * 16, 1300, 3600);
      const high = clamp(far * 0.22, 10 * s, 34 * s), turns = Math.max(1, Math.round(far / s / 45)), waves = Math.max(1, Math.round(ms / 1100));
      let dust = 0;
      await animate(ms, g, t => {
        end = goal() || end;
        // Up it's blown, along in long soft waves, and down.
        const k = easeInOut(t), up = Math.min(y0, end.y) - high, u = Math.sin(Math.PI * Math.min(1, t));
        me.x = lerp(x0, end.x, k);
        me.y = lerp(lerp(y0, end.y, easeInOut(clamp(t * 1.15 - 0.075, 0, 1))), up, Math.pow(u, 0.8)) + Math.sin(t * Math.PI * 2 * waves) * 3 * s * u;
        me.rot = dir * (Math.PI * 2 * turns * k + 0.25 * Math.sin(t * 9) * u);
        if (clockNow() > dust) { dust = clockNow() + 60; fx.emit({ kind: 'square', x: me.x - dir * 4 * s + rand(-3, 3) * s, y: me.y - rand(2, 7) * s, vx: -dir * rand(1, 5) * s, vy: rand(-2, 3) * s, life: rand(400, 700), size: rand(0.35, 0.65), color: pick(DUST), shrink: true, fade: 0.8 }); }
      });
      wind.blowing = false;
      // Tock. A small hop, and it's still.
      end = goal() || end;
      Object.assign(me, { x: end.x, y: end.y, rot: 0, rotAround: 'feet' });
      fx.burst(me.x, me.y, s, DUST, 8, 6, 0, 320);
      await animate(260, g, t => { me.jump = 4 * 2.5 * s * t * (1 - t); me.rot = dir * 0.12 * Math.sin(t * Math.PI * 2); });
      Object.assign(me, { jump: 0, rot: 0 });
      await wait(240, g);
      await plumpUp(g, dry, { tempo: 0.6, bow: false });
    } finally { if (wind) wind.blowing = false; backToFull(me, dry); snapShape(me); }
  },
};
