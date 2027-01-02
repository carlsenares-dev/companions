// Nota Bot finds every robot in its nine pictures, whoever is about, and the words that come off its label stay over what it stands
// on, in every language it writes them in.
//   node --test tools/nota-bot.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, ability, loadAbilities, props, env } from './lib/pretend-stage.mjs';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';

const { SPOKEN, setLanguage } = await import('../engine/i18n.js');
const json = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8')), design = id => json(`companions/${id}/design.json`);
const nota = design('nota-bot');
await loadAbilities([nota]);
const propOf = kind => [...props].find(o => o.kind === kind);

test('all found: every robot in the pictures has its tick, also with three robots about', async () => {
  const ROBOTS = ['android', 'itself', 'kratt', 'robot', 'toy', 'vacuum'];
  for (const about of [[], ['robot', 'duck'], ['robot', 'android'], ['robot', 'android', 'kratt']]) {
    const stage = makeStage({ s: 3, w: 300, h: 160, seed: 'grid' }), me = stage.add(nota, 'floor', 60);
    about.forEach((id, k) => stage.add(design(id), 'floor', 120 + 40 * k));
    try {
      stage.run(me, g => ability('notagrid').idle(g));
      assert.ok(await stage.play(60000, () => propOf('notaboard')?.text === 'ALL FOUND'), 'it finds them');
      const { all, marks } = propOf('notaboard'), names = list => list.map(one => one.id).sort();
      assert.deepEqual(names(marks.map(m => all[m.k])), names(all.filter(one => ROBOTS.includes(one.id))), `about: ${about}`);
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
});

test('the words that come off end over what it stands on, in every language and size', async () => {
  try {
    for (const code of SPOKEN) for (const s of [2, 3, 5]) {
      setLanguage(code, code === 'en' ? {} : json(`i18n/${code}.json`));
      const X2 = 130, stage = makeStage({ s, w: 200, h: 100, fps: 30, seed: 'word', windows: [{ id: 'win', x1: 5, x2: X2, rise: 40 }] }), me = stage.add(nota, 'win', X2 - 9);
      let right = -Infinity, rolled = 0;
      try {
        stage.run(me, g => ability('notaword').idle(g));
        // (Until the others have moved up, and it notices.)
        assert.ok(await stage.play(30000, () => {
          const o = propOf('notalabel'), real = env.ctx;
          if (!o) return false;
          env.ctx = new BoundsCanvas().getContext('2d');
          try { o.drawFront(stage.now()); right = Math.max(right, env.ctx.bounds[2] / s); } finally { env.ctx = real; }
          rolled = Math.max(rolled, o.off.x);
          return me.pose.variant === 'empty';
        }), `${code}, ${s}: a word comes off`);
        assert.ok(rolled > 5, `${code}, ${s}: and rolls away`);
        assert.ok(right <= X2 && right > X2 - 6, `${code}, ${s}: as far as ${right}, and the window ends at ${X2}`);
        assert.deepEqual(stage.errors, []);
      } finally { stage.done(); }
    }
  } finally { setLanguage('en'); }
});
