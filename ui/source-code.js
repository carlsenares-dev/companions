// Where the code of Companions is. Its license (AGPL-3.0) gives everybody who uses it the right to get it, also on
// a website, so this row stands at the end of the menu's App settings wherever there is a menu.
import { t } from './strings.js';
import { h } from './dom.js';

export const SOURCE_URL = 'https://github.com/carlsenares-dev/companions';

// open(): for a host whose page can't open another one (the desktop app's window). Without it the link opens a tab.
export function sourceRow(open = null) {
  return h('p', { class: 'source-row' }, h('span', {}, t('sourceCode')),
    h('a', { class: 'link', href: SOURCE_URL, target: '_blank', rel: 'noopener', 'data-focus': 'source', onclick: open && (e => { e.preventDefault(); open(); }) }, SOURCE_URL.replace('https://', '')));
}
