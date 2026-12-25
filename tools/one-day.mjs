// One day by chance in full: what each step of the shortest way to it does, and that animation beside what it should be.
import { readFileSync, writeFileSync } from 'node:fs';
import { again, day, looks, only, tryWith } from './day.mjs';
import { openCarry } from '../maker/carry-plays.js';
import { build } from '../maker/plans/free.js';
const size = (source, id) => { const art = source.plays?.find(one => one.id === id)?.pictures[0].art; return art ? `${art[0].length}x${art.length}` : 'none'; };
const [name, which = '0', more = '{}'] = process.argv.slice(2);
const got = day(name.replace('-', ' '), JSON.parse(more)), one = got.bad.filter(({ more }) => more)[Number(which)];
console.log(name, got.bad.map(({ why }) => why).join('; '));
if (one) {
  const few = one.more(), ops = few ?? one.steps.slice(1).map(name => ({ name }));
  console.log(few ? 'shortest' : 'only with an Undo or a break in between', one.about);
  if (!few) console.log(ops.map(({ name }) => name).join('\n'));
  else {
    const colors = new Map(), rowsOf = (art, of) => art.map(row => [...row].map(ch => { if (ch === '.') return ch; const color = of[ch] ?? ch; if (!colors.has(color)) colors.set(color, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[colors.size]); return colors.get(color); }).join(''));
    const first = source => { const play = source?.plays?.find(({ id }) => id === one.id); return play ? rowsOf(play.pictures[0].art, source.colors) : ['none']; }, body = source => rowsOf(source.front.art, source.colors);
    const beside = (...all) => { for (let r = 0; r < Math.max(...all.map(({ length }) => length)); r++) console.log(`  ${all.map(rows => (rows[r] ?? '').padEnd(21)).join('')}`); };
    const mine = [], hers = [];
    const tell = into => (me, op) => { if (!op.name) return; const says = me.rest(); into.push({ name: op.name, source: me.now(), says }); };
    again(one.from, few, one.id, tell(mine));
    again({ start: only(one.from.start, one.id), used: one.from.used ? only(one.from.used, one.id) : null }, few.filter(op => op.about === undefined || op.about === one.id), one.id, tell(hers));
    console.log(few.map(({ name }) => name).join(' | '));
    // Which base each step is asked against, and what comes of it, in both; and the same stroke asked by itself with the sources of each.
    const file = new URL('../maker/editor/carrying.js', import.meta.url), text = readFileSync(file, 'utf8'), other = new URL('../maker/editor/carrying-told.js', import.meta.url), from = 'try { return carries.get(base.source).look(source, limit, id => base.since.get(id)); }';
    if (!text.includes(from)) throw new Error('told');
    writeFileSync(other, text.replace(from, 'try { const got = carries.get(base.source).look(source, limit, id => base.since.get(id)); if (got) globalThis.asked?.(base, source, got); return got; }'));
    tryWith((await import(other)).createCarrying);
    const run = (start, used, ops) => {
      const all = [start], names = ['start'], asks = [], out = [];
      globalThis.asked = (base, source, got) => asks.push([base, source, got]);
      again({ start, used }, ops, one.id, (me, op) => { if (!op.name) return; if (me.now() !== all.at(-1)) { all.push(me.now()); names.push(op.name.slice(0, 24)); } out.push([op.name.slice(0, 40), me.rest()]); });
      const nameOf = source => (source === used && used !== start ? 'used' : names[all.indexOf(source)] ?? '?');
      for (const [base, source, got] of asks) console.log(`  ${nameOf(source)} against ${nameOf(base.source)}, since ${[...base.since].map(([id, of]) => `${id.slice(-1)}: ${nameOf(of)}`).join(', ') || 'none'} -> ${got.none ?? got.plays.map(({ id, pictures, left }) => `${id.slice(-1)} ${pictures.length} pictures, left ${left.map(({ why, squares }) => `${why} ${squares}`).join(' ')}`).join('; ')}`);
      const strokes = names.findLastIndex(name => name.startsWith('color')), [a, b] = [all[strokes - 1], all[strokes]], answer = openCarry(a, { build }).look(b, Infinity), play = b.plays.find(({ id }) => id === one.id), letters = new Set(play.pictures[0].art.join(''));
      console.log(`  by itself: ${answer.none ?? answer.plays.map(({ id, pictures, left }) => `${id.slice(-1)} ${pictures.length} pictures, left ${left.map(({ why, squares }) => `${why} ${squares}`).join(' ')}`).join('; ')}; letters of the companion ${[...new Set(b.front.art.join(''))].map(ch => ch + (b.colors[ch] ?? '')).join(' ')}; of it ${[...letters].map(ch => ch + (b.colors[ch] ?? '')).join(' ')}; follows ${JSON.stringify(b.follows ?? {})}`);
    };
    console.log('in all of it'); run(one.from.start, one.from.used, few);
    console.log('alone'); run(only(one.from.start, one.id), one.from.used ? only(one.from.used, one.id) : null, few.filter(op => op.about === undefined || op.about === one.id));
  }
}
