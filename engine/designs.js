// Every companion's design: companions/index.json lists them (in this order), and each one's
// look is in companions/<id>/design.json.

import { loadAbilities } from './abilities.js';
import { loadApart } from './load-apart.js';

const ROOT = new URL('../companions/', import.meta.url);

async function json(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return res.json();
}

// Returns { id: design } in the order of the list, or for the given ids (listed or not yet),
// with the special abilities they use loaded (unless `abilities: false`: only the designs).
export async function loadDesigns(ids = null, { abilities = true } = {}) {
  const list = ids || await json(new URL('index.json', ROOT));
  const designs = Object.fromEntries(await Promise.all(list.map(async id => [id, await json(new URL(`${id}/design.json`, ROOT))])));
  if (abilities) await loadAbilities(designs);
  return designs;
}

// Everyone's, without the ones that can't be had: those are only reported.
export async function loadEveryone(options) {
  const missed = new Map(), designs = await loadApart(loadDesigns, await json(new URL('index.json', ROOT)), options, missed);
  for (const error of missed.values()) console.error(error);
  return designs;
}
