// The companion's own figure as a drawing: what somebody begins with who draws on it in an animation with several things in it.
//
//   const poses = createPoses(design, figures)       design: the companion, one with a drawing.  figures: figure-pictures.js
//   poses.has(view)             whether it can be seen from there
//   poses.how                   what pointAt needs to know of its drawings: { under: { front, side }, faces }
//   poses.most(view)            how large a drawing of it can be, [columns, rows]: 48, and 47 wide where its main drawing is odd, since the one that plays it
//                               needs a column more there
//   poses.drawn(step)           what is seen of it in a step without a drawing: { made, at }, or null: it can't be drawn from there. made: for drawnAs() in
//                               scene-acts.js; its letters follow the companion's, so it goes on wearing its skins and blinking. at: where that has to
//                               be, so that every square stays where it was, also where the step is turned, sized or seated. (Its joints are at rest.)
//   poses.boxOf(step)           how far that figure goes, [left, right, up, down] in squares from its feet or its seat
import { atRest, laidFlat, mainOf, standsAtRest } from '../../engine/at-rest.js';
import { LARGEST, PAINT_LETTERS } from '../../engine/made-source.js';
import { heightUnder } from '../../engine/play-pictures.js';
import { buildCompanion } from '../../engine/rig.js';
import { pointAt } from '../../engine/scene-times.js';
import { lookFor } from '../../engine/skins.js';
import { viewIn } from './scene-acts.js';
import { solid } from './figure-pictures.js';

export function createPoses(design, figures) {
  const { body } = design, VIEWS = ['front', 'side'].filter(view => mainOf(design, view)), how = { under: Object.fromEntries(VIEWS.map(view => [view, heightUnder(design, view)])), faces: body.faces };
  const known = {};
  // { drawing, colors, follows, was, up: how high its lowest row is over its feet or its seat, middle: how high the point is that it's turned about }.
  function posed(view, sits) {
    const key = `${view} ${!!sits}`;
    if (known[key] !== undefined) return known[key];
    const stands = VIEWS.includes(view) ? figures.standing(view) : null;
    if (!stands) return (known[key] = null);
    const rest = standsAtRest(design, view), rig = sits ? buildCompanion(rest.design, { ...rest.pose, sit: true }, 0) : atRest(design, view).rig, middle = -(rig.level?.[1] ?? (rig.top + rig.bottom + 1) / 2);
    if (!sits) return (known[key] = { drawing: { art: stands.art }, ...figures.begun(view), up: how.under[view], middle });
    // Seated: its squares with the letters it has standing. Only what isn't to be seen then has a new one.
    const squares = [...laidFlat(rig, lookFor(design)).values()], cs = squares.map(q => q.c), rs = squares.map(q => q.r), lowest = Math.max(...rs), h = lowest - Math.min(...rs) + 1;
    let w = stands.art[0].length;
    while (-Math.floor(w / 2) > Math.min(...cs) || w - 1 - Math.floor(w / 2) < Math.max(...cs)) w += 2;
    if (w > LARGEST || h > LARGEST) return (known[key] = null);
    const { colors, follows, was } = figures.begun(view), rows = Array.from({ length: h }, () => Array(w).fill('.'));
    for (const { c, r, tag, color } of squares) {
      const its = Object.keys(colors).filter(ch => solid(colors[ch]) === color), to = tag[0] === '@' && Object.hasOwn(body.palette ?? {}, tag.slice(1)) ? tag.slice(1) : null;
      let ch = its.find(one => follows[one] === tag.slice(1)) ?? its[0];
      if (!ch) { ch = [...PAINT_LETTERS].find(one => !Object.hasOwn(colors, one)); colors[ch] = color; if (to) follows[ch] = to; }
      rows[r - lowest + h - 1][c + Math.floor(w / 2)] = ch;
    }
    return (known[key] = { drawing: { art: rows.map(row => row.join('')) }, colors, follows, was, up: -1 - lowest, middle });
  }
  return {
    how, has: view => VIEWS.includes(view), most: view => [LARGEST - mainOf(design, view)[0].length % 2, LARGEST],
    drawn(step) {
      const view = viewIn(step), pose = posed(view, step.sit);
      if (!pose) return null;
      const { drawing, colors, follows, was, up, middle } = pose, { art } = drawing, sheet = { view, pictures: [{ ...drawing, finds: true }], colors, follows, was }, w = art[0].length, h = art.length;
      const [one] = sheet.pictures, head = figures.headFor(sheet, one), { view: _, ...on } = figures.madeOn(view, follows);
      const shows = { at: step.at, turn: step.turn, size: step.size, by: step.by, self: true, mirrored: !!step.left && (view === 'side' || body.faces === 'right') };
      // (The engine turns its figure about the middle of what the rig draws, a drawing about its own middle.)
      const was0 = pointAt(-Math.floor(w / 2), up, { ...shows, w: 0, h: 2 * middle }), is = pointAt(0, 0, { ...shows, at: [0, 0], w, h, under: how.under[view] });
      return { made: { view, on, colors, follows, was, drawing: { art, ...(head && { head }), set: false } }, at: [0, 1].map(axis => was0[axis] - is[axis]) };
    },
    boxOf(step) { const pose = posed(viewIn(step), step.sit), w = pose?.drawing.art[0].length ?? 10; return pose ? [-Math.floor(w / 2), w - Math.floor(w / 2), pose.up + pose.drawing.art.length, pose.up] : [-5, 5, 10, 0]; },
  };
}
