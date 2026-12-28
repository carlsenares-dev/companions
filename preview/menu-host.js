// What the desktop app and the website give the menu (ui/menu/README.md), as the preview has it: everyone can be hidden for a while,
// and the rest is made up, in the words of the app on a Mac, so that every page can be looked at and tried here. Nothing of the made-up part is saved. (Whom the menu has
// known is written at once, as in the app.)
import { language } from '../engine/i18n.js';
import { versionRow } from '../ui/menu/host-rows.js';
import { t } from '../ui/strings.js';

export function menuHost({ runtime, canvas }) {
  let isHidden = false;
  const everyone = {
    hidden: () => isHidden,
    hide(on) { isHidden = on; canvas.hidden = on; if (on) runtime.stop(); else runtime.start(); },
  };

  // Which companions open the menu when they're clicked: one rule for all of them, and those that are set otherwise.
  let rule = true, own = {};
  const opens = {
    of: id => own[id] ?? rule,
    set(id, on) { own = { ...own, [id]: on }; if (on === rule) delete own[id]; },
    all(on) { rule = on; own = {}; },
    saved: () => ({ rule, own }),
    restore(saved) { ({ rule, own } = saved); },
  };

  const now = { sharp: false, login: true, full: false, attacks: true, icons: true, dock: true, windows: true, inside: true, off: new Set(['Mail']), outside: new Set(), pages: true, byHand: true };
  const row = (key, label, more) => ({ key, label, on: now[key], set(on) { now[key] = on; }, ...more });
  // Each app has one choice, as in the app: everywhere, only its windows, or never, and without the first while they go inside none.
  // (Notes is one that shows a web page.)
  const goInside = () => now.windows && now.inside, put = (off, name, on) => { if (on) off.delete(name); else off.add(name); };
  const chosen = name => (now.outside.has(name) ? 'never' : goInside() && !now.off.has(name) ? 'everywhere' : 'windows');
  const app = name => ({ key: `window:${name}`, label: name, now: chosen(name),
    options: [goInside() && ['everywhere', t('appEverywhere'), name === 'Notes' ? t('costPage') : null], ['windows', t(goInside() ? 'appWindows' : 'appItsWindows')], ['never', t('appNever')]].filter(Boolean),
    set(to) { put(now.outside, name, to !== 'never'); if (to !== 'never' && goInside()) put(now.off, name, to === 'everywhere'); },
    saved: () => ({ window: !now.outside.has(name), inside: !now.off.has(name) }),
    restore(was) { put(now.outside, name, was.window); put(now.off, name, was.inside); },
    rows: () => (name === 'Browser' && chosen(name) === 'everywhere' ? [row('pages', t('itsPages'), { hint: t('costBrowser') })] : []) });
  // (Each time another of the answers there are, after a moment.)
  const ANSWERS = ['newest', 'newer', 'system', 'computer', 'unknown'];
  let looks = 0;
  const look = () => new Promise(done => setTimeout(done, 700, ANSWERS[looks++ % ANSWERS.length]));
  const APPS = ['Browser', 'Mail', 'Notes', 'Calendar'];
  function summary() {
    const out = APPS.filter(name => chosen(name) !== (goInside() ? 'everywhere' : 'windows'));
    if (!out.length) return now.windows ? t('all') : null;
    return out.length > 3 ? t('chooseAppsNotMany', { n: out.length }) : t('chooseAppsNot', { names: new Intl.ListFormat(language(), { type: 'conjunction' }).format(out) });
  }
  const settings = {
    size: () => [row('sharp', t('extraSharp'), { hint: t('extraSharpCosts') })],
    computer: () => [row('login', t('startMac')), row('attacks', t('bigAttacksOver'), { hint: t('bigAttacksOverAbout') })],
    walk: () => [row('full', t('overFullScreen')), row('icons', t('placeIconsMac')), row('dock', t('placeDock')), row('windows', t('placeWindows')),
      ...(now.windows ? [row('inside', t('placeApps'))] : []), { key: 'apps', label: t('chooseApps'), says: summary(), rows: () => APPS.map(app) },
      row('byHand', t('placeByHand'), { hint: t('placeByHandIs') })],
    about: () => [versionRow({ version: '0.9', look }), { key: 'licenses', label: t('licenses'), hint: t('licensesHint'), text: t('settings.open'), go: () => 'In the app, a window with the licenses opens' }],
  };
  return { everyone, opens, settings, storesAtOnce: true };
}
