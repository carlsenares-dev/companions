// Runs inside menu.html (tools/check-menu.mjs): finding, choosing and undoing things in the menu.
// Returns a JSON list of { what, saw, ok }.
const { one, all, frames, focusOn, words, found, hit, press, size, scroll, speak, dress, onScreen, openAgain, openPage, search } = window.steps;
const results = [];
const check = (what, saw, ok) => results.push({ what, saw: String(saw), ok: Boolean(ok) });
// One part of the checks: an error in it fails it, and the others still run.
async function part(name, run) {
  try { await run(); } catch (error) { check(name, error?.message || error, false); }
}
const shown = node => { const s = getComputedStyle(node), r = node.getBoundingClientRect(); return s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };

// The top bar: nothing in it lies over anything else, and everyone's controls are there once, in
// the bar or at the top of the list.
await part('top bar', async () => {
  for (const code of ['en', 'de', 'es']) {
    await speak(code);
    for (const width of [760, 900, 1040]) {
      await size(width);
      const parts = all('.top .brand, .top .flabel, .top .stepper, .top .seg button, .top .state, .top .pause button').filter(shown).map(node => {
        const { left, width: w } = node.getBoundingClientRect();
        return { name: words(node), left, right: left + Math.max(w, node.scrollWidth) };
      }).sort((a, b) => a.left - b.left);
      const wrong = parts.slice(1).filter((p, i) => p.left < parts[i].right - 0.5).map((p, i) => `“${p.name}” lies over its neighbor`);
      if (parts.at(-1).right > width) wrong.push(`“${parts.at(-1).name}” runs out of the window`);
      for (const button of all('.top button').filter(shown)) if (!hit(button)) wrong.push(`a click on “${words(button)}” misses it`);
      const bigger = all('[data-focus$=":bigger"]').filter(shown).length;
      if (bigger !== 1) wrong.push(`everyone's size is there ${bigger} times`);
      check(`top bar, ${code}, ${width} px`, wrong.join('; ') || (one('.top .everyone button') && shown(one('.top .everyone button')) ? 'all in the bar' : "everyone's controls in the list"), !wrong.length);
    }
  }
  await speak('en');
  await size(1040);
});

// Opening the menu: on a companion that is on screen, in view in the list, with the filter as it was.
const name = () => one('.main h1').textContent;
const filterIs = value => () => focusOn(`filter:${value}`).getAttribute('aria-checked') === 'true';
await part('opening the menu', async () => {
  const inView = id => { const r = focusOn(`roster:${id}`).getBoundingClientRect(), l = one('.list').getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom; };
  await onScreen(['tux', 'clawd']);
  await openAgain();
  check('opens on the first companion of the list that is on screen', name(), name() === 'Clawd');
  check('the list shows it', inView('clawd') ? 'in view' : 'out of view', inView('clawd'));
  await size(760, 520);
  await openAgain();
  const row = focusOn('roster:clawd'), { left, top, bottom } = row.getBoundingClientRect();
  const clear = [top + 2, bottom - 2].every(y => row.contains(document.elementFromPoint(left + 20, y)));
  check("also in the smallest window, clear of its group's name", clear ? 'all of it' : 'covered or out of view', clear);
  await size(1040);
  await openPage('tux');
  check('a companion the host chooses still wins', name(), name() === 'Tux' && inView('tux'));
  await press(focusOn('filter:on'), filterIs('on'));
  await openAgain();
  const filter = one('.filter .on').textContent;
  check('the On screen filter is remembered', filter, filter.startsWith('On screen') && all('.pick').length === 2);
  await press(focusOn('filter:all'), filterIs('all'));
  await onScreen([]);
  await openAgain();
  check('with nobody on screen it opens on Bit', name(), name() === 'Bit');
  await onScreen(['bit', 'clawd']);
});

// The names of the groups and tags: every switch is about what a companion does on its own, so no
// group is called that; the tag names the only companion that can do a thing.
await part('names', async () => {
  await openPage('bit');
  const tooltip = one('.act .sw.on').title, titles = all('.main .card h2').map(words);
  check('no group is named like what every switch means', titles.join(', '), titles.length > 3 && tooltip && !titles.some(title => tooltip.toLowerCase().includes(title.toLowerCase())));
  const tagOf = id => focusOn(`does:${id}`).closest('.act').querySelector('.tag')?.textContent ?? 'no tag';
  check('something only Bit can do says so', tagOf('drip'), tagOf('drip') === 'only Bit');
  check("something Bit and Byte can do doesn't", tagOf('poppixel'), tagOf('poppixel') === 'no tag');
});

// The section buttons: all of them can be read and pressed, a press goes there, and scrolling marks
// every one in turn.
const buttons = () => all('.index button');
const cutOff = () => buttons().filter(b => !shown(b) || !hit(b) || b.scrollWidth > b.clientWidth + 1).map(words);
const markedNow = () => all('.index button.active').map(b => b.dataset.key).join(' and ') || 'none';
await part('section buttons', async () => {
  for (const code of ['en', 'de', 'es', 'ru']) {
    await speak(code);
    for (const [width, height] of [[1040, 744], [760, 520]]) {
      await size(width, height);
      await scroll(one('.main'), 900);   // (the buttons stay at the top)
      const lines = new Set(buttons().map(b => b.offsetTop)).size;
      check(`section buttons, ${code}, ${width} px`, cutOff().map(b => `“${b}” is cut off`).join('; ') || `all ${buttons().length} in view, on ${lines} lines`, buttons().length > 5 && !cutOff().length && lines <= 2);
    }
  }
  await speak('en');
  await size(1040);
  const main = one('.main'), keys = buttons().map(b => b.dataset.key), seen = [];
  for (let top = 0; top < main.scrollHeight - main.clientHeight + 40; top += 40) {
    main.scrollTop = top;
    await frames();
    if (seen.at(-1) !== markedNow()) seen.push(markedNow());
  }
  check('scrolling through a page marks every section in turn', seen.join(' > '), seen.join() === keys.join());
  const wrong = [];
  for (const key of [...keys].reverse()) {
    await scroll(main, key === 'general' ? 600 : 0);
    const from = main.scrollTop;
    await press(focusOn(`index:${key}`), () => main.scrollTop !== from);
    const top = one(`[data-section="${key}"]`).getBoundingClientRect().top;
    if (markedNow() !== key) wrong.push(`${key} marks ${markedNow()}`);
    if (top < one('.index').getBoundingClientRect().bottom - 12 && key !== 'general') wrong.push(`${key} lies under the buttons`);
  }
  check('a press on each marks it and shows it', wrong.join('; ') || keys.join(', '), keys.length > 5 && !wrong.length);
  await scroll(main, 600);
  await press(buttons()[0], () => main.scrollTop < 600);
  check('the first button goes to the top of the page', main.scrollTop, main.scrollTop === 0);
});

// In the smallest window an action's name still has room for whole words.
await part('names of actions', async () => {
  await speak('de');
  await size(760, 520);
  const names = all('.act-text'), widths = names.map(node => node.getBoundingClientRect().width), narrow = Math.min(...widths), blank = names.filter(node => !node.querySelector('.act-label')?.textContent.trim()).length;
  check('room for the names of actions, de, 760 px', `${Math.round(narrow)} px at least, ${names.length} names, ${blank} blank`, names.length > 12 && narrow >= 100 && !blank);
  await speak('en');
  await size(1040);
});

// App settings: its line in the list can be read in every language, and the language is there at once,
// also in the smallest window with many apps in the host's list.
await part('app settings', async () => {
  const LANGUAGES = ['en', 'de', 'es', 'fr', 'pt-BR', 'it', 'ja', 'zh-Hans', 'ko', 'ru'];
  const apps = Array.from({ length: 30 }, (_, i) => `App ${i + 1}`);
  const list = () => apps.map(app => Object.assign(document.createElement('p'), { textContent: app }));
  const { t } = await import('/ui/strings.js');   // (the desktop app's parts, desktop/app/settings.js)
  const titles = { places: 'placesTitle', system: 'systemTitle', licenses: 'licenses' };
  await openAgain({ appSections: Object.entries(titles).map(([key, title]) => ({ key, icon: 'system', title: () => t(title), build: list })) });
  await size(760, 520);
  await press(focusOn('appentry'), () => focusOn('lang:de') !== null);
  const cut = [], cutButtons = [];
  for (const code of LANGUAGES) {
    await speak(code);
    const line = one('.appentry small');
    if (line.scrollWidth > line.clientWidth) cut.push(code);
    if (cutOff().length) cutButtons.push(`${code}: ${cutOff().join(', ')}`);
  }
  check('the line under App settings is cut off in no language', cut.join(', ') || 'none', !cut.length);
  await speak('en');
  const main = one('.main').getBoundingClientRect(), german = focusOn('lang:de').getBoundingClientRect();
  check('the languages are in view when it opens', `${Math.round(german.top - main.top)} of ${Math.round(main.height)} px down`, german.bottom <= main.bottom && hit(focusOn('lang:de')));
  const keys = buttons().map(b => b.dataset.key).join(', ');
  check('it has section buttons too, cut off in no language', cutButtons.join('; ') || keys, keys === 'language, appearance, places, system, licenses' && !cutButtons.length);
  panel.openApp('system');
  await frames();
  const gap = one('[data-section="system"]').getBoundingClientRect().top - (one('.index')?.getBoundingClientRect().bottom ?? main.top);
  check('a host opens it at one of its parts', `${Math.round(gap)} px under the buttons, marks ${markedNow()}`, gap >= 0 && gap < 40 && markedNow() === 'system');
  await openAgain();
  await size(1040);
});

// The page "Make your own" through the host, the same as a click on it in the list.
await part('Make your own', async () => {
  const { createMade } = await import('/maker/companions.js'), { createKept } = await import('/preview/kept.js');
  const made = createMade({ runtime, host: createKept({ setOnScreen: runtime.setOnScreen }) });
  const now = () => `${name()}; ${focusOn('makeentry')?.getAttribute('aria-current')}; ${all('.answer').length} answers; ${one('.companion-settings').dataset.pane}`;
  await openAgain({ made });
  await openPage('tux');
  await press(focusOn('makeentry'), () => name() === 'Make your own');
  const clicked = now();
  await panel.takeFiles([new File(['words'], 'words.txt')]);
  await frames();
  const answers = all('.answer').length;
  await openPage('tux');
  panel.openMake();
  await frames();
  check('a host opens it as a click in the list does, without what came of earlier files', `${now()} (clicked: ${clicked}; ${answers} before)`, answers === 1 && now() === clicked && clicked === 'Make your own; page; 0 answers; page');
  await openAgain();
  await openPage('tux');
  panel.openMake();
  await frames();
  check('without made companions nothing happens', name(), name() === 'Tux' && !focusOn('makeentry') && !one('.make'));
});

// The search finds a companion by what it is, after those found by name.
await part('search', async () => {
  for (const [text, id] of [['penguin', 'tux'], ['owl', 'duo'], ['linux peng', 'tux']]) {
    await search(text);
    check(`search “${text}”`, found().join(', ') || 'nothing', found().includes(id));
  }
  await search('bit');
  await new Promise(done => setTimeout(done, 700));
  const heard = one('.said[role="status"]').textContent;
  const names = all('.pick').map(words), last = names.findLastIndex(name => /bit/i.test(name)), first = names.findIndex(name => !/bit/i.test(name));
  check('names come before descriptions and the count includes both', [names, heard], Number.parseInt(heard, 10) === found().length && first > 0 && last < first && all('.group h3').at(-1).textContent === 'Found in the description');
  await search('enguin');
  check('a description is searched by the start of its words', found().join(', ') || 'nothing', !found().includes('tux'));
  await speak('ja');
  await search('ペンギン');
  check('and anywhere in a language without spaces', found().join(', ') || 'nothing', found().includes('tux'));
  await speak('en');
  await search('');
});

// Empty and shortened answers are true ones.
await part('empty list', async () => {
  await onScreen([]);
  await press(focusOn('filter:on'), filterIs('on'));
  const said = one('.empty')?.textContent ?? 'nothing';
  check('nobody on screen: the list says so', said, said.startsWith('Nobody is on screen'));
  await press(one('.empty button'), filterIs('all'));
  check('and shows all from there', `${found().length} companions, focus on ${document.activeElement.dataset.focus}`, found().length > 50 && document.activeElement.dataset.focus === 'filter:all');
  await onScreen(['clawd']);
  await press(focusOn('filter:on'), filterIs('on'));
  await search('penguin');
  const filtered = one('.empty').textContent;
  await press(one('.empty button'), filterIs('all'));
  check('a search the filter hides says that', `${filtered}: ${found().join(', ')}`, /on screen/i.test(filtered) && found().includes('tux'));
  await search('');
  await onScreen(['bit', 'clawd']);
});
await part('More', async () => {
  const wrong = [], cut = { yes: 0, no: 0 }, { design } = runtime.inspect.all.bit, { about } = design;
  for (const id of Object.keys(runtime.inspect.all)) {
    await openPage(id);
    const text = one('.about'), more = text.nextElementSibling, isCut = text.scrollHeight > text.clientHeight + 1;
    cut[isCut ? 'yes' : 'no']++;
    if (shown(more) !== isCut) wrong.push(id);
  }
  // (Beside scroll bars that take room every one of them can be cut off. This one never is.)
  design.about = 'A block.';
  await openPage('bit');
  const isWhole = one('.about').textContent === 'A block.' && !shown(one('.about').nextElementSibling);
  design.about = about;
  check('More is there exactly where a description is cut off', wrong.join(', ') || `${cut.yes} with it, ${cut.no} without, a short one ${isWhole ? 'without' : 'with it'}`, !wrong.length && cut.yes && isWhole);
});
await part('partners', async () => {
  const opener = 'show:fight.duel:fight.duel', open = () => press(focusOn(opener), () => one('.pop') !== null);
  await openAgain({ showMe: async () => true });
  await openPage('clawd');
  await open();
  const could = runtime.showMe.partners('clawd', 'fight.duel').length, offered = all('.pop .foe:not(.any), .pop .chip').length;
  check('everyone who could take part is offered', `${offered} of ${could}`, could > 20 && offered === could);
  const pop = one('.pop').getBoundingClientRect(), stops = all('.pop .chip').filter(b => b.tabIndex === 0).length;
  check('in a box that scrolls, one stop for the Tab key', `${Math.round(pop.height)} px high, ${stops} stop`, pop.height < 420 && stops === 1);
  // Something elsewhere changes and the menu draws again, while the keyboard is in the list of names.
  const on = () => document.activeElement.dataset.focus ?? document.activeElement.localName;
  const key = (key, node = document.activeElement) => node.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const elsewhere = async () => {
    const drawn = one('.pop');
    runtime.setCompanion('tux', { size: runtime.getCompanion('tux').size ? 0 : 1 });
    await frames();
    if (drawn.isConnected) throw new Error("the menu didn't draw again");
  };
  all('.pop .chip')[0].focus();
  for (let i = 0; i < 40; i++) key('ArrowRight');
  await frames();
  const at = on(), top = Math.round(one('.away').scrollTop);
  await elsewhere();
  const tabbed = all('.pop .chip').filter(b => b.tabIndex === 0).map(b => b.dataset.focus).join(' and ');
  check('a redraw leaves the keyboard on the same partner, the one stop for the Tab key', `${at}, then ${on()}, stop ${tabbed}, scrolled ${top} -> ${Math.round(one('.away').scrollTop)}`,
    at === all('.pop .chip')[40].dataset.focus && on() === at && tabbed === at && top > 0 && Math.abs(one('.away').scrollTop - top) <= 1);
  const { partners } = runtime.showMe;
  runtime.showMe.partners = (...asked) => partners(...asked).filter(p => `partner:${p.id ?? p}` !== at);
  try {
    await elsewhere();
    check("on one that can't take part any more: to the button that opened the list", `${focusOn(at) ? 'still there' : 'gone'}, then ${on()}`, !focusOn(at) && on() === opener);
  } finally { runtime.showMe.partners = partners; }
  one('.pop .foe').focus();
  key('Escape');
  await frames();
  check('Escape closes the list and goes there too', `${one('.pop') ? 'open' : 'closed'}, on ${on()}`, !one('.pop') && on() === opener);
  await size(760, 520);
  await open();
  const inView = () => { const r = focusOn(opener).getBoundingClientRect(); return r.top >= one('.index').getBoundingClientRect().bottom - 1 && r.bottom <= one('.main').getBoundingClientRect().bottom; };
  const { scrollTop, scrollHeight, clientHeight } = one('.main'), beyond = focusOn(opener).getBoundingClientRect().bottom - one('.main').getBoundingClientRect().top + 20;
  await scroll(one('.main'), Math.min(Math.round(scrollTop + beyond), scrollHeight - clientHeight));   // (or as far as the page goes)
  const past = !inView();
  all('.pop .chip')[0].focus({ preventScroll: true });
  key('Escape');
  await frames();
  check('that button comes back into view when the page was scrolled past it', `${past ? 'out of view' : 'in view'}, then ${inView() ? 'in view' : 'out of view'}`, past && on() === opener && inView());
  await size(1040);
  await open();
  await press(one('.pop .chip'), () => one('.pop') === null);
  check('and so does choosing one', on(), on() === opener);
  await open();
  await press(one('.main h1').parentNode, () => one('.pop') === null);
  runtime.setCompanion('tux', { size: 0 });
  await openAgain();
});

// In pictures the switch is big enough to press, and shows what it is.
await part('switch in pictures', async () => {
  const isOn = () => runtime.getOptions().companions.includes('tux');
  await press(focusOn('list:grid'), () => one('.tile-pick') !== null);
  const button = () => focusOn('onscreen:tux'), page = name();
  button().scrollIntoView({ block: 'center' });
  const { width, height } = button().getBoundingClientRect(), off = button().innerHTML;
  check('the switch in pictures is big enough', `${Math.round(width)} x ${Math.round(height)} px`, width >= 24 && height >= 24 && hit(button()));
  await press(button(), isOn);
  const on = button().innerHTML;
  check('it has a sign for each state, and opens no page', `${/<svg/.test(on) && /<svg/.test(off) && on !== off ? 'two signs' : 'no signs'}, on ${name()}`, /<svg/.test(on) && /<svg/.test(off) && on !== off && name() === page);
  await press(button(), () => !isOn());
  await press(focusOn('list:list'), () => one('.tile-pick') === null);
});

// The ring around what the keyboard is on stands out from every surface, in light colors and dark.
// (What a color looks like on a surface, also a see-through one or one that `opacity` dims.)
const luminance = (color, surface = color, opacity = 1) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }), paint = canvas.getContext('2d');
  for (const [fill, alpha] of [[surface, 1], [color, opacity]]) {
    Object.assign(paint, { fillStyle: fill, globalAlpha: alpha });
    paint.fillRect(0, 0, 1, 1);
  }
  const [r, g, b] = [...paint.getImageData(0, 0, 1, 1).data].map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (color, surface, opacity) => {
  const [low, high] = [luminance(color, surface, opacity), luminance(surface)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};
const opacityOf = node => (node ? getComputedStyle(node).opacity * opacityOf(node.parentElement) : 1);
const ringOf = (node, surface) => {
  node.blur();
  node.focus({ focusVisible: true });
  const { outlineStyle, outlineColor } = getComputedStyle(node);
  return document.activeElement === node && outlineStyle === 'solid' ? contrast(outlineColor, token(surface), opacityOf(node)) : 0;
};
const token = name => getComputedStyle(one('.companion-settings')).getPropertyValue(name).trim();
await part('focus ring', async () => {
  for (const theme of ['light', 'dark']) for (const colors of ['blue', 'neutral']) {
    await dress(theme, colors);
    const least = Math.min(...[['pause', '--frame'], ['roster:bit', '--frame'], ['index:looks', '--page'], ['size:1', '--card']]
      .map(([key, surface]) => ringOf(focusOn(key), surface)));
    check(`focus ring, ${theme} ${colors}`, `contrast ${least.toFixed(1)} at least`, least >= 3);
  }
  await dress('system', 'blue');
});

// All on, All off and the reset say what they do and can be undone, the same way.
await part('undo', async () => {
  const id = 'bit', does = () => JSON.stringify(runtime.getCompanion(id).does), undo = () => focusOn('undo');
  await openPage(id);
  // (Of its ways to travel one is off, so that all of them on is a change as well as all of them off.)
  const [firstWay] = runtime.inspect.all[id].design.moves.travel;
  runtime.setCompanion(id, { skin: 'red', does: { think: false, lounge: false, [firstWay]: false } });
  await frames();
  const before = does();
  for (const from of ['allOn:travel', 'allOff:travel', 'reset']) {
    const button = focusOn(from), label = words(button);
    const place = button.getBoundingClientRect().left;
    await press(button, () => does() !== before);
    const said = one('.said[role="status"]')?.textContent ?? 'nothing';
    check(`${label}: changes the switches and offers Undo`, `${undo() ? 'an Undo' : 'no Undo'}, says “${said}”`, undo() && said.startsWith(label));
    if (!undo()) { runtime.setCompanion(id, { does: JSON.parse(before) }); await frames(); continue; }
    const now = focusOn(from), stops = all('.main button').filter(b => b.tabIndex >= 0 && shown(b));
    check(`${label}: Undo is the Tab key's next stop, and the button stays where it was`, `${words(stops[stops.indexOf(now) + 1])}, ${Math.round(now.getBoundingClientRect().left - place)} px`,
      Math.abs(now.getBoundingClientRect().left - place) < 1 && [1, 2].includes(stops.indexOf(undo()) - stops.indexOf(now)));
    await press(undo(), () => does() === before);
    check(`${label}: Undo puts them back`, `${does()}, focus on ${document.activeElement.dataset.focus}, says “${one('.said[role="status"]').textContent}”`, !undo() && document.activeElement.dataset.focus === from);
  }
  const ways = () => all('[data-section="travel"] .sw.on').length, chair = () => focusOn('does:chair').getAttribute('aria-checked'), was = chair();
  const key = `companion.${id}`, record = () => JSON.parse(saved.get(key)), switches = () => record().does;
  saved.set(key, JSON.stringify({ ...record(), does: { ...switches(), pointer: 'sometimes', 'party.join': 'often', skate: false } }));
  await press(focusOn('allOff:idle'), () => !all('[data-section="idle"] .sw.on').length);
  check('All off clears a saved value even for one that is off by default', JSON.stringify(switches()),
    !Object.hasOwn(switches(), 'pointer') && switches()['party.join'] === 'often' && switches().skate === false);
  await press(undo(), () => all('[data-section="idle"] .sw.on').length > 0);          // (the deck chair is one of them)
  await press(focusOn('allOff:travel'), () => ways() === 0);
  let there = Boolean(undo());
  await press(focusOn('does:chair'), () => chair() !== was);
  check('Undo goes at the next change', `${there ? 'there' : 'not there'}, then ${undo() ? 'still there' : 'gone'}, ${ways()} ways on`, there && !undo() && ways() === 0);
  await press(focusOn('allOn:travel'), () => ways() > 1);
  there = Boolean(undo());
  await new Promise(done => setTimeout(done, 10500));
  await frames();
  check('and by itself after a few seconds', `${there ? 'there' : 'not there'}, then ${undo() ? 'still there' : 'gone'}`, there && !undo());
  await press(focusOn('reset'), () => does() === '{}');
  check('Reset clears unfamiliar values of its switches and leaves unknown switches alone', JSON.stringify(switches()),
    !Object.hasOwn(switches(), 'party.join') && switches().skate === false);
  const reset = words(focusOn('reset'));
  check('the reset says what it resets: the switches, not the looks', `“${reset}”, skin ${runtime.getCompanion(id).skin}`, reset === 'Reset what it does' && runtime.getCompanion(id).skin === 'red');
  runtime.setCompanion(id, { skin: 'original', does: {} });
});

// A change made elsewhere is newer than what Undo would bring back. Another tab of a website writes
// to the same storage, which this menu doesn't notice; in the desktop app the change comes in through
// its store (desktop/app/store.js), which the settings window follows.
await part('undo and other windows', async () => {
  const id = 'bit', key = `companion.${id}`, undo = () => focusOn('undo'), record = () => JSON.parse(saved.get(key));
  const allOff = () => press(focusOn('allOff:travel'), () => undo() !== null);
  await openPage(id);
  await allOff();
  const elsewhere = JSON.stringify({ ...record(), size: 2, does: { chair: false } });
  saved.set(key, elsewhere);
  await press(undo(), () => undo() === null);
  const said = one('.said[role="status"]').textContent;
  check("Undo leaves another tab's newer change alone", `${saved.get(key) === elsewhere ? 'kept' : 'overwritten'}, says “${said}”`, saved.get(key) === elsewhere && said !== 'Undone');
  runtime.setCompanion(id, { does: {} });
  await frames();
  await allOff();
  const { createStore } = await import('/desktop/app/store.js'), store = createStore({ send: async () => {} }), unbind = store.bind(runtime);
  store.apply(key, JSON.stringify({ ...record(), size: 1 }));
  await frames();
  check("a change from the desktop's other windows ends it", undo() ? 'still there' : 'gone', !undo() && runtime.getCompanion(id).size === 1);
  unbind();
  runtime.setCompanion(id, { size: 0, does: {} });
});

// On a phone one pane covers the other: what the keyboard is on is never in the covered one.
await part('panes on a phone', async () => {
  const focus = () => document.activeElement, pane = () => one('.companion-settings').dataset.pane, back = () => one('.back');
  const on = () => focus().dataset.focus ?? (focus() === back() ? 'Back' : focus().localName);
  const seen = () => shown(focus()) && hit(focus());
  await size(390);
  await press(back(), () => pane() === 'list');
  for (const from of ['roster:bit', 'roster:zeus', 'appentry']) {
    focusOn(from).scrollIntoView({ block: 'center' });
    await press(focusOn(from), () => pane() === 'page');
    const there = on(), ok = seen() && one('.main').contains(focus());
    await press(back(), () => pane() === 'list');
    check(`${from}: the focus goes into its page, and back`, `${there}, then ${on()}${seen() ? '' : ', out of view'}`, ok && on() === from && seen());
  }
  await press(focusOn('filter:on'), filterIs('on'));
  await press(focusOn('roster:clawd'), () => pane() === 'page');
  await press(focusOn('hero:onScreen'), () => !runtime.getOptions().companions.includes('clawd'));
  await press(back(), () => pane() === 'list');
  check('back from one that left the list, to another entry', on(), found().join() === 'bit' && on() === 'roster:bit' && seen());
  await press(focusOn('filter:all'), filterIs('all'));
  await onScreen(['bit', 'clawd']);
  focus().blur();
  await openPage('tux');
  check("the host's choice of a page doesn't take the focus from elsewhere", on(), pane() === 'page' && focus() === document.body);
  await size(1040);
});

// Everyone's size says where it ends, and the button keeps the keyboard's focus there: its sign is
// grey, the ring around it isn't.
await part('size buttons', async () => {
  await size(1040);
  await dress('light', 'neutral');
  const greyed = (end, other) => {
    const sign = b => contrast(getComputedStyle(b).color, token('--frame'), opacityOf(b)), ring = ringOf(end, '--frame');
    return { said: `contrast of its sign ${sign(end).toFixed(1)} (the other's ${sign(other).toFixed(1)}), of its ring ${ring.toFixed(1)}`, ok: sign(end) < 2 && sign(other) > 4 && ring >= 3 };
  };
  const smaller = () => focusOn('top:smaller'), bigger = () => focusOn('top:bigger'), ends = b => b.getAttribute('aria-disabled') === 'true' || b.disabled;
  const said = () => `size ${runtime.getOptions().size}: smaller ${ends(smaller()) ? 'ends' : 'works'}, bigger ${ends(bigger()) ? 'ends' : 'works'}, focus on ${document.activeElement.dataset.focus}`;
  runtime.setOptions({ size: 2.5 });                           // (one step from the smallest, whole or half)
  await frames();
  const middle = !ends(smaller()) && !ends(bigger());
  await press(smaller(), () => ends(smaller()));
  check('the smaller button greys out at the smallest size', said(), middle && !ends(bigger()) && document.activeElement === smaller());
  const atSmallest = greyed(smaller(), bigger());
  check('its sign is grey there, the ring around it is not', atSmallest.said, atSmallest.ok);
  runtime.setOptions({ size: 7 });
  await frames();
  await press(bigger(), () => ends(bigger()));
  check('the bigger one at the biggest', said(), !ends(smaller()) && document.activeElement === bigger());
  const atBiggest = greyed(bigger(), smaller());
  check('the same there', atBiggest.said, atBiggest.ok);
  runtime.setOptions({ size: 5 });
  await dress('system', 'blue');
});

return JSON.stringify(results);
