// A player skin, from the file a person picked to a companion:
//
//   const result = await openSkin(bytes);
//   if (result.design) ...          // { design, source, notes }
//   else if (result.unsure) ...     // { unsure: { code, text } }: ask, then openSkin(bytes, { confirmed: true })
//   else result.refused             // { code, text }
//
// Nothing leaves the page: the file is checked (file.js), decoded (png.js), brought to 64 wide and
// read (read.js), and drawn (maker/plans/player.js), all here. The design is its body with "plan":
// "player"; before it runs it gets an id and a name, and its moves from applyPlan (engine/plans.js).

import { addedTo } from '../../engine/made-file.js';
import { build } from '../plans/player.js';
import { checkSkinFile, PROBLEMS, SkinFileError } from './file.js';
import { decodePng, encodePng } from './png.js';
import { looksLikeSkin, normalize, readSkin } from './read.js';

export { checkSkinFile, decodePng, encodePng, looksLikeSkin, normalize, readSkin };

// Which version of the import made a design ("by" in its source). It goes up when the same skin would
// come out better, so that saved companions can be made again from the picture they keep.
export const SKIN_BY = 1;
export const SKIN_MACOS = 'macOS 13.3+';

const TEXTS = {
  ...PROBLEMS,
  'too-old': `This needs a newer browser. On a Mac, update macOS. (${SKIN_MACOS})`,
  'not-skin': 'This is a picture, not a player skin.',
  unsure: "This may be a picture and not a player skin. If it's a skin, go on.",
};
const refuse = code => ({ refused: { code, text: TEXTS[code] } });

// bytes: the file, a Uint8Array.
//   decode     turns the checked PNG's bytes into a picture, { width, height, data } or a promise for it
//              (decodePng unless given; it gives the same pixels everywhere, a canvas doesn't)
//   eyes       "auto", "none", or its left eye on the face, { c, r, w, h } (column, row, width, height), with the right one as
//              `other` when it isn't the left one mirrored
//   arms       "auto", "wide" or "slim"
//   confirmed  a person said it is a skin, after an "unsure"
//   painted, colors, follows   what a person colored on it, over the picture (build in maker/plans/player.js)
//   plays, picks               their own animations for it, and which of them it uses (engine/made-file.js): only kept
//              What can't be kept of these five is left out (addedTo in engine/made-file.js), and the source has what is left
// Returns a promise for one of the three outcomes above. The codes of `refused`: "too-big", "not-png",
// "size", "damaged", "too-old" (it can't unpack or pack a PNG: Safari before 16.4), "not-skin". A wrong `eyes` or `arms` is a RangeError.
//
// source is what's kept with the companion: the picture 64 wide, only its pixels, as a PNG in base64,
// and the choices as they were given, with the last five only where there are any. The design is made from
// exactly those pixels, so opening them again with the same choices gives the same design (reopenSkin).
export async function openSkin(bytes, { decode = decodePng, eyes = 'auto', arms = 'auto', confirmed = false, painted, colors, follows, plays, picks } = {}) {
  let normal;
  try {
    const { width, height, png } = checkSkinFile(bytes);
    if (typeof CompressionStream === 'undefined' || (decode === decodePng && typeof DecompressionStream === 'undefined')) return refuse('too-old');
    const picture = await decode(png);
    if (picture.width !== width || picture.height !== height) throw new SkinFileError('damaged');
    normal = normalize(picture);
  } catch (err) {
    return refuse(err instanceof SkinFileError ? err.code : 'damaged');
  }
  const verdict = looksLikeSkin(normal);
  if (verdict === 'no') return refuse('not-skin');
  if (verdict === 'unsure' && !confirmed) return { unsure: { code: 'unsure', text: TEXTS.unsure } };
  const added = addedTo({ painted, colors, follows, plays, picks }), { design, notes } = build(readSkin(normal, { eyes, arms }), added);
  const skin = toBase64(await encodePng(normal));
  return { design, source: { plan: 'player', by: SKIN_BY, skin, eyes: typeof eyes === 'string' ? eyes : notes.patch, arms, ...added }, notes };
}

// The skin of a source once more, with everything kept beside its picture. changes: what is another choice now.
export const reopenSkin = (source, changes = {}) => openSkin(skinBytes(source), { ...source, ...changes, confirmed: true });

const toBase64 = bytes => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
// The bytes of a source's skin, to open it again.
export const skinBytes = source => Uint8Array.from(atob(source.skin), ch => ch.charCodeAt(0));
