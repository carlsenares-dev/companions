// The size of the grid, at its edges: a plus and a minus on each. Before colored squares are cut off, the rows or
// columns that would go are marked; how many there are is said, and asked, over the grid (editor.js).
import { EDGES } from './tools.js';
import { h, icon } from './kit.js';

// on: { edge(edge, way) }: way 1 is one more there, -1 one less
export function createSizing(parent, { t, on }) {
  const mark = h('div', { class: 'ed-goes', hidden: true });
  const group = edge => h('div', { class: 'ed-edge', 'data-at': edge, role: 'group' }, ['less', 'more'].map(way =>
    h('button', { type: 'button', 'data-focus': `edge:${edge}:${way}`, 'data-edge': edge, 'data-way': way, 'aria-label': t(`${way}.${edge}`), title: t(`${way}.${edge}`), onclick: () => on.edge(edge, way === 'more' ? 1 : -1) }, icon(way === 'more' ? 'plus' : 'minus'))));
  const el = h('div', { class: 'ed-edges', hidden: true }, mark, EDGES.map(group));
  parent.append(el);
  return {
    // goes: { edge, n } rows or columns that would go, of a drawing [width, height] large, or null.
    show(isOpen, goes, [width, height]) {
      el.hidden = !isOpen; mark.hidden = !goes;
      if (!goes) return;
      const across = goes.edge === 'left' || goes.edge === 'right', part = `${goes.n / (across ? width : height) * 100}%`;
      Object.assign(mark.style, { left: '', right: '', top: '', bottom: '', width: across ? part : '100%', height: across ? '100%' : part, [goes.edge]: '0' });
    },
  };
}
