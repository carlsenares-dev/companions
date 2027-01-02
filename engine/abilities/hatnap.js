import { animate, easeInOut, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, mirror, shift, square } from '../pixels.js';
import { screenShift } from './endsof.js';
import { drawTurned, EMPTY, turnedSquares } from './weapons.js';

// The dressed side drawing, without the quiver. Keep the cap level as he tips back.
function reclining(rig, dir, lean, drop, breath) {
  const body = [], hat = [], boots = [], arm = [];
  const stretch = Math.round(5 * lean), fold = Math.round(3 * lean), cross = Math.round(2 * lean);
  let firstBoot = true;
  for (const layer of rig.layers) {
    const part = layer.of || layer.limb;
    const far = part?.kind === 'leg' && firstBoot;
    if (far) firstBoot = false;
    for (const [x, y, tag, ink] of layer.px || []) {
      const c = dir > 0 ? x : -1 - x, r = y - rig.top - 13;
      // The cape folds beneath his back.
      if (layer === rig.layers[0] && c < -3) {
        body.push(square(Math.round(c + (-3 - c) * lean), r, tag, ink));
      } else if (part?.kind === 'leg') {
        boots.push(square(c + (far ? cross : -cross), r + stretch - (far ? cross : 0), tag, ink));
      } else if (part?.kind === 'arm') {
        arm.push(square(c + fold + breath, r, tag, ink));
      } else if (r < -6) {
        hat.push(square(c, r + 7, tag, ink));
      } else {
        body.push(square(c, r, tag, ink));
        if (r >= -1 && r <= 3 && c === -2 && lean > 0.6) body.push(square(-3, r, tag, ink));
        if (r === 0 && c === 2 && breath) body.push(square(3, r, tag, ink));
      }
    }
  }
  for (let i = 0; i < stretch; i++) {
    body.push([-3, 4 + i, '@g'], [-2, 4 + i, '@g']);
    if (stretch < 4 || i < stretch - 1) body.push([-1, 4 + i, '@G']);
    if (stretch < 4 || i < stretch - 2) body.push([0, 4 + i, '@G'], [1, 4 + i, '@G']);
  }
  const angle = -Math.PI / 2 * lean, sin = Math.sin(angle), cos = Math.cos(angle);
  const px = [...body, ...boots, ...arm];
  const base = Math.ceil(Math.max(...px.map(([c, r]) => c * sin + (r + 1) * cos)) - 1e-6);
  const brim = Math.max(...hat.map(q => q[1])) + 1;
  const back = hat.some(q => q[2] === '@R') ? 7 : 5;
  return { px, angle, base, hat: shift(hat, -Math.round(back * lean), -brim - Math.round(6 * cos + 5 * lean - 3 * drop)) };
}

export default {
  label: 'Hat nap',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, dir = me.face || 1;
    const shape = { ...me.shape }, { target, view, face, veil, lies } = me;
    const { eyes, variant, hatDrop, sit, legs, armL, armR, grip, holdArm, patch } = p;
    let lean = 0, drop = 0, breath = 0, nod = 0;
    const nap = { kind: 'hat nap', owner: me, drawFront(now) {
      if (!me.rig) return;
      const { px, angle, base, hat } = reclining(me.rig, dir, lean, drop, breath);
      const s = me.s, x = me.x + Math.round(lean * screenShift(me, 12, 6)) * s, y = me.y - base * s;
      const facing = list => dir > 0 ? list : mirror(list);
      const middle = [x + Math.cos(angle) * s / 2 - dir * Math.sin(angle) * s / 2, y + (dir * Math.sin(angle) + Math.cos(angle)) * s / 2];
      drawTurned(facing(px), ...middle, s, dir * angle, me.look, now);
      me.lies = [...turnedSquares(me, facing(px), ...middle, dir * angle), ...shift(facing(hat), Math.round((x - me.x) / s), -base)];
      blit(facing(hat), x, y, s, now, me.look);
      const stem = [];
      for (let i = 0; i < Math.round(8 * drop); i++) {
        stem.push([i, Math.round(0.105 * i * (i - 11) + nod * i), i < 6 ? '#648839' : '#BA963D']);
      }
      blit(facing(stem), x - dir * 2 * s, y - 4 * s, s, now, null);
    } };
    try {
      setShape(me, 'side', 'side', dir);
      Object.assign(p, { variant: 'nobow', sit: false, holdArm: 'L', grip: EMPTY, legs: 'stand', armL: 'side', armR: 'side',
        patch: { col: 0, row: 8, rows: ['....', '....', '....', '....', '.....', '.....'] } });
      await wait(300, g);
      p.eyes = 'closed';
      p.hatDrop = -1;
      me.veil = () => [];
      props.add(nap);
      await animate(1800, g, t => { lean = easeInOut(t); });
      await animate(1650, g, t => { drop = easeInOut(t); });
      await animate(4900, g, t => {
        nod = -0.14 * Math.sin(4 * Math.PI * t);
        breath = Math.round(Math.sin(2 * Math.PI * t) ** 2);
      });
      await animate(1200, g, t => { drop = 1 - easeInOut(t); });
      await animate(1350, g, t => { lean = 1 - easeInOut(t); });
      props.delete(nap);
      Object.assign(me, { veil, lies });
      Object.assign(p, { eyes, hatDrop, patch, variant });
      setShape(me, 'normal', 'front');
      await wait(200, g);
    } finally {
      props.delete(nap);
      Object.assign(p, { eyes, variant, hatDrop, sit, legs, armL, armR, grip, holdArm, patch });
      Object.assign(me, { target, shape, view, face, veil, lies });
    }
  },
};
