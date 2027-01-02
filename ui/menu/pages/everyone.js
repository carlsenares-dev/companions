// Everyone: all who are on the screen stand in the big picture, and what is set here holds for all of them. One that was made larger or
// smaller by itself stays so much larger or smaller than the others, and one with an activity of its own keeps that.
import { STILL } from '../../../engine/activity.js';
import { ACTIONS } from '../../../engine/catalog.js';
import { env } from '../../../engine/core.js';
import { language } from '../../../engine/i18n.js';
import { asChosen } from '../../../engine/settings.js';
import { ALWAYS, SNOW_AT_YOU, WEATHER_OFTEN, WEATHER_PILES, isAlways, oftenFor, ownTimes } from '../../../engine/weather-options.js';
import { snowToStop } from '../../../engine/weather/showers.js';
import { SCREEN_LEVELS, actionName, companionName, levelForAll, levelName } from '../../content.js';
import { nextSize } from '../../size.js';
import { sentences, t } from '../../strings.js';
import { allBut } from '../few.js';
import { hostRows } from '../host-rows.js';
import { countdown, modeName, modeOption, notInMode, screenChoice } from '../modes.js';
import { page } from '../page.js';
import { btn, fold, group, icon, line, seg, slider, sw, value } from '../parts.js';
import { h } from '../tree.js';
import { HABITS, eventNow, pressedTo, withEvent } from './everyone-events.js';
import { OWN, changeSnow, everySteps, inWords, lastsSteps, timesOf, withEvery, withLasts } from './everyone-snow.js';

export function everyone(place, does) {
  const ids = does.onScreen();
  return page(place, does, { title: t('everyone'), picture: ids.length ? { scene: 'line', cast: ids, pick: true } : null },
    h('div', { class: 'columns' }, h('div', { key: 'left' }, general(place, does, ids), does.has.snow ? weather(place, does) : null), h('div', { key: 'right' }, events(does))));
}

// ---------- in general ----------
// (On a screen with two pixels to a point the small sizes have halves, as everywhere: ui/size.js.)
function sizes() {
  const all = [env.MIN_S];
  while (all.at(-1) < env.MAX_S) all.push(nextSize(all.at(-1), 1, globalThis.devicePixelRatio));
  return all;
}
// How often they get together. (Never is only there where a host said so: for a person the switches of the events say that.)
const TOGETHER = { rarely: () => t('weather.rarely'), sometimes: () => t('weather.sometimes'), normal: () => levelName('normal'), often: () => t('weather.often') };
function general(place, does, ids) {
  const { size } = does.runtime.getOptions();
  return group(t('general'),
    line(t('size'), slider({ focus: 'size', label: t('size'), steps: sizes(), value: size, says: one => one.toLocaleString(language()), pick: one => does.setAll({ size: one }, t('size'), { pull: 'size' }) })),
    hostRows(does, does.host.settings.size),
    does.modes ? modeRows(place, does) : levels(does, ids));
}
function modeRows(place, does) {
  const { modes } = does, now = screenChoice(does), { until, back } = modes.now();
  const wild = now === 'wild', left = wild && countdown(until);
  const clock = place.here('everyone:wild', () => ({ timer: null, end() { clearTimeout(this.timer); } }));
  clock.end();
  if (left && does.pageVisible()) clock.timer = setTimeout(does.redraw, left.wait);
  const label = t('everyone.mode');
  return [
    line(label, seg({ focus: 'mode', label, now, options: ['ambient', 'relaxed', 'lively', 'wild'].map(modeOption), pick: modes.set, repick: true }), { key: 'mode' }),
    now === 'still' && line(t('everyone.chooseMode'), null, { key: 'choose' }),
    left && line(t('mode.backIn', { mode: modeName(back), minutes: left.minutes }), null, { key: 'countdown' }),
    wild && line(t('mode.stay'), sw({ focus: 'stay', label: t('mode.stay'), on: until === null, toggle: modes.stay }), { key: 'stay', orElse: 'mode:wild' }),
  ];
}
function levels(does, ids) {
  // (Where the system asks for less motion everybody keeps still until somebody lets them move, or chooses a level: Still isn't one to choose.)
  const options = does.runtime.getOptions(), { gatherings } = options, level = levelForAll(options), often = { ...(gatherings === 'never' && { never: () => t('everyone.never') }), ...TOGETHER };
  const { all } = does.runtime.inspect, own = ids.filter(id => asChosen(all[id]).activity !== null);
  return [options.reducedMotion ? line(named(t('letMove'), t('letMoveHint')), sw({ focus: 'letMove', on: level !== STILL, label: t('letMove'), toggle: on => does.setAll({ activity: on ? 'normal' : null }, t('letMove')) }), { key: 'letMove' }) : null,
    line(named(t('moves.activity'), own.length ? allBut(all, own, ids.length) : null), value(does, { focus: 'level', label: t('moves.activity'), now: level, options: [...SCREEN_LEVELS, ...(level === STILL ? [STILL] : [])].map(key => [key, levelName(key), t(`moves.level.${key}`)]),
      pick: key => does.setAll({ activity: key }, t('moves.activity')) }), { key: t('moves.activity') }),
    does.has.together ? line(named(t('everyone.together'), t('everyone.togetherIs')), value(does, { focus: 'together', label: t('everyone.together'), now: gatherings, options: Object.entries(often).map(([key, name]) => [key, name()]),
      pick: key => does.setAll({ gatherings: key }, t('everyone.together')) }), { key: 'together' }) : null];
}
const named = (name, says, title = null) => h('span', { class: 'name', key: 'name', title }, name, says ? h('small', {}, says) : null);

// ---------- the weather ----------
const SEEN = 12000;                          // ms it snows in the picture, to see what was chosen
function weather(place, does) {
  const { runtime, around, modes } = does, { alive, weather: saved } = runtime.getOptions();
  const ambient = modes?.now().mode === 'ambient', choice = modes ? runtime.inspect.inForce() : saved;
  const { kind, often, piles, bottom, overFull, balls, atYou } = choice, on = kind === 'snow';
  const set = (change, what) => changeSnow(does, what, change);
  const { canStop, changesAt } = snowToStop(choice, Date.now()), isOwn = ownTimes(often) !== null, times = timesOf(place, often);
  again(place, does, changesAt);
  const somebody = !does.isHidden() && does.onScreen().some(id => !around.onScreen(runtime.inspect.all[id]).waits);
  const locked = !somebody ? t('weather.nobody') : !alive ? t('reason.paused') : null;
  // To have it now, more of it, and none: in its own row. (The first is one button all the time, so that a second press on it gives more. As long as it snows always there is snow to stop, so it's never “Snow now” then.)
  const now = btn(t(canStop ? 'weather.more' : 'everyone.snowNow'), () => {
    changeSnow(does, t(canStop ? 'weather.more' : 'everyone.snowNow'), { started: true, more: true },
      () => canStop ? runtime.commands.moreSnow() : runtime.commands.startShower());
    look(place, does, true);
  }, { focus: 'weather.now', kind: 'small', locked, ...(!locked && { title: t(canStop ? 'weather.moreAbout' : 'weather.power') }) });
  const stop = canStop ? btn(t('editor.stop'), () => {
    if (changeSnow(does, t('weather.stop'), { ended: true, more: true }, () => runtime.commands.stopSnow())) { look(place, does, false); does.goTo('weather.now'); }
  }, { focus: 'weather.stop', kind: 'small', 'aria-label': t('weather.stop'), 'data-else': 'weather.now', locked, ...(!locked && { title: isAlways(often) ? null : t('weather.stopAbout') }) }) : null;
  function pick(key) {
    // (Switched off, it keeps the time of its last shower: taken back, that goes on, and no new one begins.)
    // (Ambient has a choice of its own whether it snows. How often, and all the rest, is the same one everywhere.)
    const comes = { often: key === OWN ? oftenFor(times) : key };
    if (ambient) set(key === 'off' ? { calm: 'off' } : { calm: 'snow', ...comes }, t('everyone.snow'));
    else set(key === 'off' ? { kind: 'off', started: runtime.getOptions().weather.started } : { kind: 'snow', ...comes }, t('everyone.snow'));
    look(place, does, key !== 'off');
  }
  function opened({ currentTarget }) {
    does.fold('weather.fold');
    does.reveal(currentTarget.parentElement.lastElementChild); does.reveal(currentTarget);      // (down to the last row it opens, as far as there is room for them under it)
  }
  const turned = (key, is, about, says = null) => line(named(t(`weather.${key}`), says, about), sw({ focus: `weather.${key}`, on: is, label: t(`weather.${key}`), toggle: to => set({ [key]: to }, t(`weather.${key}`)) }), { key, kind: 'inner' });
  const chosen = (key, steps, to) => line(t(`weather.${key}`), value(does, { focus: `weather.${key}`, label: t(`weather.${key}`), now: times[key], options: steps(times).map(n => [n, inWords(n)]), pick: n => set({ often: to(times, n) }, t('everyone.snow')) }), { key, kind: 'inner', orElse: 'weather' });
  return group(t('weather.title'),
    line(h('div', { class: 'snow-left', key: 'left' }, named(t('everyone.snow'), null, t('weather.about')), on ? h('div', { class: 'snow-does', key: 'does', 'data-else': 'weather' }, now, stop) : null),
      value(does, { focus: 'weather', label: t('everyone.snow'), now: !on ? 'off' : isOwn ? OWN : often, options: [['off', t('everyone.off')], ...WEATHER_OFTEN.map(key => [key, t(`weather.${key}`), t(`weather.${key}Is`)]), [ALWAYS, t('weather.always')], [OWN, t('weather.own')]], pick }), { key: 'snow' }),
    on && isOwn ? [chosen('every', everySteps, withEvery), chosen('lasts', lastsSteps, withLasts)] : null,
    on ? [fold(does, { focus: 'weather.fold', title: t('more'), onclick: opened }), place.isOpen('weather.fold') ? [
      line(t('weather.piles'), seg({ focus: 'weather.piles', label: t('weather.piles'), now: piles, options: WEATHER_PILES.map(key => [key, t(`weather.${key}`), t(`weather.${key}Is`)]), pick: key => set({ piles: key }, t('weather.piles')) }), { key: 'piles', kind: 'inner' }),
      turned('bottom', bottom, t('weather.bottomAbout')), turned('overFull', overFull, t('weather.overFullAbout')), turned('balls', balls, sentences(t('weather.ballsAbout'), t('weather.rub')), t('everyone.ballsIs')),
      // (Without snowballs nobody throws any.)
      balls ? line(t('weather.atYou'), seg({ focus: 'weather.atYou', label: t('weather.atYou'), now: atYou, options: SNOW_AT_YOU.map(key => [key, t(`weather.atYou.${key}`), t(`weather.atYou.${key}Is`)]), pick: key => set({ atYou: key }, t('weather.atYou')) }), { key: 'atYou', kind: 'inner', orElse: 'weather.balls' }) : null] : null] : null);
}
// It snows in the picture for a while, or not any more.
function look(place, does, on) {
  const now = place.here('everyone:look', () => ({ timer: 0, end() { if (this.timer) { clearTimeout(this.timer); does.snow(false); } } }));
  clearTimeout(now.timer);
  does.snow(on);
  now.timer = on ? setTimeout(() => { now.timer = 0; does.snow(false); }, SEEN) : 0;
}
// The clock can change what can be done with the snow even while the menu stays open. (A timer takes no more than LONGEST, some weeks: after that long it is looked at again. One told of more would be over at once.)
const LONGEST = 2 ** 31 - 1;
function again(place, does, at) {
  const now = place.here('everyone:again', () => ({ at: 0, timer: 0, end() { clearTimeout(this.timer); } }));
  if (now.at === at) return;
  clearTimeout(now.timer);
  Object.assign(now, { at, timer: at === null ? 0 : setTimeout(() => { now.at = 0; does.redraw(); }, Math.min(LONGEST, Math.max(0, at - Date.now()))) });
}

// ---------- what happens now and then ----------
const action = id => actionName(ACTIONS.find(one => one.id === id));
const LABELS = { parties: () => t('everyone.parties'), fights: () => t('everyone.fights'), bugs: () => action('pests'), evil: () => t('everyone.evil'), pointer: () => action('pointer') };
function events(does) {
  const { runtime, around } = does, { all } = runtime.inspect, them = does.onScreen().map(id => all[id]).filter(me => !around.onScreen(me).waits);
  return group(t('everyone.events'), Object.entries(LABELS).filter(([event]) => event !== 'pointer' || does.has.animations).map(([event, called]) => {
    const { events, pointer } = runtime.getOptions(), now = eventNow(event, them, events);
    const ambient = event === 'pointer' && does.modes?.now().mode === 'ambient';
    const label = called(), isNow = !!playing(does, event);
    const why = now.why ? t(now.why === 'own' ? 'everyone.ownOff' : 'everyone.nobodyCan')
      : ambient && events.pointer === false ? t('moves.offForAll') : null;
    const on = ambient ? pointer.calm === 'on' : now.on;
    const set = value => runtime.setOptions({ events: withEvent(runtime.getOptions().events, event, value) });
    function toggle(to) {
      if (ambient) {
        const write = calm => runtime.setOptions({ pointer: { calm } });
        does.change(label, { keys: ['pointer calm'], read: () => runtime.getOptions().pointer.calm, write }, () => write(to ? 'on' : 'off'));
        return;
      }
      does.change(label, { keys: [`event ${event}`], read: () => runtime.getOptions().events[event] ?? null, write: set }, () => set(pressedTo(event, them, runtime.getOptions().events)));
      if (eventNow(event, them, runtime.getOptions().events).why === 'own') does.say(t('everyone.ownOff'));      // (off all the same)
    }
    // (The button that plays it stands with the switch: before the name its arrow looks like one that opens the row.)
    const hint = why && now.why !== 'nobody' ? why : (!why && notInMode(does, null, event)) || whose(event, now);
    return line(named(label, hint), [
      btn(icon(isNow ? 'stop' : 'play'), () => play(does, event, them), { focus: `show:${event}`, kind: 'small show', 'aria-pressed': String(isNow), 'aria-label': `${t('showMe')}: ${label}`, title: t('showMe'), ...(now.why === 'nobody' && { locked: why, title: why }) }),
      sw({ focus: `event:${event}`, on, label, locked: why, toggle })], { key: event, kind: on ? 'event' : 'event off' });
  }));
}
// What it is, or whose, when not all of them do it.
function whose(event, { on, who, all }) {
  if (!on || all) return t(`everyone.${event}Is`);
  const key = event === 'parties' ? 'everyone.thrownBy' : 'everyone.only';
  return who.length > 2 ? t(`${key}Some`, { n: who.length }) : t(key, { names: new Intl.ListFormat(language(), { type: 'conjunction' }).format(who.map(me => companionName(me.design))) });
}

// In the picture all of them take turns. Where it doesn't live, one plays it on the screen.
const EVERYONE = 'everyone', onItsOwn = event => (event === 'bugs' ? 'pests:bug' : HABITS[event]);
function playing(does, event) {
  if (does.isPlaying(EVERYONE, event)) return [EVERYONE, event];
  const key = onItsOwn(event), id = does.onScreen().find(id => does.isPlaying(id, key));
  return id && [id, key];
}
async function play(does, event, them) {
  const current = playing(does, event);
  if (current) return does.play(...current);
  const { who } = eventNow(event, them, {}), one = who[0] ?? them.find(me => eventNow(event, [me], {}).why !== 'nobody');
  const { played, reason } = await (does.lives ? does.play(EVERYONE, event) : does.play(one.design.id, onItsOwn(event)));
  if (!played && reason !== 'replaced') does.say(t(['room', 'paused'].includes(reason) ? `reason.${reason}` : 'showFailed'));
}
