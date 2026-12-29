// The small pictures on "Make your own" (make.js): what can come out, and what a companion can begin with.
import { makeCompanion } from '../../../engine/companion.js';
import { lookFor } from '../../../engine/skins.js';
import { icon } from '../parts.js';
import { dots, pic } from '../pics.js';
import { COLORS, FIGURE, FLAT } from '../sample.js';
import { h } from '../tree.js';

// Rows of letters, a color for each; '.' is nothing. An app's icon with a face of its own, and one that nobody has colored yet.
const ICON = [['.oooooooo.', 'oooooooooo', 'ooewooewoo', 'ooeeooeeoo', 'oooooooooo', 'oolllllloo', 'oooooooooo', '.dddddddd.', '..k....k..', '..k....k..'], { o: '#F29B38', w: '#FFFFFF', e: '#2A2018', l: '#FFF3DF', d: '#C9761E', k: '#6B4A2F' }];
const BLANK = [['..xxxxxx..', '.x......x.', 'x..x..x..x', 'x..x..x..x', 'x........x', 'x..xxxx..x', '.x......x.', '..xxxxxx..', '...x..x...'], { x: '#7C93AD' }];
const PHOTO = [['wwwwwwwwwwww', 'wssssssssssw', 'wsssssssyysw', 'wsssssssyysw', 'wsssnnsssssw', 'wssnnnnssgsw', 'wsnnnnnngggw', 'wgggggggggew', 'weeeeeeeeeew', 'wwwwwwwwwwww'], { w: '#FFFFFF', s: '#8CC8F0', y: '#F7CF4B', n: '#7F8FA6', g: '#6DB65B', e: '#4E9445' }];

function paint(canvas, [rows, colors], k, left = 0, top = 0) {
  const pen = canvas.getContext('2d');
  rows.forEach((row, r) => [...row].forEach((letter, c) => { if (colors[letter]) { pen.fillStyle = colors[letter]; pen.fillRect(left + c * k, top + r * k, k, k); } }));
}
// w by h points, each square as large as fits in whole pixels of the screen, on the ground in the middle.
const letters = (key, art, { w, h: high }) => h('canvas', { key, class: 'pic', 'aria-hidden': 'true', mark: `${key} ${w} ${high} ${dots()}`, style: { width: `${w}px`, height: `${high}px` }, paint(canvas) {
  canvas.width = w * dots(); canvas.height = high * dots();
  const wide = art[0][0].length, k = Math.max(1, Math.floor(Math.min(canvas.width / wide, canvas.height / art[0].length)));
  paint(canvas, art, k, Math.floor((canvas.width - wide * k) / 2), canvas.height - art[0].length * k);
} });
export const SMALL = { w: 84, h: 58 };
const BIG = { w: 72, h: 80, even: 5 }, BARE = { head: 'none', body: 'none' };

// The skin as it lies in its file, and who comes out.
// (It's drawn a dot a square, and the page makes it larger: there are 64 of them beside each other.)
export const flat = () => h('canvas', { key: 'flat', class: 'flat', mark: 'flat', paint(canvas) {
  canvas.width = FLAT[0].length; canvas.height = FLAT.length;
  paint(canvas, [FLAT, COLORS], 1);
} });
let made = null;
export const figure = size => pic(made ??= makeCompanion(FIGURE, 1), { key: 'figure', outfit: BARE, ...size });

// Of ours, the one that is asked for, or whoever is here. looks: some of its skins, one beside the other.
function ours(does, id, looks, size, cls = '', head = 'none') {
  const { all } = does.runtime.inspect, me = all[id] ?? Object.values(all)[0];
  return me ? h('span', { class: `troop ${cls}`.trim(), key: 'troop' }, looks.map((look, i) => pic(me, { key: String(i), outfit: { ...BARE, head }, look: lookFor(me.design, look), ...size }))) : icon('make');
}
export const SIGNS = {
  companion: does => ours(does, 'bit', ['original'], { ...BIG, w: 96, h: 86, even: 6 }),
  skin: does => ours(does, 'bit', ['original', 'magenta', 'green'], BIG),
  animation: does => ours(does, 'bit', ['original', 'original', 'original'], BIG, 'hops'),
  hat: does => ours(does, 'cat', ['original'], { ...BIG, w: 96, h: 86, even: 0 }, '', 'party'),
  scratch: () => letters('scratch', BLANK, SMALL),
  player: () => figure({ w: SMALL.w, h: SMALL.h, most: 4 }),
  picture: () => letters('picture', PHOTO, SMALL),
  app: () => letters('app', ICON, SMALL),
  copy: does => ours(does, 'bit', ['original'], { ...SMALL, most: 4 }),
  file: () => h('span', { class: 'sheet', key: 'sheet' }, icon('file')),
};
