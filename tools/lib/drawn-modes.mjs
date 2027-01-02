// A companion somebody made with animations of its own, on its tab Moves, where a person can change the modes: over one of the two hosts' own stores, with the
// menu's real list of animations (moves-page.mjs) and the app's side of saving (mode-rows.mjs).
//
//   const it = await open(t, 'app', add(small(), 'idle', 1));      // an animation in its file, and with { pick: true } it is picked there
//   await it.press(play(1));      it.on(play(1))      in which modes it is ticked
import { movesPage } from './moves-page.mjs';             // (first: it sets up a page without a browser)
import { world } from './skin-hosts.mjs';
import { settle } from './skin-windows.mjs';
import { ID, ROWS, put, sourceIn } from './drawn-skins.mjs';
import { flat, playId } from './made-plays.mjs';
import { menuWith } from './mode-rows.mjs';
import assert from 'node:assert/strict';
import { keepPlay } from '../../maker/source.js';
const { aboutName } = await import('../../engine/mode-names.js'), { press, rowIn } = await import('../../ui/menu/mode-ticks.js');

export const MODES = ['ambient', 'relaxed', 'lively', 'wild'], KEY = `modes.of.${ID}`, play = n => `play:${playId(n)}`;
export function add(source, as, n, { pick = false, rows = ROWS } = {}) {
  const result = keepPlay(source, { play: flat(as, [rows], { n, ...(as === 'fight' && { hit: 0 }) }), colors: source.colors, follows: {} }, { pick });
  assert.equal(result.problem, null);
  return result.source;
}
export async function open(t, host, source, options = {}) {
  const disk = world(host), window = await disk.open();
  t.after(() => { for (const one of [...disk.windows]) one.close(); });
  await put(window, source);
  await window.animations.ready;
  await window.animations.loadActionNames();
  const page = await movesPage(t, window, { chosen: ID }), it = menuWith({ page, seen: [ID], ...options });
  const row = (name, mode = 'lively') => rowIn(it.does, mode, { id: ID, name });
  return { ...it, disk, window, page, row, file: () => sourceIn(disk), on: name => MODES.filter(mode => row(name, mode).on), has: name => aboutName(page.all[ID].design, name) !== undefined,
    async press(name, to = true, mode = 'lively') { const done = await press(it.does, ID, mode, { name }, to); await settle(); return done; },
    async undo() { const what = await it.history.undo(); await settle(); return what; }, async redo() { const what = await it.history.redo(); await settle(); return what; } };
}
export const offIn = (...names) => JSON.stringify(Object.fromEntries(MODES.map(mode => [mode, Object.fromEntries(names.map(name => [name, false]))])));
