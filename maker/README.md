# maker

Makes companions out of what a person brings. So far that is a player skin, the 64 x 64 PNG block games use for a player's looks: one file in, one companion out, nothing to mark or set. Everything runs in the page; the file never leaves it. Plain modules without dependencies, the same in Node and in every browser.

| File | What it does |
|---|---|
| `skin/index.js` | `openSkin(bytes)`: the whole way from a file to a design |
| `skin/file.js` | checks the bytes before anything is decoded: a PNG, at most 1 MiB, 64, 128, 256 or 512 wide and as high or half as high; lets only the chunks with the picture through (no color profiles, animation, text) |
| `skin/png.js` | reads and writes PNGs, exact to the pixel |
| `skin/read.js` | `normalize` brings a picture to 64 wide, `looksLikeSkin` says whether it is a skin at all (which places it looks at and the limits are written there), `readSkin` gives the figure's parts and finds the eyes |
| `plans/player.js` | `build`: the parts as a design with `"plan": "player"` |
| `shades.js` | comparing colors and merging those that look alike |
| `companions.js` | `createMade`: what a menu does with a person's companions, from a file to one on screen |

## Opening a skin

```js
import { openSkin } from './maker/skin/index.js';
import { cleanName, newMadeId, readMade, writeMade } from './engine/made-file.js';
import { applyPlan } from './engine/plans.js';

const result = await openSkin(bytes, { eyes: 'auto', arms: 'auto' });
if (result.refused) show(result.refused.text);        // "too-big", "not-png", "size", "damaged", "too-old", "not-skin"
else if (result.unsure) ask(result.unsure.text);      // a person says yes: openSkin(bytes, { confirmed: true })
else {
  const design = { id: newMadeId(), name: cleanName(name) || 'My skin', ...result.design };
  const text = writeMade({ design, source: result.source });   // what to keep
  run(applyPlan(readMade(text).design));
}
```

- `eyes` is `"auto"`, `"none"` or where its left eye is on the 8 x 8 face, `{ c, r, w, h }` (column, row, width, height, in the left half, at most 3 x 4). `arms` is `"auto"`, `"wide"` or `"slim"`.
- `result.design` has the body and nothing else. Its moves, sword, bed and clothes come from the plan each time it's loaded ([`engine/plans.js`](../engine/plans.js)), so saved companions get what the plan learns later.
- `result.source` is what to keep with the companion: `{ plan, by, skin, eyes, arms }`, `skin` the picture at 64 wide as a PNG in base64. The design is made from exactly the pixels in it, so `openSkin(skinBytes(source), { eyes: source.eyes, arms: source.arms, confirmed: true })` gives the same design again.
- `result.notes`: `eyes` is `"found"`, `"unsure"` (show the person where they are and let them correct it) or `"none"`; `patch` where they are; `arms`; `old` for the 64 x 32 layout; `creature` for one that is one color all over; `colors` and `kept`.

## Keeping it

[`engine/made-file.js`](../engine/made-file.js) has the file of a made companion: `{ "format": "companion", "version": 1, "design", "source" }`, one JSON text.

- `writeMade({ design, source })` gives the text. The same companion always gives the same text, and the design's part of it stays the same whatever changes in the source.
- `readMade(text, { id, source: true })` never throws. It gives `{ design, source }`, or `{ problem }`: `"damaged"` (not such a file), `"newer"` (from a later version) or `"refused"` (a design this app doesn't make, or not the one with this `id`). `source` is `null` when there is none, when it can't be used, and when it wasn't asked for. `locked: true` beside a design means that the file has something this version would lose by writing it again: the companion runs, but its file has to stay as it is.
- A design that comes out of it was checked field by field (`checkPlayer`) against what this import can write and built anew. One wrong, missing or unknown field refuses it; nothing is repaired, only a missing `"group"` is put in. So a new field, letter or size in `plans/player.js` has to be added there too, and an app from before doesn't show such a companion. `applyPlan` comes after it: a design that already has its moves is refused.
- `newMadeId()` and `cleanName(text)` make its id and its name: at most 24 characters as a person counts them, nothing invisible, `""` when nothing is left.

## Making, changing and deleting them

[`companions.js`](companions.js) does what the menu's pages ask for. It has no page in it and runs in Node too.

```js
const made = createMade({ runtime, host });              // host: runtime/README.md, "Where a person's own companions are kept"
const answer = await made.addSkin(bytes, 'nova.png');    // { id, onScreen }, { unsure } or { refused: { code, text } }
```

- `addSkin(bytes, fileName, { confirmed })` opens the file, shows the companion, has it kept and puts it on screen, in this order. What can't be shown or kept leaves nothing behind. `onScreen: false`: it's there, but putting it on screen failed. `unsaved: true` beside `onScreen: true`: it's on screen, but the host couldn't save that.
- `change(id, { name, eyes, arms })` and `useFile(id, bytes, { confirmed })` give `{ id }` or the same answers. The new file is kept first, then shown; if it can't be shown, the old one is kept again, unless somebody has changed it since. When somebody else changed it before it was kept, the same change is made once more on what is kept by then. `{ refused, kept: 'new' }`: that failed too.
- `remove(id)`, `restore(id)` (as it was when it was deleted, on screen if it was) and `setOnScreen(id, on)`.
- `get(id)`: `{ source, notes, locked }`. `notes` is what `openSkin` found, null until its picture was looked at again after a start (`on(fn)` hears of it). `locked`: its file is from a newer version, so `change` and `useFile` refuse. `isMade(id)`, `problems()`, `ready` and `maxBytes` (more of a file needn't be read).
- Everything for one companion happens in the order it was asked for, and nothing is kept for one after its `remove` until its `restore`. `text` in a refusal is a sentence from `ui/strings.js` (`made.no.<code>`) that says what to do.

## Its own PNG reader, and the tests

Reading and writing the PNG is done here, not by the browser: a canvas changes the color of see-through pixels, and with a color profile or a gamma in the file it changes most of the others too, a little differently in each engine. The kept picture is written as the simplest PNG there is, 8-bit RGBA with every row as it is, packed by the platform's own `CompressionStream`: no dependency, a few KB, and every pixel comes back.

A slightly odd file opens as long as its whole picture is there: reading stops at the last pixel, and what's left out isn't looked at. That's also why a small file with a gigabyte packed inside does no harm.

It needs `DecompressionStream` and `CompressionStream` (Safari 16.4, Chrome 80, Node 18); without them the answer is "too-old".

To look at a skin as a companion: `node tools/skin-to-design.mjs skin.png`, then `node tools/gallery.mjs --only my-skin --out <folder>`. `--test-skins` does it for the six skins the tests use, all drawn in [`tools/skin/test-skins.mjs`](../tools/skin/test-skins.mjs).

```sh
node --test --test-concurrency=2 tools/skin-to-design.test.mjs tools/skin-outside.test.mjs tools/plans.test.mjs tools/made-file.test.mjs tools/made-companions.test.mjs tools/made-orders.test.mjs tools/made-menu.test.mjs
node tools/check-skin-decode.mjs    # the same pixels in Chrome, WebKit (on a Mac) and Node
```

Works with Minecraft skin files. Not an official Minecraft product.
