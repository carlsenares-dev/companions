// Settings: the app's language and how the menu looks, who opens it when clicked, and what only the host has to set (has.js, `settings`).
import { LANGUAGES } from '../../../engine/i18n.js';
import { languagesOf } from '../../languages.js';
import { SOURCE_URL } from '../../source-code.js';
import { t } from '../../strings.js';
import { LOOK } from '../../theme.js';
import { hostRows } from '../host-rows.js';
import { page } from '../page.js';
import { group, line, seg, sw, value, way } from '../parts.js';
import { h } from '../tree.js';
import { clicksSay } from './clicks.js';

export function settings(place, does) {
  const { host } = does, its = host.settings;
  return page(place, does, { title: t('frame.settings') }, h('div', { class: 'columns' },
    h('div', { key: 'left' }, part('app', language(does), looks(does), does.has.opens ? way(t('clicks.row'), clicksSay(does), () => does.into('clicks'), { focus: 'clicks' }) : null, hostRows(does, its.app)),
      part('computer', hostRows(does, its.computer))),
    h('div', { key: 'right' }, part('walk', hostRows(does, its.walk)), part('about', hostRows(does, its.about), source(host.openSource)))));
}
// A group, where there is something in it. openApp(key) in menu.js finds it by its key, as it does each of the host's rows.
const SECTIONS = { app: 'app', computer: 'system', walk: 'places', about: 'about' };
function part(which, ...rows) {
  if (!rows.flat(Infinity).some(Boolean)) return null;
  const tree = group(t(`settings.${which}`), rows);
  return { ...tree, props: { ...tree.props, 'data-section': SECTIONS[which] } };
}

function language(does) {
  const { now, system, isPage } = languagesOf(does.runtime), label = t('language');
  return line(label, value(does, { focus: 'language', label, now, pick: code => does.setAll({ language: code }, label),
    options: [isPage && system ? ['auto', t('languagePage', { lang: system })] : ['auto', t('settings.sameTheme'), system], null, ...Object.entries(LANGUAGES).map(([code, name]) => [code, name, null, code])] }));
}

function looks(does) {
  const { look } = does;
  const its = (key, label, options) => ({ focus: `look:${key}`, label, now: look[key], options, pick: to => does.setLook(key, to, label) });
  const choice = (key, label, options) => line(label, value(does, its(key, label, options))), either = (key, label, options) => line(label, seg(its(key, label, options)));
  return [choice('theme', t('settings.theme'), [['system', t('settings.sameTheme')], ['light', t('themeLight')], ['dark', t('themeDark')]]),
    choice('color', t('settings.accent'), LOOK.color.map(color => [color, t(`settings.${color}`), patch(color, look.theme)])),
    line(t('settings.compact'), sw({ focus: 'look:density', on: look.density === 'compact', label: t('settings.compact'), toggle: on => does.setLook('density', on ? 'compact' : 'comfortable', t('settings.compact')) })),
    either('moves', t('settings.moves'), [['tiles', t('settings.tiles')], ['groups', t('settings.groups')]]),
    either('dots', t('settings.colors'), [['dots', t('settings.dots')], ['pictures', t('listAsPictures')]])];
}

// A little of a color beside its name, light or dark as the menu is.
const patch = (color, theme) => h('i', { class: 'patch companions-look', 'data-color': color, 'data-theme': theme });

// Where the code is stands here for every host: its license asks for that (ui/source-code.js). open(): for a host whose page can't open
// another one.
const source = open => line(t('sourceCode'), h('a', { key: 'source', 'data-focus': 'source', class: 'btn small', href: SOURCE_URL, target: '_blank', rel: 'noopener', 'aria-label': `${t('settings.open')}: ${t('sourceCode')}`,
  onclick: open && (event => { event.preventDefault(); open(); }) }, t('settings.open')));
