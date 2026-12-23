// App settings (ui/app-page.js): what stands under them in the list, and the row that says where the code is
// (ui/source-code.js), at their end in every host.
//   node --test tools/app-page.test.mjs
import { openPage, send } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { appLine, appPage } from '../ui/app-page.js';
import { LOOK } from '../ui/theme.js';
import { SOURCE_URL } from '../ui/source-code.js';
import { weatherSection } from '../ui/weather-card.js';

const file = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const settings = more => {
  openPage();
  return appPage({ runtime: { getOptions: () => ({ language: 'auto' }), setOptions() {} }, sections: [], look: Object.fromEntries(Object.entries(LOOK).map(([key, [first]]) => [key, first])), setLook() {}, hasApp: false, jump() {}, ...more }).filter(Boolean);
};

test('the line under App settings names parts that are there', () => {
  const weather = weatherSection({ runtime: null }), places = { key: 'places', title: () => 'Where companions go' }, system = { key: 'system', title: () => 'Starting and full screen' };
  assert.equal(appLine([places, system, weather]), 'Language · Appearance · Places');
  assert.equal(appLine([weather]), 'Language · Appearance · Weather');
  assert.equal(appLine([system]), 'Language · Appearance');
  assert.doesNotMatch(appLine([]), /Places|Weather/);
});

test('App settings end with a link to the code, on a website and in the app', () => {
  for (const more of [{}, { hasApp: true, sections: [{ key: 'licenses', title: 'Licenses', build: () => [] }] }]) {
    const link = settings(more).at(-1).querySelector('a');
    assert.deepEqual([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')], [SOURCE_URL, '_blank', 'noopener']);
    assert.equal(send(link, 'click').defaultPrevented, false, 'the browser opens it');
  }
});

test('a host that opens it itself is asked, and the link does nothing more', () => {
  let asked = 0;
  const link = settings({ openSource: () => { asked++; } }).at(-1).querySelector('a');
  assert.equal(send(link, 'click').defaultPrevented, true);
  assert.equal(asked, 1);
});

test('it is the address the app and the website’s script name', () => {
  assert.equal(JSON.parse(file('desktop/src-tauri/tauri.conf.json')).bundle.homepage, SOURCE_URL);
  assert.ok(file('web/build.mjs').includes(`source: ${SOURCE_URL} |`));
});
