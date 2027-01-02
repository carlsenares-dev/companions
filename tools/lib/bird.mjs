// A small bird with animations somebody drew for it, of each kind of body, for tests of what plays them (engine/plays.js).
import { MADE_DEFAULTS } from '../../engine/made-moves.js';

// A figure `w` wide and `h` high (its beak on the right), `mark` in its middle tells the pictures apart.
export const figure = (w, h, mark = 'a') => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (
  (r === 0 || r === h - 1) && (c === 0 || c === w - 1) ? '.' : r === 1 && c === w - 1 ? 'o' : r > 1 && c > 1 && c < w - 2 ? mark : 'a')).join(''));
export const KINDS = { legs: { cols: [2, 5], color: '#E08020' }, noLegs: { style: 'none', length: 0 }, floats: { style: 'none', length: 3 } };
const LOOK = { arms: false, legs: [], hanging: false, eyes: [] };
let made = 0;
// kind: its body. odd: one square wider. plays: { as, view, size: [w, h], ms: [...], ... }, their looks are added here.
export function bird(kind, plays, { odd = false, skins, moves, body = {} } = {}) {
  const w = odd ? 9 : 8, front = {}, side = {}, id = `my-bird${String(++made).padStart(8, '0')}`;
  const all = plays.map(({ as, view = 'front', size: [pw, ph] = [w + 4, 10], ms = [130, 130, 130], ...more }, k) => {
    const own = `my-play${String(k).padStart(8, '0')}`;
    ms.forEach((_, i) => { (view === 'side' ? side : front)[`${own}-${i}`] = { art: figure(pw, ph, 'abckm'[i % 5]), ...LOOK, ...(view === 'side' && { tail: false }) }; });
    return { id: own, label: `Play ${k}`, as, view, steps: ms.map((t, i) => [`${own}-${i}`, t]), ...{ walk: { stride: 6 }, idle: { times: 2 }, attack: { hit: ms.length - 1 } }[as], ...more };
  });
  return { id, name: 'Bird', group: 'Yours', about: '', outfits: ['head'], ...(skins && { skins }), ...(plays.length && { plays: all }),
    moves: moves ?? { ...MADE_DEFAULTS[kind], idle: [] },
    body: { kind: 'art', art: figure(w, 7), palette: { a: '#3F8F6B', b: '#FF5FA2', c: '#F0E0A0', k: '#1C2B24', m: '#8050C0', o: '#E08020' }, eyes: { style: 'none', at: [] }, legs: KINDS[kind],
      variants: front, side: { art: figure(w, 7), eyes: [], legs: kind === 'legs' ? [2, 5] : [], variants: side }, ...body } };
}
