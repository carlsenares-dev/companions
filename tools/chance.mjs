import { readFileSync, writeFileSync } from 'node:fs';
const t0 = Date.now(), at = what => console.log(`--- ${what} at ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const { days, tryWith } = await import('./day.mjs');
days(0, 4000, { wild: false, time: 35000, show: 3 }); at('days');
days(0, 4000, { wild: true, name: 'wild', time: 35000, show: 2 }); at('wild');
days(0, 4000, { wild: false, shapes: true, name: 'shape', time: 25000, show: 2 }); at('shapes');
// The same without what is new: whether such days would have seen it.
const file = new URL('../maker/editor/carrying.js', import.meta.url), text = readFileSync(file, 'utf8');
for (const [name, from, to] of [['mark', 'id === begun || ', ''], ['since', ', id => base.since.get(id)', '']]) {
  if (!text.includes(from)) throw new Error(name);
  const other = new URL(`../maker/editor/carrying-${name}.js`, import.meta.url);
  writeFileSync(other, text.replace(from, to));
  tryWith((await import(other)).createCarrying);
  days(0, 4000, { wild: false, time: 10000, show: 0 }); at(`without ${name}`);
}
