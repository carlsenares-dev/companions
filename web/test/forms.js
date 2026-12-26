// Forms whose fields have the names of the DOM's own properties, for check-world.mjs: both run in web/test/world/forms.html
// and return a list of problems. A form's fields hide its own properties there: form.children is the field "children".

// The companions on the booking form: its lines, headings, fields and buttons are places like any others, and they stay
// where they're put. Uses the check's own helpers (window.__t).
export async function formChecks() {
  const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
  const { arrive, baseOf } = await import('/engine/travel.js');
  const { discoverLedges } = await import('/engine/world.js');
  const { runtime, world } = __world, $ = q => document.querySelector(q), form = $('#booking');
  for (const name of ['children', 'parentElement', 'contains', 'shadowRoot']) ok(form[name] instanceof HTMLElement && form[name].form === form, `form.${name} is a field here`);
  for (const [el, spot] of [['#title', ':h'], ['#stay', ':t0'], ['#nights', ':t0'], ['#room', ':top'], ['#who', ':t0'], ['#names', ':t0'], ['#send', ':top'], ['#last', ':t0']]) {
    $(el).scrollIntoView({ block: 'center' });
    await __t.frames(3);
    ok(await __t.until(() => __t.has(el, spot), 3000), `${el} has its ${spot} spot (${__t.of(el).map(s => s.id)})`);
  }
  // Somebody sits on a line in the form, on a field and on the form's own words, also when the page changes in the form.
  const [me] = runtime.inspect.cast;
  for (const [el, spot] of [['#nights', ':t0'], ['#room', ':top'], ['#booking', ':t0']]) {
    $(el).scrollIntoView({ block: el === '#booking' ? 'start' : 'center' });
    if (el === '#booking') scrollBy(0, -120);
    await __t.sleep(700);
    const id = __t.id(el) + spot, ledge = discoverLedges().find(l => l.id === id);
    if (!ledge) { bad.push(`no ${spot} spot on ${el} for a companion (${__t.of(el).map(s => s.id)})`); continue; }
    runtime.commands.run(me, async () => { arrive(me, { ledge, dx: 9 * me.s, rest: 'stand' }); }, { snap: false });
    await __t.frames(3);
    form.append(document.createComment('a change'));
    $('#names').append(' And one more.');
    const { scans } = world.stats();
    ok(await __t.until(() => world.stats().scans > scans, 2000), `a change in the form is discovered (${el})`);
    ok(me.anchor && baseOf(me.anchor).id === id, `a companion stays on ${el} (${me.anchor && baseOf(me.anchor).id} for ${id})`);
  }
  scrollTo(0, 0);
  await __t.frames(2);
  return bad;
}

// Every name a node of the page has, one after the other: as the name of a field, and with `whole` as the name of the form
// itself (document.body is that form then). A page world finds the same there as with a harmless name, in a form as it is, one
// that scrolls and one that is a fixed bar: at once, scrolled away and back, and after a change. The name it's at is logged, for one that hangs the page.
export async function nameChecks(whole) {
  const bad = [], names = new Set(), { createPageWorld } = await import('/web/page-world.js');
  for (const node of [document, document.createElement('form'), document.createElement('input'), document.createElement('slot'), document.createElement('div').attachShadow({ mode: 'open' })]) {
    for (let proto = node; proto; proto = Object.getPrototypeOf(proto)) for (const name of Object.getOwnPropertyNames(proto)) names.add(name);
  }
  // (A document without these is no use to anybody: the page's own scripts and the companions' engine need them, too.)
  if (whole) for (const name of ['nodeType', 'defaultView', 'createElement', 'createRange', 'querySelector', 'elementsFromPoint', 'addEventListener']) names.delete(name);
  // (A loop up the page that leads in a circle asks for styles without end.)
  const style = window.getComputedStyle.bind(window);
  let asked = 0;
  window.getComputedStyle = (...args) => { if (++asked > 20000) throw new Error('it asks for styles without end'); return style(...args); };
  // (A new form for each name: a form knows its fields by the names they had, too.)
  const place = document.querySelector('main'), overlay = document.querySelector('#companions-test-overlay'), form = document.querySelector('#plain').outerHTML;
  function look(name, kind) {
    place.innerHTML = (whole ? form.replace('<form', `<form name="${name}"`) : form.replace('"guests"', `"${name}"`)).replace('roomy', `roomy ${kind}`);
    const text = place.querySelector('#line'), words = text.firstChild, before = words.data;
    let occupied = [];
    asked = 0;
    const told = [], world = createPageWorld({ exclude: [overlay], riders: () => occupied });
    const tell = () => { const { surfaces, occluders, floor } = world.snapshot(); told.push(surfaces, occluders, floor); return surfaces; };
    try {
      occupied = tell().map(s => s.id);
      for (const el of [text, place.querySelector('#box'), place.firstChild]) {
        const r = Element.prototype.getBoundingClientRect.call(el);
        told.push(world.colorAt(r.left + 5, r.top + 5), world.startIds(el));
      }
      for (const by of [1, 500, -501]) { scrollBy(0, by); tell(); }   // (who is on a spot counts from the look after the first)
      for (const change of ['A line that is longer in a form.', before]) { words.data = change; tell(); }
      return JSON.stringify(told);
    } finally { world.destroy(); scrollTo(0, 0); }
  }
  for (const kind of ['', 'scrolls', 'bar']) {
    const plain = look('guests', kind);
    if (!plain.includes(':t0')) bad.push(`nothing found on the page (${kind})`);
    for (const name of names) {
      console.debug(name);
      try { if (look(name, kind) !== plain) bad.push(`${name}: it finds something else (${kind})`); } catch (e) { bad.push(`${name}: ${e.message}`); }
      await null;
    }
  }
  if (names.size < 300) bad.push(`only ${names.size} names tried`);
  return bad;
}
