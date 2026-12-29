// Rows that only a host can set (README.md: What a host has), drawn like all the others: in Settings, and under Size on Everyone.
//   hostRows(does, does.host.settings.size)      the list as the host gives it at this moment, or nothing where it has none
//   versionRow({ version, look })                a row for that list: the app's version, and a button that looks for a newer one
import { t } from '../strings.js';
import { btn, check, fold, icon, line, sw, value } from './parts.js';
import { attempt, h, kept } from './tree.js';

// (A host's list that can't be made leaves the rest of the page as it is.)
export function hostRows(does, list) {
  return attempt(() => (list?.() ?? []).map(row => hostRow(does, row, () => list()?.find(({ key }) => key === row.key))), () => []);
}

// again: asks for the same row once more, as it is by then. deep: how many rows it belongs to, one under the other. of: the line that
// opens the list it's in. There it's one of several of a kind, so it has a check mark.
function hostRow(does, row, again, { deep = 0, of = null } = {}) {
  const { key, label, hint = null, off = null, says = null } = row, kind = ['', 'inner', 'inner deep', 'inner deeper'][Math.min(deep, 3)], at = { key, kind };
  const more = (of = null) => (row.rows?.() ?? []).map(one => hostRow(does, one, () => again()?.rows?.()?.find(other => other.key === one.key), { deep: deep + 1, of }));
  const marked = (tree, props = {}) => ({ ...tree, props: { ...tree.props, 'data-section': key, 'data-in': of, ...props } });
  if (row.element) return marked(h('div', { class: `line ${kind}`.trim(), key }, kept('element', row.element)));

  const answer = row.go ? answers(does.place).get(key) : null;
  const words = [signOf(row.icon), h('span', { key: 'label' }, label), hint ? h('small', { key: 'hint' }, hint) : null, row.go ? h('small', { key: 'answer', role: 'status' }, answer?.says) : null];
  const name = h('span', { class: 'name', key: 'name' }, words);
  if (row.options) return [marked(line(name, value(does, { focus: key, label, options: row.options, now: row.now, pick: to => does.setRow(again, to) }), at)), more(of)];
  if (row.set) return [marked(line(name, (of ? check : sw)({ focus: key, on: row.on, label, locked: off, toggle: on => does.setRow(again, on) }), at)), row.on ? more(of) : null];
  if (row.go) return marked(line(name, btn(row.text, () => press(does, row), { focus: key, kind: 'small', locked: off, 'aria-label': `${row.text}: ${label}`, 'aria-busy': answer?.isBusy ? 'true' : null }), at));
  const head = marked(fold(does, { focus: key, title: words, says, onclick: off ? null : ({ currentTarget }) => { does.fold(key); inView(currentTarget, does.reveal); } }), off ? { 'aria-disabled': 'true', title: off, 'aria-expanded': 'false' } : {});
  return [head, !off && does.place.isOpen(key) ? more(key) : null];
}
// The name of one of the menu's own icons, or an element the host made (an app's own picture).
const signOf = sign => (!sign ? null : typeof sign === 'string' ? icon(sign) : h('span', { class: 'ic', key: 'icon', 'aria-hidden': 'true' }, kept('its', sign)));

// Brings a row into view and, where it opens a list, as much of that as there is room for under it.
export function inView(row, reveal) {
  const last = [...row.parentElement.querySelectorAll('[data-in]')].filter(one => one.dataset.in === row.dataset.section).at(-1);
  if (last) reveal(last);
  reveal(row);
}

// ---------- a button and what came of it ----------
// What the host answers stands under the row's name until the page is left. It can take its time: until then the button does nothing more.
// (Whoever has left the page by then hears nothing of it.)
const answers = place => place.still('host-rows', () => new Map());
async function press(does, { key, go, meanwhile = null }) {
  const mine = answers(does.place), tell = now => { mine.set(key, now); does.redraw(); };
  if (mine.get(key)?.isBusy) return;
  tell({ isBusy: true, says: meanwhile });
  let says;
  try { says = await go(); } catch (error) { console.error(error); says = t('made.no.failed'); }
  tell({ isBusy: false, says: typeof says === 'string' ? says : null });
}

// look() resolves to one of these words, or anything else when it couldn't find out.
const FOUND = {
  newest: 'settings.newest', newer: 'settings.newer',
  system: 'settings.newerSystem', computer: 'settings.newerComputer',
};
export const versionRow = ({ version, look }) => ({ key: 'version', label: t('settings.version', { version }), text: t('settings.look'), meanwhile: t('settings.looking'),
  async go() {
    let found = null;
    try { found = await look(); } catch (error) { console.error(error); }
    return t(typeof found === 'string' && Object.hasOwn(FOUND, found) ? FOUND[found] : 'settings.unknown');
  } });
