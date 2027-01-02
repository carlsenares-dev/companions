// What a press would color as a whole, lit up over the grid before it's pressed: its squares under a breath of the color that
// is in the hand, with a line around all of them.
//   const glow = createGlow(grid.over)
//   glow.show({ w, h }, squares, color)     squares: [[column, row], ...] of a grid of that size, or null. color: null for its own again
const NS = 'http://www.w3.org/2000/svg';
const make = (name, attributes) => { const el = document.createElementNS(NS, name); for (const [one, value] of Object.entries(attributes)) el.setAttribute(one, value); return el; };

// The line around squares, as an SVG path: every side of one that has none of the others beside it.
export function edgesOf(squares) {
  const has = new Set(squares.map(([c, r]) => `${c},${r}`));
  return squares.map(([c, r]) => [[0, -1, `M${c} ${r}h1`], [0, 1, `M${c} ${r + 1}h1`], [-1, 0, `M${c} ${r}v1`], [1, 0, `M${c + 1} ${r}v1`]].filter(([dc, dr]) => !has.has(`${c + dc},${r + dr}`)).map(([, , side]) => side).join('')).join('');
}

export function createGlow(parent) {
  const svg = make('svg', { class: 'ed-glow', 'aria-hidden': 'true', preserveAspectRatio: 'none' }), [area, under, line] = ['ed-glow-area', 'ed-glow-under', 'ed-glow-line'].map(name => make('path', { class: name }));
  svg.append(area, under, line);
  svg.style.display = 'none';
  parent.append(svg);
  let drawn = '';
  return {
    show({ w, h }, squares, color) {
      const is = squares?.length ? `${w} ${h} ${color} ${squares.join(';')}` : '';
      if (is === drawn) return;
      drawn = is;
      svg.style.display = is ? '' : 'none';
      if (!is) return;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      area.setAttribute('d', squares.map(([c, r]) => `M${c} ${r}h1v1h-1z`).join(''));
      area.style.fill = color ?? 'transparent';
      const edges = edgesOf(squares);
      under.setAttribute('d', edges); line.setAttribute('d', edges);
    },
  };
}
