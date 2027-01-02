// Everyone: all who are on the screen stand in the big picture, and what is set here holds for all of them. One that was made larger or
// smaller by itself stays so much larger or smaller than the others, and one with an activity of its own keeps that.
import { STILL } from '../../../engine/activity.js';
import { ACTIONS } from '../../../engine/catalog.js';
import { language } from '../../../engine/i18n.js';
import { asChosen } from '../../../engine/settings.js';
import { ALWAYS, SNOW_AT_YOU, WEATHER_OFTEN, WEATHER_PILES, isAlways, oftenFor, ownTimes } from '../../../engine/weather-options.js';
import { snowToStop } from '../../../engine/weather/showers.js';
import { SCREEN_LEVELS, actionName, companionName, levelForAll, levelName } from '../../content.js';
import { sentences, t } from '../../strings.js';
import { allBut } from '../few.js';
import { hostRows } from '../host-rows.js';
import { changeable } from '../mode-ticks.js';
import { notInMode } from '../modes.js';
import { page } from '../page.js';
import { btn, fold, group, icon, line, seg, sw, value } from '../parts.js';
import { h } from '../tree.js';
import { HABITS, eventNow, pressedTo, withEvent } from './everyone-events.js';
import { everyoneByMode } from './everyone-modes.js';
import { again, look, modeRows, named, playEvent, playing, sizeRow } from './everyone-parts.js';
import { OWN, changeSnow, everySteps, inWords, lastsSteps, timesOf, withEvery, withLasts } from './everyone-snow.js';

// Where a person can change the modes themselves, every switch on it belongs to one of them: everyone-modes.js.
export function everyone(place, does) {
  if (changeable(does)) return everyoneByMode(place, does);
  const ids = does.onScreen();
  return page(place, does, { title: t('everyone'), picture: ids.length ? { scene: 'line', cast: ids, pick: true } : null },
    h('div', { class: 'columns' }, h('div', { key: 'left' }, general(place, does, ids), does.has.snow ? weather(place, does) : null), h('div', { key: 'right' }, events(does))));
}

// ---------- in general ----------
// How often they get together. (Never is only there where a host said so: for a person the switches of the events say that.)
const TOGETHER = { rarely: () => t('weather.rarely'), sometimes: () => t('weather.sometimes'), normal: () => levelName('normal'), often: () => t('weather.often') };
function general(place, does, ids) {
  return group(t('general'),
    sizeRow(does),
    hostRows(does, does.host.settings.size),
    does.modes ? modeRows(place, does) : levels(does, ids));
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

// ---------- the weather ----------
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

function play(does, event, them) {
  const { who } = eventNow(event, them, {}), one = who[0] ?? them.find(me => eventNow(event, [me], {}).why !== 'nobody');
  return playEvent(does, event, one?.design.id);
}
