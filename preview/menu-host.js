// What the desktop app and the website give the new menu (ui/menu/README.md), as the preview has it: everyone can be hidden for a while,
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

  const now = { sharp: false, login: true, full: false, attacks: true, icons: true, dock: true, inside: true, off: ['Mail'], pages: true, byHand: true };
  const row = (key, label, more) => ({ key, label, on: now[key], set(on) { now[key] = on; }, ...more });
  const app = label => ({ key: `app:${label}`, label, on: !now.off.includes(label), set(on) { now.off = on ? now.off.filter(one => one !== label) : [...now.off, label]; },
    ...(label === 'Browser' && { rows: () => [row('pages', t('itsPages'), { hint: t('costBrowser') })] }) });
  // (Each time another of the three answers there are, after a moment.)
  let looks = 0;
  const look = () => new Promise(done => setTimeout(done, 700, ['newest', 'newer', 'unknown'][looks++ % 3]));
  const APPS = ['Browser', 'Mail', 'Notes', 'Calendar'];
  const settings = {
    size: () => [row('sharp', t('extraSharp'), { hint: t('extraSharpCosts') })],
    computer: () => [row('login', t('startMac')), row('full', t('overFullScreen')), row('attacks', t('bigAttacksOver'), { hint: t('bigAttacksOverAbout') })],
    walk: () => [row('icons', t('placeIconsMac')), row('dock', t('placeDock')), row('inside', t('placeApps')),
      ...(now.inside ? [{ key: 'apps', label: t('chooseApps'), says: now.off.length ? t('chooseAppsNot', { names: new Intl.ListFormat(language(), { type: 'conjunction' }).format(now.off) }) : t('all'), rows: () => APPS.map(app) }] : []),
      row('byHand', t('placeByHand'), { hint: t('placeByHandIs') })],
    about: () => [versionRow({ version: '0.9', look }), { key: 'licenses', label: t('licenses'), hint: t('licensesHint'), text: t('settings.open'), go: () => 'In the app, a window with the licenses opens' }],
  };
  return { everyone, opens, settings, storesAtOnce: true };
}
