// Where a hat sits: a skin can say so itself ("head", or "hat": { "head" } where its own hat comes off). It has to be on the drawing the skin shows, and a hat covers nobody's eyes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const places = body => [['head', body.head], ['hat.head', body.hat?.head]].filter(([, head]) => head);
const eyeRow = body => Math.min(...(body.eyes?.at ?? []).map(at => at[1]));
const above = (body, head) => head.top <= eyeRow(body);

test('every hat sits on the head of what is drawn, and above the eyes, in every skin', () => {
  let seen = 0;
  for (const id of read('companions/index.json')) {
    const design = read(`companions/${id}/design.json`);
    const clear = places(design.body).every(([, head]) => above(design.body, head));   // (not the snail's or the mantis shrimp's, with their eyes on stalks: the snail's hat is on its shell, beside them)
    for (const [skin, own] of [['its own colors', {}], ...Object.entries(design.skins ?? {}).map(([key, s]) => [key, s.body ?? {}])]) {
      const body = { ...design.body, ...own };
      if (!body.art) continue;   // a plain block: a hat sits on top of it
      const wide = Math.max(...body.art.map(row => row.length));
      for (const [what, head] of places(body)) {
        seen++;
        assert.ok(head.cols[0] >= 0 && head.cols[0] <= head.cols[1] && head.cols[1] < wide, `${id}, ${skin}: ${what} ${JSON.stringify(head)} on a drawing ${wide} wide`);
        if (clear) assert.ok(above(body, head), `${id}, ${skin}: ${what} begins in row ${head.top}, the eyes are in row ${eyeRow(body)}`);
      }
    }
  }
  assert.ok(seen > 100, `only ${seen} places looked at`);
});
