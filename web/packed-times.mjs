// The table of the attacks' times (engine/fight-times.js) as texts, which is a fifth smaller than row by row: the names (one of the same
// attack as the one before it without that attack's name), how they go, and their numbers in steps of 10 ms, the first blow and how much
// longer each takes: two characters each, first the high ones of all of them and then the low ones.
export const packedTimes = times => {
  let last = '';
  const rows = Object.entries(times), n = rows.length, names = rows.map(([name]) => { const [style, move] = name.split('.'), same = move && style === last; last = style; return same ? `.${move}` : name; });
  const numbers = [rows.map(([, [first]]) => first / 10), rows.map(([, [first, all]]) => (all - first) / 10)], character = v => String.fromCharCode(35 + v);
  if (numbers.flat().some(v => !Number.isInteger(v) || v < 0 || v >= 57 * 57)) throw new Error('A row of engine/fight-times.js has a time that is no whole number of 10 ms, or too long (web/packed-times.mjs).');
  const text = numbers.map(list => list.map(v => character(Math.floor(v / 57))).join('') + list.map(v => character(v % 57)).join('')).join('');
  return `const text = ${JSON.stringify(text)}, hows = "${rows.map(([, [, , how = '']]) => how).join(' ')}".split(' '), read = i => (text.charCodeAt(i) * 57 + text.charCodeAt(i + ${n}) - 35 * 58) * 10;
export const TIMES = {}; let style;
"${names.join(' ')}".split(' ').forEach((name, i) => { const first = read(i); if (name[0] === '.') name = style + name; style = name.split('.')[0]; TIMES[name] = [first, first + read(i + ${2 * n}), hows[i]]; });`;
};
