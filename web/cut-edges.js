// What the website has of engine/edges.js: an edge of a page is in one piece, but something can lie over its beginning (a menu that opens, a
// banner), and then it begins further on. `from` says where it begins without that (freeSpan in page-world.js). A place is so far from its
// edge's x1 ({ ledge, dx }): here the places are put right with every new world, so whoever is further along the edge stays where it is.
let told = new Map();                                          // id -> surface, as the page told it last
const cuts = new Map();                                        // id -> how much of its beginning was covered when it was there last, if any
const cutBy = g => g.x1 - (g.from ?? g.x1);

export const placesHeld = [];                                  // functions that give lists of places (companion.js, stage.js)
export function newWorld(now) {
  told = now;
  for (const place of new Set(placesHeld.flatMap(list => [...list()]))) {
    const is = now.get(place?.ledge?.id);
    if (is && place.dx != null) place.dx += (cuts.get(is.id) ?? 0) - cutBy(is);
  }
  for (const g of now.values()) if (cutBy(g)) cuts.set(g.id, cutBy(g)); else cuts.delete(g.id);
}
// A surface for a move along it: its x1 stays where it is on the edge, whatever covers its beginning on the way.
export function alongEdge(ledge) {
  const g = told.get(ledge.id), off = g && cutBy(g);
  return !g || ledge.pieceAt ? ledge : Object.assign(Object.create(ledge), {
    geom() { const now = ledge.geom(); return now && { ...now, x1: now.x1 - cutBy(now) + off }; },
    pieceAt: () => ledge,
  });
}
export const piecesUnder = ledge => [ledge], comesAndGoes = () => false;
