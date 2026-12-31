# maker

Makes companions out of what a person brings: a player skin, the 64 x 64 PNG block games use for a player's looks (one file in, one companion out, nothing to mark or set), or a drawing of their own in the pixel editor. Everything runs in the page; nothing leaves it. Plain modules without dependencies, the same in Node and in every browser.

| File | What it does |
|---|---|
| `skin/index.js` | `openSkin(bytes)`: the whole way from a file to a design; `reopenSkin(source)`: once more from what was kept |
| `skin/file.js` | checks the bytes before anything is decoded: a PNG, at most 1 MiB, 64, 128, 256 or 512 wide and as high or half as high; lets only the chunks with the picture through (no color profiles, animation, text) |
| `skin/png.js` | reads and writes PNGs, exact to the pixel |
| `skin/read.js` | `normalize` brings a picture to 64 wide, `looksLikeSkin` says whether it is a skin at all (which places it looks at and the limits are written there), `readSkin` gives the figure's parts and finds the eyes |
| `plans/player.js` | `build`: the parts as a design with `"plan": "player"` |
| `shades.js` | comparing colors and merging those that look alike |
| `picture-file.js` | `openPicture`: from the file of any other picture (PNG, JPEG, WebP, GIF) to its pixels; reads its kind and size before anything decodes it |
| `picture.js` | makes a drawing of it: `readPicture` says what is seen in it, `drawingOf` draws it (below) |
| `picture-part.js`, `picture-reader.js`, `picture-worker.js` | the same for a part of a picture, again and again while somebody changes it, beside the page (below). `picture-reader.js` can do that for anything that is made of a picture |
| `app-icon/index.js` | `appIconCharacters(picture, { name, category })`: an app's icon as up to three different characters to pick from, each a drawing the editor opens (a source) with ready eyes, legs and arms; or `problem`, `"broken"`, `"empty"` or `"failed"`. The host keeps the source and doesn't make it again; `name` is the app's own, not a translated one. `look.js` says what is on the icon, `characters.js` draws the three (the sign as the body, `lines.js` for a thin one; a creature with the sign on it; a creature of its colors, `tile.js` for the tile itself), `hints.js` holds the few things no rule can know, `moves.js` the moves by the app's category. No picture of an icon is in the repository: `tools/app-icon.test.mjs` draws its own |
| `app-icon/reader.js`, `worker.js`, `marked.js` | `readIcon(picture, { name, category }, answer)`: the same beside the page, for the one app somebody picked: `{ characters: [{ design, source }] }`, each with its design and with the mark that it's from an icon, or `{ problem }`. What goes wrong in there is written to the page's log |
| `source.js` | a drawing in the pixel editor (its source), every change to it, undo; what a source is and its check are in [`engine/made-source.js`](../engine/made-source.js) |
| `edges.js` | the edges of a drawing's paper for companions and animations, including how much it can grow or shrink and where its pixels go |
| `guess.js` | finds eyes from one tap, legs, arms, hanging parts and where a hat sits; says how often it's right |
| `plans/free.js` | `build`: a drawing as a design |
| `plans/skins.js` | `skinsOn`: the skins somebody made for a drawing, fitted to what was just built from it; what is seen of them after each change |
| `plans/plays.js` | `playsOn`: the animations somebody made for a drawing, those that are picked laid into what was just built from it; what is seen of them after each change |
| `room.js` | `hasRoom`: whether the companion's file and its draft can hold a change |
| `copy.js` | `copyOf`: one of our companions as a drawing in the pixel editor, to begin with |
| `arms.js` | two arms, each by itself: `apart` takes a design's arms apart, `together` writes them as the design says them, `alone` leaves one, `asideOf` gives ready ones as the side view has them, `paired` puts two that are alone together, `turnedOver` puts each on the other side |
| `shapes.json` | the templates somebody can start from in the pixel editor (below) |
| `arrow.js` | the mouse pointer, drawn: for the pictures and the preview of a companion that plays with one |
| `stage*`, `scene*`, `frame-link.js` | moving companions in a frame of their own: the editor's preview ([`STAGE.md`](STAGE.md)) and the menu's big picture ([`SCENE.md`](SCENE.md)) |
| `editor/` | the pixel editor itself, the screen (below) |
| `companions.js` | `createMade`: what a menu does with a person's companions, from a file to one on screen |
| `drafts.js` | `createDrafts`: drawings somebody still works on, kept until they become a companion |
| `own-skins.js` | `createSkins`: somebody's own skins for a companion that is there already: colored, kept, put on, changed and deleted |
| `own-animations.js` | `createAnimations`: the same for somebody's own animations: made, kept, picked for a moment or switched on, changed and deleted |
| `own-hats.js` | `createHats`: the hats somebody makes, one list for everybody: drawn, kept, put on, copied, changed and deleted |
| `hat-rows.js` | `rowsOfHat`: one of our hats as somebody would have drawn it, for a copy of it |
| `carry-plays.js` | `openCarry`: what somebody colors on the companion once it has animations, carried into their pictures (below) |
| `kept-things.js` | what is the same for all that somebody makes for such a companion: files, unfinished changes, names and every Undo |
| `choices.js` | what is chosen of it: put on, picked or switched on, saved, and taken back when it couldn't be saved |
| `file-name.js` | `fileNameFor(kind, name)`: what the file is called that somebody saves of what they made |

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

- `eyes` is `"auto"`, `"none"` or where its left eye is on the 8 x 8 face, `{ c, r, w, h }` (column, row, width, height, in the left half, at most 3 x 4). The right one is its mirror image, or `other: { c, r, w, h }` in the right half; a version without that says it's from a newer one and leaves the file as it is. `arms` is `"auto"`, `"wide"` or `"slim"`.
- `result.design` has the body and nothing else. Its moves, sword, bed and clothes come from the plan each time it's loaded ([`engine/plans.js`](../engine/plans.js)), so saved companions get what the plan learns later.
- `result.source` is what to keep with the companion: `{ plan, by, skin, eyes, arms }`, `skin` the picture at 64 wide as a PNG in base64. The design is made from exactly the pixels in it, so `reopenSkin(source)` gives the same design again, and `reopenSkin(source, { eyes, arms })` the same with other eyes or arms.
- What a person adds to a skin goes in with it and is kept in `result.source` too, each only where there is any: `painted` (letters over the pixels of each part, as `readSkin` gives them), `colors` (what the letters are, at most 32 of which 16 are painted with) and `follows` (which color of the figure one of them goes along with in the shared skins) make the design's paint; `plays` (animations of its own) and `picks` (which of them it uses) are only kept. Paint goes with the pixel, so it stays when the eyes or arms are set anew. Without paint the design is the same to the byte.
- `result.notes`: `eyes` is `"found"`, `"unsure"` (show the person where they are and let them correct it) or `"none"`; `patch` where they are; `arms`; `old` for the 64 x 32 layout; `creature` for one that is one color all over; `colors` and `kept`.

## A picture as a beginning

```js
import { foundAgain } from './maker/guess.js';
import { openPicture } from './maker/picture-file.js';
import { drawingOf, readPicture } from './maker/picture.js';
import { emptySource } from './maker/source.js';

const { picture, refused } = await openPicture(file);     // refused: "not-picture", "too-big", "too-large", "damaged", "slow"
const read = readPicture(picture);                        // once for a picture; read.problem: "empty", "one-color", "narrow", "broken"
const { art, colors, kept, cut } = drawingOf(picture, read, { size: 24, colors: 16 });   // again for every change
const empty = emptySource('legs', art[0].length, art.length);
const source = foundAgain({ ...empty, colors, front: { ...empty.front, art } }, 'front', empty);
```

- **A sprite drawn larger** (`kept.as` is `"sprite"`) comes back square for square, whatever its scale, also with soft edges or out of a JPEG. It has its own size, so `size` does nothing. `read.grid.others` are the same with finer squares: `drawingOf(picture, { ...read, grid: read.grid.others[0] })`; with `grid: null` it's shrunk like any other picture.
- **A small picture** (`"pixels"`, its figure at most 48 pixels a side) is taken as it is, a pixel a square, unless a smaller `size` is asked for.
- **Anything else** (`"small"`) is shrunk to `size` squares, 12 to 48. Without a size it's 24. The editor asks for `size: 'auto'` until somebody moves the size slider. When many squares contain two distinct colors or a partial edge it starts at 36 or 48 instead. `kept.size` gives the chosen size before trimming.
- Each square usually gets the color it has most of. Thin dark lines and light gaps in dark areas can win with less. Nearly identical shades are joined before counting colors. Small spots that may be eyes get extra weight, limited when shrinking so two large areas can still have different colors.
- One color all around it is taken away as far as it's joined to the edge (`kept.background` is `"gone"`). `background: false` gives it back, `true` takes it away where that wasn't clear (`"mixed"`, `"kept"`). `cut` lists the squares of the drawing that went with it, so that a white eye at a white edge can be painted back.
- Without `colors` a sprite and a small picture keep up to 64 colors, and anything else gets at most 16.
- `openPicture` checks a PNG's header and gives the browser the whole file. Only the player skin reader checks the other chunks. A decode that takes more than 10 seconds gives `"slow"`. Until it answers or a minute has passed since it started, another try also gives `"slow"`. A late bitmap is closed.
- While somebody drags a frame or a slider, `createReader(picture, (drawing, isNewest) => …)` in `picture-reader.js` does all of that in a worker: `ask({ part: [x, y, width, height], size, colors, background })`. One wish is worked out at a time, and of those that come meanwhile only the newest. `drawing` is `{ art, colors, kept }` or `{ problem }`: those of `read.problem`, `"nothing"` when a part leaves no square, and `"slow"` after 10 seconds, when that worker is ended and the next wish gets a new one. If a worker can't start or breaks, the page does the work after the next frame for pictures up to 512 pixels on each side. For larger ones it gives `"slow"` and asks for a smaller picture. `size` and `colors` count only for a picture that is shrunk, so pixel art stays as it is whatever they say. `node --test tools/picture-reader.test.mjs`.
- When shrinking a picture, the reader counts colors row by row, reusing one square's counters (128 KiB). A tight crop can still lose a plain background when the same color covers at least two corners and much of the edge. With two different solid bands it keeps both. See `tools/picture-small.test.mjs`.
- What isn't done better: empty squared paper, or a table with nothing in it, is taken for a sprite of one color. A figure in nearly the color of its background that is cropped tightly can lose squares at its edge; with the background kept they are back. WebKit reads only the first picture of a GIF, so one whose first picture is smaller than its screen is refused there as damaged.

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
- A view has one mouth at most, in `mouth`: a box when a person said where it is, `{ "how": "auto", "boxes": [box] }` when it was found, `{ "how": "none" }` when a person said there is none, and nothing while nobody knows. `partIn(view, 'mouth')` gives it like any other part. `build` turns it with the whole face on the side it makes (next point), takes it away with "Front without the face", and tells the engine the middle of its upper edge (`mouths` in `body` and `side`). No companion moves its mouth when it speaks, eats or sleeps. Two moves of others look for it: the red panda holds its leaf there, and the Baku's good dream puts a smile there.
- The side that `build` makes from the front (`sideFromFront` in `plans/free.js`) has the body's outline, a little narrower. Its face turns as one: the eyes stand closer together and nearer the front, and one map of columns for the whole head goes with them. The front eye keeps its place whatever is painted beside it (that it looks to the side is what somebody sees first; over our own companions it is nearly as near the front as drawn by hand). The eyes behind it go back as far as what is painted between them needs (`withRoom`), but no further than what is behind them can do without, and never so far that the face looks straight ahead or the other way (`LEAST_ASIDE`). An outline or hair that looks like the front eye, up to two squares thick, keeps a square between them, or the eye would be a dent in it. (So this side can change when only a color does: an outline that becomes as dark as the eyes moves them a square back, and a skin's paint goes along.) Each column of the side shows one column of the front, and never one further back than the column before it shows. Between two eyes and in front of the last one some columns go, behind the first one some show twice: always the one that is missed least (room in the body's main color first, then one square out of a long run), and between two eyes as many from either half. So a nose stays over its mouth and on its muzzle, and a patch round its eye. The rest keeps the outline's own columns, which lose next to nothing: the whole body under a head (`bodyUnder` in `guess.js` says from its shape where that begins), so buttons, a badge or a strap stay where they are on it; and the ends of a head's rows, as far in as a spot there needs it to stay whole (a bow, a flower, a mole, a lock of hair) or one square thick (an outline), where that costs the face less than it saves; its eyes and a mouth that is known stay where they are. All of this is so for a mouth and a nose nobody marked, too; only where a known mouth has no room between the eyes, a hat's pattern needs its columns or a part of it would be gone (an end of a smile, a tooth), it is painted there whole. Known limits:
  - What is wider than two squares gets narrower with the face: a wide smile, a muzzle; between the eyes of a large head by almost half. What lies behind the far eye gets wider (a hanging ear there).
  - A small head (up to 14 wide) with an outline and a muzzle hardly turns: there is no room for both eyes, what is between them and the outline. A far eye right at the back edge of a round head can stick out of it by a square.
  - What is thin can get a gap or be gone where the turned face has fewer columns than it has things side by side: one of two lines in front of the eyes, a square of a scar or of the frame of glasses between them, one of two nostrils where the far eye has no room to go further back (a pig); and two things that had room between them can touch (freckles beside a mouth).
  - A mouth that nobody marked and `mouthIn` didn't find can lie a column or two behind the middle between the eyes, where it has no room between them (a smile of four squares) or a hat's pattern needs its columns.
  - A rim in the body's main color in front of the face goes (a hood, the frame round a robot's screen), so the face reaches the front edge there.
  - Between eyes with fewer than four columns between them here, a nose with something on either side of it (a muzzle just as wide as that room, stripes) is one square instead of two; with two columns, one in the head's own color doesn't show on such a muzzle.
  - What goes on from the head to a narrower body (a long beard, hair down to the shoulders) can be a column or two further back there than on the head.
  - What is in the middle of a body (buttons) is in its middle from the side too, where an arm can hang over it.
- `mouthIn` in `guess.js` finds a mouth only when it can be nothing else: two eyes side by side, and under them, in the middle between them, one spot of a rare color that is wider than high, with nothing else small around it. A single square may be a nose, so it isn't taken for one. Of the 76 of ours that have two eyes and a mouth it finds 13, and on the 50 with two eyes and no mouth it finds one twice (`tools/free-drawing.test.mjs` holds it to that).
- `build` always answers for a source that `cleanSource` gave: with a design that `cleanDesign` ([`engine/design-check.js`](../engine/design-check.js)) gives back unchanged, or with a `problem`. The codes in `problem` and `notes`, and what `parts` has for the outlines, are at the top of `plans/free.js`.
- At rest a companion shows every painted square where it was painted, in its color, from the front and from a side drawn by hand; what can't be shown like that has a note. An arm that begins behind the body of such a side, or in front of it, gets the empty columns it needs, like a part that hangs beside it: the middle of all that is drawn there is what turns on the spot. The engine has one length for all legs and one kind of eyes for both views. So when the legs are longer in one view, there only their lowest rows move, as many as both views have (`legs-part`), and when a part is added in one view and painted in the other, `build` paints the added one in, as it looks at rest: in the colors it had (`"@main"` stays the main color of the front), in a drawing that gets the rows and columns this needs, up to 48. What doesn't fit then isn't there (`eyes-cut`, `legs-cut`).
  Known limits of that mix (a part added in one view and painted in the other), all seen at once in the preview: near the drawing's edge an added eye can lose squares, and its glow; an added arm can cover a painted one; a main color that changes can hide an eye that has it; on a drawing of a few squares, marks that lie over each other can leave nothing to build. The same kind of part in both views has none of this, so a screen that offers added parts gives both views the same kind.
- An arm painted going up from the body (more than half of it above the row it hangs on: its dot's, else the first that has the body beside it) is lifted when it's raised, never turned, so a lollipop stays upright (`"lift"`, [`engine/arms.js`](../engine/arms.js)). Its dot then changes nothing else. What it holds may touch the face: then the row of its hand counts (`heldUp` in `plans/free.js` says when that's certain). In doubt an arm hangs down, so also one whose hand is in a mitten of another color than the body, that holds something in the color of its hand, or that touches the body only below the face with it: a dot on its hand says otherwise.
- Seen from the side a painted arm would lie over the face when it holds something as high as that. On a side nobody drew it goes toward the front until it's off the eyes and the mouth, or at the body's end. One wider than the room in front of the face still covers some of it; a side colored by hand has it wherever a person wants.
- In a side drawn by hand `"none"` is what a person said: it has no legs or arms there, whatever the front has. `"auto"` with nothing found shows the front's (`side-legs`, `side-arms`). The engine always draws a thin pair of arms, so there only the note says it. An arm added in both views has its height and its place (`row`, `at`) in each. `addedIn` gives the squares and places of what was added, for a screen that shows them over the drawing.
- Five whole drawings are in [`tools/maker/`](../tools/maker), with a companion's file as the first version wrote it (`saved-free-1.json`), from before a design said where its mouth is, and one with that and a side drawn by hand (`saved-free-2.json`): they always have to open and build the same design, but for the first one's `mouths`.

- `sideToPaint(source)` in `plans/free.js` gives the side that's made from the front as a drawing to go on with, for `setSide(source, { from: 'drawn', ...side })`. The companion looks the same with it, ready eyes included, wherever they are. Three things can differ, all from the side: of two painted arms that aren't alike the left one shows both ways then (the made side shows the right one facing left), what a painted arm hides as a whole (an eye, a leg, an edge) isn't in the drawing, and ready arms can be further in or out when something ready lies beside the body, because they stand at the side's edge and a drawn side is only as large as what is on it.
- A side to draw can also begin with nothing on it, as large as the one that was shown: "Start from an empty one" beside "Color it myself". Until something is on it the preview shows the last companion there was and says what is missing, as when somebody erases all of a side. Where the frame of its mouth is all of the body, nothing is left of "Front without the face": `build` says so (`side-gone`), `sideToPaint` gives null, and a side to draw begins empty there.
- The templates are drawings too, in [`shapes.json`](shapes.json): `{ id: source }`, each just as `cleanSource` gives it back, in the order they're shown. A new one needs nothing but its drawing there and a name in `ui/strings.js` (`editor.shape.<id>`): the first question shows it behind its button “Templates”, with its picture made from it. There all of them are in one plain color (`PLAIN` in `editor/start.js`), so nobody takes one for a finished companion; the website begins with one in the colors it has here. Keep it a beginning: one or two colors of the starter palette (`STARTER` in `editor/colors.js`) and its eyes, in the middle of its grid because the mirror is on, with empty squares around it for ears and a tail. `node --test tools/shapes.test.mjs` checks that and lets each live a day.

## Its own skins

```js
import { withoutPlays } from './engine/lay-plays.js';
import { openColoring } from './maker/coloring.js';
import { addSkin, removeSkin, renameSkin, replaceSkin } from './maker/source.js';
import { hasRoom } from './maker/room.js';

const { design, skins } = build(source, { name });                               // skins: what is to be said of them; missing when it has none
const coloring = openColoring(withoutPlays(design), { id: newMadeId(), name: 'Sunset' });   // a new one; { skin } for one of source.skins
const skin = coloring.result(), next = addSkin(source, skin);                    // the same source again: there are twelve, or it's no skin
if (next !== source && hasRoom(next, name, source)) history.push(next);          // else there is no room for it
```

- They are in the source, in `skins` (at most `MOST.skins`), each as it was colored and on the drawing as it was then. `build` fits them to today's drawing and puts them into the design; nothing else changes them. So nothing somebody colored is ever lost: what has no place now is there again when the drawing has it again.
- `addSkin`, `replaceSkin` (the one with its id), `renameSkin(source, id, name)` and `removeSkin(source, id)` are steps like any other. `skins` in what `build` gives has one `{ id, again, colors, why }` for each skin with something to say about it; what each means, and what somebody sees after each change of the drawing, is at the top of `plans/skins.js`.
- A skin is colored on the design without its animations, as in the example: it says nothing about their pictures (what those show in a skin is below). `addSkin` and `replaceSkin` leave out what a skin has of them all the same, or each picture would be in the file once more for every skin.
- `coloring.result()` for a kept skin whose companion became another character (`why: "another"`) has `fresh: true`: give it a new id and add it, or the one that is kept would be lost.
- `hasRoom` writes both files as they would be kept and measures them. The editor asks it before it keeps a step (`work.js`), whoever adds or replaces a skin has to ask it too.
- An older version that doesn't know `skins` treats such a file as one from a newer version: it's shown, and nothing is written over it.

## Its own animations

```js
import { createPlayWork } from './maker/editor/play-work.js';
import { hasRoom } from './maker/room.js';
import { keepPlay, pickMove, pickPlay, playToOpen, removePlay, renamePlay } from './maker/source.js';

const { design, plays } = build(source, { name });                 // plays: what is to be said of them; missing when it has none
const work = createPlayWork(playToOpen(source, design));           // a new one; playToOpen(source, design, id) for one of source.plays
const { source: next, picked, problem } = keepPlay(source, work.result().out);   // { pick: false }: kept, and not picked
if (problem) …                                                     // 'most', 'colors' or 'wrong', and next is the same source
else if (next !== source && hasRoom(next, name, source)) history.push(next);     // else there is no room for it
```

- They are in the source, in `plays` (at most `MOST.plays`), each as it was painted, in the letters of `colors`. `follows` says what a letter in their pictures was on the companion (a letter of `colors`, or a limb), one map for all of them: in a skin a picture has the color of that. What somebody painted there square by square goes along ([`engine/play-paint.js`](../engine/play-paint.js)): a square of a picture that is one of the companion as it stands, only moved, looks in each skin as that one does. In an animation that began with a ready one it's known which square that is (`readyPictures` in `beginnings.js`), also once somebody colored a few squares anew; in any other it's guessed from the colors. `build` lays those that are picked into the design in the order of `MOMENTS` in `engine/play-moments.js`. One that has no place in it stays in the source, and what the companion does by itself plays there. `plays` in what `build` gives has one `{ id, why }` for each of these; what `why` means, and what somebody sees after each change of the drawing, is at the top of `plans/plays.js`.
- `picks` says which is played: the animation's id in the place of a move's name, for each moment in `PICKED`, and lists of ids in pick order for those in `SWITCHED`. `pickMove(source, 'idle', id)` lets one join what the companion does now and then, `pickMove(source, 'dance', id)` its other dances (the ready ones aren't in that list: which of those it does is in its settings), `pickMove(source, as, null)` goes back to what it does by itself. `pickPlay(source, id, on)` does both for the moment an animation is for: put on it plays, taken off the companion does what it did before, and nothing at all only where somebody took everything else off too.
- `keepPlay` takes in all that `createPlayWork(…).result().out` says in one step: a new animation, or the one with that id changed. Only the colors in its pictures come in, and a letter that is taken here gets another one. `removePlay(source, id)` takes it out with its picks and with the colors only it had, `renamePlay(source, id, name)` changes its name.
- Nothing somebody paints on the companion later changes the pictures by itself. Only a color does, as it is the same one: `changeColor` and `mergeColors`. For the rest there is `carry-plays.js`, when they want it there too.
- Skins and animations share the room in the file, and none makes way for another: `hasRoom` refuses whatever comes last.
- An older version that doesn't know `plays` in a source treats such a file as one from a newer version, as with `skins`.

### What was colored later, in the pictures too

```js
import { openCarry } from './maker/carry-plays.js';

const carry = openCarry(before, { build });                        // before: the companion as it was, with its animations
const answer = carry.look(after, 8, id => begunOn.get(id));        // at most 8 ms at a time: undefined while there is more to do
if (answer?.source) offer(answer.squares, () => history.push(answer.source));   // one step, and then `before` is that source
```

- Ask the same `carry` after every step, always with the newest source: where each square of the companion is in each picture is worked out once. `answer.none` says why there is nothing to offer, `plays` which pictures change, and in which something stays out and why. Everything it goes by is at the top of the file.
- An animation that was begun since `before`, or begun anew, is held against the companion it was begun on: `begunOn` has the source of the step that did it (it can be `after`), and nothing for all others. So it gets what was colored since then, and stands where it stood. One that nobody names stays as it is, and what it lacks is "unsure".
- What somebody did in a picture is never changed (as far as it can be told from the companion's own: the limits below), and an animation in which a stroke is already, in at least one picture, doesn't get it again: so what was moved or erased there stays like that.
- `node --test tools/carry-plays.test.mjs` holds it against a beginning: a companion that is colored first and gets its animation then should have the same pictures as one that got it before.

In the editor (`editor/carrying.js`) that is a quiet line under the preview, "Your 2 animations don't have your changes yet.", with a button that is one step. Nobody has to answer it, and "Use it" doesn't ask. `node tools/check-editor.mjs ownCarry`.

Its limits:
  - A side made from the front gets what was colored, and else stays as it is. (Its body, its eyes and its limbs can move by a column or two with a stroke.) What was colored beside an eye is beside it there too, so between two eyes there can be less of it.
  - A ready arm or leg goes further out with a wider body or a tail, and ready legs go down with what is colored under the body, unless something is in the way there. One that lies over the body stays where it was, and so does one that is partly hidden. What was colored lies over it then.
  - Of several rows that are alike nobody can say which one is missing in a picture. A stripe can be one row higher or lower there than a beginning would have it, and what was colored on the row that is missing isn't in that picture.
  - What was colored on an arm goes along with that arm: where it's raised, it isn't beside the body.
  - What hangs on something that moves by itself in a picture, and touches it nowhere there, stays out of that picture.
  - Marking eyes, arms or legs in another place, another kind of body and another side are more than a stroke: then there is nothing to offer. (Once the companion is as it was again, there is.)
  - Where somebody moved half of a picture by a pixel, a stroke in rows of one color can be a pixel further on there.
  - A picture that was turned over, or drawn anew as something else (a ball, the companion lying down), stays as it is: "unsure". Of a companion that is nearly all of one color, or has only a few squares, nobody can tell a ball of its size from it, and now and then not it lying on its side either, so there it can get a stroke in another place.
  - A companion that looks to the other side in a picture counts as turned over in nearly half of them, and that picture stays as it is. So does one in which somebody gave the body another color by hand, or something lies over more than about a third of it, over its eyes, or over one side (a third of its width, in most).
  - In a picture somebody has changed by hand a stroke can be a row or a few further on, on the companion's own pixels: in one or two of a thousand days by chance, mostly with a companion of nearly one color (`tools/carry-plays-outside-chance.test.mjs` counts them).
  - What somebody colored in a picture just as the companion is in that place counts as the companion's, and gets a stroke with it. Where a row is missing in that picture (breathing leaves one out by itself, or they took one out), what they colored so that a row looks just like the missing one, or like the one above or under it, is taken for that row: a later stroke there colors it too, and nothing says so.
  - In the low pictures of a hop something small that is colored under the body can stay out ("unsure") where ready legs are in the way. In a picture where the shape "tall" got wider, its arm can be a column narrower.
  - After it got wider and that was carried, painting over the whole body can leave a few squares of the old color on a side made from the front, beside an eye or an arm. A color changed in the palette leaves none.
  - After a tail or a wider body the pictures go aside with the companion. When somebody has already shifted all of them by just that much, they stay: that was to mend it. (On purpose, it looks the same.) When they shifted only some of them, or by another number of columns, or also copied a picture or took one away, all of them go as far as the companion did on top of that. So can one, by a column, that they shifted while it didn't play because the companion's width was even by then and its own is odd.
  - Asked again with the old `before` once everything is in, about one in a hundred gets something offered once more (feet that are a row shorter by then lose another). And with a later stroke that moves the companion's middle again, an animation can go aside a second time (three in ten of those tried). With the new source as `before` neither can be.

### Beginning with one of ours

`copyOf(design)` in `copy.js` gives `{ source, lost }`: one of our companions as a source like any other, or null where that can't be done.

- The source has the companion's own drawing. Its eyes, arms and legs are ready parts wherever a source can have them like that, else they are painted and marked. What else is seen of it at rest is painted in: its tail, a cape, what it holds. Its mouth is marked if the design says where it is (`mouths`).
- The same companion always gives the same copy. Its colors have no names in it (`names` in the source): whatever begins from it gets new ones for all of them, each time (`begun` in `source.js`), at the first question as well as in an editor that was told that its source `begins`.
- At rest the copy looks like the companion in front and from both sides; at most 3 % of its squares may differ. It walks, hops or floats like it, and blinks where it does. Otherwise it isn't given.
- `lost` says what stays with the companion, in codes for one line on the screen: its own moves, further drawings, skins, what was see-through, what moved, what it held, its own way to blink.
- Clawd has no drawing, so that copy was drawn by hand. No other companion is named in the code.
- `node --test tools/copies.test.mjs` makes a copy of all of them, compares every square and says which ones can't be copied.

## The editor

```js
import { createEditor } from './maker/editor/editor.js';
import { checkDesign } from './maker/stage-check.js';

const editor = createEditor(root, { source, name, check: checkDesign,   // root: an element or a ShadowRoot; no source: it asks what it will be
  used: made.drawing(id)?.source ?? null,                               // what the companion was last used with, also when a draft of it is opened: what was colored since is offered to its own animations
  begins: false,                                                        // true for a source that is something new, as a copy of one of ours: its colors get their names then
  others: () => [{ name: 'Bit', colors: ['#3db4f5'] }],                 // whose colors are at hand in the chooser, asked for each time it opens; the menu gives the companions on screen
  isOn: action => can(companion, action),                               // whether its own switch for an action (engine/catalog.js) is on; left out, the editor says nothing about it
  clipboard: { piece: null },                                           // what is copied; the same object for every editor it's to hold for, as in the menu
  onChange: (source, name) => keepDraft(source, name),                  // after every step; its promise says when "Draft kept" is true
  onDone: ({ design, source, name }) => use(design, source, name),      // as they were when "Use it" was pressed; busy until its promise is over
  onBack: () => editor.back() || leave() });                            // Back was pressed: one screen back in here, or out when there is none
editor.kept(true);                                                      // a later try of the host: true, false (it isn't kept) or null (nothing to say), as onChange's promise can give
editor.focus();                                                         // the keyboard's focus to the grid, or to the first question
editor.now();                                                           // { source, name }, with everything that's on the grid (source null while it still asks)
editor.destroy();                                                       // what is open is kept and told once more, then nothing is told any more
```

It fills its place and lays itself out by that: three columns from 700 pixels on, everything under one another below that. It uses the colors from the surrounding `.companions-look` element, or the default theme when it stands alone. Its texts are in `ui/strings.js` under `editor.`.

| File in `editor/` | What it does |
|---|---|
| `hand.js` | what somebody has in the hand while they color, without a page and whatever is colored: the tool, the colors, the one thing that is open right now and the rule for it |
| `work.js` | the drawing somebody works on, on top of that and without a page either: its steps, selections, marks, its size, and every action |
| `play-work.js` | the animation of a companion somebody makes, on top of the hand like `work.js` and without a page: how it begins, its pictures, when it plays, every action, and what is kept of it. Every call is at its top; `node --test tools/play-work.test.mjs` |
| `figure-pictures.js` | what there is to know about one picture somebody makes of a companion, whatever it's for: what its letters show and which one a color gets, where its hat sits, whether it can blink in it, and the companion as it stands to begin from. `play-work.js` stands on it; `node --test tools/figure-pictures.test.mjs` |
| `play-selection.js` | selecting, moving, copying and turning over squares in a picture that is rows of letters: each square keeps its letter |
| `screen.js` | the screen of an editor, whatever is colored in it: the bar, the tools, the grid's presses, the colors with their chooser, what the host is told, showing after the next frame, keys |
| `editor.js` | the companion's editor on that screen: the first question, what the grid and the line over it show, building the companion, and beside the grid what is known of it and its animations |
| `marks.js` | what somebody says about the drawing by pointing at it: where its eyes, mouth, arms, legs and what hangs down are, ready ones that lie over it, where an arm turns and where its hat sits; pure, for tests in Node |
| `tools.js` | what each tool does with the places somebody points at; pure, for tests in Node |
| `selection.js` | what is done with the squares somebody selected, with all that belongs to them: moved, flipped, emptied, copied (what a piece is stands at its top) and put down; pure, for tests in Node |
| `canvas.js` | the grid: any drawing, the pointer and the keyboard on it, frames that can be taken hold of, which square was clicked. It doesn't know what a companion is |
| `palette.js`, `chooser.js`, `colors.js` | the row of colors, choosing one, and what a color is called |
| `preview.js`, `words.js` | the moving companion ([`STAGE.md`](STAGE.md)) with its buttons, and what is said about a drawing |
| `panel.js`, `sizing.js`, `start.js` | what kind of body it is, what is known of its eyes, mouth, arms, legs and what hangs down, and where its side comes from; the size at the grid's edges; the first question, with the templates to start from |
| `from-companion.js` | the page to pick one of our companions on, to begin with a copy of it; `canCopy(id)` says which are offered |
| `from-picture.js`, `crop.js` | the page for a picture somebody has: choosing, dropping or pasting one, its drawing beside it; the frame around the part that's used |
| `ways-styles.js` | the styles of those two pages |
| `tabs.js` | the card beside the grid with its tabs, whichever an editor has: here "Body" (`panel.js`) and "Animations" (`animations.js`) |
| `animations.js` | a row for each moment, with a tile for each move |
| `moves.js` | which moves a drawing can have for each moment, which are on, need something or wait, and what a click on one does; pure, for tests in Node |
| `films.js` | the small pictures on the tiles: asks the worker below for them, one at a time |
| `own-moves.js` | which animations somebody drew stand in which row, which are on, and why one that is on isn't played; pure, for tests in Node |
| `own-rows.js` | how those look: the button for a new one over the rows, a line for each with its picture, its name, Change and Delete, and the ones for a moment the companion doesn't have any more |
| `carrying.js` | what was colored on the companion and isn't in those yet: found out after each step, offered in the line under the preview, and put in with one press. What it goes by is at its top; without a page, `node --test tools/editor-carrying.test.mjs` |
| `play-visit.js` | drawing one: its editor in the place of the companion's until somebody is through with it |
| `play-draft.js` | what the host has meanwhile, and what is kept at the end; pure, for tests in Node |
| `kit.js`, `icons.js`, `styles.js` | what they share |
| `telling.js` | tells the host of steps whose outcome is worked out only after them: the newest of several, and never none |

- In the menu it stands over the list and the page ([`ui/drawing.js`](../ui/drawing.js), the `drawing` option of `ui/menu.js`), which also shows the ones that aren't finished. `node tools/check-menu.mjs drawing` goes through all of that in WebKit and Chrome. Everything from opening it until it's left is in [`ui/visits.js`](../ui/visits.js), for any editor in the menu: its head says what another one has to give. `node --test tools/visits.test.mjs`.
- The first question is an empty square, in four sizes, and a button for the templates. An empty one has legs until somebody says something else beside the grid. Under it are two more ways to begin, each a page in the same place: a copy of one of our companions, and a picture. A host that has asked for that already opens the editor with `ways: []`, as the menu does (“Make your own”), and they have no tiles. What was chosen is still there on the way back, and an Undo right after beginning leads back to that page with the same companion or picture on it. A copy and a picture bring a name, which stands in the name's field unless somebody typed one before; that Undo takes it out again. Escape and the editor's own Back go one page back, wherever the keyboard's focus is: from the grid to the question it began with (what is colored stays, with a button that goes on with it, and the next Back finds the question as it was left then), from a page to the question, from there to the host. `back()` does it and says whether there was one. A picture's page that was opened from outside is the first one. A drawing that began with a picture is kept from the moment it's on the grid; a copy isn't before something is changed on it, nor is a ready shape without a name. `onSkin(file)` takes a player skin that was brought as a picture; without it the page says where in the menu that's done. A host has only the editor's elements, so it talks to the question in events, listed at the top of `start.js`: open a picture that is there already, take files that were dropped, and which way it began. `node --test tools/ways-in.test.mjs`; with real files in Chrome, and in every size: `tools/ways-in-browser.test.mjs`. Known limits, both only while a dropped picture is still being read (a moment): when somebody chooses a grid meanwhile, nothing is said of the files; and of two pictures dropped one right after the other, the first can be the one that stays.
- The four companions `copyOf` gives nothing for are a list in `from-companion.js`, as finding out takes seconds for all of them. `tools/copies.test.mjs` fails when the list is wrong.
- Another editor uses `hand.js` and `screen.js` as they are; what it has to give them is at the top of each. What stands beside the grid under the preview is its own: `tabs.js` gives it a card with the tabs it names, or it has none. The smallest one there can be is a list of eight squares ([`tools/lib/squares.js`](../tools/lib/squares.js)), for the tests: `node --test tools/editor-hand.test.mjs`, and on the screen `node tools/check-editor.mjs other`.
- A language that changes while it's open reaches it only the next time it's opened. Nobody can change it from there: App settings is behind it.
- One thing is open at a time: a stroke, a selection that floats, a frame that's being moved, a color that's being changed, a name that's being typed. Whatever else is done first ends it and keeps what's there as one step, also `now()` (but for a chooser in which nothing is changed yet: that stays open) and `destroy()`; only Escape and a press the system breaks off take it back. A second finger anywhere in the editor ends a stroke too, and so does a grid that gets another size or place under the pointer: the stroke is what was colored until then. The rule is in `hand.js`: a new action goes into `DOES` in `work.js` and has that by itself; `node --test tools/editor-open.test.mjs` tries every action with everything that can be open.
- A press on the grid colors, until somebody asks for something else. The row Eyes in the panel, while none are known, or "Click them" in it, makes the next click take an eye. It's kept at once, with a frame to change it; where in front only one was found, the click after that takes the other one, or ends it on something else. "Frame them" makes a press draw a frame. So does the row Mouth by itself while nothing is known of its mouth, and as there is only one, the next frame takes the place of the one before. A click in a frame that is there picks it instead. A row of the panel that is open shows its frames, and they can be moved, made larger and taken away; coloring closes it. With an arm's frame or its dot taken hold of, the row says what the dot is for. The line of the hat is there while somebody colors, so the middle of every square beside it, and beside a frame, is for coloring, however small squares are (`gripOn` in `canvas.js`). The eraser can also empty the whole area of one color, as Fill finds it: a picture's background goes with one click. What a person set stays where it is when the squares under it change. What was found is looked for again after a stroke, until somebody moves it.
- Ready ones and colored ones are never mixed: adding some takes the frames off the colored ones in both views, and putting a frame around colored ones takes the ready ones out of both. After every other step `unmixed` in `marks.js` sees to it, whatever was done before: with "No legs" and back to "Has legs" a side whose legs were set to "None" still has none beside ready ones in front. No square changes with that, and the line over the grid says what it means for the other view.
- A ready mouth, a line or an open one, is no part that lies over the drawing: a click colors its squares on the body and frames them, in the view that is looked at, so somebody can go on coloring it (`mouthFor` in `marks.js` says where it goes and in which color). The frame of a mouth that was there goes to the new one, and its squares stay as they are.
- Ready ones can have another size or color in each view, as those of a copied companion do. What is done to them in one view is done to them in the other one, too, but only that: another size, color or style, never the place, and what is different there otherwise stays as it is.
- "Both sides at once" is one state, `mirror` in `work.js`, for the button, the key M and the switch in the open rows Eyes, Arms and Legs (front only). On, the other half goes along by as much as it goes itself: of two arms the other one, whatever each looks like, of eyes and legs the one nearest to the place across. Off, each is moved, sized, colored and taken away alone, and a click takes one eye. Switching it changes nothing on the drawing and is no step. From the side one arm is seen; its size is for both while the switch is on, its place is that view's own.
- Known limits: ready legs begin right under the body, so they only move across. The ready eyes of a view share size and color, ready legs too, and ready arms are both thin or both wide; what somebody colors has no such limit. What hangs down can be framed but not added. The engine always draws thin arms at the side. A mouth nobody has said anything about stays with "Front without the face". A ready mouth that is a line lies over the upper row of an open one that was there, so the lower one is still seen. On a very fine grid a click right beside the × of a frame takes the frame away; Undo brings it back. Ready arms can shift when a side is colored by hand and something ready lies beside the body. A mouth that fills all the space between the eyes keeps its columns when the body is stretched, so another one is doubled, and two corners of the outline are a square off for that moment. With arms that differ, and a side that is less high than the front and says no row for its arm (`armRow`), a right arm that begins lower than that side is held at its last row; with the row written out it keeps its own row, and hangs below that side.
- A selection is copied, cut and pasted with Cmd or Ctrl and C, X, V, or with the buttons over the grid; dragged with Alt held it leaves a copy. What is pasted floats like a selection that is moved, where it was copied from, or in the middle of a drawing that place isn't in. It's the editor's own clipboard: nothing goes to the system's or comes from there.
- What belongs to a selection goes along (`selection.js`), as far as it lies in it as a whole: the frames of its eyes, mouth, arms, legs and what hangs down, the line of the hat, and ready eyes, arms and legs. While it floats, the grid shows just what putting it down gives.
  - Moved or flipped, each ready part is where the selection took it, or as near as it may come: an eye stays on the grid, an arm begins on a row of the body, a leg hangs under all there is, so it only goes across, together with the squares it hangs from. Flipped across, two halves change places, arms with all they have, from the side as well. The other view keeps its own places.
  - Cut and Delete take all of it. Ready legs go with the last squares over them; until then they hang from what is left. A ready part goes from the side, too, once none is left in front, and a ready arm that goes in front is gone from the side.
  - Pasted, a part comes along where the view has none of it. Eyes, arms and legs also come beside those that are still there: frames beside frames, ready ones beside ready ones of the same style and size (an arm where its side has none), if they don't lie on each other and there are no more than there were. So a copied eye makes no third one, and only its squares are pasted. A part that doesn't fit is left out as a whole: over the edge, legs on a body without legs, ready ones where the other view has colored ones. A side gets ready ones where the front has the same style, and of two arms the left one.
  - Cut and pasted in the same place, everything is as it was, in both views. What went from the side with the front's comes back wherever that is put down in front, as long as the side's squares are what they were.
  - Known limits: the drawings on ready arms and legs of a copy aren't mirrored when a side is flipped. Two ready eyes can end on one spot when a head is pushed nearly off the edge. Ready parts that hang down (only a drawing from a file has them) stay behind. The first step on a copy, whatever it is, also looks for a mouth nobody has said anything about, and Cut and Paste don't undo that.
- The chooser has the colors at hand: the drawing's own in their order, with the last ones used, and those of `others`. One click takes one and closes it; while a color is changed, that changes every square with it, as one step.
- One step of undo is `{ source, name }`: a stroke, a fill, a color from opening the chooser to closing it, a selection from picking it up to putting it down, an edge, a side drawn or thrown away, a frame from taking hold of it to letting go (with the arrow keys: to Enter), a name. Undo gives back the very same source, and Mirror as it was where a step had turned it by itself ("Drawn from the side"), unless somebody has switched it since. What was chosen at the first question is no step: as long as nothing else has been done, Undo leads back to the question, except while "Use it" is under way. The menu keeps a ready shape as unfinished when it has a name.
- The switch "Squishy" is the source's `firm` the other way round: a drawing without that field is squishy. A press on it lets the companion beside the drawing hop once, so that what it changes is seen; how another action can show what it does is in [`STAGE.md`](STAGE.md).
- What is drawn anew keeps every button nothing is different about (`redraw` in `kit.js`): a press on a button takes the keyboard from the name's field, which is a step, and a browser makes no click of a press on a button that is replaced before it's let go. So what a button does has to go by what it shows. Where leaving a field can draw much of the page anew, as a typed time does, it waits for the press to be over (`onLeave` in `kit.js`).
- Nothing in the preview is there to be clicked, so its frame takes no pointer at all: a file dropped over it, a second finger and the keyboard after a click stay in the page around it.
- A drawing is built after the next frame, never during a stroke, and only the newest one. From the moment there is a newer one, what the check says about an earlier one no longer counts.
- A host may call `destroy()` while it's told of a step or of the finished design. The step it was just told is then the last one: an Undo in the middle of a stroke keeps the stroke, tells the host, and undoes nothing if that closes the editor.
- `node tools/check-editor.mjs` uses it in WebKit and Chrome: mouse, finger, keyboard, what is done in the middle of a stroke, every size in light and dark, its animations with their pictures, how long a frame takes, and that nothing is left when it's closed. Its part `held` has a mouse the browser itself moves, and in Chrome fingers, for what made-up events can't show (that a stroke goes on outside the grid). `preview/editor.html` is a page for trying it.

### Its animations

- What can be picked is [`engine/made-moves.js`](../engine/made-moves.js), and nothing else: a new entry there has its tile, its name and its picture by itself. `mood` (`"calm"`, `"funny"` or `"magic"`) puts it in order, `more: true` behind "More", where each mood has a head. What a move needs is asked of the design with `NEEDS` in `engine/design-check.js`, the same as in the check.
- With the mouse pointer it plays one way: `pointer` in its moves is one name (`ownPlay` in [`engine/pointer.js`](../engine/pointer.js)), and without one it plays as everyone does, which is the first tile and no pick. Whether it plays with the pointer by itself at all is a switch on its page, off at first. Where the host says that it's off (`isOn`), the open row says so and where to change it; what is picked stays picked either way.
- What is on is read from the design, not from the picks, so what a companion does by itself is marked too. A pick that doesn't fit any more, because an arm was taken away for example, stays in the source: its row says what it waits for and what the companion does until then, and it's on again once it fits.
- The pictures are made by the real engine: `film.js` plays a move on a clock of its own in a small world of its own, and one rule (`choose`) says which of its looks is the picture, the same for all moves. It takes over the engine's clock and `Math.random` while it films, so it runs in a worker, `film-worker.js`, never on a page. The same move on the same drawing always gives the same picture. A bug, or the pointer, is in the picture where the move is about one. A new move may use nothing of a page but a canvas (`film-page.js`), and time only through `engine/clock.js`; `node --test tools/film.test.mjs` films every one.
- The worker is there only while a row is open. After a change of the drawing only the pictures somebody sees are made anew, the others when they come into sight. A tile that is pointed at, or that the keyboard is on, plays at its own speed, not with less motion set in the system. Where a browser can't draw in a worker (Safari before 16.4) or the worker doesn't load, the tiles have names only and everything else works.
- **It's a file of its own.** `films.js` starts it by its address beside itself, `new Worker(new URL('../film-worker.js', import.meta.url), { type: 'module' })`, never from a `blob:` or `data:` address, which the app's rules refuse. The app has it because `desktop/scripts/stage.mjs` copies `maker/` whole. Whether it starts there is seen in the live test (`desktop/tests/live/checks.mjs`, part `made`). The website leaves `maker/` out: an editor there needs `film-worker.js`, with all it imports, as a file of its own in that build, and `films.js` has to find it.
- A click plays the move once in the preview (`preview.play`, see [`STAGE.md`](STAGE.md)), as soon as the design with it is there. When it can't, the line under the preview says why, and the pick stays.
- Over the rows is the button for an animation of one's own. In each row their drawings stand before the ready ones, then "Make your own" for just that moment. A click picks one like any other move. One for a moment this kind of body doesn't have stands under the rows, with the reason, Change and Delete. A body that floats has a row "When it flies" for that; its only ready tile is how it flies by itself. The row "Dances" has only theirs, up to twelve of them on: which of the ready dances a companion does is in its settings. The small picture of one shows the colors it plays in now (`shownColors`): ready arms and legs can have another one since, and no letter of the source is that.
- In the fight row, up to twelve drawings can be on, in the order they were picked (`picks.fight`).
- For “In a fight” and “When a bug shows up”, the animation editor offers Hop, which hits as it lands. Bump is available where the figure can face either way and has room to move. It winds up and hits on the picture furthest forward.
- Drawing one has the whole place (`play-visit.js`). The companion's editor stays on the page behind it, hidden and at rest, as the frame of its preview would be empty once it was taken off. The host notices nothing of it: `now()`, `using()`, `kept()`, `focus()` and `destroy()` are those of the screen that is seen, and the first `.companion-editor` on the page is that one, for keys the menu passes on. Escape and Back go to the companion, not out.
- Each step there is a draft of the companion with that animation in it, so it's there however somebody leaves. It's no step of the companion's: once somebody is back all of it is one, or none when nothing is different, and then the host is told of the companion once more. "Use it" there also picks it. Back keeps it and leaves the pick as it was. One that was on and is for now and then since (or a dance), where twelve are on already, is off afterwards: its row says so, whichever way somebody went back.
- Whether one can be kept is asked of it by itself, with the letters and colors of the companion. The other animations only decide whether it's played. So a thirteenth for now and then, a thirteenth dance, or one for which the pictures of the others leave no room, is kept as it was painted; the screen it's drawn on shows it by itself, and after "Use it" its row says why it isn't on, or what it waits for.
- Every answer of that editor goes into the companion as it was at the beginning, never into what came of the answer before: it goes on with the letters it was opened with.
- When there's no room for it the bar says so, and Back and "Use it" wait until it's smaller. The host is told all the same, so whoever closes everything then loses nothing the host can hold. With no letter left for one more color the last state that could go in is what stays. As long as one of these keeps somebody there the bar says which, also once a picture can't be shown on top of it. And "Draft kept" is only said of what is on the screen: not of an older state the host managed to keep later (`isNewest` in `play-draft.js`, `waits` in `telling.js`).
- One the companion can't play now, because it looks different or is another character, is colored and kept like any other. It waits: the words say so, "Use it" is off, and once it has another moment, or the companion is as before, it plays.
- Known limits: a companion with two ways to travel that are seen from different sides mostly takes the first one when its animation is picked, so the one trip after the click may show little of it. The animation's own screen shows all of it. And while an animation still fits beside the others, "Add picture" goes by the room there is beside them: with nearly as many pictures in the others as there may be, it can say that there's no room although this one alone could have more. Taking one of the others off gives it. And with all 64 colors taken, one that would do with colors the others have can still be said to be too many; Undo leads out.
- `node --test --test-concurrency=1 tools/editor-moves.test.mjs tools/editor-own-moves.test.mjs tools/editor-own-rows.test.mjs tools/editor-visit.test.mjs tools/plays-way-outside.test.mjs` (the last one also does steps by chance: `WAY_RUNS=200 WAY_SEED=0` for more of them), and on the page `node tools/check-editor.mjs moves ownMoves ownDances ownDrafts ownKeys ownSizes ownCarry ownClose`.

## The editor of a skin

The same screen for a companion that is there already: a click makes its jacket red in all its shades and poses, the pencil colors single pixels, and beside the grid it walks about in it. What that comes to is [`coloring.js`](coloring.js).

```js
import { createSkinEditor } from './maker/editor/skin-editor.js';

const editor = createSkinEditor(root, { design, skin, from, id, name, check: checkDesign,   // skin: a kept one to go on with; from: the key of one of its skins to start from; id: a new one's (newMadeId)
  onChange(skin, name, why) {}, onDone({ skin, name }) {}, onBack() {}, tr, nonce });
```

`now()`, `using()`, `kept()`, `focus()` and `destroy()` as above. `skin` is null while there is nothing to keep: a new one nobody has colored yet, or one with more than 64 colors.

| File in `editor/` | What it does |
|---|---|
| `figure.js` | the whole companion on one grid, arms, legs, tail and eyes too: where each square comes from, and what a click on it means. The rig says it, so nothing about where a limb goes is worked out twice |
| `poses.js` | its other poses: which there are, which belong together, what they're called, which of them want a look first |
| `skin-work.js` | every action, on `hand.js` and `coloring.js`, without a page |
| `skin-editor.js` | the screen: the grid, the line over it, what there is to say |
| `glow.js`, `pose-strip.js` | what lights up under the pointer; the row of poses under the grid |

- A click with "A part" means a thing in all its shades (`ui/colorgroups.js`), with everything of it on a limb or in another pose. Where somebody has painted, it means that paint, as far as it lies together.
- A limb in one color and an eye the engine draws have no pixels of their own. A stroke that begins on one colors it whole; one that only passes over it leaves it as it is. What a companion holds is colored by "A part" alone.
- Clawd's body is a block, no drawing: `engine/block.js` has him as one, with one letter, and the editors and the skins work on that (`asDrawing`). "A part" on his body means his arms and legs with it; on an arm it's the two arms, on a leg his legs. What an editor gives back is the block, with the paint laid in (`asBlock`), so his eyes, arms and legs stay where the block puts them in every size. He has no other poses to look through: the block shows its paint in all of them. The square an eye covers can't be painted, and it's seen when he looks aside: then it's drawn as most of the four squares next to it are, a painted one before his own color where as many have that (`underEyes`), and an eye that is shut is a darker shade of that. The file and the grid stay without it.
  Known limits, as he is four rows high and drawn in few squares:
  - Squashed and lying he has three rows, and the third one of the paint (a mouth) isn't seen for that moment. As a long noodle he has two: the top two rows.
  - Between his eyes there are six columns in front as he stands and four as he stretches, and from the side one instead of three as he leans. What is painted there gets narrower, and columns go.
  - His arms have one color, both alike, and so have his legs: no single squares on them.
  - A skin begun from a moving one (Rainbow, Galaxy) stands still, as for everybody.
  - The side has nine columns for the front's twelve, so what is a single column in front (the 4th, 6th, 8th and 11th) can be missing there until somebody paints the side.
- During a stroke only the grid changes. What the skin is with it, for the poses, the preview and the host, is worked out after the next frame, once for strokes that follow one another quickly; `now()`, "Use it" and `destroy()` never leave one out.
- "Plain colors" isn't offered for a pose that is shown in turn with how it stands (a bee's wings): it would take the front's paint away, too.
- Undo leads to the side or the pose where the step was made.
- Known limits when one of ours changes and looks somebody has colored become steps of one idle animation: steps are painted all or none, so where one of them was in plain colors the companion shows none of their paint until the skin is opened, changed and kept again; the editor shows the paint meanwhile, also on the one that was wanted plain ("Plain colors" takes it off again). Nothing is lost from the file. So give a companion new pictures for a new idle animation where that's possible.
- The preview shows one of ours with the skin in it, so the stage's check takes that ([`STAGE.md`](STAGE.md)).
- `node --test tools/skin-figure.test.mjs tools/skin-work.test.mjs tools/stage-check.test.mjs`, and on the page `node tools/check-editor.mjs skin poses others opened skinSizes skinSpeed skinClose`. `EVERY=1` goes through all companions. `preview/editor.html?skin=medusa` is for trying it.

## The editor of an animation

The same screen again: a click on "Hop" and the companion hops beside the grid, and whatever is changed in one of its pictures, it hops that way.

```js
import { createPlayEditor } from './maker/editor/play-editor.js';

const editor = createPlayEditor(root, { design, play, colors, follows, reserved, on, others, as, name, id, floats,   // see play-work.js; only the design has to be there
  check: checkDesign, atHand, clipboard,                                // atHand: the groups of colors in the chooser, what `others` is in the other editors
  onChange(out, name, why) {}, onDone({ play, colors, follows, on, name }) {}, onBack() {}, tr, nonce });
```

`now()`, `using()`, `kept()`, `focus()` and `destroy()` as above; `now()` gives `{ out, name }`. `out` is `{ play, colors, follows, on }`, what `cleanPlay` gives back unchanged and `layPlays` takes, or null while there is nothing to keep; `why` says which (`problem` in `play-work.js`: "none" is one nobody has begun). Keeping it, and what else plays at that moment, is the host's; for a companion that somebody makes that is `play-visit.js` (above).

| File in `editor/` | What it does |
|---|---|
| `play-start.js` | the page it begins on: what the companion can do, each still until the pointer comes onto it, the newer movements after a press on "More movements", the side it's seen from, and the moment it's for in one line once somebody has said it. A moment stays also where there is nothing to begin with for it, and a line says so |
| `play-editor.js` | the screen: the grid with the outline of the picture before, the line over it, what there is to say |
| `picture-row.js` | the row of pictures under the grid: opening, adding, moving, deleting one, and how long it shows |
| `seconds.js` | the field for a time in seconds, for one picture and for all of them; it reads a point and a comma. While something is typed that doesn't count yet, Undo and Redo take that back and nothing else |
| `play-card.js` | the card beside it, for all pictures: when it plays, how fast, there and back, how often, beginning again |
| `same-squares.js` | where the squares of one picture are in another one, for doing the same in all of them; pure, for tests in Node |
| `itself.js` | how the companion does it by itself: its moves as still pictures, and the one that was clicked alive, in the place of the preview or of the page it begins on |

- "How Ares does it" is there only where a host gives the editor `itself`: the menu does, wherever it has a living picture (`itselfOf` in `ui/menu/own-moves.js`). Its moves are those of the companion's tab, without the animations somebody made. Six come first, those of the moment before the others; the list goes by the moment it was opened in. There is one frame ([`SCENE.md`](SCENE.md)), made with the first click on a move and gone when the list is closed, and nothing is kept of what was looked at. Meanwhile coloring goes on, and the preview rests: it has the newest pictures when it's seen again, beginning with the one that was colored last, and only then says what there is to say. The rules for how the picture looks are the menu's (`ui/menu/css/picture.js`).
- What comes of a stroke takes up to a third of a second to work out with 24 large pictures. So it's asked for only after the next frame, and when it took long the last time only once somebody pauses; the grid and the small pictures never wait for it. `now()`, "Use it", "Back" and `destroy()` leave no stroke out.
- "Do this in all pictures" is offered after a stroke, a fill or an eraser's stroke, for as long as somebody goes on coloring that picture. Strokes one after the other are one thing. Where a square is in another picture goes by the letters around it, close and further away, and a little by the whole picture; only the same letter counts, both have to find each other, and a picture with room for less than half of it stays as it is.
- Whatever it begins with has room around it, to move all of it (`FREE` in `play-work.js`); “More room” gives more.
- Nobody is asked first what an animation is for. A movement gets the moment it suits: now and then where it can be that, else the first it can be, a bug before a duel. Its small picture and a click on it are made in that same moment. What it's for stands on the card beside the pictures and is changed there. When somebody has said it (in a row of the companion's moves, on that card, or it was opened again), the page has only what can be that. Who doesn't bend their knees (`crouches` in `engine/crouches.js`) isn't offered to crouch.
- After a picture is deleted the one before it is open, after the first one the new first.
- Beginning again shows the page over the pictures; they go only with a click on a beginning, and Undo has them again.
- The preview does the animation over and over (`preview.loop`, [`STAGE.md`](STAGE.md)); with less motion set in the system it stands still until it's asked. A beginning plays once when the pointer comes onto it, or the keyboard, and with less motion not at all.
- Clawd's body is a block, no drawing, and a picture is one: the pictures are made of the drawing there is of him (`asDrawing` in `engine/block.js`), which looks the same as he stands. He can have one for each moment but flying (hop, breathe, wave, and step from the side). While a picture shows he is that drawing, and however it ends he is the block again in the next frame, with his eyes, arms and legs where a block of that size has them. In the design that comes out he is still the block, with the pictures from the side in `body.sideVariants`. Known limits:
  - From the side the arm behind him, one square, is a darker shade of his color. In a picture that shade is another one than as he stands in each of our skins but his own: lighter in most, in Black darker.
  - An app from before he could be painted shows a painted one in his body's color alone. Opened and kept there it's the same file, but another color for his eyes or body, chosen there and kept, takes the paint out of it.
- `node --test tools/play-work.test.mjs tools/play-work-same.test.mjs tools/same-squares.test.mjs tools/picture-row.test.mjs tools/play-screen.test.mjs tools/play-itself.test.mjs tools/editor-seconds.test.mjs tools/editor-telling.test.mjs`, and on the page `node tools/check-editor.mjs playStart plays playRow playTime playSame playSide playClawd playKeys playOpened playSizes playSpeed playClose itself itselfCold itselfColors itselfSizes`. `preview/editor.html?play=bit` is for trying it.

## Keeping it

[`engine/made-file.js`](../engine/made-file.js) has the file of a made companion: `{ "format": "companion", "version": 1, "design", "built", "source" }`, one JSON text.

- `built` is a short mark of the design as the build step gave it. It's written whenever a companion is built (made, colored, given other eyes, arms or skins, made on the website), with `writeMade({ design, source, built: true })`, and a design that is only kept goes on with the one it had. While the design in the file still has that mark, nobody changed it by hand: it is built anew from its source in its place, whatever version built it, unless that source has lost an animation which the design still has. When it hasn't that mark any more, somebody changed the file: a change to the drawing becomes a companion of its own, unless today's build gives exactly this design. A file without it (from before, or from another program) is compared with today's build too, and there two things that older versions built otherwise don't count (`canRebuild` in [`plans/with-skins.js`](plans/with-skins.js)). The id, the companion's name, the names of its skins, and skins that only the design has aren't part of the mark. A version of the app from before the field shows such a companion and changes nothing in its file.
- `writeMade({ design, source })` gives the text. The same companion always gives the same text, and the design's part of it stays the same whatever changes in the source.
- `readMade(text, { id, source: true })` never throws. It gives `{ design, source }`, with `built` when the file has it (`true`: the design is as it was built; else the mark it doesn't have any more), or `{ problem }`: `"damaged"` (not such a file), `"newer"` (from a later version) or `"refused"` (a design this app doesn't make, or not the one with this `id`). `source` is `null` when there is none, when it can't be used, and when it wasn't asked for. `locked: true` beside a design means that the file has something this version would lose by writing it again: the companion runs, but its file has to stay as it is.
- A skin's design that comes out of it was checked field by field (`checkPlayer`) against what this import can write and built anew. One wrong, missing or unknown field refuses it; nothing is repaired, only a missing `"group"` is put in. So a new field, letter or size in `plans/player.js` has to be added there too, and an app from before doesn't show such a companion. `applyPlan` comes after it: a design that already has its moves is refused. The paint in its body (`"ink"`) is checked by itself, and a wrong one refuses the design as well. In the source, what a person added is read piece by piece: what can't be right is left out, and the file is `locked`.
- One that was drawn has no `"plan"` in its design and `"plan": "free"` in its source. Its design goes through `cleanDesign`, its source through `cleanSource`. What this version doesn't know in either is left out, the companion runs, and the file is `locked`. So is one whose design comes out of the check any other way than it's in the file (a name that's too long, a description over two lines).
- `newMadeId()` and `cleanName(text)` make its id and its name: at most 24 characters as a person counts them, nothing invisible, `""` when nothing is left. (They are in `engine/made-name.js`, which everything that reads one kind of file can ask.)
- `readKept(text, { id, source })` reads a file of any kind: a companion, or somebody's own skin or animation for one of ours ([`engine/own-file.js`](../engine/own-file.js)). It gives what is in it with its `kind`, or `{ problem }`, which is `"too-big"` too, and says `"damaged"` of the same texts as the desktop app ([`tools/made-texts.json`](../tools/made-texts.json)). `withId(text, id)` gives the same file under another id, with everything else to the letter.

`takeIn(text)` in [`companions.js`](companions.js) takes in such a file from somebody. It never writes over anything: when something else has its id, nothing is done and the answer is a question. Skins and animations are only kept by it.

- The question is `{ ask, id, kind, name, was }`: `name` is the file's, `was` the `{ kind, name }` of what is there, or null. `ask` says what that is: `"replace"` (a companion), `"both"` (a skin or an animation, which the menu can't delete yet) or `"newer"` (this version can't read all of it). `takeIn(text, { how: "both" })` keeps the file beside it, under a new id.
- "Replace" in the menu (`ui/made.js`) is that and then the old one's Delete, with its unfinished drawing, its Undo and its place under "Recently deleted". Whatever stops in between, both are there. `like: id` sets the new one like the old one, as far as it has the same skins and clothes, and puts it on screen only if the old one belongs there.
- A file whose id was deleted here comes in under a new id, without a question: a host may keep only one deleted file for an id, and that one could never come back. Deleted here is what this page heard of, what `host.deleted()` lists, and everything while a host that has such a list refuses it, takes more than 2 seconds or says that it isn't all of them.
- Known limits: when a save went through and its answer got lost, trying again keeps a second one. When another window deletes the new one in the very moment of "Replace", the old one goes too; both are under "Recently deleted". With the most companions there may be, "Replace" says that one has to go first.
- `saveFile(id)` is the way out: `{ id, saved }` when the host saved the file itself (`saved: false`: its window was closed), else `{ id, text, file }`, exactly the text that is kept and a name for the page's own download. An unfinished drawing isn't in it; the skin a companion was made from is. `canSave(id)`: whether there is one to save. One with something in it that this version doesn't know goes out to the letter too; one from a newer version or a damaged one doesn't. The menu doesn't offer a file of a player skin that nobody changed (`isOnlySkin(id)`: nothing painted on it, no eyes or arms chosen, no animation): its own PNG is all there is of it.
- One that was made from an app's icon is never saved as a file: the picture on it is somebody else's. Its source has the mark `"icon": true` for that ([`engine/made-source.js`](../engine/made-source.js)), which goes along with the drawing whatever is done to it: colored, renamed, deleted and brought back, going on as a new one. `isFromIcon(id)` asks the kept text for it, `canSave` and `saveFile` ask that (`{ refused }` with the code `icon`), and its card says it in the place of the button. Known limits: squares that are copied from such a companion into another one don't take the mark along. A picture of a logo that somebody begins with in the editor gives a companion that can be saved, as any picture does. And the app's own folder has the file in it.
- The menu makes such a companion with `addDrawn(id, { design, source, name: freeName(the app's name), begins: true })` (`ui/made.js`: `addMade`): `freeName` gives "Lantern 2" when there is a Lantern, and the page is `ui/app-icons.js`. Known limits: a companion that was made before an app got a new icon keeps the old one. Two unfinished ones begun under one name both keep it once they are used, because `freeName` knows companions and not drafts.
- The name is `fileNameFor`'s: `Nova.companion.json`, without anything a file's name can't have on Windows, macOS or Linux. The desktop app names its files in its own code; both follow the cases in [`tools/file-names.json`](../tools/file-names.json).
- The menu opens every file at the same place (`ui/made.js`): one that begins like a PNG goes to `addSkin`, any other to `takeIn`, whatever it's called, and no more of it is read than `maxBytes` or `maxFile`.

## Making, changing and deleting them

[`companions.js`](companions.js) does what the menu's pages ask for. It has no page in it and runs in Node too.

```js
const made = createMade({ runtime, host });              // host: runtime/README.md, "Where a person's own companions are kept"
const answer = await made.addSkin(bytes, 'nova.png');    // { id, onScreen }, { unsure } or { refused: { code, text } }
```

- `addSkin(bytes, fileName, { confirmed })` opens the file, shows the companion, has it kept and puts it on screen, in this order. What can't be shown or kept leaves nothing behind. `onScreen: false`: it's there, but putting it on screen failed, or somebody else has taken it off again. `unsaved: true` beside `onScreen: true`: it's on screen, but the host couldn't save that.
- `freeName(text)` is a name that none of the person's companions has yet, and that is kept as it is: "Safari", then "Safari 2". A long one is cut before the number. Unfinished drawings don't count: two that wait under one name have it both once they're used.
- `change(id, { name, eyes, arms })` and `useFile(id, bytes, { confirmed })` give `{ id }` or the same answers. The new file is kept first, then shown; if it can't be shown, the old one is kept again, unless somebody has changed it since. When somebody else changed it before it was kept, the same change is made once more on what is kept by then. `{ refused, kept: 'new' }`: that failed too.
  One that was drawn has no skin: `change` takes only a name for it, and `useFile` refuses.
  With `{ history: true }` as the last argument, for a step of Undo, the answer also has `was` and `now`, what its file had before (`{ design, source, built }`) and what this change wrote. By the time the answer is here, another window can have changed it again. `change(id, what, { from })` and `putLook(id, was, now)` put something back only while it's still as that step left it, else they refuse with "changed".
- `remove(id)`, `restore(id, rev)` (as it was when it was deleted, on screen if it was) and `setOnScreen(id, on)`.
- `deleted()`: the ones that can be brought back, for a list: `{ rows, more, days }`, or null when the host has no such list. A row is `{ id, rev, which, at, name, design, source }`, newest first; `which` is the host's own word for this one, when it keeps more than one of an id; `design` is for its picture, null when this version can't show it, and `name` null when its text says none. `restoreDeleted(row)` brings one back and answers like `restore`; after a start that works from the list alone (the desktop app doesn't know then whether it was on screen, so it isn't). A skin's or an animation's row says so with `kind` and `for`, and has no design; the menu doesn't show those yet, but `restoreDeleted` brings them back, too.
- `get(id)`: `{ source, notes, locked }`. `notes` is what `openSkin` found, null until its picture was looked at again after a start (`on(fn)` hears of it). `locked`: its file is from a newer version, so `change` and `useFile` refuse. `isMade(id)`, `nameOf(id)` (of a skin or an animation too), `problems()`, `ready`, `maxBytes` and `maxFile` (more of a skin's file, or of any other, needn't be read).
- Everything for one companion happens in the order it was asked for, and nothing is kept for one after its `remove` until its `restore`. `text` in a refusal is a sentence from `ui/strings.js` (`made.no.<code>`) that says what to do.

## Drawings somebody still works on

[`drafts.js`](drafts.js) keeps them while they are colored and makes them companions. No page in it either.

```js
const drafts = createDrafts({ host, made });             // made: createMade's; host.drafts keeps the files
const { source, name, from } = await drafts.open(id);   // from: 'draft' or 'companion'; or { refused: { code, text } }.
drafts.keep(id, source, name).then(({ id, became }) => …);   // after every change, right away
const answer = await drafts.use(id, { design, source, name });   // "Use it"
```

Nothing that was confirmed as kept is lost, and a companion changes only by `use`.

- **The file**: `{ "format": "companion-draft", "version": 1, "name", "was", "source" }`, one JSON text (`writeDraft`, `readDraft`). `name` is null while it's called what its companion is called, and for a new one without a name; a name that is taken away (`keep(id, source, '')`) is null too. `was` is null for a new one, else the mark (`markOf`) of the companion's drawing when the work on it began. A draft can be unfinished or empty, and needs no design. One with anything in it that this version doesn't know is `locked`: listed, never opened, written over or deleted. A later version that adds something to a drawing raises its `by`: that is all the desktop app's own check looks at inside `source`, so without it an older app would take the drawing for one of its own.
- **Skins** and **animations** have drafts in the same place and by the same rules, with `"plan": "skin"` or `"plan": "animation"` in the source and an id of their own. `readDraft` says `kind: 'skin'` or `'animation'`, and everything here is about the drawings only (what follows says it of skins, and holds for both): a skin's draft is never in `all()`, and is never opened, used or discarded as a companion. `forKind` is for [`kept-things.js`](kept-things.js), and with it `unsent()`, `flush()`, `stop()` and `deleted()` are about all of them. The 50 drafts are for all together, and `unfinished()` names every one, whatever its kind. What begins without a draft that is there gets a new id, so what was discarded under an earlier one can still be brought back. When it comes back and another draft of its skin is there by then, that one stays with the skin, and this one is a skin of its own. A skin can have several drafts, since each window can have begun one. They all go with it, and all come back with it: the one that was open where it was deleted stays with the skin, the others are skins of their own then. A host never lists a used one among the deleted ones, also when the skin has changed since.
- **`keep`** sends the newest state 0.8 seconds after a change at the latest, one save at a time. A new drawing (its id is from `newMadeId()`) is first kept when a square is colored. `became` in the answer: `'kept'`; `'as-new'` with the new `id` (somebody else has changed, used or deleted the same draft since: this one goes on beside it, and `text` says so); `'refused'` with `refused: { code, text }` (the last kept state stays, this page holds the newer one and tries again every 5 seconds); `'empty'`; `'discarded'`.
- **`use`** keeps the drawing as it is now (that goes before anything that is colored after the call), saves the companion and looks whether that is what is kept, puts a new one on screen (one that is off stays off), and only then takes the draft away. Whatever fails, the draft stays. When the companion doesn't look any more as it did when the work began, or is gone, it becomes one of its own (`'as-new'`). So it does when the companion's file has a skin or an animation that isn't in its drawing: that companion stays as it is, and `text` names them. The skins somebody made for it are none of this: they are those in the file at the moment it's written, whatever `source` has, and one whose skins alone are others counts as unchanged. A draft that says what its companion says goes away at the next start. One that never was used, with skins of its own, can lie beside a companion with its id (it couldn't be taken away when it was used first, or an earlier version left it): that companion can't bring those skins, so it's `'as-new'`, too, with all of them. Skins that somebody has deleted from the companion since don't count. Nor does one that both have in other colors: the companion keeps its own, and the draft is among the deleted ones.
- **A draft goes for good** only when it's sure that all that is in it is in the companion too: the drawing, its animations, its name, the wish to play with the pointer, and its skins where they are more than a copy. That is looked at in one place (`clear` in `drafts.js`), at the moment it goes. This page can be behind, so it tells the host which file has all of it and the number that one had, and the host takes the draft away only while that is still so (`remove(id, on, used)` in [`runtime/README.md`](../runtime/README.md)). When it isn't, the draft stays until this page knows more, or the next start. What isn't sure at "Use it" is among the deleted ones, as after `discard`; at a start, or when somebody opens it, it stays where it is.
- `discard(id)` and `undoDiscard(id)`; `remove(id)` and `restore(id)` for a companion with its draft, the draft first each time. They answer `{ id }` or `{ refused }`, the last two like `createMade`'s. `discard` takes the draft that was opened or kept here: when another window has changed it since, the answer is `changed` and nothing is taken; asked again, it takes the one in the list. What only this page has is kept before anything goes with `remove`. When that is refused, or a draft can't be deleted, its companion isn't either, and `remove` answers `not-deleted`. `restore` has `draft: { code, text }` when only the draft couldn't come back, and so has `remove` when the companion couldn't be deleted and its draft couldn't be put back: `restore(id)` tries that again, and so does whatever else brings the companion back. It has `beside: { id, from, text }` when the draft goes on as a new one, since another one has its place.
- **Each Undo has its own.** One id can have several drawings that were taken away: the last one discarded here, and what went with each deletion of its companion, which has a number (`rev` in the answer of `remove`, for `restore(id, rev)`; without it, the last one). For as long as the page is open, it keeps what each of them took, also what the host never had of it, and nothing that happens to another drawing of that companion changes that. The row of a deletion in the list brings back the same as its Undo. Only the Undo of a discard is over when the next one is discarded or used.
- `deleted()` and `restoreDeleted(row)` are `createMade`'s with the drawings: a companion's row has the drawing that went with it in `draft` (`{ rev, which, text, name, was, source, at }`, else null). Which one that was is known of a deletion on this page; of any other it's the newest that was deleted within a minute of it and says that it went along: before Delete takes a draft away, it writes `"wentAlong": true` in its source. One that is discarded says so no more: that is taken out first, unless nothing can be written. (Where that can't be written, or an older version deleted it, the draft has a row of its own.) Both come back together, the draft first. Any other drawing (its companion never was, is there, or was deleted later) has a row of its own with `rev` null, and its answer is `undoDiscard`'s. One that says what its companion says is left out: the drawing, the name, and that the pointer switch is to be turned on.
- **After an undo** this page goes on with the draft only if it's the one its work was painted on. When another one has its place by then, that one stays, and what this page still has goes on beside it as a new one: `on` tells it with `'as-new'` and the new `id`, and `undoDiscard` answers with that when the discarded one itself came back like this (`restore` and `restoreDeleted` with `beside`). When the host can't bring the draft back, changes that were never sent stay in `all()` and `unsent()` and are tried again like any other.
- `all()`: `[{ id, name, new, locked, source }]` for a list, `on(fn)` for its changes, `problems()`, `ready`. `unsent()` is what this page holds and the host hasn't confirmed, and `flush()` sends it now: for a page that is hidden or closed.

Known limits: a browser tab that is closed within 0.8 seconds of the last stroke, or while one is still held, can lose that stroke, since the browser doesn't wait for its storage (the desktop app's window does, for 0.7 seconds before it says what isn't kept). A drawing that goes on as one of its own exists twice until one is discarded. A companion always has a name, so when the name of its draft is taken away, the draft is called what the companion is called once it's opened again. A named shape that was kept because the page was hidden stays unfinished when Undo leads back to the first question after that. A file that another program puts into the folder in the instant between the app's look at it and its own save is written over. Another program that writes into the app's own folder just as a companion is deleted: the drawing kept here
stays in the list as one of its own. When that can't be saved right away (the disk is full, or there are 50 drafts already), Delete does nothing until it can, and
has to be clicked again; and when what the other program wrote is word for word a state this page had tried to save itself, it isn't told apart from the page's own.

- A drawing that was used and whose companion was deleted so long ago that the list has no room for it any more (50 newer ones) can be in the list as an unfinished one.
- With a second window on the same list, an old row can bring back a second copy of a drawing that is there already.
- When another window brings a companion back, its Undo here goes. What this page alone had of its drawing, because it couldn't be kept yet, isn't offered any more then.
- Two drawings of one companion were discarded, and the older one comes back from the list: the Undo of the newer one brings it back beside that, and in the desktop app it's still in the list, too.
- When only half of something could come back (the companion without its unfinished changes, or these without it), and the changes this page has of it are discarded then, trying it again brings them back once more.
- A drawing that came back with its companion while nothing could be written (a full disk), and was discarded while that was still so, comes back with it once more when the companion is deleted within a minute after that, once the app was started again or in another window.
- The preview keeps one deleted file of an id: once its page is loaded again, only the last one is there.
- A companion that was deleted before the app was started again (or its page was loaded again) comes back switched off.
- A browser tab can save as a file what it knew a moment before another one changed it.
- When a companion can't come back, its drawing does, as one of its own.

## Somebody's own skins for a companion

[`own-skins.js`](own-skins.js) is what a menu asks when somebody makes a skin for Bit. No page in it either. What it would share with any other thing somebody makes for Bit is in [`kept-things.js`](kept-things.js), and what is chosen of all that in [`choices.js`](choices.js). The editor is `editor/skin-editor.js`, the runtime gets the skins through `runtime/made.js` by itself.

```js
const skins = createSkins({ runtime, made, drafts, host });      // made: createMade's, drafts: createDrafts's
const { id, editor } = await skins.open('bit');                  // a new one; { skin } goes on with one, { from: 'gold' } starts from Bit's own
createSkinEditor(root, { ...editor, check,
  onChange: (skin, name, why) => skins.keep('bit', id, skin, name, why),
  onDone: ({ skin, name }) => skins.use('bit', id, { skin, name }) });
```

A skin is named by its companion and its id in every call. `canHave(id)` says whether a companion can have any: ours can, and so can those somebody drew, once they were used for the first time (one made from a player skin can't). Each call answers `{ id }` or `{ refused: { code, text } }` and never throws.

- `list(id)`: `skins`, in the order of their ids, each `{ id, name, worn, look, draft, locked }`; `drafts`, the ones that were never used; `missing`, the one that is chosen and can't be worn, with its name if it's known. `look` is what the fitting says (`fitSkin`): null, or `what`: `"again"` (we have changed or added the drawings in `keys` since, and it has only plain colors in those in `plain`) or `"another"` (it doesn't fit any more).
- `keep` and `use` answer like the drafts' (`became`). When an editor gives its skin another id, the companion has become another character: it's a new skin from there on, the old one stays, and the answer is `'as-new'`. So it is when somebody else has changed or deleted the same skin meanwhile. `keep` without a skin changes nothing, but with the editor's reason `'unchanged'` (everything is undone) it takes away what was kept of the work so far. The next step is kept as before.
- `use` keeps the draft, saves the skin, puts it on, and takes the draft away once the skin and the choice are saved, if it's still what was used. When only the choice couldn't be saved, the answer has the `id`, `worn: false` and `refused`.
- `rename` gives the new name to the skin and to its unfinished changes. When only those couldn't be saved, the answer has the `id` and `refused`.
- `wear(id, skin)` (null: nothing somebody made), `remove` and `restore(id, skin, rev)` with the unfinished changes, `discard` and `undoDiscard`. What the answers say of unfinished changes that couldn't come back or are a skin of their own now (`draft`, `beside`, `'as-new'`) is as in `drafts.js`, with the skins' ids. A deleted skin stays chosen: the companion wears its own colors until it's back.
- `replace(id, old, taken)`, after `takeIn` kept a file beside a skin: the companion wears the new one if it wore the old one, and then the old one is deleted. A "Use it" of the old one that is still being saved comes first, and when the old one is put on while it goes, the new one is worn, too. Where a step fails, everything before it stays. `restore` of the old one puts it on again, as the skin and as the parachute's color, wherever it was replaced and nothing else was chosen since.
- `noMore(id)`: why there can't be one more for this companion, `{ code, text }`, or null: ours have 100 together, and one that somebody drew has 12. A menu asks before anybody colors one. The words are those `use` would have. It only knows of `too-many`: that a file or the disk is full shows when something is saved.
- `whose()`: the companions for which `list` has something, for a page that shows the skins of all of them.
- `asItIs(id, skin)`: what there is of one now, `{ thing, unfinished: { name, source } }` with null for what there isn't, or null for all of it: to be compared later (`same` in `engine/made-source.js`), by whoever has to know whether it's still just that.
- `saveFile(id, skin)` is the way out for one of ours, `{ id, saved }` or `{ id, text, file }` as a companion's: exactly the file that is kept, without what is unfinished of it. `canSave(id, skin)`: whether there is one to save. Refused, with a sentence for each: `unfinished` (it was never used), `gone`, `newer`, and for the companions somebody made `in-companion`, or `icon` where that one can't go out either. Theirs are in the companion's own file, and the host isn't asked for one by the id a skin has in there: something else can have that id. It comes in at somebody else with `takeIn`.
- When there is no room to keep a deleted skin, `remove` is refused with `no-undo` and nothing has changed. `removeForGood(id, skin, was)` deletes it all the same, and it can't come back: a menu asks before (`made.skin.forGood.ask` and `.yes`). `was` is what `asItIs(id, skin)` gave when it asked. With anything else there by now, or at the very moment it's written, nothing is deleted and the answer is `changed`: the menu asks again, about what is there then.
- What is worn is what was chosen last: `use` counts from when it was pressed. A choice that couldn't be saved is taken back. Whether it was saved, the runtime says (`isSaved`), as far as its storage knows.
- `unfinished()`: all drafts of every kind, for a person who has to choose which can go when there are 50. A refusal with `too-many` has them, too. `unsent()`, `flush()`, `on(fn)` and `ready` are as in `drafts.js`.

Where the skins are: for one of ours each is a file. For a companion somebody drew they are in its drawing (`source.skins`), and [`skins-in-drawing.js`](skins-in-drawing.js) changes them there: in the companion's file and nowhere else, whatever is open in the editor meanwhile. What a draft says of skins is a copy: a drawing that is saved or used gets the skins that are in that file by then (`drafts.js`), and is otherwise saved just as the editor has it. A drawing that goes on as one of its own takes that copy along and becomes a companion with it. Until it's used, none of them can be changed or deleted, and no other can be made. When one of the letters both use has gone to something else, what the skin says of it waits until the first thing is back: each color of a drawing has a name that no other one gets (`names` in its source), and a skin notes the names of what it was colored on (`of`; `counted` in `source.js`). A deleted one becomes a file of its own for a moment, so it's among the host's deleted ones; `drafts.deleted()` has a row for it (`kind: 'companion-skin'`, `for`, `id`, `isInDrawing: true`), and `drafts.restoreDeleted(row)` brings it back.

In the menu: [`ui/skins-menu.js`](../ui/skins-menu.js), which the host brings (`drawing.skins` in [`runtime/README.md`](../runtime/README.md)). It keeps nothing of a skin itself. What it says beyond the refusals here, and what "Use it", Back and a closing window do, is at the head of [`ui/visits.js`](../ui/visits.js), for companions and skins alike. Two things only a skin has: a step that is refused because the companion isn't there, which nobody but the editor's place sends again (when somebody leaves), and more than 64 colors, of which it says that what was colored last isn't kept.

Known limits: two windows that begin to change the same skin have a draft each, and the one that is used second becomes a skin of its own. When the app can't save a choice in one window at the moment another one chooses, that one is put back too. When a skin has more than 64 colors, its draft stays as it last was. What another window colors on a skin in the very moment it's deleted for good goes with it; that is under "Recently deleted".

## Somebody's own hats

[`own-hats.js`](own-hats.js) is what a menu asks when somebody makes a hat. It's the same as for skins ([`kept-things.js`](kept-things.js), [`choices.js`](choices.js)), with one difference: a hat isn't one companion's. There is one list, so wherever a skin is named by its companion and its id, a hat is named by `EVERYONE` and its id. Who can wear it is something of the hat itself, `for`: `EVERYONE` or a companion's id. When only that changes, the hat has changed.

```js
const hats = createHats({ runtime, made, drafts, host });
const { id, editor: its } = await hats.open('bit');               // a new one, drawn over Bit's head; { hat } goes on with one
const editor = createHatEditor(root, { ...its, check,
  onChange: (hat, name, why) => hats.keep(EVERYONE, id, hat, name, why),
  onDone: ({ hat, name }) => hats.use(EVERYONE, id, { hat, name }, 'bit'),
  onBack: () => editor.back() || leave() });                      // as for a companion's: from the grid to the hats to begin with, if it began there
```

- `use` keeps the draft, saves the hat, and puts it on, but only a new one and only on the companion that is named: a change to a hat that is there leaves everybody's choice as it is. Then it takes the draft away. When the hat is saved and only putting it on didn't work, the draft stays, and the next `use` puts it on.
- `copy(EVERYONE, key, name)`: another one like it, which nobody wears yet. Of one of theirs by its id, `for` whom that one is; of one of ours by its key, drawn as it's worn (`rowsOfHat` in [`engine/outfits.js`](../engine/outfits.js)), for everybody.
- `list(id)`: the hats that companion can wear, the drafts, and the one it has chosen that isn't here (`missing`). `list(EVERYONE)`: all of them. `wearers()`: who has chosen which hat, a Map from its id to the companions, also those that aren't loaded. It asks for everybody's settings, so ask once for a whole list.
- A deleted hat stays chosen: it's off every head at once, and on them again when it's back, also after a restart.
- A draft keeps besides the hat over whose head it's drawn (`over`), what it was begun with (`start`), and whether both halves are colored at once (`mirror`). When the companion in `over` is gone, it opens over Clawd's head.

In the menu: [`ui/hats-menu.js`](../ui/hats-menu.js), which the host brings (`drawing.hats`). The editor is [`editor/hat-editor.js`](editor/hat-editor.js).

Known limits: two windows that keep a new hat in the very same moment can make the hundred and first. A hat that another window deletes while it's open here is a new one when it's saved, and is put on like any other new one. An app from before there were hats reads the first 200 files only, so somebody who goes back to one with more than that doesn't see all of theirs until they have the newer one again. When there is no room under "Recently deleted", a hat isn't deleted, and there is no "delete for good" for it.

## Somebody's own animations for a companion

[`own-animations.js`](own-animations.js) is the same for animations: what a menu asks when somebody makes a hop for Bit. The editor is `editor/play-editor.js`, the runtime gets the animations through `runtime/made.js` by itself. Any of ours can have some; Clawd, a block, gets them on the drawing there is of him (`engine/block.js`). A companion somebody made has its animations in its drawing.

```js
const animations = createAnimations({ runtime, made, drafts, host });      // as for createSkins
const { id, editor } = await animations.open('bit', { as: 'idle' });       // a new one; { animation } goes on with one, { from } begins a new one with a copy of that one
createPlayEditor(root, { ...editor, check,
  onChange: (out, name, why) => animations.keep('bit', id, out, name, why),
  onDone: ({ name, ...out }) => animations.use('bit', id, { ...out, name }) });
```

`open`, `keep`, `rename`, `remove`, `removeForGood`, `restore`, `discard`, `undoDiscard`, `unfinished`, `unsent`, `flush`, `on`, `ready`, `whose`, `asItIs`, `noMore` (there can be 50 in all), `canSave` and `saveFile` are as for skins (the editor's word for "nothing" is `'none'`, and it takes away only what was begun since `open`: a draft that was there before stays). What is different:

- **When it plays.** Walking, flying, sleeping and a bug have one animation each, which is picked: `pick(id, moment, animation)`, with null for what the companion does by itself. Those for now and then have a switch each, and so do dances, trips and moves in a duel: `turn(id, animation, on)`. `use` picks it for its moment, or switches it on. When its moment was changed in the editor, that and taking it out of the one before are one choice. Each moment is by itself: what was chosen there last counts, and only a choice that couldn't be saved is taken back.
- **Whether it plays.** One that is chosen can rest all the same: we have drawn the companion anew, or there is no room beside the others. It's never refused for that. `use`, `pick`, `turn`, `restore` and `replace` answer `on` (picked, or switched on), `why` (why it can't play even so, null when it can: the reasons are in `runtime/own.js`) and `pushed`, `[{ id, name }]`: the others that have no room beside it any more (also one that is off: Show me can't play it then). `beforeUse(id, { ...out, name })` says `why` and `pushed` without doing anything. The editor isn't given the others: with them it would refuse to go on where there is no room. When the companion is of another kind or size now, the editor gives the animation and says why it waits: it's kept like any other.
- `list(id)`: `animations`, in the order of their ids, each `{ id, name, as, on, rests, notIn, draft, locked }`; `drafts`, the ones that were never used; `missing`, those that are picked and can't be played: gone (`why: 'gone'`), or for another moment by now (`'moment'`). `rests` is why it doesn't play now, or, of one that isn't on, why it couldn't. `notIn` has the names of our skins it rests in. As long as the companion's design isn't loaded, `on`, `rests` and `notIn` are null, and `on(fn)` tells when it is. Choosing something loads it.
- `unreadable(id)`: those whose files can't be read, as far as they say that they are for this companion, `[{ id, name, problem }]`.
- `byItself(id, animation)`: `{ design, why }`, the companion with just that one, for a picture in which any of them can be seen, chosen or not. `animation`: the id of one that is kept, one of `drafts` (its `animation`), or null for the companion without any.
- `pick(id, moment, animation, { evenGone: true })` picks one again that was picked before, also when it was deleted since or only its unfinished changes are left: for an Undo.
- **Drawn anew.** One that rests with `'redrawn'` can be opened, looked at and changed. "Use it" makes it one for the companion as it is drawn today, and it plays again (`onToday` in `engine/own-play.js`). A draft or another name does nothing about that.
- One that is deleted stays picked, and one that was off stays off, so both are as they were when they come back.
- Each is a file, which there is always room to keep among the deleted ones. So `removeForGood` does what `remove` does, and it can come back from there, too.
- `replace(id, old, taken)` is only for the same moment, and refuses one that can't play. The new one is picked, or on or off, as the old one was. When the old one is used for another moment while its place is taken, it stays.

Known limits: `pushed` goes by what was there when it was asked. The editor's preview plays an animation also when the companion lets it rest because it was drawn anew or there is no room.

## Its own PNG reader, and the tests

Reading and writing the PNG is done here, not by the browser: a canvas changes the color of see-through pixels, and with a color profile or a gamma in the file it changes most of the others too, a little differently in each engine. The kept picture is written as the simplest PNG there is, 8-bit RGBA with every row as it is, packed by the platform's own `CompressionStream`: no dependency, a few KB, and every pixel comes back.

A slightly odd file opens as long as its whole picture is there: reading stops at the last pixel, and what's left out isn't looked at. That's also why a small file with a gigabyte packed inside does no harm.

It needs `DecompressionStream` and `CompressionStream` (Safari 16.4, Chrome 80, Node 18); without them the answer is "too-old".

To look at a skin as a companion: `node tools/skin-to-design.mjs skin.png`, then `node tools/gallery.mjs --only my-skin --out <folder>`. `--test-skins` does it for the six skins the tests use, all drawn in [`tools/skin/test-skins.mjs`](../tools/skin/test-skins.mjs).

```sh
node --test --test-concurrency=2 tools/skin-to-design.test.mjs tools/skin-outside.test.mjs tools/plans.test.mjs tools/made-file.test.mjs tools/made-companions.test.mjs tools/made-orders.test.mjs tools/made-menu.test.mjs
node --test --test-concurrency=2 tools/made-kinds.test.mjs tools/own-file.test.mjs tools/made-kept.test.mjs tools/take-in.test.mjs   # skins and animations too, and files from somebody; TAKE_RUNS=20000 plays so many orders by chance (long)
node --test --test-concurrency=2 tools/file-name.test.mjs tools/made-files.test.mjs tools/made-deleted.test.mjs   # files in and out in the menu, and what was deleted
node --test tools/draft-file.test.mjs tools/drafts.test.mjs    # drawings somebody still works on; DRAFT_RUNS=3000 plays so many by chance (long)
node --test --test-concurrency=2 tools/own-skins.test.mjs tools/own-skins-live.test.mjs tools/own-skins-chance.test.mjs    # somebody's own skins; SKIN_RUNS=500 plays so many by chance
node --test --test-concurrency=2 tools/choices.test.mjs tools/own-animations.test.mjs tools/own-animations-live.test.mjs tools/own-animations-chance.test.mjs    # somebody's own animations, and what is chosen; PLAY_RUNS=500 plays so many by chance
node --test --test-concurrency=2 tools/hat-file.test.mjs tools/hats-worn.test.mjs tools/hats-live.test.mjs tools/own-hats.test.mjs tools/editor-hat.test.mjs tools/hats-menu.test.mjs    # somebody's own hats: the file, on the heads, kept and chosen, the editor and the menu
node --test tools/own-skins-taken.test.mjs    # what comes back of their unfinished changes, and for which Undo
node --test --test-concurrency=1 tools/visits.test.mjs tools/skins-menu.test.mjs tools/skins-way-outside.test.mjs   # the way to one's own skins on a companion's page: in and out, every answer, back again; WAY_RUNS=200 plays so many by chance
node --test tools/drafts-taken.test.mjs    # what comes back of those that were taken away, and for which Undo; TAKEN_RUNS=2000 plays so many by chance
node --test --test-concurrency=2 tools/free-drawing.test.mjs tools/free-drawing-day.test.mjs   # drawings; DRAWINGS=5000 tries so many by chance, and more changes (long)
node --test tools/drawn-cat.test.mjs   # a cat with a lollipop: its arms, its nose, and ready arms at its shoulders
node --test tools/drawn-guesses.test.mjs   # the same guesses on many drawings: what goes with the mouth, which arms go up, where ready ones begin
node --test tools/arms-drawn.test.mjs tools/editor-arms.test.mjs   # two arms that differ and one arm: from the drawing to the companion, and in the editor
node --test tools/picture-reader.test.mjs tools/ways-in.test.mjs   # beginning with a copy of one of ours, and with a picture; ways-in-browser.test.mjs: the same in Chrome, with files of every kind
node --test --test-concurrency=2 tools/app-icon.test.mjs tools/made-icon.test.mjs tools/app-icon-reader.test.mjs tools/icon-outside.test.mjs   # companions of an app's icon: what is made of it, the mark, and beside the page; ICONS=2000 tries so many icons by chance in the last one
node --test tools/player-paint.test.mjs tools/player-paint-outside.test.mjs   # coloring single squares of a skin's companion; PAINT_CHANGES=20000 tries so many wrong files by chance (long)
node tools/lib/painted-companions.mjs -v                   # how often the guesses are right, and where they're wrong
node tools/check-skin-decode.mjs    # the same pixels in Chrome, WebKit (on a Mac) and Node
```

Works with Minecraft skin files. Not an official Minecraft product.
