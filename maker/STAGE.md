# The live preview

A small frame beside an editor's canvas in which the companion somebody is drawing already walks, sits, sleeps and travels. It's an `<iframe>`, because a page can hold only one runtime.

```js
import { createStage } from './maker/stage-link.js';
import { checkDesign } from './maker/stage-check.js';

const stage = createStage(element, { check: checkDesign, onRefused, onFailed, onState, label: 'Live preview' });
stage.show(design);                       // as often as it changes: at most one every 150 ms is sent, always the last
stage.drop();                             // the newest can't be shown: none that is still on its way comes, the one in the frame goes on
await stage.play('fight.duel');           // { played, reason }: the keys and reasons of the runtime's Show me, and 'hop'
await stage.play('hop', { design: stage.show(design) });   // once, as soon as that design is there
stage.wear({ hat: 'tophat', skin: 'galaxy' });
stage.blink();
stage.ground('checkered');                // light, dark or checkered
stage.tour(false);                        // it stands until it's asked for something
stage.rest(true);                         // covered, or in the background: nothing is drawn
stage.destroy();
```

The element's size is the frame's (340 x 220, 340 x 200 and 320 x 130 are tested), and it can change while it runs. Without a `check` there is no preview. While it rests only the newest design is kept; it's checked and shown, or refused, once the rest is over, and a move that is asked for meanwhile answers `paused`. After `destroy()` every call does nothing. The answers have codes, never texts for people:

| Answer | When |
|---|---|
| `onRefused({ design, code, text, notes })` | the check didn't let the design through |
| `onFailed({ design, code, key, text, empty })` | `error`: it threw, in the move `key` when it was in one. `stuck`: the frame stopped answering. The last good design is back, or the stage is `empty` |
| `onState({ state, ... })` | `loading`; `shown` with `design`, `notes`, `still` (a picture, because it's too big for the frame), `size` (CSS pixels to one of its own), `keys` and `noRoom` (the moves that need more height); `playing` with `key`; `empty` |

`design` is the number `show()` returned. Answers about an older design than the newest are left out, but for one: a frame that had to be loaded again begins with the last good design, and its first `shown` names that.

## Showing what a change does

Somebody changes something and is to see it once: `play(key, { design })` with the number `show()` gave. In the editor `preview.show(design, about)` and then `preview.play(key, about)` do that.

- It's played as soon as that design has been drawn, at once when it's there already (a change that was taken back before it was built makes no new design).
- Only the last one counts. The one before it is answered `replaced`; one whose design never gets there, because a newer one came, `drop()` was called or it was refused or failed, is answered `dropped`.
- The tour waits for it and goes on afterwards. It's played with less motion set in the system too, because somebody asked for it.
- `key` is a key of Show me, or `hop`: once up and down on the spot, with its own hop if it has one. A leap goes a little to the side: on the spot it would look like the plain hop. One that is in the air just then comes down first.
- `near` shows how it walks: along the floor, to the end that is farther away. From a shelf it comes down first.
- `pointer` plays with the person's own pointer while that is over the frame, which the editor's end tells it by itself. Until it comes, and when it's gone again, there is one of the stage's own (`arrow.js`), across from the companion and over its head, and it's gone when the move is over. Otherwise the companion hears of no pointer in here.
- Undo and Redo are to play nothing. In the editor `plays` in `editor/work.js` has the move and the step it's for, set by the action itself and gone after both: `firm` is an example.

## Files

| File | What it does |
|---|---|
| `stage-link.js` | the editor's end: makes the frame, sends the designs, loads the frame again when it stops answering |
| `stage.html`, `stage.js`, `stage.css` | the frame, and its end of the messages |
| `stage-lock.js` | the frame's first script: closes the functions the desktop app puts into its pages |
| `stage-check.js` | the check of a design, used at both ends: one that somebody makes goes through `cleanDesign` ([`engine/design-check.js`](../engine/design-check.js)), one with the id of a companion that comes with the app has to be that one, unchanged, but for skins somebody made for it (`my-...`, as `worn()` in [`coloring.js`](coloring.js) gives them), which are checked by themselves |
| `stage-show.js` | the runtime in the frame: the tour, moves that are asked for, designs that fail |
| `stage-world.js` | the floor, the two shelves, and how big the companion is |

## Messages

Every message has `stage`, the frame's number (a new one each time it's loaded), `design`, and `type`. Both ends take only messages from each other's window, their own origin and that number.

| To the frame | | From the frame | |
|---|---|---|---|
| `design` | `text`: the design as JSON | `ready` | its code is loaded |
| `play` | `key`, `call` | `beat` | every second, unless it rests |
| `wear` | `hat`, `skin` | `shown` | the design has been drawn without an error |
| `ground` | `look` | `refused`, `failed` | as above |
| `blink` | | | it shuts its eyes once, long enough to be seen |
| `pointer` | `at`: `[x, y]` in the frame's CSS pixels, `null` when it's gone | | where the person's pointer is over the frame; a finger is none |
| `tour`, `rest` | `on` | `playing`, `played` | a move began or ended; the answer to a `play` |
| | | `again` | load it again: it's on a screen with other pixels now |

## What keeps it apart

The frame runs only our own code and takes only checked data: a design is JSON text, checked on both ends. Its page has a policy of its own that lets it load from its own address and nowhere else, so it can't reach the app's either. `stage-lock.js` is a second lock. Tauri defines some of its functions so that no script can take them away; those stay, and calling them fails.

A design that throws is named and the last good one comes back once. A frame that says nothing for three seconds is loaded again, at most twice for the same design. A design that never ends its loop also stops the page around the frame, because both share a thread. Only the check can keep such a design out.

A known limit: a load of one of the app's own files that never ends (a move, or the design of a companion that comes with the app) holds up the designs after it. What somebody draws is only data and waits for nothing. While it is covered, a change of what it wears is still worked out and drawn once, unseen, and a design whose check was already running is refused at once.

## Trying and testing it

`python tools/serve.py`, then <http://127.0.0.1:8765/preview/stage.html>.

```sh
node --test tools/stage.test.mjs        # the world, the tour and designs that fail, on a pretend clock
node --test tools/stage-link.test.mjs   # what the editor's end sends, and when
node --test tools/stage-check.test.mjs  # which designs pass, and which skins on our own companions
node tools/check-stage.mjs              # everything, in WebKit and Chrome
node tools/check-stage.mjs walk         # one part of it
```
