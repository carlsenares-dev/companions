// The menu's icons, in the color of the text beside them. They are made of pixels like the companions: eight by eight, each two points large
// and so as large as theirs in the list. Those that are only used small are six by six. (Sizes: --icon and --icon-small in css/look.js.)
const make = ['.....xx.', '....xxxx', '...x.xxx', '..xxx.x.', '.xxxxx..', 'xxxxx...', 'xxxx....', 'xx......'];
const PIXELS = {
  play: ['.x....', '.xx...', '.xxx..', '.xxx..', '.xx...', '.x....'], stop: ['......', '.xxxx.', '.xxxx.', '.xxxx.', '.xxxx.', '......'],
  special: ['..xx..', 'xxxxxx', '.xxxx.', '.xxxx.', 'xx..xx', 'x....x'],
  back: ['.....x..', '....xx..', '...xx...', '..xx....', '..xx....', '...xx...', '....xx..', '.....x..'],
  open: ['..x.....', '..xx....', '...xx...', '....xx..', '....xx..', '...xx...', '..xx....', '..x.....'],
  choose: ['...xx...', '..xxxx..', '.xx..xx.', '........', '........', '.xx..xx.', '..xxxx..', '...xx...'],
  plus: ['........', '...xx...', '...xx...', '.xxxxxx.', '.xxxxxx.', '...xx...', '...xx...', '........'],
  away: ['........', '.x....x.', '.xx..xx.', '..xxxx..', '..xxxx..', '.xx..xx.', '.x....x.', '........'],
  check: ['........', '......xx', '.....xx.', 'x...xx..', 'xx.xx...', '.xxx....', '..x.....', '........'],
  everyone: ['........', '....xxx.', '....x.x.', 'xxx.xxx.', 'x.x.xxx.', 'xxx.xxx.', '........', 'xxxxxxxx'],
  make, change: make,                        // (`change` and `down`: as the older parts of ui/ call them, which get theirs from here, too: drawIcons in ui/dom.js)
  down: ['........', '........', 'xx....xx', '.xx..xx.', '..xxxx..', '...xx...', '........', '........'],
  settings: ['........', '.....xx.', 'xxxxxxxx', '.....xx.', '.xx.....', 'xxxxxxxx', '.xx.....', '........'],
  hide: ['........', '........', 'x......x', 'xx....xx', '.xxxxxx.', '..x..x..', '.x....x.', '........'],
  seen: ['........', '..xxxx..', '.x....x.', 'x..xx..x', 'x..xx..x', '.x....x.', '..xxxx..', '........'],
  search: ['.xxxx...', 'x....x..', 'x....x..', 'x....x..', 'x....x..', '.xxxxx..', '.....xx.', '......xx'],
  more: ['........', '........', '........', 'xx.xx.xx', 'xx.xx.xx', '........', '........', '........'],
  file: ['.xxxx...', '.x..xx..', '.x...xx.', '.x....x.', '.x....x.', '.x....x.', '.x....x.', '.xxxxxx.'],
  undo: ['..x.....', '.xx.....', 'xxxxxx..', '.xx...x.', '..x....x', '.......x', '......x.', '..xxxx..'],
  none: ['..xxxx..', '.x....x.', 'x.x....x', 'x..x...x', 'x...x..x', 'x....x.x', '.x....x.', '..xxxx..'],         // (no hat)
  still: ['..xxxx..', '.x....x.', 'x.x..x.x', 'x.x..x.x', 'x.x..x.x', 'x.x..x.x', '.x....x.', '..xxxx..'],
  globe: ['..xxxx..', '.xx..xx.', 'xxxxxxxx', 'x.x..x.x', 'x.x..x.x', 'xxxxxxxx', '.xx..xx.', '..xxxx..'],     // (in the head of the website's sheet)
  stopped: ['...xx...', '..xxxx..', '..x..x..', '.xx..xx.', '.xx..xx.', 'xxxxxxxx', 'xxx..xxx', 'xxxxxxxx'],
};
// (In a field of 16 by 16, as whoever draws one has it: parts.js.)
export const pixels = rows => `<path fill="currentColor" shape-rendering="crispEdges" transform="scale(${16 / rows.length})" d="${rows.flatMap((row, y) => [...row.matchAll(/x+/g)].map(({ index, 0: { length } }) => `M${index} ${y}h${length}v1h-${length}z`)).join('')}"/>`;
export const ICONS = Object.fromEntries(Object.entries(PIXELS).map(([name, rows]) => [name, pixels(rows)]));
