// A move shown in the big picture from its tile: for as long as the pointer or the keyboard's focus is on that, and never on the screen. It begins
// after a moment, stops when it has shown enough of it, rests, and begins anew. This is the only place that knows when that is.
//   hovers(place, does, shown)     for the tile: what it does when somebody comes and leaves. shown: { id, key, how, row }, row as in pages/moves-list.js
//   pressed(place)                 somebody clicked: what comes now is theirs, and it doesn't begin anew by itself
//   playAlone(does, shown)         shows it there, with nobody else in the picture: what does.play gives
//   designOf(shown)                the design in which one that somebody drew can be seen: null for the companion's own, undefined when it can't be
import { STARTS } from './move-starts.js';

const WAITS = 250, RESTS = 1000;             // ms, so that a pointer that only passes starts nothing. And between one time and the next
const SHOWN = 9000, TIMES = 6;               // ms of the thing itself: a nap, a party and a fight have no end of their own. And so often for somebody who stays
const startOf = (id, key) => 1000 * (STARTS[`${id} ${key}`] ?? STARTS[key] ?? 0);

const alone = id => ({ scene: 'wide', cast: [id] });
export const playAlone = (does, { id, key, how, design }) => does.play(id, key, how, design, alone(id));
export function designOf({ row }) {
  if (!row?.show) return null;
  const { design, text } = row.show();
  return design && !text ? design : undefined;
}

// What goes on here now: timer, for what comes next. enough, for when it stops. is: what plays because somebody is on its tile.
const nowOn = place => place.here('tiles:show', () => ({ timer: 0, enough: 0, is: null, end() { clearTimeout(this.timer); clearTimeout(this.enough); this.is = null; } }));
export const pressed = place => nowOn(place).end();

export function hovers(place, does, shown) {
  const { id, key, how } = shown, now = nowOn(place), isOn = () => does.isPlaying(id, key, how), mine = JSON.stringify([id, key, how]);
  function enter({ currentTarget: tile }) {
    clearTimeout(now.timer);
    // (Who asked for less motion sees it by a click.)
    if (!does.lives || does.cannotShow(id, key) || does.runtime.getOptions().reducedMotion) return;
    now.timer = setTimeout(begin, WAITS, tile, 1);
  }
  async function begin(tile, time) {
    const design = !tile.isConnected || !does.pageVisible() || isOn() ? undefined : designOf(shown);
    if (design === undefined) return;
    now.is = mine;
    clearTimeout(now.enough);
    now.enough = setTimeout(() => { if (now.is === mine && isOn()) does.stop(); }, startOf(id, key) + SHOWN);
    const { played, reason } = await playAlone(does, { ...shown, design });
    if (now.is !== mine || isOn()) return;
    clearTimeout(now.enough);
    now.is = null;
    if ((played || reason === 'replaced') && time < TIMES) now.timer = setTimeout(begin, RESTS, tile, time + 1);
  }
  function leave() {
    const isMine = now.is === mine && isOn();
    now.end();
    if (isMine) does.stop();
  }
  return {
    onpointerenter: event => { if (event.pointerType !== 'touch') enter(event); }, onpointerleave: leave,
    onfocusin: event => { if (event.target.matches(':focus-visible')) enter(event); }, onfocusout: event => { if (!event.currentTarget.contains(event.relatedTarget)) leave(); },
  };
}
