// What the settings window's page (app/closing.js) answers and says when the window is closed or the app is to quit, in the orders in
// which a person or a slow disk can bring them. The clock is a pretend one, and the app in here goes by the README's rules.
//   node --test desktop/tests/closing-outside.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { createClosing } from '../app/closing.js';
import { randomFrom } from '../../preview/gallery/random.js';
import { t } from '../../ui/strings.js';

const TO_CLOSE = 700, TO_QUIT = 1500;       // ms: how long the app lets its page take (panel.rs)
const NOT_YET = t('closing.notYet'), SAVED = t('closing.saved'), CLOSE_AGAIN = ` ${t('closing.again')}`, QUIT_AGAIN = ` ${t('closing.quitAgain')}`;
const FULL = 'The disk is full.';
const later = () => { let end; const promise = new Promise(resolve => { end = resolve; }); return { promise, end }; };

// Every timer and performance.now() of this test go by a clock that moves only with go().
const passed = async () => { for (let i = 0; i < 4; i++) await new Promise(setImmediate); };
function pretendClock(test) {
  const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout }, waiting = new Map();
  let now = 10_000, last = 0;
  globalThis.setTimeout = (run, ms = 0, ...rest) => { waiting.set(++last, { at: now + Math.max(0, ms), run: () => run(...rest) }); return last; };
  globalThis.clearTimeout = id => { waiting.delete(id); };
  performance.now = () => now;
  test.after(() => { Object.assign(globalThis, real); delete performance.now; });
  return {
    get now() { return now; },
    async go(ms) {
      const until = now + ms;
      await passed();
      for (;;) {
        const [id, next] = [...waiting].filter(([, one]) => one.at <= until).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0] ?? [];
        if (!next) break;
        waiting.delete(id);
        now = next.at;
        next.run();
        await passed();
      }
      now = until;
    },
  };
}

// held: what the app says to the answer for a ticket, 'closing' or 'quit', or a promise of it. isOn: what isn't saved as far as the page knows.
function setUp(test, { held = {}, settled = async () => {} } = {}) {
  const clock = pretendClock(test), answers = [], said = [], page = { left: [], typed: false, lost: null, locked: false, finished: 0 };
  const start = clock.now;
  const closing = createClosing({ settled, notSaved: () => page.left, text: t, say: words => said.push(words),
    menu: { finish: async () => { page.finished++; return page.lost; }, unsaved: () => page.typed, lock: on => { page.locked = on; } },
    answer: ({ ticket, stay }) => { answers.push([ticket, stay ? 'stay' : 'close', clock.now - start]); return Promise.resolve(stay ? held[ticket] ?? null : null); } });
  return { page, clock, answers, said, closing, words: () => said.filter(Boolean), without: () => answers.map(([ticket, what]) => `${what} ${ticket}`) };
}

// ---------- one question ----------

test('with nothing unsaved the page lets the app quit at once and says nothing', async context => {
  const { closing, clock, answers, words, page } = setUp(context);
  closing.close(1, TO_QUIT);
  await clock.go(5);
  assert.deepEqual([answers, words(), page.finished], [[[1, 'close', 0]], [], 1]);
});

test('something slow that arrives in time holds no Quit; closing waits less long for it', async context => {
  const { closing, clock, answers, words, page } = setUp(context, { held: { 2: 'closing' } });
  const save = later();
  closing.track('Alex', save.promise);
  closing.close(1, TO_QUIT);
  await clock.go(1400);
  assert.deepEqual([answers, words(), page.locked], [[], [], true]);
  save.end({ id: 'a' });
  await clock.go(5);
  assert.deepEqual([answers, words()], [[[1, 'close', 1400]], []]);
  closing.track('Alex', later().promise);
  closing.close(2, TO_CLOSE);
  await clock.go(TO_CLOSE + 5);
  assert.deepEqual([answers.at(-1).slice(0, 2), words()], [[2, 'stay'], [`Alex: ${NOT_YET}${CLOSE_AGAIN}`]]);
  assert.ok(answers.at(-1)[2] <= 1405 + TO_CLOSE + 5);
});

test('something slow that arrives after the hold: the page says once that everything is saved now, and the app hears it once', async context => {
  for (const [what, wait, first, last] of [['quit', TO_QUIT, QUIT_AGAIN, SAVED], ['closing', TO_CLOSE, CLOSE_AGAIN, null]]) {
    await context.test(what, async context => {
      const { closing, clock, without, said, words, page } = setUp(context, { held: { 1: what } }), save = later();
      closing.track('Alex', save.promise);
      closing.close(1, wait);
      await clock.go(wait + 10);
      assert.deepEqual([without(), words(), page.locked], [['stay 1'], [`Alex: ${NOT_YET}${first}`], false]);
      await clock.go(400);
      save.end({ id: 'a' });
      await clock.go(1000);
      assert.deepEqual([without(), said.at(-1)], [['stay 1', 'close 1'], last]);
      const count = said.length;
      await clock.go(10 * 60_000);
      assert.deepEqual([without(), said.length], [['stay 1', 'close 1'], count], 'and that stays there');
    });
  }
});

test('something that never arrives stays named, and the app never hears that all is saved', async context => {
  const { closing, clock, without, said, words } = setUp(context, { held: { 1: 'quit' } });
  closing.track('Alex', later().promise);
  closing.close(1, TO_QUIT);
  await clock.go(5 * 60_000);
  assert.deepEqual([without(), words().length, said.at(-1)], [['stay 1'], 1, `Alex: ${NOT_YET}${QUIT_AGAIN}`]);
});

test("Quit's words stay Quit's when the page says them anew", async context => {
  const { closing, clock, without, said, page } = setUp(context, { held: { 1: 'quit' } }), one = later(), two = later();
  closing.track('Alex', one.promise);
  closing.track('Nova', two.promise);
  closing.close(1, TO_QUIT);
  await clock.go(TO_QUIT + 10);
  assert.equal(said.at(-1), `Alex: ${NOT_YET} Nova: ${NOT_YET}${QUIT_AGAIN}`);
  one.end({ id: 'a' });
  await clock.go(300);
  assert.ok(said.at(-1).includes(`Nova: ${NOT_YET}`) && said.at(-1).endsWith(QUIT_AGAIN), said.at(-1));
  two.end({ refused: { text: FULL } });
  await clock.go(300);
  assert.equal(said.at(-1), `Nova: ${FULL}${QUIT_AGAIN}`);
  assert.deepEqual([without()[0], page.locked], ['stay 1', false]);
});

test('what the open editor would lose, what was refused and what is still on its way are all named, for Quit as for closing', async context => {
  for (const [what, wait, last] of [['quit', TO_QUIT, QUIT_AGAIN], ['closing', TO_CLOSE, CLOSE_AGAIN]]) {
    await context.test(what, async context => {
      const { closing, clock, without, said, page } = setUp(context, { held: { 1: what } }), save = later();
      page.lost = 'Sunset is lost.';
      page.typed = true;
      page.left = [{ about: 'Waves', why: FULL, of: 'bit 2' }, { why: t('closing.setting') }];
      closing.track('Alex', save.promise);
      closing.track('Nova', Promise.resolve({ refused: { text: 'It is gone.' } }));
      closing.close(1, wait);
      await clock.go(wait + 10);
      assert.equal(without()[0], 'stay 1');
      for (const part of ['Sunset is lost.', `Alex: ${NOT_YET}`, `Waves: ${FULL}`, t('closing.setting')]) assert.ok(said.at(-1).includes(part), `${part} is in: ${said.at(-1)}`);
      assert.ok(said.at(-1).endsWith(last));
    });
  }
});

// ---------- Quit while the window closes ----------

test('Quit before the page has answered for the window that closes: it answers for the Quit, which has all its time', async context => {
  for (const [arrives, answer, says] of [[1000, 'close 2', null], [null, 'stay 2', `Alex: ${NOT_YET}${QUIT_AGAIN}`]]) {
    for (const asked of [0, 300, 690]) {
      await context.test(`asked after ${asked} ms, saved after ${arrives} ms`, async context => {
        const { closing, clock, answers, without, words } = setUp(context, { held: { 2: 'quit' } }), save = later();
        closing.track('Alex', save.promise);
        closing.close(1, TO_CLOSE);
        await clock.go(asked);
        closing.close(2, TO_QUIT);
        await clock.go(1000 - asked);
        assert.deepEqual(without(), [], 'closing had 0.7 seconds, Quit has more');
        if (arrives) save.end({ id: 'a' });
        await clock.go(asked + TO_QUIT + 20 - 1000);
        assert.deepEqual([without(), words()], [[answer], says ? [says] : []]);
        assert.ok(answers[0][2] <= asked + TO_QUIT + 10);
        if (!arrives) assert.ok(answers[0][2] >= asked + TO_QUIT - 10, `${answers[0][2]}`);
      });
    }
  }
});

test("Quit while the answer for the window that closes is on its way: the page answers again, and only Quit's words are left", async context => {
  // What the app says to the first answer: nothing (Quit was there before it), or that the window stays (Quit came right after it).
  for (const first of [null, 'closing']) {
    for (const isRefused of [true, false]) {
      await context.test(`${first} to the first, ${isRefused ? 'something is refused' : 'something is slow'}`, async context => {
        const told = later(), { closing, clock, without, said, words, page } = setUp(context, { held: { 1: told.promise, 2: 'quit' } }), save = later();
        closing.track('Alex', save.promise);
        closing.close(1, TO_CLOSE);
        if (isRefused) save.end({ refused: { text: FULL } });
        await clock.go(TO_CLOSE + 10);
        assert.deepEqual([without(), words()], [['stay 1'], []], 'it says nothing before it knows what was held');
        closing.close(2, TO_QUIT);
        await clock.go(20);
        told.end(first);
        await clock.go(TO_QUIT + 20);
        assert.deepEqual(without().slice(0, 2), ['stay 1', 'stay 2']);
        assert.equal(said.at(-1), `Alex: ${isRefused ? FULL : NOT_YET}${QUIT_AGAIN}`);
        assert.equal(words().length, 1, 'that is all it said');
        assert.equal(page.locked, false);
      });
    }
  }
});

test("Quit right after closing's words names the same again, with its own last sentence", async context => {
  for (const isRefused of [true, false]) {
    await context.test(isRefused ? 'refused' : 'slow', async context => {
      const { closing, clock, without, said } = setUp(context, { held: { 1: 'closing', 2: 'quit' } }), save = later();
      closing.track('Alex', save.promise);
      closing.close(1, TO_CLOSE);
      if (isRefused) save.end({ refused: { text: FULL } });
      await clock.go(TO_CLOSE + 10);
      assert.equal(said.at(-1), `Alex: ${isRefused ? FULL : NOT_YET}${CLOSE_AGAIN}`);
      await clock.go(isRefused ? 200 : 900);
      closing.close(2, TO_QUIT);
      await clock.go(TO_QUIT + 20);
      assert.equal(without().find(answer => answer.endsWith('2')), 'stay 2');
      assert.equal(said.at(-1), `Alex: ${isRefused ? FULL : NOT_YET}${QUIT_AGAIN}`);
    });
  }
});

// ---------- after a Quit that was held ----------

test('after a held Quit the page is asked as before, whether the window closes or the app quits, and old tickets are over', async context => {
  for (const wait of [TO_CLOSE, TO_QUIT]) {
    await context.test(`${wait} ms`, async context => {
      const { closing, clock, answers, without, page } = setUp(context, { held: { 1: 'quit' } }), save = later();
      closing.track('Alex', save.promise);
      closing.close(1, TO_QUIT);
      await clock.go(TO_QUIT + 5000);
      const at = clock.now;
      closing.close(2, wait);
      await clock.go(wait + 20);
      assert.deepEqual([without(), page.finished], [['stay 1', 'stay 2'], 2], 'what was typed since is sent, too');
      assert.ok(answers[1][2] <= at - 10_000 + wait + 10);
      save.end({ id: 'a' });
      await clock.go(1000);
      assert.ok(!without().includes('close 1'), 'the first question is over');
    });
  }
});

test('saved after a held Quit, then new changes: the next Quit names those, and only those', async context => {
  const { closing, clock, without, said, page } = setUp(context, { held: { 1: 'quit', 2: 'quit' } }), save = later();
  closing.track('Alex', save.promise);
  closing.close(1, TO_QUIT);
  await clock.go(TO_QUIT + 100);
  save.end({ id: 'a' });
  await clock.go(1000);
  assert.deepEqual([without(), said.at(-1)], [['stay 1', 'close 1'], SAVED]);
  page.left = [{ about: 'Waves', why: FULL }];
  closing.track('Nova', later().promise);
  await clock.go(3000);
  closing.close(2, TO_QUIT);
  await clock.go(TO_QUIT + 20);
  assert.deepEqual([without().at(-1), said.at(-1)], ['stay 2', `Nova: ${NOT_YET} Waves: ${FULL}${QUIT_AGAIN}`]);
});

test('saved after a held Quit and nothing new: the next Quit goes', async context => {
  const { closing, clock, without, page } = setUp(context, { held: { 1: 'quit', 2: 'quit' } });
  page.left = [{ about: 'Waves', why: FULL }];
  closing.close(1, TO_QUIT);
  await clock.go(TO_QUIT + 100);
  page.left = [];
  await clock.go(1000);
  closing.close(2, TO_QUIT);
  await clock.go(20);
  assert.deepEqual(without(), ['stay 1', 'close 1', 'close 2']);
});

test('a minute later the page names what still is not saved once more', async context => {
  const { closing, clock, without, said, page } = setUp(context, { held: { 1: 'quit', 2: 'quit' } });
  page.left = [{ about: 'Waves', why: FULL }];
  closing.track('Alex', later().promise);
  closing.close(1, TO_QUIT);
  await clock.go(61_500 + TO_QUIT);
  closing.close(2, TO_QUIT);
  await clock.go(TO_QUIT + 20);
  assert.deepEqual([without(), said.at(-1)], [['stay 1', 'stay 2'], `Alex: ${NOT_YET} Waves: ${FULL}${QUIT_AGAIN}`]);
});

// ---------- in any order ----------

// The page against an app that goes by the rules, with changes that arrive late or are refused. What is checked: the page answers in time,
// never says that all is saved while something isn't, and after a Quit that was held it names everything, with how to quit anyway.
test('in any order the page lets the app quit only when everything is saved, or was said', async context => {
  const SEED = 0x542, random = randomFrom(SEED), roll = (from, to) => from + Math.floor(random() * (to - from));
  const clock = pretendClock(context), seen = { held: 0, closing: 0, second: 0, late: 0 };
  for (let round = 0; round < 300; round++) {
    const log = [], left = new Map(), under = new Set();
    let words = null, question = null, said = null, isGone = false, tickets = 0, things = 0;
    const note = text => log.push(`${clock.now} ms: ${text}`), check = (is, what) => assert.ok(is, `round ${round}: ${what}\n${log.join('\n')}`);
    const closing = createClosing({ settled: async () => {}, notSaved: () => [...left].map(([about, why]) => ({ about, why, of: about })), text: t,
      say(now) {
        words = now;
        if (now === null || !said?.names) return;
        for (const name of said.names) check(now.includes(name), `${name} isn't in: ${now}`);
        said.names = null;
      },
      menu: { finish: async () => null, unsaved: () => false, lock() {} },
      async answer({ ticket, stay }) {
        note(`answered ${ticket}, stay: ${stay}`);
        const isSaved = !left.size && !under.size;
        if (!stay) check(isSaved, `${[...left.keys(), ...under]} isn't saved`);
        if (question?.ticket !== ticket) {
          if (!stay && said?.ticket === ticket) { if (said.isQuit) seen.late++; said = null; }
          return null;
        }
        const { isQuit, holds } = question;
        check(clock.now - question.at <= (isQuit ? TO_QUIT : TO_CLOSE) + 20, 'the page took too long');
        question = null;
        if (!stay || !holds) { isGone = true; if (stay) seen.second++; return null; }
        said = { ticket, at: clock.now, isQuit, names: [...left.keys(), ...under] };
        seen[isQuit ? 'held' : 'closing']++;
        return isQuit ? 'quit' : 'closing';
      } });
    for (let step = 0; step < 30 && !isGone; step++) {
      const dice = random();
      if (dice < 0.3) {
        const name = `T${++things}.`, save = later(), isRefused = random() < 0.4;
        under.add(name);
        note(`${name} is under way`);
        closing.track(name, save.promise, name);
        setTimeout(() => { note(`${name} is ${isRefused ? 'refused' : 'saved'}`); under.delete(name); if (isRefused) left.set(name, FULL); save.end(isRefused ? { refused: { text: FULL } } : { id: name }); }, roll(50, 4000));
      } else if (dice < 0.45) {
        left.clear();
        note('what was refused is saved after all');
      } else if (dice < 0.75) {
        const isQuit = random() < 0.6, now = clock.now;
        const isSame = isQuit && ((question?.isQuit && now - question.at < 1000) || (!question && said?.isQuit && now - said.at < 1000));
        if (isSame || (question && !isQuit)) continue;
        if (question?.isQuit) { isGone = true; continue; }
        const holds = !said || (isQuit && (now - said.at >= 60_000 || (!said.isQuit && now - said.at < 1000)));
        question = { ticket: ++tickets, at: now, isQuit, holds };
        note(`${isQuit ? 'Quit' : 'closed'}, ticket ${tickets}, can be held: ${holds}`);
        closing.close(tickets, isQuit ? TO_QUIT : TO_CLOSE);
      } else await clock.go(random() < 0.1 ? 61_000 : roll(20, 2500));
      await passed();
      if (isGone || question || !said) continue;
      const last = said.isQuit ? QUIT_AGAIN : CLOSE_AGAIN;
      check(!said.names, 'it says what is not saved');
      check(words === null || words === SAVED || words.endsWith(last), `the last sentence of: ${words}`);
    }
    // Whatever is still under way comes to its end, and the page has nothing to look for any more.
    await clock.go(4000);
    left.clear();
    await clock.go(1000);
  }
  assert.ok(Object.values(seen).every(times => times >= 10), `every kind was there often enough: ${JSON.stringify(seen)}`);
});
