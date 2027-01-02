# The settings menu

The settings menu shows a side bar and one page at a time. In a narrow window the side bar has its own page.
[`menu.js`](menu.js) manages navigation and redraws, [`side.js`](side.js) draws the side bar, and [`page.js`](page.js) builds the common page layout.

## In a host

```js
import { mountSettings } from '../ui/menu.js';
const panel = mountSettings({ root, runtime });
```

Give `root` an element or a ShadowRoot and `runtime` the host's [runtime](../../runtime/README.md). The menu lists companions whose designs
the runtime has. A host that loads them on demand can bring the designs first with `runtime.ready(ids, { moves: false })`.

- `panel.show()` and `panel.hide()` control visibility. `panel.destroy()` releases the menu and its listeners.
- `panel.choose(id)`, `panel.openApp(key)` and `panel.openMake()` open a companion's page, Settings or Make your own.
- `panel.refresh()` redraws after host rows or notices change. `panel.finish()` waits for pending work before the host closes the window;
  `panel.unopened()` then names the files that still wait for somebody's word that they may be opened.
- Pass `themeRoot` to share the menu's look with its surroundings and `nonce` for a Content Security Policy that requires one on styles.

See [host options](#host-options-hasjs) and the parameters on [`mountSettings`](menu.js). For a compact grid with just the companion choices,
use [`mountPicker`](#the-companion-picker-pickerjs).

## Pages

| Page | Function | Styles | Texts | Its check in a browser |
|---|---|---|---|---|
| Everyone | `pages/everyone.js` | `css/everyone.js` | `texts/everyone.js` | `page-everyone.js` |
| … where a person can change the modes | `pages/everyone-modes.js`, `pages/everyone-sizes.js` | `css/everyone-modes.js` | `texts/everyone.js` | `page-modes.js` |
| A companion: the head, the tabs | `pages/one.js` | `css/one.js` | `texts/one.js` | |
| … Looks | `pages/looks.js` | `css/looks.js` | `texts/looks.js` | `page-looks.js` |
| … Moves, and Mode or Activity beside the tabs | `pages/moves.js` (`moves`, `activity`) | `css/moves.js` | `texts/moves.js` | `page-moves.js` |
| … … where a person can change the modes | the same, with `pages/moves-modes.js` | `css/moves-modes.js` | `texts/moves.js` | `page-moves.js` |
| Add companions, and how many are new | `pages/add.js` (`add`, `fresh`) | `css/add.js` | `texts/add.js` | `page-add.js` |
| Make your own, with its steps | `pages/make.js` | `css/make.js` | `texts/make.js` | `page-make.js` |
| Settings | `pages/settings.js` | `css/settings.js` | `texts/settings.js` | `page-settings.js` |
| Who opens the menu when clicked | `pages/clicks.js` | `css/clicks.js` | `texts/clicks.js` | `page-clicks.js` |

Top-level pages are registered in `PAGES` in [`menu.js`](menu.js). Put supporting files beside a page, such as `pages/looks-figures.js`.
A page function reads `place` and `does` and returns a tree. The menu runs it on each redraw and updates only the DOM that changed.
[`example-page.js`](../../tools/webkit/example-page.js) shows a full page, and [`page-frame.js`](../../tools/webkit/page-frame.js) exercises it.

`page(place, does, { title, tip, small, under, signs, right, picture, notes, tabs, above, kind, body, label }, …content)` adds the frame, Back,
notices and, on pages with a picture while everyone is hidden, “Show everyone”. The options are described in [`page.js`](page.js).
The Looks and Moves tab functions supply content to `pages/one.js`, which adds the companion's heading and tabs.

**The tab Looks** is a list of kinds (Skin, Hat, Clothes, …) with what is worn now under each name, and beside it the one that is open:
`kindsOf` in `pages/looks.js` returns `{ key, title, now, all, open }` for each kind. `figures` and `group` in `pages/looks-figures.js`
draw the choices. `place.looks` holds the open kind. `does.companion(id, 'hat')` and `does.go('one', { id, looks: 'size' })` can open a
specific kind. Back restores it and Undo opens the affected kind via `kindOf`. `does.isWide()` determines whether the list fits beside
the choices. In a narrow space the list wraps above them. In a browser check, press `kind:hat` before `hat:crown`.

For player skins `kind:blocks` opens Blocks. A host supplies `drawing.blocks` with `menu` from `ui/blocks-menu.js` and
`blocks` from `maker/own-blocks.js`. Adding `onBlock(whom, { block })` enables New and Change. `block` is the bare
file id for Change or `null` for New. `whom` is a player skin id, or `null` in Make your own when there is none.

## Drawing (`tree.js`)

```js
h('button', { type: 'button', key: 'gold', 'data-focus': 'skin:gold', class: 'tile-pick', onclick: () => … }, pic(me, {…}), 'Gold')
```
- `h(tag, what it has, …what is in it)`. `null`, `false`, `''` and `undefined` are nothing; lists are fine.
- **`key`** for everything that can come, go or change its place among its neighbors. Without one an element goes on as the next of its
  kind, and a press or a word in a field ends up somewhere else.
- **`data-focus`** for everything that can be pressed: the keyboard's focus finds it again by that, and so do the checks and the app's own
  script. It names the thing, not the place, and stays: `roster:<id>`, `onscreen:<id>`, `hero:onScreen`, `does:<id>`, `made:…`, `app:…`,
  `start`, `appentry`, `makeentry`. Two on one page never have the same.
- Listeners are `onclick`, `oninput`, `onpointerenter`, `onfocusin` and so on. A style that is worked out goes in as
  `style: { '--at': .5 }`, never as text: pages with strict rules forbid that.
- `value` and `checked` say what a field holds. While somebody has a hand on it, it's theirs.
- `part({ key, me, facts, build })`: an element that `build()` makes, for what `ui/` has already (`ui/recolor.js`, `ui/made-card.js`,
  most of it made with `ui/dom.js`). It's made anew when `me`'s design or one of the `facts` is another, **and only then**: whatever it
  shows has to be in `facts`. (The language and lost pictures are in there by themselves.) It waits while the pointer is down in it or
  somebody writes in one of its fields; not with `goesOn: true`, for one whose field is the same element in the next one.
- `kept(key, element)`: an element that somebody else fills and draws. It's only put in its place.

What throws takes nothing else with it: a part or a picture is missing until the next drawing, and in the place of a page stands "That didn't
work", with another try. The console says why.

Pass the shared parts the callbacks they need from `does`. For example, `looks-yours.js` supplies `does.redraw`, `does.hold` and
`does.set` to the recolor controls and uses `place.still` for their open state.

`parts.js` has the parts: `icon`, `sw` (switch), `check`, `btn`, `link`, `value` (a button with its menu), `more` (three dots), `group`,
`line`, `way` (a row that leads to a page), `fold`, `slider`, `seg` (two choices, or three short ones, that all stand there: no small menu for
those), `beside` (choices beside each other), `search`, `nobody` (when it finds
nobody), `note`, `sign`, `done`. `pics.js` has `pic(me, {…})`, a small picture of it as it was chosen, not as it looks for a moment; where many stand together use one of the sizes in `EVEN`, so that a small companion is small.
`moves(canvas, me)` lets one hop about while the pointer is on it, `stop(canvas)` ends that.

Groups that stand one under the other in the page have their space between them. Two columns are
`h('div', { class: 'columns' }, h('div', { key: 'a' }, group(…), group(…)), h('div', { key: 'b' }, group(…)))`; a narrow window makes one of
them. A page with other spaces says so in its own css, under the class it gives as `kind`.

Of the shared parts these are used as they are: `ui/content.js` (every name of a companion, skin, hat or move), `ui/search.js`, `ui/size.js`.

## Reading state

Ask when you draw, and keep nothing:
- `does.runtime`: `inspect.all[id]` (all companions, `me.design`), `getCompanion(id)` (what was chosen for it), `getOptions()`.
- `does.onScreen()`: who is there, also one that has stopped; `does.around.onScreen(me)` says `{ on, waits }`.
- A companion’s switch shows `can(asChosen(me), id)` from the catalog. For Still, use `stillInMode(does, id)` with modes and
  `keepsStill(asChosen(me))` otherwise.
- `place`: `page`, `id`, `tab`, `looks`, `step`, `kind`, `query` (`place.js`). `place.isOpen(key)`: whether that fold is open.
- `place.still(key, make)`: `make()` once, and the same until the page is left (Back brings it again with the page). **Every order that something on the page can change needs
  it** (those on the screen first, new ones first): whoever is switched on stays under the pointer.
- `place.here(key, make)`: for this visit only. Its `end()` clears timers or listeners when the page or the menu goes. Back begins it anew.
- `does.known`: `isNew(id)`, `isUsed(id)` (was ever on the screen), from `known.js`, which keeps both lists (What is saved, below).
- `does.look` gives `theme`, `color`, `density`, `moves` and `dots` from [`ui/theme.js`](../theme.js).
- `does.has` gives the available [host features](#host-options-hasjs).

## What is saved, and when

**Whoever only looks around leaves nothing behind:** opening the menu, going through its pages, searching and trying on save nothing, because
a website promises its visitors that. What somebody chooses is saved at once, by the runtime. The menu itself keeps, through
`runtime.setPreference`: `panel.theme`, `panel.color`, `panel.density`, `panel.moves` and `panel.dots` (how it looks, each when it's chosen), `panel.known`
(the companions that aren't new any more), `panel.used` (those that were ever on the screen) and `files.ask` (`false` once somebody
opened a file with "Don't show again" ticked: `ui/made.js`).

`panel.known` and `panel.used` are lists nobody asked for, so they are written along with the first change that Undo knows, as they are by then, and follow
from then on. Until that they are only remembered: whoever comes a second time without having changed anything comes for the first time again,
and nobody is New to them. A host on a person's own computer can say `storesAtOnce: true`: there the lists are written at the first
drawing, so that also somebody who never changed anything sees who is New in a later version.

## Changing something, with Undo (`changes.js`)

One press is one whole step. If another window or the tray changes any part of it, Undo and Redo skip the whole step
and go on to the next one, leaving the newer choice alone.
If storage refuses a write, the menu still shows the choice for this visit. Undo and Redo work as usual.

| | |
|---|---|
| `does.set(id, { skin: 'gold' }, 'Gold')` | something of a companion's, as `runtime.setCompanion` takes it. Name **only what changes**: `{ does: { jetpack: false } }` is one switch, `{ outfit: { head: 'crown' } }` one hat; `null` takes a switch out, so that it's again as it would be by itself. The words are what Undo says, "Undone: Bit: Gold" |
| `does.setAll({ size: 5 }, 'Size')` | something of everyone's, as `runtime.setOptions` takes it |
| `does.setLook('density', 'compact', 'Compact list')` | how the menu looks |
| `does.put(id, on)`, `does.hide()` | on the screen or off it; everyone away for a while, or back |
| `does.setRow(() => row, to)` | a switch or a choice in one of the host's rows, see below |
| `does.change(what, { read, write, canBe }, () => …)` | anything else that can be read and written. `read()` has to say what is so at that moment |
| `does.undoOf(id, 'paint')`, `does.canUndoOf(id, 'paint')` | for an Undo beside one setting of a companion: the newest step about that goes back, the same one ⌘Z would take, so each goes back once. Never keep steps of your own beside these |
| `does.did({ name, back, again, untouched })` | something that is done by now and has its own way back (`history.js`). `of: 'bit skin'` says what of whom it is, so that Undo can open it. When `back` or `again` can't do it they answer `false` or `{ refused }`: that step stays and is asked again, and never bars the way to the others, so nobody has to know beforehand whether it will work. **Leave `again` out where something of a person's was taken away:** Redo never deletes. Brought back, that step is over, and Redo takes what was undone before it |

`does.inTurn(run, keys)` is for changes that share one saved value with others, like the ticks of a mode: `run` begins once every press, Undo and
Redo before it is over, reads what is there only then, and resolves to the step, or to nothing if nothing was changed.

If a host answers later, give `did` a promise of the step at the press, resolving to nothing if refused. Return the host's promise from
the command of `change` too. Undo waits for the answer in that place.

The last argument of `set`, `setAll` and `change` can have `pull: 'size'`: until the slider is let go of, all of it is one Undo. Undo puts
back what this change set and nothing beside it, never goes over a newer choice, and leaves out a skin that was deleted meanwhile; for
anything else that can be gone by then (an animation) say so with `canBe: value => …`. Don't call `runtime.setCompanion` or `setOptions`
yourself: that would have no Undo. Deleting one of a person's own and discarding what they haven't finished coloring have their Undo
already, beside it and for ⌘Z (`around.mine`, `around.maker`: they tell `does.did`), and no Redo.

`does.say('…')` shows a few words for a moment, and a screen reader says them.

## The big picture

`picture: { scene, cast: [id, …], front, size, pick }` at `page()`: who is to be seen, by id. They stand there as they are set, with what
is tried on. `scene` is `'line'` (Everyone), `'close'` (Looks) or `'wide'` (Moves); `pick: true` lets a click on one lead to its page. A move can have a picture of its own for as
long as it plays (`does.play`, its last argument): a tile on Everyone is seen with its companion alone.
`null` keeps the place empty; without `picture` the page has none. It's one picture for all pages and is never moved in the document: a
page leaves it a place and asks nothing of it.

- **Trying on:** `does.tryOn({ id, skin }, event)`, `{ id, outfit: { head } }`, `{ id, parachute: { color } }` while the pointer or the focus
  is on a choice (`onpointerenter`, `onfocusin`), `does.tryOn(null, event)` when it leaves (`onpointerleave`, `onfocusout`): what the other one
  of the two tries on somewhere else stays. Nothing is saved, and the short waits are in there. When the control isn't in the menu any more,
  or the menu is closed, it's over by itself.
- **Playing:** `does.play(id, key, { with }, design)` with a key of `runtime.showMe.list(id)`. A second press ends playback in the picture or on a screen this host controls. `design`: another one that
  companion has in the picture for as long as it plays (one of a person's own animations, whether it's chosen or not). It resolves to
  `{ played, reason, inPicture }`. `does.isPlaying(id, key, { with })` is for the button's sign. Where the picture doesn't live (`does.lives`) or
  can't show that one (`does.cannotShow(id, key)`), it plays on the screen. The moves of one that isn't on the screen can still be on their
  way: `runtime.ready([id])` brings them.
- `does.lives`: whether a move can be shown in it now. `does.snow(on)`: snow in it, to look at.
- **A move's tile** has a still picture of it: `stillsOf(id, heard)` in `stills.js`, from `companions/<id>/stills.png` and `stills.json`, asked
  for when the first tile of that companion is drawn. `tools/stills.mjs` makes them; one that somebody made has none.

## Going somewhere

`does.go(page, more)`: a page from its start, as from the side bar. `does.into(page, more)`: a page that belongs to this one; Back leads
here again, at the same height, with the focus on what was pressed (from a small menu: on its button).
`more` is `{ id, tab, looks, step, kind, query }`. `does.companion(id)`,
`does.tab(tab)`, `does.turn({ kind })` or `{ query }` (the page begins at its top again), `does.fold(key)`, `does.back()`,
`does.openMake()`. `does.reveal(element)` brings what has just opened into view.

A page inside Make your own is `does.into('make', { step: { name: 'who', … } })`; `place.step` is `null` on the first one. Each step is a
page of its own, and so is the same step with something else in it. (There are `new`, `who` with a `kind`, `yours` and `bin`.) The step `apps` is fixed: only `does.openApps()` leads there, its page is
`page(place, does, { title, body: does.appsPlace })`, and the frame fills that element.

**Small menus:** `value` and `more` do it all (one at a time; Escape, a click beside and scrolling close it; arrow keys). Your own one is
`does.lay(tree)` with the class `pop` and `data-opener`, the key of its button, while `place.pop` is that key; `does.pop(key)` opens it.

**A question before anything else** ([`ask.js`](ask.js)): a small window in the middle, over the page or an open editor, which is dimmed and can't
be used meanwhile. `asked()` in `ui/around.js` gives the one that is there now, as plain data, or `null`. The focus starts on the button that
leaves everything as it was, Escape presses it, and Tab stays inside. Afterwards the focus is where it was. Only for what must be answered
first, as whether files from somebody else may be opened; anything else is asked in its place on the page.

**Locked:** `sw`, `check` and `btn` take `locked: 'Nobody on screen can'`, and an item of `more` has it as its third. It's pale and says why, with the pointer on it and when it's clicked.
Say why whenever something can't be done; leave out only what this host doesn't have.

## An editor, and what is a person's own

`does.around` has it (`ui/around.js`), each `null` where the host has none:
- `around.maker` (`ui/drawing.js`): `edit(me)`, `about(me)`, `list()`, `draw()`, `openCopy(id, focus)`, `openPicture(file, focus)`. `edit(me)` is
  plain data, `{ focus, title, text, does }`, or `null` when that one can't be changed; its `does()` opens it.
- `around.mine` (`ui/made.js`): files, deleting, what was deleted; `card(me, maker)` is what only one of theirs has on its page, and
  `cardFacts(me, maker)` everything it shows, for `part`.
- `around.ownSkins` (`ui/skins-menu.js`): skins of one's own. `about(me)` is plain data: the skins, the lines under them with their buttons,
  and the way to a new one; `null` for a companion that can have none.
- `around.ownMoves` (`ui/menu/own-moves.js`): animations of one's own, with `drawing.animations`. `about(me)` is plain data: what there is to say
  about files that can't be read, and `of(moments)` for each group of the tab Moves: a row for each animation with what can be done with it, the lines
  over them, and the way to a new one; `null` for a companion that can have none. Where the menu has a living picture (`scene`), the editor gets
  `itself` as well: the companion's moves, and how it is to be seen doing them, as it's worn but without anything made for it.
- `around.ownHats` (`ui/hats-menu.js`): hats of one's own, one list for everybody, with `drawing.hats`. `about(me)` is plain data: those this
  companion can wear, the lines under them, and the way to a new one; `null` for one that wears no hats. `hatOf(id)`: one of them, for the picture.
- `around.icons` (`ui/app-icons.js`): one made of an app's icon.

**All of it in one list** ("Yours"): `around.mine.theirs(maker)` gives `{ rows, lines }`, and `ownSkins.theirs()` and `ownMoves.theirs()` a list of
those, one for each companion, `ownHats.theirs()` one for all hats. A row is the same for all four kinds, its fields are described over `theirs` in `ui/skins-menu.js`; what can't be
done with one isn't in its `does`. `begins(id)` of those three is the way to a new one for that companion: `{ full, make(key) }`, `full` why there is
no room, or `null` for one that can have none. `around.mine.files(maker)` is what there is to say and to ask about files, and
`around.mine.deleted(maker, size)` what was deleted lately, as plain data as well. What was made for a companion that isn't here has its row
too: in the first an unfinished one (`noPage`), with no more than Discard, in the second what was in a companion of theirs that is deleted itself
(`waits`: what comes first, in the place of its button).

What skins, animations and hats need is there once: `ui/taken-away.js` (Delete, "Discard changes" and their Undo, and what couldn't be brought
back) and `ui/own-name.js` (another name, and saving one as a file). `ui/menu/naming.js` is the field in which a name is typed where it stands.
Known limit: what is typed there is gone when in that very moment another window gives the same thing another name, or it becomes one from a newer
version, which can't be renamed here.

An editor lies over the side bar and the page, which stay as they are behind it. Its place, its way back and the focus afterwards are the
frame's. Pass the key (`data-focus`) of the button that opened it. The editor brings its own styles and inherits the menu's theme values.
Back and Escape in it go one screen back, too: an editor with more than one screen says with `back()` whether there was one within it
(`ui/visits.js`). `tools/webkit/page-back.js` has every way there and back.

## Host options (`has.js`)

### Screen and companion modes

A host can pass `modes` to `mountSettings`. Its `now()` returns `{ mode, chosen, until, back }`. Wild has a return mode
in `back` and an end time in milliseconds since 1970 in `until`, or null while it stays. The host ends Wild.
The menu updates the remaining minutes while Everyone is visible.

`of(id)` returns a companion’s choice or null to follow everyone. The changes `set(mode)`, `stay(on)` and
`setOf(id, mode)` resolve to a boolean. `on(fn)` subscribes to changes and returns a function that unsubscribes.

A host that saves what a person changes about the modes has `saved()`, `{ is, rev }`: the texts by their keys, and the number of their last change
(`engine/saved-modes.js` says what is in them, and changes one tick in a text: `withTick`). `change({ of, was, now, rev })` saves several of them together or
none and resolves to `{ ok, why, is, rev }`. `snowNow()` lets it snow also in a mode where Snow is off, once, and resolves to whether it does.
`desktop/app/modes.js` describes them. `on(fn)` hears of what is saved, too.

What a row shows in a mode, and what a press on it changes, is in `mode-ticks.js` alone: its head has every function with an example, and no page
works any of it out by itself. `changeable(does)` says whether a menu has that at all. What may happen it asks the runtime (`runtime.inspect.whyNot`
and its neighbors, `runtime/README.md`). `tools/menu-mode-ticks.test.mjs` holds the rules over many made-up cases, `tools/menu-mode-ticks-drawn.test.mjs`
those for what isn't picked in the file of a companion somebody made: a switch that is off, and a press that picks it there and ticks it in one step.

Where a switch can't do anything, `offLink(does, off, focus)` in `off-words.js` says what is off, and a click leads to that switch (`follow`). The page it leads
to shows the switches of that mode (`place.mode`, null for the screen's), and no mode is changed by it. Everyone, and a companion's Moves, go by `place.mode`.
Of several that stand together and can't come `sharedOff` says it once, as long as one place helps all that say it; otherwise each says its own. What is switched for
everybody, and the events, say who has it otherwise on a page of their own (`exceptLink`: "All but Bit"), and look pale where that is everybody who could ("Off on their own pages").
On a companion's Moves each row is a tile of its group: `pages/moves-list.js` and `pages/moves-own.js` give them (`byMode`), and `pages/moves-modes.js` says what
each shows in the mode, which of them stand in the group's one row, and what is said once for all of them. `tools/menu-moves-modes.test.mjs` holds every row in
every mode against the engine, and that each name in `engine/mode-names.js` has one row: a new kind of thing a companion does needs a place in `moves-list.js`.
While somebody is on a tile its move plays in the big picture (`tile-plays.js`, for Everyone too): that file alone says when it begins, ends and begins anew.
To try all that before it is in force: `preview/?mode=lively&changeable`, and the same words for `tools/webkit/menu.html`.

Pages use `does.modes` for reads and changes. It is null if the host has no modes or its current mode is null.
Those hosts keep Activity and Getting together. Otherwise the first screen choice enables motion and later choices have Undo.
Move and event hints come from `runtime.inspect.whyNot` and leave Show me and the saved switches alone.

### Other options

Ask `does.has.<what>` before you show something that would lead nowhere, and never ask for a host by its name.

| | App | Website's sheet | Try it | Preview |
|---|---|---|---|---|
| `make`, `editor` | yes | no | `make`; `editor` with `drawing` | yes |
| `copy` | yes | no | with `drawing` | yes |
| `skins`, `animations`, `hats` | yes | no | no | yes |
| `apps` | yes | no | no | no |
| `hide`, `opens`, `computer` | yes | no | no | made up |
| `picture` | yes | no | yes | unless opened with `?timer` |
| `snow` | yes | no | once it has snowed | yes |
| `together` (how often they get together) | yes | no: the website says it | yes | yes |
| (not in `does.has`) `storesAtOnce` | yes | no | no | yes |

`together` is there unless the host says `together: false`, because it sets that itself (the runtime's `gatherings`). Then Everyone has no
line for it. What the lists `storesAtOnce` is about are: What is saved, above.
Without `make` there are no companions of one's own either: no "Yours", no unfinished ones, no files.
A move that a host plays in pages of its own (its `showMe`: the app, on the desktop) goes on to its end, whatever the button here says. A host
whose `showMe` plays on this very page says `playsHere: true` (the website's sheet): there a second press ends it. Its `showMe` also gets `ended()`, for the runtime's: a move that
was ended while something still loaded for it doesn't begin.

What only a host can set are rows in Settings: `settings.computer()`, `.walk()`, `.about()`, `.app()`, and under Size on Everyone:
`settings.size()`. Each gives a list of plain data, asked at every drawing (`preview/menu-host.js` has some of each).
Where the runtime was told of less motion (`reducedMotion`), Everyone has one more there by itself, "Let them move", and Activity says Still until then.
`hostRows(does, does.host.settings.walk)` (`host-rows.js`) draws them, and gives nothing where a host has none.

| Row | |
|---|---|
| `{ key, label, on, set(on) }` | a switch. `rows()`: more of them under it, while it's on. `temporary: true` for this visit alone, with Undo and without saving the lists. One that stands for more than whether it's on (what is inside an app and on its pages) has `saved()`, all of it as plain data, `restore(saved)`, with which Undo puts it back, and `also`: the keys of the switches that set a part of it |
| `{ key, label, options, now, set(to) }` | one of a few, as `value` in `parts.js` draws it: `options` as it takes them, `now` the one that is chosen. `rows()`: what belongs to it as it is now. `saved()`, `restore(saved)` and `also` as a switch has them |
| `{ key, label, text, go() }` | a button. What `go()` gives or resolves to, if it's a text, stands under the name until the page is left; until it's there the button does nothing more, and under the name stands `meanwhile`, if there is one |
| `{ key, label, says, rows() }` | a line that says how things stand, and opens. The switches in it are check marks |
| `{ key, element }` | an element the host made and draws (`kept`) |

Each but the last can have `hint` (a few words under it), `off` (locked, and why) and `icon` (the name of one in `icons.js`, or an element
the host made: an app's own picture). `versionRow({ version, look })` gives the row with the version and "Check for updates"; `look()`
resolves to `'newest'` (up to date), `'newer'` (there is an update), `'system'` (a newer version needs a newer system),
`'computer'` (a newer version has no file for this kind of computer) or anything else (it couldn't find out). Where the code is
("Source code") stands at the end of About by itself, for every host; `openSource()` is for one whose page can't open another.
Every row has `data-section: key`, and the groups have `app`, `system`, `places` and `about`: `openApp(key)` leads there, opens it if it
opens, and gives it the focus. A switch or a choice of theirs is `does.setRow(() => <that row, asked for again>, to)`: a row is only what was so when it was asked for.
`opens` is `{ of(id), set(id, on), all(on), saved(), restore(saved) }`, which `pages/clicks.js` uses: `saved()` is all of it as plain data,
and the same whenever the same is set, or Undo takes it for a newer choice. That is also what was chosen for a companion that is deleted for
the moment. With `restore(saved, id)` only that companion's choice changed, so a host that saves each one separately writes just that one.
`all` and `restore` are done as a whole or not at all. They may give a promise of `false` once the host has put back what was.

## The companion picker (`picker.js`)

`mountPicker` is the small pictures of Add companions and nothing else of the menu, for a host with little room, a sheet on a phone for example:

```js
import { mountPicker } from '../ui/menu/picker.js';
const picker = mountPicker({ root, runtime, look: { theme: 'light', color: 'mint' }, chosen: () => here, pick(id, on) { here = on ? [...here, id].slice(-5) : here.filter(one => one !== id); } });
picker.refresh();      // chosen() says something else now
picker.destroy();
```
- **The host knows who is there.** A press only asks: `pick(id, on)`, which may be a promise. What is seen is what `chosen()` says afterwards, so one
  can send another one home, and a press that changes nothing leaves all of it as it was. Who was sent home the grid doesn't say in words.
- **`root`** (an element or a ShadowRoot) needs a height of its own. The list normally scrolls inside it. A short host can give `.tree.picker`
  `overflow-y: auto` and let `.body` grow with `flex: none; overflow: visible` so the search bar scrolls too. The host supplies the title and close
  control. `themeRoot` gets the same look, including `var(--sheet)` for the background.
- **`look`** is read at every drawing. What it doesn't say is as it was chosen in the menu. `nonce` as for the menu.
- To choose from are those whose designs the runtime has. A host that brings them only when they're needed brings them first.
- Four stand beside each other from 320 to 430 wide, more in a wider root, each at least 72 x 72 to press. Everybody is drawn at one scale
  (`EVEN.pick` in `pics.js`). A name keeps its words whole; a word of ten letters or more has a place in its middle to part
  with a hyphen, for narrow tiles and wide letters.
- One's own stand first, under "Yours". New, Never used and Used before aren't there, and nothing is saved.
- Clear empties the field and stays in it. The cross on an empty field closes the search. Escape ends the search and goes no further.
  While no search is open it's the host's, for closing what the grid stands in.

What it has in common with the page is there once: `everybody.js` (the kinds, who is shown, a tile's picture) and `lists.js` (the arrow keys, what
scrolls). Its own rules are `css/picker.js`, which aren't in the menu's. No page of the menu may come with it (`tools/menu-picker.test.mjs`). To look
  at: `preview/picker.html`, with `?theme=dark`, `color=mint`, `lang=de`, `dir=rtl` or `own`. Its check in a browser is `page-picker.js`.

## Styles, texts, checks

- **Styles:** in `css/<page>.js`, each selector begins with `&` (the menu's own part). No color, type size, corner or time: they are values
  of `css/look.js` (`var(--ink)`), and a new one goes there. `margin-inline-start`, not `margin-left`. A smaller window is
  `@container menu (width < 900px)`, a narrow one `(width < 700px)`.
- **Light or dark, and one of five accent colors** (Settings, Accent color), in `css/look.js`. What is read and pressed is a neutral gray, and
  where companions stand (the big picture, the plates of small ones) is sky: `SAME`, for light and for dark, whichever color is chosen.
  `ACCENTS` has the few values that are the color's own: what is set, chosen or lit is filled with `--set`, what stands on it is `--set-ink`,
  and `--ring` is round a chosen picture. Nothing else takes the color.
  A new value goes into both lists of `SAME` and into `FORCED`; what stands on another ground than before goes into `READ` or `SEEN` in
  `tools/menu-css.test.mjs`, which measures all ten (`COLORS`). A new color is one more line in `ACCENTS`, its name in `LOOK` in
  `ui/theme.js` and in `texts/settings.js`.
- **It's drawn from whole pixels, two of the screen's wide:** no round corner, and nothing but the quiet lines between rows is thinner. What has a ground of its
  own (a button, a field, a tile, a note) is a plate, its corners taken off in two steps. Its class is in `PLATES` in `css/look.js`, and its
  page says only the colors: `--fill` (the ground), `--frame` (its outermost pixels: `var(--ring)` for what is chosen), `--under` (a button's
  lower edge), never `background`, which would cover the corners. A switch and a box to check are in `SMALL`: `--fill`, `--line`, `--middle`.
  What goes down while it's pressed is in `PRESSED`. The ring of the keyboard lies outside a plate, or in it where there is no room; a
  `clip-path` would cut it, so only pictures have one.
- **Icons** are maps of 8 × 8 pixels in `icons.js` (6 × 6 for the small ones) and stand at 16 or 12 pixels, or twice that. While this menu is
  open the parts it shares with others draw them, too (`drawIcons` in `ui/dom.js`).
- **The clouds** (`--clouds`, in `--cloud`) are only behind the big picture: the place draws them until the picture lives, then the
  picture does, in the same places (`maker/scene.css`), and not under a move that brings a sky. The picture's frame is a page of its own: it gets
  the colors named in `TOKENS` in `picture.js`, again whenever they are other ones. The name on it is as large as fits: `page.js` gives the number of
  its letters (`--long`), and `--halo` keeps it readable over whatever plays; `--halo-plate` does the same for the signs on a move’s small picture.
- **Texts:** in `texts/<page>.js`, each key begins with the page's name (`'looks.none'`), and `t('looks.none')` gives it. A sentence that
  `ui/strings.js` or another page has already is used from there. `tools/menu-css.test.mjs` holds all of that and the styles.
- **Checks:** what can be tried without a browser gets a test in `tools/` (`menu-side.test.mjs` reads trees as plain objects,
  `menu-changes.test.mjs` has the real runtime). The rest goes into `tools/webkit/page-<page>.js`; its first line has the number of checks.
  `node tools/check-menu.mjs page-looks` runs one, and without a name all of them, including `steps`, `work`, `lost`, `colors`,
  `made`, `drawing`, `skins`, `apps` and `texts`. The last looks at every text of the app's window in every language. A text on a new page,
  or in a new state of one, needs a visit there (`tools/webkit/window-texts.js`). In a window (`openFresh`) `me.click(key)` clicks where the
  button is seen. In a ShadowRoot, with nothing but a runtime, it's pressed by `node tools/livecheck.mjs 20000 contract`.

**On every page:** what was pressed is the same element afterwards; focus, caret and height stay. Everything works with the keyboard, a row
of choices is one stop for the Tab key (`beside`), and everything that can be pressed has a name. With nobody on the screen there is
still a page. It fits at 1040 × 752, 760 × 532, 699 and 360 wide, light and dark, with texts a third longer and from right to left. In the
windows that 200 and 400 percent zoom leave, what stops the companions can still be reached (`page-small.js`).
