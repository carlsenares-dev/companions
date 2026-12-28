// The card "Weather" in App settings (ui/weather-card.js), with a page that is only remembered and a runtime that only
// notes what it's asked. node --test tools/weather-card.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import './live-runtime.mjs';                                  // (what the engine needs of a page while it loads)

class Node extends EventTarget {
  constructor(tag) { super(); Object.assign(this, { tag, children: [], attributes: {}, nodeType: 1, style: {} }); }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute(key, value) { this.attributes[key] = value; }
  click() { if (!('disabled' in this.attributes)) this.dispatchEvent(new Event('click')); }
  get textContent() { return this.children.map(node => node.textContent).join(''); }
}
globalThis.document = { createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag), createTextNode: textContent => ({ nodeType: 3, textContent }) };
const { weatherSection } = await import('../ui/weather-card.js'), { STRINGS } = await import('../ui/strings.js');

// The card as it is with these options: { words, find(key), asked: what the runtime was asked for }.
function card({ kind = 'off', often = 'sometimes', piles = 'slowly', balls = true, bottom = false, overFull = false, companions = ['bit'], alive = true, started = 0, more = 0 } = {}) {
  const asked = [], runtime = { getOptions: () => ({ weather: { kind, often, piles, balls, bottom, overFull, started, more }, companions, alive }), setOptions: change => asked.push(change), commands: { startShower: () => asked.push('shower'), moreSnow: () => asked.push('more'), stopSnow: () => asked.push('stop') } };
  const parts = weatherSection({ runtime }).build().filter(Boolean);
  const nodes = function* (node) { yield node; for (const child of node.children ?? []) yield* nodes(child); };
  const all = parts.flatMap(part => [...nodes(part)]);
  return { asked, words: parts.map(part => part.textContent).join(' '), find: key => all.find(node => node.attributes?.['data-focus'] === key) };
}

test('off, it is one switch and says what comes of it', () => {
  const { find, words, asked } = card();
  assert.equal(find('weather').attributes['aria-checked'], 'false');
  assert.ok(words.includes(STRINGS['weather.about']));
  assert.equal(find('weather.now'), undefined);
  assert.equal(find('weather.often:rarely'), undefined);
  assert.equal(find('weather.piles:fast'), undefined);
  assert.equal(find('weather.balls'), undefined);
  assert.equal(find('weather.bottom'), undefined);
  assert.equal(find('weather.overFull'), undefined);
  find('weather').click();
  assert.deepEqual(asked, [{ weather: { kind: 'snow' } }]);
});

test('on, it asks for one thing at a time and leaves the others as they are', () => {
  const { find, words, asked } = card({ kind: 'snow', often: 'rarely' });
  assert.equal(find('weather.often:rarely').attributes['aria-checked'], 'true');
  assert.ok(words.includes(STRINGS['weather.rarelyIs']));
  assert.equal(find('weather.stop').attributes.title, STRINGS['weather.stopAbout']);
  for (const key of ['weather.often:often', 'weather.now', 'weather.more', 'weather.stop', 'weather']) find(key).click();
  assert.deepEqual(asked, [{ weather: { often: 'often' } }, 'shower', 'more', 'stop', { weather: { kind: 'off' } }]);
});

test('how fast it piles up is a choice of its own, and says how long deep snow takes', () => {
  for (const [piles, other] of [['slowly', 'fast'], ['fast', 'slowly']]) {
    const { find, words, asked } = card({ kind: 'snow', piles });
    assert.deepEqual([piles, other].map(one => find(`weather.piles:${one}`).attributes['aria-checked']), ['true', 'false']);
    assert.ok(words.includes(STRINGS['weather.piles']) && words.includes(STRINGS[`weather.${piles}Is`]) && !words.includes(STRINGS[`weather.${other}Is`]));
    find(`weather.piles:${other}`).click();
    assert.deepEqual(asked, [{ weather: { piles: other } }], 'nothing else about the snow changes');
  }
});

test('while it snows now and then, the snowballs have a switch of their own', () => {
  for (const balls of [true, false]) {
    const { find, words, asked } = card({ kind: 'snow', balls }), its = find('weather.balls');
    assert.equal(its.attributes['aria-checked'], String(balls));
    assert.ok(words.includes(STRINGS['weather.balls']) && words.includes(STRINGS['weather.ballsAbout']));
    its.click();
    assert.deepEqual(asked, [{ weather: { balls: !balls } }], 'nothing else about the snow changes');
  }
});

test('more snow now: says what it brings and how a ball is made of thin snow, that only while there are snowballs; and nothing about the bottom of the screen', () => {
  const rub = STRINGS['weather.rub'], brings = STRINGS['weather.moreAbout'];
  for (const bottom of [true, false]) for (const balls of [true, false]) {
    const { find, words } = card({ kind: 'snow', bottom, balls }), its = find('weather.more');
    assert.equal(its.textContent, STRINGS['weather.more']);
    assert.deepEqual([words.includes(brings), words.includes(rub), 'aria-disabled' in its.attributes], [true, balls, false]);
  }
  assert.ok(![rub, brings].some(text => /bottom|taskbar|dock/i.test(text)));
  assert.equal(card().find('weather.more'), undefined, 'none while it is off');
});

test('however often somebody asked for more, there is more: the button is locked only while nobody is there', () => {
  for (const [ago, more] of [[30000, 7], [30000, 8], [239000, 8], [30000, 9], [30000, 5000], [241000, 8], [3600000, 8]]) {
    const it = card({ kind: 'snow', started: Date.now() - ago, more }), its = it.find('weather.more');
    assert.deepEqual(['aria-disabled' in its.attributes, 'disabled' in its.attributes, it.words.includes(STRINGS['weather.moreAbout'])], [false, false, true], `${more} of them, ${ago / 1000} s ago`);
    its.click(); assert.deepEqual(it.asked, ['more']);
  }
  for (const nobody of [{ companions: [] }, { alive: false }]) assert.ok('disabled' in card({ kind: 'snow', ...nobody }).find('weather.more').attributes);
});

test('so does the snow at the bottom of the screen', () => {
  for (const bottom of [true, false]) {
    const { find, words, asked } = card({ kind: 'snow', bottom }), its = find('weather.bottom');
    assert.deepEqual([its.attributes['aria-checked'], its.attributes.title], [String(bottom), STRINGS[bottom ? 'weather.bottomOn' : 'weather.bottomOff']]);
    assert.ok(words.includes(STRINGS['weather.bottom']) && words.includes(STRINGS['weather.bottomAbout']));
    its.click();
    assert.deepEqual(asked, [{ weather: { bottom: !bottom } }], 'nothing else about the snow changes');
  }
});

test('and the snow over full-screen windows', () => {
  for (const overFull of [true, false]) {
    const { find, words, asked } = card({ kind: 'snow', overFull }), its = find('weather.overFull');
    assert.equal(its.attributes['aria-checked'], String(overFull));
    assert.ok(words.includes(STRINGS['weather.overFull']) && words.includes(STRINGS['weather.overFullAbout']));
    its.click();
    assert.deepEqual(asked, [{ weather: { overFull: !overFull } }], 'nothing else about the snow changes');
  }
});

test('with nobody to see, neither a shower nor more snow can be asked for, and the card says why', () => {
  for (const nobody of [{ companions: [] }, { alive: false }]) {
    const { find, words, asked } = card({ kind: 'snow', ...nobody });
    find('weather.now').click(); find('weather.more').click();
    assert.deepEqual(asked, []);
    assert.ok(words.includes(STRINGS['weather.nobody']));
    find('weather.often:often').click();
    assert.equal(asked.length, 1, 'how often can still be chosen');
  }
});

test('what a newer version saved counts as off, or as no choice of how often', () => {
  assert.equal(card({ kind: 'hail' }).find('weather').attributes['aria-checked'], 'false');
  const { find, words } = card({ kind: 'snow', often: 'always' });
  assert.ok(['rarely', 'sometimes', 'often'].every(one => find(`weather.often:${one}`).attributes['aria-checked'] === 'false'));
  assert.ok(!words.includes('weather.'), 'no key is shown instead of a text');
});
