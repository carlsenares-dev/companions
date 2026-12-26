// Edges in pieces, and bars that come and go: what a host tells of surfaces that a place on them has to follow.
//
// A host can cut a window's edge in pieces (around a camera notch) and ends it where the screen does. Then `edge` says which edge a surface is a
// piece of (the id of its first piece), and `from` where that whole edge begins, also off the screen; without them the surface is all of its edge.
// (`to`: where it ends, when that is off the screen. The snow asks for it.) A place is so far from its piece's x1 ({ ledge, dx }), and a piece's
// x1 can stand still while the window goes. So with every new world the places in here are put right: as far from the beginning of the edge as
// before, on the piece that is there now.
//
// And the top of a bar that comes and goes at the bottom of the screen (a Dock or a taskbar that hides itself) is a surface of the kind 'bar',
// over the floor, while it shows. It takes up what is on the floor there, and brings it back when it goes. What a host tells of on it (a Dock's
// icons) goes up and down with it: whoever is on one of those goes over to its top when that one is gone, and to the floor along with the bar. A
// host sees all this only now and then on its way, so who is taken up or down goes there bit by bit (`slides`: follow in the runtime). A bar can get
// wider and narrower at both ends while somebody is on it (a Dock that magnifies its icons): they stay where they are then, as long as it is under them.
//
// No website has either (web/build.mjs leaves this file out).
import { env, clamp } from './core.js';
import { FLOOR, ledgeOf } from './world.js';

export const placesHeld = [];                                  // functions that give lists of places (companion.js, stage.js)

let geometry = new Map(), cut = false;                         // id -> surface, as the world told it last; cut: some are pieces, or bars
let bars = [];
const edgeOf = g => g.edge ?? g.id, beginOf = g => g.from ?? g.x1;
// The piece of an edge at x, else the nearest one to it, null when the edge is gone. `id`: the one to take where two meet.
function pieceAt(edge, x, id) {
  let best = null, least = Infinity;
  for (const g of geometry.values()) {
    if (edgeOf(g) !== edge) continue;
    const off = Math.max(g.x1 - x, x - g.x2, 0);
    if (off < least || (off === least && g.id === id)) { best = g; least = off; }
  }
  return best;
}
// The bar that a surface is the top of, or is on.
const barOf = (g, among = bars) => (g.ownerId == null ? null : among.find(bar => bar.ownerId === g.ownerId) ?? null);
export const comesAndGoes = ledge => !!barOf(ledge);
const goOver = (place, ledge, x) => Object.assign(place, { ledge, dx: x - ledge.geom().x1, slides: true });

// The world is a new one (refreshWorld in world.js).
export function newWorld(now) {
  const before = geometry, wasCut = cut, barsBefore = bars;
  geometry = now;
  bars = [...now.values()].filter(g => g.kind === 'bar');
  cut = bars.length > 0 || [...now.values()].some(g => g.edge || g.from != null);
  if (!cut && !wasCut) return;
  const floor = FLOOR.geom().x1;
  for (const place of new Set(placesHeld.flatMap(list => [...list()]))) {
    if (place?.ledge === FLOOR && place.dx != null) {
      const x = floor + place.dx, bar = bars.find(g => x >= g.x1 && x <= g.x2);
      if (bar) goOver(place, ledgeOf(bar), x);
      continue;
    }
    const was = place?.dx != null && before.get(place.ledge?.id);
    if (was && barOf(was, barsBefore) && (was.kind === 'bar' || was.kind === 'edge')) {
      const x = was.x1 + place.dx, is = now.get(was.id), bar = barOf(was);
      if (!is) goOver(place, bar ? ledgeOf(bar) : FLOOR, bar ? clamp(x, bar.x1, bar.x2) : x);
      else if (is.kind === 'bar' && is.x2 - is.x1 !== was.x2 - was.x1) place.dx = clamp(x, is.x1, is.x2) - is.x1;
      continue;
    }
    const is = was && pieceAt(edgeOf(was), was.x1);
    if (!is) continue;
    const x = beginOf(is) + was.x1 + place.dx - beginOf(was), piece = pieceAt(edgeOf(was), x, was.id);
    if (piece.id !== was.id) place.ledge = ledgeOf(piece);
    place.dx = x - piece.x1;
  }
}
// The pieces of its edge that are under a body from l to r: just the surface itself, where edges aren't cut.
export function piecesUnder(ledge, l, r) {
  const g = cut && geometry.get(ledge.id);
  return g ? [...geometry.values()].filter(q => edgeOf(q) === edgeOf(g) && q.x1 < r && q.x2 > l).map(ledgeOf) : [ledge];
}
// A surface for a move along it: its x1 stays where it is on the edge, so what is so far from there now is so all the way, whichever piece it is
// on, and its x2 is where the whole edge ends. pieceAt(x) is the surface itself, the piece of it that is at x now. (One that has another
// name now goes on as that does, by its old handle: goOnAs in world.js.)
export function alongEdge(ledge) {
  const g = ledge !== FLOOR && geometry.get(ledge.id);
  if (!g || ledge.pieceAt || ledge.goesOnAs) return ledge;
  const edge = edgeOf(g), off = g.x1 - beginOf(g);
  return Object.assign(Object.create(ledge), {
    geom() {
      const now = pieceAt(edge, env.W);
      return !now ? ledge.geom() : { ...(geometry.get(ledge.id) ?? now), x1: beginOf(now) + off, x2: now.x2 };
    },
    pieceAt(x) { const now = pieceAt(edge, x); return now ? ledgeOf(now) : ledge; },
  });
}
