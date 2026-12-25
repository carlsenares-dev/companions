import { somebody, visit, looks, person, only } from './day.mjs';
const id = n => `my-${String(5000 + n).padStart(12, '0')}`;
const RED = '#fe0102', PINK = '#fe01c2', BLUE = '#0044ff', NOSE = [5, 5], POCKET = [4, 8];
const color = (me, c, ...squares) => { if (me.work.state().about) me.work.known(me.work.state().about); me.work.tool('pencil'); for (const s of squares) { me.work.choose(c); me.work.press(s); } };
const begin = (me, n, as = 'idle', way = 'still') => visit(me, { id: { id: id(n), isNew: true }, as, use: true, does: its => its.begin(its.ways().some(one => one.id === way) ? way : its.ways()[0].id) });
const anew = (me, n, more = () => {}) => visit(me, { id: { id: id(n) }, use: false, does(its) { its.anew(); its.begin(its.ways()[0].id); more(its); } });
const seen = (source, c, n) => { const play = source.plays?.find(one => one.id === id(n)); return play && play.pictures.filter(({ art }) => [...art.join('')].some(ch => ch !== '.' && source.colors[ch] === c)).length + '/' + play.pictures.length; };
const eyes = (me, by) => { me.work.known('eyes'); me.work.hold('eyes:0'); me.work.nudge([0, by]); me.work.end(); me.work.known('eyes'); };
const start = (n = 1) => { const me = somebody(person); for (let k = 1; k <= n; k++) begin(me, k, k === 1 ? 'idle' : 'sleep'); return me.now(); };
const show = (name, ...what) => console.log(name.padEnd(74), ...what.map(one => JSON.stringify(one)));
{ // 1: another kind of body, begun anew there, back by the menu
  const me = somebody(start());
  me.work.kind('floats'); me.rest(); show('1 floats: kept anew', anew(me, 1), me.rest(), me.kept.at(-1).begun);
  me.work.kind('legs'); show('1 legs again', me.rest());
  color(me, RED, NOSE); show('1 a nose after that', me.rest()); color(me, PINK, POCKET); show('1 and a pocket', me.rest());
  me.work.carry(); show('1 pressed', me.says(), seen(me.now(), RED, 1), seen(me.now(), PINK, 1));
  const fresh = somebody(me.kept[1].source); fresh.work.kind('legs'); fresh.rest(); color(fresh, RED, NOSE); show('1 fresh from the step that began it', fresh.rest());
}
{ // 1b: only looked at with another body, never drawn anything there
  const me = somebody(start()); me.work.kind('floats'); me.rest(); me.work.kind('legs'); me.rest(); color(me, RED, NOSE); show('1b without drawing there', me.rest());
}
{ // 2: the same with two
  const me = somebody(start(2));
  me.work.kind('floats'); me.rest(); anew(me, 1); me.rest(); me.work.kind('legs'); me.rest(); color(me, RED, NOSE); show('2 two, one begun anew there: a nose', me.rest());
  me.work.carry(); show('2 pressed', me.says(), seen(me.now(), RED, 1), seen(me.now(), RED, 2)); color(me, PINK, POCKET); show('2 a pocket after it', me.rest());
}
{ // 3: eyes elsewhere, a new one, eyes back by hand
  const me = somebody(start()); eyes(me, 1); show('3 eyes down', me.rest()); begin(me, 2, 'sleep'); show('3 a second one', me.rest()); eyes(me, -1); show('3 eyes up again', me.rest());
  color(me, RED, NOSE); show('3 a nose', me.rest()); me.work.carry(); show('3 pressed', me.says(), seen(me.now(), RED, 1), seen(me.now(), RED, 2));
}
{ // 4: by hand in one of two, then something touching it
  const me = somebody(start(2)); color(me, RED, NOSE); show('4 nose, two', me.rest());
  visit(me, { id: { id: id(1) }, use: false, does(its) { its.show(0); const { art, w, h } = its.picture(), r = art.findIndex(row => /[^.]/.test(row)) + 5, c = w / 2 | 0; its.choose(RED); its.press([c, r]); its.repeat(); } });
  show('4 by hand in the first', me.rest(), seen(me.now(), RED, 1)); color(me, PINK, [5, 4]); show('4 pink right over it', me.rest()); me.work.carry(); show('4 pressed', me.says(), seen(me.now(), PINK, 1), seen(me.now(), PINK, 2));
}
{ // 5: Undo inside, redo inside; two visits
  const me = somebody(start()); color(me, RED, NOSE); me.rest();
  visit(me, { id: { id: id(1) }, use: false, does(its) { its.anew(); its.begin(its.ways()[0].id); its.undo(); its.add(0); } }); show('5 anew, undone, one more picture', me.kept.at(-1).begun ?? null, me.rest());
  anew(me, 1); show('5 anew', me.kept.at(-1).begun ?? null, me.rest());
  color(me, PINK, POCKET); visit(me, { id: { id: id(1) }, use: true, does(its) { its.add(0); } }); show('5 second visit, only one more picture', me.kept.at(-1).begun ?? null, me.rest());
  me.work.carry(); show('5 pressed', me.says(), seen(me.now(), RED, 1), seen(me.now(), PINK, 1)); me.work.typing('Bob'); me.work.end(); show('5 renamed', me.rest());
}

{ // 2b: something not carried yet, then another kind of body, one begun anew there, and back
  const me = somebody(start(2)); color(me, BLUE, [5, 7]); me.rest();
  me.work.kind('floats'); me.rest(); anew(me, 1); me.rest(); me.work.kind('legs'); show('2b legs again', me.rest()); color(me, RED, NOSE); show('2b a nose', me.rest());
  me.work.carry(); show('2b pressed', me.says(), seen(me.now(), RED, 1), seen(me.now(), RED, 2)); color(me, PINK, POCKET); show('2b a pocket after it', me.rest()); me.work.carry(); show('2b pressed', me.says(), seen(me.now(), PINK, 1), seen(me.now(), PINK, 2));
}
