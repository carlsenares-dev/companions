// What somebody makes, an animation of a companion they drew, one of ours, a skin or a hat, while its editor is open: it gets another id (it goes on as one of
// its own, because of something done elsewhere) just while a step, “Use it” or a discard is on its way. What has to hold:
//   - somebody can go on in that editor, and what is on the screen is kept, once
//   - what is in the companion isn't unfinished as well, and what somebody undid isn't unfinished at all
//   - one press of “Use it” makes one of it
//
// An editor says which one it means by the visit `open` gave it, as the menu does; every fifth case says it by the id.
//
//   node --test tools/open-editors-outside.test.mjs         (EVERY=1: all of them; without it, each seventh one)
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { quietly } from './lib/skin-hosts.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import { animate, done, HOP, HOSTS, ID, listIn, numberOf, settle, sourceOf, start, starIn, unfinishedAnimations, until } from './lib/actions-outside.mjs';
import { edit, KINDS } from './lib/open-editors.mjs';

mock.timers.enable({ apis: ['setTimeout'] });
const fail = async code => { throw Object.assign(new Error(code), { code }); };
const later = async () => { for (let i = 0; i < 3; i++) { await settle(); mock.timers.tick(6000); } await settle(); };
const twice = all => all.filter((n, i) => all.indexOf(n) !== i);
function each(title, run) {
  for (const kind of HOSTS) test(`${title} (${kind})`, () => quietly(async () => {
    const wrong = [];
    let i = 0, byId = false;
    const make = async () => { const its = await start(kind); its.w.byId = byId = ++i % 5 === 0; return its; };
    for (const name of Object.keys(KINDS)) await run(name, make, (what, is) => { if (is) wrong.push(`${name}${byId ? ', by its id' : ''}, ${what}: ${is}`); });
    assert.deepEqual(wrong, []);
  }));
}
// One in use (isKept) or only begun, and unfinished; both windows have it open.
async function shared(name, make, isKept) {
  const { w, one } = await make(), two = await w.open(), a = await edit(name, w, one);
  await a.stepped();
  if (isKept) { assert.equal((await until(a.use())).became, 'kept'); await a.stepped(); }
  const b = await edit(name, w, two, a.id);
  return { w, one, two, a, b, inIt: () => KINDS[name].inIt(w), left: () => KINDS[name].left(w) };
}

each('Two windows go on with the same unfinished one, and in the second everything is undone again: only the other one’s is left', async (name, make, says) => {
  for (const isKept of [false, true]) for (const steps of [1, 2]) for (const isRestarted of [false, true]) {
    const { w, a, b, left } = await shared(name, make, isKept);
    await a.stepped();
    for (let i = 0; i < steps; i++) { const answer = await b.stepped(); assert.equal(answer.refused, undefined, `${name}: ${answer.refused?.text}`); }
    await until(b.back()); await later();
    b.window.close();
    if (isRestarted) await w.restart();
    // (The editor of a hat that isn't in use yet hands over what its screen shows then, the hat as it was when it was opened: that one is there on its own.)
    const should = name === 'a hat' && !isKept ? [a.n, a.mine[0]] : [a.n];
    says(`${isKept ? 'in use' : 'only begun'}, ${steps} of its own${isRestarted ? ', after a start' : ''}`, JSON.stringify(left()) !== JSON.stringify(should) && `unfinished are ${left()}, and it should be ${should}`);
    done(w);
  }
});

// Two windows have it open, and one draws. In the other, where nothing has been drawn yet, something else happens on the page before the next stroke, and
// nothing of that is about another id. What is on each screen is there after that, once.
each('Two windows have the same unfinished one open, one draws, and in the other it’s called something else or opened again before the first stroke there', async (name, make, says) => {
  const ways = {
    'it’s called something else': async ({ b, api, whose, two }) => { await until(api.rename(whose, b.id, 'Other', whose === ID ? listIn(two) : undefined)); await b.stepped(); return [b]; },
    'it’s opened again': async ({ w, b, two }) => { const c = await edit(name, w, two, b.id); return [c]; },
    'it’s opened again, and drawn on': async ({ w, b, two }) => { const c = await edit(name, w, two, b.id); await c.stepped(); return [c]; },
    'it’s opened again, and both editors go on': async ({ w, b, two }) => { const c = await edit(name, w, two, b.id); await b.stepped(); await c.stepped(); await b.stepped(); return [b, c]; },
    'it’s opened again, and both editors go on, the new one first': async ({ w, b, two }) => { const c = await edit(name, w, two, b.id); await c.stepped(); await b.stepped(); await c.stepped(); return [b, c]; },
  };
  for (const isKept of [false, true]) for (const goesOn of [false, true]) for (const [what, does] of Object.entries(ways)) {
    const its = await shared(name, make, isKept), { w, two, a, inIt, left } = its, { call, whose } = KINDS[name];
    await a.stepped();
    const wasBy = a.n, mine = await does({ ...its, api: two[call], whose });
    // (By the id, a page has the one editor: the two there are the same one.)
    if (w.byId && what.includes('both')) { done(w); continue; }
    if (goesOn) { await a.stepped(); for (const it of mine) if (!it.mine.length) await it.stepped(); }
    await later();
    const shows = [...new Set([...mine.map(({ n, began }) => n ?? began), ...(goesOn || !what.startsWith('it’s opened again,') ? [a.n] : [])])];
    for (const isRestarted of [false, true]) {
      if (isRestarted) { (await w.restart())[call]; await later(); }
      const found = [...inIt(), ...left()], text = `${isKept ? 'in use' : 'only begun'}, ${what}${goesOn ? ', and the other window draws once more' : ''}${isRestarted ? ', after a start' : ''}`;
      for (const n of shows) says(text, found.filter(one => one === n).length !== 1 && `${n} is on a screen and there ${found.filter(one => one === n).length} times (in use ${inIt()}, unfinished ${left()}; ${wasBy} was the other window’s)`);
    }
    done(w);
  }
});

// What makes it go on as one of its own, with which press; and what somebody does in that same editor while that is on its way.
const ELSEWHERE = {
  'the other window went on with it': { does: async ({ a }) => { await a.stepped(); }, press: 'keep' },
  'the other window has used it': { does: async ({ a }) => { await a.stepped(); assert.equal((await until(a.use())).became, 'kept'); }, press: 'keep' },
  'the other window has used it, and it’s used here': { does: async ({ a }) => { await a.stepped(); assert.equal((await until(a.use())).became, 'kept'); }, press: 'use' },
  'the other window has discarded it': { does: async ({ a }) => { await until(a.discard()); }, press: 'keep' },
  'the other window has deleted it': { does: async ({ a }) => { assert.equal((await until(a.remove())).refused, undefined); }, press: 'keep', isKept: true },
  'the other window has deleted it, and it’s used here': { does: async ({ a }) => { assert.equal((await until(a.remove())).refused, undefined); }, press: 'use', isKept: true },
};
const MEANWHILE = {
  'nothing': () => [], 'one more step': b => { b.step(); return [b.keep()]; }, 'two more steps': b => { b.step(); const first = b.keep(); b.step(); return [first, b.keep()]; },
  '“Use it”': b => [b.use()], 'one more step and “Use it”': b => { b.step(); return [b.keep(), b.use()]; }, 'a discard': b => [b.discard()], 'it’s deleted on the other page': (b, a) => [a.remove()], 'it’s deleted on this page': b => [b.remove()], 'its window closes': b => { b.window.close(); return []; },
};
// The same with a write that isn't done, or is done without anybody hearing of it: how: "done", "refused", "unheard".
async function whileItChanges(name, make, says, how) {
  let turn = { done: 0, refused: 2, unheard: 4 }[how];
  for (const isKept of [false, true]) for (const [other, { does, press, isKept: needs }] of Object.entries(ELSEWHERE)) for (const [meanwhile, act] of Object.entries(MEANWHILE)) for (let at = 0; at < 4; at++) {
    if (turn++ % (process.env.EVERY ? 1 : 7)) continue;
    if (needs && !isKept) break;
    if (press === 'use' && meanwhile.includes('“Use it”')) break;                       // (the button waits for the press before)
    const its = await shared(name, make, isKept), { w, a, b, inIt, left } = its, what = `${isKept ? 'in use' : 'only begun'}, ${other}, held at write ${at + 1}, meanwhile ${meanwhile}`;
    await does(its);
    let asked = 0, release = null;
    b.window.hook = (go, which) => (/\.(save|remove|restore)$/.test(which) && asked++ === at ? new Promise(done => { release = () => done(how === 'refused' ? fail('write-failed') : how === 'unheard' ? go().then(() => fail('no-answer')) : go()); }) : go());
    b.step();
    const first = b[press](); await settle();
    if (!release) { done(w); break; }
    const more = act(b, a); await settle();
    release(); await later();
    const answers = await Promise.all([first, ...more].map(one => (b.window.closed ? null : until(one)))), refused = answers.filter(answer => answer?.refused).map(({ refused: { text } }) => text);
    const last = b.n, isThere = () => [...inIt(), ...left()].includes(last);
    if (meanwhile === 'it’s deleted on this page' && !isThere()) { await b.putBack(answers[1]); await later(); }   // (it was this very one: then it can come back)
    const found = [...inIt(), ...left()];
    if (how === 'done') {
    if (refused.length && !/discard|deleted/.test(meanwhile)) says(what, `refused: ${refused}`);
    if (meanwhile !== 'a discard') says(what, found.filter(n => n === last).length !== 1 && `${last} is on the screen and there ${found.filter(n => n === last).length} times (in use ${inIt()}, unfinished ${left()})`);
    else says(what, left().includes(last) && 'it was discarded, and is still unfinished');
    }
    says(what, !found.includes(a.n) && !/discarded|deleted/.test(other + meanwhile) && `${a.n} of the other window is gone`);
    if (how === 'unheard') {
      // (What was written and never heard of can't be known here. So a state from before can be left over, to be discarded or deleted by a person. What is
      // on the screen has to be there, also after a start, and not in use and unfinished at once.)
      if (!/discard|deleted/.test(meanwhile)) says(what, !found.includes(last) && `${last} is on the screen and gone (in use ${inIt()}, unfinished ${left()})`);
      if (!b.window.closed) {
        await b.stepped();
        let used = await until(b.use()); if (used?.refused) used = await until(b.use());
        await later();
        says(what, used?.refused && `going on, twice: ${used.refused.text}`);
        says(what, inIt().filter(n => n === b.n).length !== 1 && `going on, ${b.n} is in use ${inIt().filter(n => n === b.n).length} times, unfinished ${left()}`);
      }
      (await w.restart())[KINDS[name].call]; await later();
    } else if (!b.window.closed) {
      const step = await b.stepped(), used = await until(b.use()); await later();
      says(what, (step?.refused || used?.refused) && `going on: ${step?.refused?.text ?? used?.refused?.text}`);
      const [now, open] = [inIt(), left()];
      // (Refused, and discarded by a press while it was already in use: then what is drawn after that is one of its own.)
      says(what, !(step?.refused || used?.refused) && now.filter(n => n === b.n).length !== 1 && `going on, ${b.n} is in use ${now.filter(n => n === b.n).length} times`);
      says(what, !(how === 'refused' && meanwhile === 'a discard') && now.filter(n => b.mine.includes(n)).length > 1 && `there are ${now.filter(n => b.mine.includes(n))} in use of one`);
      says(what, open.some(n => b.mine.includes(n)) && `${open.filter(n => b.mine.includes(n))} is still unfinished`);
    }
    // (Its window closed before it could take away what is in use by now: the next start does.)
    if (how === 'refused' && b.window.closed) { (await w.restart())[KINDS[name].call]; await later(); }
    says(what, twice([...inIt(), ...left()]).filter(n => n > 99).length > 0 && `there twice: ${twice([...inIt(), ...left()])}`);
    done(w);
  }
}
each('It gets another id while a step or “Use it” is on its way: what is on the screen is there, once, and somebody can go on', (name, make, says) => whileItChanges(name, make, says, 'done'));
each('That write is refused: the next step and “Use it” put it right', (name, make, says) => whileItChanges(name, make, says, 'refused'));
each('That write is done and nobody hears of it: the next step and “Use it” put it right', (name, make, says) => whileItChanges(name, make, says, 'unheard'));

// It went on as one of its own, and on the same page somebody does something with the one it came from, by the id that one still has; or goes there, draws
// on that one, and comes back. The editor and what was drawn in it are about the new one alone by then. (If this breaks: the next stroke is written over
// the old one, and what the other window drew in it is gone. A page closes the editor before a name can be changed, so nobody gets there by hand.)
const WITH_THE_OLD = {
  'is discarded': (api, whose, id) => api.discard(whose, id), 'is deleted': (api, whose, id, list) => api.remove(whose, id, list), 'is called something else': (api, whose, id, list) => api.rename(whose, id, 'Other', list),
  'is deleted, and that is undone': async (api, whose, id, list) => { const { undo, rev } = await until(api.remove(whose, id, list)); return whose === ID ? api.restore(whose, undo) : api.restore(whose, id, rev); },
  'is discarded, and that is undone': async (api, whose, id) => { const { rev } = await until(api.discard(whose, id)); return api.undoDiscard(whose, id, rev); },
};
// times: how often it went on as one of its own. of: which of the ones it came from.
each('It has another id, and something happens to the one it came from: that is only about that one', async (name, make, says) => {
  let turn = Object.keys(KINDS).indexOf(name);                              // (each kind begins somewhere else)
  for (const isKept of [false, true]) for (const press of ['keep', 'use']) for (const [times, of] of [[1, 0], [2, 0], [2, 1]]) for (const [what, does] of [...Object.entries(WITH_THE_OLD), ['is opened and drawn on', null], ['is opened, drawn on and used', null]]) for (const isHeld of [false, true]) {
    if (!process.env.EVERY && turn++ % 6 && !(what === 'is called something else' && times === 1 && !isHeld)) continue;
    const { w, one, a, b, inIt, left } = await shared(name, make, isKept), { call, whose } = KINDS[name], cameFrom = [b.id], theirs = [];
    const text = `${isKept ? 'in use' : 'only begun'}, ${times === 1 ? '' : `apart twice, the ${of ? 'second' : 'first'}, `}by ${press}, the old one ${what}${isHeld ? ' while a stroke is on its way' : ''}`;
    for (let i = 0, at = a; i < times; i++) {
      if (i) at = await edit(name, w, one, b.id);
      await at.stepped(); theirs.push(at.n);
      if (press === 'use') await until(at.use());
      b.step(); await until(b[press]()); await later();
      if (i < times - 1) { cameFrom.push(b.id); if (press === 'use') await b.stepped(); }
    }
    if (cameFrom.includes(b.id) || new Set(cameFrom).size < times) { says(text, 'it kept its id'); done(w); continue; }
    const old = cameFrom[of], hasOld = () => [...inIt(), ...left()].includes(theirs[of]), wasThere = hasOld(), goesOn = !/^is (discarded|deleted)$/.test(what) && does;
    let release = null, other = null, answer = {}, last = b.n;
    if (isHeld) { b.window.hook = (go, which) => (which === 'drafts.save' && !release ? new Promise(done => { release = () => done(go()); }) : go()); b.step(); b.keep(); last = b.n; for (let i = 0; i < 5 && !release; i++) { await settle(); mock.timers.tick(300); } assert.ok(release, text); }
    if (does) { const asked = does(b.window[call], whose, old, whose === ID ? listIn(b.window) : undefined); await settle(); release?.(); answer = await until(asked); }
    else { other = await edit(name, w, b.window, old); await settle(); release?.(); answer = await other.stepped(); if (what.endsWith('used')) answer = await until(other.use()); }
    await later();
    const seen = [...inIt(), ...left()], many = (list, n) => list.filter(one => one === n).length;
    says(text, many(seen, last) !== 1 && `${last} is on the screen and there ${many(seen, last)} times (in use ${inIt()}, unfinished ${left()})`);
    says(text, other && many(seen, other.n) !== 1 && `${other.n} is on the other screen and there ${many(seen, other.n)} times`);
    b.window.hook = null;
    const on = does ? b : await edit(name, w, b.window, b.id);               // (a page has one editor: coming back opens it again)
    await on.stepped(); const used = await until(on.use()); await later();
    says(text, used?.refused && `going on: ${used.refused.text}`);
    says(text, many(inIt(), on.n) !== 1 && `going on, ${on.n} is in use ${many(inIt(), on.n)} times (answer to the page: ${answer?.refused?.text ?? 'done'})`);
    says(text, wasThere && goesOn && !hasOld() && `${theirs[of]}, which the other window drew, is gone`);
    says(text, left().some(n => [...b.mine, ...on.mine].includes(n)) && `${left().filter(n => [...b.mine, ...on.mine].includes(n))} is still unfinished`);
    says(text, other && ![...inIt(), ...left()].includes(other.n) && `${other.n} of the other editor is gone`);
    done(w);
  }
});

// Two windows have the same unfinished animation open. In one it’s used. In the other somebody draws something else and presses “Use it”, too: that goes
// on as one of its own. The companion is written, but the app is gone just then, or it’s told that it wasn’t written. What was drawn a moment
// later is unfinished then. (If this breaks: each “Use it” of it is refused from then on, also after a start, until somebody deletes or renames the one
// that was written.)
for (const kind of HOSTS) for (const [name, isGone] of [['the app is gone', true], ['it’s told that it wasn’t', false]]) test(`“Use it” made one of its own, that was written, and ${name}: what was drawn after it can be used (${kind})`, () => quietly(async () => {
  const { w, one } = await start(kind), two = await w.open(), a = await animate(one, { of: HOP, w });
  await a.keeps();
  const b = await animate(two, { of: HOP, w });
  await a.keeps(); await a.uses();
  let isAsked = false;
  two.hook = async (go, what) => {
    if (what !== 'made.save' || isAsked) return go();
    isAsked = true;
    await go();
    return isGone ? new Promise(() => {}) : fail('write-failed');
  };
  b.step();
  const used = b.use(); await settle();
  b.step();
  if (!isGone) { assert.ok((await until(used)).refused); await until(b.keep()); } else { b.keep(); await later(); }
  const window = await w.restart(), [left] = unfinishedAnimations(w);
  assert.equal(left?.number, b.n, 'what was drawn last is unfinished');
  const next = await animate(window, { of: left.of, w }), answers = [];
  for (let i = 0; i < 3; i++) answers.push((await until(next.use())).refused?.text);
  assert.ok(answers.includes(undefined), answers[0]);
  done(w);
}));
