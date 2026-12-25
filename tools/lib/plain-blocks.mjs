// Designs made up for a test, so that nothing in it goes by how large one of ours happens to be: plain blocks with two eyes, so wide and so tall in their own pixels.
//
//   const WIDE = block('wide', 18, 9);              // on two short legs, with arms
//   const TALL = block('tall', 15, 13, { legs: 0, arms: false, chimney: 12 });      // no limbs, and a thin thing 12 high on top of it
//
// It gives the id, to bring it on screen by. Eyes: at which two columns of the block they are, on its fourth row.
import { designs } from './live.mjs';

export function block(id, wide, tall, { legs = 2, arms = true, eyes = [Math.floor(wide / 4), Math.ceil(wide * 3 / 4) - 1], chimney = 0 } = {}) {
  const left = Math.floor(wide / 2) - 1, art = [...Array(chimney).fill('.'.repeat(left) + 'BBB' + '.'.repeat(wide - left - 3)), ...Array(tall).fill('B'.repeat(wide))];
  designs[id] = { id, name: id, body: { kind: 'art', art, palette: { B: '#5588CC' }, main: 'B', eyes: { style: 'bead', at: eyes.map(column => [column, chimney + 3]), color: '#1B2A40' },
    arms: arms ? { style: 'block', row: chimney + Math.floor(tall / 2) } : { style: 'none' }, legs: legs ? { style: 'block', length: legs } : { style: 'none', length: 0 } } };
  return id;
}
