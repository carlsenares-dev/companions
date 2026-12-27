// Whose click opens the settings window (app/store.js): what was chosen for one companion, else what was chosen for all, else
// the companions of the first start. And what an earlier version saved, which counts as it always has.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, CLICK_OPENS, CLICK_RULE, KEYS, PLACES, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN } from '../app/store.js';

const MINE = 'my-000000000001', EVERYONE = ['bit', 'clawd', 'chrome', 'zeus', MINE];
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const own = id => CLICK_OPENS + id;

// A page with what is saved, and `kept`, what the app has by now. here: the companions there are.
function page(values = {}, here = EVERYONE) {
  const sent = [], kept = { ...values };
  const s = createStore({ values, send: async (key, value) => { sent.push([key, value]); kept[key] = value; }, clickOpensByDefault: ['bit', 'clawd'] });
  const opens = s.opensFor(id => here.includes(id)), who = () => EVERYONE.filter(id => s.opensSettings(id));
  return { s, sent, kept, opens, who };
}

test('one of its own comes first, then what was chosen for all, then the companions of the first start', () => {
  assert.deepEqual(page().who(), ['bit', 'clawd']);
  assert.deepEqual(page({ [CLICK_RULE]: 'all' }).who(), EVERYONE);
  assert.deepEqual(page({ [CLICK_RULE]: 'none' }).who(), []);
  assert.deepEqual(page({ [CLICK_RULE]: 'all', [own('bit')]: 'false' }).who(), ['clawd', 'chrome', 'zeus', MINE]);
  assert.deepEqual(page({ [CLICK_RULE]: 'none', [own('zeus')]: 'true' }).who(), ['zeus']);
  assert.equal(page({ [CLICK_RULE]: 'all' }).s.opensSettings('whoever comes later'), true);
});

test('an empty one is no choice, and neither is a rule nobody can have chosen', () => {
  assert.deepEqual(page({ [own('bit')]: '', [own('zeus')]: '' }).who(), ['bit', 'clawd']);
  assert.deepEqual(page({ [CLICK_RULE]: 'all', [own('bit')]: '' }).who(), EVERYONE);
  for (const odd of ['', 'true', 'ALL', 'constructor']) assert.deepEqual(page({ [CLICK_RULE]: odd }).who(), ['bit', 'clawd'], odd);
});

test('all on and all off are one rule, and take back what was chosen one by one', async () => {
  const { sent, opens, who } = page({ [own('bit')]: 'false', [own('zeus')]: 'true', [own('chrome')]: '' });
  opens.all(true);
  assert.deepEqual(who(), EVERYONE);
  await settle();
  assert.deepEqual(sent.splice(0), [[CLICK_RULE, 'all'], [own('bit'), ''], [own('zeus'), '']], 'no key for each companion');
  opens.all(false);
  assert.deepEqual(who(), []);
  await settle();
  assert.deepEqual(sent, [[CLICK_RULE, 'none']]);
});

test('one that is switched to what holds for all has no choice of its own, and goes along with the next', async () => {
  const { s, sent, opens, who } = page({ [CLICK_RULE]: 'all' });
  opens.set('bit', true);
  await settle();
  assert.deepEqual(sent, [], 'it is on by the rule');
  opens.set('bit', false);
  opens.set('zeus', false);
  assert.deepEqual([who(), opens.of('bit')], [['clawd', 'chrome', MINE], false]);
  await settle();
  opens.set('bit', true);
  await settle();
  assert.deepEqual(sent, [[own('bit'), 'false'], [own('zeus'), 'false'], [own('bit'), '']]);
  s.apply(CLICK_RULE, 'none');
  assert.deepEqual(who(), []);
});

test('until somebody chooses for all, each switch is saved as it was, also where it says what holds anyway', async () => {
  const { sent, opens } = page();
  opens.set('bit', true);
  opens.set('zeus', false);
  await settle();
  assert.deepEqual(sent, [[own('bit'), 'true'], [own('zeus'), 'false']]);
});

test('what is set comes back whole, however much was changed since', async () => {
  for (const values of [{}, { [own('bit')]: 'false', [own('zeus')]: 'true' }, { [CLICK_RULE]: 'none', [own(MINE)]: 'true' }, { [CLICK_RULE]: 'all', [own('clawd')]: 'false', [own('bit')]: '' }]) {
    const { opens, who, kept } = page(values), before = who(), was = opens.saved();
    for (const change of [() => opens.all(true), () => opens.all(false), () => opens.set('chrome', !opens.of('chrome')), () => opens.set('bit', !opens.of('bit'))]) {
      change();
      assert.notDeepEqual(opens.saved(), was);
      opens.restore(was);
      assert.deepEqual([who(), opens.saved()], [before, was], JSON.stringify(values));
    }
    for (const id of EVERYONE) opens.set(id, !opens.of(id));
    opens.all(true);
    opens.set('zeus', false);
    opens.restore(was);
    await settle();
    assert.deepEqual([who(), opens.saved(), page(kept).who()], [before, was, before], 'here, and at the next start');
  }
});

test('what is saved is told the same way whenever the same is set', () => {
  const one = page(), other = page({ [own('chrome')]: '', [CLICK_RULE]: '' });
  one.opens.set('zeus', true); one.opens.set('bit', false);
  other.opens.set('bit', false); other.opens.set('zeus', true);
  assert.equal(JSON.stringify(one.opens.saved()), JSON.stringify(other.opens.saved()));
  assert.deepEqual(one.opens.saved(), { rule: '', own: { bit: false, zeus: true } });
});

test('nothing is written for a companion that is gone, and its old choice is not told', async () => {
  const here = [...EVERYONE], { opens, sent, s } = page({ [own(MINE)]: 'true', [own('zeus')]: 'true' }, here), was = opens.saved();
  assert.deepEqual(was, { rule: '', own: { [MINE]: true, zeus: true } });
  opens.all(false);
  here.pop();
  await settle();
  sent.length = 0;
  opens.restore(was);
  await settle();
  assert.deepEqual(sent, [[CLICK_RULE, ''], [own('zeus'), 'true']]);
  s.apply(own(MINE), 'true');
  assert.deepEqual(opens.saved(), { rule: '', own: { zeus: true } });
});

test('what was chosen for all on another page holds here at once, and is never sent back', async () => {
  const { s, sent, who } = page({ [own('bit')]: 'false' });
  s.apply(CLICK_RULE, 'all');
  assert.deepEqual(who(), ['clawd', 'chrome', 'zeus', MINE]);
  s.apply(own('bit'), '');
  assert.deepEqual(who(), EVERYONE);
  await settle();
  assert.deepEqual(sent, []);
});

test('everything an earlier version can have saved is read as it always was, and nothing is written for it', async () => {
  const values = {
    'companion.bit': '{"skin":"gold","does":{"bit.spin":false}}', [`companion.${MINE}`]: '{"activity":"still"}', activity: 'calm', events: '{"parties":false}', together: 'rarely', language: 'de',
    weather: 'snow', 'weather.often': 'often', 'weather.started': '1234', 'weather.more': '1234:2', 'weather.piles': 'fast', 'weather.balls': 'false', 'weather.bottom': 'true', 'weather.hinted': 'true',
    'panel.theme': 'dark', 'panel.colors': 'warm', 'panel.list': 'names', 'panel.density': 'compact', 'panel.columns': '2', 'desktop.cast': '["bit"]', onScreen: '["zeus"]',
    [KEYS.size]: '4.5', [KEYS.alive]: 'false', [KEYS.hinted]: 'true', [KEYS.overFullScreen]: 'false', [KEYS.extraSharp]: 'true', 'desktop.axOffered': 'closed', 'desktop.axGiven': 'true', 'desktop.moveAsked': 'true',
    [PLACES.icons]: 'false', [PLACES.taskbar]: 'true', [PLACES.byHand]: 'false', [APPS_OFF]: '["com.example.mail"]', [APPS_PAGES]: '["com.example.chat"]', [APPS_PAGES_OFF]: '["com.example.web"]',
    [APPS_SEEN]: '[{"app":"com.example.Mail","name":"Mail"},{"app":"com.example.web","name":"Web","web":"browser","engine":"webkit"},{"app":"com.example.chat","name":"Chat","web":"page"}]',
    [own('clawd')]: 'false', [own('chrome')]: 'true', [own(MINE)]: 'true', [own('zeus')]: 'odd',
  };
  const { s, sent, who } = page(values);
  assert.deepEqual(who(), ['bit', 'chrome', MINE]);
  assert.deepEqual([s.saved(), s.overFullScreen(), s.extraSharp(), Object.keys(PLACES).filter(s.placeOn)], [{ size: 4.5, alive: false, reducedMotion: false }, false, true, ['taskbar', 'apps']]);
  assert.deepEqual(s.apps().map(a => [a.app, a.on, a.web, a.page]), [['com.example.Mail', false, null, false], ['com.example.web', true, 'browser', false], ['com.example.chat', true, 'page', true]]);
  for (const [key, value] of Object.entries(values)) assert.equal(s.get(key, 'nothing'), key === 'onScreen' ? 'nothing' : value, key);
  await settle();
  assert.deepEqual(sent, []);
});
