// What is under a companion: asked of the browser, whose hit test (elementsFromPoint) says what is on top at a point with
// every CSS feature and however large the page is. The walk over the page (page-scan.js) knows the places; this knows
// whether a control of the page is there, whatever the walk saw of it. Nobody stays over one: the click would be theirs.
//
//   const under = createUnder(doc, dom, ours, now);   // ours(el): whether it's the companions' own; now(): ms
//   under.topAt(x, y);          // the page's topmost element there
//   under.controlAt(x, y);      // true: a control of the page takes the click there; false: none does; undefined: nothing is there
//   under.corner(places);       // first free [left, top] for the settings button, if any
//   under.frame(...);           // once a frame: a few questions. Where a control was found: [{ x, y }, ...], for the engine to
//                               // keep off (runtime/README.md, `busy`)
//   under.back();               // nobody was asked for a while (a pause): those who rest come first
//
// One question costs 2 to 8 µs on an ordinary page, 0.4 ms over a flat list of 20,000 rows and 2 ms over as many boxes
// placed one by one. So a frame has a time for them besides their number, and where they cost a lot the answers come later.

// What takes a click itself, also what opens our own settings. (A page that hears every click at its root isn't one large button.)
export const CONTROL = '[data-companions-settings],a[*|href],button,input,select,textarea,label,summary,iframe,object,embed,area,[controls],[role$=button],[role$=box],[role^=menuitem],[role=link],[role=radio],[role=switch],[role=tab],[role=option],[role=slider],[role=treeitem],:is([onclick],[tabindex]:not([tabindex^="-"])):not(html,body)';
const DEEP = 512;             // levels up the page, and shadow roots down into it
export const STEP = 16;       // px between two points of the floor: no control that is meant to be hit is smaller
export const TALL_BODY = 16;  // rows of a tall companion (most have 9 to 16)
const AGAIN = 150;            // ms until a point with a control is asked about again: it may only have passed by, or be gone
const EACH = 24;              // questions a frame
const FRAME = 0.25;           // ms a frame for them
const START = 4;              // ms for the places at the start
const FIRST = 300;            // ms after a pause in which only those who rest are asked about

// Every point asked about is a whole pixel, and stands for it (busyIn in engine/world.js): browsers round a point, and the
// pixel a button only begins in is the button to them, also under one that stands on its top. The pixel so far (0 to 1)
// along a box, of those that are all in it:
const pixel = (from, to, part) => Math.ceil(from) + Math.floor(part * (Math.floor(to) - Math.ceil(from)));
const whole = (from, to) => Math.floor(to) > Math.ceil(from);     // (whether it has one at all)
const within = (q, r) => q.x >= r.l && q.x + 1 <= r.r && q.y >= r.t && q.y + 1 <= r.b;

export function createUnder(doc, dom, ours, now) {
  let credit = 0, count = 0, turn = true, seen;   // credit: ms left of this frame's (below 0: the last question took longer)
  let back = false, first = 0;       // first: until then the queue waits, but for what was found under one that rests
  // The points to ask about: { x, y, t (when it last was, 0: never), busy (a control is there for sure) }. Those of the floor
  // and the places come with each look at the page; whichever has no control goes.
  let points = [];

  // (For a shadow root browsers may tell of what is around it too.)
  const topAt = (x, y, root = doc) => root.elementsFromPoint(x, y).find(e => !ours(e) && dom.getRootNode(e) === root);
  function controlAt(x, y) {
    try {
      let el = topAt(x, y), deep = 0, inside = el;
      if (!el) return;
      while (inside && deep++ < DEEP) { el = inside; inside = dom.shadowRoot(el) && topAt(x, y, dom.shadowRoot(el)); }
      // (A hand all over the page says nothing. A component that keeps its inside to itself may have a button there; one the
      // page never defined is a plain box.)
      const hand = n => dom.style(n).cursor === 'pointer';
      if ((hand(el) && !hand(dom.body(doc))) || dom.editable(el) || (dom.localName(el).includes('-') && !dom.shadowRoot(el) && dom.matches(el, ':defined'))) return true;
      for (deep = 0; el; el = dom.up(el)) if (deep++ > DEEP || dom.matches(el, CONTROL)) return true;
      return false;
    } catch { return true; }                                   // (a page that can't be asked: better not there)
  }

  // The settings button needs a whole free corner before it can take clicks. On a page where
  // even a few questions take too long, leave the button out until the next check.
  function corner(places) {
    const end = now() + START;
    return places.find(([x, y]) => {
      for (let i = 4; i < 36; i += 14) for (let j = 4; j < 36; j += 14) {
        if (now() >= end || controlAt(x + i, y + j)) return false;
      }
      return true;
    });
  }

  // `view` changes with every scroll and look at the page (none while it scrolls). `resting`: { l, r, t, b }, the box of each
  // who stays where it is. `surfaces`: where somebody could go. `s`: the companions' scale.
  function frame(t, view, floor, resting, surfaces, s) {
    // What is known close by needn't be asked again. Under one that rests only what is known within its box says so: a
    // point beside it tells nothing of what is under it.
    const known = (x, y, box) => points.some(q => q.t && Math.hypot(q.x - x, q.y - y) < 8 && (!box || within(q, box)));
    if (view && view !== seen) {
      const begins = seen === undefined;
      seen = view;
      points = points.filter(q => q.t);
      // What the walk leaves of the floor first, from the ground up as high as a body reaches, then the places.
      for (let up = 4; up < TALL_BODY * s; up += STEP) for (const [a, b] of floor.rest) for (let x = a; x < b + STEP; x += STEP) points.push({ x: Math.round(Math.min(x, b - 1)), y: Math.round(floor.y - up), t: 0 });
      // On a page nobody is on yet the places come at once: whoever starts there doesn't have to leave again.
      const until = begins ? now() + START : 0;
      for (const { x1, x2, y, at } of surfaces) {
        // (In the middle; at the end of a line right beside the last word, where one sits down: `at`.)
        const half = Math.min((x2 - x1) / 2, at ? 4 * s : Infinity), q = { x: Math.round(at === 'x2' ? x2 - half : x1 + half), y: Math.round(y - 4 * s), t: 0 };
        if (now() >= until) points.push(q);
        else if (!known(q.x, q.y) && controlAt(q.x, q.y)) points.unshift({ ...q, t, busy: true });
      }
    }
    if (back) { back = false; first = t + FIRST; }
    const end = now() + Math.min(FRAME, credit + FRAME), ahead = resting.length && t < first;
    for (let n = 0; n < EACH && now() < end; n++) {
      // The queue and those who rest by turns, or (`ahead`) only what was found under one of those in between.
      const found = ahead ? points.findIndex(q => q.t && !q.busy && t - q.t > AGAIN) : -1;
      if (!resting.length || (ahead ? found >= 0 : !(turn = !turn))) {
        const due = ahead ? found : points.findIndex(q => t - q.t > AGAIN), [q] = points.splice(due, due < 0 ? 0 : 1);
        if (q && (q.t || !known(q.x, q.y)) && controlAt(q.x, q.y)) points.push({ ...q, t, busy: true });
        continue;
      }
      // The next point of the next one that rests: spread evenly over its box however long it goes on (the plastic
      // number's sequence), about three dozen in half a second for each of five. A control found there counts once it's
      // found again.
      const r = resting[++count % resting.length], i = count / resting.length;
      if (!whole(r.l, r.r) || !whole(r.t, r.b)) continue;
      const x = pixel(r.l, r.r, (i * 0.7549) % 1), y = pixel(r.t, r.b, (i * 0.5698) % 1);
      if (!known(x, y, r) && controlAt(x, y)) points.unshift({ x, y, t });
    }
    credit = end - now();
    return points.filter(q => q.busy);
  }
  return { topAt, controlAt, corner, frame, back: () => { back = true; } };
}
