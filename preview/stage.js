// The page for trying the live preview (maker/stage-link.js) with the companions there are.
import { createStage } from '../maker/stage-link.js';
import { checkDesign } from '../maker/stage-check.js';
import { loadDesigns } from '../engine/designs.js';
import { wardrobe } from '../engine/outfits.js';
import { skinsFor } from '../engine/skins.js';

const $ = id => document.getElementById(id);
const options = (id, list, chosen) => $(id).replaceChildren(...list.map(value => new Option(value, value, false, value === chosen)));
const designs = await loadDesigns(null, { abilities: false }), t0 = performance.now();
let stage = null;

function say(what, data) {
  $('log').prepend(`${((performance.now() - t0) / 1000).toFixed(1)}  ${what} ${JSON.stringify(data)}\n`);
}
function open() {
  stage = createStage($('place'), { check: checkDesign, label: 'Live preview',
    onRefused: data => say('refused', data), onFailed: data => say('failed', data),
    onState(data) {
      say(data.state, data);
      if (data.state === 'shown') options('move', data.keys, $('move').value);
    } });
  stage.ground($('ground').value);
  show();
}
const wear = () => stage.wear({ hat: $('hat').value, skin: $('skin').value });
function show() {
  const design = designs[$('companion').value];
  options('hat', design.outfits?.includes('head') ? Object.keys(wardrobe(design, 'head')) : ['none'], $('hat').value);
  options('skin', skinsFor(design), $('skin').value);
  wear();
  stage.show(design);
}

options('companion', Object.keys(designs), new URLSearchParams(location.search).get('companion') ?? 'bit');
$('companion').onchange = show;
$('hat').onchange = $('skin').onchange = wear;
$('ground').onchange = () => stage.ground($('ground').value);
$('size').onchange = () => { const [width, height] = $('size').value.split('x'); Object.assign($('place').style, { width: `${width}px`, height: `${height}px` }); };
$('tour').onchange = () => stage.tour($('tour').checked);
$('rest').onchange = () => stage.rest($('rest').checked);
$('play').onclick = async () => { const key = $('move').value; say(key, await stage.play(key)); };
$('many').onclick = async () => {
  const ids = Object.keys(designs);
  for (let i = 0; i < 60; i++) { $('companion').value = ids[(i * 7) % ids.length]; show(); await new Promise(done => setTimeout(done, 50)); }
};
$('toggle').onclick = () => {
  if (stage) { stage.destroy(); stage = null; } else open();
  $('toggle').textContent = stage ? 'Close' : 'Open';
};
open();
