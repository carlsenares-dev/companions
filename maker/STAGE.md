# The live preview

A small frame beside an editor's canvas in which the companion somebody is drawing already walks, sits, sleeps and travels. It's an `<iframe>`, because a page can hold only one runtime.

```js
import { createStage } from './maker/stage-link.js';
import { checkDesign } from './maker/stage-check.js';

const stage = createStage(element, { check: checkDesign, onRefused, onFailed, onState, label: 'Live preview' });
stage.show(design);                       // as often as it changes: at most one every 150 ms is sent, always the last
stage.show(design, { scenes: [scene] });  // with its animations that have things in them, each the `scene` in its file
stage.drop();                             // the newest can't be shown: none that is still on its way comes, the one in the frame goes on
await stage.play('fight.duel');           // { played, reason }: the keys and reasons of the runtime's Show me, and 'hop'
await stage.play('hop', { design: stage.show(design) });   // once, as soon as that design is there
await stage.loop('my-…', { design: stage.show(design) });  // one animation of its own over and over; stage.loop(null): no more
stage.loop('my-…', { design: stage.show(design), picture: 4 });   // ... from its fifth picture on, which somebody just changed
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
| `onFailed({ design, code, key, text, empty })` | `error`: it threw, in the move `key` when it was in one. The last good design is back, or the stage is `empty` |
| `onState({ state, ... })` | `loading`; `shown` with `design`, `notes`, `still` (a picture, because it's too big for the frame), `size` (CSS pixels to one of its own), `keys` and `noRoom` (the moves that need more height); `playing` with `key`; `looping` with `key`, the id of the animation that goes on over and over now, or `null` and the `reason` it's over; `picture` with `look`, the look of the picture of it that is on now (`my-...-2`), or `null` while none is; `empty` |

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

## One animation over and over

`loop(id, { design, picture })` plays one of a design's own animations (`plays`, by its `my-...` id) again and again, until `loop(null)`, a `play()` that comes to pass, or a newer design without it. In the editor `preview.loop(id, about, { picture })` does that, and Play and Stop stand in the place of Walk and Sleep. Every round is the engine's own (`engine/plays.js`), as it will be on the screen, and nothing else is played beside it. The shelves aren't drawn meanwhile, nor after Stop, until a move or the tour can go to them:

| For | What a round is |
|---|---|
| now and then | one turn on the floor, its `times` counted, then 0.7 seconds of rest: enough to see where a turn ends, and not long to wait |
| walking | along the floor at the pace its `stride` gives; at the end it turns and comes back |
| flying | its own way through the air, there and back: of several the first on which it's seen from the view of its pictures (`ways-seen.js`). The ways that turn to the side for a trip across, and are seen from the front only straight up and down, go up and down when the pictures are from the front. A flight goes on in the pictures where the last one ended, since many are shorter than a round and the last pictures would never be seen. On the screen each trip begins with the first |
| sleeping | it falls asleep once, and stays so |
| dancing | one move after the other on the floor, to the beat of a party (120 a minute): each a bar of four beats, or its round where that's longer. Its pictures take the time they have there, so a round is up to 1.4 times as long or as short as they say. At a party a ready dance comes between two of them |
| a fight | one round of the pictures and a short rest. Clicking the animation in the companion’s list plays it on another companion |
| a bug | a fresh one, met where there's room for it. It comes up in a hurry, and nobody hops for joy after it, so at most 1.5 seconds pass without a picture. What is left of the last one is gone by the next hit |

- **A newer design with the same id goes on with it.** It has the stage at once and begins its next round where the one before was, turned the same way and in the air if that was: a sleeper doesn't yawn again, and the same bug is there already, where it's hit from. Its usual look isn't seen between the two, also when the one before was just turning or resting.
- **`picture` is the one to begin with,** from 0, for one that somebody just changed: it's there at once, for its full time, and the rest of the turn follows. Only the first round of that design begins with it, every other one with the first picture (a flight where the last one ended). So whoever colors one picture click after click sees that one all the time, and then what comes after it.
  - Now and then: from there to the end of its `times`. Walking and flying: the first step, or the first of the flight, is that picture; so near the end of a walk, or of a flight aside, that it would hardly be seen, the companion goes the other way. Sleeping: so is the first of the nap. A bug: so is the first that is seen as it's met. If the hit comes before that picture the bug flies off with it. Dancing: from there to the end of the move.
  - It counts once for each design, and goes along with the design when both are asked for in one go, so nothing else is seen before it. Asked for later, it begins with it then.
  - Anything but the whole number of one of its pictures counts as none. Both ends look at that.
- It belongs to the design it's asked for with. That one isn't there any more: `dropped`. Without a `design` it's whichever is there once nothing newer is on its way. One that still waits when a newer design comes goes over to that.
- It resolves to `{ played: true }` with the first picture that's seen, else to `played: false` and the reason. When one that went on is over, `onState` says `looping` with `key: null` and the reason:

| Reason | |
|---|---|
| `unknown` | the design has no animation with that id |
| `dropped` | its design isn't there and won't come |
| `replaced` | something else was asked for after it |
| `stopped` | `loop(null)` |
| `gone` | a newer design came that doesn't have it |
| `skin` | it rests in the skin that is worn. Put on while it plays, that skin only holds it: it stands there, and goes on in another |
| `room` | the frame is too small for it |
| `unseen` | a flight whose own way hardly ever, or never, shows the view the pictures are for (a bee is seen from the side) |
| `failed` | it threw. It's named once by `onFailed`, with its id as the `key`, the last good design is back, and this design's isn't played again, whoever asks |
| `paused`, `empty` | closed, or its frame was loaded again; there is no design |

- Which picture is on is said with `picture`, each time it's another one and only then, so at most once a frame: between two rounds, in a turn and once it's over that is `null`. A newer design says nothing when it goes on with the picture that was on. Two pictures that are the same have one look.
- With the tour off it stands there afterwards, else the tour goes on. With less motion set in the system it's played all the same, because somebody asked. During a rest one that is asked for waits, and one that goes on goes on after it.

## Animations with things in them

They are no part of a design (`checkDesign` lets nothing through that it doesn't know), so they come beside it: `show(design, { scenes })`. Both ends read each as its file is read when it's opened (`sceneParts` in [`engine/scene-file.js`](../engine/scene-file.js)), and one that isn't right refuses the whole design: `scene`. In the frame they are laid in by the same function as in the app (`effective` in [`runtime/own.js`](../runtime/own.js)) and played by the same player ([`engine/scenes.js`](../engine/scenes.js)). One that this can't play yet (`isPlain` there) isn't laid in, so `loop()` answers `unknown`.

- **Its id** for `loop()`, and in `looping` and `onFailed`, is `sceneId(scene.id)` ([`engine/play-pictures.js`](../engine/play-pictures.js)): an animation of the other kind can have the same id in its file.
- **A round** is one turn, its `times` counted, then 0.7 seconds of rest where it ended. From the air it comes down in that rest, as on the screen. Then it goes back to where it began.
- **Room:** all of it is in the frame: everything that is there at any time, and the companion wherever it goes. That decides how large its squares are, how high the floor lies, and where it begins, so that all of that together is in the middle. There are no shelves then. It can get down to one pixel of the frame for a square, which is less than the runtime's smallest size: then the world has twice as many pixels to each side as the frame, or three times, and is shown so much smaller (`zoom` in `fitStage`). `size` in `shown` says how large a square is, so the page can give it more room. What doesn't fit even so stands still (`still`), and `loop()` answers `room`.
- **`picture`** is `{ row, step }`, both from 0. The first turn begins when that step does. Without a selected step, a new version continues where the previous one was if the round lasts as long. Otherwise it starts over. Selecting a step or continuing a round skips the fade-in.
- `picture` in `onState` says nothing about it: each of its rows has a picture of its own.

## Files

| File | What it does |
|---|---|
| `stage-link.js` | the editor's end: sends the designs, and what is asked for |
| `frame-link.js` | makes the frame, watches that it lives and loads it again when it stops answering; the same for the menu's big picture ([`SCENE.md`](SCENE.md)) |
| `stage.html`, `stage.js`, `stage.css` | the frame, and its end of the messages |
| `stage-lock.js` | the frame's first script: closes the functions the desktop app puts into its pages |
| `stage-check.js` | the check of a design, used at both ends: one that somebody makes goes through `cleanDesign` ([`engine/design-check.js`](../engine/design-check.js)), one with the id of a companion that comes with the app has to be that one, unchanged, but for skins somebody made for it (`my-...`, as `worn()` in [`coloring.js`](coloring.js) gives them), which are checked by themselves, and animations somebody made for it: next section |
| `stage-show.js` | the runtime in the frame: the tour, moves that are asked for, designs that fail, and which animation goes on over and over |
| `stage-loop.js` | the rounds of that one, for each moment |
| `ways-seen.js` | from where a companion is seen on each way through the air, for the rounds and for the views the editor offers |
| `stage-world.js` | the floor, the two shelves, and how big the companion is |

### Which check lets an animation through

- In a design somebody made from a drawing: `cleanDesign`, which knows `plays` as it knows everything else.
- In one of ours, and in one made of a player skin: `stage-check.js` takes the animations out (`withoutPlays` in [`engine/lay-plays.js`](../engine/lay-plays.js): `plays`, the looks called `my-...-<n>` and the letters only those have). What is left has to be exactly the design as it comes with the app, or pass the check of player skins, as before: otherwise `changed` or `damaged`. Then `laidOver` puts them back, and takes only what `cleanDesign`'s own rules for animations let through (`cleanPlays`: known moments and fields, whole rows, few enough pictures and squares), with colors that are `#rrggbb` under letters that only pictures get, and something to see in every picture. If it has a word to say about any of them, all is refused: `plays`.
- So nothing else gets in with an animation: any other field, move, look, letter or color is still there when the rest is compared, or is never read. What comes out is made anew from the app's own design and what was let through, not the object that came in. The one field no file has, the skins of ours in which an animation rests (`notIn`), comes along only with keys of its own skins.

## Messages

Every message has `stage`, the frame's number (a new one each time it's loaded), `design`, and `type`. Both ends take only messages from each other's window, their own origin and that number.

| To the frame | | From the frame | |
|---|---|---|---|
| `design` | `text`: the design as JSON, `begins`: `{ id, picture }` when an animation of it is to go on from there, `scenes`: its animations with things in them as JSON, only when there are any | `ready` | its code is loaded |
| `play` | `key`, `call` | `beat` | every second, unless it rests |
| `loop` | `id` (`null`: no more), `call`, `design`: the one it's for, `picture`: the one to begin with, if any | `looping` | `key`, `reason`: an animation goes on over and over now, or it's over |
| | | `picture` | `look`: another picture of it is on now, or none (`null`) |
| `wear` | `hat`, `skin` | `shown` | the design has been drawn without an error |
| `ground` | `look` | `refused`, `failed` | as above |
| `blink` | | | it shuts its eyes once, long enough to be seen |
| `pointer` | `at`: `[x, y]` in the frame's CSS pixels, `null` when it's gone | | where the person's pointer is over the frame; a finger is none |
| `tour`, `rest` | `on` | `playing`, `played` | a move began or ended; the answer to a `play` or a `loop` |
| | | `again` | load it again: it's on a screen with other pixels now |

## What keeps it apart

The frame runs only our own code and takes only checked data: a design is JSON text, checked on both ends. Its page has a policy of its own that lets it load from its own address and nowhere else, so it can't reach the app's either. `stage-lock.js` is a second lock. Tauri defines some of its functions so that no script can take them away; those stay, and calling them fails.

A design that throws is named and the last good one comes back once. A design that never ends its loop also stops the page around the frame, because both share a thread. Only the check can keep such a design out. So a frame that says nothing while the page around it goes on says nothing about the design either: the computer is busy, or was asleep. After three seconds (ten while it loads) it is loaded again and goes on with its design and animation, each time with twice as long to answer, up to eight times.

A known limit: a load of one of the app's own files that never ends (a move, or the design of a companion that comes with the app) holds up the designs after it. What somebody draws is only data and waits for nothing. While it is covered, a change of what it wears is still worked out and drawn once, unseen, and a design whose check was already running is refused at once.

## Trying and testing it

`python tools/serve.py`, then <http://127.0.0.1:8765/preview/stage.html>.

```sh
node --test tools/stage.test.mjs        # the world, the tour and designs that fail, on a pretend clock
node --test tools/stage-loop.test.mjs   # one animation over and over, and random orders of everything
node --test tools/stage-link.test.mjs   # what the editor's end sends, and when
node --test tools/stage-check.test.mjs  # which designs pass, and which skins and animations on our own companions
node tools/check-stage.mjs              # everything, in WebKit and Chrome
node tools/check-stage.mjs walk         # one part of it
```
