// What an idle's code needs beside its companion and the surface it is on, for the table of their reach (tools/idle-reach.mjs):
// `solo`: it can bring others in. `local`: it looks for no other place. One that does, or whose helpers do, isn't picked where a
// place has a ceiling (engine/idle-room.js), so a word of the list below in a helper many share takes many idles away.
import { readFile } from 'node:fs/promises';

// Follow ability helpers too, but stop at the shared engine. These recordings have one cast
// member and one surface: cross-companion and topology-dependent branches have no finite
// envelope in that fixture. Fail closed for those contexts, instead of treating a no-op as
// their reach. This is inferred from code, never a hand-maintained list of move names.
export async function contexts(id, seen = new Set()) {
  if (seen.has(id)) return { solo: false, local: true };
  seen.add(id);
  const code = (await readFile(new URL(`../../engine/abilities/${id}.js`, import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  let solo = /\bcast\b|hooks\.(?:playWith|takeAlong)/.test(code);
  let local = !/\b(?:chooseSpot|spots|discoverLedges|windowList|hangSpot|writing)\b/.test(code);
  for (const m of code.matchAll(/from\s+['"]\.\/([^'"]+)\.js['"]/g)) {
    const c = await contexts(m[1], seen); solo ||= c.solo; local &&= c.local;
  }
  return { solo, local };
}

// Whether its calm way can bring a friend in too: then the script for the two of them asks how lively it may be, `may(ga, ...)`.
export async function calmTogether(id) {
  return /\bmay\(ga,/.test(await readFile(new URL(`../../engine/abilities/${id}.js`, import.meta.url), 'utf8'));
}
