// How often a game or a party begins in HOURS in different worlds, with the real runtime.
import test from 'node:test';
const base = new URL('../', import.meta.url).href;
const { live } = await import(base + 'tools/lib/live.mjs');
const { partyOn } = await import(base + 'engine/together.js');
const LONG = { id: 'window', kind: 'edge', x1: 60, x2: 1840, y: 500 };
const fileIn = world => [...world.runtime.inspect.props].find(p => p.kind === 'file');
const HOURS = Number(process.env.HOURS || 3);

async function count(name, ids, more, during = () => {}, before = () => {}) {
  const world = await live(ids, { surfaces: [LONG], width: 1900, alive: true, seed: name, ...more }), { inspect } = world.runtime, { clocks } = inspect;
  try {
    Object.assign(clocks, { fightDue: Infinity, evilDue: Infinity });
    await world.play(1500);
    await before(world);
    const begun = []; let was = null, tried = 0, hosting = null;
    const t0 = world.now;
    for (const end = world.now + HOURS * 3600000; world.now < end;) {
      await world.play(2000, 250);
      world.touch(); during(world);
      const h = inspect.cast.find(me => me.hosting)?.hosting ?? null;
      if (h && h !== hosting) tried++;
      hosting = h ?? hosting;
      const now = partyOn() ? 'party' : fileIn(world) ? 'ball' : null;
      if (now && now !== was && !(now === 'ball' && begun.at(-1)?.[0] === 'ball' && world.now - begun.at(-1)[1] < 60000)) begun.push([now, world.now]);
      if (now) was = now; else if (begun.length && world.now - begun.at(-1)[1] > 60000) was = null;
    }
    console.log(`${name}: in ${HOURS} h ${begun.filter(b => b[0] === 'ball').length} games, ${begun.filter(b => b[0] === 'party').length} parties, party set-ups ${tried}; played=${clocks.played} play=${Math.round(clocks.play / 60000)} min due=${Math.round(clocks.playDue / 60000)} | ${begun.map(([k, at]) => k[0] + Math.round((at - t0) / 60000)).join(' ')} | errors ${world.errors.slice(0, 2)}`);
  } finally { await world.close(); }
}
const which = process.env.WHICH?.split(',');
const it = (name, fn) => (!which || which.includes(name)) && test(name, fn);
it('usual', () => count('usual', ['clawd', 'explorer', 'terminal'], {}));
it('no-rest', () => count('no-rest', ['clawd', 'explorer', 'terminal'], { floor: { rest: [] }, surfaces: [{ id: 'a', kind: 'edge', x1: 100, x2: 240, y: 300 }, { id: 'b', kind: 'edge', x1: 400, x2: 540, y: 500 }, { id: 'c', kind: 'edge', x1: 800, x2: 940, y: 400 }, { id: 'd', kind: 'edge', x1: 1200, x2: 1340, y: 600 }] }));
it('home', () => count('home', ['clawd', 'explorer', 'terminal'], { home: { x: 1700, y: 894, scale: 4, doorX: 1748 } }, () => {}, async world => { world.runtime.showMe.run('clawd', 'home'); await world.play(30000); console.log('at home', world.me('clawd').atHome); }));
it('ride', () => count('ride', ['clawd', 'explorer', 'terminal'], { options: { ride: true } }, () => {}, async world => {
  world.screen.surfaces = [LONG, { id: 'heading', kind: 'edge', x1: 200, x2: 900, y: 300 }];
  await world.play(100); world.place('clawd', 'heading', 500); await world.play(300);
  world.screen.surfaces = [LONG, { id: 'heading', kind: 'edge', x1: 200, x2: 900, y: -600, riding: true }];
  await world.play(3000); console.log('riding', world.me('clawd').riding, world.me('clawd').y);
}));
// A phone's page: narrow, text and a heading, the content runs down to the floor.
const phone = { width: 390, height: 800, size: 3, floor: { rest: [] }, surfaces: [{ id: 'h', kind: 'edge', x1: 16, x2: 374, y: 200, sit: false }, ...[260, 330, 400, 470, 540].map((y, i) => ({ id: `t${i}`, kind: 'text', x1: 16, x2: 374, y, sit: false }))] };
it('phone', () => count('phone', ['clawd', 'explorer', 'terminal'], phone));
it('nohost', () => count('nohost', ['explorer', 'terminal', 'duke'], {}));
// A web page whose content is nearly as wide as the window (1100 of 1280): the floor's free ends are too narrow for a party. Headings, cards, lines of text.
const text = (id, x1, x2, y) => ({ id, kind: 'text', x1, x2, y, sit: false, weight: 1 }), head = (id, x1, x2, y) => ({ id, kind: 'edge', x1, x2, y, sit: false, weight: 2.2 });
const wide = { width: 1280, height: 800, size: 4, floor: { rest: [[0, 90], [1190, 1280]], weight: 0.6 }, options: { startOn: 'surfaces' },
  surfaces: [head('h1', 90, 620, 140), ...[200, 230, 260, 290].map((y, i) => text(`a${i}`, 90, 760, y)), head('h2', 90, 420, 380), ...[440, 470, 500, 530, 560].map((y, i) => text(`b${i}`, 90, 760, y)), ...[0, 1, 2].map(i => ({ id: `card${i}`, kind: 'edge', x1: 90 + i * 380, x2: 420 + i * 380, y: 640, weight: 1.5 }))] };
for (const seed of ['a', 'b', 'c']) {
  it('wide', () => count(`wide ${seed}`, ['clawd', 'explorer', 'terminal'], wide));
  it('phones', () => count(`phones ${seed}`, ['clawd', 'explorer', 'terminal'], { ...phone, options: { startOn: 'surfaces' } }));
  it('ride2', () => count(`ride, Spotify throws parties, Clawd shoots ${seed}`, ['clawd', 'explorer', 'spotify'], { options: { ride: true } }, () => {}, async world => {
    world.runtime.setCompanion('clawd', { does: { 'party.host': false } });
    world.screen.surfaces = [LONG, { id: 'heading', kind: 'edge', x1: 200, x2: 900, y: 300 }];
    await world.play(100); world.place('spotify', 'heading', 500); await world.play(300);
    world.screen.surfaces = [LONG, { id: 'heading', kind: 'edge', x1: 200, x2: 900, y: -600, riding: true }];
    await world.play(3000);
  }));
}
