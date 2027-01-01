// The menu's icons and the editor's own, on the same grid. Directions here are directions on the paper.
import { iconFrom } from '../../ui/dom.js';
import { ICONS, pixels } from '../../ui/menu/icons.js';

const turn = rows => rows.map((_, x) => rows.map(row => row[x]).reverse().join(''));
const right = ['........', '....x...', '.....x..', 'xxxxxxx.', 'xxxxxxx.', '.....x..', '....x...', '........'];
const across = ['...x....', '.x...x..', '.x.x.x..', 'xx...xx.', 'xx.x.xx.', 'xx...xx.', 'xx.x.xx.', '........'];
const tools = {
  part: ['.xx..xx.', 'xxxxxxxx', 'xxxxxxxx', 'x.xxxx.x', '..xxxx..', '..xxxx..', '..xxxx..', '........'],
  eraser: ['....xx..', '...xxxx.', '..xxxxxx', '.x..xxx.', 'x....x..', '.x..x...', '..xx....', '..xxxxxx'],
  fill: ['..x.....', '..xx....', '.x..x...', 'x....x..', 'xxxxxxx.', '.xxxx..x', '..xx..xx', '.......x'],
  picker: ['.....xx.', '...x.xxx', '....xxxx', '...x.xx.', '..x.x..x', '.x.x....', '.xx.....', 'x.......'],
  select: ['xx.xx.xx', 'x......x', '........', 'x......x', 'x......x', '........', 'x......x', 'xx.xx.xx'],
  size: ['...x....', '..xxx...', '...x....', '.x.x..x.', 'xxxxxxxx', '.x.x..x.', '..xxx...', '...x....'],
  mirror: ['...xx...', '.x.xx.x.', 'xx.xx.xx', 'x..xx..x', 'x..xx..x', 'xx.xx.xx', '.x.xx.x.', '...xx...'],
  walk: ['....xx..', '....xx..', '..xxx...', '.x.xxx..', 'x..xx.xx', '..x.xx..', '.x...x..', 'x....xx.'],
  sleep: ['..xx....', '.xx.....', 'xx......', 'xx......', 'xxx....x', '.xxxxxx.', '..xxxx..', '........'],
  travel: ['......xx', '....xxxx', '..xxxxx.', 'xxxxxx..', '.xxxx...', '..xx....', '.xx.....', 'x.......'],
  hat: ['........', '..xxxx..', '..xxxx..', '..xxxx..', '..x..x..', 'xxxxxxxx', 'xxxxxxxx', '........'],
  trash: ['...xx...', 'xxxxxxxx', '.x....x.', '.x.xx.x.', '.x.xx.x.', '.x.xx.x.', '.x....x.', '.xxxxxx.'],
  copy: ['xxxxxx..', 'x....x..', 'x.xxxxxx', 'x.x....x', 'x.x....x', 'xxx....x', '..x....x', '..xxxxxx'],
  cut: ['x......x', '.x....x.', '..x..x..', '...xx...', '..x..x..', 'xxx..xxx', 'x.x..x.x', 'xxx..xxx'],
  paste: ['..xxxx..', '.xx..xx.', '.xxxxxx.', '.x....x.', '.x.xx.x.', '.x....x.', '.x....x.', '.xxxxxx.'],
  picture: ['xxxxxxxx', 'x......x', 'x.xx...x', 'x.xx.x.x', 'x...xxxx', 'x.xxxxxx', 'xxxxxxxx', '........'],
  behind: ['..xxxxxx', '..x....x', 'xxx....x', '..x....x', 'x.x....x', 'x.xxxxxx', '.....x..', 'xx.xx...'],
  minus: ['........', '........', '........', '.xxxxxx.', '.xxxxxx.', '........', '........', '........'],
  right, downwards: turn(right), left: turn(turn(right)), up: turn(turn(turn(right))), across, over: turn(across),   // (`down` is the menu's: what opens)
  'eyes-round': ['........', '........', 'xxx..xxx', 'x.x..x.x', 'xxx..xxx', 'xxx..xxx', '........', '........'],
  'eyes-bead': ['........', '........', '.xx..xx.', '.xx..xx.', '.xx..xx.', '.xx..xx.', '........', '........'],
  'eyes-dot': ['........', '........', '........', '.xx..xx.', '.xx..xx.', '........', '........', '........'],
  'eyes-bar': ['........', '........', '........', 'xxx..xxx', 'xxx..xxx', '........', '........', '........'],
  'mouth-line': ['........', '........', '........', '........', '.xxxxxx.', '........', '........', '........'],
  'mouth-open': ['........', '........', '........', '..xxxx..', '..xxxx..', '..xxxx..', '........', '........'],
  'arms-thin': ['........', '..xxxx..', '..x..x..', '..x..x..', 'xxx..xxx', '..x..x..', '..xxxx..', '........'],
  'arms-block': ['........', '..xxxx..', '..x..x..', 'xxx..xxx', 'xxx..xxx', 'xxx..xxx', '..xxxx..', '........'],
  'legs-thin2': ['........', '.xxxxxx.', '.x....x.', '.x....x.', '.xxxxxx.', '..x..x..', '..x..x..', '........'],
  'legs-thin4': ['........', 'xxxxxxxx', 'x......x', 'x......x', 'xxxxxxxx', 'x.x..x.x', 'x.x..x.x', '........'],
  'legs-block2': ['........', '.xxxxxx.', '.x....x.', '.x....x.', '.xxxxxx.', '.xx..xx.', '.xx..xx.', '........'],
  'legs-block4': ['........', 'xxxxxxxx', 'x......x', 'x......x', 'xxxxxxxx', 'xx.xx.xx', 'x.x..x.x', '........'],
};
const signs = Object.fromEntries(Object.entries(tools).map(([name, rows]) => [name, pixels(rows)]));
export const EDITOR_ICONS = { ...ICONS, ...signs, pencil: ICONS.make, close: ICONS.away, becomes: signs.right,
  redo: `<g transform="translate(16 0) scale(-1 1)">${ICONS.undo}</g>` };

export function icon(name, cls = '') {
  return iconFrom(EDITOR_ICONS[name], cls);
}
