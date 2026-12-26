// A cat somebody might draw in the pixel editor: a head wider than its body, a nose right over its mouth, a tail that
// sticks out on one side, and in one hand a lollipop as high as its head. For tests of what holds a drawing together
// (tools/drawn-cat.test.mjs). Its eyes are ready ones, everything else is colored.
import { drawing, marked, NONE } from './drawn-sources.mjs';

export const COLORS = { O: '#f79240', W: '#ffffff', D: '#b36526', P: '#f6c7a4', K: '#1b2a40', R: '#e5484d' };
const ROWS = [
  '.....O........O.....',
  '.....OO......OO.....',
  '....OOOOODDOOOOO....',
  '....OOOOODDOOOOO....',
  '....DOOOOOOOOOOD....',
  '....OOOOOOOOOOOO....',
  '....DOOOOPPOOOOD....',
  '....OOOOOKKOOOOO.D..',
  '......OOOOOOOO..D...',
  '......OOWWWWOO..O...',
  '......OOWWWWOO..O...',
  '......OOWWWWOOOO....',
  '......OOWWWWOO......',
  '......OO....OO......',
  '......OO....OO......',
  '......DD....DD......',
];
// The lollipop with the paw that holds it, a paw that hangs down, and what is between the body and the first.
const HELD = [[1, 3, 'RRR'], [1, 4, 'RRR'], [1, 5, 'RRR'], [2, 6, 'K'], [2, 7, 'K'], [2, 8, 'K'], [2, 9, 'OOOO'], [14, 8, 'O'], [14, 9, 'O']];
export const over = (rows, more) => { const cells = rows.map(row => [...row]); for (const [c, r, text] of more) [...text].forEach((ch, i) => { cells[r][c + i] = ch; }); return cells.map(row => row.join('')); };

const EYES = { how: 'added', style: 'pupil', at: [[6, 4], [12, 4]], color: COLORS.K, white: '#ffffff' }, LEGS = marked([6, 13, 7, 15], [12, 13, 13, 15]);
export const DOT = [7, 19];                                    // (in the middle of the paw that holds it, in half squares)
// Without anything in its hands, or with the lollipop. more: as for drawing().
export const bareCat = more => drawing(ROWS, { kind: 'legs', colors: COLORS, eyes: EYES, legs: LEGS, arms: NONE, mouth: [9, 7, 10, 7], ...more });
export const cat = ({ rows = [], turn = [DOT, null], ...more } = {}) => drawing(over(over(ROWS, HELD), rows), { kind: 'legs', colors: COLORS, eyes: EYES, legs: LEGS, mouth: [9, 7, 10, 7],
  arms: { ...marked([1, 3, 3, 9], [14, 8, 14, 9]), ...(turn && { turn }) }, ...more });
