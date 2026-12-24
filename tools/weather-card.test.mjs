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
globalThis.document = { createElement: tag => new Node(tag), createTextNode: textContent => ({ nodeType: 3, textContent }) };
const { weatherSection } = await import('../ui/weather-card.js'), { STRINGS } = await import('../ui/strings.js');

// The card as it is with these options: { words, find(key), asked: what the runtime was asked for }.
function card({ kind = 'off', often = 'sometimes', balls = true, bottom = false, companions = ['bit'], alive = true } = {}) {
  const asked = [], runtime = { getOptions: () => ({ weather: { kind, often, balls, bottom, started: 0 }, companions, alive }), setOptions: change => asked.push(change), commands: { startShower: () => asked.push('shower') } };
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
  assert.equal(find('weather.balls'), undefined);
  assert.equal(find('weather.bottom'), undefined);
  find('weather').click();
  assert.deepEqual(asked, [{ weather: { kind: 'snow' } }]);
});

test('on, it asks for one thing at a time and leaves the others as they are', () => {
  const { find, words, asked } = card({ kind: 'snow', often: 'rarely' });
  assert.equal(find('weather.often:rarely').attributes['aria-checked'], 'true');
  assert.ok(words.includes(STRINGS['weather.rarelyIs']));
  for (const key of ['weather.often:often', 'weather.now', 'weather']) find(key).click();
  assert.deepEqual(asked, [{ weather: { often: 'often' } }, 'shower', { weather: { kind: 'off' } }]);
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

test('so does the snow at the bottom of the screen', () => {
  for (const bottom of [true, false]) {
    const { find, words, asked } = card({ kind: 'snow', bottom }), its = find('weather.bottom');
    assert.deepEqual([its.attributes['aria-checked'], its.attributes.title], [String(bottom), STRINGS[bottom ? 'weather.bottomOn' : 'weather.bottomOff']]);
    assert.ok(words.includes(STRINGS['weather.bottom']) && words.includes(STRINGS['weather.bottomAbout']));
    its.click();
    assert.deepEqual(asked, [{ weather: { bottom: !bottom } }], 'nothing else about the snow changes');
  }
});

test('with nobody to see, a shower can not be asked for, and the card says why', () => {
  for (const nobody of [{ companions: [] }, { alive: false }]) {
    const { find, words, asked } = card({ kind: 'snow', ...nobody });
    find('weather.now').click();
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
