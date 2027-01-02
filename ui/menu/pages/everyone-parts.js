// What the page Everyone has in both of its forms (everyone.js, and everyone-modes.js for modes that a person can change): the size,
// the mode of the screen, the snow in the big picture, and what plays one of the events.
import { env } from '../../../engine/core.js';
import { language } from '../../../engine/i18n.js';
import { nextSize } from '../../size.js';
import { t } from '../../strings.js';
import { countdown, modeName, modeOption, screenChoice } from '../modes.js';
import { line, seg, slider, sw } from '../parts.js';
import { h } from '../tree.js';
import { HABITS } from './everyone-events.js';

// (On a screen with two pixels to a point the small sizes have halves, as everywhere: ui/size.js.)
function sizes() {
  const all = [env.MIN_S];
  while (all.at(-1) < env.MAX_S) all.push(nextSize(all.at(-1), 1, globalThis.devicePixelRatio));
  return all;
}
export function sizeRow(does) {
  const { size } = does.runtime.getOptions();
  return line(t('size'), slider({ focus: 'size', label: t('size'), steps: sizes(), value: size, says: one => one.toLocaleString(language()), pick: one => does.setAll({ size: one }, t('size'), { pull: 'size' }) }));
}
// pick(mode): chooses it for the screen.
export function modeRows(place, does, pick = does.modes.set) {
  const { modes } = does, now = screenChoice(does), { until, back } = modes.now();
  const wild = now === 'wild', left = wild && countdown(until);
  const clock = place.here('everyone:wild', () => ({ timer: null, end() { clearTimeout(this.timer); } }));
  clock.end();
  if (left && does.pageVisible()) clock.timer = setTimeout(does.redraw, left.wait);
  const label = t('everyone.mode');
  return [
    line(label, seg({ focus: 'mode', label, now, options: ['ambient', 'relaxed', 'lively', 'wild'].map(modeOption), pick, repick: true }), { key: 'mode' }),
    now === 'still' && line(t('everyone.chooseMode'), null, { key: 'choose' }),
    left && line(t('mode.backIn', { mode: modeName(back), minutes: left.minutes }), null, { key: 'countdown' }),
    wild && line(t('mode.stay'), sw({ focus: 'stay', label: t('mode.stay'), on: until === null, toggle: modes.stay }), { key: 'stay', orElse: 'mode:wild' }),
  ];
}
export const named = (name, says, title = null, more = null) => h('span', { class: 'name', key: 'name', title }, name, says ? h('small', {}, says) : null, more);

// ---------- snow in the picture ----------
const SEEN = 12000;                          // ms it snows there, to see what was chosen
// It snows in the picture for a while, or not any more.
export function look(place, does, on) {
  const now = place.here('everyone:look', () => ({ timer: 0, end() { if (this.timer) { clearTimeout(this.timer); does.snow(false); } } }));
  clearTimeout(now.timer);
  does.snow(on);
  now.timer = on ? setTimeout(() => { now.timer = 0; does.snow(false); }, SEEN) : 0;
}
// The clock can change what can be done with the snow even while the menu stays open. (A timer takes no more than LONGEST, some weeks: after that long it is looked at again. One told of more would be over at once.)
const LONGEST = 2 ** 31 - 1;
export function again(place, does, at) {
  const now = place.here('everyone:again', () => ({ at: 0, timer: 0, end() { clearTimeout(this.timer); } }));
  if (now.at === at) return;
  clearTimeout(now.timer);
  Object.assign(now, { at, timer: at === null ? 0 : setTimeout(() => { now.at = 0; does.redraw(); }, Math.min(LONGEST, Math.max(0, at - Date.now()))) });
}

// ---------- an event ----------
// In the picture all of them take turns. Where it doesn't live, one plays it on the screen.
const EVERYONE = 'everyone', onItsOwn = event => ({ bugs: 'pests:bug', naps: 'nap' }[event] ?? HABITS[event]);
export function playing(does, event) {
  if (does.isPlaying(EVERYONE, event)) return [EVERYONE, event];
  const key = onItsOwn(event), id = does.onScreen().find(id => does.isPlaying(id, key));
  return id && [id, key];
}
// one: who does it where the picture doesn't live.
export async function playEvent(does, event, one) {
  const current = playing(does, event);
  if (current) return does.play(...current);
  const { played, reason } = await (does.lives ? does.play(EVERYONE, event) : does.play(one, onItsOwn(event)));
  if (!played && reason !== 'replaced') does.say(t(['room', 'paused'].includes(reason) ? `reason.${reason}` : 'showFailed'));
}
