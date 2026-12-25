// Rows that only a host can set (README.md: What a host has), drawn like all the others: in Settings, and under Size on Everyone.
//   hostRows(does, does.host.settings.size)      the list as the host gives it at this moment, or nothing where it has none
import { btn, fold, icon, line, sw } from './parts.js';
import { h, kept } from './tree.js';

export function hostRows(does, list) {
  return (list?.() ?? []).map(row => hostRow(does, row, () => list().find(({ key }) => key === row.key)));
}
// again: asks for the same row once more, as it is by then. inner: it belongs to the one above it.
function hostRow(does, row, again, inner = false) {
  const { key, label, hint = null, off = null, says = null } = row, kind = inner ? 'inner' : '', at = { key, kind };
  const more = () => (row.rows?.() ?? []).map(one => hostRow(does, one, () => again()?.rows?.().find(other => other.key === one.key), true));
  const marked = tree => ({ ...tree, props: { ...tree.props, 'data-section': key } });
  if (row.element) return marked(h('div', { class: 'line', key }, kept('element', row.element)));
  const name = h('span', { class: 'name', key: 'name' }, row.icon ? icon(row.icon) : null, label, hint ? h('small', {}, hint) : null);
  if (row.set) return [marked(line(name, sw({ focus: key, on: row.on, label, locked: off, toggle: on => does.setRow(again, on) }), at)), row.on ? more() : null];
  if (row.go) return marked(line(name, btn(row.text, async () => { const said = await row.go(); if (typeof said === 'string') does.say(said); }, { focus: key, locked: off }), at));
  return [marked(fold(does, { focus: key, title: label, says })), does.place.isOpen(key) ? more() : null];
}
