// Where a window that moves will be when the next picture is on the screen. The app sees the window where it is now, tells this page, the
// page draws, and only then the screen shows it: whoever stands on a window that is dragged would trail behind it, and so would its snow, and
// what we draw behind it would show through.
//
// createAhead() gives a function that takes the world as the app tells it and gives { world, again }: the same world with every window that has
// just moved, and the surfaces on it, as much further on as it goes in LAG at its pace, also out over a side of the screen. Everything that is drawn or takes a press goes by
// where the windows are in the world, so all of it is right without knowing about this. Such a window also has `ahead`, all that it covers from
// where it is now to there: whoever hides something behind a window goes by that, too (engine/weather/field.js, engine/cover.js). And its top edge has
// `told`, how high that is now: only when that is too close to the top of the screen for somebody, they are carried over it (clearsTop in
// engine/companion.js). One that is suddenly somewhere else, or as large as the screen, isn't on its way anywhere: it is where it is told to be, and
// has no `ahead`, and its next move counts from there.
//
// The window that a person drags has `look`, too (`look` in what the app tells says which one that is): where it really is, also beside the screen, and when the
// app saw it there. From that the runtime knows how it goes (World provider in runtime/README.md), and not from where we put it.
//
// A window that stands still again isn't told about any more, so whoever calls this calls it once more after `again` ms (null: no need to), with
// the same world: without a move for SETTLES it is taken to stand where it is, and after STOPS nothing has `ahead`.

export const LAG = 32;       // ms from the look at the windows to the picture on the screen (measured: the screen filmed while windows were dragged)
export const SETTLES = 40, STOPS = 100;
// The app looks at the windows at least this often while the mouse is down, and at most once a frame: what a move is said to
// have taken lies between the two (one that comes after a pause didn't take the pause).
const SLOWEST = 50, QUICKEST = 1000 / 60;
const FAR = 160;             // px: one that goes further than that from one look to the next jumps
// A slow window goes by a pixel or two from look to look, and its places are whole ones: the pace of a side is that of as many looks as it takes to go
// ENOUGH px the same way, at most LOOKS of them within LONGEST ms (a look at which it stood still counts too, but not one before a step of more than
// SMALL px: from there on it went at another pace). A fast one's is that of the last two, so it is right again soon after a turn. One that has gone
// less far has a pace only when it kept that up for STEADY ms and went LEAST px: a hand that holds a window nearly still shakes by a pixel or two, and
// nobody may shake twice as much for that.
const ENOUGH = 8, LOOKS = 9, LONGEST = 130, SMALL = 2, STEADY = 70, LEAST = 4;
const SIDES = ['l', 't', 'r', 'b'];

// The app tells a window only as far as it is on the screen: a side that is off it stands still there. Where its left and its right one really are is
// known by its top edge, which says where it begins and ends out there (engine/edges.js), `inset` px inside of the window's sides, as on any window.
function whole({ l, t, r, b }, top, inset, width) {
  const first = top?.[0], last = top?.at(-1), end = last && (last.to ?? (last.x2 + inset >= width ? last.x2 : null));
  return { l: l > 0 || !first ? l : beginOf(first) - inset, t, r: r < width || end == null ? r : end + inset, b };
}
const beginOf = s => s.from ?? s.x1;

// As large as what the screen has for windows: zoomed, or full screen.
const fills = ({ l, t, r, b }, { viewport: { width, height }, ceiling, floor }) => l <= 0 && t <= (ceiling ?? 0) && r >= width && b >= Math.min(height, floor?.y ?? height);

// `dpr()`: how many pixels the canvas has now for one of the page's.
export function createAhead(dpr = () => 1) {
  let inset = 0;
  let seen = new Map();      // window id -> { looks: where it was at the last looks at which it had moved ({ l, t, r, b, at }, the newest last), goes }
  // How far each side goes in LAG, in whole pixels of the canvas, or null.
  function goesOn(looks) {
    const last = looks.at(-1), pace = side => {
      let far = 0, n = 0, took = 0, stood = false;
      for (let k = 1; k < looks.length && Math.abs(far) < ENOUGH; k++) {
        const from = looks.at(-1 - k), step = looks.at(-k)[side] - from[side], since = last.at - from.at;
        if (k > 1 && since > LONGEST) break;
        if (!step) { stood = true; continue; }
        if (step * far < 0 || (stood && Math.abs(step) > SMALL)) break;
        far += step; n = k; took = since;
      }
      if (Math.abs(far) < ENOUGH && (Math.abs(far) < LEAST || took < STEADY)) return 0;
      return far / Math.max(QUICKEST * n, Math.min(SLOWEST * n, took));
    };
    const dots = dpr(), goes = Object.fromEntries(SIDES.map(side => [side, Math.round(Math.max(-FAR, Math.min(FAR, pace(side) * LAG)) * dots) / dots]));
    // (As wide or as high as it was, but for a pixel's rounding: its two sides go as one, or what lies on its edge would slip along it.)
    for (const [a, b] of [['l', 'r'], ['t', 'b']]) if (looks.every(q => Math.abs(q[b] - q[a] - (looks[0][b] - looks[0][a])) <= 1)) goes[b] = goes[a];
    return SIDES.some(side => goes[side]) ? goes : null;
  }
  return function ahead(world, now, cast = []) {
    const next = new Map(), moves = new Map(), windows = world.occluders ?? [], surfaces = world.surfaces ?? [], { look } = world;
    const bars = new Set(surfaces.filter(s => s.kind === 'bar').map(s => s.ownerId));      // (a Dock that slides in stops where it stops, and is told only now and then)
    const { width } = world.viewport, tops = new Map();                                    // window id -> its top edge, or the pieces of that
    for (const s of surfaces) if (s.kind === 'edge' && (s.edge ?? s.id) === `${s.ownerId}:top`) tops.set(s.ownerId, [...tops.get(s.ownerId) ?? [], s]);
    const one = windows.find(w => w.l > 0 && tops.has(w.id)), off = one ? beginOf(tops.get(one.id)[0]) - one.l : inset;
    if (Math.abs(off - inset) > 0.1) { inset = off; seen = new Map(); }                    // (the first window that tells: none of them went anywhere for that)
    let again = null;
    const occluders = windows.map(w => {
      const { l, t, r, b } = w, was = seen.get(w.id), before = was?.looks.at(-1);
      const here = { ...whole(w, tops.get(w.id), inset, width), at: now };
      if (look?.id === w.id) w = { ...w, look };
      let is = was;
      if (!before) is = { looks: [here], goes: null };
      else if (SIDES.some(side => before[side] !== here[side])) {
        const jumps = SIDES.some(side => Math.abs(here[side] - before[side]) > FAR) || (fills(here, world) && !fills(before, world));
        const looks = jumps ? [here] : [...was.looks.slice(1 - LOOKS), here];
        is = { looks, goes: jumps || bars.has(w.id) ? null : goesOn(looks) };
      }
      next.set(w.id, is);
      let { goes } = is;
      const rests = now - is.looks.at(-1).at;
      if (!goes || rests >= STOPS) return w;
      // Never predict an occupied window's sides past the screen or shrink it
      // under someone's feet. The next report can still take the support away.
      const on = spot => (spot?.base || spot?.ledge?.base || spot?.ledge)?.ownerId === w.id;
      if (cast.some(me => me.along?.ownerId === w.id || on(me.anchor) || on(me.dest))) {
        const dx = l <= 0 || r >= width || l + goes.l < 0 || r + goes.l > width ? 0 : goes.l;
        goes = { ...goes, l: dx, r: dx,
          t: Math.min(goes.t, Math.max(0, world.viewport.height - b)) };
      }
      again = Math.min(again ?? Infinity, (rests < SETTLES ? SETTLES : STOPS) - rests);
      const there = { l: Math.max(Math.min(l, 0), here.l + goes.l), t: t + goes.t, r: Math.min(Math.max(r, width), here.r + goes.r), b: b + goes.b };
      const all = { ...w, l: Math.min(l, there.l), t: Math.min(t, there.t), r: Math.max(r, there.r), b: Math.max(b, there.b) };
      if (rests >= SETTLES) return { ...w, ahead: all };
      moves.set(w.id, { goes, top: t });
      return { ...w, ...there, ahead: all };
    });
    seen = next;
    if (again === null) return { world: look ? { ...world, occluders } : world, again };
    return { world: { ...world, occluders, surfaces: moves.size ? along(surfaces, moves, width) : surfaces }, again };
  };
}

// The surfaces with those on windows that go somewhere gone there, too: a window's top edge (or its pieces, engine/edges.js) as its two sides go, what
// is inside a window as its left side does. An end that isn't the window's own stays: the screen's side, or a camera notch between two pieces.
function along(surfaces, moves, width) {
  const lasts = new Map(surfaces.map(s => [s.edge ?? s.id, s]));                            // edge -> its last piece
  return surfaces.flatMap(s => {
    const move = moves.get(s.ownerId);
    if (!move) return [s];
    const { goes } = move, edge = s.y === move.top, from = (s.from ?? s.x1) + goes.l, to = (s.to ?? s.x2) + (edge ? goes.r : goes.l);
    // (Where the window ends may be on the piece before the last one by then.)
    const end = lasts.get(s.edge ?? s.id), last = end === s, ends = (end.to ?? end.x2) + (edge ? goes.r : goes.l);
    const x1 = Math.max(from, s.from == null ? 0 : s.x1), x2 = last ? Math.min(to, s.to == null ? width : s.x2) : Math.min(s.x2, ends);
    if (x2 <= x1) return [];
    const { pill } = s;
    return [{ ...s, x1, x2, y: s.y + goes.t, ...(goes.t && { told: s.y }), from: from < x1 ? from : undefined, to: to > x2 && (last || s.to != null) ? to : undefined,
      ...(edge && s.room != null && { room: s.room + goes.t }), ...(pill && { pill: { l: pill.l + goes.l, t: pill.t + goes.t, r: pill.r + goes.l, b: pill.b + goes.t } }) }];
  });
}
