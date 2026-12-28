# The settings menu, new

`mountSettings(options)` in `menu.js` mounts it into a host's root or ShadowRoot; the preview shows it, and with `?menu=old` in its address
the one before. At the left the side
bar, beside it one page at a time. The frame is `menu.js`, `side.js` and `page.js`. **A page is one function that says what is there now;
it never touches the document and keeps nothing.** After every change the whole menu is asked again and only what differs is drawn.

## Which menu a host shows

A host says it once, in the line that imports the menu, and that is the one word to change:

```js
import { mountSettings } from '../ui/menu-new.js';      // or menu-old.js: the menu there was before, ui/panel.js
```
Only that menu's files come with it, so only they are loaded, or are in a build. The host hands over what either of them wants, in one
object: each leaves alone what only the other one uses. What somebody has saved counts in both; `isNew`, from the same file, is for what
the host itself draws around the menu. The preview and the pages for checks choose by their address instead (`preview/menu-here.js`).

## Where your page is

| Page | Function | Styles | Texts | Its check in a browser |
|---|---|---|---|---|
| Everyone | `pages/everyone.js` | `css/everyone.js` | `texts/everyone.js` | `new-everyone.js` |
| A companion: the head, the tabs | `pages/one.js` | `css/one.js` | `texts/one.js` | |
| … Looks | `pages/looks.js` | `css/looks.js` | `texts/looks.js` | `new-looks.js` |
| … Moves, and Activity beside the tabs | `pages/moves.js` (`moves`, `activity`) | `css/moves.js` | `texts/moves.js` | `new-moves.js` |
| Add companions, and how many are new | `pages/add.js` (`add`, `fresh`) | `css/add.js` | `texts/add.js` | `new-add.js` |
| Make your own, with its steps | `pages/make.js` | `css/make.js` | `texts/make.js` | `new-make.js` |
| Settings | `pages/settings.js` | `css/settings.js` | `texts/settings.js` | `new-settings.js` |
| Who opens the menu when clicked | `pages/clicks.js` | `css/clicks.js` | `texts/clicks.js` | `new-clicks.js` |

All of them are joined already: fill yours, touch no list. More files for a page go beside it (`pages/<page>-….js`). `css/looks.js`,
`moves.js`, `add.js`, `make.js` and `clicks.js` have their rules already; use the class names and the nesting they expect.

A page is `(place, does) => page(place, does, { … }, content)`. The two tabs are only their content: `looks(place, does)` gives a tree or
a list of trees, `one.js` puts it under the head. **`tools/webkit/example-page.js` is a whole page in 40 lines** that does each of the
things below once; `tools/webkit/new-frame.js` opens it and presses everything on it. Read it beside this.

**The tab Looks** is a list of kinds (Skin, Hat, Clothes, …) with what is worn now under each name, and beside it the one that is open:
`kindsOf` in `pages/looks.js` has them all, `figures` and `group` in `pages/looks-figures.js` draw what stands in one. A new kind is one more
in `kindsOf`: `{ key, title, now, all, open }`. Which one is open is `place.looks`, part of where somebody is: whoever leads to a companion's
page can say it (`does.companion(id, 'hat')`, `does.go('one', { id, looks: 'size' })`), Back brings it again, and an Undo opens the kind it
has changed something of (`kindOf`). Where there is no room beside it (`does.isWide()`) the list lies above, as a row that wraps. A check
that presses something on this tab opens its kind first, as somebody would: `kind:hat`, then `hat:crown`.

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

The older parts take what they need from around them in one object, `ctx`. Most of it is here: `rerender: does.redraw`, `say: does.say`,
`hold: does.hold` (something is being dragged), `focus: does.lost` (the control in use goes, who has the focus then), `goTo: does.goTo`,
`room: does.room()`, `setCompanion: partial => does.set(id, partial, '…')`. A button of theirs that offers Undo (`ctx.undo`) isn't needed any
more: `() => null`. What they remember while the page is open (`{ open, at }`) is an object from `place.still('recolor', () => ({ … }))`.

`parts.js` has the parts: `icon`, `sw` (switch), `check`, `btn`, `link`, `value` (a button with its menu), `more` (three dots), `group`,
`line`, `way` (a row that leads to a page), `fold`, `slider`, `beside` (choices beside each other), `search`, `nobody` (when it finds
nobody), `note`, `sign`, `done`. `pics.js` has `pic(me, {…})`, a small picture of it as it was chosen, not as it looks for a moment; where many stand together use one of the sizes in `EVEN`, so that a small companion is small.
`moves(canvas, me)` lets one hop about while the pointer is on it, `stop(canvas)` ends that.

Groups that stand one under the other in the page have their space between them. Two columns are
`h('div', { class: 'columns' }, h('div', { key: 'a' }, group(…), group(…)), h('div', { key: 'b' }, group(…)))`; a narrow window makes one of
them. A page with other spaces says so in its own css, under the class it gives as `kind`.

Of the older parts these are used as they are: `ui/content.js` (every name of a companion, skin, hat or move), `ui/search.js`, `ui/size.js`.

## The page itself (`page.js`)

`page(place, does, { title, tip, small, signs, right, picture, notes, tabs, above, kind, body, label }, …content)`; what each is stands
over the function. Back, the notices and, while everyone is hidden, "Show everyone" come by themselves.

## What is so now

Ask when you draw, and keep nothing:
- `does.runtime`: `inspect.all[id]` (all companions, `me.design`), `getCompanion(id)` (what was chosen for it), `getOptions()`.
- `does.onScreen()`: who is there, also one that has stopped; `does.around.onScreen(me)` says `{ on, waits, text }`.
- A switch of a companion shows `can(asChosen(me), id)` (`engine/catalog.js`, `engine/settings.js`) and stillness
  `keepsStill(asChosen(me))`: what was chosen, not what a page wants of it for a moment.
- `place`: `page`, `id`, `tab`, `looks`, `step`, `kind`, `query` (`place.js`). `place.isOpen(key)`: whether that fold is open.
- `place.still(key, make)`: `make()` once, and the same until the page is left (Back brings it again with the page). **Every order that something on the page can change needs
  it** (those on the screen first, new ones first): whoever is switched on stays under the pointer.
- `place.here(key, make)`: for this visit only. Its `end()` clears timers or listeners when the page or the menu goes. Back begins it anew.
- `does.known`: `isNew(id)`, `isUsed(id)` (was ever on the screen), from `known.js`, which keeps both lists (What is saved, below).
- `does.look`: how the menu looks (`LOOK` in `ui/theme.js`: `color`, `density`, `moves`, `dots`).
- `does.has`: what this host has, see below.

## What is saved, and when

**Whoever only looks around leaves nothing behind:** opening the menu, going through its pages, searching and trying on save nothing, because
a website promises its visitors that. What somebody chooses is saved at once, by the runtime. The menu itself keeps, through
`runtime.setPreference`: `panel.theme`, `panel.color`, `panel.density`, `panel.moves` and `panel.dots` (how it looks, each when it's chosen), `panel.known`
(the companions that aren't new any more) and `panel.used` (those that were ever on the screen).

Those last two are lists nobody asked for, so they are written along with the first change that Undo knows, as they are by then, and follow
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
| `does.setRow(() => row, on)` | a switch in one of the host's rows, see below |
| `does.change(what, { read, write, canBe }, () => …)` | anything else that can be read and written. `read()` has to say what is so at that moment |
| `does.did({ name, back, again, untouched })` | something that is done by now and has its own way back (`history.js`). `of: 'bit skin'` says what of whom it is, so that Undo can open it. When `back` or `again` can't do it they answer `false` or `{ refused }`: that step stays and is asked again, and never bars the way to the others, so nobody has to know beforehand whether it will work. **Leave `again` out where something of a person's was taken away:** Redo never deletes. Brought back, that step is over, and Redo takes what was undone before it |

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
is tried on. `scene` is `'line'` (Everyone), `'close'` (Looks) or `'wide'` (Moves); `pick: true` lets a click on one lead to its page.
`null` keeps the place empty; without `picture` the page has none. It's one picture for all pages and is never moved in the document: a
page leaves it a place and asks nothing of it.

- **Trying on:** `does.tryOn({ id, skin }, control)`, `{ id, outfit: { head } }`, `{ id, parachute: { color } }` while the pointer or the focus
  is on a choice (`onpointerenter`, `onfocusin`), `does.tryOn(null)` when it leaves (`onpointerleave`, `onfocusout`). Nothing is saved, and
  the short waits are in there. When the control isn't in the menu any more, or the menu is closed, it's over by itself.
- **Playing:** `does.play(id, key, { with }, design)` with a key of `runtime.showMe.list(id)`; a second time ends it. `design`: another one that
  companion has in the picture for as long as it plays (one of a person's own animations, whether it's chosen or not). It resolves to
  `{ played, reason, inPicture }`. `does.isPlaying(id, key)` is for the button's sign. Where the picture doesn't live (`does.has.picture`) or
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
  over them, and the way to a new one; `null` for a companion that can have none.
- `around.icons` (`ui/app-icons.js`): one made of an app's icon.

**All of it in one list** ("Yours"): `around.mine.theirs(maker)` gives `{ rows, lines }`, and `ownSkins.theirs()` and `ownMoves.theirs()` a list of
those, one for each companion. A row is the same for all three kinds, its fields are described over `theirs` in `ui/skins-menu.js`; what can't be
done with one isn't in its `does`. `begins(id)` of those two is the way to a new one for that companion: `{ full, make(key) }`, `full` why there is
no room, or `null` for one that can have none. `around.mine.files(maker)` is what there is to say and to ask about files, and
`around.mine.deleted(maker, size)` what was deleted lately, as plain data as well.

What both skins and animations need is there once: `ui/taken-away.js` (Delete, "Discard changes" and their Undo, and what couldn't be brought
back) and `ui/own-name.js` (another name, and saving one as a file). `ui/menu/naming.js` is the field in which a name is typed where it stands.
Known limit: what is typed there is gone when in that very moment another window gives the same thing another name, or it becomes one from a newer
version, which can't be renamed here.

An editor lies over the side bar and the page, which stay as they are behind it. Its place, its way back and the focus afterwards are the
frame's; pass the key (`data-focus`) of the button that opened it. Never put it in a page. It brings its own styles, and no rule of the
menu reaches it.

## What a host has (`has.js`)

Ask `does.has.<what>` before you show something that would lead nowhere, and never ask for a host by its name.

| | App | Website's sheet | Try it | Preview |
|---|---|---|---|---|
| `make`, `editor` | yes | no | yes | yes |
| `copy`, `skins`, `animations` | yes | no | no | yes |
| `apps` | yes | no | no | no |
| `hide`, `opens`, `computer` | yes | no | no | made up |
| `picture` (it lives) | with `scene` | with `scene` | with `scene` | with `scene` |
| `snow` | yes | if it brings the weather | once it has snowed | yes |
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
`hostRows(does, does.host.settings.walk)` (`host-rows.js`) draws them, and gives nothing where a host has none.

| Row | |
|---|---|
| `{ key, label, on, set(on) }` | a switch. `rows()`: more of them under it, while it's on |
| `{ key, label, text, go() }` | a button. What `go()` gives or resolves to, if it's a text, stands under the name until the page is left; until it's there the button does nothing more, and under the name stands `meanwhile`, if there is one |
| `{ key, label, says, rows() }` | a line that says how things stand, and opens. The switches in it are check marks |
| `{ key, element }` | an element the host made and draws (`kept`) |

Each but the last can have `hint` (a few words under it), `off` (locked, and why) and `icon` (the name of one in `icons.js`, or an element
the host made: an app's own picture). `versionRow({ version, look })` gives the row with the version and "Check for updates"; `look()`
resolves to `'newest'` (there is no newer one), `'newer'` (there is one) or anything else (it couldn't find out). Where the code is
("Source code") stands at the end of About by itself, for every host; `openSource()` is for one whose page can't open another.
Every row has `data-section: key`, and the groups have `app`, `system`, `places` and `about`: `openApp(key)` leads there, opens it if it
opens, and gives it the focus. A switch of theirs is `does.setRow(() => <that row, asked for again>, on)`: a row is only what was so when it was asked for.
`opens` is `{ of(id), set(id, on), all(on), saved(), restore(saved) }`, which `pages/clicks.js` uses: `saved()` is all of it as plain data,
and the same whenever the same is set, or Undo takes it for a newer choice. That is also what was chosen for a companion that is deleted for
the moment. With `restore(saved, id)` only that companion's choice changed, so a host that saves each one separately writes just that one.
`all` and `restore` are done as a whole or not at all. They may give a promise of `false` once the host has put back what was.

## The grid by itself (`picker.js`)

`mountPicker` is the small pictures of Add companions and nothing else of the menu, for a host with little room, a sheet on a phone for example:

```js
import { mountPicker } from '../ui/menu/picker.js';
const picker = mountPicker({ root, runtime, look: { theme: 'light', color: 'mint' }, chosen: () => here, pick(id, on) { here = on ? [...here, id].slice(-5) : here.filter(one => one !== id); } });
picker.refresh();      // chosen() says something else now
picker.destroy();
```
- **The host knows who is there.** A press only asks: `pick(id, on)`, which may be a promise. What is seen is what `chosen()` says afterwards, so one
  can send another one home, and a press that changes nothing leaves all of it as it was. Who was sent home the grid doesn't say in words.
- **`root`** (an element or a ShadowRoot) needs a height of its own; the grid fills it and scrolls in it. The title, the way to close it and the place it
  stands in are the host's. `themeRoot` gets the same look, so what is around it can have the same ground: `var(--sheet)`.
- **`look`** is read at every drawing. What it doesn't say is as it was chosen in the menu. `nonce` as for the menu.
- To choose from are those whose designs the runtime has. A host that brings them only when they're needed brings them first.
- Four stand beside each other from 320 to 430 wide, more in a wider root, each at least 72 x 72 to press. Everybody is drawn at one scale
  (`EVEN.pick` in `pics.js`). A name keeps its words whole; a word of ten letters or more has a place in its middle to part
  with a hyphen, for narrow tiles and wide letters.
- One's own stand first, under "Yours". New, Never used and Used before aren't there, and nothing is saved.
- Escape ends its search and goes no further. While no search is open it's the host's, for closing what the grid stands in.

What it has in common with the page is there once: `everybody.js` (the kinds, who is shown, a tile's picture) and `lists.js` (the arrow keys, what
scrolls). Its own rules are `css/picker.js`, which aren't in the menu's. No page of the menu may come with it (`tools/menu-picker.test.mjs`). To look
at: `preview/picker.html`, with `?theme=dark`, `color=mint`, `lang=de`, `dir=rtl` or `own`. Its check in a browser is `new-picker.js`.

## Styles, texts, checks

- **Styles:** in `css/<page>.js`, each selector begins with `&` (the menu's own part). No color, type size, corner or time: they are values
  of `css/look.js` (`var(--ink)`), and a new one goes there. `margin-inline-start`, not `margin-left`. A smaller window is
  `@container menu (width < 900px)`, a narrow one `(width < 700px)`.
- **Five colors, each light and dark** (Settings, Color): ten lists in `COLORS` in `css/look.js`, all with the same names and every value written
  out. A new value goes into all ten and into `FORCED`; what stands on another ground than before goes into `READ` or `SEEN` in
  `tools/menu-css.test.mjs`, which measures all ten. A new color is two more lists, its name in `LOOK` in `ui/theme.js` and in
  `texts/settings.js`. What is set, chosen or lit is filled with `--set`, and what stands on it is `--set-ink`.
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
  `menu-changes.test.mjs` has the real runtime). The rest goes into `tools/webkit/new-<page>.js`; its first line has the number of checks.
  `node tools/check-menu.mjs new-looks` runs one, and without a name all of them, with those that check what both menus have (`colors`,
  `made`, `drawing`, `skins`, `apps`) and `texts`, which wants to see every text of the app's window in every language: a text on a new page,
  or in a new state of one, needs a visit there (`tools/webkit/window-texts.js`). `--menu old` checks the menu before; `made`, `drawing`, `skins` and `apps` go through all that can
  become of what somebody made, so run them on both after a change to it. In a window (`openFresh`) `me.click(key)` clicks where the
  button is seen. In a ShadowRoot, with nothing but a runtime, it's pressed by `node tools/livecheck.mjs 20000 contract`.

**On every page:** what was pressed is the same element afterwards; focus, caret and height stay. Everything works with the keyboard, a row
of choices is one stop for the Tab key (`beside`), and everything that can be pressed has a name. With nobody on the screen there is
still a page. It fits at 1040 × 752, 760 × 532, 699 and 360 wide, light and dark, with texts a third longer and from right to left.
