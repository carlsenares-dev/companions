// One day by chance in full: what each step of the shortest way to it does, and that animation beside what it should be.
import { again, day, looks } from './day.mjs';
const size = (source, id) => { const art = source.plays?.find(one => one.id === id)?.pictures[0].art; return art ? `${art[0].length}x${art.length}` : 'none'; };
const [name, which = '0', more = '{}'] = process.argv.slice(2);
const got = day(name.replace('-', ' '), JSON.parse(more)), one = got.bad.filter(({ more }) => more)[Number(which)];
console.log(name, got.bad.map(({ why }) => why).join('; '));
if (one) {
  const few = one.more(), ops = few ?? one.steps.slice(1).map(name => ({ name }));
  console.log(few ? 'shortest' : 'only with an Undo or a break in between', one.about);
  if (!few) console.log(ops.map(({ name }) => name).join('\n'));
  else again(one.from, few, one.id, (me, op, hers) => {
    if (op.name) { console.log(`${op.name} -> ${JSON.stringify(me.rest())}, ${me.now().plays?.map(({ id }) => `${id.slice(-1)} ${size(me.now(), id)}`).join(', ')}, drawing ${me.now().front.art[0].length}x${me.now().front.art.length}`); return; }
    const colors = new Map(), short = text => text.split('\n').map(row => row.split(' ').map(ch => { if (ch === '.') return ch; if (!colors.has(ch)) colors.set(ch, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[colors.size]); return colors.get(ch); }).join(''));
    const [a, b] = [me.now(), hers].map(source => looks(source, one.id).split('\n\n').map(short)), i = Math.max(0, a.findIndex((art, i) => art.join() !== b[i]?.join()));
    console.log(`picture ${i}: what it is, what it should be, the companion`);
    const its = me.now(), front = its.front.art.map(row => [...row].map(ch => (ch === '.' ? ch : colors.get(its.colors[ch]) ?? '?')).join(''));
    for (let r = 0; r < Math.max(a[i].length, b[i].length, front.length); r++) console.log(`  ${(a[i][r] ?? '').padEnd(24)}${(b[i][r] ?? '').padEnd(24)}${front[r] ?? ''}`);
  });
}
