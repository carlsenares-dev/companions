// Which squares of a picture are its eyes', and what each is drawn with: Map("column,row" -> tag). Asked of the engine
// by drawing it a second time with eyes in a color nothing else has, since an eye can be in the very color that is
// around it (Neko's highlight is in its coat's, Notion's whites are drawn once more under its eyes).
// Eyes that are part of the drawing are the letters that become others when they shut. A plain block of a body has squares of their own kind.
// Nothing for three: the mantis shrimp's letters are never there as such (what its eyes are drawn with goes by where it looks), the lucky
// cat's eyes are always shut, two arcs in its drawing, and Duke has none.
import { buildCompanion, shapesOf } from '../../engine/rig.js';

const REST = { sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', nod: 0, tail: 0, pace: 0, holdArm: 'R', wrist: 0, outfit: { head: 'none', body: 'none' } }, MARK = '#010203';

export function eyeSquares(design, { view = 'front', face = 1, eyes = 'center', eyeColors } = {}) {
  const { eyes: def, side, kind } = design.body, isDrawn = def?.style === 'none', letters = new Set(Object.keys(def?.closed || {}));
  const seen = colors => new Map(buildCompanion(design, { ...REST, eyes, eyeColors: colors, ...shapesOf(design)[view === 'front' ? 'normal' : 'side'], view, face }, 0).px.map(([c, r, tag]) => [`${c},${r}`, tag]));
  const squares = seen(eyeColors), those = which => new Map([...squares].filter(([square, tag]) => which(square, tag)));
  if (kind !== 'art') return those((square, tag) => tag === 'E');
  if (isDrawn) return those((square, tag) => tag[0] === '@' && letters.has(tag.replace(/^@[~^_+]?/, '')));
  const glow = def?.glow || side?.eye?.glow || eyeColors?.glow, marked = seen({ white: MARK, iris: MARK, ...(glow && { glow: MARK }) });
  return those(square => marked.get(square) === MARK);
}
