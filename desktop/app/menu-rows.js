// What only the app can set, for the menu's Settings: this computer, where companions go, how sharp they are drawn, and
// about the app. Plain data, as ui/menu/README.md says it (What a host has); the menu draws it. Every list is made when it's
// asked for, so a row says what is so then, and one that has no use at that moment isn't in it.
//
//   text, language the menu's texts (t in ui/strings.js), and which language they are in now
//   store          the app's settings (store.js)
//   dock           it's a Mac: a Dock and not a taskbar, a login and not Windows
//   start          { on(), blocked(), set(on) } starting with the computer; set resolves once the computer has answered
//   overFullScreen whether there is a choice about full screen
//   places         whether there are places to go to (none on some systems, where windows aren't known either)
//   noInside       the apps that have no places inside, by their keys
//   isFine()       whether a screen has the pixels for "Extra sharp" now
//   access         { given(), element } the row for the Accessibility permission (access.js), null where none is needed
//   pictures       the element of the one for the desktop's pictures (pictures.js), or null
//   icon(app, name) an app's own icon, an element
//   version()      the row with the app's version (versionRow in ui/menu/host-rows.js)
//   licenses()     shows them
import { PART as ACCESS } from './access.js';
import { appKey } from './store.js';

const NAMES = 3;                                   // so many apps are named, of more it's said how many

export function menuRows({ text, language, store, dock, start, overFullScreen, places, noInside = [], isFine, access, pictures, icon, version, licenses }) {
  const place = (which, label) => ({ key: `place:${which}`, label, on: store.placeOn(which), set: on => store.setPlace(which, on) });

  // Each app has one choice: everywhere, only its windows, or never. While nobody goes inside any app (`contents`), and for one that has
  // nothing inside, it is its windows or never. An app that shows only its page is everywhere with its page on, and what reading that
  // costs stands beside that choice; a browser everywhere has a switch for its pages under it.
  const hasInside = (a, contents) => contents && !noInside.includes(appKey(a.app));
  const isIn = a => a.on && (a.web !== 'page' || a.page);
  const chosen = (a, inside) => (!a.window ? 'never' : inside && isIn(a) ? 'everywhere' : 'windows');
  const keep = new Set();                          // (an app in no list any more keeps its row, for Undo)
  function app(a, contents) {
    const key = appKey(a.app), inside = hasInside(a, contents), now = chosen(a, inside);
    // What an app shows can turn out later, so Undo puts back what every list said of it, and not only what was chosen here.
    const page = { saved: () => ({ page: store.pageChoice(a.app) }), restore: was => store.setPageOn(a.app, was.page) };
    const pages = { key: `pages:${key}`, label: text('itsPages'), hint: text('costBrowser'), on: a.page, set: on => store.setPageOn(a.app, on), ...page };
    return { key: `window:${key}`, label: a.name, icon: icon(a.app, a.name), now, also: [pages.key],
      options: [inside && ['everywhere', text('appEverywhere'), a.web === 'page' ? text('costPage') : null], ['windows', text(inside ? 'appWindows' : 'appItsWindows')], ['never', text('appNever')]].filter(Boolean),
      // (Never leaves what was chosen for its inside, and its windows without its inside what was chosen for its page.)
      set(to) {
        keep.add(key);
        store.setWindowOn(a.app, to !== 'never');
        if (to === 'never' || !inside) return;
        store.setAppOn(a.app, to === 'everywhere');
        if (to === 'everywhere' && a.web === 'page') store.setPageOn(a.app, true);
      },
      saved: () => ({ window: store.windowOn(a.app), inside: store.appOn(a.app), ...page.saved() }),
      restore(was) { keep.add(key); store.setWindowOn(a.app, was.window); store.setAppOn(a.app, was.inside); page.restore(was); },
      rows: () => (now === 'everywhere' && a.web === 'browser' ? [pages] : []) };
  }
  function apps(outside, contents) {
    const all = store.apps(keep), row = { key: 'apps', label: text('chooseApps'), rows: () => all.map(a => app(a, contents)) };
    if (!all.length) return { ...row, says: null, hint: text('windowAppsNone'), off: text('windowAppsNone') };
    // (Those with less than there is to choose for them.)
    const out = all.filter(a => { const inside = hasInside(a, contents); return chosen(a, inside) !== (inside ? 'everywhere' : 'windows'); });
    const names = () => new Intl.ListFormat(language(), { type: 'conjunction' }).format(out.map(a => a.name));
    return { ...row, says: !out.length ? (outside ? text('all') : null) : out.length <= NAMES ? text('chooseAppsNot', { names: names() }) : text('chooseAppsNotMany', { n: out.length }) };
  }

  // A login is what every computer has, so it's what a system without places says too (Linux). Only Windows is named.
  const windows = !dock && places;
  return {
    computer: () => [
      { key: 'start', label: text(windows ? 'startWindows' : 'startMac'), on: start.on(), set: start.set,
        ...(start.blocked?.() && { hint: text('startUnavailable'), off: text('startUnavailable') }) },
      places && { key: 'bigAttacks', label: text('bigAttacksOver'), hint: text('bigAttacksOverAbout'), on: store.bigAttacksOver(), set: store.setBigAttacksOver },
    ].filter(Boolean),
    // On a Mac the desktop's widgets and ordinary windows need no Accessibility permission. The apps stay without "Windows" too: one
    // that is chosen as never has its screen to itself in full screen.
    walk() {
      const full = overFullScreen && { key: 'fullscreen', label: text('overFullScreen'), on: store.overFullScreen(), set: store.setOverFullScreen };
      if (!places) return full ? [full] : [];
      const icons = place('icons', text(dock ? 'placeIconsMac' : 'placeIcons')), given = !access || access.given();
      const outside = place('windows', text('placeWindows')), contents = given && outside.on && place('apps', text('placeApps'));
      return [full, icons, given && place('taskbar', text(dock ? 'placeDock' : 'placeTaskbar')), outside, contents,
        apps(outside.on, Boolean(contents && contents.on)), given && { ...place('byHand', text('placeByHand')), hint: text('placeByHandIs') },
        access && { key: ACCESS, element: access.element }, pictures && access && given && icons.on && { key: 'pictures', element: pictures }].filter(Boolean);
    },
    size: () => (isFine() ? [{ key: 'extraSharp', label: text('extraSharp'), hint: text('extraSharpCosts'), on: store.extraSharp(), set: store.setExtraSharp }] : []),
    about: () => [version(), { key: 'licenses', label: text('licenses'), hint: text('licensesHint'), text: text('settings.open'), go: licenses }],
  };
}

// Whether everyone is hidden, for the menu's Hide everyone. The app says it (`isNow`, and every change with heard(on)); what was asked
// for here counts from when it is sent, until the app says otherwise or can't do it. ask(on): one after the other, or an older wish could
// come last.
export function hiding({ isNow, ask }) {
  let app = isNow, shown = isNow, work = Promise.resolve();
  return {
    hidden: () => shown,
    hide(on) {
      const done = work.then(async () => {
        shown = on;
        try { await ask(on); } catch (error) { shown = app; throw error; }
      });
      work = done.catch(() => {});
      return done;
    },
    heard(on) { app = shown = on; },
    settled: () => work,
  };
}
