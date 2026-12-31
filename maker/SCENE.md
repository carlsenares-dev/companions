# The menu's big picture

On top of the menu's pages the companions a page is about are alive: one alone and large, everybody in a row, one under its parachute, or one with room to show a move. It's a page of its own in an `<iframe>`, because a page can hold only one runtime, and the page around the menu often has one already.

```js
import { createPicture } from './ui/menu/picture.js';
import { createScene } from './maker/scene-link.js';

const picture = createPicture(root, { scene: createScene, label: 'How it looks', pick: id => open(id), nameOf });
picture.put(place, { scene: 'close', cast: [{ id, design, settings }] });   // after every change, all of it anew
await picture.play('fox', 'fight.duel');                                   // { played, reason }, once it's over
picture.rest(true);                                                         // covered, or in the background: nothing is drawn
```

`ui/menu/picture.js` is the menu's side. It lies over the free place a page keeps and is never moved in the document, which would load the frame anew. The menu doesn't import anything from here: a host hands it `scene`. Without one, and while a frame is late, lost or never comes, the same companions stand there in a still picture (`ui/menu/still.js`), on which skins, clothes and the parachute are tried on too. Only moves can't be shown then: `lives` is false, and `play` answers `still`. The editor of an animation has a picture of its own, for a companion's moves as it does them by itself (`editor/itself.js`); the page's rests meanwhile.

## What can be seen

| `scene` | |
|---|---|
| `close` | one companion, as large as the picture allows |
| `chute` | the same, hanging under its open parachute |
| `line` | everybody beside each other in the size of the screen, on shelves when one row isn't enough, and smaller only when they wouldn't fit. With `front` that one is itself and the others are gray shapes. With `hidden` all are pale |
| `wide` | room to move: a tall window to jump off and lean on, a low one with text, the floor between them, and a beam to hang from for a move that needs one |
| `storm` | only the floor, and everything small: for two of them and something large that comes over both |

Everybody stands there at Still: nothing happens by itself but what their drawings do. How large one stands is worked out in `ui/menu/line-up.js`, for the frame and the still picture alike, so changing from one to the other moves nobody.

`cast` says who, in the order they stand in, each with its design and its settings. A design that is a new object is sent again; everything else is compared, and only what differs goes to the frame. Another scene or other companions are put up out of sight (`changing`), and a new hat isn't.

## Moves

`play(id, key, how)` takes the keys of Show me ([`runtime/showme.js`](../runtime/showme.js)), and:

| Key | |
|---|---|
| `walk` | along the floor and back |
| `parachute` | comes down from above |
| `attack` | its attack on a bug, or on another companion where that move takes one. With `how.attack` one move of an attack that is made of several |
| `attack.<style>.<move>` | the same as one key |
| `parties`, `fights`, `bugs`, `evil` | in a `line`: what they do together, each time begun by another one |

A move moves one from `close` to `wide` by itself (`fight.ultra`, the last resort of one that has one, to `storm`), and is over when the promise resolves: then the scene that was wanted is put up again. While it plays, changes wait, but for another scene or another move: those end it. Who isn't on the page but is needed (a friend, somebody to fight with, another one of its kind, whoever a move calls) comes along and leaves again.

`halt()`, another move and another scene end one at any moment, also while it waits for its scene or something still loads for it. Nothing of it stays on anybody then: not evil, not another form, no paint, clothes of its own or little ones (`plain` in `scene-show.js`). After one that nobody ended these stay as they do on the screen, until another scene is put up or the picture is out of sight. What a companion keeps for itself goes on as on the screen: how full Beep's battery is, the number on Unread, what floats in Slime.

Whoever asked for a move that is ended hears it at once (`replaced`), whatever the frame is still busy with.

`played: false` has a `reason`: those of Show me, `elsewhere` for a move that needs more of a screen (`shows(id, key)` says so beforehand; the list is in `scene-keys.js`), `empty` when nobody is there, `paused` when the frame rests, is lost or takes too long, `replaced`, and `still`.

### Room for a move

On the screen a move that has no room turns into another one, or into nothing: a hop instead of a bridge. In here it would do that every time, so a move that needs more than `wide` has says it, in its ability, in the companion's own pixels: `needs: { up: 26, sky: 46 }` ([`engine/abilities.js`](../engine/abilities.js) has all the words). While it plays its window is that high or wide, or there is none, another one of its kind is there with it, and everybody is drawn smaller, by whole pixels of the screen, where all of it wouldn't go into the picture. Afterwards the scene is as it was. A move without `needs` has the scene as it always is. An animation with things in it (`engine/scenes.js`) needs no words: it has the floor alone, as much of it as all of it takes.

Write the numbers with the constants of the move's own rule, so they go along when that changes. An attack that takes another companion is asked by its rule for a duel (`fits`) anyway, and says only what it needs beyond that. `node tools/check-scene.mjs every --who <id>` finds a move that shows nothing of its own.

## Files

| File | What it does |
|---|---|
| `scene-link.js` | the menu's end: what is wanted, which of it the frame has heard of, moves and their answers |
| `frame-link.js` | makes a frame, watches that it lives and loads it again; the same for the editors' preview |
| `scene.html`, `scene.js`, `scene.css` | the frame, and its end of the messages |
| `scene-show.js` | the runtime in the frame: who is there, where they stand, what they wear, the pointer |
| `scene-world.js` | the scenes: what there is to stand on, and the windows and shelves the page shows |
| `scene-moves.js` | what a move needs, where it begins, and who comes along for it |
| `scene-keys.js` | which moves can't be shown |
| `scene-check.js` | the check of a design, used at both ends |

## Messages

Every message has `stage`, the frame's number (a new one each time it's loaded), and `type`. Both ends take only messages from each other's window, their own origin and that number. An answer has the `call` of what it answers.

| To the frame | | From the frame | |
|---|---|---|---|
| `design` | `id`, `n`: which one of its designs this is, `text`: the design as JSON | `ready` | its code is loaded |
| `show` | `scene`, `cast`: `[{ id, settings }]`, `front`, `size`, `hidden`, `call` | `beat` | every second, unless it rests |
| `wear` | `id`, `settings` | `shown` | `call`, `missing`: the scene has been drawn, without those |
| `hats` | `hats`: those that people made and that somebody in it has on, each as in its file with its `for`. Before the `show` or `wear` that puts one on | | |
| `play` | `id`, `key`, `how`, `call` | `played` | `call`, `played`, `reason`, `moved`: whether they stand elsewhere now than was wanted |
| `halt` | | `halted` | `moved` |
| `dress` | `values`: the look's colors and two heights | `refused`, `failed` | `id`, `text`: a design didn't get through the check, or threw |
| `snow`, `rest` | `on` | `over` | `id`, `box`: who is under the pointer in a `line`, or `null` |
| `pointer` | `at`: `[x, y]` in the page's pixels, or `null` | `who` | `call`, `id`, `box` |
| `who` | `at`, `call` | `again` | load it again: it's on a screen with other pixels now |

## What keeps it apart

What [`STAGE.md`](STAGE.md) says about the editors' preview holds here too: a companion somebody made is a stranger's file. The page has the same policy and its first script is the same lock (`stage-lock.js`). A design goes as JSON text and is checked at both ends, each by itself (`scene-check.js`, which is the preview's check): one that isn't right, or throws while it's drawn, is missing by its name in `missing`, the others stay, and a better one under its id brings it back. Of the look only names and values the frame knows are taken.

The frame can't be clicked (`pointer-events: none`): a file dropped on it, a turn of the wheel or the keyboard after a click would be gone from the menu. The menu's element over it takes the pointer, and says to the frame where it is.

Where each companion's moves are a file of their own, as on a website, one can take long to come, or not come at all. The scene it is in waits for it, and another one doesn't. One the frame refused is sent again with the next scene that wants it: its file may be there by then.

A frame that says nothing while the page around it goes on is loaded again, as in [`STAGE.md`](STAGE.md). All that is wanted is kept at the menu's end and told to the new one. What was playing has ended.

Known limits: three moves can't be shown (`scene-keys.js`), and speech bubbles are in English in here.

## Testing it

```sh
node --test tools/line-up.test.mjs      # how large, and on which shelf
node --test tools/scene-link.test.mjs   # what the menu's end sends, and when; a frame that is late or lost
node --test tools/scene-show.test.mjs   # the runtime in the frame, on a pretend clock
node --test tools/scene-orders.test.mjs # both ends together, in random orders of all a menu can ask
node --test tools/scene-check.test.mjs  # which designs pass
node tools/check-scene.mjs              # everything, in WebKit and Chrome
node tools/check-scene.mjs moves        # one part of it
node tools/check-scene.mjs every --who fox,owl   # every move of these, quickly, and whether each is itself: after adding or changing one
```
