// What the app has to tell everybody once and somebody has to have read: that some animations flash (FLASHING_NOTICE in
// src-tauri/src/panel.rs). A companion says it in a bubble with a button, "Got it", and it stays until somebody clicks that, or
// anywhere on the bubble or on the companion. Only that click counts (`read`). Cut short in any way (somebody picks the companion up,
// its window closes, it's taken off the screen) it comes again once one is free, the same one before any other. While the screen is
// paused it only waits.
//
//   const notice = createNotice({ runtime, text, … });
//   notice.begin();              it's still to be read, and this page is the one to say so (the primary monitor's, or where somebody is)
//   notice.back()                the screen is there again after a pause: a click counts once it can have been read there
//   notice.holds()               whether what else there is to say waits for it
//   notice.by                    who is saying it, or null
import { tick, wait } from '../../engine/core.js';
import { clockNow } from '../../engine/clock.js';
import { unseen } from '../../engine/cover.js';
import { saying, speak } from '../../engine/speech.js';

export const HOLDS_FOR = 60_000;    // ms: nobody waits longer for it than that, however long it stands there or nobody can say it
const AFTER = 3500, AGAIN = 1500;   // ms somebody has to be free before it's said, and before it's said again
const SEEN = 700;                   // ms: a click that began sooner than that was meant for something else
const ASKS = 2000;                  // ms: how often it asks whether it's still for this page to say (sooner than another page begins: AFTER)
const HIDDEN = 1000;                // ms behind a window before it's for somebody else to say
const PRESSED = 250;                // ms its button shows that it was clicked

// runtime: the page's, still without anybody or not. text: what is said, in English. free(): who could say it now.
// waits(): something else comes first, or nobody is there to read it.
// wanted(): asks the app whether it's still to be read, and by this page's companions. A promise.
// read(): somebody has read it. report(error) hears what goes wrong, said(me) who begins to say it.
export function createNotice({ runtime, text, free, waits = () => false, wanted, read, report, said = () => {} }) {
  const things = runtime.things(report);
  let stop = null, asked = 0, isRead = false;
  let since = null, asking = false, after = AFTER, last = null;
  let firstAt = null, dueAt = null;        // since when it has been said, and since when it's due
  let turn = null;                         // { me, goes }: somebody is saying it. goes: it's over, however it ended
  let from = 0;                            // since when it stands there

  function begin() {
    if (isRead) return;
    asked++;                               // (an answer that is still on its way is about before)
    stop ??= runtime.on('frame', look);
  }
  function rest() { stop?.(); stop = null; since = null; }
  // Resolves to whether it still is. When it isn't, this page is done with it until somebody says `begin` again.
  async function isWanted() {
    const before = asked;
    if (await wanted() || before !== asked) return !isRead;
    rest();
    return false;
  }

  function look(now) {
    dueAt ??= clockNow();
    if (turn || asking) return;
    if (waits()) { since = null; return; }
    since ??= now;
    if (now - since < after || !free().length) return;
    asking = true;
    isWanted().then(is => { if (is) say(); }).catch(e => { rest(); report(e); }).finally(() => { asking = false; });
  }
  function say() {
    // (Meanwhile nobody may be free any more: then it's tried again with the next frame.)
    const all = waits() ? [] : free(), me = all.find(one => one === last) ?? all.find(runtime.inspect.free) ?? all[0];
    if (!me) return;
    const mine = turn = { me, goes: false }, over = () => { mine.goes = true; if (turn === mine) { turn = null; since = null; after = AGAIN; } };
    last = me;
    said(me);
    let clicked = null;                    // (nothing to click before there is a bubble: then a click on it is any click)
    runtime.commands.run(me, async g => {
      try { await stands(g, mine, answer => { clicked = answer; }); } finally { over(); }
    }, { what: 'firstWords', clicked: pressedAt => clicked?.(pressedAt) ?? false });
    me.running.then(over, over);           // (it may never get to say it)
  }

  async function stands(g, mine, clickable) {
    const bubble = await speak(g, text, { letters: 26, hint: true, button: saying('Got it') }), at = from = clockNow();
    firstAt ??= at;
    const isSeen = (at = clockNow()) => at - from >= SEEN;
    const isOn = ({ x, y }) => { const b = bubble.area(); return !!b && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height; };
    function click(pressedAt) {
      if (isRead || mine.goes || !isSeen(pressedAt)) return;
      isRead = true;
      rest();
      bubble.isDown = true;
      read();
    }
    const thing = { id: 'notice', front: true, box: () => (runtime.inspect.props.has(bubble) ? bubble.area() : null), placed: () => isSeen(),
      down() {
        bubble.isDown = true;
        return { move(pt) { bubble.isDown = isRead || isOn(pt); }, up(pt) { bubble.isDown = isRead; if (isOn(pt)) click(); }, cancel() { bubble.isDown = isRead; } };
      } };
    things.add(thing);
    clickable(pressedAt => { click(pressedAt); return true; });
    try {
      let askedAt = at, shownAt = at, asks = false;
      while (!isRead && !mine.goes) {
        await tick(g);
        const now = clockNow();
        if (!unseen(g.me)) shownAt = now; else if (now - shownAt >= HIDDEN) break;
        if (asks || now - askedAt < ASKS) continue;
        askedAt = now; asks = true;
        isWanted().then(is => { asks = false; if (!is) mine.goes = true; }).catch(report);      // (one that went wrong is the last one)
      }
      // (A second click right after the first is still for the bubble, not for what is behind it.)
      if (isRead) await wait(PRESSED, g);
      await bubble.close();
    } finally { things.remove(thing); }
  }

  return {
    begin,
    back() { from = clockNow(); },
    // (A minute from when it's due, in case nobody can say it, and a minute from when it was first said.)
    holds: () => (isRead ? !!turn : !!stop && (dueAt === null || clockNow() - (firstAt ?? dueAt) < HOLDS_FOR)),
    get by() { return turn?.me ?? null; },
  };
}
