// What somebody has in the hand while they color, without a page and whatever it is that is colored: the tool, the color, the
// one thing that is open right now, and what was said last. The work of an editor stands on it (work.js: a drawing of one's own).
//
// Open is what has begun and isn't a step yet: a stroke, a fill or a color that is picked while the pointer is held, a color
// that is being changed, a name that is being typed, and what an editor has of its own (a selection that floats ...). There
// is one at a time, and one rule for all of them:
//
//   Whatever else is done ends it first (finish): what it has done so far is kept as one step, as if it had been let go
//   just there. Only Escape and a press the system breaks off take it back (takeBack). The pointer that is still down
//   then does nothing until it's pressed again (release).
//
// Every action goes through act(), which sees to that. So no action has to think of it, and a new one can't forget it. Only
// what goes on with the open thing itself is beside them: move, mix, typing ...
//
//   const hand = createHand({ ...what is colored }, { changed, release })
//   changed(what)    something else is to be shown: 'picture' (only the grid), 'color' (that and the colors) or everything
//   release()        the pointer that is held is to be left alone until it's pressed again; true when there was one
//
// What is colored, by the editor. square: [column, row], place: the same with fractions, color: "#rrggbb".
//   tool, paints     the tool it begins with, and those that use the color in the hand: when another one is in it and a color
//                    is taken, the first of them is
//   color            the first color
//   size()           [columns, rows] of what is on the grid, null when nothing can be colored there
//   mirrored()       whether a stroke colors both halves
//   colorAt(square)  its color, or null
//   hasRoom(color)   whether there is room for one more, if there can be too many
//   own()            the colors in it, [[letter, color]]. The letter is the editor's: it gets it back in recolor
//   paint(squares, color), fill(square, color), rename(text)     each a step (color null: empty)
//   recolor(open)    a color was changed: { letter, of, was, to }. of: what it's for when that isn't the color in the hand
//   canUndo()        whether Undo has something to do, with what is open now
//   coloring()       somebody goes on coloring: whatever else was open on the grid goes. True when there was something
//   takes(place, ...more)     a press that is for something else than coloring: begins that and says true
//   goes, ends, back          { kind: (open, place) }, { kind: open }, { kind: open }: how what it begins goes on with the
//                             pointer, becomes a step, and is taken back
import { boxBetween, createStroke, tipAt } from './tools.js';

const LAST = 8;                                                // colors remembered
export const middle = square => square.map(v => v + 0.5);

export function createHand({ tool, paints, color, size, mirrored, colorAt, hasRoom = () => true, own, paint, fill, recolor, rename, canUndo, coloring = () => false, takes = () => false, goes = {}, ends = {}, back = {} }, { changed, release }) {
  let tip = 1, area = false;                                   // how wide pencil and eraser are; whether the eraser empties a whole area, as fill colors it (the pencil is 1 wide then)
  let mixed = [], last = [];                                   // colors somebody mixed that aren't drawn yet, and the last ones used
  let open = null, closed = false;                             // open: { kind, ... }, see ENDS
  let ended = null;                                            // what the action that is under way has ended, or null
  // Said until something else is done: something that is asked (the editor's own), and { at, key, vars }.
  let question = null, asked = null, message = null;

  const uses = one => { last = [one, ...last.filter(other => other !== one)].slice(0, LAST); };
  function take(next) { tool = next; coloring(); }
  function isRoom(one) { const ok = hasRoom(one); if (!ok) message = { at: 'colors', key: 'tooMany' }; return ok; }
  const locked = () => { message = { at: 'locked' }; };

  // ---------- what is open ----------
  // What becomes of each when it ends: one step, or what it was for.
  const ENDS = {
    stroke({ stroke, color: one }) { if (one) uses(one); paint(stroke.squares(), one); },
    fill({ square, color: one }) { if (!square) return; if (one) uses(one); fill(square, one); },
    pick() { take(paints[0]); },
    color(one) {
      const { letter, to, of } = one;
      if (!isAnother(one)) return;
      uses(to);
      if (of || letter) { recolor(one); return; }
      mixed = [to, ...mixed.filter(one => one !== to)].slice(0, LAST);
      if (!paints.includes(tool)) take(paints[0]);
    },
    name({ to }) { rename(to); },
    ...ends,
  };
  // What each has changed besides, for taking it back.
  const BACK = {
    pick({ before }) { color = before; },
    color({ before }) { color = before; },
    ...back,
  };
  function finish() {
    if (!open) return;
    const was = open;
    open = null;                                               // (first: whoever is told of the step may ask for the drawing)
    ENDS[was.kind](was);
  }
  // Before whatever is done next.
  function putDown() { ended = open; finish(); }
  function end() { if (open) { release(); finish(); changed(); } }
  // False when there was nothing. (A finger that rests on the grid has opened nothing yet, but would when it's lifted.)
  function takeBack() {
    const held = release(), was = open;
    if (!was) return !!held;
    open = null;
    BACK[was.kind]?.(was);
    changed();
    return true;
  }
  // For whoever wants all there is. (A chooser in which nothing is changed yet stays: there is nothing in it, and somebody
  // may be fetching the code of a color from another window.)
  function settle() { if (open?.kind !== 'color' || isAnother(open)) end(); }
  // The window went to the back or got another size, or another finger touched something.
  function leave() { release(); settle(); }

  function close() { release(); finish(); closed = true; }

  // The one way to every action.
  function act(does) {
    release();
    putDown();
    if (closed) return;
    asked = question; question = message = null;
    does();
    asked = null;
    changed();
  }

  // ---------- the pointer on the grid ----------
  // down, move and up are one press. The first two give the squares a stroke has got just then, as { squares, color }.
  // A press with the tool in the hand. True when something else than squares looks different now.
  function start(place, ...more) {
    if (takes(place, ...more)) return true;
    if (!size()) { locked(); return false; }
    const left = coloring();
    const fills = one => { open = { kind: 'fill', color: one, square: boxBetween(place, place, size()) && tipAt(place) }; };
    if (tool === 'eraser' && area) fills(null);
    else if (tool === 'pencil' || tool === 'eraser') {
      const one = tool === 'pencil' ? color : null, [width, height] = size();
      if (one && !isRoom(one)) return left;
      open = { kind: 'stroke', color: one, stroke: createStroke({ width, height, tip, mirror: mirrored() }) };
    } else if (tool === 'fill') { if (isRoom(color)) fills(color); } else if (tool === 'picker') open = { kind: 'pick', before: color };
    return left;
  }
  function goOn(places) {
    if (open?.kind === 'stroke') return { squares: places.flatMap(place => open.stroke.to(place)), color: open.color };
    const place = places.at(-1);
    if (open?.kind === 'pick') { const got = colorAt(tipAt(place)); if (got) color = got.toLowerCase(); changed('color'); } else goes[open?.kind]?.(open, place);
    return null;
  }
  // What a press begins, by the rule. begins: true when something else than squares looks different then.
  function pressed(begins) {
    const told = open || question || message;
    putDown();
    if (closed) return;
    question = message = null;
    if (begins() || told || message || !open) changed();
  }
  function down(place, ...more) {
    pressed(() => start(place, ...more));
    return open ? goOn([place]) : null;
  }
  function up() {
    if (!open || open.kind === 'color' || open.kind === 'name') return;
    finish();
    changed();
  }

  // ---------- a color that is being changed, a name that is being typed ----------
  // Whether the color that is open changes something: it's another one, or it was picked for something that has two (`two`).
  const isAnother = ({ to, was, two, picked }) => to !== was || !!(two && picked);
  // more: { letter }, { of } ..., see recolor.
  const change = (was, more) => { open = { kind: 'color', letter: null, was, to: was, before: color, trial: null, ...more }; };
  // Something goes on with what is open: only `what` is shown again, unless Undo has something to do now that it hadn't before.
  function goesOn(what, does) { const was = canUndo(); does(); changed(was === canUndo() ? what : undefined); }
  // picked: false when a chooser only goes back to where it began.
  function mix(to, picked = true) { if (open?.kind !== 'color' || (open.to === to && !!open.picked === picked)) return; goesOn('color', () => { open.to = to; open.picked = picked; open.trial = null; if (!open.of) color = to; }); }
  function typing(text) { if (open?.kind !== 'name') act(() => { open = { kind: 'name', to: text }; }); else open.to = text; }

  return {
    // An editor's own tool colored with that color: it's one of the last ones then, as after a stroke.
    uses,
    get open() { return open; }, get ended() { return ended; }, get asked() { return asked; }, get tool() { return tool; },
    begin(one) { open = one; }, ask(one) { question = one; }, say(one) { message = one; },
    act, end, take, locked, pressed, down, up, change, goesOn, isAnother,
    // The squares of a stroke that isn't kept yet, or null.
    held: () => (open?.kind === 'stroke' ? { squares: open.stroke.squares(), color: open.color } : null),
    // What is in the hand, and what is said.
    state: () => ({ tool, tip, area: area && tool === 'eraser', color, question, message }),
    // The actions of every editor.
    does: {
      tool(next) { if (size()) take(next); else locked(); },
      tip(next) { area = next === 'area'; tip = area ? 1 : next; },
      locked,
      // Space or Enter with a tool, and a right click or a long press.
      press(square) { start(middle(square)); if (open) goOn([middle(square)]); finish(); },
      pick(square) { coloring(); const got = colorAt(square); if (!got) return; color = got.toLowerCase(); if (!paints.includes(tool)) take(paints[0]); },
      choose(one) { coloring(); if (!isRoom(one)) return; color = one; if (!paints.includes(tool)) take(paints[0]); },
      // The chooser: for a color that is there it changes every square with it, else it makes a new one.
      chooser(from, isNew = false) {
        coloring();
        const was = from.toLowerCase();
        change(was, { letter: isNew ? null : own().find(([, one]) => one.toLowerCase() === was)?.[0] ?? null });
      },
    },
    // What the work of every editor has: its actions, and what goes on with the open thing.
    work: actions => ({
      ...Object.fromEntries(Object.entries(actions).map(([one, does]) => [one, (...args) => act(() => does(...args))])),
      actions: Object.keys(actions),
      down, move: goOn, up, mix, typing, end, settle, takeBack, leave, close,
      open: kind => (open?.kind === kind ? open : null),
      isOpen: () => !!open,
      paints: () => paints.includes(tool),
      colors() {
        const mine = own(), has = new Set(mine.map(([, one]) => one.toLowerCase()));
        return { own: mine, mixed: mixed.filter(one => !has.has(one)), last, chosen: color };
      },
    }),
  };
}
