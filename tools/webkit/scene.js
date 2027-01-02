// Runs inside scene.html (tools/check-scene.mjs): the big picture as a menu uses it. Returns a JSON list of { what, ok, ...what was
// seen }. The address says which parts (?part=scenes&part=moves), all without it.
const { readPixels } = await import('/tools/webkit/read-canvas.js');
const results = [], places = document.getElementById('places');
const pause = ms => new Promise(done => setTimeout(done, ms));
const until = async (done, ms = 8000) => { const end = performance.now() + ms; while (!done() && performance.now() < end) await pause(20); return !!done(); };
const check = (what, ok, seen = {}) => results.push({ what, ok: !!ok, ...seen });
const SIZES = { large: [866, 284], small: [586, 202] }, FIFTEEN = ['clawd', 'bit', 'chrome', 'fox', 'raccoon', 'santa', 'ares', 'bat', 'octopus', 'ghost', 'tux', 'cat', 'duck', 'snail', 'medusa'];
const one = (id, settings = {}) => ({ id, design: designs[id], settings }), wants = (scene, ids, more = {}) => ({ scene, cast: ids.map(id => (Array.isArray(id) ? one(...id) : one(id))), ...more });
const mark = name => { const at = performance.now(); return () => Math.round(performance.now() - at); };

// A menu with one picture. seen: every state its frame was in, with the time.
function open([width, height] = SIZES.large, { scene = createScene, check: isGood, ...more } = {}) {
  const menu = document.createElement('div'), states = [], picks = [];
  menu.className = 'menu';
  menu.innerHTML = '<div class="body"><div class="stage"><div class="little-place"></div></div><div class="rest"></div></div>';
  Object.assign(menu.style, { width: `${width}px`, height: `${height + 160}px` });
  menu.querySelector('.stage').style.height = `${height}px`;
  places.append(menu);
  const place = menu.querySelector('.little-place');
  let link = null;
  const picture = createPicture(menu, { label: 'How it looks', pick: id => picks.push(id), nameOf: id => designs[id].name, ...more,
    scene: scene && ((element, options) => { link = scene(element, { ...options, ...(isGood && { check: isGood }), onState(state) { states.push(state); options.onState(state); } }); return link; }) });
  const host = menu.querySelector('.little'), frame = () => host.querySelector('iframe'), win = () => frame()?.contentWindow, last = () => states.at(-1);
  return { menu, picture, place, host, states, picks, frame, win, last, link: () => link,
    size() { const { width, height: high } = place.getBoundingClientRect(); return [width, high]; },   // (where a scrollbar takes room the place is narrower)
    put: next => picture.put(place, next), isStill: () => host.hasAttribute('data-still') && !host.classList.contains('away'),
    async shows(next, ms) { picture.put(place, next); await pause(30); return until(() => last()?.state === 'shown' && !host.hasAttribute('data-still') && !host.classList.contains('changing') && next.cast.every(({ id }) => last().missing?.includes(id) || win().cast?.some(me => me.design.id === id)), ms); },
    me: id => win()?.cast?.find(me => me.design.id === id), them: () => [...win()?.cast ?? []],
    // The still picture's pixels: how many colors, and how many squares have one.
    pixels() { const canvas = host.querySelector('.little-still'); if (!canvas.width) return { colors: 0, painted: 0 }; const { data } = readPixels(canvas), all = new Set(); let painted = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3]) { painted++; all.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]); } return { colors: all.size, painted, text: [...all].slice(0, 400).join() }; },
    close() { picture.destroy(); menu.remove(); } };
}
const box = me => me?.bbox ?? { l: 0, r: 0, t: 0, b: 0 }, out = (me, [w, h]) => Math.max(-box(me).l, -box(me).t, box(me).r - w, box(me).b - h);
const said = view => view.states.map(({ state, missing }) => (missing?.length ? `${state} without ${missing}` : state)).join(' ');
const at = (view, x, y) => { const { left, top } = view.host.getBoundingClientRect(); return { clientX: left + x, clientY: top + y, bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, button: 0 }; };
const point = (view, type, x, y) => view.host.dispatchEvent(type === 'click' ? new MouseEvent('click', at(view, x, y)) : new PointerEvent(type, at(view, x, y)));
const middle = me => [(box(me).l + box(me).r) / 2, (box(me).t + box(me).b) / 2];

const PARTS = {
  async scenes() {
    for (const [name, asked] of Object.entries(SIZES)) {
      const view = open(asked), took = mark(), size = view.size();
      const came = await view.shows(wants('close', ['bit']), 20000), first = took(), bit = view.me('bit');
      await pause(300);
      check(`${name}: one alone stands in the middle, large, all of it in the picture`, came && Math.abs(bit.x - size[0] / 2) < 2 && out(bit, size) <= 0 && bit.s >= 6, { first, s: bit?.s, x: bit?.x, out: out(bit, size), said: said(view) });
      const frames = view.frame().getBoundingClientRect(), free = view.place.getBoundingClientRect();
      check(`${name}: it lies exactly over the page's free place`, ['left', 'top', 'width', 'height'].every(side => Math.abs(frames[side] - free[side]) < 0.6), { frames: [frames.left, frames.top, frames.width, frames.height].join(), free: [free.left, free.top, free.width, free.height].join() });
      await view.shows(wants('chute', ['bit'])); await pause(400);
      const hung = view.me('bit');
      check(`${name}: under its parachute it hangs over the floor`, hung.chute === 1 && hung.y < size[1] - 18 - hung.s && out(hung, size) <= 0, { y: hung.y, s: hung.s, out: out(hung, size) });
      for (const ids of [['bit'], ['clawd', 'bit', 'fox'], FIFTEEN]) {
        const there = await view.shows(wants('line', ids, { size: 5 })); await pause(400);
        const them = view.them(), wide = Math.max(...them.map(me => out(me, size)));
        const covered = them.flatMap((a, i) => them.slice(i + 1).filter(b => Math.min(box(a).r, box(b).r) - Math.max(box(a).l, box(b).l) > 3 * a.s && Math.min(box(a).b, box(b).b) - Math.max(box(a).t, box(b).t) > 3 * a.s).map(b => `${a.design.id} and ${b.design.id}`));
        check(`${name}: ${ids.length} beside each other, all in the picture, nobody over another`, there && them.length === ids.length && wide <= 2 && !covered.length, { there, count: them.length, s: them[0]?.s, wide, covered: covered.join() });
      }
      const compared = await view.shows(wants('line', ['clawd', 'bit', 'fox'], { front: 'bit' })); await pause(200);
      check(`${name}: those it is only compared with are gray`, compared && ['clawd', 'bit', 'fox'].map(id => typeof view.me(id).tint).join() === 'function,object,function', { tints: view.them().map(me => `${me.design.id} ${typeof me.tint}`).join() });
      const hidden = await view.shows(wants('line', ['clawd', 'bit'], { hidden: true })); await pause(200);
      check(`${name}: hidden on the screen, they are pale`, hidden && view.them().every(me => me.alpha < 0.5));
      const wide = await view.shows(wants('wide', ['bit'])); await pause(400);
      check(`${name}: with room to move there are two windows, and it stands between them`, wide && view.win().document.querySelectorAll('.window').length === 2 && out(view.me('bit'), size) <= 0, { x: view.me('bit').x });
      const before = view.win().document.documentElement.style.getPropertyValue('--stage');
      view.menu.classList.add('dark'); view.picture.dress(); await pause(200);
      const after = view.win().getComputedStyle(view.win().document.body).backgroundColor;
      check(`${name}: in the dark it has the menu's dark colors`, after === 'rgb(29, 39, 51)', { before, after });
      check(`${name}: nothing of it fails`, !view.states.some(({ missing }) => missing?.length), { said: said(view) });
      view.close();
    }
    // The window gets smaller while it is open.
    const view = open();
    await view.shows(wants('close', ['bit'])); const { s } = view.me('bit');
    Object.assign(view.menu.style, { width: '586px' }); view.menu.querySelector('.stage').style.height = '202px';
    check('another size of the window: it lies over the place again, and is drawn for it', await until(() => view.me('bit').s < s && Math.abs(view.me('bit').x - view.size()[0] / 2) < 2) && Math.abs(view.frame().getBoundingClientRect().height - 202) < 1, { s, now: view.me('bit').s, x: view.me('bit').x });
    view.close();
  },

  async tries() {
    const view = open(), { win } = view;
    await view.shows(wants('close', ['bit']));
    const x = view.me('bit').x, states = view.states.length, took = mark();
    view.put(wants('close', [['bit', { skin: 'gold' }]]));
    check('a skin is on at once', await until(() => view.me('bit').look.id === 'gold', 1000), { ms: took() });
    view.put(wants('close', [['bit', { outfit: { head: 'crown', body: 'none' } }]]));
    check('a hat, too, and the skin is off again', await until(() => view.me('bit').outfit.head === 'crown' && view.me('bit').look.id === 'original', 1000));
    check('... nobody moved for it, or was out of sight', view.me('bit').x === x && view.states.length === states, { said: said(view) });
    await view.shows(wants('chute', ['bit']));
    view.put(wants('chute', [['bit', { parachute: { color: 'gold', pattern: 'stripes' } }]]));
    check('a parachute in other colors', await until(() => view.me('bit').parachute.pattern === 'stripes', 1000));
    // One after the other, faster than anybody can see: the last one counts.
    for (const skin of ['gold', 'original', 'gold', 'original', 'gold']) view.put(wants('close', [['bit', { skin }]]));
    check('of many at once the last one stays', await until(() => view.last().state === 'shown' && view.me('bit').look.id === 'gold') && (await pause(400), view.me('bit').look.id === 'gold'));
    check('nothing of it was blocked by its own policy', !win().seen.blocked.length, { blocked: win().seen.blocked.join() });
    view.close();
  },

  async row() {
    const view = open(), sign = () => { const node = view.host.querySelector('.little-name'); return node.hidden ? null : node.textContent; };
    await view.shows(wants('line', ['clawd', 'bit', 'fox'], { pick: true })); await pause(500);
    const [x, y] = middle(view.me('fox'));
    point(view, 'pointermove', x, y);
    check('the pointer on one: its name is over it, and it can be clicked', await until(() => sign() === designs.fox.name, 1500) && getComputedStyle(view.host).cursor === 'pointer', { sign: sign() });
    const { left, width } = view.host.querySelector('.little-name').getBoundingClientRect(), from = view.host.getBoundingClientRect().left;
    check('... in the middle over it', Math.abs(left + width / 2 - from - x) < 12, { name: left + width / 2 - from, x });
    point(view, 'pointerdown', x, y); point(view, 'click', x, y);
    check('a click on it leads to its page', await until(() => view.picks.join() === 'fox', 1500), { picks: view.picks.join() });
    point(view, 'pointerdown', x - 60, y); point(view, 'click', x, y); await pause(300);
    check('something pulled over it doesn\'t', view.picks.length === 1);
    point(view, 'pointermove', 3, 3);
    check('beside them there is no name', await until(() => sign() === null, 1500));
    point(view, 'pointerdown', 3, 3); point(view, 'click', 3, 3); await pause(300);
    check('... and a click leads nowhere', view.picks.length === 1);
    const { left: l, top: t } = view.host.getBoundingClientRect(), under = document.elementFromPoint(l + x, t + y);
    check('the frame takes nothing itself: what is over it is the menu\'s', under && under.tagName !== 'IFRAME' && view.menu.contains(under), { under: under?.className || under?.tagName });
    for (const key of ['bugs', 'fights', 'parties']) {
      const { played, reason } = await view.picture.play(null, key);
      check(`together: ${key}`, played, { reason });
      const back = await until(() => view.last().state === 'shown' && view.them().length === 3 && view.them().every(me => me.anchor && me.activity === 'still'), 4000); await pause(300);
      const xs = view.them().map(me => Math.round(me.x));
      check('... and they stand in their places again', back && xs.toSorted((a, b) => a - b).join() === xs.join() && Math.abs(view.me('fox').x - x) < 20, { xs: xs.join(), x });
    }
    const evil = () => view.them().filter(me => me.evil).map(me => me.design.id).join(), hunts = view.picture.play(null, 'evil');
    const turned = await until(evil, 12000), who = evil(); await pause(800);
    view.picture.halt();
    const { reason } = await hunts;
    let again = ''; for (let i = 0; i < 6; i++) { await pause(400); again ||= evil(); }
    check('one turns evil, and is itself again as soon as that is ended', turned && reason === 'replaced' && !again, { who, reason, again });
    view.close();
  },

  async moves() {
    // One that somebody made: only those go by the ways to travel that everyone shares.
    const made = 'my-abcdefghijkl';
    designs[made] = { ...designs.bit, id: made, name: 'Nova', moves: { ...designs.bit.moves, travel: [] } };
    const view = open(), moves = [
      ['a walk', 'bit', 'near', {}, s => s.x > 200], ['a trip through the air', 'bit', 'scatter', {}, s => s.up > 60], ['a trip by jetpack', made, 'jetpack', {}, s => s.up > 60], ['a nap', 'bit', 'nap', {}, s => s.slept], ['the deck chair', 'bit', 'lounge', {}, s => s.up > 20],
      ['something in its free time', 'clawd', null, {}, () => true], ['an attack', 'bit', 'attack', {}, s => s.pest], ['one move of an attack made of several', 'ares', 'attack', { attack: null }, s => s.pest],
      ['down by parachute', made, 'parachute', {}, s => s.chute], ['a duel', 'fox', 'fight.duel', {}, s => s.others.has('bit')], ['the last resort', 'ares', 'fight.ultra', {}, s => s.others.has('bit') && s.sat], ['something with a friend', 'fox', 'tailtap', {}, s => s.others.has('bit')], ['with the pointer', 'cat', 'pointer', {}, s => s.arrow],
    ];
    for (const [what, id, asked, how, saw] of moves) {
      if (!await view.shows(wants('wide', [id]))) { check(`${what}: the scene comes`, false, { said: said(view) }); continue; }
      await pause(300);
      const seen = { x: 0, up: 0, slept: false, sat: false, pest: false, arrow: false, others: new Set() }, start = view.me(id).x, key = asked ?? designs[id].moves.idle.find(name => !['quarrel'].includes(name)), took = mark();
      if (how.attack === null) how.attack = view.win().ability(designs[id].moves.attack).moves.at(-1).id;
      const look = setInterval(() => {
        const me = view.me(id);
        if (!me) return;
        Object.assign(seen, { x: Math.max(seen.x, Math.abs(me.x - start)), up: Math.max(seen.up, 266 - me.y), slept: seen.slept || !!me.sleeping, pest: seen.pest || [...view.win().things].some(({ kind }) => kind === 'pest'), chute: seen.chute || me.chute > 0, arrow: seen.arrow || !view.win().document.getElementById('pointer').hidden });
        for (const { design, pose } of view.them()) if (design.id !== id) { seen.others.add(design.id); seen.sat ||= !!pose.sit; }
      }, 30);
      const { played, reason } = await Promise.race([view.picture.play(id, key, how), pause(45000).then(() => ({ reason: 'never over' }))]);
      clearInterval(look);
      check(`${what} (${id}, ${key}${how.attack ? ` ${how.attack}` : ''}) plays, and says when it's over`, played && saw(seen), { ms: took(), reason, ...seen, others: [...seen.others].join() });
      if (reason === 'never over') view.picture.halt();
      check('... and it is alone again', await until(() => view.them().length === 1 && view.me(id)?.anchor, 3000), { them: view.them().map(me => me.design.id).join() });
    }
    await view.shows(wants('wide', ['bat']));
    const cannot = await view.picture.play('bat', 'dangle');
    check('one that needs more of a screen: it says so before and when it\'s asked for', !view.picture.shows('bat', 'dangle') && view.picture.shows('bat', 'nap') && !cannot.played && cannot.reason === 'elsewhere', cannot);
    check('one there isn\'t', (await view.picture.play('bat', 'no-such-move')).reason === 'unknown');
    const long = view.picture.play('bat', 'nap'); await pause(1500);
    view.picture.halt();
    check('ended from outside, it says that, and it stands', (await long).reason === 'replaced' && await until(() => view.me('bat')?.anchor && !view.me('bat').sleeping, 3000));
    // Straight from a move that was ended to the parachutes, without another scene between.
    const walk = view.picture.play('bat', 'near'); await pause(700);
    view.picture.halt(); await walk;
    const hangs = await view.shows(wants('chute', ['bat'])); await pause(500);
    check('ended, and its parachutes at once: it hangs under one', hangs && view.me('bat').chute === 1 && view.me('bat').y < view.size()[1] - 18, { chute: view.me('bat').chute, y: view.me('bat').y });
    await view.shows(wants('wide', ['bat']));
    const other = view.picture.play('bat', 'near'); await pause(500);
    const came = await view.shows(wants('close', ['fox']));
    check('another page in the middle of one', came && !(await other).played && view.them().length === 1, { said: said(view) });
    view.close();
  },

  // The page around the picture never waits for it.
  async still() {
    const without = open(SIZES.large, { scene: null }), failed = [], { error } = console;
    console.error = (...said) => { failed.push(said.map(one => one?.stack ?? String(one)).join(' ')); error(...said); };
    without.put(wants('close', ['bit'])); await pause(50);
    const bare = without.pixels();
    without.put(wants('close', [['bit', { skin: 'gold', outfit: { head: 'crown', body: 'none' } }]])); await pause(50);
    const worn = without.pixels();
    check('without a frame there is a still picture, and what is tried on is in it', without.isStill() && bare.painted > 3000 && worn.text !== bare.text && worn.painted > bare.painted, { bare: bare.painted, worn: worn.painted });
    check('... no move can be shown, and it says so', !without.picture.lives && (await without.picture.play('bit', 'nap')).reason === 'still');
    without.put(wants('line', FIFTEEN, { size: 5, pick: true })); await pause(50);
    const all = without.pixels(), { width } = without.host.getBoundingClientRect();
    const named = new Map();                                   // name -> from where to where the pointer was on it (down to the floor: Clawd is only 15 high here)
    for (let x = 4; x < width; x += 8) for (let y = 20; y < 266; y += 6) { point(without, 'pointermove', x, y); const { hidden, textContent: its } = without.host.querySelector('.little-name'); if (!hidden) named.set(its, [named.get(its)?.[0] ?? x, x]); }
    const absent = FIFTEEN.map(id => designs[id].name).filter(its => !named.has(its));
    check('... in a row all are there, and each says its name', all.painted > bare.painted / 2 && !absent.length, { absent: absent.join(), width, painted: all.painted, bare: bare.painted, named: [...named].map(([its, [from, to]]) => `${its} ${from}-${to}`).join(), failed });
    const { x, y } = (() => { for (let x = 4; x < width; x += 8) { point(without, 'pointermove', x, 250); if (!without.host.querySelector('.little-name').hidden) return { x, y: 250 }; } return { x: 0, y: 0 }; })();
    point(without, 'pointerdown', x, y); point(without, 'click', x, y);
    check('... a click', await until(() => without.picks.length === 1, 500), { picks: without.picks.join() });
    without.put(wants('chute', ['bit'])); await pause(50);
    check('... under its parachute', without.pixels().painted > bare.painted / 3);
    console.error = error;
    check('... and all of them could be drawn', !failed.length, { failed });
    without.close();
    // One that never comes: its page can't be had.
    const real = HTMLIFrameElement.prototype, src = Object.getOwnPropertyDescriptor(real, 'src');
    Object.defineProperty(real, 'src', { ...src, set(value) { src.set.call(this, value.replace('scene.html', 'nowhere.html')); } });
    const never = open();
    never.put(wants('close', ['bit'])); await pause(400);
    check('with a frame that never comes there is the still picture at once', never.isStill() && never.pixels().painted > 3000 && (await never.picture.play('bit', 'nap')).reason === 'still', { said: said(never) });
    Object.defineProperty(real, 'src', src);
    never.close();
    // One that is lost: it doesn't answer any more. Another comes by itself, with all of it.
    const lost = open();
    await lost.shows(wants('line', ['bit', 'fox'])); await pause(200);
    const first = lost.frame();
    lost.picture.play(null, 'parties');
    first.contentWindow.postMessage = () => {};
    first.contentWindow.location.replace('about:blank');
    check('a frame that is lost: the still picture is there', await until(lost.isStill, 9000) && lost.pixels().painted > 1000, { said: said(lost) });
    check('... and then another frame, with all of them', await until(() => !lost.isStill() && lost.frame() !== first && lost.them().length === 2, 20000), { said: said(lost) });
    lost.close();
    // Everybody in it is wrong.
    const wrong = open(SIZES.large, { check: async () => { throw new Error('no'); } });
    wrong.put(wants('close', ['bit']));
    check('one that isn\'t let into the frame is there in a still picture', await until(() => wrong.last()?.state === 'shown', 15000) && wrong.isStill() && wrong.pixels().painted > 3000, { said: said(wrong) });
    wrong.close();
    const broken = { ...designs.fox, id: 'fox', body: { ...designs.fox.body, eyes: [null] } }, some = open();
    some.put({ scene: 'line', cast: [one('bit'), { id: 'fox', design: broken, settings: {} }], size: 5 });
    check('one that can\'t be drawn is missing and named, and the other one is there', await until(() => some.last()?.state === 'shown' && some.last().missing.join() === 'fox', 15000) && !some.isStill() && some.me('bit'), { said: said(some) });
    some.close();
  },

  async rights() {
    const view = open(), bit = wants('close', ['bit']);
    await view.shows(bit);
    const win = view.win(), { app, headers, call } = win.first, answer = await call;
    check("the app's functions are gone or can't send anything when the first module runs", app === 'undefined' && headers === 'undefined' && answer === 'refused' && !win.seen.reached.length, { app, headers, answer, reached: win.seen.reached.join() });
    check('nothing the picture does is blocked by its own policy', !win.seen.blocked.length, { blocked: win.seen.blocked.join() });
    const elsewhere = `http://localhost:${location.port}/runtime/index.js`;
    const here = await fetch(elsewhere).then(r => r.ok, () => false), there = await win.fetch(elsewhere).then(() => true, () => false);
    check('the frame reaches no other address: its policy blocks it', here && !there && await until(() => win.seen.blocked.length === 1), { here, there, blocked: win.seen.blocked.join() });
    check('it keeps nothing in the browser', !localStorage.length && !sessionStorage.length && !document.cookie, { kept: Object.keys(localStorage).join() });
    const policy = async file => (await (await fetch(file)).text()).match(/Content-Security-Policy" content="([^"]*)"/)?.[1];
    check('its policy is that of the editors\' preview', await policy('/maker/scene.html') === await policy('/maker/stage.html'));
    for (const [who, host] of [['another origin', 'localhost'], ['another window', location.hostname]]) {
      const stranger = document.createElement('iframe');
      let arrived = false;
      addEventListener('message', ({ data }) => { if (data === 'stranger ready') arrived = true; });
      stranger.src = `http://${host}:${location.port}/tools/webkit/stage-stranger.html`;
      document.body.append(stranger);
      if (!await until(() => arrived)) { check(`a page from ${who} opens`, false); continue; }
      const number = Number(new URL(view.frame().src).hash.slice(1)), its = [...Array(frames.length).keys()].find(i => frames[i] === win), states = view.states.length;
      let heard = 0;
      const count = () => { heard++; };
      win.addEventListener('message', count); addEventListener('message', count);
      const say = (to, message) => stranger.contentWindow.postMessage({ to, message }, '*');
      say('page', { stage: number, type: 'failed', id: 'bit', text: 'made up' });
      say(its, { stage: number, type: 'wear', id: 'bit', settings: { skin: 'gold' } });
      say(its, { stage: number, type: 'dress', values: { stage: '#FF0000' } });
      await until(() => heard >= 3, 3000); await pause(500);
      check(`messages from ${who} do nothing`, heard >= 3 && view.states.length === states && view.me('bit').look.id === 'original' && win.getComputedStyle(win.document.body).backgroundColor !== 'rgb(255, 0, 0)', { heard, said: said(view), look: view.me('bit').look.id });
      removeEventListener('message', count);
      stranger.remove();
    }
    const number = Number(new URL(view.frame().src).hash.slice(1)), post = (stage, values) => win.postMessage({ stage, type: 'dress', values }, location.origin), color = () => win.getComputedStyle(win.document.body).backgroundColor, was = color();
    post(0, { stage: '#00FF00' }); await pause(200);
    const old = color();
    for (const value of ['url(https://example.com/x)', 'var(--floor)', 'red; --floor: blue', 5, null]) post(number, { stage: value });
    await pause(200);
    const odd = color();
    post(number, { stage: '#00FF00' });
    check('only this frame\'s messages count, and of the look only what is a color', old === was && odd === was && await until(() => color() === 'rgb(0, 255, 0)', 1000), { was, old, odd, now: color() });
    // The check that ships, which this page's pictures don't use.
    const { checkInScene } = await import('/maker/scene-check.shipped.js'), says = design => checkInScene(design).then(({ name }) => name, e => e.code), plain = design => JSON.parse(JSON.stringify(design));
    const answers = [await says(plain(designs.bit)), await says({ ...designs.bit, name: 'Other' }), await says({ ...designs.bit, id: 'nobody' }), await says({ id: '../bit' }), await says(null)];
    check('as it ships it lets the app\'s own companions through unchanged, and nothing else under their names', answers.join() === 'Bit,changed,unknown,unknown,damaged', { answers: answers.join() });
    const slow = [];
    for (const design of Object.values(designs)) { const took = mark(); if (await says(plain(design)) !== design.name) slow.push(`${design.id} refused`); else if (took() > 60) slow.push(`${design.id} ${took()} ms`); }
    check('... each of them', !slow.some(one => one.endsWith('refused')), { slow: slow.join() });
    view.close();
  },

  async rest() {
    const timers = running.timers.size;
    const view = open(), { picture } = view, line = wants('line', ['clawd', 'bit', 'fox']);
    await view.shows(line); await pause(300);
    const { seen } = view.win(), counted = async ms => { const from = seen.frames; await pause(ms); return seen.frames - from; };
    picture.rest(true); await pause(300);
    const covered = await counted(1000);
    check('neither end checks for life while covered', running.timers.size === timers && !seen.intervals.size);
    picture.rest(false);
    check('covered it draws nothing, uncovered it goes on', covered === 0 && await counted(800) > 5, { covered });
    check('both ends check for life again, once each', running.timers.size === timers + 1 && seen.intervals.size === 1);
    picture.put(null, null); await pause(300);
    check('on a page without a picture it draws nothing, and isn\'t seen', await counted(1000) === 0 && getComputedStyle(view.host).visibility === 'hidden');
    check('... and is there again on the next one, without being loaded anew', await view.shows(wants('close', ['fox'])) && view.states.filter(({ state }) => state === 'loading').length === 1, { said: said(view) });
    view.menu.style.marginTop = '4000px'; await pause(800);
    const below = await counted(1000);
    view.menu.style.marginTop = '';
    check('out of sight it draws nothing, in sight again it goes on', below === 0 && await until(async () => await counted(300) > 2), { below });
    view.close();
    window.lessMotion = true;
    const calm = open();
    await calm.shows(wants('chute', ['bit'])); await pause(600);
    const at = [calm.me('bit').x, calm.me('bit').y]; await pause(900);
    check('with less motion it hangs still', [calm.me('bit').x, calm.me('bit').y].join() === at.join());
    await calm.shows(wants('wide', ['bit']));
    check('... and a move that is asked for plays all the same', (await calm.picture.play('bit', 'dance.sway')).played);
    window.lessMotion = false;
    calm.close();
  },

  async cost() {
    // How late a timer comes that wants to come every 4 ms, as a share of the time: what the page itself can't use.
    const busy = async ms => { let late = 0, was = performance.now(); const end = was + ms; while (performance.now() < end) { await pause(4); const now = performance.now(); late += Math.max(0, now - was - 8); was = now; } return Math.round(100 * late / ms); };
    const alone = await busy(2000), view = open(), took = mark(), there = await view.shows(wants('line', FIFTEEN, { size: 5 }), 30000), ms = took();
    await pause(1000);
    const standing = await busy(3000), { seen } = view.win(), from = seen.frames; await pause(1000);
    const frames = seen.frames - from, slide = mark();
    for (const size of [2, 3, 4, 5, 6, 7, 8, 6, 4, 5]) { view.put(wants('line', FIFTEEN, { size })); await pause(30); }
    await until(() => view.last().state === 'shown'); await pause(100);
    check('fifteen of them come, and the page has its time', there && standing < 60, { ms, 'late, alone': `${alone} %`, 'late, with fifteen': `${standing} %`, frames, 'ten sizes': slide() });
    view.close();
  },

  async close() {
    const timers = running.timers.size, listeners = running.listeners, SLOT = Symbol.for('companions.runtime');
    let shown = 0, ended = 0;
    for (let i = 0; i < 10; i++) {
      const view = open();
      if (i % 5 !== 4) shown += await view.shows(wants('close', [i % 2 ? 'bit' : 'jellyfish']), 15000); else view.put(wants('close', ['bit']));   // (now and then it's closed while it loads)
      const win = view.win();
      view.close(); await pause(60);
      if (!win?.[SLOT]) ended++;
    }
    check('opened and closed ten times, nothing is left', shown === 8 && ended === 10 && !frames.length && !document.querySelector('.little') && running.timers.size === timers && running.listeners === listeners, { shown, ended, frames: frames.length, timers: running.timers.size - timers, listeners: running.listeners - listeners });
  },

  async every() {
    const view = open(), who = new URLSearchParams(location.search).get('who')?.split(',') ?? Object.keys(designs), nothing = [], count = { moves: 0, companions: 0, others: 0 };
    for (const id of who) {
      if (!await view.shows(wants('wide', [id]), 20000)) { nothing.push(`${id}: not there`); continue; }
      count.companions++;
      const { moves = {} } = designs[id], ability = view.win().ability(moves.attack), own = ability?.moves ?? [], trips = [moves.travel ?? []].flat(), idles = [moves.idle ?? []].flat();
      const keys = ['near', 'nap', 'lounge', 'chair', 'text', 'lean', 'jetpack', 'hook', 'wormhole', 'skywindows', 'parachute', 'pointer', 'attack', 'fight.duel', 'fight.ultra', 'fight.beds', ...trips, ...idles, ...own.map(one => `attack.${moves.attack}.${one.id}`)];
      const { show, plainOnes, watches, onlyA, strikes } = view.win(), me = view.me(id), plain = await plainOnes(show, me);
      for (const key of keys) {
        if (!view.picture.shows(id, key)) continue;
        const one = own.length > 1 && own.find(({ id: its }) => key === `attack.${moves.attack}.${its}`), ran = one ? await strikes(ability) : null, seen = watches(show, me);
        const { played, reason } = await Promise.race([view.picture.play(id, key), pause(20000).then(() => ({ reason: 'never over' }))]);
        ran?.over();
        const its = seen();
        if (played) count.moves++; else if (reason === 'unknown') { count.others++; continue; }   // (it doesn't have that one)
        else { nothing.push(`${id} ${key}: ${reason}`); if (reason === 'never over') view.picture.halt(); continue; }
        // Played, but as another one?
        if (ran && String([...ran.ran]) !== one.id) nothing.push(`${id} ${key}: comes out as ${[...ran.ran].join(' and ') || 'another'}`);
        const only = trips.includes(key) || idles.includes(key) ? onlyA(plain, me, key, its) : null;
        if (only) nothing.push(`${id} ${key}: only ${only}`);
      }
    }
    check(`every move of ${count.companions} companions: ${count.moves} played, ${count.others} asked for that they don't have`, !nothing.length && count.companions > 0 && count.moves > 5 * count.companions, { nothing: nothing.join(', ') });
    view.close();
  },
};
const asked = new URLSearchParams(location.search).getAll('part');
for (const [name, part] of Object.entries(PARTS)) {
  if (asked.length ? !asked.includes(name) : name === 'every') continue;
  try { await part(); } catch (e) { check(`${name}: ${e.message}`, false, { stack: String(e.stack).slice(0, 300) }); }
}
return JSON.stringify(results);
