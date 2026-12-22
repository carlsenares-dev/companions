// Which squares of a picture are its eyes', and what each is drawn with: Map("column,row" -> tag). Asked of the engine
// by drawing it a second time with eyes in a color nothing else has, since an eye can be in the very color that is
// around it (Neko's highlight is in its coat's, Notion's whites are drawn once more under its eyes).
// Eyes that are part of the drawing are the letters that become others when they shut.
import { buildCompanion, shapesOf } from '../../engine/rig.js';

const REST = { sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', nod: 0, tail: 0, pace: 0, holdArm: 'R', wrist: 0, outfit: { head: 'none', body: 'none' } }, MARK = '#010203';

export function eyeSquares(design, { view = 'front', face = 1, eyes = 'center', eyeColors } = {}) {
  const { eyes: def, side, kind } = design.body, isDrawn = def?.style === 'none' || kind !== 'art', letters = new Set(Object.keys(def?.closed || {}));
  const seen = colors => new Map(buildCompanion(design, { ...REST, eyes, eyeColors: colors, ...shapesOf(design)[view === 'front' ? 'normal' : 'side'], view, face }, 0).px.map(([c, r, tag]) => [`${c},${r}`, tag]));
  const glow = def?.glow || side?.eye?.glow || eyeColors?.glow, marked = isDrawn ? null : seen({ white: MARK, iris: MARK, ...(glow && { glow: MARK }) });
  return new Map([...seen(eyeColors)].filter(([square, tag]) => (isDrawn ? tag[0] === '@' && letters.has(tag.replace(/^@[~^_+]?/, '')) : marked.get(square) === MARK)));
}
