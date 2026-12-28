import test from 'node:test';
import assert from 'node:assert/strict';
import { scriptsOf } from '../web/dom.js';

for (const kind of ['form', 'iframe', 'embed']) {
  test(`the embed still finds its script tags when the page has ${kind === 'form' ? 'a' : 'an'} ${kind} named scripts`, () => {
    const scripts = [
      { src: 'https://other.example/before/companions-help.js' },
      { src: 'https://shop.example/widget/visitors.js' },
      { src: 'https://other.example/after/companions-help.js' },
    ];
    const named = { localName: kind };
    class Page {
      get scripts() { assert.equal(this, page); return new Set(scripts); }
    }
    const page = Object.defineProperty(new Page(), 'scripts', { value: named });
    assert.equal(page.scripts, named);
    assert.deepEqual(scriptsOf(page), scripts);
  });
}
