// Which companion, tail and beginning makes a difference between "begun anew is known" and "not known"?
const at = new URL('../', import.meta.url).href;
const { openCarry } = await import(at + 'maker/carry-plays.js'), { build } = await import(at + 'maker/plans/free.js'), { paint } = await import(at + 'maker/source.js');
const { drawing, marked } = await import(at + 'tools/lib/drawn-sources.mjs'), { animated, given, playId } = await import(at + 'tools/lib/made-plays.mjs');
const { createPlayWork } = await import(at + 'maker/editor/play-work.js'), { withoutPlays } = await import(at + 'engine/lay-plays.js');
// The person of tools/editor-carrying.test.mjs, painted through its grid: 12 wide, with one free column at each side.
const ROWS = ['...HHHHHH...', '..HHHHHHHH..', '..HSSSSSSH..', '..SSKSSKSS..', '..SSKSSKSS..', '...SSSSSS...', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.SSRRRRRRSS.', '...TTTTTT...', '...TT..TT...', '...TT..TT...', '...OO..OO...'];
const person = drawing(ROWS, { kind: 'legs', colors: { H: '#5a3a22', S: '#f0c49a', K: '#1b2a40', R: '#e0a030', T: '#3d5a80', O: '#33272a' }, eyes: marked([4, 3, 4, 4], [7, 3, 7, 4]), legs: marked([3, 11, 4, 13], [7, 11, 8, 13]), arms: marked([1, 6, 2, 9], [9, 6, 10, 9]) });
const begin = (source, way, as) => { const design = withoutPlays(build(source, { name: 'P' }).design), { colors, follows = {}, plays = [] } = source, w = createPlayWork({ design, colors, follows, reserved: Object.keys(colors), others: { plays, colors, follows }, as, name: 'A', id: playId(1) }); if (!w.ways().some(o => o.id === way)) return null; w.begin(way); return w.result().out; };
const looks = s => s.plays[0].pictures.map(({ art }) => art.map(row => [...row].map(ch => s.colors[ch] ?? ch).join(' ')).join('\n')).join('\n\n');
const line = (r, from, to) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, r]);
const T0 = Date.now(); let n = 0;
for (const [name, tail] of Object.entries({ one: [[0, 8]], two: [[0, 8], [0, 7]], right: [[11, 8]], rightTwo: [[11, 8], [11, 7]] })) for (const [what, stroke] of Object.entries({ half: line(8, 1, 5), stripe: line(8, 1, 10), both: [...line(8, 1, 10), ...line(7, 1, 10)], belt: line(8, 3, 8) }))
  for (const [as, way] of [['idle', 'hop'], ['idle', 'still'], ['idle', 'wave'], ['idle', 'breathe'], ['sleep', 'still'], ['sleep', 'breathe'], ['walk', 'step'], ['walk', 'still']]) {
    const first = begin(person, way, as); if (!first) { console.log('no', way, as); continue; }
    const base = given(person, first), tailed = paint(base, 'front', tail, '#fe0102'), { plays, picks, ...bare } = tailed, clean = { ...bare, picks: {} }, second = begin(clean, way, as), again = given(clean, second), after = paint(again, 'front', stroke, '#fe01c2');
    const known = openCarry(base, { build }).look(after, Infinity, () => again), blind = openCarry(base, { build }).look(after, Infinity);
    const [a, b] = [known, blind].map(one => (one.source ? looks(one.source) : one.none)); n++;
    if (a !== b) console.log('OTHER', name, what, as, way, known.none ?? 'yes', blind.none ?? 'yes', [again, known.source, blind.source].map(one => one?.plays[0].pictures.map(({ art }) => `${art[0].length}/${Math.min(...art.map(row => row.search(/[^.]/)).filter(c => c >= 0))}`).join(' ')).join(' | '));
  }
console.log(n, 'looked at', Date.now() - T0, 'ms');
