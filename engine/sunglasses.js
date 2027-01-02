// What a companion's sunglasses are made of. Black, as everybody's are; something lighter only where black wouldn't show:
// on a face as dark as they are (Tux). That goes by the face as its look draws it, in whatever skin and with all that a
// person painted on it, from the front and from the side, so they stay the same ones while it turns.
import { buildCompanion, shapesOf } from './rig.js';
import { apart } from './color.js';
import { colorOf } from './pixels.js';

export const DARK_GLASSES = '#121212', LIGHT_GLASSES = '#5B6F94';
const GLINT = '#C4E8FF';
const STANDS_OUT = 0.15;         // how far apart two colors have to look where they meet (color.js), to be two things
const ENOUGH = 0.58;             // how much of what is around black ones has to stand out from them
const FEW = 4;                   // (fewer squares than that around them are no face: a snail's are up on its stalks)
const MOMENTS = [0, 900, 2300];  // (a skin that moves is looked at more than once)

// The colors around the sunglasses on its face, in both views.
function facesIn(look, design) {
  const figure = look.design || design;
  return ['front', 'side'].map(view => {
    const { px } = buildCompanion(figure, { ...shapesOf(figure)[view === 'side' ? 'side' : 'normal'], view, face: 1, eyes: 'center', legs: 'stand', armL: 'side', armR: 'side',
      glasses: true, eyeColors: { shades: LIGHT_GLASSES }, extra: look.extra }, 0);
    const at = new Map(px.map(q => [`${q[0]},${q[1]}`, q])), isGlass = q => q[2] === LIGHT_GLASSES || q[2] === GLINT, beside = [];
    for (const q of at.values()) if (q[2] === LIGHT_GLASSES) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = at.get(`${q[0] + x},${q[1] + y}`);
      if (next && !isGlass(next)) beside.push(next);
    }
    return beside.length < FEW ? [] : beside.flatMap(([c, r, tag, ink]) => MOMENTS.map(now => colorOf(tag, c, r, now, look, ink).slice(0, 7)));
  });
}
// How much of that stands out from such glasses (0 to 1), in the view where it's less.
const showing = (faces, glasses) => Math.min(...faces.map(around => (around.length ? around.filter(color => apart(color, glasses) >= STANDS_OUT).length / around.length : 1)));

const made = new WeakMap();
// The eye colors it's drawn with in that look ("eyeColors" of a pose: rig.js), and while it wears sunglasses what those are made of
// (`shades`), where that isn't black. (Websites have web/sunglasses-later.js in the place of this file.)
export function eyeColorsIn(look, design, glasses) {
  if (!glasses) return look.eyes;
  if (!made.has(look)) {
    const faces = facesIn(look, design), dark = showing(faces, DARK_GLASSES);
    made.set(look, dark >= ENOUGH || dark >= showing(faces, LIGHT_GLASSES) ? look.eyes : { ...look.eyes, shades: LIGHT_GLASSES });
  }
  return made.get(look);
}
