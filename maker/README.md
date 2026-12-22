# maker

Makes companions out of what a person brings: a player skin, the 64 x 64 PNG block games use for a player's looks (one file in, one companion out, nothing to mark or set), or a drawing of their own in the pixel editor. The editor's screen isn't here yet, only everything under it. Everything runs in the page; nothing leaves it. Plain modules without dependencies, the same in Node and in every browser.

| File | What it does |
|---|---|
| `skin/index.js` | `openSkin(bytes)`: the whole way from a file to a design |
| `skin/file.js` | checks the bytes before anything is decoded: a PNG, at most 1 MiB, 64, 128, 256 or 512 wide and as high or half as high; lets only the chunks with the picture through (no color profiles, animation, text) |
| `skin/png.js` | reads and writes PNGs, exact to the pixel |
| `skin/read.js` | `normalize` brings a picture to 64 wide, `looksLikeSkin` says whether it is a skin at all (which places it looks at and the limits are written there), `readSkin` gives the figure's parts and finds the eyes |
| `plans/player.js` | `build`: the parts as a design with `"plan": "player"` |
| `shades.js` | comparing colors and merging those that look alike |
| `source.js` | a drawing in the pixel editor (its source), every change to it, undo; what a source is and its check are in [`engine/made-source.js`](../engine/made-source.js) |
| `guess.js` | finds eyes from one tap, legs, arms, hanging parts and where a hat sits; says how often it's right |
| `plans/free.js` | `build`: a drawing as a design |
| `companions.js` | `createMade`: what a menu does with a person's companions, from a file to one on screen |
| `drafts.js` | `createDrafts`: drawings somebody still works on, kept until they become a companion |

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

## A drawing

```js
import { createHistory, emptySource, paint, setPart } from './maker/source.js';
import { eyeAt, foundAgain } from './maker/guess.js';
import { build } from './maker/plans/free.js';

const history = createHistory(emptySource('legs', 16, 16));
// After each stroke, and after another kind of body, which is about both views:
const change = next => history.push(['front', 'side'].reduce((source, view) => foundAgain(source, view, history.now()), next));
change(paint(history.now(), 'front', [[4, 3], [11, 3]], '#1b2a40'));
const eye = eyeAt(history.now().front.art, [4, 3]);                              // a tap on an eye: { box, twin, sure }
change(setPart(history.now(), 'front', 'eyes', { how: 'painted', boxes: [eye.box, eye.twin].filter(Boolean) }));
const { design, notes, parts, problem } = build(history.now(), { name: 'Pebble' });
```

- A source never changes: every function gives a new one, or the same object when nothing changes or it can't be done (moved further, an added part wouldn't fit any more). `cleanSource(json)` gives one from anywhere, or `null`, and never throws; it gives back what these functions made as it is. `fill` takes one square, or a list of them for one change (a square and its mirror image).
- What a person painted is never changed. Its limbs and eyes are painted into `art`; the parts only say where they are: `"auto"` (found, and looked for again after a stroke, legs and hanging parts also after `setKind`: `foundAgain`), `"painted"` (marked by the person), `"added"` (not in the drawing, in the engine's own fields) or `"none"`.
- `build` always answers for a source that `cleanSource` gave: with a design that `cleanDesign` ([`engine/design-check.js`](../engine/design-check.js)) gives back unchanged, or with a `problem`. The codes in `problem` and `notes`, and what `parts` has for the outlines, are at the top of `plans/free.js`.
- At rest a companion shows every painted square where it was painted, in its color, from the front and from a side drawn by hand; what can't be shown like that has a note. The engine has one length for all legs and one kind of eyes for both views. So when the legs are longer in one view, there only their lowest rows move, as many as both views have (`legs-part`), and when a part is added in one view and painted in the other, `build` paints the added one in, as it looks at rest.
- Five whole drawings are in [`tools/maker/`](../tools/maker), with a companion's file as the first version wrote it (`saved-free-1.json`): it always has to open and build the same design.

## Keeping it

[`engine/made-file.js`](../engine/made-file.js) has the file of a made companion: `{ "format": "companion", "version": 1, "design", "source" }`, one JSON text.

- `writeMade({ design, source })` gives the text. The same companion always gives the same text, and the design's part of it stays the same whatever changes in the source.
- `readMade(text, { id, source: true })` never throws. It gives `{ design, source }`, or `{ problem }`: `"damaged"` (not such a file), `"newer"` (from a later version) or `"refused"` (a design this app doesn't make, or not the one with this `id`). `source` is `null` when there is none, when it can't be used, and when it wasn't asked for. `locked: true` beside a design means that the file has something this version would lose by writing it again: the companion runs, but its file has to stay as it is.
- A skin's design that comes out of it was checked field by field (`checkPlayer`) against what this import can write and built anew. One wrong, missing or unknown field refuses it; nothing is repaired, only a missing `"group"` is put in. So a new field, letter or size in `plans/player.js` has to be added there too, and an app from before doesn't show such a companion. `applyPlan` comes after it: a design that already has its moves is refused.
- One that was drawn has no `"plan"` in its design and `"plan": "free"` in its source. Its design goes through `cleanDesign`, its source through `cleanSource`. What this version doesn't know in either is left out, the companion runs, and the file is `locked`. So is one whose design comes out of the check any other way than it's in the file (a name that's too long, a description over two lines).
- `newMadeId()` and `cleanName(text)` make its id and its name: at most 24 characters as a person counts them, nothing invisible, `""` when nothing is left.

## Making, changing and deleting them

[`companions.js`](companions.js) does what the menu's pages ask for. It has no page in it and runs in Node too.

```js
const made = createMade({ runtime, host });              // host: runtime/README.md, "Where a person's own companions are kept"
const answer = await made.addSkin(bytes, 'nova.png');    // { id, onScreen }, { unsure } or { refused: { code, text } }
```

- `addSkin(bytes, fileName, { confirmed })` opens the file, shows the companion, has it kept and puts it on screen, in this order. What can't be shown or kept leaves nothing behind. `onScreen: false`: it's there, but putting it on screen failed, or somebody else has taken it off again. `unsaved: true` beside `onScreen: true`: it's on screen, but the host couldn't save that.
- `change(id, { name, eyes, arms })` and `useFile(id, bytes, { confirmed })` give `{ id }` or the same answers. The new file is kept first, then shown; if it can't be shown, the old one is kept again, unless somebody has changed it since. When somebody else changed it before it was kept, the same change is made once more on what is kept by then. `{ refused, kept: 'new' }`: that failed too.
  One that was drawn has no skin: `change` takes only a name for it, and `useFile` refuses.
- `remove(id)`, `restore(id)` (as it was when it was deleted, on screen if it was) and `setOnScreen(id, on)`.
- `get(id)`: `{ source, notes, locked }`. `notes` is what `openSkin` found, null until its picture was looked at again after a start (`on(fn)` hears of it). `locked`: its file is from a newer version, so `change` and `useFile` refuse. `isMade(id)`, `problems()`, `ready` and `maxBytes` (more of a file needn't be read).
- Everything for one companion happens in the order it was asked for, and nothing is kept for one after its `remove` until its `restore`. `text` in a refusal is a sentence from `ui/strings.js` (`made.no.<code>`) that says what to do.

## Drawings somebody still works on

[`drafts.js`](drafts.js) keeps them while they are colored and makes them companions. No page in it either.

```js
const drafts = createDrafts({ host, made });             // made: createMade's; host.drafts keeps the files
const { source, name, from } = await drafts.open(id);    // from: 'draft' or 'companion'; or { refused: { code, text } }
drafts.keep(id, source, name).then(({ id, became }) => …);   // after every change, right away
const answer = await drafts.use(id, { design, source, name });   // "Use it"
```

Nothing that was confirmed as kept is lost, and a companion changes only by `use`.

- **The file**: `{ "format": "companion-draft", "version": 1, "name", "was", "source" }`, one JSON text (`writeDraft`, `readDraft`). `name` is null while it's called what its companion is called. `was` is null for a new one, else the mark (`markOf`) of the companion's drawing when the work on it began. A draft can be unfinished or empty, and needs no design. One with anything in it that this version doesn't know is `locked`: listed, never opened, written over or deleted. A later version that adds something to a drawing raises its `by`: that is all the desktop app's own check looks at inside `source`, so without it an older app would take the drawing for one of its own.
- **`keep`** sends the newest state 0.8 seconds after a change at the latest, one save at a time. A new drawing (its id is from `newMadeId()`) is first kept when a square is colored. `became` in the answer: `'kept'`; `'as-new'` with the new `id` (somebody else has changed, used or deleted the same draft since: this one goes on beside it, and `text` says so); `'refused'` with `refused: { code, text }` (the last kept state stays, this page holds the newer one and tries again every 5 seconds); `'empty'`; `'discarded'`.
- **`use`** keeps the drawing as it is now, saves the companion and looks whether that is what is kept, puts a new one on screen (one that is off stays off), and only then takes the draft away. Whatever fails, the draft stays. When the companion doesn't look any more as it did when the work began, or is gone, it becomes one of its own (`'as-new'`). A draft that says what its companion says goes away at the next start.
- `discard(id)` and `undoDiscard(id)`; `remove(id)` and `restore(id)` for a companion with its draft, the draft first each time. They answer `{ id }` or `{ refused }`, the last two like `createMade`'s. `discard` takes the draft that was opened or kept here: when another window has changed it since, the answer is `changed` and nothing is taken; asked again, it takes the one in the list. When a draft can't be deleted, its companion isn't either, and `remove` answers `not-deleted`. `restore` has `draft: { code, text }` when only the draft couldn't come back, and so has `remove` when the companion couldn't be deleted and its draft couldn't be put back: `restore(id)` tries that again.
- **After an undo** this page goes on with the draft only if it's the one its work was painted on. When another one has its place by then, that one stays, and what this page still has goes on beside it as a new one: `on` tells it with `'as-new'` and the new `id`, and `undoDiscard` answers with that when the discarded one itself came back like this. When the host can't bring the draft back, changes that were never sent stay in `all()` and `unsent()` and are tried again like any other.
- `all()`: `[{ id, name, new, locked, source }]` for a list, `on(fn)` for its changes, `problems()`, `ready`. `unsent()` is what this page holds and the host hasn't confirmed, and `flush()` sends it now: for a page that is hidden or closed.

Known limits: a browser tab that is closed within 0.8 seconds of the last stroke can lose that stroke, since the browser doesn't wait for its storage (the desktop app's window does). A drawing that goes on as one of its own exists twice until one is discarded. The host keeps the last thing it deleted under an id, so Undo brings back that one: a drawing that went with a companion can't come back once another one of the same companion has gone after it. A file that another program puts into the folder in the instant between the app's look at it and its own save is written over.

## Its own PNG reader, and the tests

Reading and writing the PNG is done here, not by the browser: a canvas changes the color of see-through pixels, and with a color profile or a gamma in the file it changes most of the others too, a little differently in each engine. The kept picture is written as the simplest PNG there is, 8-bit RGBA with every row as it is, packed by the platform's own `CompressionStream`: no dependency, a few KB, and every pixel comes back.

A slightly odd file opens as long as its whole picture is there: reading stops at the last pixel, and what's left out isn't looked at. That's also why a small file with a gigabyte packed inside does no harm.

It needs `DecompressionStream` and `CompressionStream` (Safari 16.4, Chrome 80, Node 18); without them the answer is "too-old".

To look at a skin as a companion: `node tools/skin-to-design.mjs skin.png`, then `node tools/gallery.mjs --only my-skin --out <folder>`. `--test-skins` does it for the six skins the tests use, all drawn in [`tools/skin/test-skins.mjs`](../tools/skin/test-skins.mjs).

```sh
node --test --test-concurrency=2 tools/skin-to-design.test.mjs tools/skin-outside.test.mjs tools/plans.test.mjs tools/made-file.test.mjs tools/made-companions.test.mjs tools/made-orders.test.mjs tools/made-menu.test.mjs
node --test tools/draft-file.test.mjs tools/drafts.test.mjs    # drawings somebody still works on; DRAFT_RUNS=3000 plays so many by chance (long)
node --test --test-concurrency=2 tools/free-drawing.test.mjs tools/free-drawing-day.test.mjs   # drawings; DRAWINGS=5000 tries so many by chance, and more changes (long)
node tools/lib/painted-companions.mjs -v                   # how often the guesses are right, and where they're wrong
node tools/check-skin-decode.mjs    # the same pixels in Chrome, WebKit (on a Mac) and Node
```

Works with Minecraft skin files. Not an official Minecraft product.
