# Shared runtime

The preview is a host of this runtime. There is no build step or dependency. Serve the
repository over HTTP and import the ES modules; fetching design JSON does not work from
`file://`. The website embed (`web/`) is another host; desktop hosts come next.

```js
import { createRuntime } from './runtime/index.js';
import { createBrowserInput } from './runtime/input.js';
import { loadDesigns } from './engine/designs.js';
import { mountSettings } from './ui/menu.js';

const runtime = await createRuntime({
  canvas,
  designs: await loadDesigns(['duck', 'clippy']),
  world,
  input: createBrowserInput({ target: surface }),
  storage, // optional; synchronous get/set or getItem/setItem, string keys and values (unsaved: "Persistence and lifetime")
  languages: { preferred: () => navigator.languages, load: code => fetchTable(code) }, // optional (Languages, below)
  options: { companions: ['duck'], size: 5, activity: 'calm', gatherings: 'rarely',
    looks: { duck: { skin: 'gold' } } },
});
const off = runtime.on('hitRegions', regions => host.setHitRegions(regions));
runtime.start();
const panel = mountSettings({ root: settingsRoot, runtime }); // also accepts a ShadowRoot
panel.hide(); panel.show();
// Later:
await runtime.destroy(); // also unmounts panels; off() and panel.destroy() are available separately
```

A host that brings companions only when they're needed (the website: each one's file loads when it
goes on screen) passes the ones it has now as `designs`, plus `catalog` (everyone it can bring:
`[{ id, name, group }]`, in menu order, and `about` if it has it: else it comes with the design)
and `load(ids, { moves })`, which resolves to `{ id: design }`. With `moves`, the abilities those
designs use must be registered by then (`registerAbilities` in `engine/abilities.js`) or importable
by URL; without it, only the designs are wanted (for portraits, looks, descriptions and settings).
When `load` rejects for several, the runtime asks for each on its own, so one that can't be had costs
only itself; a host does the same for the ones it brings to the start with `loadApart`
(`engine/load-apart.js`).
An optional `waitForStart(promise)` lets a host bound startup waits for designs, language and paint.
It returns the result of the promise or rejects to cancel startup and release the runtime.
`await runtime.ready(ids, { moves })` makes sure they are here (`moves` defaults to true; one load
per companion at a time), and `runtime.isReady(id, { moves })` says whether they are.
`mountSettings` lists the companions whose designs are here, so such a host readies every design
before it mounts the menu; a companion's page in the menu loads its moves before it shows its
switches. Without `catalog` and `load`, `designs` is everyone and nothing of this applies.

**Fights a host brings later.** Duels and evil spells (`engine/fights.js`) are here from the start. A host for which
that is a lot to load for something this rare passes `fights`, a function that returns a promise of that module; the
website's build puts one in the place of `runtime/fights-source.js`, which is what the runtime uses without the option.
The runtime calls it when a duel or an evil spell is due and somebody is there for it, for a Show me of one, or for a
host's `startDuel` or `turnEvil`, and only once while it loads. Nobody waits for it but that Show me or command: the
companions go on, and the duel begins once it's here. When it can't be had (it rejects, or brings nothing), the console
gets one warning, there are no duels, that Show me answers `failed`, and it's asked for again after ten minutes at the
earliest, or for the next Show me or command. `runtime/fights.js` is where the runtime has them. Who duels can be asked at
any time (`duelOn` in `engine/duel.js`); an ability asks there and never imports `engine/fights.js`.

**Who wins a duel** is settled in one place, `engine/who-wins.js`: every chance, and the order in
which things come. The rule stands there in ten lines. In short:

- Against somebody who isn't one a god is beaten only by a big attack that hits. An ordinary blow never takes its last
  hit, and when the time is up it still has the last exchange. Another god is even with it, and so is Clawd (`godmode`).
- Everything is settled at the bow, each thing by a draw of its own: whether somebody comes to help (0%, 15%, 35%, 60% or 85%
  after zero, one, two, three or at least four wins of the gods in a row) and whether the god ends it with its big attack
  (one time in two, and never when its last win was by that) or with a blow.
- Two who have an attack of their own (Bit and Byte, Frankenstein's Monster and Zeus: `with` in a design's `fight`) do that one time in two when both are there and have room for
  it, whatever the count. What becomes of it follows from the god: it hits every other time; else the god dodges it, blocks it or sends it back. Those three can't be
  seen yet: the attack isn't begun then, and the god ends it.
- It comes to the last exchange at the blow that would decide it, or with the time up. The nearest free friend (`engine/friends.js`) with a way
  behind the god comes then, from three wins on also somebody who is watching. It saves the other one from that
  blow, strikes the god from behind, and helps its friend up at the end. It has a run of its own: when it leaves, the god ends it all the same.
- Only an impact the attack itself reports (`strike`) beats a god. One that ends without it, because the friend leaves, say, or the window goes, hasn't hit.
- A god whose big attack has no room, or isn't to be had with less flashing, ends it with a blow.
- The result counts from the blow or the attack that strikes (`commit` in `engine/fights.js`, which writes the count, too). When one of
  the two leaves before that, or the mode changes, nobody has won and the count stays. After it, it stands. When another god has come for a big
  attack together and leaves before it strikes, the god ends it with a blow.
- The last exchange is in a file that loads by itself (`engine/fight-help.js`). When it can't be had, an ordinary blow of the god ends it, and with the time up
  nobody has won.
- An arrow that has made peace goes before all of this, and then Ares, who comes between Aphrodite and the last blow when he can
  reach her, even against a god. She wins then, and that isn't counted.
- Two who aren't gods are even, but for those who could stand up to one (Clawd, Medusa, Cthulhu, the player skins): they beat the others three times
  in four (`ODDS.strong`; at 0.5 nothing would be settled for them).

Ares and Aphrodite, Apollo and Artemis, and Cupid and Aphrodite never begin a fight with each other, nor does one of them go for the
other as an evil one (`mayBegin` in `engine/duel.js`, which is there before the fights are). Whoever asks for such a duel gets it. A Show me of a whole duel follows the rule, but it isn't counted and nobody
comes by chance. A big attack shown by itself always hits. With help, too, the winner and the loser do what somebody drew
for how they win and lose.

Whoever leaves a duel for something else, by itself or in somebody's hand, keeps no light of a blow from that moment on
(`untilItGoes` in `engine/fights.js`). Where a person has put somebody it stays: whatever in a fight gives back a place it
remembers asks `putSince` (`engine/core.js`) as it does so, however long ago the one it is about has left.

Whoever a big attack is aimed at has up to half a second to end what it is doing (a hop, a trip) and be on its feet.
One that needs longer is left out. When nobody needs any, the attack begins in the same frame.

Two gods with a big attack each (Clawd counts as one) fight as equals. Once either is about to lose or finish it,
or time is up, the fighter with more hits left wins. Ties go to whoever landed the last blow, then to the first
fighter. The winner uses its big attack on the other. Three times in ten the other tries its own first
(`engine/gods-finish.js`): the winner gets out of its way at the last moment, it comes down on the empty place, and then
comes the winner's. That takes an attack that can miss (`clear` beside its `ultra`: `engine/abilities/miss.js`) and a place to
go. Whoever is struck is knocked out for a moment and is helped up. Only an evil one pops. Nobody watching is struck.

Known limits of a duel:

- Two screens that end a god's fight at the same moment count one of the two wins.
- Two on a surface too narrow for both (about 80 to 120 pixels at size 5) can stand over each other without attacking. A duel
  without a favored fighter can end in a draw after about 22 seconds there.
- Two that shoot, on a short window with another short one right below it: when one goes down there, they can stand above each other
  without a shot. Without a favored fighter it's a draw.
- A line that gets another ID and now begins past a fighter's feet: there is nothing under it any more, it falls, and the duel is over.
- A few attacks (the ghost's swoop, the bat's, the sheep's, Dino's stomp) leave their fighter right at the side of the screen
  for a moment. On a website where companions ride along with the page the duel can end there.
- Hades' three helpers share one row in the table of times (`engine/fight-times.js`): whoever dodges the shades or Charon is
  sometimes late, and the blow lands.
- Poseidon's kraken and his sharks take the other under water, out of sight for 0.7 to 0.9 seconds. When the kraken or the
  whirlpool is cut short (Poseidon is picked up, say), the other comes down on the floor, not on its window.

**Parties and games a host brings later.** The same goes for what companions play together (`engine/together.js`: parties, all
their dancing, file basketball), with the option `together` and `runtime/together-source.js`, `runtime/together.js` and
`engine/party.js` (`partyOn`). The runtime asks for it when a party or a game is due and somebody is free for it, for a
Show me of a dance, a party or file basketball, for a host's `startParty`, and for `runtime.commands.bringTogether()`, a promise
of the module for a host's own dances (or of `null` when it can't be had). One companion alone never has it brought by itself,
and its time until the next party doesn't count while it isn't here. What is due stays due until then: whoever is free at that
moment begins, and nobody is taken from anything before. `runtime/later.js` is what this, the fights and the website's sky
windows and bugs have in common.

**Show me's a host brings later.** The same goes for what plays one (`runtime/showme-play.js`: the places, the trips, the moves,
a visitor's leaving), with the option `showMe`, `runtime/showme-source.js` and `runtime/showme.js`, which keeps what can be asked
at any time: `list`, `partners`, `partner`, and who is in one. The runtime asks for it with the first `play` or `run`, and that
one begins once it's here; `runtime.showMe.bring()` asks for it ahead. All that one Show me needs and isn't here yet (this, a
companion's file and its partner's, the fights, what they play together, the sky windows, the bugs) is asked for side by
side, each as soon as it's known to be needed.

A command that had to wait (`startParty`, `startDuel`, `turnEvil`) begins only if all it's for are still on screen and weren't
picked up, didn't fall asleep and weren't asked for something else meanwhile.

**Animations a person drew** (`"plays"` in a design) need `engine/plays.js`, which the engine doesn't load itself
(`engine/plays-here.js`). A host whose designs can have some makes them moves with `withPlays(design)` from that file, as
`runtime/made.js` and the editor's preview (`maker/stage-show.js`) do. Import it at the start of the page: a companion can get
its first animation at any time. A design with animations in a page without it is an error when it's added, and says so.

**Colors a person chose, and clothes, brought later.** What a choice of colors does (`paint` in `setCompanion`) is in
`engine/paint.js`, and the clothes (`outfit.body`) are in `engine/clothes.js`, which are here from the start as well. The
website's script has a stand-in for each (`web/paint-later.js`, `web/clothes-later.js`), and a function in the place of
`runtime/paint-source.js` (the option `paint`) that loads the real ones and hands them to the stand-ins. The runtime
(`runtime/paint.js`) calls it, once while it loads, before a companion is made whose saved settings hold a choice, or for
which the page chose clothes (`looks`), and when one gets a choice while it runs. Nobody is seen in other colors or without
clothes first: the one with a saved choice isn't there before the code is (`ready` waits, too), and the other stays as it
looks until then, though its choice is saved at once and `getCompanion` has it. Then there is a `companion` change. When it
can't be had, the console gets one warning and the companion is in its skin as its design has it, without clothes; the
choice stays saved, and it's asked for again with the next companion that comes with a choice, or gets one.

`canvas` belongs to the host. The runtime sizes its backing store to the world's viewport
and device scale, draws the companions, and clears it on destruction. Keep the canvas
transparent and arrange pointer acceptance in the host. `createBrowserInput` defaults to
coordinates relative to its target; pass `toPoint(event)` when the target and canvas have
different origins. The preview listens on its scene, so empty areas still reach the windows.

## Controls and events

- `start()` / `resume()` attach input and world subscriptions and run drawing and actions.
- `stop()` / `pause()` freeze drawing, action time and delayed effects, and detach input and
  world subscriptions. Resuming preserves the action and excludes elapsed paused time.
- `await destroy()` cancels runs, lets their cleanup finish, clears props/effects and drawing,
  releases subscriptions, emits `destroy`, and releases the single-runtime guard. The host
  removes its own UI/listeners in response to `destroy`. The supplied canvas stays in the DOM.
- `setOptions({ size, alive, activity, reducedMotion, gatherings, events, companions, language, weather })` changes any supplied fields.
  A host can set `reducedMotion` at creation or later. It makes a companion use Still while neither it nor the screen has
  an activity choice. The runtime keeps the host's motion preference out of saved settings. `activity: null` takes the choice back, so
  that nobody has made one; `getOptions()` has `activityChosen` for whether there is one.
  `alive: false` stops autonomous behavior while leaving drawing and explicit host actions active.
  Changing Alive in either direction lets a drag, screen transfer or Show me finish too.
  `activity` is the screen's level (`engine/activity.js`): what concerns the whole screen (fights,
  parties and games, and the get-togethers abilities start) follows it, and so does every companion
  without a behavior level of its own (`setCompanion`). Parties and games are decided on one clock
  for the whole screen (about every 6 to 10 minutes at normal), then a host or players are picked
  among those whose switches allow it. `gatherings` (`often`, `normal`, `sometimes`, `rarely`,
  `never`) makes that clock and the abilities' get-togethers that much rarer or more frequent (`never`: none on
  their own). A host that gives it when it creates the runtime keeps it: what is chosen later holds until the end and isn't
  saved. Otherwise it's saved, as `together`.
  On a screen with a mode (below) neither `activity` nor a saved `together` counts, whatever is saved: they are kept, and nothing else.
  `events` is what is switched for everyone at once: `{ parties, fights, bugs, evil }` (`EVENTS` in `engine/catalog.js` has the
  actions each one is), each `true` or `false`, and only those somebody switched. It's saved like `activity`, as JSON, and
  is replaced as a whole: `{}` is nobody switched any. Anything else in it is ignored. For one companion this counts (`can`):

  | | its own switch off | nobody touched its own switch | its own switch on |
  |---|---|---|---|
  | the event `false` | no | no | no |
  | the event missing | no | as its design or the action has it | yes |
  | the event `true` | no | yes | yes |

  Whoever can't do it at all doesn't, and no own switch is changed by any of this. A menu's one switch for everyone shows on
  when somebody on the screen does it (for parties: throws them, `party.host`). Pressed off it's `false`. Pressed on the value goes away,
  and only if then still nobody on the screen would do it, it's `true`. So with Clawd there only he and Spotify throw parties
  then, and without either of them anybody does from then on, also when one of the two comes back; the same goes for turning evil. Where
  everybody on the screen has it switched off for itself, `true` changes nothing: such a menu locks its switch.
  A duel, a party or an evil spell that is under way when its event is switched off goes on to its end, as with a companion's own switch.
  `size` is the shared pixel scale (2–8). A companion's own size is a whole step from −2 to 2.
  Both also take strings as the numbers are written by the app. Anything else gives the default
  (5 in the runtime, 3 for the desktop's saved size, 0 for a companion). A size between
  the whole ones (the menu has 2.5 and 3.5 on a screen with two pixels to a point) is drawn in whole pixels of
  the screen: on one with a single pixel to a point that is the next whole size.
  `language` is `'auto'` or a language's code (Languages, below), saved like `activity`; so is `weather` (Weather, below).
  At creation, optional `pixelScale` (default 1) is the host's canvas pixels per size step: the
  drawing scale is `size × pixelScale` rounded to whole canvas pixels (a per-companion step too), and
  `getOptions().size` stays the person's choice. A host whose canvas pixels are device pixels on
  a 125 % screen passes 1.25, so every art pixel covers the same whole number of device pixels.
  At creation, optional `initialSpots: { id: { surfaceId, at: 0.5, rest: 'sit' } }` chooses
  opening surfaces (`at` is a fraction of the surface width); absent surfaces use the floor.
  `surfaceId` can also be a list, best first: the first surface the world has is used. A host can
  add `checkInitialSpots: true` to check room, visibility, width and occupancy first (the next in
  the list when one fails), keep `at` inside the spot's ends, and skip the opening hop. Unusable
  choices then use `startOn`, which leaves the others' opening surfaces free while they arrive.
  Newcomers (at creation and when put on screen later) appear on the floor; with the option
  `startOn: 'surfaces'` they appear on one of the world's surfaces instead, chosen like any trip
  (where they fit and show, away from the others), and on the floor only when there is none.
- With the option `place(me, why)`, the host places companions itself wherever the runtime would
  move them on its own: a newcomer (`'new'`: instead of the floor or `startOn`, with no puff and no
  hop), one whose spot went away, stopped showing it or leaving it room, or is floor it may not stay
  on (`'lost'`: instead of falling or moving on), and one the visitor lets go of (`'dropped'`:
  instead of the fall). While Alive is off, also one of two that stand over each other (`'over'`:
  without Alive nobody steps aside by itself; false leaves it there). For `'lost'`, a third argument
  gives the previous spot, even if the runtime already cleared its anchor, so a host can treat page
  spots and the floor differently.
  It gets the engine companion and returns true when it took care of it (put
  it on a spot with `arrive()` from `engine/travel.js`, or started a run of its own); false leaves
  it to the runtime. After `'new'` the runtime starts the companion's usual life unless the host
  started a run of its own. `chooseSpot(me, { near: { x, y } })` (`engine/acts.js`) finds the free spot
  closest to a point. The website's Still uses this (`web/still.js`); without it nothing changes.
- Companions keep clear of each other by themselves (`engine/apart.js`): a trip or a walk ends where
  there is room for all of one beside the others, as long as there is such a place, and of two that
  rest drawn over each other for longer than a moment one steps aside along what it is on. Not one
  that sleeps, plays with others, is at Still or in a Show me, nor for a minute one that the visitor
  put there; and where there is no room, both stay. `node tools/apart.mjs` measures how often and how
  long they stand over each other.
- With `ride: true`, an occupied surface marked `riding: true` stays attached while clipped by
  scrolling. The runtime ends a walk or flight on its destination and waits there until the spot
  returns; sitting, standing and lounging keep their rest, sleepers wake. It also waits when only
  the top of the viewport takes the body's room. Waiting companions aren't free or available to
  games. A riding surface that is also `covered: true` (something on top of it, like a dialog)
  keeps its companion out of sight (alpha 0) until it shows again. The website supplies these
  surfaces only for occupied spots, tracking their elements outside the visible discovery band;
  they aren't offered as new destinations. Without `ride`
  the runtime keeps its usual following behavior.
- `setCompanion(id, settings)` applies and saves settings. Outfit and parachute fields merge;
  a supplied `does` object replaces the overrides (`does: {}` restores action defaults). So does `plays`: which animations
  somebody made it walks, flies, sleeps and fights a bug with (Skins and animations somebody made, below).
  A saved `basketball.throw`, `basketball.catch`, `nap` or `dance.wave` (any of the ready dances) in `does` (switches once) is kept as it
  is and changes nothing.
  Each attack of one that has several is a switch in `does`, too, `attack.<style>.<move>` (`attack.hoplite.thrust`), on unless it's
  `false`: `attackMoves(design)` in `engine/catalog.js` lists them, with their names, once the companion's moves are here. Off, it's never
  taken for a bug, nor in a duel (the plain blows everybody has stay). With all of them off all count. One that was switched off is also kept while the moves aren't here yet. An
  animation somebody made for bugs is played instead of any of them.
  An own `false` for what can be switched for everyone (`events`, above) is kept even where it is off anyway. `turn(design, does, id, on)`
  (`ui/turn.js`) is for a menu: it changes a switch in a `does` that is to be saved, and takes the choice out where that is
  what the companion does without one.
  For a player skin, `block` names a built-in block, a file with the prefix `block:`, or `null` for its own colors.
  A change applies to the next block it builds with. Everything already built keeps its picture.
  `paint` is which of its colors take a shared skin's color, by name: `{ 'head#B4441F': true,
  'top#4E9B47': false }`, true: it takes it, false: it stays as it is drawn, `null`: as its design says
  (`keep` and `paint` in `design.json`, and its own colors for some skins), like one that isn't named;
  `{}` is all of them so. It is replaced as a whole, like `does`, and is the same for every shared skin.
  What takes the color only because of a choice is drawn nearer to it than its light and dark would have
  it, so that a white belly in red is pink. A color's name is its part and the color on a player skin
  (`head`, `top`, `legs`; `top-skin` and `legs-skin` for bare skin), so it survives the skin's file
  being changed a little, and its letter on any other design; names it doesn't have do nothing. Limbs in
  one color are `arms`, `hands`, `legs` and `feet`; where the right arm is described by itself
  (`"right"` in its arms), it has `armsR` and `handsR` of its own, and a choice without those means both
  arms with `arms`, and both hands with `hands`.
  `squares` in it is what was said of single squares, over that: `{ front: '3x2:…' }`, a grid as large
  as the drawing with that key (`engine/ink.js`), `+` takes the color, `-` stays, `.` goes by its letter, written
  short by `packed(['...', '.+-'])` (`engine/paint-squares.js`, which also puts them on the drawing's other looks, sizes and
  idle steps). A version without it leaves it in the storage.
  `choicesOf(design)` (`engine/skins.js`) lists them, `colorGroups(design)` (`ui/colorgroups.js`) says
  which belong together to a person's eye and where they are, `placesOn(design)` there which square of which
  drawing that is, `seenOn(design)` (`ui/recolor.js`) which of them each square of its pictures shows, and
  `engine/paint.js` has the rules.
  `activity` is its own behavior level (`lively` to `background`, or `still`), or `null`: like
  everyone. It paces what the companion does by itself (its rests, its little moves, its own
  things). `still` is a companion's own last level (`OWN_LEVELS` and `keepsStill` in
  `engine/activity.js`), never the screen's (`setOptions` and a saved `activity` refuse it like any
  unknown level, giving `normal`): it stays where it is and takes part in nothing. It keeps its drawing's own life
  (it blinks, looks about, breathes), can be picked up and clicked (its usual hearts and hop), and
  when its spot goes away it finds another as everyone does while Alive is off; but none of its own
  behavior runs (no trips, naps, own things, babies or pests), and it is never free for anything
  others start: parties, games, fights and evil spells, helping against pests, the visits, rides
  and meetings abilities start (`hooks.playWith` and `takeAlong` refuse it), stepping aside for a
  game. A Show me still plays on it. It applies at once: it stops where it is. (With a mode, below, this level counts for
  nothing, `still` included. There a companion has a mode of its own.)
  `skin` and `parachute.color` can name a skin somebody made for the companion (`my-` and twelve
  letters or digits) that isn't here: it stays chosen and saved, and the companion wears `original`
  meanwhile, its parachute `match`; when the skin comes (`setOwn`, below), it's put on by itself. So it is with a hat
  somebody made (`setHats`, below): one that isn't here stays chosen, and nothing of it is on its head meanwhile. A hat of ours,
  clothes or a parachute's pattern that isn't here (a newer version's) stays chosen and saved the same way:
  nothing is on its head or its body, and the parachute is `plain`. Any other unknown key is the default.
  `getCompanion(id)` returns a plain settings object (it throws for one whose design isn't here
  yet): what was chosen, whatever the companion has on for a while (the nightcap of a nap, a hat it has
  stolen). It has `worn: { skin, chute }`, what it wears of these, only when one of the two differs from
  what was chosen. `await isSaved(id)` says whether the storage has the last `setCompanion` of that one
  (true as far as is known, for a storage without `unsaved`). `getCompanions()` returns every ID the host can bring; `catalog()` their names, groups and
  descriptions (`about`; one the host's `catalog` lacks is `''` until the design is here).
- `forNow(id, { activity, does })` has a companion go by another behavior level, by other switches or both for a while, as
  a page needs it for a scene, whatever the person chose. Nothing of it is saved, and `getCompanion`, the menu and `change`
  know nothing of it. It applies at once, like `setCompanion`; one that isn't here yet has it from its first frame. The next
  call for the same companion replaces it as a whole, and `null` takes it back. What the person changes meanwhile
  (`setCompanion`) counts at once and ends it for just that: the level, or that one switch in `does`; the rest of it stays.
  Naps and the ready dances have no switch, but can be left out here (`does: { nap: false }`). An event that is off for everyone
  stays off.
  `activity: null` is a level too: like everyone. What isn't a level or a switch is left out. An unknown id throws.
- At creation, `options.looks` supplies starting looks by id, for example
  `{ ares: { skin: 'golden', outfit: { head: 'crown' }, size: 1,
  parachute: { color: 'gold', pattern: 'stripes' } } }`. Each field is optional: `skin`,
  `outfit: { head, body }`, relative `size` (−2–2), and `parachute: { color, pattern }` are the same
  as in `setCompanion`; `does`, `plays`, `paint` and `activity` are ignored. Built-in defaults come first, then these
  looks, then saved `companion.<id>` settings (outfit and parachute fields merge). Old individual
  choices win too. These starting looks are never saved; `setCompanion` saves the settings in
  effect as usual. `getCompanion` returns those in effect, including for a companion brought later
  by `ready` or `setOnScreen`. Unknown ids are skipped with one console warning each; unknown
  skins and outfits are skipped with one warning each when the design loads (not a skin somebody
  made: that one may come later). `mode` is the companion's own mode, on a screen that has one (below). Without `looks`,
  hosts keep their usual defaults. The website's `reset()` forgets saved choices and restores its page's looks;
  other hosts can do the same by clearing storage and creating the runtime again with their options.
- `setOnScreen(id, boolean)` changes membership. One whose moves aren't here yet loads first (it
  then returns a promise) and comes unless it was taken off again meanwhile; `setOptions` with
  `companions` does the same for those missing. `getOptions()` returns the current options
  and on-screen IDs (members only, not a Show me's visitors), and for the language `language` (the
  choice), `languageInUse` (the language whose texts are in use), `systemLanguage` (what `'auto'`
  picks here) and `systemLanguageFrom` (`'page'` or `'system'`: who says so). Explicit initial options override saved global options and membership. A saved list with
  only companions that no longer exist counts as none; a saved empty one starts with nobody.
  Saved ids that can't be shown (nobody here knows them, or they haven't loaded) are skipped on screen
  but keep their places in the saved list, so a start without them doesn't lose them;
  `setOnScreen(id, false)` takes one of them off the list too.
- `on(name, callback)` returns an unsubscribe function. `change` reports `companion`,
  `onScreen`, `loaded` (`{ ids, moves }`), `options`, `visit` (`{ id, on }`: one came on screen
  only for a Show me, or left again; who is on screen didn't change), `failed` (`{ id, text }`, after its
  last failure with `last: true`: an error took it off the screen for now; When one fails, below), `designs` (`{ id, how }`:
  `added`, `replaced` or `removed`; Companions that come and go, below), `own` (`{ id, again, gone, rests }`:
  Skins and animations somebody made, below) or `hats`, `colors` or `blocks` (shared lists, below) changes. `showMe` supplies
  `{ id, key, playing }` when a Show me starts (`playing: true`) and when it's over. `hitRegions` supplies
  `{ id, x, y, width, height, parts }[]` in logical canvas pixels after drawing: `parts` are the
  rectangles (`{ x, y, width, height }`) that take clicks, the rest is the box around them, usually up to
  one of its squares larger than what shows and 4 pixels more (Clicks, below). While nothing about it changes, `parts` is the very
  same list in each frame: read it, don't change it. An entry with `exact: true` is a
  thing's (Things that can be grabbed, below): its parts are what it takes clicks on, to the pixel's fraction, and
  a host that rounds them rounds inwards. So it does with a part that has `exact: true` itself, beside a window that covers the rest
  of a companion (World provider, below). The list comes with each frame, and at once when a thing's boxes go
  between two, also while paused. Only a successful drawing emits `drawn` just before the list.
  If all attempts fail or the stage reports a lost context, the frame gives an empty list. `draw` comes in each frame
  when everyone has moved and before anything is drawn, `frame` at its end; both supply animation time. `destroy` fires once.
  `click` supplies `{ id }` when a companion is clicked (pressed and let go without dragging),
  before its own reaction (hearts and a hop, or waking up); a host can add its own (the desktop
  app opens its settings window).
- `getPreference(key, fallback)` / `setPreference(key, string)` store the menu's own preferences:
  `panel.theme` (`system`, `light`, `dark`), `panel.density` (`comfortable`, `compact`),
  `panel.color` (`sky`, `lilac`, `mint`, `rose`, `peach`), `panel.moves` (`tiles`, `groups`), `panel.dots` (`dots`, `pictures`), `panel.known` and `panel.used` (two JSON lists of ids:
  `ui/menu/README.md` says when they are written), `files.ask` (`false`: nobody is asked any more before a file is opened). Earlier `panel.colors`, `panel.list`, `panel.filter` and `panel.columns` stay unread.

### Companions that come and go

A host can bring companions of a person's own while the runtime runs. The runtime trusts a design: the
page checks it first (sizes, drawings, moves), and all the runtime does is make sure that a broken one
costs nobody else anything (below). Their ids start with `my-`, so they never meet a shipped one's,
which the runtime itself notices only among those it knows.

- `await addDesign(design)`: from then on it's known like the others (`catalog()`, `getCompanions()`,
  the menu's `inspect.all`), with its moves loaded. It isn't put on screen: `setOnScreen(id, true)`
  does that. Rejects for an id that exists and for a design that can't be loaded.
- `await replaceDesign(id, design)`: the new design takes the old one's place, whatever id it carries
  itself. On screen it's off and on again at once, resting where the other rested or else on what is
  below it, with its saved hat, skin and switches; what it was doing, also with others, ends, and a
  visit for a Show me does too. No `onScreen` change comes, since who is on screen didn't change. If
  the new one can't be loaded it rejects and everything stays as it was. One taken off by an error
  stays off until it's put on again, with its failures forgotten.
- `setSkins(id, skins)`: other skins for one whose design has them in it (`skins` in its design, all of them, by their
  ids; `undefined` for none), and nothing else about it is another. It goes on with what it does, also asleep, held or with
  others, and from the next frame on it wears what was chosen, as far as that is there now. It stays the same object in
  `inspect.all`, with another `design`. Returns `true` when that was done, `false` for one that isn't here, that has failed or
  whose `addDesign` or `replaceDesign` is still loading: those need `replaceDesign`. (On the website always `false`.)
- `removeDesign(id)`: takes it off the screen (with the usual `onScreen` or `visit` change), ends what
  it did with others and forgets it. It also takes an id off the saved list that is only there. The
  saved settings (`companion.<id>`) stay, so one that is added again has its look back; a host that
  wants them gone clears them in its storage.

Each is followed by `change` `{ type: 'designs', id, how }`, but `setSkins` by `{ type: 'own', id, again, gone, rests }`
(the next section), with all three empty. The runtime keeps a copy of a design, so
changing the object later changes nothing. A replacement is a new companion object: ask `inspect.all[id]`
again after a `designs` change instead of keeping the old one. A replacement that is still loading when
the next one comes, and an add or a replacement when its companion is removed, resolve to `false` and
change nothing; else they resolve to `true`. A companion in the saved list that the host adds only
after the start stays in the list, but the host puts it on screen (`getPreference('onScreen')` has
the list); one it passes in `designs` at the start comes by itself.
Known limits:

- A host that puts the companion back on screen inside the `onScreen` change its own `removeDesign` causes
  leaves one there that no longer belongs to anybody: do that after the call, or not at all.
- What abilities know of other companions' designs (`engine/abilities.js`) belongs to the page and not to
  one runtime, so what a destroyed runtime was still loading can replace the next one's.
- A group's script that goes on after a promise from outside (not a wait on a run token) can still change
  a pose after its group has ended.
- A wider replacement stays on an edge that is now too short for it until it moves.
- The drawn arms and legs of a companion that is gone, or has another look now, stay in memory until newer ones push them out
  (at most 300 small pictures for the page: `limbPicture` in `engine/companion.js`).

`node --test tools/made-designs.test.mjs tools/skins-in-place.test.mjs` checks this section in Node.

### Skins and animations somebody made for a companion

`setOwn(id, { skins, animations, scenes })` gives a companion what a person made for it: all of each kind, as `cleanOwnSkin` and
`cleanAnimation` (`engine/own-file.js`) give them, the skins in the order they are to be listed in and of an animation
`{ colors, follows, on, play }`, and as `sceneParts` (`engine/scene-file.js`) gives each `scene`: an animation with things in it. They are fitted to the companion as it is drawn today (`effective` in `runtime/own.js`), always
into the design as it was loaded or replaced last; the skins come after ours. Each list takes the place of the one before: `[]`
takes them all away, and a kind that is left out stays as it was.
Clawd, whose body is a block, gets them on the drawing there is of him (`engine/block.js`). His design stays a block, without a
`side`, and is drawn as one whenever no picture is on.
A companion somebody made has skins and animations in its own design and needs no `setOwn` for them: `setSkins` (above) changes its skins, and with
animations in its design it takes none here. Those with things in them it gets here like everybody.
An animation with things in it is one for now and then: an entry at the end of the design's `plays`, `scene-` and its file's id by name
(`ares.scene-my-…` among its moves and for its switch). `getOwn` and `change` call it by the id of its file. What somebody drew of the companion for one is laid into a design of its own
(`engine/fit-scene.js`), so it takes no room from the animations; when those pictures don't go with the companion as it is drawn today, the
whole of it rests, and `rests` says why as for any other.
It plays by itself only where all of it has room. A Show me goes to the nearest place that has, and is content with a way for the companion's feet
where none has; without that it answers `room`. However it ends (`me.around.end()`: whoever moves a companion by itself calls that first,
as `end(true)` when what it stands on is gone), the companion comes down once from where its feet were seen, and stands.
`runtime/follow-own.js` does all this. The website's script has none of it, nor `setOwn` and `setSkins`, because no website
keeps such files. A choice of a skin or an animation that isn't here is kept there too. (Try it brings it with the first set somebody
has. Until then `setSkins` answers `false` there, so a companion somebody made is replaced when its skins change and begins anew.)

### Colors somebody made

`setColors(colors)` replaces the whole list, including when it is empty. Each has an id, a name and a list of colors.
The first color is worn as a plain skin. The saved choice for the skin or parachute is `color:my-…`, even when the file
has gone. A missing skin shows the companion as itself and a missing parachute color follows the skin. Replacing the list
updates the look underneath a temporary coat or pose. A `colors` change follows.

### Hats somebody made

`setHats(hats, placeOf)` gives the runtime all the hats a person made, in the place of those before: `hatOf`'s (`engine/own-file.js`), each with
`for`, which is `EVERYONE` (`engine/made-name.js`) or the id of the one companion that can wear it. It's one list for everybody, and nothing of
it is in a design. Whoever has chosen one of them wears it from here on as it is now, and does without one that isn't there any more or is for
somebody else; `change` `{ type: 'hats' }` follows, after which a menu asks again what there is (`wardrobe` in `engine/outfits.js`).
What is chosen, saved and compared is always the plain id, `my-…`. What a companion has on (`outfit.head` of the runtime's own companion) is that id
with a number for each time the hat has changed, `my-…:3`, so that whatever is kept by a hat's name is drawn and measured anew; `hatHere(design, id)` gives it.
`placeOf` is `engine/hat-place.js`'s: where each sits on each head (without it, in the middle).
Like `setOwn` it isn't in the website's script. `runtime/made.js` calls it at the start with an empty list and after each change.

`setBlocks(blocks)` replaces the building blocks for all player skins and emits `{ type: 'blocks' }`. Each entry is the
`block` from a `companion-block` file. Rows run from the top down. The runtime checks each entry, including ones from a frame.
A setting like `block:my-000000000001` stays chosen even without its file. Until the file comes, the player builds in its own colors.
Blocks already placed keep their picture through edits and deletion. This method is absent from the website script.

`baseOf(id)` is that design as it was loaded or replaced last, with nothing of this laid in (`null` when it isn't here; not to
be changed). Whoever compares a design with a file, or fits something into it, asks for this one: `inspect.all[id].design`
has the person's own things in it.

`getOwn(id)` is `{ again, gone, rests }` as the last `change` of type `own` had them (below), for a page that opens later: copies, all
empty for one nobody has made anything for (on the website always). It throws for one that isn't here, as `getCompanion` does.

**Which animations play** is a setting of the companion (`setCompanion`, `engine/settings.js`):

- `plays`: `{ walk, fly, sleep, attack, hop, pointer, win, lose }`, each the id of an animation for that moment. What isn't in it, the companion does
  by itself. It's always there, `{}` too, and is given as a whole. Anything else in it is dropped.
- Those for now and then, dances, ways to go far and attacks for a duel are switches in `does`, by the name `playName` (`engine/play-pictures.js`) gives them,
  `bit.my-000000000001`: on unless it's `false`. While they are laid in, the design has these names in `moves.idle`,
  `moves.dance`, `moves.travel` and `moves.fight`, and the actions of the companion (`actionsFor` in `engine/catalog.js`) have them with `own: true`.
- `does.pointer` switches Pointer play for a companion. The maker saves it with a pointer pick when a person chooses an animation.
  `events: { pointer: false }` switches off spontaneous pointer play for everyone.
- A dance plays wherever the companion dances (`engine/together.js`), taking turns with the ready moves, bar by bar. A round of
  it is stretched or squeezed to the beat, at most 1.4 times (`danceIn` in `engine/plays.js`); one longer than a bar goes on to
  its end, or to the song's: known limit, the last long one of a party can be cut short. One from the side that has to turn
  first misses the pictures of that moment. Show me has each on its own, by its name in `does`.
- One for a fight (`fight`) is an attack of a duel. Its number `hit` says which picture hits. The companion goes over until that picture touches
  the other one, and the blow lands only where it does, on one up in the air too, which costs what a big blow costs, and half as much again when the hit comes more than
  1.2 seconds after the first picture (those are easier to get away from, too). It takes turns with the other attacks, comes early in a duel, and is
  at most half of what the companion begins (`fightMove` in `engine/plays.js`). One that shoots uses it on whoever has come close. A companion that
  never fights a duel has none. Show me has each on its own, by its name in `does`, on another companion: it hits once, and nobody wins.
- When room runs out, the picked moments take priority in the order above. Then come the switched animations that are on in
  the order idle, dance, travel and fight, followed by those that are off.
- One that isn't here, now or yet, stays picked or switched off, is written back with every save, and counts as soon as its file
  is here for that moment. (Of such switches the newest 100 are kept. `does: {}` drops them with the others.)

- **On screen** the companion goes on with what it does, where it is. From the next frame on it wears what
  was chosen, if that is here now. What lies over its skin for a while (a coat of paint, Persephone's winter)
  stays as far as it is, over the new skin (`engine/look-over.js`). It is the same object in `inspect.all`,
  with another `design`.
- **Not here yet,** or an id nobody knows: the set waits and is laid in when the design comes, by a load,
  `addDesign` or `replaceDesign`. `removeDesign` leaves it for when the companion comes back. The newest set
  always counts.
- **An animation that is on** goes on in the middle, as long as it is still picked and its file has the same in it (another name is
  no change). If not, its picture is off at once and what it kept for itself is put back, and the companion goes on: it walks the
  rest of the way by itself, sleeps on, fights the bug its own way, flies on without pictures; one for now and then is over.
  All that also holds in the hand, asleep, in a duel, in a group and in a Show me.
- **An animation that throws** never costs the companion its place on the screen, and nobody else either. It rests from then on
  (`"wrong"`), the companion goes on as above, and the error is reported once. It gets another try when its file has something else
  in it, a new name too, or was gone meanwhile. (An error of the way it flies, or of anything else, is the companion's, as ever.)
- **`change`** `{ type: 'own', id, again, gone, rests }` follows, for a set that waited after the `loaded` or
  `designs` change its companion came with, and also when an animation has thrown or a setting changed which of them play:
  `again[id of the skin]` is the list of drawings the person should look at (we have changed them since, or added them), `gone`
  the ids of the skins that couldn't be fitted at all, `rests` the animations that can't play now, `[{ id, why }]`, `why` as in
  `runtime/own.js` or `"wrong"`. The same set again changes nothing and tells nothing, nor does a setting that is nothing to them.
- Settings aren't saved by it.

**A version that doesn't know a moment** (`engine/play-moments.js`) refuses the file of an animation for it (`refused`) and leaves
the file where it is. A companion somebody made that has one is shown without it there, and nothing writes over its file. Dance,
hop, travel, pointer, win, lose and fight use version 1 while no released app reads animations without those moments. If one does,
files for the moments it lacks need a newer version, which the page can explain: `writeAnimation` in `engine/own-file.js`, and `KINDS` in
`engine/made-file.js` and in the desktop app's `src-tauri/src/made.rs`.

Known limits:

- An animation never changes where the companion may go, however large it is (only a trip of its own is chosen with both its ends).
  It comes only where there is room for it, in the skin, hat and clothes worn then (`playHere` in `engine/plays.js`), and elsewhere the
  companion does what it would do without it. That is asked when it is chosen, not again while it plays. A Show me goes where there is
  room first, and with none anywhere plays it all the same.
- Not looked at: a lower place in the middle of a walk or a hop (a camera notch), a badge of a skin that hangs below the feet, and in a duel
  how far a blow goes over the end of a window.
- With more than 100 switches of missing files, an older switch can be dropped before the file it belongs to has come.
- Each change lays all of them in anew: up to 50 ms for a drawing with many looks, twelve animations and twelve skins.
- Drawings a file was compared with stay in memory as long as the companion's design does.
- A setting is saved with all others of that companion: of two pages that change one at the same moment, the last one counts.
- An error of a surface or of a pest in the middle of an animation is taken for the animation's.

`node --test tools/own-runtime.test.mjs tools/own-plays-kept.test.mjs tools/own-plays-running.test.mjs` checks this section in Node.

### Where a person's own companions are kept

`bindMade(runtime, host)` (`runtime/made.js`) brings the files a host keeps (`engine/made-file.js`) into a
runtime and follows them: the menu's page and an overlay of its own both use it. The host is an object with
the same functions everywhere.

What is kept is told as changes: `{ id, rev, text }`, with `text` null when it's gone. `rev` is a whole
number from the host. Each change gets a higher one than every change before it, for all companions
together, and no two changes share one. A page takes a change only when its `rev` is higher than what it
has for that id, or than the list's when it has nothing. A delete is remembered with its `rev`. So changes
can come in any order, any number of times, and by any route. The one exception is the `now` of a refusal:
for an id the page has nothing for, it counts with any `rev`. The list doesn't have what was deleted before
it, but a save under such an id builds on that deletion, and this is how the page learns its number.

- `list()`: `{ rev, files: [{ id, rev, text }] }`.
- `subscribe(fn)`: `fn` hears each change, the page's own too. Returns a function that ends it.
- `save(id, text, on)`, `remove(id, on)`: `on` is the `rev` the page has for that id, 0 for none. Done only if
  that is still the newest, else refused with `changed`. So nothing goes over, or goes away, that the page
  hasn't seen: the host looks at what is really there first, and tells of it as a change if somebody else wrote it.
- `restore(id, on)`: `on` is the `rev` of the deletion that is undone, 0 for one from before the host started
  counting. There is no default for it: with a later deletion since, it is `changed`. A host that keeps more than one
  deleted file of an id gives each row of `deleted()` a `which`, a text that means something only to itself, and gets it
  back as `restore(id, on, which)`: then that one comes back, with `on` its own `rev`, whatever was deleted after it.
- Each is fulfilled with its change. A refusal is `{ code, message, now }`: `now` is the change that is
  kept, whenever the host knows it (always with `changed` and `list-not-saved`), and the page takes it by the
  rule above.
- `setOnScreen(id, on)`: puts it on the screen or takes it off, and keeps that. It's answered once that can
  be seen in this page's runtime, also when it's refused because it couldn't be saved: whoever asked looks
  who is on screen. Where others can change that too (another window, a tray), the answer is `true` or
  `false`: whether it's on screen by the newest the host knows, so one that somebody took off meanwhile
  stays off. A host that answers nothing did what was asked.
- `deleted()`, if the host has one: what was deleted and can be brought back, `{ all: [{ id, rev, text, at }], more }`,
  newest first. `rev` is the number for `restore`, `at` when it was deleted (ms since 1970). At most 50 and 4 MB of text in
  one answer; `more: true` when some were left out. Not in it are ids that are there again, and files that are damaged or
  from a newer version. The page reads each text like any kept file before it shows anything of it. There are no events
  for this list: the page asks when it needs it, also before it keeps a file somebody gave, which must not take the id of
  one in it (when no answer comes within 2 seconds, or `more` is true, it takes a new id). Without `deleted` the menu has no list of deleted ones.
- `keepsDeleted`, if deleted ones go for good after a while: how many days they are kept. The menu says so.
- One that was deleted before the page was loaded comes back with `restore(id, rev)` alone. Whether it was on screen then,
  only the host can know: one that does puts it there itself, and tells of that as always. (The desktop app knows it until it's
  started again, the preview not at all.)
- `saveFile(id)`, if the host can save a file for the person itself: it asks where, writes exactly the text it keeps, and
  answers `saved` or `closed` (the person didn't choose a place), or refuses with a code: `not-found`, `newer`, and with words
  of their own `no-space`, `no-rights`, `place-gone` and `bad-place`. Nothing waits for it, since its
  window can stay open for long. Without it the page makes a download of the same text.

A host answers every request, and the page sets no timers. Numbers hold for one life of a page and are
never stored by it. A host whose pages can outlive it (browser storage) keeps the counter with the files and
gives numbers under one lock. Files changed from outside count from the next start, or as a change with a new
`rev` if the host notices.

A host keeps every kind of file a person can make (`KINDS` in `engine/made-file.js`: a companion, a skin or an
animation for one of ours, or a hat), and what it doesn't know it leaves alone. A file is sorted by its kind. Companions go into
the runtime: with `replaceDesign` when one changes, or with `setSkins` when only the skins in it do. Skins and
animations are kept at hand, by the companion they are for. All skins and animations of one companion go to
`setOwn` together, at the start and after each change; before there is one of them the runtime isn't asked for that. All hats go to
`setHats` together. A file can change its kind: what was there goes then. `LIMITS`, beside `KINDS`, says how long a file may be,
how many a host keeps and how long all of them may be together, in bytes of UTF-8. The menu adds up to 50 companions,
100 skins, 50 animations, 50 colors, 50 blocks and 100 hats (`MOST_OF`).

The codes: `changed`, `bad-id`, `too-big`, `too-many`, `too-much` (together), `not-a-companion`, `newer`,
`write-failed`, `not-found`, `not-allowed`, and `list-not-saved` from `restore`: it's back, and only the list of
who is on screen wasn't saved.

`bindMade` returns `ready` (a promise: what was kept is here, also what was told while the list was read),
`kept(id)` (a companion's `{ rev, text, design, source, locked }`, with `built` when its file has it, or null), `all()` (the companions' ids; `all(kind)`: those
of another kind), `shown(id)` (whether the runtime shows what is kept), `problems()` (`[{ id, rev, problem, kind, error }]`:
the files left out, `damaged`, `newer`, `refused`, `too-big` or `not-shown`, with their kind where the text says one.
With id null and `unreadable` there was no list. A deleted skin's temporary file is left out, see `maker/skins-in-drawing.js`),
`settled(id)` (a promise: all that was heard of that one so far has reached the runtime, for a skin: its companion has it;
it never rejects) and `stop()`.

A host's `problems()` adds the entries left out of its list, including any damaged copies kept aside.
`onProblems(fn)` tells when they change. For a refused, damaged, newer or oversized file,
`problemEntry(row)` gives the exact name, a stamp and a `remove()` bound to that entry. Only the second press calls it.
It checks the entry again under the lock and returns true only after removing it for good.
There is no permanent delete for a file skipped for lack of room or one that could not be read this time.
The desktop's ordinary changes protect newer and oversized files. The preview also protects newer drafts.
Its ordinary deletion of a made file accepts a newer version within the size limit. Undo can bring it back
by its number even when the file is omitted from the list of deleted ones.

For skins and animations there are `of(companionId)`: `{ skins, animations, scenes }` (scenes: animations with things in them), lists of `{ rev, text, kind, for, locked }`
with the parts of each file, in the order of their ids, the same objects until something about them changes; and `on(fn)`:
`fn(companionId)` hears whose have changed. `file(id)` gives one file of any kind. One for a companion that isn't here
lies under that one's id all the same. The hats, blocks and colors lie under `EVERYONE`, whomever each is for. `of(EVERYONE)` gives `{ hats, colors, blocks, objects }`. Starting companions wait for their hats and colors. Blocks can arrive later. Colors and blocks have no drafts. Scenes go to the runtime with the
other animations. Objects (`engine/scene-file.js` has both) are only kept: whoever puts one into a scene takes a copy. `engine/scene-gate.js` holds the files
of both back, in and out.

What the host has now and what is used of it are two things. When a change can't be read, the file before it goes on being
shown, with its own `rev` and `text`; `now(id)` is what is there, `{ rev, text, kind, problem }`, and `rev(id)` its number, also
when it's gone. Nothing is ever saved on a number whose text wasn't read: such a file is `locked`, like one that a newer
version wrote, except that a damaged one is made whole again by its next change. Only when the text says that it is of
another kind, readable or not, what was there isn't shown any more.
For `maker/companions.js` there are `save(id, text, on)`, `remove(id, on)` (without `on`: the newest this page knows) and `restore(id, on, which)`, which
ask the host, take its answer and resolve to its `rev` once the runtime follows, and `put(id, design)` (shown, not kept yet).
A file whose design is shown already changes
nothing, and one that can't be used costs the others nothing. It puts nobody on screen: at a start the host does
that, once `ready`. `preview/kept.js` is a host that keeps them in the browser's storage,
`desktop/app/made-host.js` the one of the desktop app.

Known limits of file storage

- Another program can replace a desktop file between the last check and removal. The replacement can then be removed.
- Without Web Locks a second tab can write between the preview's last comparison and removal, losing that write.
- With a hand-written change number near the maximum, a reloaded tab can reuse a deletion number and an old Undo can restore a different drawing.
- Near that same maximum, freeing space in another tab can cost the first tab its cached Undo even after space is available again.
- A folder with a file's name can appear as an unreadable file and has to be moved out of the way outside the app.
- If the `made` folder itself is a link, permanent deletion refuses the operation and the line stays.

Known limits of the preview, when it is open in two tabs:
- Both save who is on screen in the same place, so the list of the tab that changed it last counts at the next start.
- When both delete the same companion, only the first can bring it back: Undo in the other one says that it's gone.
- A notice about a damaged file can be old until the tab hears about a repair or checks the entry again.

Another one, in one tab too: it keeps one deleted file of an id. Of two drawings for the same companion that were discarded one after
the other, only the last can come back. (What this tab took away itself, its own Undo brings back from the tab's copy, as long as
that is open: `maker/README.md`.)

**Drawings and skins somebody still works on.** `host.drafts` has the same functions once more for these files
(`writeDraft` and `readDraft` in `engine/made-file.js`), without `setOnScreen`: a draft is never on screen and
changes no companion. Its id is that of the companion it's for; the draft of a skin has an id of its own, and says in its
text whose it is. `maker/drafts.js` uses it, for skins with `maker/own-skins.js`; a runtime never does. What is different:
- Its `rev`s are a count of their own. (Both may be kept in one place, as in the preview: then one waits for the other.)
- `remove(id, on)`: with `on`, only if that is still the newest, else refused with `changed`. Without it any goes that was
  told: what somebody else wrote meanwhile is told first, and refused with `changed`, too. `restore(id)` without
  `on` undoes the last deletion, if there is one to undo; `restore(id, on)` only the one with that number (`deleted()` gives
  it), else it's refused with `changed`. `maker/drafts.js` names it whenever it knows it, so an Undo never brings back what somebody
  else deleted since.
- `remove(id, on, used)`: it needn't be among the deleted ones. `used` is `{ into, rev }` when all of it is in another file by now
  ("Use it" made its companion or its skin of it): the id of that file and the number it had when the page saw that. The page can be behind,
  so the host looks whether that file is still there with this number, in the same moment in which it takes the draft away: nobody can change
  either in between. If it isn't, nothing is taken away, and it's refused with `changed`, with the draft as it is in `now`. Its number
  says then that it was the other file; `maker/drafts.js` never asks twice with the same one. `used` is `true` when nothing
  was left in the draft. In both cases `deleted()` never lists it. Both hosts still have the last one of an id for a while, and bring
  it back for its number (`restore(id, on)`, in the app with its `which`); in the preview it's the first to go when there is no room.
- `deleted()` is the same. The menu leaves out one that says nothing its companion or its skin doesn't say: the drawing, the name, and that
  the pointer switch is to be turned on.
- `list()` also has `problems`, `[{ id, problem, file }]`: what isn't in `files`. A `damaged` one was put aside
  under the name `file`. Any other was left as it is, and nothing is saved under its id.
- The codes are the same, with `not-a-draft` for `not-a-companion`. A draft with something in it that the host
  doesn't know counts as a newer version's: `newer` refuses to save over it, delete it or bring it back.
- Their limits are their own: 50 drafts, each of at most 256 KiB in bytes of UTF-8 (`MAX_FILE`). `LIMITS` isn't about them.

`node --test tools/made-orders.test.mjs` feeds it every order and every repeat of list, event and answer, and
`tools/made-contract-outside.test.mjs` plays random ones with several pages on each host (`MADE_RUNS=1000` for more).

### When one leaves the others

Companions that do something together (`hooks.playWith`, `hooks.takeAlong`) can each be called away at any
moment: picked up, clicked, asked for a Show me, taken off the screen, their window gone.

- For two, either leaving ends it for both, even while they prepare. Their script cleans up, and the one that stayed goes back to its
  own life from where it is; up in the air or on its friend's head, it comes down first.
- More than two: when the one that asked leaves, it's over for all of them in the same way. When a friend leaves,
  only its own part ends, and the others go on, unless the script needs every one of them (`asOne`, or a wait for
  all of them, like the sheep lining up). One that's taken off the screen ends it for all.
- With `{ alone: true }` it is the same with one friend: the one that asked goes on alone.
- A friend that has done its part needn't stand there until the others have: `hooks.partOver(friend)` gives it back to
  its own life, and the others go on (a guest that had its slice of cake). `tools/playercake.test.mjs` checks that.
- Basketball is over for both, too; a duel has its own rules (`engine/fights.js`).
- Those who have lain down to sleep together can go on apart: `hooks.napApart(tokens, me => ({ way, minMs }))` ends the
  meeting and gives each a nap run of its own that begins where it lies, so what wakes one or takes it away is only that
  one's (`engine/abilities/playerbedshare.js`). `way` is how it sleeps there, as an ability's `sleep` without `fallAsleep`.

Replacing a run wakes its frame waits even during Pause. The next run waits for cleanup, with a
250 ms limit for a script stuck on something else. `node --test tools/meetings.test.mjs tools/runtime-runs.test.mjs`
checks interruptions. `tools/cut-moments.test.mjs` covers moves that once went wrong.

### When its ground goes away

A window can close while a companion stands on it, moves along it or is on its way to it. Its move ends there, as when
it is picked up, and it falls to what is below (or `place` puts it somewhere, as `'lost'`). One that is out of sight on
its way, in a wormhole or behind sky windows, comes out first; a way on which that takes longer shows it again itself
(`goalOrShow` in `engine/travel.js`). A wall to lean on may be gone for a moment (a window being
resized): only the surface below it counts on the way there. `node --test tools/closed-window.test.mjs` checks it.

A line inside a window can be told by another id when something in the window changes. Then nothing is gone: whoever stood on
it stays where they are on the edge of the same window that is there now (`sameLine` in `engine/world.js`), and whoever was on
the way to it goes on to the same place, as long as that is free (`desktop/tests/standing.test.mjs`).

### When one fails

An error in one companion never stops the others. Wherever it comes from, that one goes off the
screen with everything it had put there, what it did with others ends for them too (a duel, a party,
a ride, a Show me, which then resolves to `false`), and `change` `{ type: 'failed', id, text }` says
so with the error's message; the error itself is in the console.

Nobody took it off, so it doesn't count as switched off: no `onScreen` change comes (for a visitor the
usual `visit` one does), it keeps its place in the saved `onScreen`, and it's back at the next start.
Until then `getOptions().companions` leaves it out. `setOnScreen(id, true)` brings it back at once,
`setOnScreen(id, false)` takes it off the saved list too. After its third failure it stays off until
the next start or until `replaceDesign` brings a new design: that change says `last: true`,
`setOnScreen(id, true)` only reports `failed` (`last: true`) once more, and `showMe.run`, `enter` and `hold` return false for it.

- The frame loop catches what its life each frame, its own drawing, its babies' and its things'
  throw, and draws the others again in the same frame. A thing or an effect that is nobody's goes alone.
- Its moves (`run`, `runGroup`) are caught from their setup on. A run that is cut short is no failure:
  another run began for that companion, so its token isn't the current one any more (`isCurrent` in
  `engine/core.js`) and its next wait throws `Cancelled`. Anything else thrown while the token is
  current is one.
- Designs load each on its own, at the start and later: one that names a move that isn't there, or that
  nothing can be made of, is left out and the others are here. At the start its error is in the console
  and `failed` is said at the first `start()`, once a host can listen (so is whatever else failed
  before); it keeps its place in the saved list. Only when none of `designs` can be had (and there's no
  `catalog`) does `createRuntime` reject. `ready()` rejects for the ones it couldn't bring, with the
  error as `cause`, after bringing the others.
- When several do something together, the one whose part threw goes. The runtime knows it for the setup
  and for each side of a duel (`theirs` in `engine/core.js`; wrap parts of a new game in it too).
  Otherwise it takes the one whose wait ended just before the error.

Known limits:

- The wrong one can go. A script may wait on one companion and then change another's pose; when that
  throws, the one it waited on is taken for the culprit. Telling them apart would need `theirs` around
  every such line in every game. The harm is small: a healthy companion is gone until the next start or
  until it's switched on again, and the game ends either way.
- An error can be only reported in the console, with nobody taken off: when it comes after an
  interruption, in a run's cleanup or in a group one of whose members was already called away. What
  such a script still does is often wrong only because it was interrupted, so it says little about the
  companion. One that is really broken throws again in its next move.
- The same goes for an error in a delayed effect (`later()`), which belongs to no run: the runtime can't
  tell whose it is, so it's only reported.
- Two kinds of error aren't even caught and reach the page: one in the last step of a duel's final blow,
  which runs just after the move that caused it, as an uncaught exception, and an `async` function given
  to `later()` that rejects, as an unhandled rejection (so catch in it). The frame loop goes on after both.
- An error an ability catches itself never gets here.
- A `load()` that never answers holds back the others asked for with it, without a `failed`.

`node --test tools/runtime-guard.test.mjs` checks this in Node (`tools/live-runtime.mjs` runs the real
runtime there on a pretend clock; its canvas only remembers which colors were painted).

Settings load before `start()` whether a panel is mounted or not. Existing keys are retained:
`companion.<id>` (its `activity` is new: settings saved without it are like everyone), `onScreen`,
`activity`, `together` (the option `gatherings`, where the host gives none) and `language` (the choice, `'auto'` or a code). A `gatherings`
key and the menu's `panel.tab`, saved by older versions, are no longer read. Old
individual skin, outfit and parachute keys are read when there is no usable record. Nothing is written then.
An edit keeps unfamiliar fields and values from the stored record until that choice is made again.
This includes individual outfit slots, parachute fields, colors, switches, animation picks and events.
These stay in storage alone, up to 16 KiB per record including the choices this version writes.
`companionText(id)` gives the text the runtime would save now, for a host checking for unsaved changes.
A host that updates its store from another window calls `readCompanion(id, text)` for a loaded design or
`readEvents(text)` with the whole record. These apply it without saving it again. A design that comes later
reads the updated store when it arrives.
The preview also retains its old `friend.*` membership defaults. `gods.wins` is the consecutive win count shared by all gods
against ordinary opponents under the rule above. It is a decimal string from 0 to 99. A win increments
it up to 99 and a loss resets it. Other duels, Show me, interruptions, peace and draws leave it alone. `gods.big` beside it has the ids of
the gods whose last win was by their big attack, with a space between them.
The runtime reads both at the start and again when recording a result. The last write across screens wins.
Storage is optional; failed writes and unavailable storage
fall back to memory. A website can namespace its adapter; a desktop host can use its app settings.
A storage that hands its changes on and hears later what became of them can have `unsaved()`: a promise for the keys
whose last change wasn't kept, once all changes so far were answered. `isSaved` asks it.

Only one runtime may exist in the JavaScript context, including while it is being created or
destroyed. Engine state is still shared at module scope. Await destruction before replacing it.

## World provider

`world.snapshot()` returns synchronous geometry in host-local logical pixels:

```js
{
  viewport: { width: 1000, height: 700, dpr: 1 }, // dpr: optional, how many pixels the canvas has for each of these (below)
  surfaces: [
    { id: 'app:top', ownerId: 'app', kind: 'edge', x1: 80, x2: 600, y: 200, weight: 2 },
    { id: 'app:text:0', ownerId: 'app', kind: 'text', x1: 350, x2: 580, y: 280, scale: 3 },
  ],
  occluders: [{ id: 'app', z: 10, l: 76, t: 200, r: 604, b: 500 }],
  // Optional: floor: { x1: 0, x2: 1000, y: 694, weight: 1.2, z: 20 } (z: what the floor lies on,
  // such as a desktop taskbar in front of windows; without it the floor is behind every occluder)
  // Optional: ceiling: 33 (the rows above it don't show: a Mac's menu bar and camera notch)
  // Optional, on an occluder that is moving: ahead: { id: 'app', z: 10, l: 76, t: 200, r: 640, b: 500 } (all that it covers
  // until the next picture is on the screen: lying snow, and a companion the window covers, are hidden behind that already)
  // Optional, on an occluder that a person drags: look: { at: 5210, x: 76, y: 200, w: 528, h: 300 } (where the window really was at that time: below)
  // Optional: layered: true (its occluders really lie over each other, and cover the companions behind them, too: below)
  // Optional, in a layered world: attacksInFront: false (a big attack in a duel stays behind windows, as everything else)
  // Optional, on an occluder of a layered world: cuts: false (it hides what is under it, and no companion is cut off there)
  // Optional, on an occluder: walkable: false (nobody may use that window: none of its surfaces are told, its sides and its
  // underside are no places either, and it only hides what is behind it)
  // Optional: byHand: true (a person may put somebody where it covers something)
  // Optional: keepFree: true (nobody stays over anything the world tells of, put there or not: below), and with it
  // icons: [{ id: 'desktop:icon1:top', l: 900, t: 60, r: 964, b: 124 }] (what is on the desktop itself, behind every window)
  // Optional: over: [{ l: 300, t: 240, r: 480, b: 330 }] (what lies above the windows and below us)
  // Optional preview-style home: home: { x: 850, doorX: 910, scale: 5 }
}
```

`dpr` is the screen's own (`devicePixelRatio`) where a host doesn't say. One that says less saves memory: the canvas is
as much smaller, the browser enlarges it (`image-rendering: pixelated` on the canvas keeps its squares sharp), and all that
is drawn goes by the canvas's pixels (`density()` in `engine/core.js`; nothing in the engine asks the browser for the
screen's). It can change at any time: the next frame draws on a canvas of the new size, and nobody moves or stops for that.
Sizes and places are the same at any `dpr`, but for a size between two whole ones (2.5), which is drawn at the next whole
one where its squares have no whole pixels.
An optional `viewport.renderDpr` sets the density of the stage canvas separately. The website uses
it to limit the backing store of large frames while keeping the screen's `dpr` for sizing and pixel alignment.
For new moves: a square drawn half a square off (`c * s - s / 2`) ends between two pixels at sizes 3 and 5 when `dpr` is 1, with soft
edges. Where it isn't rounded anyway, `onPixel(v)` (`engine/core.js`) puts it on a whole one.

Use stable surface and owner IDs. Omit removed surfaces from the next snapshot. Shared ledge
handles retain `geom()` lookups and return `null` when removed, so occupants fall and actions
can cancel safely. The engine handles visibility, walls, falling and routes; discovery is the
host's responsibility. The preview provider supplies its search bars, toolbars and text lines,
including the extra geometry for rounded inside edges (`kind: 'pill'`). The website's provider
is `web/page-world.js`: discovery on any page, scrolling, clipping and page occlusion.

A host can withdraw support without closing a window. Keep the occluder with its ID, bounds and
stacking order and set `walkable: false`. Omit all its surfaces (including split edges and places by
hand) and undersides in the same snapshot on every monitor. The flag also takes away its walls,
even for a companion already leaning or climbing. The window still hides what is behind it. To
restore it, omit the flag and provide its places again.

A surface can also say what fits on it (each optional; without them nothing changes):
`room` is the free height above it in pixels, and a companion only takes the surface when its
body and the hat it wears fit under that (`heightOf` in `engine/companion.js`). `sit: false` makes
it a place only for standing, like the floor: companions stand there instead of sitting, lounging
or leaning, so nothing of them reaches below `y` (the website uses it on the top of a line of
text). `inside: true` keeps a companion's whole body between `x1` and `x2`, not just its middle
(a seat right after the last word of a line). `at: 'x1'` (or `'x2'`) makes the surface a seat at
that end rather than a stretch to walk along: a companion sits right there (with `inside`, its body
starting at `x1`), lands there when it falls onto it, and doesn't stroll along it.

At either side of the viewport, a resting place leaves room to stand, sit and lounge at the
size there, including the skin and outfit. A stretch too narrow for the drawing keeps its
usual choices so it can still offer a place. Changing clothes leaves the feet where they are.
The next choice of place uses the new width.

`byHand: true` on a surface says that a companion covers something there (a bar of an app with text right above
it). Nobody goes there on its own, walks over it, lands on it in a fall or gets snow on it: `discoverLedges()`
leaves it out. Only a person puts somebody there, by letting go of it above or across it, and then it stays until
it goes somewhere else by itself or the surface goes away (`me.put` in `engine/companion.js`). A surface can become one
and stop being one at any time: whoever is on it stays, and whoever is on the way there goes on (`ledgesFor`). With `byHand: true`
on the snapshot itself the same goes for every surface that has too little `room` for whoever is let go there;
without it that one falls past, as in any other fall.

`near: 8` beside `byHand: true` says that the host isn't sure that anything is drawn there (a box of a web page that may
only hold others). It takes only whoever is let go with their feet that many pixels from it at most; everybody else falls
past.

A host can tell an edge in pieces, and only as far as it is on the screen (the desktop does: around a camera
notch, and at the screen's left side). Then `from` is where the whole edge begins, on every piece where that
isn't at its `x1`, `to` where it ends, when that is past the screen's right side, and `edge` the id of the
edge's first piece, on the pieces after that. When the window
moves, whoever is on it, goes to it or walks along it stays as far from `from` as before, whichever piece is
there now (`engine/edges.js`), and so do the things that stand on it and the
snow. Code that keeps a place on a surface keeps `{ ledge, dx }` as an anchor, a `dest` or a prop, or uses
`placeOn` (`engine/abilities/footing.js`); a number of its own is right only while the window stands still.

A host can tell a window that moves where it will be when the next picture is on the screen (the desktop does:
`desktop/app/ahead.js`). Then `told` on its surfaces is the `y` they have now: whether they are too close to the
`ceiling` for somebody goes by that.

**A window that is dragged too quickly** shakes off whoever is on it. For that a host gives its occluder `look: { at, x, y, w, h }` for as long as
the person has that window in the hand, and to no other one that moves meanwhile: where the window really was when the host
last saw it, in the snapshot's pixels, also beside the screen, and not where it is taken to be by the next picture (`ahead`). `at` is the time of that in
milliseconds, by any clock that goes on evenly, and stays the same as long as nothing newer is known. `w` and `h` are null where the host doesn't know them.
`at` is when the place was read, not when it was told. A window that jumps because the system moved it (zoomed, put into a half of the screen, on
another Space) gets no `look`, or has another size in the next one: then the drag is over, what was before doesn't count any more, and nobody who was
about to let go does. Without `look` everybody goes along with their window however it moves.

What is too quick says one function, `shaken(was, look)` in `engine/shake.js`, with its numbers at the top. In points of the screen (a point is
`pixelScale` of the snapshot's pixels):

- **Up to 1,500 a second** nothing happens: an ordinary quick drag goes at about 1,000.
- **From 1,500 on they hold on** (`engine/holdon.js`): they lean against the way it goes, arms out, feet on the edge, those without arms lower. That
  is only how they are drawn, over whatever they are doing, and nothing of what they do ends. It is over when the window has been slower than
  900 for 120 ms.
- **They are thrown off** when it is jerked to and fro meanwhile: 170 points one way, as far back (a turn of 120 degrees or more) and as far back
  again, all within 450 ms. So one straight drag throws nobody off, however quick or long it is, nor does one that goes past its place and back, nor
  anything slower than 1,133 a second. With 3,000 or more on the way there it is a hard throw.

It comes to the same with a look every 16 ms, every 50 or every 100, whenever they come. Only where the window was seen counts, so fewer looks never make a throw
of what is none; at 150 ms it can take a second longer, and with more than 200 ms between two looks they just stay on.

Then (`runtime/shake.js`) each of them lets go a little after the other, 30 to 150 ms later, if it is still on that window and still does the same:
one that was pressed or picked up meanwhile, began something else or left the screen isn't thrown, nor is anybody whose window is let go of by then and moved, put
somewhere or closed (looked at once more right before it goes), and nothing is left to come when the runtime stops. What
it did ends as when it is picked up, for all who did it together (they go at once), and a sleeper wakes up. It flies off the way the window went,
turning over once (hard: twice), stays on the screen, and lands on what is below it there, as in any other fall (below), with its parachute
if it is high enough and has one. After it some just go on, most shake their heads, and after a hard throw, or a second one within six seconds, they are dazed
(`dizzy`). One that floats is carried off a little, hovers until the window is calm, and goes back. The snow that is still on that window comes off with
the first of them (`hooks.weather.shaken(owner)`).

Whoever stands, sits, sleeps, walks or hangs on that window counts, and one on the head of somebody there; not one in the person's hand, in
the air, or on anything else (the floor, a Dock). Hanging under a window they let go as soon as it moves, but go along with one that has `look`.
`node --test tools/shake.test.mjs tools/shaken-off.test.mjs` checks this.

A surface of `kind: 'bar'` is the top of a bar that hides itself (a Dock, a taskbar), over the floor, for as long
as it shows. Whoever stands on the floor where it comes up goes up with it, and back to the floor when it goes,
gliding from one height the host tells to the next. A host that knows for every picture where the bar is in it says `inStep: true` on its
surfaces for as long as it moves: then they are right on it (the desktop does, for a Mac's Dock: `desktop/app/slide.js`). With `weight: 0` nobody picks it on their own. What a host offers on it with the same
`ownerId` (`kind: 'edge'`, a Dock's icons) goes along with it: when one of those is gone, whoever was on it is on the bar's top, or goes to the floor with the bar.

A fall ends on what is there when it gets there (`fallOn` in `engine/travel.js`): the highest surface below its feet
that it can land on, looked for in every frame, so a window that comes in under it catches it, also one that rises
faster than it falls, and when what it was falling to goes away it falls on. This holds for a plain fall, a
parachute and a companion's own way down. One of the two that it takes on its own to get somewhere goes past what
was there when it set out, and only what comes under it on the way catches it. Any other way to travel flies over
everything. Lines of text and the insides of bars catch nobody.

`layered: true` is for a host whose windows really lie over each other, as a desktop's do. A window in front of the one a companion
is on is then in front of the companion, too (`engine/cover.js`):
- **Drawing.** It is drawn cut off at that window, with all it has with it: its things, its speech bubble, its little ones, what flies off
  it, the snow on it. It is seen again when the window goes. On its way (a hop, a flight, a fall) it stays behind the windows it set
  off behind until all of it has been clear of them once, and is in front of everything from then on until it arrives. In a person's
  hand and up in the air it is in front of everything, on somebody's head it is behind what that one is behind. The floor is where `floor.z` says.
- **Clicks** go to that window: `hitRegions` has no parts there, and `exact: true` on the parts beside it, which a host makes no larger.
- **Big attacks.** From when one goes off in a duel (an ultra) until that duel is over, everybody it is about
  and all they have on the screen is in front of all windows. After it each of them goes back behind a window only once clear of it, and moves on to where it can be
  seen. Clicks there are the window's all the while. `attacksInFront: false` in the world switches this off, also in the middle of one.
- **It stays there.** Covered, all of it, it goes on living where it is, by itself, and nobody picks it for anything together. After two
  minutes in one go it comes in again over the nearer side of the screen, if there is a place where it can be seen; an evil one does at
  once, and a Show me brings it out first (`runtime/sight.js`). Half covered it lives as always.
  In Ambient and Relaxed it doesn't leave the screen for that: it walks out along what it is on, to where all of it has room with 3 points
  between it and the window, when that is at most 300 points away (`besideWindows` in `engine/mode-trips.js`), and else goes quietly to another place. So
  does one there that a window covers in a world without `layered`.
- **Nobody gets there.** Where the windows in front would hide half of its body or more, at the size it has there, a surface takes nobody (`hiddenOn` in
  `engine/cover.js`): not in a fall, not from a person's hand (`byHand` or not), not on a trip of its own. The one it is on, or was on just before without a person taking it up, still does.
- `inspect.behind()` says whether anybody is cut off by a window in the world as it is now, for a host that draws fewer frames while everybody rests.

An occluder with `cuts: false` is one that is larger than what a person sees of it (a Dock's strip): whoever it hides goes somewhere else,
as without `layered`. Without `layered` a companion is always drawn whole, and goes somewhere else when a window covers it. A web page has none of this, and the website's script
nothing of the code (`web/build.mjs`).

`ceiling` is the first row of the screen where companions show. With it, one general rule holds for
every surface, whatever it is: a companion only takes one, and stays on it, while its whole body and
its hat are below the ceiling (`clearsTop` in `engine/companion.js`, part of `fits`; the floor always
counts). When a surface rises too close to it (a window zoomed or gone full screen), whoever is on it or
walks along it goes up with it that far and falls from there, if it is its window's top edge, and else, like whoever is
on the way to it, falls from where they are. Open air ends there too. A host
whose screen starts at its top row gives `ceiling: 0`; without it nothing changes.

`over` is what is no window to stand on or hide behind, but is meant by a press there: a palette or a small player that an app keeps in
front of all windows. We are drawn over it, so its presses come to us. `overIn({ x, y, width, height })` in `engine/world.js` is true when one of
them overlaps that box, and a thing that can be grabbed asks it to leave them their place. Only the desktop app on a Mac gives any (`desktop/README.md`,
On macOS): on Windows such windows lie above our overlay and get their presses themselves, and in the preview and on a website there is nothing
between the page and us.

Companions that float (`airborne` in `engine/catalog.js`) fly around in open air now and then
(`engine/wander.js`): wherever their whole body is on screen, between the floor's ends, above the
floor and off every occluder. A snapshot with `air: false` says there is none at all for now (the
website while a modal dialog is open). Up there a companion can rest on a spot of its own, a
one-point ledge of kind `'air'` with no owner; a host that places companions itself treats it as
it would furniture (the website's Still puts it on the page's own spots).

The idle picker in `engine/acts.js` calls `idleFitsRoom` (`engine/idle-room.js`) to check a
measured idle against both sides of the viewport, even on the floor. The measurement includes
the moving body and props. Some props travel farther than the largest possible body box.
On surfaces without `room` these moves remain available in the middle half of the viewport.
When a surface reports `room`, the whole measurement must also fit above the surface and
between `x1` and `x2`, and the picker skips missing measurements. If none fits, `dwell()`
continues its ordinary small fidgets. An ability can check its own room, as a balcony does and an
animation that somebody made for the companion (`engine/room-here.js`): it isn't in the table, and
two squares over the end of a surface without `room` are fine for it.
In Ambient an idle with a calm way does only that one, so it needs only that one's room: `small` in
the table, measured by itself. Everywhere else either can come up, so the whole measurement counts.
Explicit host and preview commands bypass the idle picker.

### Measuring idle reach

`engine/idle-reach-data.js` is generated, in companion pixels relative to the original spot's
feet. Regenerate after changing designs, abilities, drawing or the measuring tool:

```sh
node tools/idle-reach.mjs
node tools/idle-reach.mjs --only duck   # just this one, into the table there is
node tools/idle-reach.mjs --check
node tools/idle-reach.mjs --check new.js   # and when it doesn't follow, the right table goes there
node --test tools/idle-reach.test.mjs
```

Companions made from a plan (`"plan"` in the design, `engine/plans.js`) share one entry under the plan's
name, measured on the one with the largest outline the plan allows. `--only` leaves the table's stamp as
it was, so `--check` still asks for a full run.

Only Node 22+ is needed: no browser, server or dependencies. The tool runs real abilities,
morphing, `drawCompanion`, `drawStage` and `drawStageFront` on a pretend clock, in the order used
by `preview/gallery/sheets.js`. It shares the gallery's seeded random generator; the gallery
keeps the same random sequence. A recording canvas tracks affine transforms, clipping and
offscreen drawing bounds. Bounding boxes conservatively overestimate rotated ink/clip shapes.
Unknown drawing operations fail instead of silently disappearing.

The structural rule is: **all body and stage prop ink counts**, including jumps and props
unfolding; **the particle layer does not count**. Hearts, sparkles, zzz and puffs belong in
`engine/particles.js`; a persistent scene object belongs in `stage.props`, even if it fades at
the end. The rain cloud is a prop and counts. Particles still draw into a separate recorder so
their cleanup and random consumption follow the live renderer.

For every companion × idle × geometry-changing skin × persistent form, take the maximum over
32 deterministic seeds (four at scale 1, four at 8, twenty-four at 4), alternating standing and
sitting starts (other resting poses are skipped on measured spots). Sample every 16 ms through
completion plus 256 ms, round outward, and add one companion pixel for
sampling/rounding/antialiasing. Use the larger left/right reach on both
sides, since moves can choose direction from available space. These are conservative sampled
envelopes, not proofs over all random values: 32 runs miss an independent 30% branch roughly
once in 90,000. A regression test covers the runaway wheel branch; increase seed coverage for
rarer branches. `--check` reproduces the data and a source hash covering all engine code and
designs, so even a new branch with unchanged sampled bounds requires regeneration.

The fixtures have one companion and one surface. The generator follows ability helper imports
to flag cast-dependent (`solo`) and topology-dependent (`local: false`) code. Solo envelopes
are used only without another visible companion; topology-dependent moves are skipped on
measured spots. This errs toward fewer idles where a group, another surface or a window
ceiling could change the reach; a solo no-op cannot stand in for a group's drawing. Unmeasured
spots have no such restriction.

Runtime scales the envelope by the largest of current `s`, its unshrunk scale and screen scale
(some summoned props use those). Shared hats add their measured height in every direction to
cover rotation; `heightOf` still checks body fitting too. Room is known only across the offered
span: a drawing that spills sideways is skipped, even if there might be free space beyond it.
Existing ability width checks stay. Blockbump's own room check stays for explicit calls; the
autonomous picker also applies the generated rule.

The floor can say where companions may stay on it: `rest: [[x1, x2], ...]`, the stretches with
nothing under them (a web page's side margins). They walk across the rest of it, but don't stand
around, sit, nap, pull out a bed or the deck chair, or throw a party there; one that lands there
(dropped, falling) moves on. An empty list means nowhere; without `rest`, the whole floor. With
nowhere else to go either (a page under a dialog), a companion fades out where it is and fades back
in at the first spot that turns up.

A world that finds something of its own that nobody may stay over gives `busy: [{ x, y }, ...]`: points on
the screen (the website: where a control of the page takes the click), each standing for its whole pixel.
Companions pass there, but choose no place and no open air where such a point would be within their body,
and one that rests where one turns up moves on after a moment (`restless` and `moveOn` in `engine/acts.js`),
also out of something it does by itself; a nap, a Show me and what it does with others go on. Its body is
one box for all of that (`bodyAt` in `engine/companion.js`): the same at a place whatever it does there,
as wide and as high as it is drawn while it just stands, with its own hat, and with its legs under the
edge only while it sits. What it is drawn with for a while (a stretch, a nightcap, an arm up)
is not part of it, so nothing it does by itself can make it leave; a host that minds what is under those
too asks about the box it is drawn in (`restBox`; the website gives its clicks up there). `boxesAhead`
is what to look under before a companion is there: its body where it is going, and under the edge where
it may sit down, so that it walks on or stays standing instead of settling and leaving. Where such a
point is known right under an edge, one only stands on that edge, for as long as it is known.

With `keepFree: true` on the snapshot nobody stays over text, controls or pictures (`engine/occupied.js` and `engine/keep-free.js`; the desktop app's switch
Keep text free). `busyIn` in `engine/world.js` asks for that beside the points above, so it holds for the same box and everywhere the
points do: for a place somebody looks for, the end of a walk, a bed or a chair, open air, hanging by the feet, a party on the floor,
and for whoever comes to rest somewhere without having looked (dropped, fallen, come in from a side, there at the start).

- **Occupied** is all of a window that shows (`occluders`, also one with `walkable: false`), whatever lies in front of all windows
  (`over`) and what is on the desktop: `icons`, and the occluders at `z: 0` (widgets). An occluder with `cuts: false` isn't. The floor
  counts as in front of what its `z` says, or of nothing.
- **Free** in a window is only the `room` above a surface in it, from its `x1` to its `x2`, for whoever is on that surface (and three of its
  pixels below, where its legs hang, unless it says `sit: false`), but not where something of `over` lies on it; a pill is free as a whole. A surface without `room`
  has none, and neither has one with `byHand: true`, which a host also says of a place that it isn't sure of any more. The icon or widget
  it is on is no obstacle to a companion: an icon with the `id` of that surface, an occluder at `z: 0` with its `ownerId`. (An icon's
  surface needs an owner among the occluders, at `z: 0` and with nothing to it: one whose owner isn't told is behind everything, and
  whoever is on it covers nothing.)
- **One that covers something** goes to the nearest free place, on the same surface or another one, once that has been so for half a
  second and no window has moved for as long (three seconds on a `byHand` place, ten while windows never stand still). A nap, a duel, a
  Show me and what it does with others end first. One that only its legs make cover something stands up instead.
- **With no free place at all** it fades out where it is, once, and is out of sight (`runtime/keep-free.js`): as one at home, so nobody
  picks it for anything, but still in the cast and in `getOptions().companions`, and a Show me brings it out for as long as that takes. It looks again when the
  world, its size or where the others are has changed, and fades in at the free place nearest to where it was. One that is put on screen
  with nowhere to stay is out of sight from the start. `leave` answers at once for one that is out of sight, and `enter` lets it come in where there is no place either.

Without `keepFree`, `icons` changes nothing, and none of this is worked out. The website's script has none of the code (`web/build.mjs`).

A world can also offer undersides, where a companion hangs by its feet (a bat roosting):
`undersides: [{ id, ownerId, x1, x2, y, room, scale }]`, such as a window's bottom edge or under a
title bar. `y` is the edge it hangs from, `room` the free height below it, `scale` as on a surface.
The preview offers its windows' bottoms, under their title bars and under the parts of text lines
that stick out past the next line; the desktop app offers its windows' bottoms (and a taskbar's at
the top of the screen). Without `undersides`, nobody hangs and those companions sleep where they are.

A world can also say what color is behind a point of the screen: `colorAt(x, y)` returns
`'#RRGGBB'`, or null where it can't tell (an image or a gradient there), or a promise of either (a
host that has to ask another process). It's asked now and then, never every frame (the octopus's
camouflage asks once, just beside itself, as it starts); `colorAt` in `engine/world.js` waits at
most 1.5 s for the answer, and anything else counts as null. The preview answers with its windows'
backgrounds and the desktop's gradient at that point, the website with the background of the page
element there (`backgroundAt` in `web/page-scan.js`, skipping its own overlay). Without `colorAt`
(the desktop app, for now), a camouflaged octopus turns half see-through and shimmers instead.

`world.subscribe(changed)` optionally returns an unsubscribe function. The runtime also reads
a snapshot each frame, so live geometry keeps up with moving windows. A floor is always
available, by default at viewport height minus six pixels. Its `weight` (1.2 by default) is how
much companions like it next to the surfaces' weights; a world whose floor lies over content (a
web page) gives it less. Between them chance decides, and a place counts less the closer others are to
it or are going to be (`roomAround` in `engine/apart.js`), so they spread over the screen. Without a home the whole width is
available and the sandcastle is absent. `goHome` does nothing; companions still roam normally.

Optional `world.writing` supplies `{ ownerId, caret, answer(text, runToken) }`. `caret` is a ledge
with `geom()`. Writing belongs to the host: the preview's implementation lives in
`preview/writing.js`. Without writing, answering thinks and hops in place; Clippy and Rubber
Duck use other text surfaces or offer help/listen where they are when there is no text.

## Input, clocks and host extensions

`input.subscribe(handler)` returns an unsubscribe function. Signals are `move`, `down`, `up`,
`cancel` (with `x`, `y`, `pointerId`), `key`, `activity` (the wheel, then with `{ wheel: true, x, y }`, or a press anywhere, right before its `down`), `idle` (with `ms`) and `out` (the
pointer left this page or screen: none here until it moves again). A host that knows the whole computer's input can give `worked` with `idle`: ms since the last
input that wasn't a move of the pointer nor a press on a thing. A `key` that only stands for some input somewhere has `guess: true`: it wakes sleepers and isn't counted as work. A `move` also says what pointer
it is (`pointerType`: `'mouse'`, `'pen'` or `'touch'`) and whether a button is down (`pressed`). One to where the pointer is already
(less than a pixel away, and no button changed) may come at any time: the pointer rests on, and that is no input. A `down` can say which `button` it is, as the browser counts them (0: the
left one, or a touch, also assumed when omitted). Companions ignore other buttons. A thing that gives way (below) steps aside for them. A
`down` handler returns who took the press: the companion's id, `{ thing: id }` for a thing (below; with `over: true` the press is
used up and nothing is in the hand), else false; a
browser/native adapter should then prevent the host click and retain capture until release or cancellation. Only a
companion can be handed to another screen. An input with `release(pointerId)` is asked to let go of a pointer
whose button is still down, when the thing it held is taken out of the hand; it may be asked twice. A `move` of a pointer that holds something,
with `pressed: false`, ends that as `cancel` does: its release was somewhere the page couldn't hear. (Safari can say so of the last moves before a release: `input.js` waits a tenth of a second for that, and until then a new press is refused, as whenever something is in the hand.) A `cancel` or a second `up` after a pointer's `up` changes nothing. Idle counters can come from the OS.

Pointer play (`engine/pointer.js`) runs on these signals: the runtime feeds every one to it, a
companion with the switch on plays only while the pointer is calm, and a key, click, scroll, held
button or purposeful move stops it at once. A touch can't hover, so touch moves start no play. Each
signal updates a few numbers and a two-second trail, and resting companions do a few comparisons a
frame: no extra frames are drawn while nobody plays. One thing comes closer to the pointer than a companion does: a snowball that bursts right beside its tip, on its thrower's side (`engine/weather/teasing.js`), at most three times in a snowfall. It begins only with a pointer that rests while nobody works, and any work ends it at once; the pointer may move on meanwhile, and then it is missed. Only the pointer's position is used, never what
is under it. The desktop app sends the cursor to the page of the monitor it's on (with `pressed`, and
a press or release even without movement) and `out` to the others, so a pointer on another monitor
is out of this one's reach.

An optional `clock` supplies `now()`, `requestFrame(callback)`, and `cancelFrame(handle)`, and hears with
`onError(error)`, if it has one, what goes wrong in a frame or a timer (else it's written in the console).
The runtime wraps it in a pauseable scheduler. Engine animation uses `clockNow()`, `frame()`
and `later()` from `engine/clock.js`; Ticki's wall clock stays real. The gallery uses its own
pretend browser clock directly, without creating a runtime. `?timer` is a preview option.

For host scripts that need engine actions, `runtime.commands` exposes `run`, `runPair`,
`runGroup`, `startParty`, `startDuel`, `turnEvil`, `bringTogether` (Parties and games a host brings later, above),
`startShower` and `moreSnow` (Weather, below) and `setBusy(id, on)` (chat suppresses games).
`run(me, script, { clicked })` is for something a click answers: while that run goes on, each click on the companion asks
`clicked(pressedAt)` (when its press began, on the animation clock), and where that is true nothing else comes of it (no `click` event, no hop). Until the script is over the others leave the
companion where it is: nobody takes it along or sends it aside, and no snowball hits it. (Not in the website's script.)
`startDuel(a, b, { plan, wins })` is for trying something: what is settled in a certain way instead of being drawn, and how many wins of the
gods are taken as given (`atTheBow` in `engine/who-wins.js`; `{}` for neither). Such a fight isn't counted.
Only one pair can duel at a time, including preparation and a last resort shown on its own.
Another pair's `startDuel` does nothing and its Show me answers `partner`. Asking a fighter to
change partners interrupts the first duel.

`runtime.commands.invite(id)` brings somebody who isn't on screen for something the host is about to start (not on a website): a visitor as for a
Show me, so neither the saved list nor the menu hears of it, but it lives like the others until `seeOff(id)`. Load it first (`ready`). True if it is
here as one. Seen off, it leaves as a Show me's visitor does, once what it does with others is over. One that was put on screen or that a person picked up
meanwhile stays. Known limit: picked up, it isn't in `getOptions().companions`, so a host's menu shows it as off; switched on and off there, it goes.

Set `options.mode` at startup to `ambient`, `relaxed`, `lively` or `wild`.
`runtime.commands.setMode(mode)` switches modes and stops automatic actions the new mode
excludes. Pass `{ gently: true }` as the second argument to let those actions finish.
`runtime.inspect.mode` gives the current mode. On a change, the `mode` event carries the
new name. Repeating the current mode returns `true` without an event. An unknown name
returns `false`. A runtime started without a mode reports `null` and returns `false` from `setMode`.

A companion can have a mode of its own: `ambient`, `relaxed`, `lively` or `wild`, or `still`, which is what the activity level of
that name is without a mode. `options.looks[id].mode` gives it at startup, and
`runtime.commands.setModeOf(id, mode, { gently })` changes it, with `null` for the screen's. It takes effect at once, as the
screen's does: what is too much for it now ends, also what it does together with others, and what the others do without it goes
on. (Still stops it where it is, `gently` or not.) Any id is taken, also of a companion that isn't here: its mode counts as soon as
it comes, and again when it was removed and is brought back. It returns `true`, or `false` for a word it doesn't know and on a
screen without a mode. `runtime.inspect.modeOf(id)` tells it, `null` for none. The runtime never saves it: that is the host's. A
change of one that is here says so with a `companion` change. It also ends a level that a page wanted of it for now (`forNow`).
Until then that level counts before its own mode: `still`, or anything else to have it move.

With a mode on the screen the activity levels count for nothing, neither the screen's nor a companion's own, and
`activity()` in `engine/activity.js` gives `normal`. Neither does the saved `together`, `never` included: the mode has a pace of its
own. Of the option `gatherings` that a host gives at creation only `never` counts, and the rest is the mode's. All of them stay saved. With `reducedMotion` a
companion keeps still as long as nobody has chosen a mode, for the screen or for that one. The host says whether somebody has:
`options.modeChosen` at startup, and `chosen` in the second argument of `setMode`, also when the mode stays the same. Left out,
it is a choice.

In a mode whose row in `engine/mode-rules.js` has `travel.steps` (Ambient) a place too far for one trip becomes a companion's goal
(`engine/mode-steps.js`), and it gets there in steps over what lies between: along a surface, a short way up or down, a few seconds'
rest, on. `engine/steps.js` works the steps out, anew each time. One goal at a time on the screen; whoever has been on the floor for 20
minutes comes first. A goal ends with its window, with the mode, when its companion is taken somewhere else, and after 5 minutes or 16
steps. A step up or down is a small move of the companion's own, if it has one (`SMALL` there; a new ability that stays small goes on that
list), or a drawn one that is small, or a jump (`engine/abilities/highjump.js`). An ability that is too big for Ambient as it is can bring a
small way of its own for it, as `calm` (`warleap.js`, `scatter.js`). Known limits:

- Where nothing lies between, one step can be a long jump.
- Text that appears under a companion while it is in the air: it lands there and goes off it within seconds, as in the other modes.
- One that joins others in the middle of its way keeps its goal until the 5 minutes are over, so the next one may wait that long.

Where it goes there is `engine/spread.js`: the more crowded its place is next to a free one elsewhere on the screen, the likelier that is its
next thing to do. Crowded counts between every two (how near they are for a screen of that size, and whether they are on the same bar), so they
come to rest once they are spread over the screen. Nothing else starts a trip, no clock and no window that opens: a place counts by how much of
the last minutes one could stand there. Who stays in one place for long wants to leave it a little more. What moves, and how often, tell
`tools/mode-minutes.mjs` and `tools/spread.test.mjs`. In all modes that keep trips small, whoever has ways of its own goes by those, also where a
trip has to be; the general ones (the jetpack and so on) are for who has none.

This and `setModeOf` are not in the website's script. There a companion's own mode comes from `looks` alone.

`runtime.inspect.whyNot(id, what, { mode, screen })` says why a companion doesn't do something by itself,
without playing it, for a menu. It asks the rules that decide when the time comes, works on a runtime that was
never started and for companions that aren't on screen, and costs next to nothing. The answer is a list with all
that stands against it, in this order, and it is empty when nothing does:

- `{ why: 'still' }`: it keeps still. Then this is the only one.
- `{ why: 'one' }`: switched off for this companion.
- `{ why: 'everyone' }`: switched off for everyone. Snow and Pointer play in Ambient are a choice of their own
  and off until it is made, so there it is this one. So are parties, games and fights where `gatherings` is `never`.
- `{ why: 'mode', mode }`: that mode doesn't have it. For what companions do together the screen's mode counts as
  well as the companion's own, and the screen's is named when both are against it; for the rest its own does.

`what` is the id of a switch (a way to travel, something it does, one of its attacks, an animation somebody
made for it), one of the moments of such animations (`walk`, `sleep`, `attack`, `win` and so on), or `ultra`,
`beds` and `basketball`, which have no switch. What only comes with something else is out when all of that is: an
attack when bugs and fights both are, one that is only for duels when fights are. A way to travel counts as there
when a short trip, a fall or the way back up after a long time on the floor can still bring it. With `id` null it is about the whole screen: `parties`, `fights`, `bugs`, `evil`, `pointer`,
`weather` or `basketball`. `mode` (a companion's own: `ambient`, `relaxed`, `lively`, `wild`, `still`, or null for
as everyone) and `screen` ask about modes that a menu is only about to set; left out, those that are on count.
Without modes only the switches and Still do. The answer is null where nothing can be said: no such companion,
its moves aren't loaded, it can't do that at all, there is no weather here, or the pictures of an animation
don't go with the skin it wears. The scripts for websites and the site don't have this question.
Asked by a name with a colon in it (`idle:onsen`) it answers by the switches of each mode, with other reasons: see below.

Each thing that a mode can switch by itself has a name, and `engine/mode-names.js` is the only place where names are made. A menu asks
by them (below), and nothing that a companion does goes by them yet. They need no runtime, only the design as it runs:

```js
nameOf(capybara, { kind: 'idle', id: 'onsen' })    // 'idle:onsen', and the same for { kind: 'snow', id: 'onsen' } and { id: 'onsen' }
nameOf(ares, { id: 'attack.hoplite.warcry' })      // 'attack:hoplite.warcry', also before his abilities are loaded
nameOf(ares, { kind: 'walk', id: 'profile' })      // null: that has no switch
namesFor(capybara)                                 // [..., { name: 'idle:onsen', size: 'playful', events: ['snow'], bySize: true }, ...]
sizeOfName(clock, 'idle:alarm')                    // 'playful', and with a friend (true as the third) 'big'
eventsOf(ares, 'epic:wrath')                       // ['fights']
known('idle:nobody')                               // false
```

- Whatever has an id in the catalog is `does:<id>`, a general way to travel too (`does:jetpack`). What a design brings along has its
  kind before it: `idle:`, `travel:`, `snow:`, `attack:` (one of several), `epic:` (a last resort) and `play:` (drawn by somebody).
- One thing has one name, whatever it is for. How one sleeps, plays with the pointer or makes its only attack has none: `does:nap`,
  `does:pointer`, `does:fight.duel` and `does:pests` say already whether it does. The ready dances have none either.
- An attack that isn't there any more (`attack.hoplite.missing`, in an old choice) still gets a name from `nameOf` until the ability is
  loaded, and null after. So whoever saves names before that asks `known(name)` again once it is loaded. A name that is unknown then may stay:
  nothing goes by it. `known` is null only for an attack whose ability is still to be loaded, and false for one that no ability has.
- null is "that can't be told before its abilities are loaded", undefined "this companion can't do that". A size is null for attacks, dances
  and the rows that stand for all an event brings.
- `bySize` is whether its size's switch stands over it. What only comes with an event (an attack, a snow game, a nap) goes by that alone,
  and is on no size's list. `events` is what it can serve at all, not whether it may now: that is `whyNot`'s.
- A choice saved for a nap, a ready dance or file basketball before there were names counts for nothing (`hasSwitch` in
  `engine/catalog.js`), though `nameOf` has a name for two of them.

The sizes are in `engine/mode-sizes.js`, a line for each ability: what a person would call it, `calm`, `playful`, `big` or `epic`. The `size` in an
ability's own file is another one, by which the rules let something begin. A new ability needs both, and `node --test
tools/mode-names.test.mjs` fails for one without a line, and for one with several attacks that isn't on the list `SEVERAL` in
`engine/mode-names.js`. Something that gets another name leaves the old one in `RENAMED`, and nothing else may have that again.

What a mode is stands in its row in `engine/mode-rules.js`: `row('relaxed')` gives `{ on, may, much, travel, clocks }`, each field for one question,
and its head says what each is. `on` is what is switched on at first, the seven events and the four sizes.

`runtime.setModes(saved)` takes what a person changed about the modes, all of it at once and in the place of what it was told before:

```js
runtime.setModes({
  lively: { on: { fights: false }, its: { size: 3 } },                  // for a mode: events and sizes, and what else is the mode's own
  of: { ares: { lively: { 'attack:hoplite.warcry': false } } },         // for one companion, in a mode
  all: { lively: { 'does:think': false } },                             // for everybody, in a mode
  taken: true,                                                          // the switches from before are in here
});
```

What isn't in it is as the mode comes. Modes, names and fields that it doesn't know stay in it, and one that is broken counts as not there, alone.
Every runtime of a host needs it, also one that is only there for a menu: at the start, and after each change. **It isn't in force yet:** as long as
`MODES_IN_FORCE` in `engine/saved-modes.js` is false, or `taken` isn't exactly `true`, the switches from before count (`does`, `events`, the snow, Pointer play in
Ambient), the same in every mode, and everybody does what they did. A test puts it in force with `setModes(saved, { inForce: true })`.

These answer from what was chosen alone, also on a runtime that was never started and for companions that aren't on screen. None of them asks whether
there is room now, or whether something's time has come.

```js
const { inspect } = runtime;
inspect.modes()                                        // what is in force, in the form above, with every event and size of the four modes
inspect.given('relaxed')                               // { on: { calm: true, …, fights: false } }: as the mode comes
inspect.tickOf('ares', 'idle:warcry', 'lively')        // { on: true, by: 'size' }: its tick, before anything above it
inspect.whyNot('ares', 'does:fight.duel', { mode: 'lively', screen: 'ambient' })       // [{ why: 'screenMode', mode: 'ambient', event: 'fights' }]
inspect.keepsOne('ares', 'lively', 'attack:hoplite.thrust')        // ['fights', 'bugs']: it is the last one for both
inspect.sizeOf('bit', 'idle:poppixel')                 // 'calm'
inspect.eventsOf('ares', 'attack:hoplite.thrust')      // ['fights', 'bugs']
inspect.canAt('bit', 'epic')                           // false: it has nothing of that size, whatever is switched
```

- null is "that can't be told yet" (its abilities are loading, or a drawn animation doesn't go with its skin) or a mode there isn't, undefined "this
  companion can't do that".
- `by` is `hand` (this companion's own), `all` (everybody's), `size` (its size's switch) or `given` (as it starts).
- `whyNot` has all that stands against it, in the order in which the rules ask, `[]` when it may: `{ why: 'still' }` alone; `{ why: 'event', event, mode }`; `{ why:
  'screenMode', mode, event }` for parties, fights, evil and snow, which the screen's mode has to have as well (for a game of basketball `size` in
  place of `event`, or `name: 'does:basketball'` where it is the tick under Everyone in that mode); `{ why:
  'row', event, name }`, where the companion's own row for the event is off (`does:fight.duel` over its attacks); `{ why: 'one' }`, its own tick; `{ why: 'size',
  size, mode }`, also over the tick of a last resort; `{ why: 'lessFlashing' }`. Each names a switch that is off now. Of each event there is only the first
  that keeps it off (its switch in the companion's mode, in the screen's, then the companion's row), so the next one can show once that is on. One that starts off for this companion (a
  general way to travel, or a drawn animation that is switched off in its own file) gives its size first, if that is off as well, and then `one`: ticked it comes, whatever its size.
- With an attack that somebody drew, which comes for every bug, its others are for duels alone, and one that is only for bugs is something it can't do.
- One attack always stays for fights and one for bugs, each by itself. Where none that can be used is ticked, it is the first the companion has.

While it snows because somebody asked for that (a shower for now), in a mode whose Snow is off, whoever asks adds `snowing: true` to the modes: until that is over
Snow counts as on in the screen's mode, and they play in it. As long as the switches from before count nobody has to: `startShower` and `moreSnow` bring
snow only where it is chosen, and there it is on anyway.

One place decides all of this, `engine/mode-verdict.js`: `mayDo(me, what, { mode, screen })` is true exactly where `whyNot` is empty. It also takes what the
engine calls an action (`help`, `hunt`, `shareBed`), and with `event` in its last argument it is about that one alone: whether an attack may come in a duel, or for a
bug. Its head has the rules and what is different from them.

An automatic `think` is a small action. It checks the mode and action switches before
the companion looks up or shows a thought bubble. A Show me request can still play it
when automatic thinking is off.

Pointer play in Ambient is off by default. A host that starts with a mode can use
`runtime.setOptions({ pointer: { calm: 'on' } })` to allow small and medium pointer play in
Ambient. Use `'off'` to switch it off or `''` to clear the choice. The runtime saves the string
as `pointer.calm` in the host's storage and reads it at startup. The current choice is
`runtime.getOptions().pointer.calm`. To relay a change from another screen or tab, call
`runtime.readPointer({ calm: savedString })` with the stored string (or `''` for a removal).
A relay applies the change without writing it back. The companion's own mode takes precedence
over the screen mode. The everyone and companion Pointer play switches still apply.

A host with one runtime per screen (the desktop app has one per monitor) moves companions between
them with these commands (`runtime/edges.js`); carrying settings along is the host's job
(`getCompanion` there, `setCompanion` here):

- `leave(id, side, { quiet })`: a free companion goes off screen over `'left'`, `'right'`, `'top'` or
  `'bottom'` its own way (it walks, rolls or hops along the floor, flies up, hops down) and is
  then off this runtime. Resolves to the point it left from, or `null` when it stays (busy, in a
  game or party, held, asleep, or interrupted on the way). With a mode the whole way out,
  including any approach to the floor, must fit before the companion moves. In Ambient it always
  stays, even when already out of sight. A change to Ambient before removal also returns null.
  With `quiet: true` its mode and its way don't keep it, in any mode: where it can't go over the edge, it goes with a
  puff from where it is, as when it is taken off the screen. It stays all the same when it is busy, between two steps of a far trip in
  Ambient, or while somebody else has the turn for something as big as its way out.
- `stays()`: whoever is on the way out stops where it is and stays; its `leave` gives `null`. For a host that is about to
  stop the runtime: otherwise it goes on to the edge once that runs again.
- `idle(ms)`: how long ago the person last did anything, for a runtime that is stopped and so hears no input (`idle` events, above): what
  `weatherNeeds()` says depends on it.
- `enter(id, { side, at })`: it comes in over that side, `at` 0..1 along the top or bottom: along
  the floor from a side, falling (with its parachute) from above, jumping up from below.
  Once it has left, the receiving mode never refuses it. Ambient and Relaxed choose a quiet
  arrival from the first move. With `{ spot }` instead it starts settled at that spot, ready to draw in the same frame.
- `hold(id, { x, y, pointerId })`: it is on screen held at that point by that pointer, as if
  picked up there, follows the pointer's `move` events and drops on `up` or `cancel`. Let go, it
  goes to what is nearest to its feet: up onto a surface across its body, between head and feet, or
  down to the next one below. Only surfaces it can land on count (`landsOn` in `engine/companion.js`:
  it fits there, and there is room for it between the ends); that holds for every fall.
  Whatever was in the hand is let go first. While the runtime is stopped nothing comes into the hand: it is dropped there, and `hold` gives false.
- `drop(id, { x, y })`: let go at that point, as if it had been held there until now (its release came before it could be shown).
- `remove(id)`: off screen at once, without a puff (handed to another runtime). Both `remove`
  and a successful `leave` cancel an earlier request to put it on this screen that is still loading.

The host tells every runtime of the modes companions have of their own, also of those on another screen (`options.looks[id].mode`,
`setModeOf`): a crossing doesn't carry them.
A crossing carries no timers. Dragging uses the hand commands independently of automatic departures.

`runtime.inspect` exposes engine companion handles, cast, state, fight and game clocks, props and `free(me)`
(on screen, idle, awake, not held or at home) for the panel, the preview tools and the website host.
`keepsGoing(me)` says whether an Alive change leaves the current action in place. The website's
Still leaves those companions where they are. These are live engine objects. Use settings methods for saved changes.
The preview keeps its `window.__companion` console handle. Bundling, page discovery,
visibility/reduced-motion policy and CSP are the website host's work (`web/`); desktop input
regions belong to the desktop host.

## Clicks

A companion takes a click on a part of it that can be seen, up to 4 pixels beside it, or in a gap of
up to 8 of its own squares between two such parts. Where nothing of it shows, it takes none, whatever
its drawing says: a companion somebody made never blocks clicks on what is under it.

`engine/clickable.js` works that out for each frame from the squares it was drawn with (those at least a
quarter opaque), in cells of 2 x 2 squares: at most 24 rectangles, usually about five. A drawing that
would need more (a large X) gets cells of 4 x 4 squares, or of 8 x 8, so that all of it that can be seen
still takes clicks, and up to three or seven squares more beside it; it goes back to smaller ones once they
would have done for 12 seconds. `drawCompanion` keeps them in
`me.hit`, turned as it is. `runtime.input` asks them for the companion under a press, the one in front
first, and a `down` returns its id (or false); `hitRegions` sends the same parts to a host that has to
know beforehand. `me.bbox`, the box around all of its body, is for everything else (particles, where a
bubble goes) and says nothing about clicks.

While a companion stays put, a spot that took clicks goes on taking them for 12 seconds, as long as it is at
most 8 squares from something of it that can be seen now. So an edge that comes and goes, whatever makes it do
that, doesn't switch on and off under a still pointer. That ends as soon as it moves or is turned.

Known limits:

- A square in the color of the background counts as seen, and so does one with a light tint on it.
- Dots that can be seen up to 8 squares apart take clicks like a filled area, as the gaps between them
  are closed. A cell can take in one square more than what can be seen.
- Nothing further than 160 squares from its feet takes clicks (112 while it's turned: it isn't drawn
  further out then). Of a drawing in more than 24 pieces so far apart that cells of 8 x 8 squares don't
  bring them together either, the smallest take none.
- An arm or leg at an angle counts as the squares it covers, roughly. Of a turned companion the parts sent
  to a host are the boxes around the turned ones, so on the website and the desktop it takes the corners
  of those boxes too, where nothing of it is.
- An edge that stays away for longer than 12 seconds, or swings further than 8 squares from everything that can be
  seen, does switch under a still pointer each time it goes and comes back. (None of ours does.)
- The check of a design looks at its drawing from the front. One that is see-through from the side, or in a picture of its
  idle animation, passes and can't be seen then; it takes no clicks either.
- Where a companion turned to its other side or changed its look in its place, the old one's edge goes on taking
  clicks for up to 12 seconds.
- While a companion plays with the pointer, a click where the pointer is on it goes to what is behind it: after a flier has landed there, for up to
  three seconds.
- What isn't drawn with its body takes no clicks: a drink or a file in its hand (`pose.hold`), a parachute, a
  thinking bubble, a prop. What a block arm holds (a spear, a shield) is part of the arm and takes them where it can
  be seen.

## Things that can be grabbed

A person can grab things that aren't companions, too: the weather's (its `host.things`, Weather, below), and a host's own. A host gets a group
for its things with `runtime.things(failed)`, where `failed(error)` hears what goes wrong in one of them (the desktop app's notice with a
button, `desktop/app/notice.js`; not in the website's script). `runtime/things.js` asks
them, and `runtime/gesture.js` keeps what is in the hand. A click never lands on one by mistake, and no app underneath loses one.

`things.add(thing)` and `things.remove(thing)`, a thing being `{ id, front, box(), down(pt) }`:

- `id`: a name of its own. One added with the same id takes the other's place.
- `front`: it is drawn in front of the companions. A press goes through them in the reverse of the order they are drawn in: things
  in `front`, companions, the other things; of several the one added last. The host's own controls come before all of them.
- `box()`: where it takes a press now, a rectangle `{ x, y, width, height }` or a few, within what is drawn; `null` when it can't be
  grabbed. Asked once a frame, after everybody is drawn, and when it's let go. It isn't asked while it is in the hand, while the
  runtime is paused, or with nobody on screen: then it has none, but in the hand it keeps the one it was grabbed by.
- `down(pt)`: pressed there. It gives what happens then, `{ move(pt), up(pt), cancel() }`, or `null`: then the next one is asked.

**The host has to know the boxes before a press comes,** since it decides whether we get the press or the program underneath. So only a
box that was given out takes one, and the host's is never larger than the page's.

- **A thing that is about to move or vanish by itself gives no box one frame before.** That is its own duty: `box()` answers `null`, and in the
  first step in which `things.open(thing)` is false it may go. (`open`: whether a click can still come for it.) A press that was on its
  way in that one frame is used up: nobody is asked, neither it nor what is below it. While it moves it gives none.
- **One that comes to rest under the pointer** takes no press there until the pointer has left it and come back: the click is
  meant for what was there before. The runtime sees to that, for `box()` can answer as ever.
- Removed, switched off, after an error and while paused it has no box at once, before the next frame.

**One that gives way.** A thing that lies long where people work is in the way of whoever wants what is behind it. With `lets: true` it lets them:

- `things.lets(thing)` has it give way now. Its boxes are gone at once, so what lies behind gets the next press, and it takes none again until 10
  seconds have gone and the pointer has been off it. It stays drawn, and the others of its owner stay as they are. Its owner calls that from
  the `up` of a press that didn't move. (Told so while it is in the hand, it gives way when it is let go. From its own `box()` it can't be
  told so: that answers `null` instead.)
- The runtime does the same by itself for a turn of the wheel over it, when it would be the first to be asked for a press there, and for a press of another
  button than the left: that one is used up, and its `down` isn't asked.
- A press or a turn of the wheel that it gave way to was meant for what lies behind, so it counts as work (`resting()`, below).
- Its part in `hitRegions` has `lets: true`, for a host that wants to be quicker while there is one (the desktop app is).
- Take it away and add it again, and it has forgotten that it gave way.

`placed()`, which any thing can have, is true while the person has just set it down where the pointer is. Then it doesn't wait for the pointer to leave, and
can be taken again at once. (Not after it gave way.) It has to end soon: a thing that was behind a window and is there again when that closes takes the next click
from whoever's pointer rests there. (Or its owner sees to that itself, as the app's notice does after a pause: it's `placed` once it could be read there.)

What is lost even so: the first notch of the wheel and the first press of the other button, which made it give way. Where two of them lie over each
other it is one for each, so their boxes had better not.

**One gesture at a time:** a press on a companion, on a thing, or a companion the host puts there (`hold`). A second press is refused before
anybody is asked. It ends one way: first nothing is in the hand any more, then exactly one `up` or one `cancel`, then the pointer is let go. It's
`cancel` when the thing is removed or replaced, the weather is switched off or fails, the runtime is paused (the desktop also pauses for a locked
screen and full screen) or destroyed, the host puts a companion in the hand, or the system takes the pointer away. What comes for that
pointer afterwards is dropped. A thing that is removed in its own `down`, or stops the runtime there, but gives a hand all the same: that hears one `cancel`,
and the press is used up.

An error in one of these functions of the weather's ends the weather, as one in its own does. `node --test tools/things.test.mjs` checks all of this with a
stand-in (`tools/lib/stand-in-thing.mjs`), `desktop/tests/regions.test.mjs` the way of the boxes to the app, and `desktop/tests/things.test.mjs` the app's page.

## Show me

`runtime.showMe` makes a companion do one of its moves now, once, so the person can see what it
does: the one exception to "companions act on their own" (`runtime/showme.js`). Everything else
they still decide themselves.

- `list(id)` → `[{ key, action, partner, way }]` (`way: true` for its ways to travel, `'down'` for one that only goes down), every Show me it has: one for each action it can do
  (whatever its switch says; `catalog.js`), keyed by the action's id (`'jetpack'`, `'nap'`,
  `'dance.spin'`, its own `'graze'`), and its attacks (`'pests:bug'` and `'pests:glitch'` on the
  action `pests`, `'fight.duel'`, `'fight.evil'`; for one that has several, each of them on a bug, `'attack.hoplite.thrust'`, on an
  action with that same name), parties
  (`'party.host'`, `'party.join'`), and those that
  belong to no action (`action: null`): `'near'` and `'far'`, file basketball, once for each
  (`'basketball.throw'` for one with an arm, else `'basketball.catch'` for one that opens up), and
  where the world has a home `'home'` and `'out'`. The last resort of one that has one (`"ultra"` in its `"fight"`: Ares, Zeus,
  Poseidon, Clawd, whoever is made from a player skin) is `'fight.ultra'`, right after the duel and without an action either: a bow, it lets it loose on the
  other, who goes down and is helped up again. Nobody is beaten, evil or not, and nobody else is struck. A player skin's duel for their beds is
  `'fight.beds'`, after that one and without an action too, there only as long as the host has another player skin to do it with. Playing with the pointer is `'pointer'` (on the action `pointer`): it plays
  with wherever the pointer is. Playing in the snow is `'weather'`, only where the host has weather (below). `partner: true` when it needs another companion the person may pick: the
  duel's foe, the one a last resort strikes, one that catches what it throws, one that throws to it, a host for the party it joins.
  Keys carry no interface text (the menu has their labels). It needs the companion's design (and,
  for the actions that depend on them, its abilities: a host that brings companions later readies
  its moves first, as for its switches).
- `partners(id, key)` → the ids that could take part in one with `partner: true`, best first: on
  screen and free, then on screen, then the others (among equals, those whose switch says they
  play that part, in menu order).
- `partner(id, key)` → the one it takes when none is asked for: the first of `partners`, or for
  an own thing done with a particular friend (an ability's `partners`: the elf helps
  Santa) that friend, the one on screen first. `null` when there's none.
- `play(id, key, { with, what, ultra })` → a promise of `{ played, reason }` once the move is over. When it
  couldn't, `played` is false and `reason` a word for why: `room` (no free spot on screen for it;
  known limit: on a floor so narrow that a way works only from one side of it, one standing in the
  middle gets this too),
  `paused` (the runtime isn't running), `partner` (nobody to take part, or a partner that can't, or a duel while two others are in one: a big attack
  and an attack on another companion count as duels),
  `elsewhere` (it is on another screen), `unknown` (a key it doesn't have, or an attack somebody drew that is gone, or for another
  moment, once what plays it has loaded), `nothing` (the move was
  over before it began: nothing came of it), `replaced` (a newer Show me took it over, or during loading
  someone gave either companion a command, picked it up or took it off, even briefly) or `failed`
  (an error in it or its partner ended it, it failed too often and stays off, or the host couldn't bring
  code it needs: what plays any of them, the fights, what they play together, or the weather's module). It throws for an
  id the host doesn't know. It interrupts what the companion is doing and plays whatever its
  switches and behavior say, while Alive is off and at Still. `with` picks the partner (one of
  `partners`). Also `elsewhere`: ids on screen in another runtime (the desktop's other monitors),
  never brought here; `puff: true`: visitors go in a puff instead of walking off (the website in
  Still and Hidden); and `step: async g => { ... }`: the host's own version of a move that one does alone, played in
  its place with the companion's run token (the website's trip to a point its page chose); and `ended: () => boolean`: whether the host
  has called it off while something still loaded for it, then it doesn't begin (`replaced`).
  For `'fight.ultra'` alone there is `ultra`: which of its last resorts, by its name in the design. Without it, or with one it
  doesn't have, they come one after the other.
  For `'weather'` alone there is `what`: `'fight'` (a snowball fight) or `'snowman'`. It is that or nothing, never something
  else by chance, and any other word throws. With it `with` is who does it too, and with `with` alone it is chosen as ever,
  but whatever needs a friend is done with that one. This can be anybody who plays in the snow, though `partners` offers nobody:
  they start from wherever they are and go to the same snow, whoever stands in the way there steps aside. One at Still, visiting or
  evil is refused (`partner`). Without `with` a fight is with the nearest one that is free, and a snowman is built alone.
  Where too little snow lies for it, enough comes down there within about two seconds.
  `room`: no edge has enough for it (or, for a snowman, one stands on each already); `nothing`: it was ended before it had begun, or its snow was taken away again.
- `run(id, key, { with, what })` → the same, and only whether it played: true or false.
- `bring()` → a promise: true once the code that plays them is here, false when it can't be had. For a host that brings it
  later (Show me's a host brings later, above) and knows that somebody may soon ask for one.

A way to travel plays on any screen: to a window's or a box's edge where one shows, else somewhere
else along the floor, always far enough away to see the trip. One that only goes down first goes
somewhere high, or into the air above the floor when there is nothing to go up to. A wormhole goes
where there is room for both its ends, and an own way that turns into another one for some trips (a
climber without a wall; an ability's `goes`) only where it goes itself; where that is nowhere from
where the companion is, it goes down to the floor first. The place always shows, is free and is one
where companions may stay (the floor's `rest`); with none it stays where it is and it is `room`: a
floor too short to go anywhere, everything covered, no window's side down to the floor to climb.
Known limits: on the way to an edge near the top of the screen, some ways fly past the screen's top
for a moment; and it is looked at once, before the move: when a window closes, the floor changes or
the companion is taken off during it, or an animation somebody made is deleted or breaks, it ends where it can, and may say it
played all the same.

One that isn't on screen comes for it as a visitor (on screen like a newcomer, its puff and hop),
and so does a partner it needs. A visit is no change of who is on screen: `getOptions().companions`,
the saved `onScreen` and `change` `onScreen` leave it out (`visit` changes report it). While the
move plays, the companions in it take part in nothing else; once it's over they go back to their
own lives, and a visitor leaves again its own way, off over the nearer side (from home it simply
goes), unless it was put on screen meanwhile: then it stays. A Show me lasts until the companion
rests again (an evil one: until it is itself again), at most five minutes. At that limit the
move stops and a visitor leaves. A move already played still counts as played.

A menu plays one through its host's `showMe(id, key, { with })` hook (The settings menu, below): by
default `runtime.showMe.play`, where the companions live in the menu's page (the preview, a
website). When it couldn't be played, the action's row says why (`reason.room`, `reason.paused` in
`ui/strings.js`, else that it can't right now); only the answer to the latest click counts. The website's wraps it for its Still and Hidden
(`web/README.md`); the desktop app's asks the overlay that has the companion (`desktop/README.md`),
and passes the partner the settings window's runtime picks:
`with: options.with ?? runtime.showMe.partner(id, key)`.

## Languages

The menu's texts and what companions say come in ten languages (`engine/i18n.js`:
`LANGUAGES`, `tr`). Speech bubbles follow the language where the bubbles' pixel font writes its
letters (`SPOKEN`: the Latin-script languages and Russian); in Japanese, Chinese and Korean they
stay as written, in English. A host's own bubble text (`paintBubble`, the website's `drawBubble`)
is drawn as it's given. The option `language` is `'auto'` (the default: the host's preferred languages)
or a code from `LANGUAGES`. A host supplies at creation `languages: { preferred(), load(code) }`
(`runtime/language.js`): `preferred()` its languages, best first (a browser's or the system's;
`navigator.languages` by default), on somebody's page also `page()`, the languages that page says it's in, which go
before them (the menu then says “Like this page” instead of “Like the system”), and `load(code)` that language's table (a promise of
`{ key: text }`, i18n/<code>.json, or null when there is none). The runtime loads the table in use
before it resolves (waiting at most 3 s, then it starts in English and reports an `options` change
once the table is in), and `setOptions({ language })` saves the choice, loads its table, calls
`setLanguage` and reports an `options` change once it's in, so the menu draws its texts again.
Without a loader, or when a table is missing or broken, it is English, with one console warning
per language: never an error. The preview takes the browser's languages (`?lang=<code>` tries one
for that visit), the desktop app the system's (`desktop/app/languages.js`), a website its page's
first (`web/README.md`). `tools/strings.mjs` collects every English text with its key into
`i18n/source/en.json` and checks each table (`--check`); pages load only `i18n/<code>.json`. A
website gets each language in two parts: what the companions say at the start (about 1 kB) and the
menu's texts with the menu (`web/build.mjs`; `addTexts` in `engine/i18n.js` adds them to the table
in use).

## Weather

A host that wants weather brings its module, as a function that loads it, and may say whether the computer saves power, and
whether a hint of the host's own is still to come or being said (without them: no):

```js
createRuntime({ ..., weather: () => import('./engine/weather/index.js'), saving: () => onBatterySaver,
  hinting: () => tellingAboutTheSettings });
```

A host with a page for each of several screens also says with `elsewhere: () => true` that somebody is on another one (without it: no; not on the website). Then this screen has
weather with nobody on it, too: by the same clock, so the same snow as on the others. Nobody throws or builds there, and nothing there can be grabbed. Such a host needn't draw all the time:
`runtime.inspect.weatherNeeds()` says, also while the runtime is paused, `'frames'` while it snows, for the minute after that and while it melts or is cleared away, `'look'` while
what may lie there keeps still or nothing of a snowfall shows there (a frame is due only when something around it has changed), and null when there is none (`desktop/app/running.js`).
`runtime.inspect.weatherSeen()` says whether any of it is to be seen on that screen now.

**The big snowballs** cover much of the screen for some seconds, so there are none unless the host says that nobody else could be watching it, for example in a
call. A host that can tell loads `./engine/weather/with-big.js` in place of `index.js` (the same with their code in it) and brings `bigSnow: { alone, covers }`, which the weather gets as `host.bigSnow` (null without it):

- `alone()` gives true when no microphone and no camera is in use and nothing fills a screen, false when one is, null when the host can't tell yet.
  It is asked once a frame from the last hit until everything is gone. The first answer may take up to 2.5 seconds. A single false, or anything but true after a true, ends it all.
- `covers(what)` hears `'building'` when they set out, `'glass'` at release just before the first ball moves, and false when the glass is clear.
  The host reports work at once (its `idle` signal with `worked`). With `'glass'` all clicks go through to what is below.

With snow and snowballs on and `atYou` set to `'all'`, a throw that brings the count to two, three or four hits on at least two companions calls them together in any mode.
Each count is equally likely, drawn once per snowfall (once an hour in continuous snow). Only hits under three minutes old count, even across that change.
They leave solo moves for it, never a game together or a requested move: two at least have to be free, and for that it waits up to 20 seconds. If nobody had time or there was no place, the hits still count, and the next one calls them again.
Those asleep, evil, at Still or with their own weather off stay out.

They choose one visible snowy edge, including the floor, by how many can get there and fit, then how many catapults fit, then the total distance.
Each has a requested run of its own, walks and trips included. The scene keeps the places, catapults and finished balls.
Whoever is interrupted can come back. A teammate takes over meanwhile, even one alone. A team with nobody left goes at once, or waits up to ten seconds if somebody can return.
Its unthrown balls go with it. Losing the last team or the edge, a window over their stretch or the whole page, a gap after sleep or less motion ends it all.

They build while the hand is busy. The person's own snowball still works. Once ready, they wait up to 30 seconds for a second without work, with no button down and no ball in hand or in flight.
Work during loading or the swing puts the ball back. Only the first flight counts as this snowfall's turn. Before that, another try needs fresh hits.
From release on, a key, click, scroll or drag ends the throws and clears the glass within 350 ms. They pack away without cheering.

The desktop app has this (`desktop/app/big-snow.js`); the preview and a website don't.

Without `weather` there is none, and `runtime.hasWeather` is false. With it, the module is loaded the first time somebody
chooses weather while the runtime runs and has somebody on screen. So a page that never runs (the app's settings
window) can bring it too and never loads it. `runtime/weather.js` does all of this.

With a screen mode, a host that supplies the module can give `options.snowByMode: true` at startup. In Ambient only
`calm` counts (`'snow'` or `'off'`, off until chosen). In Relaxed, Lively and Wild an unset `kind` means snow and an unset
`often` means rarely. Timing, extra snow and the other choices are shared, and count in Ambient as anywhere. Without that option or without a mode the
ordinary choice holds. A website still requests its own snow.

Where snow is off in the mode of the screen, a host can let it snow once all the same: it gives `weather.once` beside
`weather.started`, `{"started":<the same time>,"mode":"ambient"}` as text, from its store at the start and as `once` in
`readWeather`. In that mode snow then counts as on, for the shower that began at that `started`, until somebody stops it or asks for
another one. None comes by itself, and the choice stays off. The host takes it away (`''`) when that snow has melted and when the
screen is in another mode. The runtime never writes it.

`runtime.inspect.inForce()` gives the weather in effect here, including the times this screen uses for Snow now,
More and Stop. Switching modes saves nothing. A shower interrupted by a switch to off stays over on this screen,
even through a pause or resize. Continuous snow begins gently again. A Show me keeps its own snow until it ends.

`setOptions({ weather: { kind, calm, often, started, ended, more, piles, balls, atYou, bottom, overFull } })` changes the saved
choices. `getOptions().weather` gives those choices, omitting `calm` when unset.

- `kind`: `'off'` (the default) or `'snow'`, and `often`: `'rarely'`, `'sometimes'` (the default) or `'often'`, by chance; `'always'`, without a break; or own times, `'<every>/<lasts>'` in whole
  minutes (`'30/5'`: every 30 minutes for 5). The names are in `engine/weather-options.js`. One that this version doesn't know stays saved and counts as the default (`runtime.inspect.weatherChoice()` has it as it is saved,
  for whoever puts it back later).
  Own times: `every` is 10 to 720, `lasts` 1 to `every`, written without leading zeros; `ownTimes(often)` reads them (`{ every, lasts }`, or null for anything else), `oftenFor({ every, lasts })` writes them (null where they aren't allowed),
  `OWN_TIMES` has the limits, and `knowsOften(often)` says whether a word is any of all these. The clock is cut into stretches of `every` minutes, counted from 1970, and in each it snows once, somewhere in it, for exactly `lasts`.
  Where that is all of it, `'30/30'`, it is `'always'` in everything (`isAlways`).
  Always, it snows from `started` on (0: since ever), and there is no end to it. Choosing it while it doesn't snow without a break sets `started`, like switching snow on: to now, or where it snows already to when that snowfall began, so that this goes on.
  In what goes on for longer than a shower by chance does (7 minutes) there is a big snowfall now and then, for some minutes, and what there is only so often in a snowfall, such as fights, a snowman or the first snowball,
  there is again after every full hour of it.
- `started`: when a shower was last asked for, in the computer's time (`Date.now()`), 0 for never. Going from off to a
  kind sets it to now, unless one is given. `runtime.commands.startShower()` sets it to now, and does nothing while it's off, or while it snows always.
  `startShower({ ago: 150000 })` sets it to so many ms ago (four minutes at most, a shower takes five), and what fell since then is seen settling within two
  seconds, on top of what lies there; its flakes are all over the page within a fifth of a second, as many as in the middle of a shower. Only this page shows that, and only now: wherever else a `started` comes from (the first options, `setOptions`, another
  page), all the snow of that shower lies there at once, as it does here with less motion or an idle held still. A page that begins after it, or slept until then, has its snow as well, for as long as that lies.
  Switched off and on again in the middle of a shower, as much lies there as on a page that begins at that moment; where some of the old snow still goes, that much is there
  within the same two seconds, whoever asked for it.
- `ended`: when snow was last stopped, also on the wall clock, 0 for never. `runtime.commands.stopSnow()` clears falling and lying snow as when switched off and returns `true`.
  It returns `false` when weather is off, nobody is on the page (nor `elsewhere`), or the clock says there is no snow left to stop. Weather stays on at the chosen frequency.
  Showers that began at or before `ended` are skipped in full, including ones that came by themselves: by own times all of that stretch, also one still to come in it, and the next stretch has its own again; and always, it stays dry until a shower or more snow is asked for or somebody chooses how often. A new shower can be asked for at once, at least 1 ms after the stop.
  `weather.started` holds both as `<started>:<ended>` after a stop. A single time still saves as before, and the saved form can be passed as `started`.
  Changing the start alone keeps the stop. A stop more than a second ahead of the clock is ignored.
- `more`: how many helpings of snow the shower at `started` has on top of what falls in it, from 0 to as many as somebody asks for (`engine/weather/helpings.js`). One is as much as falls in two minutes, however fast it piles up.
  `runtime.commands.moreSnow()` ("More snow now") asks for one more, or, once less than a minute of that shower is left, for a new shower (`started` is now) with one. Where it snows always they are for that, however long ago it began. There always is one more: it says `false` only
  while it's off. It is a number and no wish, so that a page that hears of it twice, late or not of every press has as many as the others: each page adds what it hasn't laid yet, and that settles within two
  seconds, everywhere it is open (`level()` is `'active'` for as long). A page that begins later, or slept, has all of them there at once, however many. They bring no more fights or snowmen.
  For them the hills get higher than for what falls by itself, up to about half as high again, and the nearer an edge is to that, the less of it stays. So that each press can be seen all the same, it snows thicker for some seconds on a page that is open (no thicker than in a
  big snowfall, and not with less motion), and what there is no more room for swells the hills for a moment and slides over the ends of the edge in lumps. How much lies there after so many of them is the same on every page, whether anybody saw that or not.
  With `bottom` they also lie at the bottom of the screen in front of windows, where nothing falls; from then on that counts as under the open sky.
  It is saved with the shower it is for, as `<started>:<n>`: with another `started`, or anything else saved there, it is 0. `setOptions` takes that, or the number alone for the `started` that comes with it or is set.
- `piles`: how fast what falls piles up, `'slowly'` (the default) or `'fast'`: then each lot of snow brings three times as much, from no more flakes, and what companions
  do in the snow after so long (their first fight, the snowman) comes in a third of the time. What fell until it is changed stays as it is. One this version doesn't know stays saved and counts as the default.
- `balls`: whether there are snowballs for the person to throw, `true` (the default) or `false`. Without them companions throw none at the pointer or at each
  other either; their snowball fights stay. Any other saved value stays saved and counts as `true`.
- `atYou`: what companions throw at the person: `'off'`, `'small'` or `'all'` (the default). `'small'` is single snowballs: at the pointer, back to beside it, and now and then against the glass of the screen, where it sticks for some
  seconds beside its thrower, never where the pointer is; what the pointer comes to of it comes off. `'all'` has the big ones as well, where the host can say that nobody else could be watching ("The big snowballs" above). With `'off'` whoever would throw one back holds it out. The names are
  `SNOW_AT_YOU` in `engine/weather-options.js`. One this version doesn't know stays saved and counts as the default.
- `bottom`: whether snow comes to lie at the bottom of the screen, too, `true` or `false` (the default). Any other saved value
  stays saved and counts as `false`. Without it nothing holds snow down there: flakes fall on, and what falls off a window bursts on the
  floor, and nobody makes a snowball there. One that the person throws or puts down comes to lie there all the same, for as long as anywhere: it can be taken and thrown again, but takes no snow from the bare floor.
- `overFull`: whether it also snows in front of a window that covers the whole page, `true` or `false` (the default). Any other saved value stays saved and counts as `false`.
  Without it nothing falls there, no frames are asked for and the clock of the snowfall goes on; only one that somebody asks for shows for its first 15 seconds, a few flakes, as an answer.
  With it the frontmost such window and all behind it are like the wallpaper: flakes fall past them, down to the windows in front of it and the bottom of the screen, as in any snowfall.
  Any window counts that reaches from the menu bar to the floor and from side to side (`coversAll` in `engine/world.js`), full screen or zoomed; lines inside an app never catch snow. Snow comes to lie at the bottom only
  with `bottom`, no higher than in front of any window that reaches down to it (3 units). Companions play in it there, but none throws a ball at the pointer, and no hill there takes a press.
  Known limit: of two windows side by side neither covers the page, so nothing falls in front of those.

They are saved as `weather.started`, `weather.more`, `weather.often`, `weather.piles`, `weather.balls`, `weather.atYou`, `weather.bottom`, `weather.overFull`, `weather.calm` and `weather`, in this order.
A host can relay what another page saved with `runtime.readWeather({ started, more, often, piles, balls, atYou, bottom, overFull, calm, kind })`.
Pass the stored strings, including the paired time when there is one. An empty string clears a choice. Omitted fields
stay as they are. This writes nothing back and never supplies a start of its own. `more` can arrive before its `started` or after it.

The module exports `createWeather(host)`. There is one of it at a time in a runtime. `host` has `cast()` (who is on screen
now), `idle()` (ms since the last input, the whole computer's if the host knows it), `resting()` (ms since the person last
worked: a key, the wheel, a drag, or a press that wasn't on a thing of ours or that one gave way to; moving the pointer isn't work: `runtime/work.js`), `saving()` (whether the computer
saves power now), `wallNow()` (the computer's time), `report(error)` (puts an error in the console) and `things`: `add`, `remove`,
`open` and `lets` for what a person can grab (Things that can be grabbed, above), `hittable(me, at)` and `strike(me, reaction)` for what
hits a companion (Hitting a companion, below), `dances()` (`engine/together.js`, where everybody's dances are, or null while a host hasn't brought it), and `hintDue()` and `hintDone()` for its hint (below). It takes the rest
from the engine, as an ability does. What it returns is called in this order:

- `set({ kind, often, started, ended, more, piles, balls, atYou, bottom, overFull }, { settles, changed })`: right after it was made, and before the next step after each change. `settles`:
  what fell since `started` is to be seen settling (`startShower({ ago })`). `changed`: when it was chosen (wall clock), or null. That can be long ago, since a page that is paused only tells it with its next frame:
  what fell since then falls by the new choice, and that page has the snow of one that wasn't paused. With the kind
  `'off'` it melts quickly. Its things are gone by then, out of the person's hand too: that happens at the change itself, also while
  paused, and none can be added while it's off. With `balls` false the same goes for its things, and the rest of the weather goes
  on. Switched off and on again between two steps, either of them, it hears of both, in this order.
- `step(now)`: once in each frame, when the world was read and nobody has moved yet. `now` is the runtime's time. It may
  have jumped, after a pause or while nobody was on screen. (Off, with nobody left on screen nor `elsewhere`, it is destroyed at once.)
- `over()`: only while it's off, after each step. True when nothing is left: the runtime then calls `destroy()`.
- `drawBehind(now)`: over the castle and the things that hang behind everything (a negative `layer`), under all other
  things and the companions. `drawFeet(now)`: over the companions, under what is drawn in front of them. `drawFront(now)`:
  over everything. They draw with `env.ctx`, and leave it as it was. A frame can be drawn a second time, when a companion
  failed in it or with `redraw`, also while paused: then these are called again, without a step.
- `level()`: what the next frame needs, for a host that paces its frames (`runtime.inspect.weatherLevel()` asks for it):
  `'still'`, `'drift'` (it moves slowly all the time, as falling snow does: the desktop draws it 15 times a second),
  `'active'` or `'fast'`. A host takes one it doesn't know as `'active'`.
- `counts()`: what there is of it now, only for a measurement (`runtime.inspect.weatherCounts()`, else null): `flakes` in
  the air, `heaps` that show, and how many pictures of heaps it has made (`strips`). It may leave this out.
- `any()`: whether there is any of it to be seen, lying, falling or standing. Only `weatherNeeds()` and `weatherSeen()` ask. Left out, there is none once the last snowfall is over.
- `brings()`: whether anything of a snowfall would show just now, in the air or on an edge. Only `weatherNeeds()` asks. Left out, it does.
- `nobody()`: before each step with nobody on the page: what needs somebody ends (the big snowballs). It may leave this out.
- `lies(me)`: whether snow to play in lies where that companion is. A Show me asks for it with weather on, once its companion is
  where it plays, and brings some when there is none and none falls. Left out, it always does.
- `destroy()`: gives back all it holds. It puts its functions for the companions in `hooks.weather` (`engine/hooks.js`)
  when it's made, and takes them away here.

It also exports `playInSnow(g, falls, asked)`, what the Show me `'weather'` plays with a companion's run token: what only this one does in
the snow (`"weather"` in its moves), or a snowman, or a snowball fight when it stands in snow with somebody free for it, else
a snowball thrown up, which comes down on its own head. First the companion goes where snow can lie, up onto a window if it isn't in such a place (the bottom of the screen is one, also with `bottom` off, wherever no window is over it), and says so with `falls(me)`.
For a Show me it snows as long as that lasts, also with weather off (with weather on
only from then on, and only when none lies there and it doesn't snow anyway: that is an ordinary shower, and the little it brings to other places melts like any other snow). Where there isn't enough yet for a ball that can be seen (without hands: beside its feet) a lot more comes down on that one place, very fast (`engine/weather/above.js`): all
of it is there in about a second and a half, as the companion watches, and then it plays. A stretch of its edge about three times as wide as it is gets that, for a snowman the whole site, for two that fight one around each, and as far as it goes for one with
a way of its own that needs more (`wide` in the ability: then enough has to lie all along that). Where enough lies already none comes, and it begins at once. Several at once share the flakes of one. That snow is only lent to the place (`engine/weather/lent.js`): it lies on top of what was there and sinks away again within a few seconds
when the play is over or broken off, whatever it was; what lay there before is as it was, and what falls or is put down there meanwhile lies there afterwards. What of it falls off with a window that is moved or closed is gone where it comes down; a ball made of it that bursts on another edge leaves its bit there like any other. At the bottom of the screen with `bottom` off only that stretch has any, for so long, and a snowman that was built there
melts soon after. With less motion it is there at once. That is not saved, and `getOptions().weather` stays what
the person chose; with weather off `set` hears `'snow'` for it and then `'off'` again. Where none can come to lie on the whole page its own and the snowball play without.
`asked` is `{ friend, what, tells }` of a Show me's `with` and `what`: with `what` it is just that (`plays` in `engine/weather/goingup.js`), and `tells(reason)` hears why it can't be,
`tells(null)` that it begins.

What companions do of their own accord comes from `hooks.weather` (`engine/acts.js` asks it, for one whose action `weather`
is on): `notice(me)` gives a script or null while one rests, `things(me)` what it could do next, as entries of `nextThings`.
`fights(me, friend)` begins a snowball fight between two that stand in the snow (`engine/weather/fight.js`) and says whether it
has; one that is going on ends when `on()` says that the weather is off.
`mayFight()` says whether the Snowman may begin one of his own: he has them all year round, but while there is snow to play in they count among the four of a snowfall.
In between somebody who stands in the snow throws a ball at somebody else, up to 170 units away and on any edge (`engine/weather/throws.js`): half a minute to a minute after the last one, or after anything else that one of them did with a snowball, at the page's pace, and only when the person hasn't worked
for 5 to 9 seconds. Only the thrower has a run for it. The other one goes on with what it does, also walking, and `host.hittable` is asked as it begins, as the ball leaves the hand and as it touches: with anything but `'yes'` the ball flies on, down to the next
edge below, and leaves its snow there. A hit is the same as by a ball of the person's (`strike`), but is counted apart: it takes none of the person's hits away. The one it hit looks at who that was, and every second time throws one back, three
balls to and fro at most. The way of a ball stays 20 units away from the pointer and never crosses a window that is in front of both; when the pointer comes near it in the air, it falls apart. While one is in the air `level()` is `'fast'`.
Two that stand near each other in the same snow have a fight instead.
One throw at a time on a page, whoever throws: `thrower()` is who has a ball for somebody just now (at somebody else, at the pointer, or in a fight), or null, and while there is one nobody else begins, nor while a play that somebody
chose is on or waits for its snow, a fight or a snowman: a fight begins when the ball that is on its way is down. Such a play has its own end (its snow or its place is gone, one of the two goes away), and with that the others may throw again. Whoever the person hit holds its ball out then, and doesn't throw it back; and where no snow can be seen beside it, it has none, and only looks at who that was. `apart(me)`: whether nobody throws at that one, as it makes a ball for the person, builds a snowman or stands
before one that is being built. `across(me, friend)`: whether one is being built between those two, or so close behind one of them that a ball that goes too high comes down in it, on the edge of either: then they have no fight there. `midst(me)`: whether it is in the middle of something by itself there (it makes or holds out a ball, throws, builds): then it isn't sent aside for others (`hooks.makeRoom`), nor is one that reacts to a hit.
What the person's ball meets hears of the person (`from: null`), what a companion's meets who threw it (`hits.js`).
`builds(me, friend, asked)` gives the script for a snowman that they can build where they stand, or null: `asked` is `true` where somebody chose it, `'any'` for a Show me by chance, else false.
Whoever stands where no snow lies goes up onto an edge with some, alone or with a friend for a fight or a snowman (`engine/weather/goingup.js`), one such way at a time on the page.
For a snowman two go where there is room for one, also when they stand in the snow already and there is none (`placesFor` in `building.js` lists the places of an edge). When there is none anywhere, nobody looks again for a while.
Where windows lie over each other (`layered: true`) nobody who is wholly covered begins anything in the snow, and nobody throws at them, builds with them or sends them aside for it (`engine/weather/hidden.js`). A window put in front of one of them in the middle of it ends it for all who have it together, as
when their own window closes: no ball stays in the air or in a hand there, and nobody waits for them. For a Show me they come out first, also when that window comes while they still wait for their snow; without room beside it the answer is `'room'`. A snowman, and a snowball that lies there, are behind the windows in front of
that edge: cut off there, out of reach for a ball and a click there, and there again when those windows go. Whoever sits in a snowball is behind the same windows as it.
`node tools/soak/snow.mjs 20` plays two pretend hours with twenty of them and says how much of their time went into the snow.

**A snowball that lies about is the person's:** they had it in the hand, or rubbed it together themselves. Whatever a companion makes is thrown at somebody or at the pointer, belongs to a fight, or is held out for the person (`engine/weather/offers.js`): the first one of a snowfall as soon as somebody can, who may go up into the snow for that, and after that
whenever the pointer comes to rest beside somebody in the snow, but none while a ball of the person's own lies on the page. A ball is only made of snow that can be seen: where at least three quarters of a unit of it are drawn beside whoever makes it, looked at once more as it bends down for it. If nobody can, there is none.
It is held out for 8 seconds. When nobody takes it whoever made it has it for something else, at once and with the same ball (`engine/weather/endings.js`): it throws it at somebody, by the rules of any other throw, but never nearer to the pointer than it was held out; else, with nobody there to build one with, it puts it down into the snow
and builds a snowman there, 16 units from the pointer; else it throws it up, and it comes down on its own head. Where there is no room for that, with less motion or while the host holds everybody still, it crumbles in its hands. Without hands, or no higher than two balls, it kicks it. Picked up, sent off or stopped in any other way in the middle of that,
it has none any more: the ball bursts where it is. All of these give back just the snow it was made of (`units`). One that somebody throws back lies beside the pointer for 12 seconds, and crumbles then, also where it fell to because its window closed meanwhile.
`hooks.weather.gifts()`: how many were held out as long as this weather is there (`held`), and what became of those that nobody took (`somebody`, `snowman`, `itself`, `crumbled`, `burst`); null while snowballs are switched off. When the person makes one of their own meanwhile, that one bursts where it is held out, and nobody hops for joy.
Known limits:

- Whoever threw one is picked up or sent off while that is in the air: the ball is gone with it, and so is the snow it was made of.
- One that nobody took can come nearer to the pointer than it was held out, or pass it: as it goes up and down on its maker's own head, in the hands of somebody wide who throws it, or carried to where the snowman begins. While it is held out, and where it crumbles, it doesn't.
- Only the first throw waits until the person pauses. One that is thrown back at another companion, and the turns of a fight that is on, go on while they type: two balls at most, or the rest of that fight.
- A narrow one that never moves holds out about three in a row: it makes them of the snow right beside its feet. Where it may walk on the next one comes a little later.
- A middle ball that is cut short while somebody rolls it or holds it up lands in one column of the snow: where that is full, up to 6 of its 7 units are lost.
- Whoever brings the person's snowman a hat or a scarf can be sent aside in the middle of that for a play that somebody chose: it comes again 5 to 20 seconds later.

Once in a snowfall one or two of them build a snowman (`engine/weather/building.js`: what they do, told in what any body does: lean, push, lift, pat, put on): a big one of three balls, a small one of two, or a tiny one of two little balls, by chance and by the room there is, never the same twice in a row on a page; one alone builds a big one only when it gets the third ball up there. One that has the page to itself does it in nearly every snowfall, also when it has to go up into the snow for it, and one made of a snowball that nobody took comes whenever that is, and is this snowfall's one. For somebody who chose it two build the largest there is room for, and one alone none that takes longer than a small one; that takes no turn of the others, and only where not even a tiny one fits the answer is `'room'`. No two that stand there are equally high. Once the snow under it melts one goes, too, in about twenty minutes. In snow that goes on for longer than a shower by chance does, always or at own times, that begins 45 to 52 minutes after it was finished, for each after a time of its own, so that there is room for new ones. At most three of them stand on a page, one on an edge; but every second big one gets a tiny one beside it when it has stood there for two or three minutes, on an edge from 150 units on half of which stays free, by whoever is free, not while a play that somebody chose is on or waits for its snow, and that takes no turn of the snowfall (`bigsOn` in `building.js`, `parents.js`). What becomes of the one is nothing to the other. How a body does that, `builders.js` asks of its drawing: where a ball
lies on its head, how close one comes to it, whether it holds a thing in a hand, its mouth or on its head. A new companion needs nothing for it; what says so in a design is `"head"`, `"mouths"`, `"beak"` or `"nose"`, `"arms"` and `"faces"`. While they do, all of it belongs to the
snowman (`snowman.js`: the balls that are rolled and carried, the things for its face and its dress), and nothing to a companion, so it may end in any frame: with its head on it is finished and stands, before that it crumbles. What it is made of is
taken from the lying snow and comes back when it falls apart: `ground.js` is the one place that takes it and puts it back. `manlook.js` draws it, and `gaze.js` says where its face looks: at the pointer when that comes within 250 points, its eyes first and its carrot after them, else at whoever stands about. It asks for no frames while it stands there or melts, and for
those of `'drift'` only while the pointer moves near it.

A snowball that the person lets go of on lying snow is a snowman of one ball from then on, and another one set on it, or tossed softly onto it, stays on that (`engine/weather/stacks.js`; `stacklook.js` draws it): up to three on one another, and three such stacks on the
page. In the hand a ball is drawn to its place a little when it is near. One that comes down between two of them, or one of them and a wall, doesn't hang there: within about a second it goes onto the nearest that has room, or bursts. Where a window in front leaves
too little room, nothing stays on a stack, and a ball rolls out from under it if that is near, else it bursts (`engine/weather/room.js`); at the bottom of the screen it lies before the windows. Where one bursts on snow, two fifths of the snow it took come back; the rest flies apart. With the second it gets a face, buttons and arms, and without its head it is only balls again. They stand, melt, are hit and fall as the companions' ones (`snowman.js`, which asks each for its
`form`). The uppermost ball of each takes a press while snowballs are switched on, as things of their own (`snowman-1` to `snowman-3`), with boxes that keep 8 points away from every window in front and leave out what the world says lies `over` them; the companions' snowmen take none. They, and a ball that lies on a bare edge,
give way (`lets`) to the wheel, to any other button, and to whoever clicks twice within 2 seconds on the same ball without taking it up: over the title bar of a window behind they can be in the way. A single ball lies in front of the companions, all other snowmen stand behind them. A while after it woke whoever stands in the snow of that edge brings it a hat or a scarf, once
(`gift.js`): never while the person works or the pointer is near.

Two of three of the person's own get a tiny one beside them, too, 40 to 90 seconds after they have come to life (`parents.js` says which and when, `building.js` builds both kinds): where the lowest ball is as wide as that of a big one of whoever builds it, and with a pause of its own before the next one of any kind.
It takes no turn of the snowfall, counts among the three of a page, and is no choice of somebody who asked for a snowman. The person's hand comes first: none begins within 3.5 seconds of a press, or with a ball in the hand, and one that is being built crumbles as soon as they press again, or when anything becomes of the one beside it, until its head is on. With it there the uppermost ball still takes a press, and a third one has its place and a way to it (`handroom.js`).

Now and then somebody keeps a snowman company (`company.js`: when, whom, who and what ends it; `moments.js`: what they do): it stops to greet one, hugs it, sits down beside it and looks where the snowman looks, or dances beside it while its hat hops along. One of them on a page, the next one 45 to 120 seconds after the last one began, times the page's Activity;
the person's own three times as often as the others, and either half as often once it has stood there for five minutes. The snowman only answers with its face and its hat (`answers` in `snowman.js`). Nobody comes near the pointer while the person works, and whoever is there when they press goes aside at once. Everything a moment puts up it takes away again however it ends, and it ends when the snowman is hit, changed, hidden or begins to melt, when somebody has chosen a play, and when the weather is switched off.
`hooks.weather.company()` says how often each came, who is at it (`on`) and whose turn it is (`turn`).

Whoever presses into a hill of snow and drags has a snowball in the hand at once (`engine/weather/press.js`). For that up to four things of the weather's (`snow-1` to `snow-4`, always the same ones, with `lets: true`) have a box or two each within what is drawn of
a hill. A place counts where 3 units and 12 points of snow are drawn (a point is `pixelScale` page pixels). The boxes keep away from what a person does at the edges of windows, in points: 6 above the own edge and 14 from its ends, 44 from the top of every other window and 8 from its other edges, and from what the
world says lies `over` them. They are worked out once a second at most, stay as they are while something is in the hand, and there are none while a window moves and for half a second after, nor at the bottom of the screen while a window covers the page.
A press that didn't move has that hill give way. Known limits:

- A hill that gave way and is then cut in two (a window's edge or title bar now crosses it): one of the two is a new one, which takes a press again within the 10 seconds.
- A stack of the person's and a hill on a window behind it can lie over each other: whoever wants what is behind both clicks once more, for each gives way by itself.
- For 3 seconds after a ball was set down it can be taken again without the pointer having left it. Covered by a window and uncovered again within that time, under a pointer that rests there, it takes the next click.
- A ball that has melted flat takes presses on a circle of its size, so also a little beside what is drawn of it.

Where the snow is thinner than that, a person makes a snowball of their own by rubbing the pointer to and fro through it on an edge, three strokes with no button down (`engine/weather/rub.js`): it rolls together beside the pointer's way
and lies there like any other. While the pointer does that `level()` is `'fast'`; the strokes are read from where the pointer went, so a host that draws only a few frames while snow lies needs nothing else, as
long as it reports the moves as they come. Going across the snow, along it once, or with a button down changes nothing.
All that comes near the pointer (a ball held out or thrown back beside it, one that bursts beside its tip) waits until the person hasn't worked for 3.5 seconds; the last kind never comes with less motion, nor from
a companion whose `pointer` action the person has switched off.

Abilities touch the lying snow through that: `hooks.weather?.depthAt?.(ledge, x)` says how many units (the person's
art pixels) of it lie at x page pixels on a surface, `seenAt(ledge, x)` how many of them are drawn there (on the floor in
front of a window that reaches down to it only a few), `drawnAt(ledge, x)` how high the picture of it is there just now (it comes a little after the field), `mayLie(ledge, x)` how high it can get there (0 under something that catches it), `take(ledge, x, units)` takes some away and `put(ledge, x, units)`
puts some there. Both give how much that really was, which is nothing on a surface without snow. `wades(g, units)` puts so
much of what lies there in front of the companion with that run token, instead of only the lowest row, until that run ends or
it says 0. What an ability needs for a scene in the snow is in `engine/abilities/insnow.js`. Whoever stands or walks in it leaves
prints without being asked (`engine/weather/prints.js`): small dents that fill up again by themselves in a minute or so. However much is
trodden on, some of it always stays. The lying snow is one smooth line with a soft edge at every size (`engine/weather/heaps.js` says how high it is where, `snowpaint.js` paints it), white where the light falls and bluer the deeper down; the companions, the snowmen and the balls in it stay pixel drawings, and what the snow covers of them is cut off along such a line, too. `drawnAt` and whatever else says how high it is drawn give fractions of a unit. In a high hill the snow in front of a companion comes up to its belly, never higher (`hides` in `engine/weather/snow.js`). Whoever is in the snow is drawn only down to the edge it is on, so no feet show on the title bar (`downTo`, asked by `drawCompanion`): but for arms, tails and what it holds, or when it hangs there on purpose, by its feet or lowered over the edge. One that sits there shows its legs over the edge until about a unit of drift is in front of it.

How much snow comes down says the clock alone (`advance` in `engine/weather/field.js`): so many lots a second, each with a moment of its own, so that every page
comes to the same however often it is looked at, and a page that wasn't drawn for a while catches up. (Known limit: on one that was opened later, or heard late that more was asked for, single columns can be about a unit higher or lower than on another page, mostly where snow slid down beside another window. All of it together is the same to within 6 in 100. By own times it can snow again before the last of it has melted: a page that slept for more than an hour, or opens then, goes back an hour, and has as many hills as the others, but not all in the same place. And one that opens within the hour after somebody chose such times has the snow of the showers there would have been before that.) Where a lot lies say the flakes: each tells the field where it came down.
Without any (paused, a battery, too many companions) lots fall by themselves.
What lies there then settles (`engine/weather/hills.js`): in low patches first, which grow together into a thin uneven layer, then into one or two broad hills, other ones on every edge and in every snowfall; toward the ends of an edge it runs out. What somebody leaves there (a ball that burst, a lump, a snowman that fell apart, what was dug up) slides instead of standing there like a wall: within about a second it goes over the end in small lumps, down past the window's side, of which half stay where they come down, until it slopes down there, too (`engine/weather/ends.js`; `level()` is `'active'` meanwhile). The same where an end is new and the snow was cut off at it, a quarter of a second after the window has come to a stand: it was made narrower, a window in front of its end or right beside it went, a camera notch is beside it now. Not where another window is in front or stands right beside it, where only the page ends (`from`, `to`), or at the bottom of the screen. Settling only moves snow:
what somebody takes, puts or treads somewhere is never lost, and a hollow or a heap has soft slopes a moment later. What lies there never gets lower because it begins to snow again or because more is asked for, whatever windows did meanwhile: the hills of the new snowfall come up through it. It only melts, is taken, trodden on or knocked off, and what stands up steeply slides down. Where it goes is decided only while it snows. Under a dry sky no snow grows, whatever windows do: what one covered as it snowed is bare when that is gone, and only the steep side beside it slides down a little, until it snows there again. When one window goes, its snow falls; when several go at once, or one goes as another comes that covers the whole page (`coversAll` in `engine/world.js`: a film, a talk, one that is zoomed), nothing falls and nobody below is buried. A window that was away comes back with the snow it had, also when it comes small and grows to its size within a moment. Whoever asks how deep it is somewhere asks again after a while. A test that needs snow of some depth lays it with `tools/lib/snow-lays.mjs`.

While the runtime is paused, or nobody is on screen nor `elsewhere`, none of them is called, and nothing of the weather is drawn. It
keeps what it has until then.

An error in any of them ends the weather and costs nobody else anything: it's reported once, `destroy()` is called, and
the same frame is drawn again without it. `change` `{ type: 'weather-failed', text }` says so with the error's message. A module that can't be loaded is reported once too. Weather is tried again
when somebody changes the choice or asks for a shower, and at the next start. Known limits:

- An error in what companions call themselves (`hooks.weather`) counts as theirs, as in any other move.
- What the module waits for by itself (a promise) it has to catch itself, and can `report`.

**Whom a snowball hits** (`engine/weather/hits.js`) does something about it, by how large the ball is beside them (its radius in the companion's own pixels). Under 6: it flinches, and the ball bursts. From 6 to 11, thrown or dropped by the person: by turns for
each companion, the first time the ball catches it, the next time it bowls it over, as every middle one of somebody else's does. Over 11 and thrown: the ball goes on over everybody and takes up to three of them along inside it (`ride.js`), each on a side of its own as long as none of their faces is over another; whoever there is no room for is bowled over. A ball that catches somebody closes round them, as large as they need, with a
little snow of the edge, which is there again afterwards; what is only drawn never becomes snow. With a way to go (60 units a second sideways and 20 free units before it) it rolls on with them, else they are stuck in it for about two seconds (`stuck.js`) and break out. Whoever is in one sits in the middle of it, all under the snow but the face, in an opening that turns with them, and what is longer than the ball: hands, feet, ears, a tail (`inside.js`; where its mouth is a design says with `mouths`). It has no boxes: a press on the
one in it is for the companion. Nobody waits for it to be over: whoever presses into the snow, rubs a ball together or lifts one off a snowman has theirs at once, and the companion is out. One that keeps still, sleeps or is held still, or on a page with less motion, isn't caught.

**The hint** says how to throw a snowball, until somebody has. `host.hintDue()` is true until then, but not while the host's own hint
(`hinting`) is still to come or being said. Whoever holds out the first one of a snowfall says it then, in a bubble larger than all others (`hint` in `engine/speech.js`): at least two pixels to a dot at every size, on the page, and over neither the ball nor whoever says it. `host.hintDone()` is for every throw that counts: it saves `weather.hinted`, and
from then on it isn't due on any page. On the page where it was thrown it isn't even if that can't be saved, and
the next throw tries again. Whatever a newer version saves there means that it's done, and stays.

### Hitting a companion

`host.hittable(me, at)` says whether something can hit it now, at that place (`{ x, y }`) if one is given (`runtime/strike.js`):

- `'no'`: it isn't there for it. It's off screen, in the hand or just pressed, at home, riding along with something out of
  sight, less than half to be seen, behind a window there (or all of it), or the runtime is paused.
- `'busy'`: it has something with others, which a reaction would end for all of them. It's in a group, a duel, a Show me (or waiting
  for its part in one), dancing, the host of a party (`me.hosting` from its first step on), busy with the chat, or only visiting.
- `'yes'`: a reaction can start.

`host.strike(me, { start(g, contact), restore(me), keep })` starts a reaction. It asks `hittable` again, and unless that is `'yes'` it gives `false` and
touches nobody. Otherwise it gives `true`, and what the companion was doing ends:

1. At once, `contact` is taken: `x`, `y` (its feet, or where it hangs from), `jump` (how far above that it is drawn), `rot`, `rotAround`, `anchor` (the spot that
   held it, or null), `along` (the surface it was walking along, or null), `asleep`, `hanging` and `inAir` (it was flying, falling, high in a jump or on
   somebody's back; the little lift of a step or a short hop is none).
2. In the next frame, when the run before has cleaned up, its body stops where it was: one that walked stands there, one in the air has
   nothing under it (`anchor` null, `y` where it was drawn), one that hung is upright where its body was, without an anchor. With `keep: 'hanging'` it goes on
   hanging and looks as it did. Pose, turn and size are as in any new action.
3. `start(g, contact)` is the reaction, an action like any other (`g` is its run token).
4. When it is over, however it ended, `restore(me)` is called, and the runtime puts everything else back: turn, sinking, height, size, transparency and
   pose. With nothing under it, it falls (`fallDown`). One that was hanging goes on hanging with `keep: 'hanging'`, looking as it did, unless `start` let it go
   (`turnDown`, `letGo`). Then it goes on with its life; hanging awake, it lets go by itself after a few seconds.

Until it is put back, companions leave it alone: `hooks.takeAlong` refuses it, as `playWith` does anyway. Another hit, a press or a Show me ends it like any other action.
Whoever sits in a snowball is in the middle of such a reaction until they stand there again (`hooks.weather.inBall(me)`): nobody throws at them for as long, and a fight or a snowman that somebody chose with them (`with`) waits for the end of it, but no longer than for any other friend (6 seconds); then they are called out of the ball.

**`restore` is called exactly once for each `strike` that gave `true`,** also when `start` never got its turn, and never by the reaction itself: when it's over; or, if something
else begins for it, before that is settled; or at once when it leaves the screen, fails or gets a new design; or when the runtime goes, before `destroy()`. What has to be put back belongs
there and not in a `finally` in `start`, which may come later. The pose, the turn and what it put on the stage (`props` with it as the owner) need no putting back; `pose.swap`, `pose.form`
and what the module keeps do.

An error in `start` or `restore` is the module's: the weather is over, the companion goes on. A reaction goes on when the weather ends.
`node --test tools/strike.test.mjs` checks this.

On a website it comes only when the page asks for it, with `Companions.snow()` (`web/README.md`, Snow): the script has a stand-in for `runtime/weather.js` (`web/snow-later.js`)
and loads the real one, and what only the weather needs, the first time.

`node --test tools/weather-slot.test.mjs` checks this in Node, `tools/weather-times.test.mjs` the clock of snow without a break and at own times, `tools/weather-always.test.mjs` what lies there then over days, `tools/weather-long.test.mjs` the same in a runtime that is stopped or paused, `tools/weather-games.test.mjs` what the companions do, `tools/weather-hills.test.mjs` how the snow settles, `tools/weather-big.test.mjs` and `tools/weather-caught.test.mjs` who goes along in a snowball or is stuck in it, `tools/weather-inside.test.mjs` that their faces show in there, `tools/weather-in-the-ball.test.mjs` what everybody else has to do with them and what becomes of the snow, `tools/weather-man.test.mjs` the snowman, `tools/weather-sizes.test.mjs` its three sizes (`tools/lib/snow-sizes.mjs` has a test build only one of them), `tools/weather-beside.test.mjs` the tiny one beside a big one, `tools/weather-stack.test.mjs` and `tools/weather-stackface.test.mjs` the person's own, `tools/weather-child.test.mjs` the tiny one beside one of those, `tools/weather-company.test.mjs` who keeps one company, `tools/weather-builders.test.mjs` how every body builds one, `tools/weather-lands-outside.test.mjs` how
much comes down and where, and the other `tools/weather-*.test.mjs` one part each (their first lines say which); `tools/snow-from-outside*.test.mjs` and `tools/snow-more-from-outside.test.mjs` hold what a person would see against what is said here, whatever the code is like (they share `tools/lib/snow-outside.mjs`); `desktop/tests/weather.test.mjs` checks it with the app's pages. All numbers of the weather are in `engine/weather/snow.js`.

## The settings menu

Import `mountSettings` from `ui/menu.js`. Give it `{ root, runtime }` and any host options. The root can be an element or
a ShadowRoot. [The menu](../ui/menu/README.md) describes the pages, the host’s rows, the big picture and the editors.


## Checks

```sh
node tools/gallery.mjs --check            # once node tools/gallery.mjs has drawn gallery/
node tools/livecheck.mjs 20000 contract
node tools/livecheck.mjs 180000 natural
node tools/livecheck.mjs 240000 exercise
```

The live checks need Chrome (`CHROME` can select its path), use disposable browser profiles,
and fail for page errors or missing companions. The contract check uses a minimal host and a
controlled clock, and presses the settings menu in a ShadowRoot: what is pressed there has to be saved, whoever only looks around
saves nothing, and nothing of the menu gets out into the host's page. The exercise check starts uncommon games and interrupts actions. In a
restricted test runner only, `COMPANIONS_NO_SANDBOX=1` adds Chrome's no-sandbox launch flag.

`node tools/hour.mjs` counts what happens in an hour on somebody's screen, without a browser and on a pretend clock: how often each does something
of its own, trips, parties, duels, and how long nothing goes on. `--level all`, `--with clawd,bit`, `--person idle` and `--minutes 600` ask for other
hours; its first lines say the rest. An hour with four companions takes about 20 seconds.

`node tools/check-menu.mjs` opens the settings menu in the engines people see it in, a hidden WebKit
view (the Mac app's windows; macOS with Xcode's command line tools) and Chrome (Windows, most
websites), and runs a script for each page (`tools/webkit/page-….js`). `lost` checks that pictures come back after the process
that draws them ends. `work` fails when a click draws or makes more
than it changed, counted and not timed (`menu-work.js`), `colors` when a click on a companion's picture doesn't
change the color of just what was clicked, with the mouse, by touch and with the keyboard (`menu-colors.js`), `made`, on the preview, when a skin's
file doesn't become a companion that can be changed, deleted and brought back (`menu-made.js`), `drawing`, also on
the preview, when somebody who colors a companion loses something of it, whichever way they leave, when a redraw
of the menu touches the editor, or when a late answer opens a page (`menu-drawing.js`; the order of late answers is in
`tools/drawing-menu.test.mjs`), `skins`, there too, when the same goes wrong with a skin somebody makes for a companion, or when it can't be
put on, changed, deleted or brought back (`menu-skins.js`; every answer it can get is in `tools/skins-menu.test.mjs`), `apps`, on the preview
with made-up apps, when somebody can't get from an app's icon to a companion, with the mouse or the keyboard, or when the three stand
still (`menu-apps.js`; late, crossed and missing answers are in `tools/app-icons-menu.test.mjs`), and `texts`,
in the app's settings window with a stand-in for the app (`settings.js`), when a text doesn't fit in one of the
languages: at the window's smallest width and its usual one, each with scroll bars that take room (Windows, a Mac with
a mouse) and without, it goes through the menu's pages and what they can say, and names what is cut off, sticks out,
lies over something, breaks, or isn't translated (`texts.js`). `window-texts.js` also finds out from the
files of the app's window which texts they can show, and fails for one that nobody looked at. The page draws those scroll bars
itself, so the answer doesn't depend on the computer. `--languages de,ja` looks at these only, while you mend something there.
`--pictures <folder>` saves "Make your own" in every language instead, to look at. Name one to
run only that. It uses the engines this computer has, or the one `--engine` names. `--root <checkout>` checks another checkout's menu. The scripts press,
search, scroll and change the language through `tools/webkit/steps.js`, whose steps fail when they had
no effect, so nothing passes because nothing happened; the script `steps` checks that
(`menu-steps.js`).
