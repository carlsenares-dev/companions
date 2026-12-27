// Show me for the ways to travel, on desktops like a real one: the real engine and runtime in
// headless Chrome with a disposable profile, on a clock of their own (showme-page.js). No windows of
// this computer are touched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serve, launchBrowser, openTarget } from '../../web/test/harness.mjs';

const LEAST = 18;   // how far it goes at least to be seen, in its own pixels (showme.js: 20)

test('Show me: every way to travel, on any desktop', { timeout: 600000 }, async t => {
  const server = await serve({ csp: "default-src 'self' 'unsafe-inline'" });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await openTarget(browser.cdp);
  // Runs fn(P, ...args) in the page, P being showme-page.js.
  async function inPage(fn, ...args) {
    const { result, exceptionDetails: e } = await page.send('Runtime.evaluate', { awaitPromise: true, returnByValue: true,
      expression: `import('/desktop/tests/showme-page.js').then(P => (${fn})(P, ...${JSON.stringify(args)}))` });
    if (e) throw new Error(e.exception?.description || e.text);
    return result.value;
  }
  const loaded = new Promise(resolve => { const off = page.on(method => { if (method === 'Page.loadEventFired') { off(); resolve(); } }); });
  await page.send('Page.enable');
  await page.send('Page.navigate', { url: server.base + '/companions/index.json' });
  await loaded;

  // One Show me on a fresh desktop: what it looked like from outside.
  const showOn = (name, id, key, setup = {}) => inPage(async (P, name, id, key, setup) => {
    const d = await P.open(name, [id, ...(setup.others ?? [])], setup);
    try { return await P.show(d, id, key); } finally { await d.close(); }
  }, name, id, key, setup);
  const travelled = (r, what) => {
    assert.deepEqual(r.played, { played: true, reason: null }, `${what}: played`);
    assert.ok(r.far >= LEAST, `${what}: goes far enough to be seen (${r.far} of its pixels)`);
    assert.ok(r.rests && !r.endsOff, `${what}: rests on something on the screen at the end`);
    assert.ok(r.kept, `${what}: its settings are as they were`);
  };
  const ways = await inPage(P => P.generalWays()), names = await inPage(P => Object.keys(P.DESKTOPS));
  assert.ok(ways.length >= 4 && names.length >= 6);

  for (const name of names) {
    await t.test(`every general way: ${name}`, async () => {
      for (const { way, id } of ways) for (const n of [1, 2]) {
        const r = await showOn(name, id, way, { n, at: n === 1 ? 0.5 : 0.12 }), what = `${name}, ${id}, ${way}, ${n}`;
        travelled(r, what);
        assert.ok(r.used.includes(way), `${what}: goes that way, not ${r.used.join(' and ') || 'just on foot'}`);
        assert.equal(r.off, 0, `${what}: stays on the screen all the way`);
      }
    });
  }

  await t.test('from a window, at every size, among others, asleep and at Still', async () => {
    const own = (await inPage(P => P.ownWays())).map(w => w.id);
    for (const { way, id } of ways) {
      const setups = {
        'on a window': ['windows and icons', { on: 'win:b:top' }],
        'the smallest': ['a maximized window', { options: { size: 3 }, settings: { [id]: { size: -2 } } }],
        'the biggest': ['a maximized window', { options: { size: 8 }, settings: { [id]: { size: 2 } } }],
        'at Still': ['only the floor', { settings: { [id]: { activity: 'still' } } }],
        'one of four': ['a narrow floor', { others: ways.map(w => w.id).concat(own).filter((o, i, all) => o !== id && all.indexOf(o) === i).slice(0, 3) }],
      };
      for (const [how, [name, setup]] of Object.entries(setups)) {
        const r = await showOn(name, id, way, setup), what = `${way}, ${id}, ${how}`;
        travelled(r, what);
        assert.ok(r.used.includes(way), `${what}: goes that way, not ${r.used.join(' and ') || 'just on foot'}`);
      }
    }
  });

  await t.test('a sleeping one wakes up for it', async () => {
    const r = await inPage(async (P, { way, id }) => {
      const d = await P.open('a maximized window', [id]);
      try {
        const me = d.runtime.inspect.all[id];
        d.runtime.showMe.run(id, 'nap');
        for (let i = 0; i < 400 && !me.sleeping; i++) await d.pump(1);
        const slept = me.sleeping;
        return { slept, ...await P.show(d, id, way), awake: !me.sleeping };
      } finally { await d.close(); }
    }, ways[0]);
    assert.ok(r.slept && r.awake);
    travelled(r, 'asleep');
  });

  await t.test('one on its way elsewhere turns to it', async () => {
    for (const { way, id } of ways) {
      const r = await inPage(async (P, way, id) => {
        const d = await P.open('a maximized window', [id], { at: 0.3 });
        try {
          const me = d.runtime.inspect.all[id];
          d.runtime.showMe.run(id, 'far');
          for (let i = 0; i < 400 && !me.moving; i++) await d.pump(1);
          await d.pump(15);
          return { busy: !me.idle, ...await P.show(d, id, way) };
        } finally { await d.close(); }
      }, way, id);
      assert.ok(r.busy, `${way}, ${id}: was on its way`);
      travelled(r, `${way}, ${id}, on its way elsewhere`);
      assert.ok(r.used.includes(way), `${way}, ${id}: goes that way`);
    }
  });

  // Its own way itself, not another one it turns into where it can't go that way (a climber without a
  // wall): what it was asked for, whether it handed the trip on, and what was drawn on the way.
  await t.test("every companion's own ways, or no place for it", async () => {
    const own = await inPage(P => P.ownWays()), noPlace = [];
    let tooShort = 0;
    const real = (r, what) => {
      travelled(r, what);
      assert.ok(r.own > 0 && !r.handed.length, `${what}: goes its own way, not ${r.handed.join(' and ') || 'another'}`);
    };
    const none = (r, what) => {
      assert.deepEqual(r.played, { played: false, reason: 'room' }, what);
      assert.ok(r.own === 0 && r.far < 1 && r.rests && r.kept, `${what}: stays where it is`);
    };
    for (const { way, id } of own) {
      const floor = await showOn('only the floor', id, way), wall = await showOn('a window down to the floor', id, way);
      // With a window's side to go up there is a place for every one of them.
      real(wall, `a window down to the floor, ${id}, ${way}`);
      if (floor.played.played) real(floor, `only the floor, ${id}, ${way}`);
      else {
        none(floor, `only the floor, ${id}, ${way}`);
        noPlace.push(way);
        assert.ok(wall.climbed > 0.9, `${id}, ${way}: goes along the window's side (${wall.climbed})`);
      }
      // Where every trip is short, one that needs a longer one says so instead of floating or hopping over.
      const short = await showOn('a short floor', id, way, { at: 0.3 }), what = `a short floor, ${id}, ${way}`;
      if (!short.played.played) {
        none(short, what);
        if (floor.played.played) tooShort++;
      } else {
        real(short, what);
        // It looks like it does with more room: something it always shows then is there.
        const always = floor.marks.filter(m => wall.marks.includes(m));
        assert.ok(!always.length || always.some(m => short.marks.includes(m)), `${what}: ${always.join(' or ')} shows, not only ${short.marks.join(' and ') || 'the companion'}`);
      }
    }
    assert.ok(noPlace.length > 0 && noPlace.length < own.length / 4, `no place on the floor alone: ${noPlace}`);
    assert.ok(tooShort > 0 && tooShort < own.length / 4, `too short a floor for ${tooShort} more`);
  });

  await t.test('a climber on a window climbs or drops down it, or goes down first to climb up it', async () => {
    const floor = await inPage(async P => {
      const found = [];
      for (const { way, id } of await P.ownWays()) {
        const d = await P.open('only the floor', [id]);
        try { if (!(await P.show(d, id, way)).played.played) found.push({ way, id }); } finally { await d.close(); }
      }
      return found;
    });
    assert.ok(floor.length > 0);
    for (const { way, id } of floor) {
      const r = await showOn('a window down to the floor', id, way, { on: 'win:a:top' }), what = `${id}, ${way}, on a window`;
      travelled(r, what);
      assert.ok(r.own > 0 && !r.handed.length && r.climbed > 0.1, `${what}: goes along its side (${r.climbed}), not ${r.handed.join(' and ') || 'another way'}`);
    }
  });

  await t.test('cut short in the air it comes down to the floor', async () => {
    const [{ way, id }] = ways.filter(w => w.way === 'parachute');
    const r = await inPage(async (P, way, id) => {
      const d = await P.open('only the floor', [id]);
      try {
        const me = d.runtime.inspect.all[id], floor = me.y;
        d.runtime.showMe.run(id, way);
        for (let i = 0; i < 600 && floor - me.y < 30 * me.s; i++) await d.pump(1);
        const up = floor - me.y;
        d.runtime.commands.run(me, async () => {});
        await d.pump(300);
        return { up, y: me.y - floor, idle: me.idle, on: me.anchor?.ledge.id };
      } finally { await d.close(); }
    }, way, id);
    assert.ok(r.up > 0);
    assert.deepEqual({ y: r.y, idle: r.idle, on: r.on }, { y: 0, idle: true, on: 'floor' });
  });

  // Only where it shows, is free and may stay: with no such place it stays and says so.
  await t.test('with no place that shows, or where it may stay, it says so', async () => {
    const down = (await inPage(P => P.ownWays())).slice(0, 12);
    for (const name of ['everything covered', 'a floor only to pass by on']) for (const { way, id } of [...ways, ...down]) {
      const r = await showOn(name, id, way), what = `${name}, ${id}, ${way}`;
      assert.deepEqual(r.played, { played: false, reason: 'room' }, what);
      assert.ok(r.far < 1 && r.kept, `${what}: stays where it is, its settings as they were`);
    }
  });

  await t.test('with one such place on the floor it goes there', async () => {
    for (const name of ['a floor mostly covered', 'a floor mostly to pass by on']) for (const { way, id } of ways) {
      const r = await showOn(name, id, way, { at: 0.1 }), what = `${name}, ${id}, ${way}`;
      travelled(r, what);
      assert.ok(name === 'a floor mostly covered' ? r.x < 300 || r.x > 1140 : r.x > 1300, `${what}: stands where it may (${r.x})`);
    }
  });

  await t.test('never onto a place someone else has', async () => {
    const own = await inPage(P => P.ownWays());
    for (const { way, id } of ways) {
      const other = own.find(w => w.id !== id).id;
      const r = await showOn('a floor mostly to pass by on', id, way, { others: [other], at: [0.5, 0.95] });
      assert.deepEqual(r.played, { played: false, reason: 'room' }, `${id}, ${way}: ${other} stands in the one place`);
    }
  });

  await t.test('says why when there is no place for it, or while paused', async () => {
    const { way, id } = ways[0];
    const r = await inPage(async (P, way, id) => {
      const d = await P.open('no room', [id]);
      try {
        const none = await P.show(d, id, way);
        const plain = await P.answer(d, d.runtime.showMe.run(id, way));
        const unknown = await P.answer(d, d.runtime.showMe.play(id, 'no such move'));
        d.runtime.pause();
        return { none, plain, unknown, paused: await d.runtime.showMe.play(id, way) };
      } finally { await d.close(); }
    }, way, id);
    assert.deepEqual(r.none.played, { played: false, reason: 'room' });
    assert.ok(r.none.rests && r.none.kept);
    assert.equal(r.plain, false, 'run() answers only whether it played');
    assert.deepEqual(r.unknown, { played: false, reason: 'unknown' });
    assert.deepEqual(r.paused, { played: false, reason: 'paused' });
  });

  await t.test('one that a newer one takes over did not play', async () => {
    const [{ way, id }, { way: other }] = ways;
    const r = await inPage(async (P, way, id, other) => {
      const d = await P.open('a maximized window', [id]);
      try {
        const answers = [], play = d.runtime.showMe.play(id, way).then(a => answers.push(['first', a]));
        for (let i = 0; i < 400 && !d.runtime.inspect.all[id].moving; i++) await d.pump(1);
        const next = d.runtime.showMe.play(id, other).then(a => answers.push(['next', a]));
        await P.answer(d, Promise.all([play, next]));
        return answers;
      } finally { await d.close(); }
    }, way, id, other);
    assert.deepEqual(r, [['first', { played: false, reason: 'replaced' }], ['next', { played: true, reason: null }]]);
  });

  await t.test("the menu's row says why, until the next one is played", async () => {
    const { way, id } = ways[0];
    const r = await inPage(async (P, way, id) => {
      const [{ mountSettings }, { t }] = await Promise.all([import('/ui/panel.js'), import('/ui/strings.js')]);
      const d = await P.open('only the floor', [id]), root = document.createElement('div');
      let answer;
      document.body.append(root);
      const panel = mountSettings({ root, runtime: d.runtime, showMe: async () => answer });
      try {
        panel.choose(id);
        const said = [];
        for (answer of [{ played: false, reason: 'room' }, { played: true, reason: null }, { played: false, reason: 'paused' }, false, true, { played: false, reason: 'nothing' }]) {
          root.querySelector(`[data-focus$=":${way}"].show`).click();
          await new Promise(resolve => setTimeout(resolve, 50));
          const notes = [...root.querySelectorAll('.why')];
          said.push(notes.map(n => (n.closest('.act').querySelector(`[data-focus$=":${way}"].show`) ? n.textContent : 'in another row')).join(' | '));
        }
        return { said, texts: [t('reason.room'), '', t('reason.paused'), t('showFailed'), '', t('showFailed')] };
      } finally { panel.destroy(); root.remove(); await d.close(); }
    }, way, id);
    assert.deepEqual(r.said, r.texts);
    assert.ok(r.texts[0] && r.texts[2] && r.texts[3]);
  });

  await t.test('the menu goes by the answer to the latest click', async () => {
    const [{ way, id }] = ways;
    const r = await inPage(async (P, way, id) => {
      const [{ mountSettings }, { t }] = await Promise.all([import('/ui/panel.js'), import('/ui/strings.js')]);
      const d = await P.open('only the floor', [id]), root = document.createElement('div'), answers = [];
      document.body.append(root);
      const panel = mountSettings({ root, runtime: d.runtime, showMe: () => new Promise(resolve => answers.push(resolve)) });
      const settle = () => new Promise(resolve => setTimeout(resolve, 50)), said = () => [...root.querySelectorAll('.why')].map(n => n.textContent);
      const click = key => root.querySelector(`[data-focus$=":${key}"].show`).click();
      try {
        panel.choose(id);
        click(way); click('far');
        answers[0]({ played: false, reason: 'replaced' });
        await settle();
        const early = said();
        answers[1]({ played: false, reason: 'room' });
        await settle();
        const latest = said();
        click(way); click('far');
        answers[3]({ played: false, reason: 'room' });
        await settle();
        answers[2]({ played: false, reason: 'paused' });
        await settle();
        return { early, latest, late: said(), room: t('reason.room') };
      } finally { panel.destroy(); root.remove(); await d.close(); }
    }, way, id);
    assert.deepEqual({ early: r.early, latest: r.latest, late: r.late }, { early: [], latest: [r.room], late: [r.room] });
  });

  assert.deepEqual(page.logs.filter(l => l.level === 'error'), []);
});
