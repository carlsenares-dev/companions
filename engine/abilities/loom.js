// Weaving, as Athena Ergane, goddess of crafts, who taught weaving to mortals (and turned
// Arachne into a spider for boasting she wove better). She drives her spear into the ground, and a
// Greek loom rises up beside her out of a shimmer of light, its warp threads hanging from the beam,
// weighted with stones. Side-on at it, she sends the shuttle across, back and forth, and row by row
// a picture grows down the cloth: her owl, an olive sprig, the Parthenon, or a band of Greek key.
// Done, she looks it over, pleased, and the loom sinks back into the light.
//
// It needs block arms and a spear among its own items (weapons.js).

import { wait, animate, lerp, pick, easeOut, onPixel } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { standHere } from '../acts.js';
import { plantSpear, pullSpear, holdAt } from './weapons.js';
import { sparkle } from './starlight.js';
import { besideHer } from './olivetree.js';

const COLORS = { K: '#5A4330', k: '#8A6A48', j: '#B08A5E', w: '#E8E0CC', o: '#7A746C',
  u: '#2F5FA8', c: '#F2E6C8', B: '#8C6A48', b: '#5C4330', C: '#EFE4CC', Y: '#FFD23F', z: '#1A120C', O: '#E8A23A',
  L: '#4E6B3A', l: '#7C9A5E', P: '#3A2440', W: '#FAF7F0', g: '#D9CFB8', R: '#B8322E', r: '#1E1A17', S: '#8FC0EE' };
// The loom, facing you: its beam, posts, warp threads and their weights; the middle of its foot at (6.5, 15), so it is drawn half a square to the left.
const FRAME = ['KkkkkkkkkkkkK', ...Array(10).fill('k.w.w.w.w.w.k'), 'k.o.o.o.o.o.k', 'k...........k', 'k...........k', 'K...........K'];
const AT = [6, 15], CLOTH = [2, 1];          // where the cloth's first row starts in the frame
const PICTURES = [
  ['uub...buu', 'uubBBBbuu', 'uBCCBCCBu', 'uBYzBzYBu', 'uBCCOCCBu', 'uuBCcCBuu', 'uuBcCcBuu', 'uuubBbuuu', 'uuuOuOuuu'],
  ['ccccccccc', 'ccclcccPc', 'cclLlclcc', 'cPcLclLlc', 'ccclLlccc', 'cclLcPccc', 'ccLcccccc', 'cLccccccc', 'ccccccccc'],
  ['SSSSWSSSS', 'SSSWgWSSS', 'SSWWWWWSS', 'SWWWWWWWS', 'SWgWgWgWS', 'SWgWgWgWS', 'SWgWgWgWS', 'WWWWWWWWW', 'ggggggggg'],
  ['RRRRRRRRR', 'rcrrrcrrr', 'rcrcrcrcr', 'rcccrcccr', 'rrrrrrrrr', 'cRcRcRcRc', 'RcRcRcRcR', 'cRcRcRcRc', 'RRRRRRRRR'],
];
const toPx = (rows, c0, r0) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c + c0, r + r0, COLORS[ch]]])));

// The loom as a prop, behind the companions: risen `reveal` rows out of the ground, `rows` of its
// picture woven, and the shuttle at `shuttle` (0..1 across its row; null when it's not out).
function loomProp(me, where, picture) {
  const frame = toPx(FRAME, -AT[0], -AT[1]), s = me.s;
  const loom = { kind: 'loom', owner: me, alpha: 1, reveal: 0, rows: 0, shuttle: null, ...where() };
  loom.draw = now => {
    Object.assign(loom, where());
    const woven = toPx(picture.slice(0, loom.rows), CLOTH[0] - AT[0], CLOTH[1] - AT[1]);
    const cells = new Set(woven.map(([c, r]) => `${c},${r}`));
    const px = [...frame.filter(([c, r]) => !cells.has(`${c},${r}`)), ...woven];
    if (loom.shuttle !== null) {
      const c = CLOTH[0] - AT[0] + Math.round(loom.shuttle * 8), r = CLOTH[1] - AT[1] + loom.rows;
      px.push([c - 1, r, COLORS.j], [c, r, COLORS.K], [c + 1, r, COLORS.j]);
    }
    blit(px.filter(([, r]) => r >= -loom.reveal), onPixel(loom.x - s / 2), loom.y, s, now, null);
  };
  props.add(loom);
  return loom;
}

export default {
  label: 'Weaves',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    const spot = besideHer(me, 13, 7);
    if (!spot) return;
    const side = spot.side, picture = pick(PICTURES);
    setShape(me, 'normal', 'front');
    await wait(200, g);
    let loom = null, stuck = null;
    try {
      // Her spear into the ground behind her, and the loom rises out of a shimmer of light.
      stuck = await plantSpear(g, -side * 9);
      loom = loomProp(me, spot.where, picture);
      sparkle(me, loom.x, loom.y - 6 * s, 8, 6);
      await animate(600, g, t => { loom.reveal = Math.ceil(easeOut(t) * FRAME.length); });
      // Side-on at it, she weaves: the shuttle across and back, a row at a time.
      setShape(me, 'side', 'side', side);
      p.eyes = side > 0 ? 'right' : 'left';
      await wait(250, g);
      for (let row = 0; row < picture.length; row++) {
        const way = row % 2 ? -1 : 1;
        await animate(260, g, t => {
          loom.shuttle = way > 0 ? t : 1 - t;
          holdAt(me, 1.25 + 0.25 * Math.sin(Math.PI * t), Math.PI / 2);
        });
        loom.shuttle = null;
        loom.rows = row + 1;                                   // the batten beats it into place
        holdAt(me, 1.0, Math.PI / 2);
        if (row % 3 === 2) fx.emit({ kind: 'square', x: loom.x + lerp(-4, 4, Math.random()) * s, y: loom.y - (14 - row) * s, vy: -4 * s, life: 400, size: 0.5, color: '#FFFFFF', fade: 0.8 });
        await wait(110, g);
      }
      // Done: she steps back to look it over, pleased.
      Object.assign(p, { armR: 'side', wrist: 0 });
      setShape(me, 'normal', 'front');
      await wait(300, g);
      p.eyes = 'closed';
      pulse(me, 'stretch');
      sparkle(me, loom.x, loom.y - 9 * s, 8, 5);
      fx.heart(me.x, me.y - 16 * s, s);
      await wait(900, g);
      p.eyes = side > 0 ? 'right' : 'left';
      await wait(600, g);
      // The loom sinks back into the light, and she takes up her spear.
      sparkle(me, loom.x, loom.y - 6 * s, 8, 6);
      await animate(500, g, t => { loom.reveal = Math.ceil((1 - t) * FRAME.length); loom.alpha = 1 - t * 0.5; });
      props.delete(loom); loom = null;
      await pullSpear(g, stuck); stuck = null;
    } finally {
      if (loom) props.delete(loom);
      if (stuck) props.delete(stuck);
      Object.assign(p, { armR: 'side', wrist: 0, grip: null, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
