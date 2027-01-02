// A window's top edge as the desktop tells it (to_world_in and around_cutouts in desktop/src-tauri/src/system/mod.rs): what of it is on the page
// from its left side to W, cut into pieces where a camera notch [left, bottom, right] is less than REACH above it. `from` is where the whole edge
// begins, where that isn't at x1, `to` where it ends, when that is past W, and `edge` which one a later piece belongs to.
//   edgesOf({ id: 'win:1', l: 100, t: 200, r: 900 }, { W: 1512, notch: [660, 33, 850] })
export const INSET = 4, REACH = 400;                         // (the edge is a little shorter than the window)

export function edgesOf({ id: ownerId, l, t: y, r }, { W, notch = null }) {
  const id = `${ownerId}:top`, from = l + INSET, to = r - INSET, x1 = Math.max(0, from), x2 = Math.min(W, to);
  if (x2 <= x1) return [];
  let pieces = [{ x1, x2 }];
  if (notch && x1 < notch[2] && x2 > notch[0] && y > 0 && y - notch[1] < REACH) {
    const [left, bottom, right] = notch, room = y - bottom;
    pieces = [{ x1, x2: left, inside: true }, { x1: Math.max(x1, left), x2: Math.min(x2, right), room }, { x1: right, x2, inside: true }]
      .filter(piece => piece.x2 > piece.x1 && (piece.room ?? 1) >= 1);
  }
  return pieces.map((piece, k) => ({ id: k ? `${ownerId}:${k}:top` : id, ownerId, kind: 'edge', y, weight: 2, ...piece,
    ...(piece.x1 > from && { from }), ...(to > W && { to }), ...(k && { edge: id }) }));
}
