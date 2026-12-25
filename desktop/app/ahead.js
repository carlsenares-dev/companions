// Where a window that moves will be when the next picture is on the screen. What we draw behind it (the snow on another window's
// edge) would show through for that moment: the app sees the window where it is now, tells this page, the page draws, and only
// then the screen shows it.
//
// createAhead() gives a function that takes the windows as the app tells them ({ id, z, l, t, r, b } each) and gives them back,
// those that have just moved with `ahead`: the same window, further on each side by as far as that side will go in LAG at its
// pace. Never less far: on the side it comes from it stays what it is. Whoever hides something behind a window goes by `ahead`
// (engine/weather/field.js, engine/cover.js); everything else goes by where it is. One that is suddenly somewhere else, or as large as
// the screen, isn't on its way anywhere: it has none.
//
// A window that stands still again isn't told about any more, so whoever calls this calls it once more after STOPS, with the
// same windows: then none has it.

export const LAG = 50;       // ms from the look at the windows to the picture on the screen
export const STOPS = 100;    // ms without a move, and it stands still
// The app looks at the windows at least this often while the mouse is down, and at most once a frame: what a move is said to
// have taken lies between the two (one that comes after a pause didn't take the pause).
const SLOWEST = 50, QUICKEST = 1000 / 60;
const FAR = 160;             // px: no further ahead than that, and a side that goes further from one look to the next has jumped

export function createAhead() {
  let seen = new Map();      // id -> { l, t, r, b, at (when it last moved), ahead (of that move, while it lasts) }
  return function ahead(windows, now) {
    const next = new Map(), out = windows.map(w => {
      const { l, t, r, b } = w, was = seen.get(w.id) ?? { l, t, r, b, at: now, ahead: null };
      let is = was;
      if (was.l !== l || was.t !== t || was.r !== r || was.b !== b) {
        const times = LAG / Math.max(QUICKEST, Math.min(SLOWEST, now - was.at)), goes = far => Math.max(-FAR, Math.min(FAR, far * times));
        const jumped = [l - was.l, t - was.t, r - was.r, b - was.b].some(far => Math.abs(far) > FAR);
        is = { l, t, r, b, at: now, ahead: jumped ? null : { l: l + Math.min(0, goes(l - was.l)), t: t + Math.min(0, goes(t - was.t)), r: r + Math.max(0, goes(r - was.r)), b: b + Math.max(0, goes(b - was.b)) } };
      } else if (was.ahead && now - was.at >= STOPS) is = { ...was, ahead: null };        // (told again before that, for something else, it is still on its way)
      next.set(w.id, is);
      return is.ahead ? { ...w, ahead: { ...w, ...is.ahead } } : w;
    });
    seen = next;
    return out;
  };
}
