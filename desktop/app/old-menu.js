// What the menu there was before (ui/panel.js, which-menu.js: 'old') has from the settings window, made here in that menu's own
// controls: on each companion's page "Clicking it opens the settings", and the sections of its App settings: "Extra sharp", where
// companions go, starting with the system and showing over full-screen apps, the weather, and Licenses. They set the same as the rows
// the other menu draws itself (menu-rows.js). settings.js loads this only for that menu, and an app with the other one doesn't have it.
//
//   oldParts({ runtime, redraw, ... })   → { switches, appSections, screensChanged() }: the first two are for the menu, and
//                                          screensChanged() is for when a screen on which "Extra sharp" can be chosen came or went
//
// Besides the runtime and redraw() it takes what menuRows takes, start with isBusy(): the computer hasn't answered yet.
import { h, labeledSwitch, hint } from '../ui/dom.js';
import { weatherSection } from '../ui/weather-card.js';
import { t } from '../ui/strings.js';
import { sharpRow } from './sharp-row.js';
import { appKey } from './store.js';

document.head.append(h('link', { rel: 'stylesheet', href: new URL('./old-menu.css', import.meta.url).href }));

export function oldParts({ runtime, redraw, store, dock, places: hasPlaces, overFullScreen, isFine, start, access, pictures, icon, licenses }) {
  const clickOpens = {
    label: () => t('clickOpens'),
    get: id => store.opensSettings(id),
    set: (id, on) => store.setOpensSettings(id, on),
    title: (on, name) => t(on ? 'clickOpensOn' : 'clickOpensOff', { name }),
  };

  // ---------- where companions go ----------
  const PLACE = {
    icons: { text: () => t(dock ? 'placeIconsMac' : 'placeIcons') },         // (a Mac has widgets there, too)
    taskbar: { text: () => t(dock ? 'placeDock' : 'placeTaskbar') },   // on a Mac the taskbar is the Dock
    apps: { text: () => t('placeApps') },
    byHand: { text: () => t('placeByHand'), title: on => t(on ? 'placeByHandOn' : 'placeByHandOff') },   // nobody goes there on their own
  };
  const placeRow = which => {
    const on = store.placeOn(which);
    return h('div', { class: 'place' }, labeledSwitch({ on, text: PLACE[which].text(), title: PLACE[which].title?.(on) ?? t(on ? 'placeOn' : 'placeOff'), focus: `place:${which}`,
      onToggle: v => { store.setPlace(which, v); redraw(); } }));
  };

  // An app's row: its switch with its icon and name; an app that shows only its page has that one
  // switch (turning it on lets companions into the app too); a browser keeps its own switch and gets
  // a second one for its pages; either shows what reading a page costs.
  function appRow(a, inside) {
    const page = a.web === 'page', on = page ? a.on && a.page : a.on;
    const label = [icon(a.app, a.name), h('span', {}, a.name)];
    const main = labeledSwitch({ on, text: label, title: t(on ? 'appOn' : 'appOff', { name: a.name }), focus: `app:${appKey(a.app)}`,
      onToggle: () => {
        if (page) {
          if (!on && !store.appOn(a.app)) store.setAppOn(a.app, true);
          store.setPageOn(a.app, !on);
        } else store.setAppOn(a.app, !store.appOn(a.app));
        redraw();
      } });
    const pages = a.web === 'browser' ? labeledSwitch({ on: a.on && a.page, text: t('itsPages'), focus: `pages:${appKey(a.app)}`,
      title: t(a.on && a.page ? 'appOn' : 'appOff', { name: a.name }), onToggle: () => { store.setPageOn(a.app, !store.pageOn(a.app)); redraw(); } }) : null;
    for (const sw of [main, pages]) if (sw) sw.querySelector('.sw').disabled = !inside || (sw === pages && !a.on);
    pages?.classList.add('pages');
    return h('div', { class: 'app' }, main, pages, a.web ? hint(t(a.web === 'browser' ? 'costBrowser' : 'costPage'), 'cost') : null);
  }

  function places() {
    if (access && !access.given()) return [placeRow('icons'), access.element];
    const inside = store.placeOn('apps'), list = store.apps();
    return [
      placeRow('icons'), placeRow('taskbar'), placeRow('apps'), placeRow('byHand'),
      hint(list.length ? t('appsHint') : t('appsNone'), 'apps-hint'),
      list.length ? h('div', { class: 'apps' + (inside ? '' : ' dim') }, list.map(a => appRow(a, inside))) : null,
      access ? access.element : null,
      pictures && access?.given() && store.placeOn('icons') ? pictures : null,
    ];
  }

  // ---------- the computer, licenses ----------
  function startRow() {
    if (start.blocked()) return h('div', { class: 'place' }, t('startUnavailable'));
    const on = start.on();
    return h('div', { class: 'place' }, labeledSwitch({ on, text: t(dock ? 'startMac' : 'startWindows'), title: t(on ? 'startOn' : 'startOff'), focus: 'start',
      onToggle: wanted => { if (!start.isBusy()) start.set(wanted); } }));
  }
  // No switch where the app has none.
  function fullScreenRow() {
    if (!overFullScreen) return null;
    const on = store.overFullScreen();
    return h('div', { class: 'place' }, labeledSwitch({ on, text: t('overFullScreen'), title: t(on ? 'overFullScreenOn' : 'overFullScreenOff'), focus: 'fullscreen',
      onToggle: v => { store.setOverFullScreen(v); redraw(); } }));
  }
  const licensesRow = () => h('div', { class: 'licenses-row' }, hint(t('licensesHint')),
    h('button', { type: 'button', class: 'btn', 'data-focus': 'licenses', onclick: () => licenses() }, t('settings.open')));

  // ---------- the sections ----------
  const parts = () => [
    ...(isFine() ? [{ key: 'sharp', icon: 'sharp', title: () => t('sharpTitle'), build: () => sharpRow({ store, changed: redraw }) }] : []),
    ...(hasPlaces ? [{ key: 'places', icon: 'places', title: () => t('placesTitle'), build: places }] : []),
    { key: 'system', icon: 'system', title: () => t('systemTitle'), build: () => [startRow(), fullScreenRow()] },
    ...(runtime.hasWeather ? [weatherSection({ runtime })] : []),
    { key: 'licenses', icon: 'rows', title: () => t('licenses'), build: licensesRow },
  ];
  const appSections = parts();
  return { switches: [clickOpens], appSections, screensChanged() { appSections.splice(0, appSections.length, ...parts()); } };   // (the menu has this list)
}
