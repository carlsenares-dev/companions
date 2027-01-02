// Runs inside stage.html (tools/check-stage.mjs): the live preview as an editor uses it. Returns a JSON list of
// { what, ok, ...what was seen }. The address says which parts (?part=walk&part=change), all without it.
const results = [], places = document.getElementById('places');
const pause = ms => new Promise(done => setTimeout(done, ms));
const until = async (done, ms = 6000) => { const end = performance.now() + ms; while (!done() && performance.now() < end) await pause(20); return !!done(); };
const check = (what, ok, seen = {}) => results.push({ what, ok: !!ok, ...seen });
const SIZES = [[340, 220], [340, 200], [320, 130]];
const mine = (name, more = {}) => ({ ...designs.bit, id: 'mine', name, moves: { ...designs.bit.moves }, ...more });
const badDrawing = mine('Bad drawing', { body: { ...designs.bit.body, eyes: [null] } });
const badMove = mine('Bad move', { moves: { ...designs.bit.moves, idle: ['bamboo'] } });   // needs a prop this one doesn't have

// A preview in a place of its own, and what it said.
function open([width, height] = SIZES[0], check = async design => ({ design, notes: [] })) {
  const place = document.createElement('div'), said = [];
  Object.assign(place.style, { width: `${width}px`, height: `${height}px` });
  places.append(place);
  const stage = createStage(place, { check, onRefused: data => said.push({ type: 'refused', ...data }), onFailed: data => said.push({ type: 'failed', ...data }),
    onState: ({ state, ...data }) => said.push({ type: state, ...data, received: performance.now() }) });
  const last = type => said.findLast(s => s.type === type);
  return { stage, place, said, last, frame: () => place.querySelector('iframe'), win: () => place.querySelector('iframe')?.contentWindow,
    me: () => place.querySelector('iframe')?.contentWindow.cast?.[0],
    shown: (n, ms) => until(() => last('shown')?.design === n, ms),
    close() { stage.destroy(); place.remove(); } };
}
const brief = said => said.map(({ type, design, code, key, empty }) => [type, design, code, key, empty].filter(v => v !== undefined && v !== null).join(' ')).join(', ');

const PARTS = {
  async scenes() {
    const { checkDesign } = await import('/maker/stage-check.shipped.js');
    const { loadDesigns } = await import('/engine/designs.js');
    const { sceneId } = await import('/engine/play-pictures.js');
    const { fullScene } = await import('/tools/lib/made-up-scenes.mjs');
    const companions = await loadDesigns(['ares', 'gingerbread'], { abilities: false });
    for (const name of ['tower', 'bench', 'ball', 'up-on-a-block', 'spear']) {
      const { scene, for: who } = await (await fetch(`/tools/scenes/${name}.scene.json`)).json();
      await Promise.all([...SIZES, [640, 440]].map(async size => {
        const view = open(size, checkDesign), { stage, last } = view;
        try {
          stage.tour(false);
          const n = stage.show(companions[who], { scenes: [scene] });
          if (!await view.shown(n)) throw new Error(`${name} was not shown: ${JSON.stringify(last('refused') ?? last('failed'))}`);
          const win = view.win(), canvas = win.document.getElementById('canvas'), ctx = canvas.getContext('2d');
          let out = 0, pictures = 0, frames = 0;
          // Check every paint in canvas pixels, including the corners of a rotated object.
          for (const method of ['fillRect', 'drawImage', 'clearRect']) {
            const paint = ctx[method];
            ctx[method] = function (...args) {
              if (win.cast?.[0]?.around) {
                if (method === 'clearRect') frames++;
                else {
                  if (method === 'drawImage') pictures++;
                  const [x, y, w = args[0].width, h = args[0].height] = method === 'fillRect' ? args : args.slice(args.length === 9 ? 5 : 1);
                  const { a, b, c, d, e, f } = ctx.getTransform();
                  for (const u of [x, x + w]) for (const v of [y, y + h]) {
                    const X = a * u + c * v + e, Y = b * u + d * v + f;
                    out = Math.max(out, -X, -Y, X - canvas.width, Y - canvas.height);
                  }
                }
              }
              return paint.apply(ctx, args);
            };
          }
          const answer = await stage.loop(sceneId(scene.id), { design: n });
          const ended = answer.played && await until(() => frames && !view.me()?.around);
          check(`${name} stays inside ${size.join('x')}`, ended && pictures && out < 0.01 && !last('failed'),
            { answer, out, frames, pictures, failed: last('failed') });
        } finally { view.close(); }
      }));
    }

    const view = open([640, 440], checkDesign), { stage, last } = view;
    try {
      stage.tour(false);
      const { scene } = fullScene(), show = scene => stage.show(companions.ares, { scenes: [scene] });
      const answer = await stage.loop(sceneId(scene.id), { design: show(scene) });
      await pause(250);
      // The player can reuse an entry when only its name changes. Repaint a row of the large scene.
      const change = a => {
        const rows = [...scene.rows];
        rows[1] = { ...rows[1], colors: { ...rows[1].colors, a } };
        return show({ ...scene, rows });
      };
      const color = () => view.me()?.around?.play.scene.rows[1].colors.a;
      // (The quickest of three: a computer that does something else meanwhile is slow once, not each time.)
      const took = [];
      for (const a of ['#112231', '#112232', '#112233']) {
        const start = performance.now(), n = change(a);
        took.push(await view.shown(n) ? last('shown').received - start : Infinity);
      }
      check('a full scene changes in under 150 ms', answer.played && Math.min(...took) < 150 && color() === '#112233', { ms: took.map(Math.round).join('/'), answer });
      let newest;
      for (let i = 0; i < 200; i++) newest = change(`#123${String(i).padStart(3, '0')}`);
      check('the last of 200 changes plays', await view.shown(newest) && color() === '#123199', { failed: last('failed') });
      const bad = show({ ...scene, rows: [] });
      check('a refused scene leaves the previous design on the stage', await until(() => last('refused')?.design === bad) && last('shown').design === newest);
    } finally { view.close(); }
  },

  // The tour, each in the three sizes, all at once: it gets about and never leaves the picture. (Up to a
  // shelf and down takes a slow one longer than this looks: stage.test.mjs.)
  async walk() {
    const all = Object.entries({ bit: 'Bit', jellyfish: 'one that floats', cactus: 'one without legs' }).flatMap(([id, who]) => SIZES.map(size => ({ id, who, size, view: open(size) })));
    for (const one of all) one.n = one.view.stage.show(designs[one.id]);
    await Promise.all(all.map(one => one.view.shown(one.n, 15000)));
    for (const one of all) Object.assign(one, { out: 0, xs: [], ys: [], looks: 0 });
    for (const end = performance.now() + 24000; performance.now() < end; await pause(30)) {
      for (const one of all) {
        const me = one.view.me(), b = me?.bbox, [w, h] = one.size;
        if (!b) continue;
        one.looks++; one.xs.push(me.x); one.ys.push(me.y);
        one.out = Math.max(one.out, -b.l, -b.t, b.r - w, b.b - h);
      }
    }
    for (const { who, size, view, out, xs, ys, looks } of all) {
      const wide = Math.round(Math.max(...xs) - Math.min(...xs)), high = Math.round(Math.max(...ys) - Math.min(...ys));
      check(`${who} gets about in ${size.join('x')} and stays in the picture`, looks > 100 && out < 0.5 && wide > size[0] / 4 && !view.last('failed'),   // (half a pixel isn't seen)
        { out: Math.round(100 * out) / 100, failed: view.last('failed'), wide, high, looks, size: view.last('shown')?.size, said: brief(view.said.slice(0, 6)) });
      view.close();
    }
  },

  async change() {
    const view = open(), { stage, said, last } = view;
    let got = 0;
    await view.shown(stage.show(designs.bit));
    const colors = i => `#${(0x203040 + i * 0x020301).toString(16)}`;
    const design = i => mine(`Number ${i}`, { body: { ...designs.bit.body, palette: { ...designs.bit.body.palette, [designs.bit.body.main]: colors(i) } } });
    view.win().addEventListener('message', ({ data }) => { if (data.type === 'design') got++; });
    said.length = 0;
    let n = 0;
    const from = performance.now();
    for (let i = 0; i < 60; i++) { n = stage.show(design(i)); await pause(Math.max(0, from + (i + 1) * 50 - performance.now())); }
    const changed = performance.now(), there = await view.shown(n);
    const drawn = Math.round(performance.now() - changed);
    const me = view.me(), at = me.x;
    const walks = await until(() => view.me() === me && Math.abs(me.x - at) > 3, 12000), after = Math.round(performance.now() - changed);
    await pause(400);
    check('changed 60 times in 3 seconds, it ends on the last one', there && me.design.name === 'Number 59' && last('shown').design === n, { name: me.design.name, said: brief(said) });
    check('at most one design every 150 ms went to the frame', got > 5 && got <= 23, { got });
    check('it is on its way again soon after the last change', walks && after < 9000, { drawn, after });
    // One change at a time: how long until it's drawn, and until it's on its way again.
    const times = [];
    for (let i = 0; i < 5; i++) {
      await pause(900);
      const t0 = performance.now(), isDrawn = await view.shown(stage.show(design(100 + i)));
      const seen = performance.now() - t0, one = view.me(), { x, y } = one;
      const moves = await until(() => one === view.me() && one.moving && (Math.abs(one.x - x) > 1 || Math.abs(one.y - y) > 1 || one.jump > 1), 12000);
      times.push(`${isDrawn ? Math.round(seen) : 'never'}/${moves ? Math.round(performance.now() - t0) : 'never'}`);
    }
    check('drawn, and on its way again, after each of five changes', times.length === 5 && !times.join().includes('never'), { ms: times.join(' ') });

    // Answers from the frame that come late, about a design before the newest, and one about that.
    stage.tour(false);
    await pause(300);
    said.length = 0;
    const newest = n + 5, { win } = view, frame = Number(new URL(view.frame().src).hash.slice(1));
    const say = (type, about) => win().say({ stage: frame, type, design: about, key: null, code: 'late', text: 'late', notes: [], empty: false });
    for (const type of ['shown', 'refused', 'failed']) say(type, newest - 1);
    await pause(300);
    const late = brief(said);
    say('refused', newest);
    check('answers about older designs are not passed on', await until(() => said.length) && !late && brief(said) === `refused ${newest} late`, { late, said: brief(said) });
    stage.tour(true);

    stage.wear({ hat: 'tophat', skin: 'galaxy' });
    check('it puts on a hat', await until(() => view.me()?.outfit.head === 'tophat'), { head: view.me()?.outfit.head });
    stage.wear({ hat: 'constructor' });
    check('a hat there is not is none', await until(() => view.me()?.outfit.head === 'none'), { head: view.me()?.outfit.head });
    stage.ground('dark');
    check('the background changes', await until(() => view.frame().contentDocument.documentElement.dataset.ground === 'dark'));
    stage.tour(false);
    const danced = await stage.play('dance.jumpy'), unknown = await stage.play('constructor');
    check('a move that is asked for plays', danced.played, danced);
    check('a move there is not says so', !unknown.played && unknown.reason === 'unknown', unknown);
    const duel = stage.play('fight.duel'), came = await until(() => view.win().cast.length === 2, 9000), { played, reason } = await duel;
    check('a move for two brings somebody along, who leaves again', came && played && await until(() => view.win().cast.length === 1, 15000), { came, played, reason, there: view.win().cast.length });
    // Smaller while it runs, and too small for any size.
    const before = view.me().s;
    Object.assign(view.place.style, { width: '320px', height: '130px' });
    const tight = await until(() => last('shown').noRoom.includes('fight.duel')), high = await stage.play('fight.duel');
    check('a move that needs more height than there is says so', tight && !high.played && high.reason === 'room', { noRoom: last('shown').noRoom.join(), ...high });
    Object.assign(view.place.style, { width: '220px', height: '80px' });
    check('its size follows the frame', await until(() => view.me().s < before && view.me().bbox.b <= 80 && view.me().bbox.t >= 0), { before, after: view.me().s });
    Object.assign(view.place.style, { width: '60px', height: '20px' });
    check('where not even the smallest size fits there is a still picture', await until(() => last('shown').still), { still: last('shown').still });
    const canvas = view.frame().contentDocument.getElementById('canvas');
    const paint = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v);
    check('the still picture shows something, in the size of the frame', paint && Math.round(canvas.getBoundingClientRect().width) === 60, { paint, width: canvas.getBoundingClientRect().width });
    view.close();
  },

  // One animation that somebody made, over and over: three previews at once, each through the check that ships.
  async loop() {
    const [{ checkDesign }, { layPlays }, { standingFigure }, { begin }] = await Promise.all(['/maker/stage-check.shipped.js', '/engine/lay-plays.js', '/engine/standing.js', '/engine/beginnings.js'].map(path => import(path)));
    const MY = 'my-000000000001', having = (design, as, view, way, change = play => play) => {
      const figure = standingFigure(design, view), { design: laid, left } = layPlays(design, [change({ ...begin(way, figure, { design, view, as }), id: MY, name: 'Mine' })], { colors: figure.colors, follows: figure.follows });
      if (left.length) throw new Error(`not laid in: ${left[0].why}`);
      return laid;
    };
    // The same with another first picture: every change is a square of it that is gone.
    const without = n => play => { let at = -1; return { ...play, pictures: play.pictures.map((picture, i) => (i ? picture : { ...picture, art: picture.art.map(row => row.replace(/[^.]/g, ch => (++at === n ? '.' : ch))) })) }; };
    const { bit, krampus } = designs, asked = { hop: [bit, 'idle', 'front', 'hop'], walk: [krampus, 'walk', 'side', 'step'], bug: [bit, 'attack', 'side', 'still'] };
    const all = await Promise.all(Object.entries(asked).map(async ([what, how]) => {
      const view = open(SIZES[0], checkDesign);
      view.stage.tour(false);
      return { what, how, view, answer: await view.stage.loop(MY, { design: view.stage.show(having(...how)) }) };
    }));
    for (const one of all) Object.assign(one, { looks: new Set(), xs: [], bugs: new Set(), out: 0 });
    for (const end = performance.now() + 9000; performance.now() < end; await pause(20)) for (const one of all) {
      const me = one.view.me(), b = me?.bbox;
      if (!b) continue;
      one.looks.add(me.pose.variant ?? 'none'); one.xs.push(me.x); one.out = Math.max(one.out, -b.l, -b.t, b.r - SIZES[0][0], b.b - SIZES[0][1]);
      for (const thing of one.view.win().things ?? []) if (thing.kind === 'pest') one.bugs.add(thing);
    }
    for (const { what, answer, looks, xs, bugs, out, view, how } of all) {
      const wide = Math.round(Math.max(...xs) - Math.min(...xs)), pictures = [...looks].filter(look => look.startsWith(MY)).length, seen = { ...answer, pictures, wide, bugs: bugs.size, out: Math.round(out), said: brief(view.said.slice(0, 6)) };
      check(`a ${what} over and over`, answer.played && pictures === new Set(having(...how).plays[0].steps.map(([look]) => look)).size && out <= 0 && (what === 'walk' ? wide > 100 : wide === 0) && (what === 'bug' ? bugs.size > 1 : !bugs.size), seen);
    }
    // A change after another: it goes on, and nobody asks again.
    const { view, how } = all[0], { stage, said } = view;
    said.length = 0;
    const times = [];
    for (let i = 0; i < 5; i++) {
      await pause(300);
      const t0 = performance.now(), old = view.me(), there = await view.shown(stage.show(having(...how, without(i)))), drawn = performance.now() - t0;
      const goes = await until(() => view.me() !== old && view.me()?.pose.variant?.startsWith(MY), 3000);
      times.push(`${there ? Math.round(drawn) : 'never'}/${goes ? Math.round(performance.now() - t0) : 'never'}`);
    }
    check('it goes on with each of five changes', !times.join().includes('never') && !said.some(s => s.type === 'looping'), { ms: times.join(' '), said: brief(said) });
    // One that changes its last picture, and says so: that one is there in the first frame of the new design, and nothing else before.
    // (It stays long: three frames can take longer than it does otherwise, where a computer draws slowly.)
    const picture = having(...how).plays[0].steps.length - 1, less = n => play => { let at = -1; return { ...play, pictures: play.pictures.map((one, i) => (i === picture ? { ...one, ms: 1500, art: one.art.map(row => row.replace(/[^.]/g, ch => (++at < 8 * n ? '.' : ch))) } : one)) }; };
    const firsts = [], wants = [];
    for (let i = 1; i <= 5; i++) {
      await pause(230);
      const old = view.me(), looks = [], next = having(...how, less(i));
      stage.loop(MY, { design: stage.show(next), picture });
      for (const end = performance.now() + 3000; looks.length < 3 && performance.now() < end; await new Promise(done => view.win().requestAnimationFrame(done))) if (view.me() && view.me() !== old) looks.push(view.me().pose.variant ?? 'none');
      firsts.push(...new Set(looks)); wants.push(next.plays[0].steps[picture][0]);
    }
    check('each of five changes of its last picture is seen at once', firsts.join() === wants.join(), { firsts: firsts.join(' '), wants: wants.join(' ') });
    stage.show(bit);
    check('a design without it ends it', await until(() => view.last('looping')) && view.last('looping').key === null && view.last('looping').reason === 'gone', { said: brief(said) });
    for (const one of all) one.view.close();
  },

  async fail() {
    const view = open(SIZES[0], async design => { if (design?.refuse === 'here') throw Object.assign(new Error('no'), { code: 'here' }); return { design, notes: [] }; });
    const { stage, said } = view, name = () => view.me()?.design.name;
    const bad = stage.show(badDrawing);
    check('the very first one throws: named, and the stage is empty', await until(() => said.some(s => s.type === 'failed')) && view.last('failed').design === bad && view.last('failed').empty && !view.me(), { said: brief(said) });
    const good = stage.show(mine('Good'));
    check('the next one is shown', await view.shown(good) && name() === 'Good', { said: brief(said) });
    said.length = 0;
    const second = stage.show(badDrawing);
    check('one that throws is named and the one before comes back', await until(() => said.some(s => s.type === 'failed')) && view.last('failed').design === second
      && !view.last('failed').empty && await until(() => name() === 'Good'), { name: name(), said: brief(said), text: view.last('failed')?.text });
    said.length = 0;
    const third = stage.show(mine('No moves', { moves: { idle: ['nosuchmove'] } }));
    check('one whose moves are not there is named and the one before stays', await until(() => said.some(s => s.type === 'failed')) && view.last('failed').design === third && name() === 'Good', { said: brief(said) });
    for (const [refuse, code] of [['here', 'here'], ['frame', 'test']]) {
      said.length = 0;
      const n = stage.show(mine('Refused', { refuse }));
      check(`refused ${refuse === 'here' ? 'before it is sent' : 'in the frame'}: said, and the one before stays`, await until(() => said.some(s => s.type === 'refused')) && view.last('refused').design === n
        && view.last('refused').code === code && name() === 'Good', { said: brief(said) });
    }
    said.length = 0;
    stage.tour(false);
    const fourth = stage.show(badMove);
    await view.shown(fourth);
    const played = await stage.play('bamboo');
    check('a move that throws is named with its design', !played.played && view.last('failed')?.key === 'bamboo' && view.last('failed').design === fourth && !view.last('failed').empty, { ...played, said: brief(said) });
    check('... which comes back without that move', await until(() => name() === 'Bad move') && (await stage.play('bamboo')).reason === 'failed' && (await stage.play('dance.sway')).played, { name: name() });
    view.close();
  },

  async stuck() {
    const view = open(), { stage, said } = view;
    const hang = () => { const win = view.win(); for (let id = 0; id < 500; id++) win.clearInterval(id); };   // it lives, but says nothing any more
    const n = stage.show(mine('First'));
    stage.wear({ hat: 'crown' }); stage.ground('dark');
    stage.tour(false);                                         // (what it says about its moves is a sign of life too)
    await view.shown(n);
    let before = view.frame();
    stage.rest(true); hang();
    await pause(4500);
    check('resting, it need not answer', view.frame() === before && !said.some(s => s.type === 'failed'), { said: brief(said) });
    const t0 = performance.now();
    stage.rest(false);
    for (const time of ['', ' again']) {
      check(`one that stops answering is loaded${time || ' again'}${time ? ', the second time' : ''}`, await until(() => view.frame() !== before && view.me()?.design.name === 'First', 9000)
        && !said.some(s => s.type === 'failed'), { after: Math.round(performance.now() - t0), said: brief(said) });
      check('... with its hat and background', await until(() => view.me()?.outfit.head === 'crown') && view.frame().contentDocument.documentElement.dataset.ground === 'dark');
      await pause(500);
      before = view.frame(); hang();
    }
    const next = stage.show(mine('Second'));
    check('a third time, with a new design on its way: that one comes, and none is called wrong', await until(() => view.frame() !== before && view.me()?.design.name === 'Second', 25000) && await view.shown(next)
      && !said.some(s => s.type === 'failed'), { after: Math.round(performance.now() - t0), said: brief(said) });
    view.close();
  },

  async rights() {
    const view = open(), { stage, said } = view, n = stage.show(mine('Mine'));
    await view.shown(n);
    const win = view.win(), { app, headers, call } = win.first;
    const answer = await call;
    check("the app's functions are gone or can't send anything when the first module runs", app === 'undefined' && headers === 'undefined' && answer === 'refused' && !win.seen.reached.length,
      { app, headers, answer, reached: win.seen.reached.join() });
    check('nothing the preview does is blocked by its own policy', !win.seen.blocked.length, { blocked: win.seen.blocked.join() });
    const elsewhere = `http://localhost:${location.port}/runtime/index.js`;
    const here = await fetch(elsewhere).then(r => r.ok, () => false), there = await win.fetch(elsewhere).then(() => true, () => false);
    check('the frame reaches no other address: its policy blocks it', here && !there && await until(() => win.seen.blocked.length === 1), { here, there, blocked: win.seen.blocked.join() });
    check('it keeps nothing in the browser', !localStorage.length && !sessionStorage.length && !document.cookie);
    // Another origin, and a window of our own origin that isn't the preview's.
    for (const [who, host] of [['another origin', 'localhost'], ['another window', location.hostname]]) {
      const stranger = document.createElement('iframe');
      let arrived = false;
      addEventListener('message', ({ data }) => { if (data === 'stranger ready') arrived = true; });
      stranger.src = `http://${host}:${location.port}/tools/webkit/stage-stranger.html`;
      document.body.append(stranger);
      if (!await until(() => arrived)) { check(`a page from ${who} opens`, false); continue; }
      said.length = 0;
      const number = Number(new URL(view.frame().src).hash.slice(1)), at = [...Array(frames.length).keys()].find(i => frames[i] === win);
      let heard = 0;
      const count = () => { heard++; };
      win.addEventListener('message', count); addEventListener('message', count);
      const say = (to, message) => stranger.contentWindow.postMessage({ to, message }, '*');
      say('page', { stage: number, type: 'failed', design: n, key: null, text: 'made up', empty: true });
      say(at, { stage: number, type: 'design', design: 99, text: JSON.stringify(mine('Stranger')) });
      say(at, { stage: number, type: 'ground', look: 'checkered' });
      await until(() => heard >= 3, 3000);
      await pause(500);
      check(`messages from ${who} do nothing`, heard >= 3 && !said.some(s => s.type === 'failed') && view.me().design.name === 'Mine' && view.frame().contentDocument.documentElement.dataset.ground === 'light',
        { heard, name: view.me().design.name, said: brief(said) });
      removeEventListener('message', count);
      stranger.remove();
    }
    const post = (number, name) => win.postMessage({ stage: number, type: 'design', design: 99, text: JSON.stringify(mine(name)) }, location.origin);
    post(0, 'Old');
    await pause(500);
    const old = view.me().design.name;
    post(Number(new URL(view.frame().src).hash.slice(1)), 'New');
    check('a message for an earlier frame does nothing, the same for this one does', await until(() => view.me()?.design.name === 'New') && old === 'Mine', { old, now: view.me()?.design.name });
    // The check that ships, which this page's previews don't use.
    const { checkDesign } = await import('/maker/stage-check.shipped.js'), says = design => checkDesign(design).then(({ design }) => design.name, e => e.code);
    const { emptySource, paint } = await import('/maker/source.js'), { build } = await import('/maker/plans/free.js'), all = [0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c => [c, r]));
    const { design: drawn } = build(paint(emptySource('noLegs', 4, 4), 'front', all, '#3db4f5'), { name: 'Drawn' });
    const answers = [await says(JSON.parse(JSON.stringify(designs.bit))), await says(drawn), await says({ ...drawn, id: 'my-0123456789ab' }), await says({ ...drawn, body: {} }), await says({ ...designs.bit, name: 'Other' }), await says({ ...designs.bit, id: 'nobody' }), await says({ id: '../bit' }), await says(null)];
    check('as it ships it lets through what passes the check of designs, and the app’s own companions unchanged', answers.join() === 'Bit,Drawn,Drawn,drawing,changed,unknown,unknown,damaged', { answers: answers.join() });
    let threw = false;
    try { createStage(document.body, {}); } catch { threw = true; }
    check('without a check there is no preview', threw && !document.querySelector('body > iframe'));
    view.close();
  },

  async rest() {
    const view = open(), { stage } = view, n = stage.show(designs.bit);
    await view.shown(n);
    stage.rest(true);
    await pause(400);
    const { seen } = view.win(), before = seen.frames;
    await pause(1200);
    const resting = seen.frames - before;
    stage.rest(false);
    await pause(600);
    check('covered, it draws nothing; uncovered, it goes on', resting === 0 && seen.frames - before > 5, { resting, after: seen.frames - before });
    stage.rest(true);
    stage.show(mine('Left out'));
    await pause(400);
    const newest = stage.show(mine('Newest'));
    await pause(400);
    const covered = view.me().design.name, came = view.last('shown').design;
    stage.rest(false);
    check('a design that comes while it is covered is there once it is uncovered', await view.shown(newest) && view.me().design.name === 'Newest' && covered === designs.bit.name && came === n,
      { covered, name: view.me().design.name, said: brief(view.said) });
    view.place.style.marginTop = '4000px';                     // far below what the window shows
    await pause(800);
    const below = seen.frames;
    await pause(1000);
    const still = seen.frames - below;
    view.place.style.marginTop = '';
    check('out of sight, it draws nothing; in sight again, it goes on', still === 0 && await until(() => seen.frames - below > 5), { frames: still, after: seen.frames - below });
    view.close();
    window.lessMotion = true;
    const calm = open();
    const stands = await calm.shown(calm.stage.show(designs.bit));
    await pause(1500);
    const at = calm.me().x;
    await pause(6000);
    check('with less motion it stands', stands && calm.me().x === at && !calm.said.some(s => s.type === 'playing'), { said: brief(calm.said) });
    check('... until a move is asked for', (await calm.stage.play('dance.sway')).played);
    calm.stage.tour(true);
    check('... or the tour', await until(() => calm.me().x !== at, 9000));
    window.lessMotion = false;
    calm.close();
  },

  async close() {
    const timers = running.timers.size, listeners = running.listeners, SLOT = Symbol.for('companions.runtime');
    let shown = 0, ran = 0, ended = 0;
    for (let i = 0; i < 20; i++) {
      const view = open(), n = view.stage.show(i % 2 ? designs.bit : designs.jellyfish);
      if (i % 5 !== 4) shown += await view.shown(n);           // (now and then it's closed while it loads)
      const win = view.win();
      if (win[SLOT]) ran++;
      view.close();
      await pause(60);
      if (!win[SLOT]) ended++;
    }
    check('opened and closed twenty times, nothing is left', shown === 16 && ran >= 16 && ended === 20 && !frames.length && running.timers.size === timers && running.listeners === listeners,
      { shown, ran, ended, frames: frames.length, timers: running.timers.size - timers, listeners: running.listeners - listeners });
  },
};
const asked = new URLSearchParams(location.search).getAll('part');
for (const [name, part] of Object.entries(PARTS)) {
  if (asked.length && !asked.includes(name)) continue;
  try { await part(); } catch (e) { check(`${name}: ${e.message}`, false, { stack: String(e.stack).slice(0, 300) }); }
}
return JSON.stringify(results);
