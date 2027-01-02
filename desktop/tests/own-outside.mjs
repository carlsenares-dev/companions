// What somebody made for Bit and for Clawd, and for a companion they made themselves, in the app as its pages see it
// (fake-app.mjs), for tests that know only what a person can rely on (own-closing-outside.test.mjs, own-pages-outside.test.mjs).
//
//   const app = await start({ browser, server, kept: made() });      // the app, with what is on its disk
//   const page = await app.openSettings();
//   await call(page, 'skins', 'rename', 'bit', SUNSET, 'Dusk');      // what that answers. call(…).soon: nobody waits for it
//   onDisk(app.kept)                                                 // what is there now, in words that can be compared
//
// Each skin and each animation has a number, which is one of its colors: nothing else of how it looks matters here.
import { designOf, drawn, fileOf, idFor, inDraft, inFile, later } from '../../tools/lib/animation-windows.mjs';      // (first: it brings what the engine needs of a page while it loads)
import { cleanly, colored, numberOfSkin, skinFile } from '../../tools/lib/own-hosts-outside.mjs';
import { sleep } from '../../web/test/harness.mjs';
import { readDraft, readKept, writeMade } from '../../engine/made-file.js';
import { playName } from '../../engine/play-pictures.js';
import { addSkin } from '../../maker/source.js';
import { designOf as builtOf, ID as PEBBLE, shade, small, tinted } from '../../tools/lib/drawn-skins.mjs';
import { startApp } from './fake-app.mjs';

export { builtOf, cleanly, colored, designOf, drawn, fileOf, idFor, later, numberOfSkin, PEBBLE, shade, skinFile, sleep, small, tinted };
export const BIT = 'bit', CLAWD = 'clawd';

// ---------- what is there at the start ----------
// skins, animations: [{ id, n, name, as, companion }]. chosen: { bit: { skin, plays, off: [ids of those that are switched off] } }.
export function made({ skins = [], animations = [], chosen = {}, pebble = null, files = [], cast = [BIT] } = {}) {
  const store = { language: 'en' };
  for (const [companion, { skin, plays = {}, off = [] }] of Object.entries(chosen)) {
    store[`companion.${companion}`] = JSON.stringify({ ...(skin && { skin }), plays, does: Object.fromEntries(off.map(id => [playName({ id: companion }, { id }), false])) });
  }
  return { store, cast: [...cast], files: new Map([
    ...skins.map(({ id, n, name, companion }) => [id, skinFile(n, id, name, companion)]),
    ...animations.map(({ id, n, name, as = 'idle', companion = BIT }) => [id, fileOf(n, { id, as, name, companion })]),
    ...(pebble ? [[PEBBLE, pebbleFile(pebble)]] : []), ...files]) };
}
// Pebble, whom somebody made, with these skins in the drawing: [{ id, n, name }].
export const pebbleSource = skins => skins.reduce((now, { id, n, name }) => addSkin(now, tinted(now, n, id, { name })), small());
export const pebbleFile = (skins, more = {}) => { const source = { ...pebbleSource(skins), ...more }; return writeMade({ design: { ...builtOf(source, 'Pebble'), id: PEBBLE }, source }); };

// ---------- what is there now ----------
// The settings of a companion as they were saved: { skin, plays, off }.
export function chosenIn(store, companion = BIT) {
  const { skin = 'original', plays = {}, does = {} } = JSON.parse(store[`companion.${companion}`] ?? '{}');
  return { skin, plays, off: Object.entries(does).filter(([, on]) => on === false).map(([name]) => name.slice(name.indexOf('.') + 1)).filter(id => id.startsWith('my-')).sort() };
}
const numberIn = (skin, whose) => (whose.startsWith('my-') ? shade(skin) : numberOfSkin(skin, whose));
const inOne = text => {
  const play = inFile(text);
  if (play) return { kind: 'animation', for: play.for, id: play.id, name: play.name, as: play.as, n: play.number };
  const { kind, skin, for: whose, design, source } = readKept(text, { source: true });
  if (kind === 'companion-skin') return { kind: 'skin', for: whose, id: skin.id, name: skin.name, n: numberIn(skin, whose) };
  if (!design) return { kind: 'leaving' };                    // (a skin from a drawing, on its way to the deleted ones)
  return { kind: 'companion', id: design.id, name: design.name, skins: (source?.skins ?? []).map(one => `${one.id} ${one.name} ${shade(one)}`) };
};
const inOneDraft = text => {
  const play = inDraft(text);
  if (play) return { kind: 'animation', for: play.for, id: play.id, name: play.name, as: play.as, n: play.number };
  const { name, source } = readDraft(text);
  return source?.plan === 'skin' ? { kind: 'skin', for: source.for, id: source.id, name, n: numberIn(source.skin, source.for) } : { kind: 'companion', name };
};
export const filesIn = kept => new Map([...kept.files].map(([id, text]) => [id, inOne(text)]));
// By what each is about; of a companion's drawing by the draft's own id.
export const draftsIn = kept => [...kept.drafts ?? []].map(([draft, text]) => ({ draft, ...inOneDraft(text) }));
export const draftOf = (kept, id) => draftsIn(kept).find(one => one.id === id || (one.kind === 'companion' && one.draft === id)) ?? null;

// ---------- the app ----------
export async function start({ browser, server, kept }) {
  const app = await startApp({ browser, server, kept });
  app.limit = 3000;                                            // (as the app has it: desktop/README.md, Closing the settings window)
  // How long the app takes for a command, each time it's asked: a number of ms, or a function that says one.
  app.takes = (command, ms) => Object.defineProperty(app.gates, command, { configurable: true, enumerable: true, get: () => sleep(typeof ms === 'function' ? ms() : ms) });
  // It says no to a command, `ms` after it's asked and never before the window is closing: what was refused earlier was said where
  // it was asked for. (On a busy computer the window can be asked to close later than any time that is set here.)
  app.refuses = (command, ms = 80) => {
    const { tickets } = app;
    app.takes(command, ms);
    const { get: later } = Object.getOwnPropertyDescriptor(app.gates, command);
    Object.defineProperty(app.gates, command, { configurable: true, enumerable: true, get: async () => { for (let ms = 0; app.tickets === tickets && ms < 20000; ms += 5) await sleep(5); await later(); } });
    app.fail[command] = true;
  };
  app.never = command => { app.gates[command] = new Promise(() => {}); };
  app.quick = () => { for (const command of Object.keys(app.gates)) delete app.gates[command]; };
  return app;
}
const asked = (what, name, args) => `__companions.${what}.${name}(${args.map(it => JSON.stringify(it ?? null)).join(', ')})`;
export const call = (page, what, name, ...args) => page.evaluate(asked(what, name, args));
// Several at the same moment, in this order, and nobody waits for one of them: [[what, name, ...args], …]
export const atOnce = (page, calls) => page.evaluate(`void (() => { ${calls.map(([what, name, ...args]) => `${asked(what, name, args)};`).join(' ')} })()`);
export const said = page => page.evaluate(`document.querySelector('.notices')?.textContent ?? ''`);
export const times = (text, name) => text.split(name).length - 1;
// Everything that is still on its way has arrived.
export async function settled(page) {
  for (const what of ['drafts', 'skins', 'animations']) await page.evaluate(`Promise.resolve(__companions.${what}.flush?.()).then(() => null)`);
}
// What a page's companion has: { skin, plays, off } as it's chosen there, the animations somebody made that it can play now (those that are picked, and
// all for now and then), the ids of those that are there and rest, the names where the menu reads them (of a skin, and of an animation for now and
// then), and everything it's painted from (`all`). A monitor loads a companion only when it comes there: then it has to have the same.
export const seen = (page, companion = BIT) => page.evaluate(`(async (id, { runtime }) => {
  if (!runtime.isReady(id)) await runtime.ready([id]);
  const { ability } = await import('/engine/abilities.js'), { asDrawing } = await import('/engine/block.js');   // (Clawd is a block: his are in his drawing.)
  // A picture of an animation, each square as the color it has: which letter stands for a color is nothing anybody sees.
  const shown = ({ variants, side, palette }, picture) => {
    const its = variants?.[picture] ?? side?.variants?.[picture];
    if (!its) throw new Error('no picture ' + picture);
    return { ...its, art: its.art.map(row => [...row].map(ch => palette[ch] ?? ch).join(' ')) };
  };
  const { skin, plays, does } = runtime.getCompanion(id), isTheirs = one => one.startsWith('my-'), { design } = runtime.inspect.cast.find(one => one.design.id === id) ?? runtime.inspect.all[id];
  const skins = Object.entries(design.skins ?? {}).filter(([one]) => isTheirs(one)), animations = (design.plays ?? []).filter(one => isTheirs(one.id)), { body } = asDrawing(design);
  return { skin, plays: Object.fromEntries(Object.entries(plays ?? {}).filter(([, one]) => one)), off: Object.entries(does ?? {}).filter(([, on]) => on === false).map(([one]) => one.slice(one.indexOf('.') + 1)).filter(isTheirs).sort(),
    animations: animations.map(({ id: one, as }) => one + ' ' + as).sort(), rests: runtime.getOwn(id).rests.map(one => one.id).sort(),
    names: Object.fromEntries([...skins, ...animations.filter(({ as }) => as === 'idle').map(({ id: one }) => [one, ability(id + '.' + one)])].map(([one, its]) => [one, its?.label])),
    all: JSON.stringify([skins.sort(([a], [b]) => (a < b ? -1 : 1)), animations.sort((a, b) => (a.id < b.id ? -1 : 1)).map(one => ({ ...one, pictures: one.steps.map(([picture]) => shown(body, picture)) }))], (name, value) => (name === 'label' ? undefined : value)) };
})(${JSON.stringify(companion)}, __companions)`);
export const inHex = n => `#${n.toString(16).padStart(6, '0')}`;
