// The same actions give the same animation: a few hundred runs by chance on what makes an animation (maker/editor/play-work.js), each
// with a short sum of all that can be seen of it after every action: its pictures and colors, what is said, what is to be shown
// again, what is kept, and the companion with it laid in. It says nothing about what is right (play-work.test.mjs does that), only
// that nothing is different from when the sums were written down. So the inside can be moved about, and any difference is found.
//   node --test tools/play-work-same.test.mjs
//   SHOW='cat 12' node --test tools/play-work-same.test.mjs     what that one run does, with the sum after each action: beside those of
//                                                                an older state the first that differs is the one to look at
//   SUMS=1 node --test tools/play-work-same.test.mjs             all sums as they are now, to be put in below when something is meant to
//                                                                be different: a companion's drawing, a beginning, a rule for colors
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createPlayWork } from '../maker/editor/play-work.js';
import { build } from '../maker/plans/free.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { drawing, marked } from './lib/drawn-sources.mjs';

const RUNS = 30, STEPS = 20;                                   // for each of them
const ID = 'my-000000000001', OTHER = 'my-000000000002';
const load = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const spot = ([c, r]) => [c + 0.5, r + 0.5];

// One somebody drew, with arms, legs and a color that is there twice.
const source = drawing(['...BBBBBB...', '..BBBBBBBB..', '..BKBBBBKB..', '..BBBBBBBB..', 'WWBBBBBBBBWW', 'WWBBDDDDBBWW', '..BBDDDDBB..', '...DD..DD...', '...DD..DD...', '...KK..KK...'],
  { kind: 'legs', eyes: marked([3, 2, 3, 2], [8, 2, 8, 2]), arms: marked([0, 4, 1, 5], [10, 4, 11, 5]), legs: marked([3, 7, 4, 9], [7, 7, 8, 9]) });
const made = { ...build(source).design, id: 'my-0000000000aa' };
// Its other animation, in letters of the source and one more.
const begun = createPlayWork({ design: made, colors: source.colors, reserved: Object.keys(source.colors), id: OTHER });
begun.begin('hop'); begun.choose('#c0ffee'); begun.press([1, 1]);
const hopped = begun.result().out;
// Animations that wait where they are opened below: that companion has a drawing of another size, or never walks.
const ofBit = as => { const work = createPlayWork({ design: load('bit'), as, id: ID }); work.begin('still'); return JSON.parse(JSON.stringify(work.result().out)); };

// A square one that is a block, a small one, a wide one, one with a tail, one with eyes that are painted, those with the most
// letters, one with little room, one that flies, one with a left side of its own. And one somebody drew: with nothing beside this
// animation, and with another one it shares its letters with. And two that are opened with an animation of another companion.
const CAST = {
  clawd: { design: load('clawd') }, bit: { design: load('bit') }, ferris: { design: load('ferris') }, cat: { design: load('cat') }, snail: { design: load('snail') },
  slime: { design: load('slime') }, medusa: { design: load('medusa') }, jellyfish: { design: load('jellyfish') }, goldfish: { design: load('goldfish') },
  drawn: { design: made, colors: source.colors, reserved: Object.keys(source.colors) },
  shared: { design: made, colors: hopped.colors, follows: hopped.follows, reserved: Object.keys(hopped.colors), later: ['a', 'b', 'c'], others: { plays: [hopped.play], colors: hopped.colors, follows: hopped.follows } },
  size: { design: load('cat'), ...ofBit('dance') }, kind: { design: load('ghost'), ...ofBit('walk') },
};

const clipboard = { piece: null };                             // (one for all of a run, also when it's opened again)
function run(name, n, told = null) {
  const random = randomFrom(seedOf(`same ${name} ${n}`)), chance = p => random() < p, whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), pick = list => list[whole(0, list.length - 1)];
  const sum = createHash('sha1'), given = { ...CAST[name], id: ID, clipboard }, heard = [];
  const start = more => createPlayWork({ ...given, ...more }, { kept: () => heard.push('kept'), changed: what => heard.push(what ?? 'all'), release: () => { heard.push('release'); return false; }, clipboard });
  clipboard.piece = null;
  let work = start();
  const size = () => work.size() ?? [1, 1], square = () => { const [w, h] = size(); return [whole(0, w - 1), whole(0, h - 1)]; }, count = () => work.now().pictures.length, one = () => whole(0, count() - 1);
  // (Colors that are there, a few that come again and again, and new ones: enough of those to have no letter left.)
  const color = () => (chance(0.4) ? pick(work.colors().own)?.[1] ?? '#ff0000' : chance(0.4) ? pick(['#ffffff', '#1b2a40', '#ff0000', '#00ff01']) : `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}`);
  const press = (...squares) => { work.down(spot(squares[0]), null, chance(0.2)); for (const next of squares.slice(1)) work.move([spot(next)]); if (chance(0.95)) work.up(); else work.takeBack(); };
  const select = () => { work.tool('select'); press(square(), square()); };
  const begin = () => { const ways = work.ways(); if (ways.length) work.begin(pick(ways).id); };
  const hats = chance(0.5);                                    // with a hat it's tried on and dragged all the while
  const DO = {
    stroke() { work.tool('pencil'); work.choose(color()); press(square(), square()); },
    dots() { work.tool('pencil'); for (let i = whole(2, 7); i--;) { work.choose(color()); work.press(square()); } },
    // (So many that there is no letter left, or two become one for each.)
    crowd() { work.tool('pencil'); for (let i = 34; i--;) { work.choose(`#${whole(0, 0xffffff).toString(16).padStart(6, '0')}`); work.press(square()); } tell('crowded'); work.chooser('#123456', true); work.takeBack(); },
    erase() { work.tool('eraser'); work.tip(pick([1, 2, 3, 'area'])); press(square(), square()); },
    fill() { work.tool('fill'); work.choose(color()); press(square()); },
    picked() { work.pick(square()); if (chance(0.3)) work.show(one()); work.press(square()); },
    picker() { work.tool('picker'); press(square(), square()); work.press(square()); },
    recolor() { work.chooser(color()); work.mix(color()); tell('mixed'); if (chance(0.8)) work.end(); else work.takeBack(); },
    fresh() { work.chooser(color(), true); work.mix(color()); work.end(); },
    everywhere() { work.tool('pencil'); work.choose(color()); press(square(), square()); if (chance(0.5)) press(square()); tell(JSON.stringify(work.elsewhere())); if (chance(0.8)) work.repeat(); },
    mirror() { work.mirror(); },
    add() { work.add(one()); }, shift() { work.shift(one(), whole(0, count())); }, remove() { work.remove(one()); }, show() { work.show(one()); }, turn() { work.turn(pick([-1, 1])); },
    time() { work.time(pick([80, 100, 400, 5000]), chance(0.5) ? one() : null); }, thereAndBack() { work.thereAndBack(chance(0.5)); }, often() { work.often(whole(1, 20)); }, hit() { work.hit(one()); },
    moment() { work.moment(pick(work.moments()).as); },
    room() { if (chance(0.6)) work.more(pick([undefined, 'top', 'sides'])); else work.less(); },
    anew() { work.anew(pick(['front', 'side'])); if (chance(0.2)) work.stay(); else begin(); },
    moved() { select(); work.nudge([whole(-3, 3), whole(-3, 3)]); tell('floats'); if (chance(0.8)) work.confirm(); else work.takeBack(); },
    copied() { select(); work.copy(chance(0.4)); if (chance(0.6)) work.show(one()); work.paste(); work.nudge([whole(-3, 3), whole(-3, 3)]); tell('floats'); if (chance(0.8)) work.confirm(); else work.undo(); },
    // (From another companion or a drawing: colors with letters that are none here, or others.)
    brought() { clipboard.piece = { at: [0, 0], size: [3, 2], cells: [[0, 0, color(), 'A'], [1, 0, color()], [2, 0, color(), 'B'], [0, 1, color(), 'C'], [2, 1, color(), 'A']] }; work.paste(); tell('floats'); if (chance(0.8)) work.confirm(); else work.takeBack(); },
    flip() { select(); work.flip(pick(['across', 'down'])); }, empty() { select(); work.empty(); },
    hat() { work.hat(true); work.hold('head'); work.nudge([whole(-3, 3), whole(-3, 3)], chance(0.3)); tell('dragged'); if (chance(0.8)) work.confirm(); else work.takeBack(); }, away() { work.hat(true); work.away('head'); },
    name() { work.typing(pick(['Hop', 'Dance', ' Zz '])); work.end(); },
    undo() { for (let i = whole(1, 4); i--;) work.undo(); }, redo() { for (let i = whole(1, 4); i--;) work.redo(); },
    // Kept, and opened again.
    again() { const { out } = work.result(); if (!out) return; work = start(JSON.parse(JSON.stringify({ play: out.play, colors: out.colors, follows: { ...given.follows, ...out.follows }, ...(out.on && { on: out.on }) }))); if (hats) work.hat(true); },
  };
  // All there is to see and to hear, in a sum. all: also what comes of it, which takes longer. (With the companion it's laid in: that is
  // what plays.)
  function tell(what, all = false) {
    const seen = [what, work.state(), work.can(), work.size(), work.row(), work.picture(), work.colors(), work.marks(), work.selected(), work.room(), work.clock(), work.now().name, heard.splice(0)];
    if (all) { const { design, ...result } = work.result(); seen.push(result, design?.plays, design?.body, work.moments(), work.views()); }
    sum.update(JSON.stringify(seen));
    told?.push(`${sum.copy().digest('hex').slice(0, 8)}  ${what}`);
  }
  work.moment(pick(work.moments()).as); work.look(pick(work.views())); if (hats) work.hat(true);
  tell('opened'); begin(); tell('begun', true);
  if (n % 12 === 0) tell(String(work.pictureRoom()));
  for (let i = 0; i < STEPS; i++) {
    const what = pick(Object.keys(DO));
    if (work.state().begins && !['undo', 'redo', 'anew', 'name', 'mirror', 'again'].includes(what)) begin();
    DO[what](); tell(what, i % 3 === 2);
  }
  work.close(); tell('closed', true);
  return sum.digest('hex').slice(0, 8);
}

const SUMS = {
  clawd: '4c70110f 149acee4 8d5e3236 0594447a e092eef9 e0118ed3 7207b4bf c2ec1c4d 55a42093 cd2e7b85 67b7e384 91ea16a2 9a9744c1 ca4fbc4a c46ef81f 32d6aab4 29156741 31ca4f8a 86a0dde4 1adf5214 911a67e6 a011541b cd9bbe4c b8035669 af45def8 f9ac2284 42656065 5bb3210a cd8b4084 98e9513c',
  bit: '9268a35d e94be3ff b6a78f9e ad2f0585 3e2c903a 7eaeccd3 7028df2c bfabafab 99ed33ec 96382326 a7de8c39 41e13af6 d8b8ba0c d0000c4e 79e4f55a 5a60ffee 9ab606e4 74730aa2 cc24a18d e3e8a5c9 1263b75b 9c91881b abe24ece 307f13b0 4b618f0c e1113304 62fd7a08 b463bcd3 0034b888 dc3d57ac',
  ferris: 'b2d3d84d 22c35bef 43827d3f f8712e1f 362bafee a7b7e495 b0d26d44 0e6151ad 7457e3a1 61c20f11 96147fc6 3825cccc 272fbb2a 17d302bc e165c72d 54641739 15ddbe1e 1f643dfa 5d4cbc1b 55ba587b d654d6b7 dde3ebb5 f6cf5600 cb040be3 071acfbd 692e87e3 85a42a46 8059e903 1130df5f 49b9c565',
  cat: '23458c65 e106080c 2d5d7474 7e9512fe 664b85fc a325791c d17f0b67 59c18661 71a4a7eb f183bf07 f7885da2 81ad1735 8d469ae2 003d5dc6 898009a4 479cd01f 13f1223e a5017d39 46d56043 8424c9dd 6336ae57 9f73c6c3 dd1b7551 f6077aa9 70f837e3 7327b982 070fdc04 66f388ca acd3480d 6deb46b3',
  snail: '10567aaf c8094cf1 0ecd84da 378806c5 7f186045 c16bb0d0 e97c0bc7 0ddfb3b9 c564740a b7a2cfc4 6153309d 539a1ad8 9879fae0 6eb62a16 27728d93 d6c73085 cd8ac900 59f3aef8 1e623144 3ced475a 87f8f27b e45b6ebc fd287b6e 8c368ae8 a098c8da 4839aa5c d51a5b3c 888883d5 263a85dc 1bf2596b',
  slime: '3f76374b 3cb93cbf 26015162 7686f39d 11b70cc9 23c8d2fc 2037ffd4 e03c402b 8df21035 505bfb2b 79a7ac22 9f2c8a64 5b0290a7 bedcc574 c8374702 f39c3e33 dc4bc0ff 37877eb2 5c4b450f 518ad7cd 79165b48 688c9dbb 728193c6 10b1557d fc67e75e 00e71211 1e3cd5dd 0f7b5f6c 96b3f5b6 db2e0be9',
  medusa: '4b9880f4 57fe3157 9f0c2ccb ccc3a56c 17ea6009 860b1a67 f2250046 7494d591 7f6a143a 67be8dd5 764e1b96 bd4098ff c9b3764d 6afb4951 2f1a0625 d655e8a6 564ce10e d266f779 eb4791db 1eb595a5 bb9602b2 43496fb2 019e9de2 d0f7818e 1bcbc2c1 f0989916 277217b7 f45aa7d3 46688801 2e49e192',
  jellyfish: 'cf98b7fc f84a2608 5bcb3654 3ca1c8ee 08cfd35a df67b70d 9964eed3 4f07ee7c 3397246e ae638ed8 dac026ae 570d7344 469dda67 b7daf7c1 7e479ae5 255a7aa2 b09c3e55 e8c35db0 f85e0e82 eba2e7eb 7c6963d4 a7f33333 7b572bb6 6d4cbc50 1aa19f2c ea0309fc ab1a4ee2 1bfec743 17426a58 48e41693',
  goldfish: '986310e6 5fe4f59f 15cdc383 d39b8448 0b6779ed a05d48f3 2746f4fa c4d5790b d0e4da10 299c5985 834dabee c56d1cd1 58a81f13 e3a3b969 8ed3896a c6b129f2 e4288964 da245ad6 9642596c 61b56a97 4de5667f af4f83a3 05b245e3 17a10735 5efdd223 f40801bb 0ec146c8 1854056c 976f4689 79ad1e77',
  drawn: '31706535 8e296085 4c4984ab 4af9a67a fd2e52f5 71b7df32 22cb7a62 9227d1e2 2ec96eab 8f1e0efe 22141700 fff6c3a9 4ed41797 9eeba76a 056da366 0c3be5c0 965a507a ddb3d0e4 1b3f539e e3f4eef5 cce9f50a 32ea654f c78e0e3b f2e780de 48cd6b2c f6346391 c2139be0 c17b46ae 2be8736f eadcd0e9',
  shared: '5adb871e 2aaceb8e 240bc453 39eb967d ed25fe70 764520b6 c7f09a1c 2cd62bda ff33007f 31709acd 561fe632 e6662683 b54b166b 831dff7a 4ad6b0f5 e2129dea 226f2ac5 273f4dd3 47ddfef8 02e87285 3cb8da3a 252949a1 a942eadf 0d220f32 a0aa38ce d4c659af 6d5bf16d a80740dc 390723e4 7a066181',
  size: 'e87777b8 9db528c8 c4f537ee 6b5e3616 0596c5f0 87aa0f83 fefb7492 f86a39cb 8b1185a0 52fffcf4 73a3ead4 d73f40b9 e7ce0dd9 5acd9c33 29d586c4 2e9fb354 cf2b1089 7bfb0881 92390484 cf45f345 f9878235 1d296e65 2a85e437 762c7545 4c4863d5 335cb298 13373666 88c49606 3124dddb 83e40dee',
  kind: '887e1a81 77414e10 24645c3d 2410ef59 1db683c9 88f9b3d1 601f7e2d e5f583a7 ae54e40e 32ae6208 f32a3eed 7a7a75f5 f7ad9c5c 5633adad c4a8d5b6 50d5f3c8 a9781c98 b9ecf498 a72ef090 3d4e6ed4 634c138d 54ff7a39 932b0e2d ae77e9ad e270b78b c7ddbe8e 3bd6f60e 15a3dc76 ebc2e18e 7f0b4cff',
};

const [who, which] = (process.env.SHOW ?? '').split(' ');
if (who) test(`run ${which} on ${who}`, () => { const told = []; run(who, Number(which), told); console.log(told.join('\n')); });
else for (const name of Object.keys(CAST)) test(`${RUNS} runs on ${name} come out as they always have`, () => {
  const sums = Array.from({ length: RUNS }, (_, n) => run(name, n));
  if (process.env.SUMS) { console.log(`  ${name}: '${sums.join(' ')}',`); return; }
  const were = SUMS[name].split(' '), others = sums.flatMap((sum, n) => (sum === were[n] ? [] : [n]));
  assert.deepEqual(others, [], `runs that are different (SHOW='${name} ${others[0]}' shows one)`);
});
