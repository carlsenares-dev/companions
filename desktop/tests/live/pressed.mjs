// What the tries with a press over something of ours (presses.mjs) say, in words and plain numbers. What was noted goes in, a
// table comes out: no app and no clock, so all of it has tests (tests/live-pressing.test.mjs).
import { median } from './answering.mjs';
import { row } from './growth.mjs';
import { NOTCHES, TEXT, TRIES } from './presses.mjs';

export const NAMES = {
  T1: 'Somebody types while the box is dragged', T2: 'The wheel over the box, which gives way at the first notch', T3: 'Two right clicks over the box, which gives way at the first',
  T4: "The pointer's shape over the box", T5: 'From how far outside a window its size can be changed', T6: 'From the box down onto the title bar', T7: 'A window with the box on its edge is moved by its program',
  T8: 'What floats over ordinary windows, where the box is',
};
const WHERE = { nowhere: 'nothing is pressed', edge: 'on the edge of the window in front, over the other one', over: 'in the middle of the other window', behind: 'on the edge of the other window' };

// ---------- numbers ----------
const known = list => list.filter(v => v != null && !Number.isNaN(v));
const short = v => String(Math.round(v * 10) / 10);
// The middle one, and between which they all are.
export function range(list, unit = '') {
  const all = known(list);
  if (!all.length) return 'none';
  const low = short(Math.min(...all)), high = short(Math.max(...all));
  return low === high ? low + unit : `${short(median(all))}${unit} (${low} to ${high})`;
}
const of = (list, ok) => `${list.filter(ok).length} of ${list.length}`;

// ---------- T1 ----------
// Which letters of `typed` are missing in `text`, and what is there besides: by the longest way through both.
export function letters(text, typed = TEXT) {
  const best = Array.from({ length: text.length + 1 }, () => new Array(typed.length + 1).fill(0));
  for (let i = text.length - 1; i >= 0; i--) for (let k = typed.length - 1; k >= 0; k--) best[i][k] = text[i] === typed[k] ? best[i + 1][k + 1] + 1 : Math.max(best[i + 1][k], best[i][k + 1]);
  const missing = [];
  let more = 0, i = 0, k = 0;
  while (i < text.length || k < typed.length) {
    if (i < text.length && k < typed.length && text[i] === typed[k]) { i++; k++; }
    else if (k < typed.length && (i >= text.length || best[i][k + 1] >= best[i + 1][k])) missing.push(k++);
    else { more++; i++; }
  }
  return { missing, more };
}
// What became different for whoever was typing: nothing in the list when all stayed as it was.
export function changes({ text, other, lost, looks, got }) {
  const { missing, more } = letters(text), list = [], fronts = [...new Set(looks.map(l => l.front).filter(f => f !== 'front'))];
  if (missing.length) list.push(`${missing.length} of ${TEXT.length} letters are missing, the first is number ${missing[0] + 1}`);
  if (more) list.push(`${more} letters too many`);
  if (other) list.push(`${other.length} letters went into the other window`);
  if (fronts.length) list.push(`in front came ${fronts.map(f => ({ behind: "the other window's program", app: 'the app' }[f] ?? f)).join(', ')}`);
  if (looks.some(l => l.order === false)) list.push('the other window came before the one that is typed in');
  if (lost > 0) list.push('the window lost the keyboard');
  if (got.front.down || got.behind.down) list.push(`the press went to ${got.front.down ? 'the window in front' : 'the other window'}`);
  return list;
}
// The same without where the press went: whether somebody who types would notice.
const noticed = h => changes({ ...h, got: { front: { down: 0 }, behind: { down: 0 } } }).length > 0;
// The box had it: the press, the way and the end.
const had = ({ ours }) => ours.downs === 1 && ours.ups === 1 && ours.moves > 0;
// The answer the rest hangs on: { answer: 'yes' (whoever types notices nothing) | 'no' | 'nobody can tell', why }.
export function judge(holds) {
  const quiet = holds.filter(h => !h.pressed), controls = holds.filter(h => h.pressed && !h.box), ours = holds.filter(h => h.box);
  const cannot = why => ({ answer: 'nobody can tell', why });
  if (!quiet.length || !controls.length || new Set(ours.map(h => h.where)).size < 3) return cannot('it was not tried to the end');
  const loud = quiet.map(changes).find(c => c.length);
  if (loud) return cannot(`even with nothing pressed, ${loud.join('; ')}`);
  const changed = ours.map(h => ({ h, list: changes(h) })).filter(c => c.list.length);
  if (changed.length) return { answer: 'no', why: `in ${changed.length} of ${ours.length} something changed, first with the box ${WHERE[changed[0].h.where]}: ${changed[0].list.join('; ')}` };
  if (!controls.every(noticed)) return cannot('a press that goes to the other window changed nothing either, so this try would not notice');
  const missed = ours.filter(h => !had(h));
  if (missed.length) return cannot(`in ${missed.length} of ${ours.length} the box did not have the press from its beginning to its end`);
  return { answer: 'yes', why: `in ${ours.length} of ${ours.length} all ${TEXT.length} letters arrived, and the same window and program stayed in front` };
}

// ---------- the rows: [what was measured, in numbers] ----------
const ROWS = {
  T1({ holds = [] }) {
    if (!holds.length) return [];
    const { answer, why } = judge(holds), looks = h => h.looks.length, groups = [...new Set(holds.map(h => `${h.where} ${h.box}`))].map(key => holds.filter(h => `${h.where} ${h.box}` === key));
    return [['**Does whoever types notice nothing of it?**', `**${answer}**: ${why}`], ...groups.map(list => {
      const [{ where, box, pressed }] = list, all = list.map(changes), clean = all.filter(c => !c.length).length;
      const what = !pressed ? 'To compare: nothing is pressed' : box ? `The box is ${WHERE[where]}` : `To compare: a press at the same place without the box, ${WHERE[where]}`;
      return [what, [`nothing changed in ${clean} of ${list.length}`, ...new Set(all.flat()), ...(box ? [`the box had the press in ${of(list, had)}, with ${range(list.map(h => h.ours.moves))} moves`] : []), `looked ${range(list.map(looks))} times`].join('; ')];
    })];
  },
  T2({ turns = [] }) {
    return [...each(turns, t => t.every).flatMap(([every, all]) => pair(all, list => `${NOTCHES} notches, ${every} ms apart`, list => `the window behind got ${range(list.map(t => t.behind))}`,
      list => `; the page heard ${range(list.map(t => t.page))}; the way was free ${range(list.map(t => t.through), ' ms')} after the first (${of(list, t => t.through !== null)})`)),
    ...(turns.length ? [['Swipes on a trackpad, which coast', "couldn't be tried here: they can't be made without a trackpad. Whether the rest of a swipe goes over to the window behind stays open"]] : [])];
  },
  T3: ({ twice = [] }) => each(twice, t => t.gap).flatMap(([gap, all]) => pair(all, () => `The second one ${gap} ms after the first`, list => `the window behind got ${range(list.map(t => t.behind))} of 2`,
    list => `; the page heard the first as the right button in ${of(list, t => t.page >= 1)}, the second too in ${of(list, t => t.page >= 2)}${list.some(t => t.other) ? `; as another button ${list.filter(t => t.other).length} times` : ''}`)),
  T5({ edges = [], whyLarger }) {
    const far = s => (s.more ? `at least ${s.far}` : String(s.far)), rows = edges.filter(e => e.spots.length).flatMap(({ dpi, spots }) => {
      const at = dpi ? ` (${Math.round(dpi / 0.96)} %)` : '', plain = spots.filter(s => s.corner === null), along = spots.filter(s => s.corner !== null), last = along.findLastIndex(s => s.turned);
      const ends = last < 0 ? 'is nowhere there' : last === along.length - 1 ? `goes on for at least ${along[last].corner}` : `ends between ${along[last].corner} and ${along[last + 1].corner}`;
      return [[`The furthest that still does, in ${dpi ? 'pixels' : 'points'} outside the frame${at}, by really dragging there`, plain.map(s => `${s.name} ${far(s)}`).join(', ')],
        [`Above the top edge, so far from its left end${at}: is that still the corner, and how far up?`, `${along.map(s => `${s.corner}: ${s.far ? (s.turned ? 'corner' : 'edge') : 'nothing'}, ${far(s)}`).join('; ')}. Along the edge the corner ${ends}`]];
    });
    return [...rows, ...(whyLarger ? [['The same with everything shown at 150 %', `couldn't be tried here: ${whyLarger}`]] : [])];
  },
  T6: ({ leaps = [] }) => each(leaps, l => l.wait).flatMap(([wait, all]) => pair(all, () => `The press comes ${wait} ms after leaving`, list => `the title bar got ${of(list, l => l.window > 0)}`,
    list => `, the page ${list.filter(l => l.page > 0).length}, the window behind ${list.filter(l => l.behind > 0).length}, nobody ${list.filter(l => !l.window && !l.page && !l.behind).length}; pressed after ${range(list.map(l => l.waited), ' ms')} by the clock${list.every(l => l.taken) ? '' : `; in ${list.filter(l => !l.taken).length} the app hadn't taken the pointer before`}`)),
  T7: ({ moves = [] }) => each(moves, m => m.lets).flatMap(([lets, all]) => {
    const early = all.filter(m => m.early), late = all.filter(m => !m.early), how = lets ? 'with a box that gives way, whose page has its next frame soon then' : 'with one that does not, to compare';
    const who = list => [`the window behind got ${of(list, m => m.behind > 0)}, the page ${list.filter(m => m.page > 0).length}, the window that moved ${list.filter(m => m.moved > 0).length}`,
      ...each(list.filter(m => m.stranger), m => m.stranger).map(([name, theirs]) => `${name} ${theirs.length}`)].join(', ');
    return [...(late.length ? [[`How long the old place still takes presses, ${how}`, `${range(late.map(m => m.ms), ' ms')}, ${late.length} times; of the presses after that ${who(late)}`]] : []),
      ...(early.length ? [[`A press at the old place about 60 ms after the move, ${how}`, who(early)]] : [])];
  }),
  T4: ({ shapes = [] }) => shapes.filter(s => s.over).map(s => [s.cursor ? `The box wants the shape "${s.cursor}", another program is in front` : 'The box wants no shape of its own',
    `over the text ${s.before}; over the box after 0.1, 0.4 and 1 s ${s.over.join(', ')}; over the text again ${s.after ? s.after.join(', ') : 'not tried'}`]),
  T8: ({ floats = [] }) => floats.map(f => [f.what === 'menu' ? 'A menu that is open there' : 'A small window that floats over all others',
    `it is ${f.above === null ? 'not to be told whether over or under the overlay' : `${f.above ? 'over' : 'under'} the overlay`}${f.box === undefined ? '' : `, and the box ${f.box ? 'was still there' : 'was gone by then'}`}; the press went to ${[...(f.own ? [f.what === 'menu' ? 'the menu, which had an item picked' : 'that window'] : []), ...(f.page ? ['the page'] : [])].join(' and ') || (f.what === 'menu' ? unpicked(f) : 'neither')}`]),
};
// A press that neither the page heard nor picked an item of the menu.
const unpicked = ({ closed }) => (closed ? 'the menu, which closed on it with no item picked'
  : `neither the page nor an item; ${closed === null ? "whether the menu had it can't be told here" : 'the menu was still open afterwards'}`);
// By what sets them apart, in the order they came.
const each = (list, by) => [...new Set(list.map(by))].map(key => [key, list.filter(one => by(one) === key)]);
// With the box, and without it to compare.
const pair = (all, what, both, box) => [true, false].map(with_ => all.filter(one => one.box === with_)).filter(list => list.length)
  .map(list => [`${what(list)}${list[0].box ? '' : ', without the box to compare'}`, `${both(list)}${list[0].box ? box(list) : ''}`]);

// The Markdown table, and before it what the first try says, which the rest hangs on.
export function report({ title, about, tries, broke }) {
  const lines = [`### ${title}`, '', ...about.map(a => `- ${a}`), ''], rows = [];
  if (broke) lines.push(`**Not run to the end, or the app reported an error:** ${broke.split('\n')[0]}`, '');
  for (const id of TRIES) {
    const one = tries.find(t => t.id === id);
    if (!one) continue;
    const found = ROWS[id](one);
    if (one.why) found.push([found.length ? 'The rest of it' : NAMES[id], `couldn't be tried here: ${one.why.split('\n')[0]}`]);
    found.forEach(([what, numbers], nth) => rows.push(row([nth ? '' : `${id} ${NAMES[id]}`, what, numbers])));
  }
  return [...lines, row(['Try', 'What was measured', 'In numbers']), '| --- | --- | --- |', ...rows, ''].join('\n');
}
