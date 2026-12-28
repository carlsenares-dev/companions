// What only the app can set, for the menu's Settings: this computer, where companions walk, how sharp they are drawn, and
// about the app. Plain data, as ui/menu/README.md says it (What a host has); the menu draws it. Every list is made when it's
// asked for, so a row says what is so then, and one that has no use at that moment isn't in it.
//
//   text, language the menu's texts (t in ui/strings.js), and which language they are in now
//   store          the app's settings (store.js)
//   dock           it's a Mac: a Dock and not a taskbar, a login and not Windows
//   start          { on(), blocked(), set(on) } starting with the computer; set resolves once the computer has answered
//   overFullScreen whether there is a choice about full-screen apps
//   places         whether there are places to walk on (none on some systems, where windows aren't known either)
//   isFine()       whether a screen has the pixels for "Extra sharp" now
//   access         { given(), element } the row for the Accessibility permission (access.js), null where none is needed
//   pictures       the element of the one for the desktop's pictures (pictures.js), or null
//   icon(app, name) an app's own icon, an element
//   version()      the row with the app's version (versionRow in ui/menu/host-rows.js)
//   licenses()     shows them
import { PART as ACCESS } from './access.js';
import { appKey } from './store.js';

const NAMES = 3;                                   // so many apps are named, of more it's said how many

export function menuRows({ text, language, store, dock, start, overFullScreen, places, isFine, access, pictures, icon, version, licenses }) {
  const place = (which, label) => ({ key: `place:${which}`, label, on: store.placeOn(which), set: on => store.setPlace(which, on) });

  // An app that shows only its page has one switch for both, and letting them onto the page lets them into the app. A browser has
  // its own, and under it one for its pages. What reading a page costs is said where it's chosen.
  const isIn = a => a.on && (a.web !== 'page' || a.page);
  // Which of these an app is can turn out later, so Undo puts back what was chosen for both, and not only what its switch said.
  const keep = new Set();
  function inside(a) {
    const key = appKey(a.app), page = { saved: () => ({ page: store.pageChoice(a.app) }), restore: was => store.setPageOn(a.app, was.page) };
    const row = { key: `app:${key}`, label: text('insideApp', { name: a.name }), on: isIn(a), also: [`pages:${key}`],
      saved: () => ({ inside: store.appOn(a.app), ...page.saved() }), restore(was) { keep.add(key); store.setAppOn(a.app, was.inside); page.restore(was); } };
    if (a.web === 'page') return { ...row, hint: text('costPage'), set(on) { if (on && !store.appOn(a.app)) store.setAppOn(a.app, true); store.setPageOn(a.app, on); } };
    const pages = () => [{ key: `pages:${key}`, label: text('itsPages'), hint: text('costBrowser'), on: store.pageOn(a.app), set: on => store.setPageOn(a.app, on), ...page }];
    return { ...row, set(on) { keep.add(key); store.setAppOn(a.app, on); }, ...(a.web === 'browser' && { rows: pages }) };
  }
  function apps(contents) {
    const all = store.apps(keep);
    const row = { key: 'apps', label: text('chooseApps'), rows: () => all.map(a => ({
      key: `window:${appKey(a.app)}`, label: a.name, icon: icon(a.app, a.name), on: a.window,
      set(on) { keep.add(appKey(a.app)); store.setWindowOn(a.app, on); },
      rows: () => contents && a.window ? [inside(a)] : [],
    })) };
    if (!all.length) return { ...row, says: null, hint: text('windowAppsNone'), off: text('windowAppsNone') };
    // (One is left out when its windows are off or, while they go inside apps at all, what is in them.)
    const out = all.filter(a => !a.window || (contents && !isIn(a))), names = () => new Intl.ListFormat(language(), { type: 'conjunction' }).format(out.map(a => a.name));
    return { ...row, says: !out.length ? text('all') : out.length <= NAMES ? text('chooseAppsNot', { names: names() }) : text('countOn', { n: all.length - out.length, m: all.length }) };
  }

  // A login is what every computer has, so it's what a system without places says too (Linux). Only Windows is named.
  const windows = !dock && places;
  return {
    computer: () => [
      { key: 'start', label: text(windows ? 'startWindows' : 'startMac'), on: start.on(), set: start.set,
        ...(start.blocked?.() && { hint: text('startUnavailable'), off: text('startUnavailable') }) },
      overFullScreen && { key: 'fullscreen', label: text('overFullScreen'), on: store.overFullScreen(), set: store.setOverFullScreen },
      places && { key: 'bigAttacks', label: text('bigAttacksOver'), hint: text('bigAttacksOverAbout'), on: store.bigAttacksOver(), set: store.setBigAttacksOver },
    ].filter(Boolean),
    // On a Mac the desktop's widgets and ordinary windows need no Accessibility permission.
    walk() {
      if (!places) return [];
      const icons = place('icons', text(dock ? 'placeIconsMac' : 'placeIcons')), given = !access || access.given();
      const outside = place('windows', text('placeWindows')), contents = given && outside.on && place('apps', text('placeApps'));
      return [icons, given && place('taskbar', text(dock ? 'placeDock' : 'placeTaskbar')), outside, contents,
        outside.on && apps(contents.on), given && { ...place('byHand', text('placeByHand')), hint: text('placeByHandIs') },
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
