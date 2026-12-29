// What was colored on a companion and isn't in the animations somebody drew for it yet, step by step, without a page. After each step it finds out what
// would go into their pictures (carry-plays.js), for the line under the preview, and for the one press that puts all of it in. The screen
// (editor.js) only says when there is time for that, and shows what comes.
//
//   const carrying = createCarrying({ first, used, build, later, isFree, changed })
//   first             the step the editor begins with. A step is { source, begun, ... }, the same object for as long as it's in the history (work.js)
//   used              the source the companion was last used with, or null
//   build             the build step (../plans/free.js)
//   later(does)       does that after a short break, and gives what calls it off
//   isFree()          whether there is time now. Whoever says no calls goOn() once there is
//   changed()         says() gives something else now
//
//   carrying.kept(about)     a step was kept, or an Undo or a Redo led to one, as the work says it
//   carrying.goOn()          goes on with what isn't worked out yet, a few ms at a time. A companion without such animations costs nothing
//   carrying.says()          what there is to say about the step that is there now, or null. As long as that isn't known it stays what it was:
//                              { n, all }                        n of `all` its animations don't have everything that was colored
//                              { n, all, isDone, left, first }   this step put it into n of them. left: how many pictures didn't get all of it.
//                                                                first: the id of the first of the n
//   carrying.press(keep)     works it out to the end, and calls keep(source) with all of it in. What is kept meanwhile is that step (kept hears
//                            of it). Without anything to carry nothing is kept
//   carrying.destroy()
//
// Which companion its animations are held against: every step has a base, a source, or none while there are no animations; and sometimes a
// second, newer one. They belong to the step, so Undo and Redo find the right ones by themselves, and they are in no file.
//   - The first step: the source it was last used with, as long as its animations are still drawn as they were there. Otherwise its own source: a draft
//     that is opened again doesn't say whether what is different in them is what was colored since (untouched, below).
//   - One that brings the first animation, and one that a press made: its own source, and nothing is missing then.
//   - The first edit on a suggested side: the suggestion as it stood just before the edit.
//   - Every other: those of the step before it, as they are once that one has its answer. So steps without one are asked first, in their order.
// The older one is asked first, the newer one only when the older one says "different". Then:
//   - "same": nothing is missing by now, so the step's own source takes the place of the base that said so. From the older one it's the only one.
//   - "different" from each: the older one stays, and the step's own source is the newer one. So what is colored after its eyes were marked elsewhere
//     is offered again, and so is everything once somebody has tried another kind of body and is back.
//   - Anything else changes nothing.
// A base also knows which animations were begun since, or begun anew, and in which step: such a one is held against the companion as it was then. In the
// first step that is each one the source it was last used with doesn't have.
//
// Known limits. (For all of them there is each animation's own editor, which colors a place in all of its pictures at once.)
//   - What was colored and used without the press isn't offered later.
//   - Once a draft was closed, what was colored in it after a press isn't offered any more, and nothing is when one of its animations was changed by
//     hand or a color was made the same as another one it has.
//   - What was colored and not carried isn't offered any more once its eyes, arms or legs are marked elsewhere for good, or it has another kind of
//     body. What is colored after that is, until the draft is closed. Only an animation begun while it had the other kind of body gets nothing of what is
//     colored between the way back and the next press, when there are more of them and something wasn't carried yet.
//   - Of two animations one was colored by hand: something smaller that touches that place later is offered only for the other one.
//   - For an animation that came after the companion was last used, what was colored before the draft was opened again isn't offered. Nor for any of one
//     that was never used.
//   - Once the companion got wider: an animation from before that somebody moved over by hand, and copied or took out a picture of, goes over once more with
//     the press. And in a draft opened again one with an odd width on a companion with an even one can end one column aside. Undo has it back.
//   - It's all or nothing. Nothing is ever colored without the press.
//   - Somebody very fast with the largest companion and a dozen animations is ahead of it, and a press then takes a few seconds.
import { openCarry } from '../carry-plays.js';

const PIECE = 8;                                               // ms it works at a time, at most
const SAID = ['unsure', 'colors', 'size'];                     // why something stayed out that is said. (What somebody colored differently there is meant like that.)
const hasPlays = ({ plays }) => !!plays?.length;
// Whether each animation that both have is drawn the same in both: the same letters (a color that was changed as a whole is another one in the
// pictures too, without a press; made the same as another one it has the other one's letter), or the same colors (letters can be given anew).
function untouched(source, used) {
  const drawn = ({ art }, colors) => art.map(row => [...row].map(ch => (colors ? colors[ch] ?? ch : ch)).join()).join('/');
  const same = (a, b) => a.length === b.length && (a.every((one, i) => drawn(one) === drawn(b[i])) || a.every((one, i) => drawn(one, source.colors) === drawn(b[i], used.colors)));
  return source.plays.every(({ id, pictures }) => same(pictures, used.plays.find(one => one.id === id)?.pictures ?? pictures));
}

// A base: { source, since }. since: id -> the source of the step in which that animation was begun after it. passed: the base for the step after, with what
// was begun in that one: an animation nobody knew before, or the one the step says all pictures of were made in it.
const baseOf = source => ({ source, since: new Map() });
function passed(base, { source, begun }) {
  const isKnown = id => base.since.has(id) || !!base.source.plays?.some(one => one.id === id), news = source.plays.filter(({ id }) => id === begun || !isKnown(id));
  return news.length ? { source: base.source, since: new Map([...base.since, ...news.map(({ id }) => [id, source])]) } : base;
}

export function createCarrying({ first, used = null, build, later, ms = PIECE, isFree = () => true, changed = () => {} }) {
  // What is known of a step: { source, begun, before, bases, at, says }. before: the same of the step it came after, until that has its answer. Only then
  // the bases are known, { source, since } each. at: which of them is asked. says: as says() gives it, undefined without an answer.
  const steps = new WeakMap(), carries = new Map();            // (carries: the source of a base -> what openCarry gave for it)
  let now = null, said = null, pressed = null, stop = null, gone = false;   // pressed: the answer that is being kept; stop: calls off the next piece

  function begin({ source, begun = null, suggestion }) {
    const one = { source, begun, before: null, bases: [], at: 0, says: undefined };
    if (!hasPlays(source)) one.says = null;
    else if (!now) one.bases = [passed(baseOf(used && hasPlays(used) && untouched(source, used) ? used : source), one)];
    else if (pressed || !hasPlays(now.source)) Object.assign(one, { bases: [baseOf(source)], says: pressed && done(source, pressed) });
    else if (suggestion) one.bases = [baseOf(suggestion)];     // The first coloring is a change to the side that was on the grid.
    else one.before = now;
    return one;
  }
  function done(source, { plays }) {
    const into = plays.filter(({ pictures }) => pictures.length), left = plays.map(one => new Set(one.left.filter(({ why }) => SAID.includes(why)).map(({ i }) => i)).size);
    return { n: into.length, all: source.plays.length, isDone: true, left: left.reduce((sum, n) => sum + n, 0), first: into[0].id };
  }
  function kept(about) {
    if (!steps.has(about)) steps.set(about, begin(about));
    now = steps.get(about);
    if (now.says !== undefined) { said = now.says; only(now.bases); }
  }

  // ---------- asking ----------
  function ask(base, source, limit) {
    if (base.source === source) return { none: 'same' };
    if (!carries.has(base.source)) carries.set(base.source, openCarry(base.source, { build }));
    try { return carries.get(base.source).look(source, limit, id => base.since.get(id)); }
    catch (error) { console.error(error); carries.delete(base.source); return { none: 'nowhere' }; }   // (nobody is kept from coloring by that)
  }
  const only = bases => { for (const source of [...carries.keys()]) if (!bases.some(base => base.source === source)) carries.delete(source); };
  // One piece of it. True once the step that is there now has its answer.
  function look(limit) {
    if (now.says !== undefined) return true;
    let one = now;
    while (one.before && one.before.says === undefined) one = one.before;
    if (one.before) Object.assign(one, { bases: one.before.bases.map(base => passed(base, one)), before: null });
    const { source, bases, at } = one, answer = ask(bases[at], source, limit);
    if (!answer) return false;
    if (answer.none === 'different' && at < bases.length - 1) { one.at++; return false; }
    if (answer.none === 'same') one.bases = [...bases.slice(0, at), baseOf(source)]; else if (answer.none === 'different') one.bases = [bases[0], baseOf(source)];
    one.says = answer.source ? { n: answer.plays.filter(({ pictures }) => pictures.length).length, all: source.plays.length } : null;
    only(one.bases);
    if (one !== now) return false;
    said = one.says;
    return true;
  }
  function goOn() {
    if (gone || stop || now.says !== undefined || !isFree()) return;
    stop = later(() => {
      stop = null;
      if (gone || !isFree()) return;
      if (look(ms)) changed(); else goOn();
    });
  }
  function press(keep) {
    while (!look(Infinity)) { /* those before it first */ }
    if (!now.says) return;
    const answer = ask(now.bases[now.at], now.source, Infinity);
    if (!answer.source) return;
    pressed = answer;
    keep(answer.source);
    pressed = null;
  }

  kept(first);
  return { kept, goOn, says: () => said, press, destroy() { gone = true; stop?.(); carries.clear(); } };
}
