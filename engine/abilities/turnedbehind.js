// What is drawn behind a companion ("behind" in its look: wings, a tail), turned at a joint for a while: wings that fold, a tail that
// wags. turns: for each of its drawings there, in their order, { at: [column, row], angle } (the joint in its drawing, and how far, in
// radians), or nothing for one that stays. To be put in `pose.behindTurns`, anew for every other angle. It brings along what takes those
// drawings apart (`apart`, which the rig asks), so nobody else's page has to have that. (In an object, as a function right in the pose
// would be asked too early: drawingOf in companion.js.) Not an ability itself.
export const turnedBehind = turns => ({ ...turns, apart });

function apart({ list, drawings, beside, row, word, grids, limbSquare }) {
  const behind = [], behindLimbs = [];
  for (const [i, part] of list.entries()) {
    const [c, r, rows] = part, turn = this[i];
    if (!turn?.angle) { behind.push(...drawings([part], beside, word, i)); continue; }
    const inks = grids?.[`${word}.${i}`], n = rows.length, w = Math.max(...rows.map(line => line.length)), px = [], pivot = [beside(turn.at[0]), row(turn.at[1])];
    for (let k = 0; k < n; k++) for (let j = 0; j < rows[k].length; j++) limbSquare(px, j, k, rows, inks, k, rows[k].length, false);
    behindLimbs.push({ w, n, px, pivot, ox: beside(c) - pivot[0], oy: row(r) - pivot[1], angle: turn.angle, layer: 'back' });
  }
  return { behind, behindLimbs };
}
