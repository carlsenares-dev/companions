// How long an arm a picture has room for.
const { designs } = await import('./lib/live.mjs'), { fightOf } = await import('./lib/drawn-fights.mjs'), { leaningOf } = await import('./lib/our-plays.mjs'), { mainOf } = await import('../engine/at-rest.js');
for (const id of ['bit', 'chrome', 'fox', 'dino', 'clawd']) {
  const view = mainOf(designs[id], 'side') ? 'side' : 'front', wide = leaningOf(designs[id], 'fight', { view }).play.pictures[0].art[0].length, ok = [];
  for (let arm = 1; arm <= 24; arm++) { try { fightOf(designs[id], { arm }); ok.push(arm); } catch {} }
  console.log(id, view, 'stands', wide, 'wide; arms that are taken', ok.at(0), 'to', ok.at(-1), 'which is', wide + 2 * ok.at(-1), 'wide', ok.length === ok.at(-1) ? '' : 'WITH GAPS');
}
