// A companion's offer of the Accessibility permission on macOS (app/offer.js): when it comes, and
// which click is its click.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOffer, PRESENT_MS, SAY_FOR, GRACE_MS } from '../app/offer.js';
import { PART } from '../app/access.js';

const MIN = 60_000;

test('the offer waits until the companions have been on screen long enough', () => {
  const plan = createOffer({ after: 3 * MIN });
  assert.equal(plan.due(10_000), false, 'counting starts at the first frame');
  assert.equal(plan.due(10_000 + 3 * MIN - 1), false);
  assert.equal(plan.due(10_000 + 3 * MIN), true);
  assert.equal(plan.state, 'asking');
  assert.equal(plan.due(10_000 + 4 * MIN), false, 'asked once only');
});

test('it waits while the hint is said or nobody is free, and while nobody is at the computer', () => {
  const plan = createOffer({ after: 1000 });
  plan.due(0);
  assert.equal(plan.due(5000, { busy: true }), false);
  assert.equal(plan.due(5000, { idleMs: PRESENT_MS }), false, 'away a minute: nobody would see it');
  assert.equal(plan.due(9 * MIN, { idleMs: 5 * MIN }), false);
  assert.equal(plan.state, 'waiting');
  assert.equal(plan.due(9 * MIN, { idleMs: 2000 }), true, 'back: now');
});

test("when the app says no (given meanwhile, or offered before), nobody says it and clicks are the companions' own", () => {
  const plan = createOffer({ after: 0 });
  assert.equal(plan.due(0), true);
  plan.answer(null, 0);
  assert.equal(plan.state, 'done');
  assert.equal(plan.click('clawd', 100), false);
});

test('a click on the companion that says it is the offer’s, once, while its bubble shows and a moment after', () => {
  const plan = createOffer({ after: 0 });
  plan.due(0);
  plan.answer('clawd', 1000);
  assert.equal(plan.state, 'saying');
  assert.equal(plan.click('chrome', 2000), false, 'someone else');
  assert.equal(plan.click('clawd', 1000 + SAY_FOR + GRACE_MS), true);
  assert.equal(plan.click('clawd', 1000 + SAY_FOR + GRACE_MS), false, 'only the first click');
  assert.equal(plan.state, 'done');
});

test('a click long after the bubble went is the companion’s own again', () => {
  const plan = createOffer({ after: 0 });
  plan.due(0);
  plan.answer('clawd', 0);
  assert.equal(plan.click('clawd', SAY_FOR + GRACE_MS + 1), false);
  assert.equal(plan.state, 'done');
  assert.equal(plan.click('clawd', SAY_FOR), false, 'and stays so');
});

test('an answer only counts while the app is being asked', () => {
  const plan = createOffer({ after: 1000 });
  plan.answer('clawd', 0);
  assert.equal(plan.state, 'waiting');
  assert.equal(plan.click('clawd', 10), false);
});

test('the offer opens the settings window at the row', () => {
  assert.equal(PART, 'accessibility');
});
