// A companion somebody made, its drawing and its skins, by chance: in two windows it's colored, used, renamed, discarded, deleted and
// brought back, and so are its skins, while requests are refused, answered late or never, and what changes is told late and twice. Any
// window can be closed at any moment, and the app can end.
//   node --test tools/skins-drawing-chance.test.mjs                        some sequences: seconds
//   SKIN_RUNS=2000 node --test tools/skins-drawing-chance.test.mjs         so many on each host (SKIN_START: the first one's number)
import { settle } from './lib/skin-windows.mjs';              // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { isTaken, readDraft, readKept, readTaken } from '../engine/made-file.js';
import { paint } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { designOf, hex, ID, NAME, put, shade, small, tinted, withTinted } from './lib/drawn-skins.mjs';
import { skinId } from './lib/made-skins.mjs';
import { refusal, world } from './lib/skin-hosts.mjs';

const RUNS = Number(process.env.SKIN_RUNS) || 60, START = Number(process.env.SKIN_START) || 0, STEPS = 200;
mock.timers.enable({ apis: ['setTimeout'] });
// (The ids are by chance too, and in the order of the lists: the same ones each time a sequence is played.)
let byId = Math.random;
mock.method(globalThis.crypto, 'getRandomValues', bytes => bytes.map(() => Math.floor(byId() * 256)));

// What somebody colored has a number: a drawing by the color of its first square, a skin by that of the body.
const PLAIN = small(), OTHERS = ['#ff5fa2', '#1fa3a0', '#ffe08a'];
const numberOf = ({ front: { art: [[ch]] }, colors }) => (colors[ch] === PLAIN.colors[PLAIN.front.art[0][0]] ? 0 : parseInt(colors[ch].slice(1), 16));
const skinsOf = source => (source?.skins ?? []).map(skin => [skin.id, shade(skin)]);
const read = (kind, text) => (kind === 'made' ? (isTaken(text) ? readTaken(text) : readKept(text, { source: true })) : readDraft(text));
// What is kept in a file. The skins in the draft of a drawing that was used are only a copy: they are the companion's.
const numbersIn = (kind, text) => { const { source, skin, was } = read(kind, text), isCopy = kind === 'drafts' && was !== null; return skin ? [shade(skin)] : source.plan === 'skin' ? [shade(source.skin)] : [numberOf(source), ...(isCopy ? [] : skinsOf(source).map(([, n]) => n))]; };

// What a row of the deleted ones brings back: a companion and the draft that went with it, a draft alone, or a skin.
const inRow = ({ source, draft, isInDrawing }) => [...(source === draft?.source ? [] : isInDrawing ? [shade(source.skin)] : [numberOf(source), ...skinsOf(source).map(([, n]) => n)]), ...(draft ? numbersIn('drafts', draft.text) : [])];

const told = (kind, text) => { if (!text) return '-'; const its = read(kind, text); return its.skin ? `gone ${shade(its.skin)}` : its.source.plan === 'skin' ? `skin ${its.source.skin.id.slice(-3)}:${shade(its.source.skin)}` : `${numberOf(its.source)}[${skinsOf(its.source).map(([id, n]) => `${id.slice(-3)}:${n}`)}]${kind === 'drafts' ? (its.was === null ? ' new' : ' its') : ''}`; };

// Everything is painted on what its window had. At each step whatever was confirmed as kept is there, itself or what was painted on it: in a
// companion, in an unfinished one, or among the deleted ones that the host lists. (What only the host still has, and no list, doesn't count.)
// Nothing is written over what it wasn't painted on. A drawing that is written takes no skin with it
// and brings none back that somebody has deleted. Skins are only made, changed and deleted in a companion: a drawing that never was used
// says no, and the skins it came with are those of the companion it becomes.
async function byChance(seed, host) {
  byId = randomFrom(seedOf(`ids ${seed}`));
  const random = randomFrom(seedOf(`skins in drawings ${seed}`)), chance = p => random() < p, one = list => list[Math.floor(random() * list.length)];
  const trail = [], waiting = [];                              // waiting: { key, go }, what can happen next; those with the same key in order
  let calm = false, opening = false;
  const sometime = (key = null) => (calm && !waiting.length ? Promise.resolve() : new Promise(go => waiting.push({ key, go })));
  const next = () => { const it = one(waiting.filter(({ key }, i) => key === null || waiting.findIndex(other => other.key === key) === i)); waiting.splice(waiting.indexOf(it), 1); it.go(); };
  const names = new Map(), deaf = new Set(), w = world(host, {
    async hook(go, what, [id], window) {
      const [kind, name] = what.split('.');
      if (name === 'list' || kind === 'settings') return go();
      if (!names.has(window)) names.set(window, names.size + 1);
      await sometime(`${names.get(window)} ${kind} ${id}`);
      if (window.closed) return new Promise(() => {});
      if (!calm && name !== 'deleted' && chance(0.12)) { await sometime(); throw refusal('write-failed'); }
      let error = null;
      const answer = await go().catch(e => { error = e; });
      if (!calm && !opening && chance(0.02)) { deaf.add(window); return new Promise(() => {}); }   // (it's done, and nobody ever hears of it)
      await sometime();
      if (error) throw error;
      return answer;
    },
    tells(give, window, what) { if (what === 'settings') { give(); return; } for (let times = chance(0.15) ? 2 : 1; times; times--) sometime().then(give); },
  });

  const parent = new Map(), confirmed = new Set(), asked = new Set(), out = new Set(), putting = new Map(), putAway = new Set(), seen = { kept: 0, used: 0, skins: 0, deleted: 0, back: 0, first: 0 };
  let colors = 0;
  const mark = on => { parent.set(++colors, on); return colors; };
  const isOn = (n, of) => { for (; n != null; n = parent.get(n)) if (n === of) return true; return false; };
  // Whom somebody is discarding or deleting: from the click to the answer.
  const answered = [], ownerOf = (kind, id, text) => (kind === 'drafts' && read(kind, text).source.for) || id;
  const puts = (id, done) => { putting.set(id, (putting.get(id) ?? 0) + 1); return done.then(answer => { answered.push(id); return answer; }); };
  const disk = () => new Map(['made', 'drafts'].flatMap(kind => [...w[kind]()].map(([id, text]) => [`${kind} ${id}`, text])));
  let before = disk();
  async function check() {
    const now = disk();
    for (const key of new Set([...before.keys(), ...now.keys()])) if (before.get(key) !== now.get(key)) trail.push(`{${key.replace(/my-0+/, '')} ${told(key.split(' ')[0], before.get(key))} > ${told(key.split(' ')[0], now.get(key))}}`);
    // (The preview has one deleted text for each id, and none while something else with that id is there. So what somebody has put away there
    // themselves, and hasn't brought back, can be gone later. What went in any other way can't.)
    const gone = await w.gone(), there = new Set([...now].flatMap(([key, text]) => numbersIn(key.split(' ')[0], text)));
    const all = [...there, ...['made', 'drafts'].flatMap(kind => gone[kind].flatMap(text => numbersIn(kind, text)))], isFound = n => all.some(it => isOn(it, n));
    if (host === 'preview') for (const [key, text] of before) {
      const [kind, id] = key.split(' ');
      if (!now.has(key) && putting.has(ownerOf(kind, id, text))) for (const n of numbersIn(kind, text)) { assert.ok(isFound(n), `${n} was put away, and can't be brought back`); putAway.add(n); }
    }
    for (const n of there) putAway.delete(n);
    for (const id of answered.splice(0)) if (putting.get(id) > 1) putting.set(id, putting.get(id) - 1); else putting.delete(id);
    for (const n of confirmed) assert.ok(isFound(n) || [...putAway].some(it => isOn(it, n)), `${n} was kept, and is gone`);
    for (const [key, text] of now) {
      const was = before.get(key), [kind, id] = key.split(' ');
      if (!was || was === text || isTaken(text)) continue;
      const { source, was: on } = read(kind, text), { source: old } = read(kind, was);
      if (source.plan === 'skin') { assert.ok(isOn(shade(source.skin), shade(old.skin)), `the draft ${id}: written over`); continue; }
      assert.ok(isOn(numberOf(source), numberOf(old)), `${key}: ${numberOf(source)} was written over ${numberOf(old)}`);
      if (kind === 'drafts' && on !== null) continue;          // (the skins are in the companion)
      const skins = new Map(skinsOf(source)), had = new Map(skinsOf(old));
      for (const [skin, n] of had) assert.ok(skins.has(skin) ? isOn(skins.get(skin), n) : kind === 'made' && asked.has(`${id} ${skin}`), `${key}: its skin ${skin.slice(-3)} was ${n} and is ${skins.get(skin)}`);
      for (const skin of skins.keys()) assert.ok(had.has(skin) || (kind === 'made' && !out.has(`${id} ${skin}`)), `${key}: ${skin.slice(-3)} ${kind === 'made' ? 'was deleted, and is back' : 'was made in a drawing that never was used'}`);
    }
    before = now;
  }

  // A person at a window: what the two editors have open, and what they do next.
  const goneSkins = [], goneOnes = [], discarded = [], backs = new Map();   // backs: how often a skin was asked back (the answer to its deletion can come later)
  const asksBack = (id, skin) => { const key = `${id} ${skin}`; out.delete(key); backs.set(key, (backs.get(key) ?? 0) + 1); };
  function sit(window) {
    const { drafts, skins, made } = window;
    let has = null, skin = null;                               // { id, source, name } and { for, id, n, name }
    // Those this window has: any drawing, or (has: skins.canHave) those that can have skins.
    const isHere = id => !!made.drawing(id) || drafts.all({ every: true }).some(one => one.id === id), ids = (has = isHere) => [...new Set([...w.made().keys(), ...w.drafts().keys()])].filter(has);
    const any = has => { const all = ids(has); return (isAboutFirst || (w.made().has(ID) && chance(0.6))) && all.includes(ID) ? ID : one([...all, null]); }, anyWithSkins = () => any(skins.canHave);
    const says = text => trail.push(`(${w.windows.indexOf(window)} ${text})`), short = id => id?.slice(-3);
    const heard = (n, mine, answer) => { says(`${n} ${answer?.became} ${short(answer?.id)}`); if (answer?.became === 'as-new') mine.id = answer.id; if (['kept', 'as-new'].includes(answer?.became)) { confirmed.add(n); seen.kept++; } return answer; };
    const colored = () => {
      const mine = has, n = mark(numberOf(mine.source)), source = chance(0.4) ? paint(mine.source, 'front', [[1 + Math.floor(random() * 6), 0]], one(OTHERS)) : mine.source;
      mine.source = paint(source, 'front', [[0, 0]], hex(n));
      drafts.keep(mine.id, mine.source, mine.name).then(answer => heard(n, mine, answer));
    };
    const tint = () => { const mine = skin, { source } = drafts.holding(mine.for) ?? {}; if (!source) return; const n = mine.n = mark(mine.n); says(`tints ${short(mine.id)}:${n}`); mine.skin = tinted(source, n, mine.id, { name: mine.name }); skins.keep(mine.for, mine.id, mine.skin, mine.name).then(answer => heard(n, mine, answer)); };
    const kept = id => one([...skins.list(id).skins.map(({ id: its }) => its), null]);
    const does = {
      open() { const id = any(); if (id) { has = null; drafts.open(id).then(({ source, name }) => { if (source) has = { id, source, name }; }); } },
      fresh() { if (ids().length > 2) return; has = { id: `my-0000000${String(10000 + ++colors)}`, source: PLAIN, name: one(['', 'Moss']) }; colored(); },
      stroke() { if (has) colored(); else does.open(); },
      use() {
        if (!has) return does.open();
        const mine = has, { source, name } = mine, n = numberOf(source), isFirst = !w.made().has(mine.id);
        drafts.use(mine.id, { source, name, design: designOf(source) }).then(answer => { heard(n, mine, answer); if (answer.became === 'kept') { seen.used++; if (isFirst) seen.first++; } });
      },
      openSkin() { const id = anyWithSkins(), its = id && kept(id); if (id) { skin = null; skins.open(id, { skin: its }).then(({ id: at, editor }) => { if (editor) skin = { for: id, id: at, n: editor.skin ? shade(editor.skin) : null, name: editor.name || 'Dusk' }; says(`has ${short(at)}:${skin?.n} of ${short(id)}`); }); } },
      tint() { if (skin) tint(); else does.openSkin(); },
      useSkin() { if (!skin?.skin) { does.tint(); return; } const mine = skin, { n } = mine; skins.use(mine.for, mine.id, { skin: { ...mine.skin, id: mine.id }, name: mine.name }).then(answer => { heard(n, mine, answer); if (answer.became !== 'refused') seen.skins++; }); },
      renameSkin() { const id = anyWithSkins(), its = id && kept(id); if (its) skins.rename(id, its, one(['Dusk', 'Moss', 'Dawn'])); },
      removeSkin() {
        const id = anyWithSkins(), its = id && kept(id), key = `${id} ${its}`;
        if (!its) return;
        asked.add(key);
        says(`removes ${short(its)} of ${short(id)}`);
        const before = backs.get(key);
        skins.remove(id, its).then(({ rev }) => { says(`removed ${short(its)}: ${rev}`); if (rev !== undefined) { if (backs.get(key) === before) out.add(key); goneSkins.push([id, its, rev]); seen.deleted++; } });
      },
      restoreSkin() {
        const it = chance(0.4) ? one([...goneSkins, null]) : null, back = ({ refused }) => { if (!refused) seen.back++; };
        if (it) { asksBack(it[0], it[1]); skins.restore(...it).then(back); return; }
        drafts.deleted().then(({ rows }) => { const row = one([...rows.filter(({ isInDrawing }) => isInDrawing), null]); if (row && !window.closed) { asksBack(row.for, row.id); drafts.restoreDeleted(row).then(back); } });
      },
      rename() { const id = any(); if (id && made.drawing(id)) made.change(id, { name: one(['Moss', 'Fern']) }); },
      remove() { const id = any(); if (id && made.drawing(id)) puts(id, drafts.remove(id)).then(({ rev }) => { if (rev !== undefined) goneOnes.push([id, rev]); }); },
      restore() { const it = one([...goneOnes, null]); if (it) drafts.restore(...it); },
      discard() { const id = one([...drafts.all().map(({ id: its }) => its), null]); if (id) { if (has?.id === id) has = null; discarded.push(id); puts(id, drafts.discard(id)); } },
      undoDiscard() { const id = one([...discarded, null]); if (id) drafts.undoDiscard(id); },
      flush() { drafts.flush(); },
    };
    return does;
  }
  // Every other sequence is about the first use of a drawing, with skins that are colored in both windows from the moment they can be.
  const isAboutFirst = seed % 2 === 1, FIRST = ['stroke', 'stroke', 'flush', 'use', 'use', 'use', 'openSkin', 'openSkin', 'tint', 'useSkin', 'useSkin', 'useSkin', 'useSkin', 'removeSkin', 'restoreSkin'];
  const DOES = isAboutFirst ? FIRST : ['open', 'open', 'open', 'fresh', 'stroke', 'stroke', 'stroke', 'stroke', 'use', 'use', 'use', 'openSkin', 'openSkin', 'openSkin', 'tint', 'tint', 'tint', 'useSkin', 'useSkin', 'useSkin', 'renameSkin', 'removeSkin', 'removeSkin', 'removeSkin', 'restoreSkin', 'restoreSkin', 'restoreSkin', 'rename', 'remove', 'restore', 'restore', 'discard', 'undoDiscard', 'flush'];
  const people = new Map(), start = async () => {
    // (A window that opens asks for what was deleted, too, and brings back what was left half done. All that comes by chance as well, but it does come.)
    let window = null, failed = null;
    opening = true;
    w.open().then(one => { window = one; }, error => { failed = error; });
    for (let i = 0; !window && !failed; i++) {
      assert.ok(i < 1000, 'a window never opens');
      if (waiting.length) next(); else mock.timers.tick(100);
      await settle(4);
      await check();
    }
    opening = false;
    if (failed) throw failed;
    people.set(window, sit(window));
    return window;
  };
  const calmDown = async () => { for (let i = 0; i < 25; i++) { while (waiting.length) { next(); await settle(3); await check(); } mock.timers.tick(5000); await settle(4); await check(); } };
  const { error } = console;
  console.error = () => {};                                    // (what fails is said there)
  try {
    calm = true;
    await put(await start(), withTinted(PLAIN, [skinId(1), mark(null)], [skinId(2), mark(null)]), { isNew: isAboutFirst || chance(0.3) });
    await calmDown();
    calm = false;
    before = disk();
    for (const n of parent.keys()) confirmed.add(n);           // (the skins it has at the start)
    for (let step = 0; step < (isAboutFirst ? STEPS / 2 : STEPS); step++) {
      const luck = random();
      if (waiting.length && luck < 0.66) { trail.push('next'); next(); } else if (luck < 0.7) { trail.push('time'); mock.timers.tick(one([100, 800, 5000])); }
      else if (luck < 0.708 && w.windows.length) { trail.push('close'); one(w.windows).close(); }
      else if (luck < 0.711) { trail.push('the end'); for (const window of [...w.windows]) window.close(); w.app?.restart(); }
      else if (w.windows.length < 2 && (luck < 0.75 || !w.windows.length)) { trail.push('start'); await start(); } else {
        const window = one(w.windows), does = one(DOES);
        trail.push(`${w.windows.indexOf(window)} ${does}`);
        people.get(window)[does]();
      }
      await settle(4);
      await check();
    }
    // Nothing fails any more: everything a window still has gets to the disk.
    calm = true;
    await calmDown();
    await check();
    for (const window of w.windows) if (!deaf.has(window)) assert.deepEqual(window.drafts.unsent(), []);
    // After another start nothing lies there half done, and each companion that was deleted comes back. Then every skin that was deleted is
    // listed or in its companion, and each comes back.
    // (Two starts: each window of the app's stand-in brings back what was left half done before anybody here listens to it.)
    const startAgain = async () => {
      for (const one of [...w.windows]) one.close();
      w.app?.restart();
      const window = await start();
      await calmDown();
      await check();
      return window;
    };
    await startAgain();
    const window = await startAgain();
    const { drafts, made, skins } = window;
    assert.deepEqual([[...w.made().values()].filter(isTaken), made.problems()], [[], []]);
    assert.equal(drafts.all({ every: true }).length, [...w.drafts().values()].filter(text => readDraft(text).kind !== 'skin').length, 'an unfinished drawing is hidden');
    const gone = new Set();
    for (const row of (await drafts.deleted()).rows) {
      if (row.kind || row.rev === null || gone.has(row.id)) continue;
      gone.add(row.id);
      const back = drafts.restoreDeleted(row);
      await calmDown();
      assert.equal((await back).refused?.code, undefined, 'it comes back');
    }
    await check();
    const { rows } = await drafts.deleted(), taken = rows.filter(({ isInDrawing }) => isInDrawing);
    for (const [id, its] of goneSkins) if (drafts.holding(id)) assert.ok(drafts.holding(id).skins.some(one => one.id === its) || taken.some(row => row.for === id && row.id === its), `the deleted skin ${its.slice(-3)} of ${id.slice(-3)} is nowhere`);
    for (const row of taken) {
      if (!drafts.holding(row.for) || drafts.holding(row.for).skins.some(({ id }) => id === row.id)) continue;   // (of two of the same skin the other one is back)
      out.delete(`${row.for} ${row.id}`);
      const back = drafts.restoreDeleted(row);
      await calmDown();
      const { refused } = await back;
      assert.equal(refused?.code, undefined, 'it comes back');
      assert.equal(shade(drafts.holding(row.for).skins.find(({ id }) => id === row.id)), shade(row.source.skin));
      await check();
    }
    // Somebody discards what is unfinished, and looks through the list: whatever was confirmed is in a companion or has a row there. (An older
    // one of an unfinished drawing isn't listed as long as that is there. One that says nothing new can come back with its companion. Nobody sees
    // it, and it goes with the next start.)
    for (let n = 0; drafts.unfinished().length; n++) {
      assert.ok(n < 50, 'it stays in the list');
      const [{ kind, for: owner, id }] = drafts.unfinished(), gone = kind === 'companion' ? drafts.discard(id) : skins.discard(owner, id);
      await calmDown();
      assert.equal((await gone).refused?.code, undefined, 'it can be discarded');
    }
    const last = await startAgain();
    // (A skin that was deleted twice is in the list as it was each time, but not while one of them is back. So they delete that one again.)
    for (const { for: owner, skin: { id } } of (await w.gone()).made.filter(isTaken).map(text => readTaken(text))) {
      if (!last.drafts.holding(owner)?.skins.some(one => one.id === id)) continue;
      const again = last.skins.remove(owner, id);
      await calmDown();
      assert.equal((await again).refused?.code, undefined, 'it can be deleted again');
      await check();
    }
    const found = [...putAway, ...[...w.made().values()].flatMap(text => numbersIn('made', text)), ...(await last.drafts.deleted()).rows.flatMap(inRow)];
    for (const n of confirmed) assert.ok(found.some(it => isOn(it, n)), `${n} was kept, and nobody finds it`);
  } catch (e) {
    throw new Error(`sequence ${seed} (SKIN_START=${seed} SKIN_RUNS=1, ${host}): ${e.message}\nafter ${trail.slice(-(Number(process.env.SKIN_TRAIL) || 60)).join(', ')}
painted on: ${[...parent].map(([n, on]) => `${n}<${on}`).join(' ')}`, { cause: e });
  } finally {
    console.error = error;
    for (const window of [...w.windows]) window.close();
    waiting.length = 0;
  }
  return seen;
}
for (const host of ['preview', 'app']) test(`${RUNS} sequences by chance, from number ${START}: nothing somebody colored is lost or written over, in the drawing and in its skins (${host})`, { timeout: 540000 }, async () => {
  const all = {};
  for (let seed = START; seed < START + RUNS; seed++) for (const [what, n] of Object.entries(await byChance(seed, host))) all[what] = (all[what] ?? 0) + n;
  if (RUNS >= 60) assert.ok(all.kept > RUNS * 3 && ['used', 'skins'].every(what => all[what] > RUNS / 3) && all.deleted > RUNS / 4 && all.back > RUNS / 30 && all.first > RUNS / 20, JSON.stringify(all));   // (it does what it says. A Delete is refused, too, when what waits can't be kept)
  if (process.env.SKIN_SAY) console.log(host, JSON.stringify(all));
});
