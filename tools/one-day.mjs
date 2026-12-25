// One day by chance in full: what each step of the shortest way to it does, and that animation beside what it should be.
import { again, day, looks, only } from './day.mjs';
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
    console.log('first drawing, used, then its animation in each'); beside(body(one.from.start), one.from.used ? body(one.from.used) : [], first(one.from.start), first(one.from.used));
    const last = few.at(-1).name;
    for (const { name, source, says } of mine) {
      const other = hers.find(one => one.name === name && !one.isSeen); if (other) other.isSeen = true;
      console.log(`${name} -> ${JSON.stringify(says)} / alone ${other ? JSON.stringify(other.says) : 'not there'}; companion ${!other || body(source).join() === body(other.source).join() ? 'the same' : 'ANOTHER'}, animation ${!other || looks(source, one.id) === looks(other.source, one.id) ? 'the same' : 'ANOTHER'}`);
    }
    const strokes = mine.findLastIndex(({ name }) => name.startsWith('color')), [before, after] = [mine[strokes - 1]?.source ?? one.from.start, mine[strokes].source];
    const tries = { all: [before, after], alone: [only(before, one.id), only(after, one.id)], 'alone, picked': [before, after].map(source => ({ ...source, plays: source.plays.filter(({ id }) => id === one.id) })), 'all, not picked': [before, after].map(source => ({ ...source, picks: {} })) };
    const got = Object.entries(tries).map(([name, [a, b]]) => { const answer = openCarry(a, { build }).look(b, Infinity); return [name, ...(answer.source ? first(answer.source) : [answer.none])]; });
    console.log('the last stroke by itself: the companion, the animation before it, then with it'); beside(['companion', ...body(after)], ['before', ...first(after)], ...got);
  }
}
