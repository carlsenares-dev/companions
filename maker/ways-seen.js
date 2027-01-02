// From where a companion is seen on its own ways through the air ("travel" in its moves). Pictures of it flying are made for
// one view and show only while it's seen from there, so this says which views the editor offers for them (editor/play-work.js),
// and which way the live preview takes to show them (stage-loop.js).
//
//   seenOn(way, hasSide)            the views it's seen from on that way, the usual one first. hasSide: whether it has a drawing
//                                   for the side
//   wayFor(ways, view, hasSide)     the first of them on which it's seen from that view, or undefined
//   goesUpright(way, view)          whether it's seen from that view only where it goes straight up or down
//
// None of this is read from a way's file, it's measured: tools/ways-seen.test.mjs flies each of our companions, and one that
// somebody made for each way there is, from both sides, and looks at what the preview shows. A way that turns to the side has to
// be here. One that isn't here is seen from the front.

// It turns to the side for a trip across.
const ASIDE = new Set(['fly', 'beeline', 'wingflight', 'arrowflight', 'waft', 'starfloat', 'shootingstar', 'rainbowslide']);
// Straight up or down, or only a step aside, it's seen from the front. (Those that come down go up in another way first.)
const UPRIGHT = new Set(['waft', 'starfloat', 'shootingstar', 'driftdown', 'twirldown', 'flowerlift']);
// It turns to the side in the middle of the way only.
const TURNS = new Set(['rainbowslide']);
// It has a look of its own there, which goes before every picture.
const COVERED = new Set(['flutterdown']);

export function seenOn(way, hasSide) {
  const aside = hasSide && ASIDE.has(way);
  return [...(aside ? ['side'] : []), ...(COVERED.has(way) || (aside && !UPRIGHT.has(way) && !TURNS.has(way)) ? [] : ['front'])];
}
export const wayFor = (ways, view, hasSide) => ways.find(way => seenOn(way, hasSide).includes(view));
export const goesUpright = (way, view) => view === 'front' && UPRIGHT.has(way);
