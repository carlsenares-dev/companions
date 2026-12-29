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
  const choice = (key, name, label, off, rows) => ({ key: `${key}:${name}`, label, rows, on: !off.has(name),
    set(on) { if (on) off.delete(name); else off.add(name); } });
  const app = name => choice('window', name, name, now.outside, () => now.inside ? [
    choice('app', name, t('insideApp', { name }), now.off, () => name === 'Browser' ? [row('pages', t('itsPages'), { hint: t('costBrowser') })] : []),
  ] : []);
  // (Each time another of the answers there are, after a moment.)
  const ANSWERS = ['newest', 'newer', 'system', 'computer', 'unknown'];
  let looks = 0;
  const look = () => new Promise(done => setTimeout(done, 700, ANSWERS[looks++ % ANSWERS.length]));
  const APPS = ['Browser', 'Mail', 'Notes', 'Calendar'];
  function summary() {
    const out = APPS.filter(name => now.outside.has(name) || (now.inside && now.off.has(name)));
    if (!out.length) return t('all');
    return out.length > 3 ? t('countOn', { n: APPS.length - out.length, m: APPS.length }) : t('chooseAppsNot', { names: new Intl.ListFormat(language(), { type: 'conjunction' }).format(out) });
  }
  const settings = {
    size: () => [row('sharp', t('extraSharp'), { hint: t('extraSharpCosts') })],
    computer: () => [row('login', t('startMac')), row('full', t('overFullScreen')), row('attacks', t('bigAttacksOver'), { hint: t('bigAttacksOverAbout') })],
    walk: () => [row('icons', t('placeIconsMac')), row('dock', t('placeDock')), row('windows', t('placeWindows')),
      ...(now.windows ? [row('inside', t('placeApps')), { key: 'apps', label: t('chooseApps'), says: summary(), rows: () => APPS.map(app) }] : []),
      row('byHand', t('placeByHand'), { hint: t('placeByHandIs') })],
    about: () => [versionRow({ version: '0.9', look }), { key: 'licenses', label: t('licenses'), hint: t('licensesHint'), text: t('settings.open'), go: () => 'In the app, a window with the licenses opens' }],
  };
  return { everyone, opens, settings, storesAtOnce: true };
}
