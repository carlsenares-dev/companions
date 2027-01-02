// Everyone, where a person can change the modes themselves. At the top stands the mode of the screen. Under it, by its name, are the switches of
// one mode, what happens now and then and which animations there are: of the screen's, or of another one somebody was led to (off-words.js).
// Below that is what counts in all of them. mode-ticks.js says what each row shows and changes; nothing here works that out by itself.
import { MODES } from '../../../engine/mode-rules.js';
import { snowToStop } from '../../../engine/weather/showers.js';
import { ALWAYS, SNOW_AT_YOU, WEATHER_OFTEN, isAlways, oftenFor, ownTimes } from '../../../engine/weather-options.js';
import { sentences, t } from '../../strings.js';
import { hostRows } from '../host-rows.js';
import { isChanged, pressEvent, reset, switchIn } from '../mode-ticks.js';
import { modeName } from '../modes.js';
import { eventName, exceptLink, offLink } from '../off-words.js';
import { page } from '../page.js';
import { btn, fold, group, icon, line, seg, sw, value } from '../parts.js';
import { playAlone } from '../tile-plays.js';
import { h } from '../tree.js';
import { again, look, modeRows, named, playEvent, playing, sizeRow } from './everyone-parts.js';
import { sizes } from './everyone-sizes.js';
import { OWN, changeSnow, everySteps, inWords, lastsSteps, timesOf, withEvery, withLasts } from './everyone-snow.js';

// In the order they stand in.
const EVENTS = ['parties', 'fights', 'bugs', 'evil', 'snow', 'pointer', 'naps'];

export function everyoneByMode(place, does) {
  const ids = does.onScreen(), screen = does.modes.now().mode, mode = place.mode ?? screen;
  const choose = to => { place.turn({ mode: null }); does.modes.set(to); };
  return page(place, does, { title: t('everyone'), picture: ids.length ? { scene: 'line', cast: ids, pick: true } : null },
    h('section', { class: 'part', key: 'mode', 'data-part': t('everyone.mode') }, modeRows(place, does, choose)),
    h('section', { class: 'of-mode', key: 'of-mode', 'aria-label': modeName(mode), 'data-mode': mode, ...watched(place, does) }, head(place, does, mode, screen),
      h('div', { class: 'columns' }, h('div', { key: 'left' }, events(place, does, mode)), h('div', { key: 'right' }, sizes(place, does, mode)))),
    h('div', { class: 'for-all', key: 'for-all', ...watched(place, does) }, group(t('general'), sizeRow(does), hostRows(does, does.host.settings.size))));
}

// Whose switches these are. What was changed in this mode can go back to how it came, and that back again right there.
function head(place, does, mode, screen) {
  const what = t('frame.of', { name: modeName(mode), what: t('recolor.reset') }), back = () => { does.goTo('reset'); reset(does, mode, what); };
  const canReset = isChanged(does, mode), canUndo = !canReset && does.canUndoOf('reset', mode);
  return h('div', { class: 'mode-head', key: 'head' }, h('h2', { class: 'mode-name', key: 'name' }, modeName(mode)), mode === screen ? null : h('small', { key: 'now' }, t('everyone.now', { mode: modeName(screen) })),
    canReset ? btn(t('recolor.reset'), back, { focus: 'reset', kind: 'small', 'aria-label': what })
      : canUndo ? btn([icon('undo'), t('undo')], () => does.undoOf('reset', mode), { focus: 'reset', kind: 'undo' }) : null);
}

// ---------- what happens now and then ----------
function events(place, does, mode) {
  const has = { snow: does.has.snow, pointer: does.has.animations };
  return group(t('everyone.events'), EVENTS.filter(event => has[event] ?? true).map(event => (event === 'snow' ? snow(place, does, mode) : line(named(eventName(event), event === 'evil' ? t('everyone.evilIs') : null, t(`everyone.${event}Is`), exceptLink(does, switchIn(does, mode, event), `except:${event}`)), [
    playButton(does, event, switchIn(does, mode, event).off?.what === 'nobody'), switchOf(does, mode, event)], rowKind(does, mode, event)))));
}
// (Pale where it's off, and where nobody on the screen takes part.)
function rowKind(does, mode, event) { const { on, exceptAll } = switchIn(does, mode, event); return { key: event, kind: on && !exceptAll ? 'event' : 'event off' }; }
// then(to): once that counts. Refused, nothing has changed.
function switchOf(does, mode, event, then = () => {}) {
  const { kind, on, off } = switchIn(does, mode, event), label = eventName(event);
  return kind === 'switch' ? sw({ focus: `event:${event}`, on, label, toggle: async to => { if (await pressEvent(does, mode, { name: event, label }, to)) then(to); } }) : offLink(does, off, `event:${event}`);
}
// (The button that plays it stands with the switch: before the name its arrow looks like one that opens the row.)
function playButton(does, event, isNobodys) {
  const label = eventName(event), isNow = !!playing(does, event), can = does.onScreen().filter(id => does.runtime.inspect.canAt(id, event));
  // (A nap isn't for all of them in turn: one lies down, seen by itself.)
  function play() {
    if (event !== 'naps') return playEvent(does, event, can[0]);
    const [id, key] = playing(does, event) ?? [can[0], 'nap'];
    return playAlone(does, { id, key }).then(({ played, reason }) => { if (!played && reason !== 'replaced') does.say(t('showFailed')); });
  }
  return btn(icon(isNow ? 'stop' : 'play'), play, { focus: `show:${event}`, kind: 'small show', 'aria-pressed': String(isNow), 'aria-label': `${t('showMe')}: ${label}`, title: t('showMe'), ...((isNobodys || !can.length) && { locked: t('everyone.nobodyCan') }) });
}

// ---------- snow ----------
// Snow in the big picture once something is saved: none where somebody has left the page by then.
function lookLater(place, does) {
  const visit = () => place.here('everyone:visit', () => ({ end() {} })), here = visit();
  return on => { if (visit() === here) look(place, does, on); };
}
// One switch for the mode. Under it is how it snows, which is the same in all of them. While it's off and snows for once, that counts as well, but
// for how often.
function snow(place, does, mode) {
  const { runtime, around } = does, { alive } = runtime.getOptions(), { on } = switchIn(does, mode, 'snow'), isOnHere = switchIn(does, does.modes.now().mode, 'snow').on;
  const { often: chosenOften, piles, bottom, overFull, balls, atYou } = runtime.inspect.weatherChoice();
  const often = runtime.getPreference('weather.often', '') ? chosenOften : MODES.lively.snow;      // (as long as nobody chose, it snows as often as where it does so by itself, and that is said for all modes)
  const { canStop, changesAt } = snowToStop(runtime.inspect.inForce(), Date.now()), isOwn = ownTimes(often) !== null, times = timesOf(place, often);
  again(place, does, changesAt);
  const set = (change, what) => changeSnow(does, what, change), later = lookLater(place, does);
  const somebody = !does.isHidden() && does.onScreen().some(id => !around.onScreen(runtime.inspect.all[id]).waits), locked = !somebody ? t('weather.nobody') : !alive ? t('reason.paused') : null;
  // To have it now, more of it, and none. While it's switched off in the screen's mode it snows for once, and the switch stays as it is.
  async function begin() {
    const what = t(canStop ? 'weather.more' : 'everyone.snowNow');
    if (isOnHere) changeSnow(does, what, { started: true, more: true }, () => (canStop ? runtime.commands.moreSnow() : runtime.commands.startShower()));
    else if (!await does.modes.snowNow?.()) { does.say(t('made.no.failed')); return; }
    later(true);
  }
  function end() {
    const stop = () => runtime.commands.stopSnow();
    if (isOnHere ? changeSnow(does, t('weather.stop'), { ended: true, more: true }, stop) : stop()) { look(place, does, false); does.goTo('weather.now'); }
  }
  const hasRows = on || snowsForOnce(place, canStop, on);
  const now = btn(t(canStop ? 'weather.more' : 'everyone.snowNow'), begin, { focus: 'weather.now', kind: 'small', locked, ...(!locked && { title: t(canStop ? 'weather.moreAbout' : 'weather.power') }) });
  const stop = canStop ? btn(t('editor.stop'), end, { focus: 'weather.stop', kind: 'small', 'aria-label': t('weather.stop'), 'data-else': 'weather.now', locked, ...(!locked && { title: isOnHere && !isAlways(often) ? t('weather.stopAbout') : null }) }) : null;
  function opened({ currentTarget }) {
    does.fold('weather.fold');
    does.reveal(currentTarget.parentElement.querySelector('[data-line="atYou"], [data-line="balls"]') ?? currentTarget); does.reveal(currentTarget);      // (down to the last row it opens, as far as there is room for them under it)
  }
  const turned = (key, is, label, about, { says = null, to = is => ({ [key]: is }) } = {}) => line(named(label, says, about), sw({ focus: `weather.${key}`, on: is, label, toggle: is => set(to(is), label) }), { key, kind: 'inner', orElse: 'event:snow' });
  const chosen = (key, steps, to) => line(t(`weather.${key}`), value(does, { focus: `weather.${key}`, label: t(`weather.${key}`), now: times[key], options: steps(times).map(n => [n, inWords(n)]), pick: n => set({ often: to(times, n) }, t('everyone.often')) }), { key, kind: 'inner', orElse: 'weather.often' });
  return [
    line(named(eventName('snow'), null, t('weather.about')), [h('div', { class: 'snow-does', key: 'does' }, now, stop), switchOf(does, mode, 'snow', later)], rowKind(does, mode, 'snow')),
    hasRows && [
      on && line(named(t('everyone.often'), t('everyone.inEvery')), value(does, { focus: 'weather.often', label: t('everyone.often'), now: isOwn ? OWN : often,
        options: [...WEATHER_OFTEN.map(key => [key, t(`weather.${key}`), t(`weather.${key}Is`)]), [ALWAYS, t('weather.always')], [OWN, t('weather.own')]],
        pick: key => { set({ often: key === OWN ? oftenFor(times) : key }, t('everyone.often')); look(place, does, true); } }), { key: 'often', kind: 'inner', orElse: 'event:snow' }),
      on && isOwn && [chosen('every', everySteps, withEvery), chosen('lasts', lastsSteps, withLasts)],
      fold(does, { focus: 'weather.fold', title: t('more'), kind: 'grouprow inner', orElse: 'event:snow', onclick: opened }),
      place.isOpen('weather.fold') && [
        turned('piles', piles === 'fast', t('everyone.pilesFast'), t('weather.fastIs'), { to: is => ({ piles: is ? 'fast' : 'slowly' }) }),
        turned('bottom', bottom, t('weather.bottom'), t('weather.bottomAbout')), turned('overFull', overFull, t('weather.overFull'), t('weather.overFullAbout')),
        turned('balls', balls, t('weather.balls'), sentences(t('weather.ballsAbout'), t('weather.rub')), { says: t('everyone.ballsIs') }),
        // (Without snowballs nobody throws any.)
        balls && line(t('weather.atYou'), seg({ focus: 'weather.atYou', label: t('weather.atYou'), now: atYou, options: SNOW_AT_YOU.map(key => [key, t(`weather.atYou.${key}`), t(`weather.atYou.${key}Is`)]), pick: key => set({ atYou: key }, t('weather.atYou')) }), { key: 'atYou', kind: 'inner', orElse: 'weather.balls' })]],
  ];
}

// Whether the rows are there while the switch is off: as long as there is snow. After that they stay while the pointer is on them or further down,
// where all of it would move, and while one of them has the focus.
const onceIn = place => place.here('everyone:once', () => ({ isOn: false, isOver: false, pointer: false, focus: false, end() {} }));
function snowsForOnce(place, isSnow, on) {
  const once = onceIn(place), isKept = once.isOn && (once.pointer || once.focus);
  once.isOn = !on && (isSnow || isKept);
  once.isOver = once.isOn && !isSnow;
  return once.isOn;
}
const ROWS = '[data-focus^="weather."]:not([data-focus="weather.now"], [data-focus="weather.stop"])';
// (For each part of the page that has those rows or stands under them.)
function watched(place, does) {
  const once = onceIn(place), isRow = node => !!node?.closest?.(ROWS);
  function now(what, is) {
    once[what] = is;
    if (once.isOver && !once.pointer && !once.focus) does.redraw();
  }
  return {
    onpointerover({ currentTarget, clientY }) {
      const row = currentTarget.parentElement.querySelector('[data-line="snow"]');
      now('pointer', !!row && clientY > row.getBoundingClientRect().bottom);
    },
    onpointerleave({ relatedTarget }) { if (!relatedTarget?.closest?.('.of-mode, .for-all')) now('pointer', false); },
    onfocusin({ target }) { now('focus', isRow(target)); },
    // (When the whole window loses it, it comes back to the same place.)
    onfocusout({ target, relatedTarget }) { if (relatedTarget || target.getRootNode().activeElement !== target) now('focus', isRow(relatedTarget)); },
  };
}
