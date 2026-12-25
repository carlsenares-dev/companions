// What a page redraws under the companions, for check-world.mjs: it runs in web/test/world/redraw.html, once for each way
// to scroll ('fall' and 'ride'), and returns a list of problems. Uses the check's own helpers (window.__t).
//
// First what the world says right after a change, in the same task, so before any discovery: the lines that are still
// there, under the same ids. Then the companions: on their way to a line, sitting on it, walking along it.
export async function redrawChecks(ride) {
  const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
  try {
    const { travelTo, arrive, baseOf } = await import('/engine/travel.js');
    const { discoverLedges } = await import('/engine/world.js');
    const { runtime, world } = __world, $ = q => document.querySelector(q);
    const list = $('#list'), whole = document.querySelector('#content').innerHTML;
    const settled = () => __t.sleep(700);                    // (longer than the page world waits between two discoveries)

    // ---------- what the world says ----------
    // The spots of these elements: { id: 'x1 x2 y' }.
    const spots = (...els) => Object.fromEntries(els.flatMap(el => __t.of(el)).map(s => [s.id, [s.x1, s.x2, s.y].map(Math.round).join(' ')]));
    const numbers = els => els.map(el => __t.id(el)).join();
    // Does `act` and compares the spots of what els() gives before and after it: at once, and after the next discovery.
    async function same(what, act, els) {
      await settled();
      const was = spots(...els()), ids = numbers(els()), { scans } = world.stats();
      ok(Object.keys(was).length >= els().length, `${what}: they all have spots before (${JSON.stringify(was)})`);
      await act();
      await null;
      const now = spots(...els()), discovered = world.stats().scans !== scans;
      ok(!discovered, `${what}: this looked before a discovery`);
      ok(JSON.stringify(now) === JSON.stringify(was) && numbers(els()) === ids, `${what}: the same spots at once (${JSON.stringify(was)} -> ${JSON.stringify(now)})`);
      await settled();
      ok(JSON.stringify(spots(...els())) === JSON.stringify(was) && numbers(els()) === ids, `${what}: the same spots after a discovery (${JSON.stringify(was)} -> ${JSON.stringify(spots(...els()))})`);
      ok(!__t.invariants().length, `${what}: ${__t.invariants().join(', ')}`);
    }
    const entries = () => [...list.children];
    await same('a list drawn anew by innerHTML', () => { list.innerHTML = String(list.innerHTML); }, entries);
    await same('a list drawn anew one by one', () => { const again = entries().map(li => li.cloneNode(true)); while (list.lastChild) list.lastChild.remove(); for (const li of again) list.append(li); }, entries);
    await same('a card replaced by a copy', () => $('#card').replaceWith($('#card').cloneNode(true)), () => [$('#card'), $('#card h2'), $('#card p')]);
    await same('a card taken out and a copy put back before anybody looked', async () => { const card = $('#card'), again = card.cloneNode(true); card.remove(); await null; $('#around').append(again); }, () => [$('#card'), $('#card h2'), $('#card p')]);
    await same('what clips a card replaced by a copy', () => $('#around').replaceWith($('#around').cloneNode(true)), () => [$('#card'), $('#card h2'), $('#card p')]);
    await same('another box around the same card', () => { const box = $('#around').cloneNode(false); box.title = 'another'; box.append(...$('#around').childNodes); $('#around').replaceWith(box); }, () => [$('#card'), $('#card h2'), $('#card p')]);
    await same('all of the page drawn anew', () => { $('#content').replaceWith($('#content').cloneNode(true)); }, () => [$('#title'), ...$('#list').children, $('#card'), $('#text')]);
    const inner = () => $('#open-card').shadowRoot.querySelector('h3');
    await same('a heading in a shadow root', () => inner().replaceWith(inner().cloneNode(true)), () => [inner()]);
    const likeIt = () => { const again = document.createElement('open-card'); again.id = 'open-card'; $('#open-card').replaceWith(again); };
    await same('a web component replaced by its like', likeIt, () => [$('#open-card'), inner()]);
    // The shadow roots of the ones that left the page are let go of.
    const { roots } = world.stats();
    for (let i = 0; i < 4; i++) { likeIt(); await settled(); }
    ok(world.stats().roots <= roots, `a component replaced four times: no more shadow roots are held than before (${roots} -> ${world.stats().roots})`);
    // A form whose fields are named like the DOM's own properties: form.parentNode is a field of it there.
    const words = () => $('#form p');
    await same('a form with fields named parentNode and isEqualNode, replaced by a copy', () => $('#form').replaceWith($('#form').cloneNode(true)), () => [words()]);
    await same('a change right in such a form', () => $('#form').append(document.createComment('a change')), () => [words()]);
    // Changes wait for the next look, but not without end: past a limit they are taken at once.
    const entry = () => $('#list').firstChild, entryId = __t.id(entry()), again = n => { for (let i = 0; i < n; i++) entry().replaceWith(entry().cloneNode(true)); };
    await __t.frames(2);
    again(20);
    await null;
    const few = world.stats().waiting;
    again(1500);
    await null;
    ok(few > 0 && world.stats().waiting === 0, `many changes before a look don't wait (${few} waited after 20 of them, ${world.stats().waiting} after 1500 more)`);
    ok(__t.id(entry()) === entryId && __t.has(entry(), ':t0'), 'an entry replaced 1520 times before a look keeps its id and its line');
    $('#content').innerHTML = whole;
    await settled();
    const items = () => [...$('#list').children], at = (el, spot = ':t0') => __t.of(el).find(s => s.id.endsWith(spot));

    // An entry goes from a list drawn anew: the others keep theirs, whatever they say, and move up.
    let ids = items().map(li => __t.id(li));
    $('#list').innerHTML = items().filter((_, i) => i !== 1).map(li => li.outerHTML).join('');
    await null;
    ok(numbers(items()) === [ids[0], ids[2], ids[3], ids[4]].join() || numbers(items()) === [ids[0], ids[1], ids[3], ids[4]].join(), `an entry less: the others keep their ids (${ids} -> ${numbers(items())})`);
    ok(items().every(li => at(li)), 'an entry less: the others have their lines');
    // One that differs is another one, and so is an equal one somewhere else.
    ids = items().map(li => __t.id(li));
    const other = document.createElement('li'); other.textContent = 'Something else';
    items()[0].replaceWith(other);
    await null;
    ok(__t.id(other) !== ids[0] && !__t.snap().surfaces.some(s => s.id.startsWith(ids[0] + ':')), 'an entry that differs is another one');
    // Taken out after an entry that stays, and an equal one put in before it: another one, or whoever is on it would jump.
    $('#content').innerHTML = whole;
    await settled();
    const [, , , stays, last] = items(), lastId = __t.id(last), staysId = __t.id(stays), put = last.cloneNode(true);
    last.remove(); stays.before(put);
    await null;
    ok(__t.id(put) !== lastId && __t.id(stays) === staysId && !__t.snap().surfaces.some(s => s.id.startsWith(lastId + ':')), `an equal entry on the other side of one that stayed is another one (${lastId} -> ${__t.id(put)})`);
    const text = $('#text'), textId = __t.id(text), moved = text.cloneNode(true);
    text.remove(); $('#elsewhere').append(moved);
    await null;
    ok(__t.id(moved) !== textId, 'an equal one elsewhere on the page is another one');
    await settled();
    // The element itself, moved into another part of the page: it stays what it was.
    const card = $('#card'), cardId = __t.id(card);
    $('#elsewhere').append(card);
    await settled();
    ok(__t.id(card) === cardId && __t.has($('#card h2'), ':t0'), 'a card moved elsewhere on the page keeps its id and its lines');
    $('#content').innerHTML = whole;
    await settled();

    // New text in the same element, longer or shorter: at once its lines are what the next discovery says, too.
    const p = $('#text'), end = () => { const r = document.createRange(); r.selectNodeContents(p); return Math.max(...[...r.getClientRects()].map(q => q.right)); };
    const long = 'These are a few more words than before, enough of them for a second line in this narrow column, and then again a few. '.repeat(2);
    for (const [what, words, write] of [['shorter', 'A few words.', () => { p.textContent = 'A few words.'; }], ['longer', 'These are a few more words than before.', () => { p.innerHTML = 'These are <b>a few more</b> words than before.'; }],
      ['much longer', long, () => { p.textContent = long; }], ['short again', 'A few words.', () => { p.textContent = 'A few words.'; }], ['longer in the same text node', 'A few words more.', () => { p.firstChild.data = 'A few words more.'; }]]) {
      const { scans } = world.stats();
      write();
      await null;
      const now = JSON.stringify(spots(p)), seat = at(p);
      ok(world.stats().scans === scans && p.textContent === words, `a text got ${what}: this looked before a discovery`);
      ok(words === long ? !seat : seat && Math.abs(seat.x1 - end() - 3) < 1.5, `a text got ${what}: its line ends there at once (${seat?.x1} for ${end()})`);
      await settled();
      ok(JSON.stringify(spots(p)) === now, `a text got ${what}: a discovery says the same (${now} -> ${JSON.stringify(spots(p))})`);
    }
    // A script can nest more elements in a text than a page's HTML has: that text has no line then, and all others are there.
    const top = document.createElement('b'), others = () => [$('#title'), ...items(), $('#fixed')], those = spots(...others());
    let within = top;
    for (let i = 0; i < 3000; i++) within = within.appendChild(document.createElement('b'));
    within.append('deep down');
    p.replaceChildren(top);
    for (const when of ['at once', 'after a discovery']) {
      await null;
      ok(!__t.of(p).length && JSON.stringify(spots(...others())) === JSON.stringify(those), `elements nested 3,000 deep in a text, ${when}: only its line goes`);
      await settled();
    }
    p.textContent = '';
    await null;
    ok(!__t.of(p).length, 'an empty text has no lines');
    // (In a box that keeps its size nothing else says that the line went.)
    const fixed = $('#fixed'), had = __t.of(fixed).length, size = JSON.stringify(__t.rect(fixed)), { scans: before } = world.stats();
    fixed.textContent = '';
    await null;
    ok(had && !__t.of(fixed).length && JSON.stringify(__t.rect(fixed)) === size && world.stats().scans === before, `a text that goes from a box of fixed height leaves no line, at once (${had} before, ${__t.of(fixed).length} after)`);
    $('#content').innerHTML = whole;
    await settled();

    // ---------- the companions ----------
    const [me, friend] = runtime.inspect.cast;
    const ledge = id => discoverLedges().find(l => l.id === id), idOf = (el, spot) => __t.id(el) + spot;
    const seat = async (el, spot = ':t0', part = 0) => {     // in from the end of the line, as far as a companion needs
      await __t.until(() => ledge(idOf(el, spot)), 2000);
      const l = ledge(idOf(el, spot));
      if (!l) throw new Error(`no ${spot} spot on "${el.textContent}" at ${JSON.stringify(__t.rect(el))}, only ${__t.of(el).map(s => s.id)}`);
      const g = l.geom(), half = 9 * me.s;
      return { ledge: l, dx: half + (g.x2 - g.x1 - 2 * half) * part, rest: 'stand' };
    };
    const sit = async (who, el, spot, part) => { const place = await seat(el, spot, part); runtime.commands.run(who, async () => { arrive(who, place); }, { snap: false }); await __t.sleep(120); return place.ledge.id; };
    const on = who => (who.anchor && !who.moving ? baseOf(who.anchor).id : null);
    const redraw = () => { const l = $('#list'); l.innerHTML = String(l.innerHTML); };

    // Two sit on entries that say the same while the list is drawn anew every 50 ms; it's scrolled a little meanwhile.
    $('#list').scrollIntoView({ block: 'center' });
    await settled();
    const mine = await sit(me, items()[1]), theirs = await sit(friend, items()[4]);
    let kept = true;
    for (let i = 0; i < 24; i++) {
      redraw();
      if (i % 6 === 3) scrollBy(0, i % 12 === 3 ? 20 : -20);
      await __t.frames(3);
      kept &&= on(me) === mine && on(friend) === theirs && Math.abs(me.y - at(items()[1]).y) < 2 && Math.abs(friend.y - at(items()[4]).y) < 2;
    }
    ok(kept, `sitting on entries of a list that is drawn anew: they stay (${on(me)}, ${on(friend)} for ${mine}, ${theirs})`);

    // On its way to a line while the list is drawn anew, and its text changed.
    for (const [what, act] of [['the list is drawn anew', redraw], ['the text gets longer', () => { const li = items()[4]; li.textContent = 'The same words and a few more'; }], ['the text gets shorter', () => { items()[4].textContent = 'The same'; }]]) {
      await sit(me, items()[0]); await sit(friend, items()[2]);
      const goal = await seat(items()[4]);
      let under = 0, arrived = false;
      runtime.commands.run(me, async g => { await travelTo(goal, g, 'hop'); arrived = true; });
      for (let i = 0; i < 240 && !arrived; i++) { await __t.frames(1); if (me.moving && me.dest && ++under % 8 === 4) act(); if (!me.moving && under) break; }
      await __t.frames(3);
      ok(under > 4 && arrived && on(me) === goal.ledge.id && Math.abs(me.y - at(items()[4]).y) < 2, `on its way while ${what}: it gets there (${under} frames under way, on ${on(me)} for ${goal.ledge.id})`);
    }
    // Along a heading that is replaced by its copy.
    scrollTo(0, 0);
    await settled();
    await sit(me, $('#title'), ':h', 0);
    const far = await seat($('#title'), ':h', 1);
    let along = 0, there = false;
    runtime.commands.run(me, async g => { await travelTo(far, g, 'walk'); there = true; });
    for (let i = 0; i < 600 && !there; i++) { await __t.frames(1); if (me.along && ++along % 10 === 5) $('#title').replaceWith($('#title').cloneNode(true)); if (!me.moving && along) break; }
    await __t.frames(3);
    ok(along > 10 && there && on(me) === far.ledge.id, `walking along a heading that is replaced by its copy: it gets there (${along} frames along it, on ${on(me)} for ${far.ledge.id})`);

    // The entry somebody sits on goes from the list, or its text does: it leaves, and the one on the next entry stays there.
    for (const [what, act, where = () => items()[3]] of [['its entry goes', () => { $('#list').innerHTML = items().filter((_, i) => i !== 3).map(li => li.outerHTML).join(''); }], ['its text goes', () => { items()[3].textContent = ''; }],
      ['its text goes from a box of fixed height', () => { $('#fixed').textContent = ''; }, () => $('#fixed')]]) {
      $('#content').innerHTML = whole;
      $('#list').scrollIntoView({ block: 'center' });
      await settled();
      const gone = await sit(me, where()), stays = await sit(friend, items()[4]);
      act();
      await __t.frames(3);
      const moving = on(me) !== gone, still = on(friend) === stays;
      await settled();
      ok(moving && still && on(friend) === stays, `${what}: that one leaves, the other stays (${on(me)}, ${on(friend)} for ${gone}, ${stays}; there: ${JSON.stringify(__t.of(where()).map(q => [q.id, !!q.riding, !!q.covered]))})`);
    }

    // With 'ride' they wait on a line that is scrolled out, also when it's drawn anew meanwhile.
    if (ride) {
      $('#content').innerHTML = whole;
      document.body.style.setProperty('min-height', '3000px');
      scrollTo(0, 0);
      await settled();
      const id = await sit(me, items()[0]);
      scrollTo(0, 1200);
      await __t.frames(4);
      ok(me.riding && on(me) === id, 'scrolled out, it waits on its line');
      redraw();
      await __t.sleep(900);
      redraw();
      await __t.frames(2);
      scrollTo(0, 0);
      await __t.frames(4);
      ok(on(me) === id && Math.abs(me.y - at(items()[0]).y) < 2, `drawn anew while it's scrolled out: it is back on it (${on(me)} for ${id})`);
      // A script of the page that scrolls in a frame of its own, ahead of the look: the browser tells of the scroll
      // only with the next frame, and the line is kept all the same.
      await __t.frames(2);
      const until = performance.now() + 8;
      while (performance.now() < until);                     // (a look this much later measures anew)
      scrollTo(0, 1200);
      const kept = world.snapshot().surfaces.find(s => s.id === id);
      ok(kept?.riding, `scrolled out by a script right before a look: its line is kept at that look (${JSON.stringify(kept ?? null)})`);
      await __t.frames(4);
      ok(me.riding && on(me) === id, 'scrolled out by a script right before a look, it waits on its line');
      scrollTo(0, 0);
      await __t.frames(4);
    }
    // Lists too long to walk through between two frames. One of 3,000 rows drawn anew keeps its lines; in one of 20,000
    // nobody stands for anybody (as if the rows were new), and nothing breaks.
    $('#content').innerHTML = whole;
    scrollTo(0, 0);
    const many = document.createElement('ul'), rows = n => '<li>A row like the others</li>'.repeat(n), titleId = __t.id($('#title'));
    many.className = 'roomy';
    for (const [n, kept] of [[3000, true], [20000, false]]) {
      many.innerHTML = rows(n);
      $('#content').prepend(many);
      scrollTo(0, 0);
      await settled();
      const firstId = __t.id(many.firstChild), had = __t.has(many.firstChild, ':t0');
      many.innerHTML = rows(n);
      await null;
      ok(had && (__t.id(many.firstChild) === firstId) === kept && __t.id($('#title')) === titleId, `a list of ${n} rows drawn anew: its first row is ${kept ? 'the same' : 'a new one'} (${firstId} -> ${__t.id(many.firstChild)})`);
      await settled();
      ok(__t.has(many.firstChild, ':t0') && !__t.invariants().length, `a list of ${n} rows drawn anew: its lines are there after a discovery ${__t.invariants().join(', ')}`);
      many.remove();
    }
  } catch (e) { bad.push(`broke off: ${e.stack || e}`); }
  return bad;
}
