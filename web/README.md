# Companions on a website

One script tag puts the companions on any web page. They find places to stand on the page's own
headings, lines of text, search fields and cards, walk and hop between them, nap, travel and now
and then get together. Visitors can pick them up and change them in a small settings sheet. The
script and the folder next to it hold every companion and need nothing else: no dependencies, no
build step on your side, no account, no cookies. A page starts with the script (121 kB gzip limit)
and the files of those on screen (12.7–70.5 kB each, including shared parts that load once). With
nobody on screen, the settings button can load one companion's file for its face.

Reaching for the settings loads the menu (98.7 kB gzip) and the Show me player. Opening the menu
brings every design for the pictures and descriptions (234.2 kB gzip). The Moves tab loads still
pictures for that companion (16 kB on average). Fights load when a duel is due, after an hour or
two (40.4 kB gzip including shared parts). Parties and file basketball load when one is due,
after some ten minutes (11.7 kB gzip). The sky windows come when somebody would go by them
(7.9 kB gzip), and the code for colors a visitor chose comes with a companion that has some
(3.9 kB gzip). These example sizes come from a build with 152 companions.

The [demo page](https://carlsenares-dev.github.io/companions/) shows them live.

## Add them to a site

Put the script and its folder `companions/` side by side on your site, and add one tag, in the
`<head>` or at the end of the `<body>`:

```html
<script defer src="/companions/companions.min.js" data-companions="bit,chrome"></script>
```

That's all. A round button opens the settings. It tries the bottom left first, then the
other corners, and hides if it finds controls in all four. Give the page its own
`data-companions-settings` link for a way in even then. While the menu or its language loads,
Escape, a press elsewhere or going into a field or a dialog cancels the opening.

**The files.** Every version is published at
`https://carlsenares-dev.github.io/companions/v<version>/`: `companions.min.js` (with its source map,
`companions.min.js.map`), the folder `companions/` with one file per companion, one with every
design and the parts they share, and `LICENSES.txt`: the code's license, the characters' owners and
credits, and the license texts some of them come with. Copy the script, the whole folder and
`LICENSES.txt` (those licenses ask for their text to go along with every copy), or build them
yourself (see [Building](#building)). The script loads its files from the folder next to wherever it was loaded
from, so keep them together. Serving them from your own site is best: it keeps working when GitHub
doesn't, and a strict Content-Security-Policy needs nothing more.

For self-hosted upgrades, upload each complete build to a fresh version folder. Switch
the script tag only after the upload finishes. Keep older folders available for open
tabs and cached pages, which may still ask for their menu, move pictures or other parts.

**Loading it from GitHub Pages.** You can also point the tag at the hosted file. Version folders
never change, so you can pin the file with its hash:

```html
<script defer src="https://carlsenares-dev.github.io/companions/v0.1.0/companions.min.js"
  integrity="sha384-…" crossorigin="anonymous" data-companions="bit,chrome"></script>
```

To get the hash of a version:

```sh
curl -s https://carlsenares-dev.github.io/companions/v0.1.0/companions.min.js | openssl dgst -sha384 -binary | openssl base64 -A
```

Then put `sha384-` in front of what it prints. The hash covers the script only: the companions'
files it loads from its folder aren't covered (a browser can't check a hash for a file a script
imports itself), so serve them from your own site where that matters. A page with a
Content-Security-Policy also needs `https://carlsenares-dev.github.io` in its `script-src` (the
companions' files load as module scripts; GitHub Pages allows that from any site), and in its
`connect-src` and `img-src` for the small pictures in the settings
(see [Content-Security-Policy](#content-security-policy)).

## Options

### The tag

| Attribute | What it does |
|---|---|
| `data-companions="bit,chrome"` | Who comes, as a comma-separated list of ids (the folder names in [`companions/`](../companions/index.json)). Unknown ids are left out with a warning in the console. Without it, Bit (the app's face) comes alone. Phones get only the first one. |
| `data-size="4"` | The pixel scale, 2 to 8. The default is 4, also for any other value, with a warning in the console. One between the whole ones (2.5) is drawn in whole pixels of the screen, so at 3 where a CSS pixel is one. Phones use 3 instead (see `phone` below). |
| `data-activity="calm"` | How lively they are: `lively`, `normal`, `calm` (the default), `chill` or `background`. |
| `data-gatherings="normal"` | How often they play together or throw a party: `often`, `normal` (the default), `sometimes`, `rarely` or `never`. Parties and games happen on one clock for the page, about every 6 to 10 minutes at `normal` activity and rarer the calmer it is (every 12 to 20 at `calm`); this makes them that much more or less frequent, and the visits and games some companions start with others too. The page's choice only: the settings don't offer it, and it isn't saved. |
| `data-language="de"` | The page's language: the settings' "Like this page" (the default) takes it first, before the page's `<html lang>` and then the browser's languages. One of `en`, `de`, `es`, `fr`, `pt-BR`, `it`, `ja`, `zh-Hans`, `ko`, `ru` (a tag like `de-AT` or `pt` finds its language too). The visitor's own pick in the settings wins and is saved. Only the texts of the language in use are loaded (one small file of its own). |
| `data-scroll="ride"` | Keep companions with their page spots, even off screen. The default, `fall`, lets them fall onto what is below when a spot leaves the screen. Unknown values warn once and use `fall`. |
| `data-settings-button="false"` | No round button. Use your own: any element with `data-companions-settings` opens the settings. The companions then have the whole bottom edge; with the button they keep off its last 56 pixels on both sides, whichever corner it is in. |
| `data-storage="mysite"` | Keep the visitor's choices under another name than `companions` (see [Privacy](#privacy)). |
| `data-autostart="false"` | Don't start on their own: your script calls `Companions.start(options)`. |

The tag's `nonce`, if it has one, is used for the styles (see [Content-Security-Policy](#content-security-policy)).

### Starting them from a script

With `data-autostart="false"`, a script after the tag starts them. Its options win over the
tag's attributes:

```js
await Companions.start({
  companions: ['ares', 'chrome', 'ferris'],
  looks: { ares: { skin: 'golden' } },        // Golden God, unless the visitor chose otherwise
  size: 4,                      // 2 to 8
  activity: 'calm',
  gatherings: 'rarely',
  scroll: 'ride',
  spots: { ares: { on: '#name', at: 0.85 }, chrome: { on: '#search', rest: 'sit' } },
  settingsButton: true,
  storage: 'companions',
  phone: { companions: ['ares'], size: 3, spots: { ares: { on: '#name' } } },
});
```

Every option is optional. `phone.companions` replaces the first-one-only rule on phones, and
`phone.size` the phone size. `nonce` gives the styles a nonce where there is no tag to take it
from (see [As a module](#as-a-module)). A phone is a narrow screen (600 CSS pixels or less) or a touch screen
as the main pointer, so touch tablets count as phones too.

| Script option | What it does |
|---|---|
| `mount: element` | Append the overlay inside this element instead of the body. Choose a visible container without clipping, transforms or zoom. |
| `language: 'de'` | The page's language, as `data-language`. |
| `scroll: 'ride'` | Ride along with page spots, including off screen, in Moving and Still. The default is `'fall'`; an unknown value warns once and uses it. Also available as `data-scroll`. |
| `spots: { ares: { on: '#name', at: 0.85, rest: 'stand' } }` | Opening spots by companion id. `on` is a CSS selector (its first match) or an element: above a heading's first line, otherwise on its own box's top edge (a heading with a box of its own, like a background, falls back to that box's top edge). `at` is a fraction from 0 to 1 (default 0.5, kept inside the spot's ends). `rest` is `'stand'` (default) or `'sit'`; headings and other standing-only spots make it stand. Used only at the start, without a puff or hop, including in Still. Missing, covered, off-screen, too small or occupied spots use the usual opening choice instead, which leaves the other companions' chosen spots free. Unknown ids, invalid selectors and selectors matching nothing warn once; off-screen or too small spots don't. Scripts only. |
| `phone: { spots: { ares: { on: '#phone-name' } } }` | Opening spots for phones instead of `spots`. Without it phones use `spots` too. Starting spots are never saved; companions brought later choose their usual spots. Scripts only. |
| `looks: { ares: { skin: 'golden' } }` | Starting looks by companion id: any of `skin`, `outfit: { head, body }`, `size` (a relative step from −2 to 2) and `parachute: { color, pattern }`. Leaves `does` alone. Unknown ids, skins and outfits are skipped with one console warning each; a skin or outfit is checked when its design loads. Scripts only; there is no tag attribute. |

`start()` returns a promise of the API. While they run (or are starting), calling it again
returns the same start and ignores the new options. To start with other options, `await
Companions.destroy()` first. A companion whose file can't be loaded doesn't stop the start: a `change`
`{ type: 'failed', id, text }` reports it and the others come. If none can be loaded, it starts with
nobody, and the visitor can still pick another with the settings button. Startup times out after
30 seconds. Calling `destroy()` during startup cancels it immediately and rejects the pending
`start()` with an `AbortError`. Calls to `start()` during teardown share one restart.

### Which settings win

From weakest to strongest: the built-in defaults, then the page's options (the tag or `start()`),
then the visitor's own choices in the settings sheet or through `setOptions`, `setOnScreen` and
`setCompanion`. Once a visitor has changed who is on the
page, their list wins: a companion you add to the tag later doesn't appear for them. (A list with
only companions that no longer exist counts as none; an empty one keeps everyone off the page.)
`Companions.reset()` forgets their choices. Nothing is saved until the visitor changes
something, so a page's new options reach every visitor who never did.

For each companion, the built-in looks come first, then the page's `looks[id]`, then the visitor's
saved `companion.<id>` settings. Outfit and parachute fields merge. The page's looks are never
saved: changing them later reaches every visitor who never changed that companion. Once the
visitor changes it in the sheet or through `setCompanion`, its settings are saved as usual.
`getCompanion(id)` returns the looks in effect, including for one brought later by `load()` or
`setOnScreen()`. `reset()` brings back the page's looks too.

Open tabs keep their own companions on screen. When you change a setting or add or remove
someone, the tab applies just that edit to the latest saved choices, including after Back.

## A menu of your own: `window.Companions`

The script makes `window.Companions`. A deferred script after the tag can register listeners
straight away. Before giving the companions anything to do, `await Companions.start()`.
This waits for the automatic start too. With `data-autostart="false"`, pass your options to that call.
If that name is already in use the script warns once and leaves the page alone. An element with that id or name
doesn't count.

| Name | What it does |
|---|---|
| `version` | The version of the script, like `'0.1.0'`. |
| `start(options)` | Starts them (see above). Returns a promise of the API. |
| `destroy()` | Takes everything away again: the overlay, the listeners, the frames. Returns a promise. |
| `pause()`, `resume()` | Your own pause, for a video playing, say. Until `resume()` companions hold still, the button disappears and the page gets the clicks. A settings sheet already open stays usable. |
| `reset()` | Forgets the visitor's choices and starts again with the page's options. |
| `openSettings(opener)`, `closeSettings()` | Opens or closes the settings sheet. Focus goes back to `opener` (an element) when it closes. |
| `on(name, callback)` | Listens to an event (below). Returns a function that stops listening. |
| `getOptions()` | `{ size, activity, gatherings, companions, alive, motion, language, languageInUse, systemLanguage, systemLanguageFrom }`: `companions` are the ids on screen, `motion` is the visitor's Pause choice, `'moving'`, `'still'` or `'hidden'`; `language` the language chosen (`'auto'` or a code), `languageInUse` the one whose texts are in use (English while a language has no texts yet), `systemLanguage` what `'auto'` picks on this page, `systemLanguageFrom` whether your page says so (`'page'`) or the visitor's browser (`'system'`). |
| `setOptions(changes)` | Changes any of `size` (as `data-size`: what isn't one from 2 to 8 gives the default, with a warning), `activity`, `gatherings` (for this visit: it isn't saved), `companions` (the ids on screen), `motion` and `language` (`'auto'` or a code; saved). Those in `companions` that haven't loaded yet come once they have. |
| `setOnScreen(id, on)` | Brings one companion onto the page or takes it off. One that isn't on the page yet first loads its file: then it returns a promise, and it comes unless it was taken off again meanwhile. With `{ place: { on, x } }` it stands at that very point from the start: see [At a point you say](#at-a-point-you-say). |
| `addDesign(design)`, `removeDesign(id)` | A companion of your own, made in the pixel editor or from a player skin: see [Companions of your own](#companions-of-your-own). Both return a promise. |
| `getCompanion(id)`, `setCompanion(id, settings)` | One companion's settings: `{ skin, outfit: { head, body }, size, activity, parachute: { color, pattern }, paint, does }`. `paint` is which of its colors take a skin's color (`{}`: as designed; `runtime/README.md`). `activity` is its own behavior level (`lively`, `normal`, `calm`, `chill`, `background` or `still`: it stays where it is and takes part in nothing; `runtime/README.md`), or `null`: like everyone. `setCompanion` changes only the fields you pass (a `does` or `paint` object replaces the old one). |
| `forNow(id, { activity, does })` | For a scene of yours: it goes by this level, by these switches or both, whatever the visitor chose. Nothing of it is saved, and the menu and `getCompanion` go on showing the visitor's own settings. What the visitor changes meanwhile counts at once and ends it for just that. The next call replaces it, `forNow(id, null)` takes it back. It works before the companion has loaded, too: then it has it from the start |
| `getCompanions()` | Every id in the script. |
| `designs()` | `[{ id, name, group, about, onScreen }]` for every companion in the script. `about`, its description, comes with its design: it is `''` until `load()` has brought that (those on the page always have theirs). |
| `load(ids)` | Loads these companions ahead, so that they go on screen at once: each one's own file, up to eight of them. For more, or without `ids`, it loads the one file with every design. Returns a promise. A menu of your own awaits it before it calls `skins`, `outfits`, `drawPortrait` or `getCompanion`, or shows `about`, for companions that aren't on the page. |
| `groups()` | The group names in the order the settings show them (Originals, Critters, Monsters, Objects, Holidays, Apps, Mascots, Classics, Mythology). |
| `skins(id)` | Its skins: `[{ key, label, own, moving, swatch }]`. `swatch` is a CSS background for a round chip. |
| `outfits(id)` | What it can wear, by slot: `{ head: [{ key, label }], body: [...] }`, only the slots it has. |
| `sizes()` | The size steps next to the others: `[{ step: -2, label: 'Tiny' }, …, { step: 2, label: 'Huge' }]`. |
| `drawPortrait(canvas, id)` | Draws it on a canvas, still, as big as fits, standing on the bottom edge, in its current looks. |
| `drawBubble(canvas, text, { scale })` | Draws a speech bubble in the companions' pixel font, tail down, sized to fit, and sets the canvas's CSS size. Returns `{ width, height }`. |
| `regions()` | Where they are now, in viewport pixels, and how they are (the box around all that takes clicks; between its parts the page gets them, and all of them while it is over a control it can't leave): `[{ id, x, y, width, height, asleep, free, onHold }]`. `asleep`: it's napping. `free`: it's on the page, idle, awake and not picked up (so it would wave, or go on hold). `onHold`: your `hold()` keeps it. |
| `wave(id)` | It waves, if it's on the page and free (or on hold: then it stays on hold). Returns whether it did. |
| `shows(id)` | Its Show me's: `[{ key, action, partner, way }]`, a move it can show now (`runtime/README.md`, Show me): one per action it can do, keyed by the action (`'jetpack'`, `'nap'`), and `'pests:bug'`, `'pests:glitch'`, each attack of one that has several (`'attack.hoplite.thrust'`), `'fight.duel'`, the last resort of one that has one (`'fight.ultra'`), `'fight.evil'`, `'party.host'`, `'near'`, `'far'` … `partner` says it needs another companion, `way` that it is one of its ways to travel. Needs its design; what depends on its abilities shows once it has been on the page. |
| `partners(id, key)` | Who could be the partner of one that needs one (ids, best first: on the page and free, on the page, the others). |
| `showMe(id, key, { with })` | It does that now, once, whatever its switches say, with the partner `with` if it needs one (else the first of `partners`). One not on the page comes for it and leaves again afterwards (who is on the page doesn't change). Returns a promise: `true` once it played, `false` when it couldn't. In Still it plays and they hold still again; in Hidden they show for it and are hidden again. The first one loads the code that plays them and begins once it's here, unless the visitor has been at the settings, which bring it along. With `place` it goes to that point by the way to travel `key`: see [At a point you say](#at-a-point-you-say). |
| `party({ ms, beat })`, `party(false)` | Everybody dances, at once. Returns a promise of who did, once the last has stopped: see [A party](#a-party). |
| `snowman(false)` | Takes away the snowman that two built (`showMe(id, 'snowman', { with, place })`): see [A snowman](#a-snowman). A promise, for when it is gone. |
| `hold(id, on)` | `hold(id)` keeps it where it is, for a bubble over it, say: it starts nothing new of its own (it still rides along when the page scrolls) until `hold(id, false)`. Returns whether it's on hold: `false` when it isn't free. The hold ends by itself when the visitor picks it up or changes Motion, when its place goes away, when it leaves the page, and on `destroy()`; `onHold` in `regions()` then turns `false`. |

Everything from `getOptions()` down, except `addDesign` and `removeDesign`, throws while they aren't running (`party` rejects).
Ids that don't exist throw too, and so do `skins`, `outfits`, `drawPortrait`, `getCompanion` and `setCompanion` for one whose
design hasn't loaded yet (those on the page always have theirs; `load()` brings the others).

Events:

| Event | Gets |
|---|---|
| `start` | The API, once they run (again after `reset()`). |
| `click` | `{ id }` when a companion is clicked or tapped (pressed and let go without dragging), before its own reaction: hearts and a hop, or waking up. Dragging does not fire it. |
| `change` | `{ type: 'onScreen', id, on }`, `{ type: 'companion', id }` (its looks or what it does), `{ type: 'loaded', ids, moves }` (their designs arrived; with `moves`, their abilities too), `{ type: 'visit', id, on }` (one came for a Show me, or left again), `{ type: 'designs', id, how }` (`'added'` or `'removed'`: your own) or `{ type: 'options' }` (also once a language's texts are in). |
| `party` | `{ on: true }` with the first beat of your `party()`, `{ on: false, ids }` once the last dancer has stopped. |
| `settings` | `{ open }` when the settings sheet opens or closes. |
| `hitRegions` | The same list as `regions()`, after every frame (empty after one that failed). |
| `frame` | The animation time of every frame. |
| `destroy` | Nothing, once they are gone, also when they [leave by themselves](#pages-they-cant-work-with). |

A small menu of your own, with a portrait, the skins and an on/off button for each companion:

```html
<script defer src="/companions/companions.min.js" data-companions="clawd" data-settings-button="false"></script>
<script defer src="/js/companion-menu.js"></script>
...
<button type="button" data-companions-settings>More settings</button>
<div id="companion-menu"></div>
```

```js
// companion-menu.js
const menu = document.getElementById('companion-menu');

function render() {
  menu.replaceChildren(...Companions.designs().map(design => {
    const portrait = document.createElement('canvas');
    portrait.width = portrait.height = 64 * devicePixelRatio;  // it draws as big as fits
    portrait.style.width = portrait.style.height = '64px';    // style properties are fine under a CSP
    Companions.drawPortrait(portrait, design.id);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.textContent = design.name;
    toggle.setAttribute('aria-pressed', String(design.onScreen));
    toggle.addEventListener('click', () => Companions.setOnScreen(design.id, !design.onScreen));

    const skins = Companions.skins(design.id).map(skin => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.title = skin.label;
      chip.style.background = skin.swatch;
      chip.addEventListener('click', () => Companions.setCompanion(design.id, { skin: skin.key }));
      return chip;
    });

    const item = document.createElement('div');
    item.append(portrait, toggle, ...skins);
    return item;
  }));
}

// Every design first (one file), for the portraits and skins of those not on the page.
Companions.on('start', () => Companions.load().then(render));   // also after reset()
Companions.on('change', render);   // the settings sheet changes things too
```

A bubble of your own over a companion, which stays put while the bubble shows. Give the bubble's
element `data-companions-ignore`: otherwise the companions take it for part of the page, and the
speaker loses the room above its spot, falls, and the hold ends.

```js
const speaker = Companions.regions().find(r => r.free);
if (speaker && Companions.wave(speaker.id)) Companions.hold(speaker.id);
const off = Companions.on('hitRegions', list => {
  const r = list.find(q => q.id === speaker.id);
  if (!r || r.asleep || !r.onHold) { hideBubble(); off(); }   // picked up, gone, Motion changed...
  else placeBubble(r);                                        // above r.y, in the middle of r.x .. r.x + r.width
});
// When your bubble closes: Companions.hold(speaker.id, false);
```

A deferred script after the tag runs before the companions have started, so `start` reaches it.
A script that may run later can `await Companions.start()`: while they run, it returns the same
start.

### Companions of your own

A companion somebody made in the pixel editor or from a player skin, given as the object the maker writes (its `id` is
`my-` and 12 of a-z and 0-9). Before the start, it can be there from the start, with a spot and looks like any other:

```js
await Companions.addDesign(design);                    // from JSON.parse(...), say
await Companions.start({ companions: [design.id, 'bit'] });
```

While they run, `await Companions.addDesign(design)` lists it (`designs()`, the settings, under "Yours"), and
`setOnScreen(design.id, true)` puts it on the page. `Companions.removeDesign(id)` takes it off the page and out of the lists.

- The promise is `true` once the companion and its moves are here (`false` when `removeDesign` came first). It
  rejects with the reason when the design is refused, when there is one with this id already, or when something it needs can't be
  loaded; nothing on the page has changed then. To change a design, remove it and add the new one.
- A design is checked by the same code as a file in the app: only fields and moves the engine knows come through, in their limits,
  and at most 256 kB of them. Nothing in it is run, and its name is text wherever it shows. Still, show only designs
  you would show as pictures: what somebody has drawn or written is not looked at.
- Only a script on your page can add one; an attribute, the address or saved choices can't. Yours stay over `reset()`, `destroy()`
  and another `start()`, until the page is left. A visitor's saved looks for one are found again the next time. If a visitor put
  it on the page, it is there again only when you add it before the start.
- The first one loads the code for it (49.3 kB gzip), each a small file for every move it has, and one from a player skin the 3.9 kB
  for chosen colors. A page without one loads nothing of it.

### At a point you say

`setOnScreen(id, true, { place })` puts a companion that isn't on the page yet at one very point of an element of yours: there
from its first frame, without a puff, a hop or a trip, also in Still. So a picture of it on your page can turn into it.

```js
const there = await Companions.setOnScreen('bit', true, { place: { on: '#window', x: 130 } });
if (there) picture.hidden = true;                     // it has just been drawn there
```

- `on` is an element or a selector, `x` how far from its left edge the middle of the companion is, in CSS pixels, `rest` is
  `'stand'` (the default) or `'sit'`. It stands on the element's top edge, or above the letters of a heading, like with `spots`.
  Give an element without a visible box `data-companions-surface`. It may have come onto the page just before the call.
- The promise is `true` once it is drawn there. It is `false`, and nobody comes, when the point has no room for its whole
  body (its middle about 9 of its pixels from the ends, 36 CSS pixels at size 4, more for a wide one; no text, picture or
  box of the page right above the edge, also not of something further back), when it is covered or off the screen, when
  another companion is within 20 of its pixels, when it is on the page already, or when you asked something else of it
  meanwhile. A selector that matches nothing, an `x` that is no number or an unknown id rejects.
- While they are paused, hidden or in a hidden tab nothing is drawn, and the promise waits.
  The companion can already be in the list. If the point goes away or is covered before
  the first drawing, the companion leaves the list and the promise gives `false`.
- Then it leads its own life: it rests a while first, and goes on. (A very wide one, like the Lisp alien, that comes just
  past those 20 pixels stands half over the other one, and one of the two may soon step aside.) `hold(id)` right after the promise keeps it there
  (`false` when nobody has moved the mouse or typed for 45 seconds: then it naps there).
- Near the top of the window its head can be cut off, as with `spots`. An element once named here counts as a place you
  chose until the next start: companions on it keep their clicks (The page's controls, below).

`showMe(id, way, { place })` has one go to such a point by one of its ways to travel: `'jetpack'`, `'hook'`, `'wormhole'`,
`'skywindows'`, `'parachute'` (only down) or one of its own. `true` once it is there, `false` when it can't stand there or
the place went away, or something lay over it and it came down beside the point. The general ones are for companions without a
way of their own, and for those you add yourself (unless the design leaves one out); in `shows(id)` its ways have `way: true`.

With `'far'` it goes there by whichever of its ways it would take by itself, which every companion can: up, down or along (then it
walks). Picked up or sent away on the way it hasn't arrived: `false`, at once. Sent away before it has set out, it stays away.

```js
await Companions.showMe('bit', 'far', { place: { on: '#window', x: 200 } });
```

**A fall it always catches.** When the thing it stands on goes away, a companion falls. One whose parachute is on opens it
whenever it falls more than 30 of its pixels (120 CSS pixels at size 4), and with a shorter fall never; no chance is in it.
Only its own ways to travel come before that, so switch those off (they are in `design.moves.travel`; one from a player skin
has `playerbridge`, `playersave`, `playertree`, `playerfirework` and `playerbubble`). The others just fall with theirs off:

```js
const off = Object.fromEntries((design.moves?.travel ?? []).map(way => [way, false]));
Companions.forNow(design.id, { does: { ...off, parachute: true } });
Companions.forNow('bit', { does: { parachute: false } });
```

Once the scene is over, `Companions.forNow(id, null)` has them do as the visitor chose again.
In Still nobody falls: they appear at another place.

### A party

`Companions.party()` has everybody on the page dance from the first beat, each in colored light of its own, without the
speaker and the lamps somebody sets up for a party of theirs. For music of yours:

```js
player.addEventListener('play', async () => {
  const danced = await Companions.party({ ms: 30000, beat: 500 });   // the ids of all who danced
  if (danced.length) player.pause();                                 // nobody dances any more (empty: nobody did, let it play)
});
player.addEventListener('pause', () => Companions.party(false));
```

- It ends after `ms` milliseconds (24 seconds without it, `Infinity`: never by itself) or with `party(false)`. `beat` is the length of a beat in
  milliseconds, 300 to 2000 (500 without it: 120 beats a minute). While one is on, another `party()` only waits for its end.
- Whoever naps wakes up, whoever does something of its own on the spot leaves it. One on its way somewhere arrives first, one
  that comes onto the page later joins in, and so does one that watches a duel. Left out until they are free: one
  in the visitor's hand, in a duel or a game, at a party of their own (then all of them can be, and yours never begins), in a
  Show me or on your `hold()`. Always left out: one whose own level is Still, and
  one whose "Joins parties" the visitor has switched off.
- The promise comes when the last one has stopped, also when that is early: when everybody left the page, was
  picked up or kept busy for five seconds, when the visitor chose Still or Hidden (or types, on a phone), or on
  `destroy()`. When it never began it is an empty list, for visitors who asked for less motion right away: your music needn't
  stop for that. The event `party` says when the first beat is, for music that
  should begin with it.
- In Still, and so for visitors who asked for less motion until they pick Moving, there is no party. While they are paused
  or the tab is hidden, a party stands still too.

The first of these calls (`place` or `party`) loads their shared code. If that file fails to load,
the call rejects. A `showMe` for travel also brings the player. The first party with someone to dance loads the dancing. Calling `party(false)`
while no party is on preloads the dancing.
Call it early so the first party doesn't wait for the files. While they load everybody goes on with what they do.
When the dancing can't be had, the promise comes with an empty list. A visitor in Still or Hidden never loads it.

### A snowman

Two who are on the page build a snowman at a point you name, as they do in the app when it snows: each rolls a ball, one lifts while the other
holds, and they dress it by turns. A little snow of its own comes up there first, is used up as the balls grow, and what is left lies round its foot.

```js
await Companions.start();                              // even with two deferred scripts
await Companions.snowman(false);                       // optional warm-up when there is none
const stands = await Companions.showMe('frog', 'snowman', { with: 'fox', place: { on: '#bar', x: 400 }, after: 60000 });
```

- `on` and `x` are as above, `x` where the snowman's middle comes. Both have to be on the page, awake and free; where doesn't matter: they walk there, fly or come down, also when
  you have only just laid that element under them.
- Whoever else is free and stands nearer to `x` than 62 squares (`'tiny'`: 47) is sent on as the two begin: further along its line where that is long enough, else to any other
  place of the page. So keep others farther away, or on the same long line. One you keep there (`hold`) stays, and nearer than some 50 squares (`'tiny'`: 35) there is no room then.
- `foot: { on, x }` says where he stands from the moment he is built, when that is something else than where they build him: `x` CSS pixels from the left edge of that element, at the height
  of its top edge. It can be any element, also one that nobody could stand on. Always supply both `place.on` and `place.x`.
  Once the build answers `true`, you can remove the element named by `place.on` if you gave a separate `foot`.
  All that element is in is behind him, whatever you add to the page or take away; what you open
  over him, a dialog say, covers him. So does anything new there that the element isn't in: put it inside what he stands in front of, and give a picture you lay behind him later on
  `aria-hidden="true"`.
- `size` is `'big'`, `'small'` or `'tiny'`; without it, it is the largest there is room for. In squares (as large as `size` says, 4 CSS pixels at size 4):

  | | edge to either side of `x` | room above the edge | from the first ball to the last look |
  |---|---|---|---|
  | `'big'` | 45 | 31 | 17 s |
  | `'small'` | 45 | 28 | 13 s |
  | `'tiny'` | 30 | 16 | 9 s |

  (A few wide ones need up to 5 more for the two smaller sizes.)
- `heap: false` leaves out the little snow, for a page that has drawn a hill there itself. `heap: { top, edge, body, front }` gives it colors of yours,
  any of the four: where the light falls, the line along the top, what is below that, and what is far down. With `lies: true` among them the hill doesn't come up softly but lies there whole
  from the first picture, for a page that has drawn [the same hill](#the-hill-of-a-snowman) until then.
- The promise is `true` once it stands there, whole. It is `false`, and nothing of it stays, when there is no room, when one of the two isn't on the page, is napping,
  in the visitor's hand or in a duel, when one is called away or picked up before the head is on (after that it is finished all the same), when the place goes away, after `destroy()`, or while there is one already.
  Then you can ask again at once: it waits until what is left of the last one is gone. A `size` or an `after` (a number, 0 or more) that can't be meant rejects, as a wrong place does.
- It goes along when the page scrolls or the element moves, also while they build, and comes down when the element goes away or isn't shown any more.
  Once it stands there nothing is worked out for it any more. `after` is how many milliseconds later it goes by itself; `Companions.snowman(false)` takes it away: it sinks
  within two seconds, and the promise comes when it is gone. Then there can be another.
- In Still, and so for visitors who asked for less motion, it is there at once, whole, and nobody goes anywhere. Only what is left of the hill lies round its foot, not half as wide: a page
  that draws hills draws none for it then. `Companions.snowman(false)` takes it away at once there.
  When the visitor chooses Still while they build, the promise is `false` at once, nothing of it stays, and nobody goes on: each stops where it is.
- In Hidden there is none: when the visitor chooses that while they build, the promise is `false` at once. One that stands already is there again when they are shown again, and
  `Companions.snowman(false)` takes it away at once.
- A pause or a background tab holds building and sinking until the animation can resume.
  Removing a static snowman works even on pause. Removal also cancels earlier builds still loading or waiting for the last hill to sink.

Both calls require a running page, even for warm-up. They reject before start or if the shared
`directed` file fails to load. If the separate snowman scene fails to load, both answer `false`.
Each file wait has a 30-second limit and answers `false` on timeout or teardown.
A placed snowman needs no Show me player.

#### The hill of a snowman

To draw it yourself: its middle is at `x`, its foot on the edge they stand on. It is one smooth line with a soft edge. `d` squares beside `x` (a square is 4 CSS pixels at size 4) it is `h(d)` squares high:

```js
const h = d => (Math.abs(d) < wide / 2 ? high * Math.min(1, 1.06 * Math.cos(d / wide * Math.PI) ** 2) : 0);
```

`'big'` is 104 `wide` and 8 `high`, `'small'` 96 and 7, `'tiny'` 60 and 4. (Where the edge ends sooner on one side, half of `wide` is there a square less than it reaches.) Its very edge has the color `edge`,
which goes over into `top` within the first 0.7 squares. The light goes `0.6 + 0.3 * h(d) + 0.2 * (h(d + 5) - h(d - 5))` squares deep, but at least half a square and at most 0.55 of what lies there. From the top down to there `top` gets a little of `body`,
below that it is more and more `body`, and far down more and more `front`. With `edge` like `top` that is the hill to within half a square. Say the `size` when you ask, load the file before (`Companions.snowman(false)`), and leave yours there for
some 50 ms after you have asked: ours is drawn right over it. (After a try that came to nothing, wait for `Companions.snowman(false)` first.)

## Page hints

The companions find their places on their own. A few attributes help where the page knows better:

- `data-companions-surface` on an element: its top edge is a good place to stand, even without a
  visible box.
- `data-companions-ignore` leaves an element and its contents alone. Changes inside it do not
  trigger a new search for places. A change to the page's size still does, and a control in it
  still gets its clicks when a companion is over it.
- `data-companions-settings` on any element, also one added later: a click on it opens the
  settings.

They never stand inside text fields, editors (`contenteditable`, `textarea`, CodeMirror, Monaco,
Ace) or code blocks (`<pre>`, including transparent ones), and never where their body would cover text or a control. On a heading they
stand (never sit) just above its letters, accents included; at the end of a line one sits right
after the last word (a wide one keeps its whole body off it), never further along the empty line; a
hat counts toward the room a companion needs. On a search
field, or a button or box whose content starts right under its top edge, they stand too, so no
legs hang over its label or icon. A search field's
inside is a place only while it's empty and not focused. Hidden elements and anything with
`aria-hidden="true"` are left out. Something on top that paints nothing (an empty link stretched
over a whole card or tile to make it one link) doesn't hide what is under it. When you scroll, a
companion rides along with its place. By default, when the place leaves the screen, it falls or
parachutes onto what is below (in Still it reappears instead). With `scroll: 'ride'` it stays with
the place off screen and returns with it: see [How they behave](#how-they-behave).

They appear on the page's own places and prefer them while they roam. They walk across the bottom
edge of the window on their way somewhere, but stay there (stand around, sit, nap, pull out a bed
or throw a party) only where nothing on the page passes under it, like wide side margins;
elsewhere they move on. A fixed bar along the bottom, at least 70% of the width, becomes that
bottom edge.

Autonomous idle moves also respect the free height above their spot. The engine measures their
body poses, jumps and props from the real drawing code; a wheel or rain cloud that would reach
into content above is left out of the idle choice. The drawing must also stay within the
surface span whose room was measured. Brief particle effects (hearts, sparkles, puffs) do not
restrict the choice. With nothing that fits they carry on with their ordinary small fidgets.
Hosts/spots without room measurements keep their existing behavior. For regeneration and the
conservative handling of group/travelling idles, see [Measuring idle reach](../runtime/README.md#measuring-idle-reach):

```sh
node tools/idle-reach.mjs          # regenerate engine/idle-reach-data.js in plain Node
node tools/idle-reach.mjs --check  # fail if the table or its source stamp is stale
```

Those that float (Moby Dock, Mallow, Spark and Cupid) now and then fly around
slowly in the page's empty parts, wide margins and gaps, keeping their whole body off text,
controls, images and boxes; when the page scrolls something under one, it moves on. Not while a
modal dialog is open on the page.

## Content-Security-Policy

The script works under a strict policy, like `default-src 'self'`: no inline scripts, no inline
styles, no `eval`, no fonts. It loads its companions' files as module scripts
from its own folder, so served from your own site, `script-src 'self'` is all it needs. Its styles go in a constructable stylesheet inside its own
shadow root, and positions are set as style properties; a policy allows both without
`'unsafe-inline'`. With Trusted Types (`require-trusted-types-for 'script'`) it needs no policy of its own there.

One thing in the settings is more than scripts: the small pictures of a companion's moves, on its tab Moves. They are a list
(`stills.json`) and a picture (`stills.png`) from the same folder. Under a policy with a `default-src` that doesn't allow that
(`'none'`), add `connect-src 'self'; img-src 'self'`, or the moves stand there with their names alone. With the script from
GitHub Pages it is `https://carlsenares-dev.github.io` in both instead of `'self'`.

Older browsers without constructable stylesheets (Safari before 16.4) get a `<style>` element
instead. For those, give the tag a nonce and allow it for styles too:

```html
<script defer nonce="r4nd0m" src="/companions/companions.min.js"></script>
```

```text
Content-Security-Policy: script-src 'self' 'nonce-r4nd0m'; style-src 'self' 'nonce-r4nd0m'
```

The nonce must be new on every page load, like any nonce.

## Privacy

No cookies, no tracking, and nothing is sent anywhere: all the script asks for are its own files, from the folder it lies in.
A visitor's choices stay in their own browser, and only once they change something. Whoever only looks around in the settings
leaves nothing behind (`test/sheet.mjs` goes everywhere in them and looks at both stores):

- `localStorage`: `companions.onScreen`, `companions.size`, `companions.activity`,
  `companions.companion.<id>` (each one's looks, behavior and what it does), `companions.language`
  (the language picked in the settings), `companions.events` (what is switched for all of them at once) and how the settings look:
  `companions.panel.theme`, `.panel.color`, `.panel.density`, `.panel.moves` and `.panel.dots`. With the first
  change also `companions.panel.known` and `.panel.used`: the companions that aren't new to this visitor,
  and those that were ever on the page (ids, for "New" and "Used before" under Add companions).
  Older versions also kept `companions.gatherings` and, of the settings, `companions.panel.colors`,
  `.panel.list`, `.panel.filter`, `.panel.columns` and `.panel.tab`; they are no longer read, and
  `reset()` removes them with the rest.
- `sessionStorage`: `companions.motion`, the Pause choice, for this visit only.

`data-storage="mysite"` puts them under `mysite.` instead. Where site data is blocked (some
private windows), the choices are kept in memory until the page closes. `Companions.reset()`
removes the listed choices, including old individual looks for known companion ids. Other keys with
the same prefix stay. Choose a prefix where the listed keys are free.

## License

The script is under the GNU Affero General Public License v3.0 only (AGPL-3.0-only), like all code here. A page that has it, a
company's or a person's, passes it on to every visitor, so:

- `companions.min.js` keeps its first line, which says whose it is and where the source is, and `LICENSES.txt` stays next to it.
- Whoever changes it offers their visitors the source of the changed version, under the same license.

The characters belong to their owners, whatever the license of the code: [NOTICE.md](../NOTICE.md) lists them and their terms.

## How they behave

- **Hidden tab:** while the tab is in the background, everything stops: no drawing, no timers.
  They carry on where they were when it comes back.
- **Reduced motion:** for visitors whose system asks for reduced motion, they start Still, until
  the visitor picks Moving in the settings.
- **Scrolling with `scroll: 'ride'`:** companions stay attached to their page spots, sliding out
  of view and back with the page. The window clips the drawing at its edges, without a fade.
  Out of view they wait, starting no trips, parties or games, and aren't `free`. Sitting, standing
  and lounging keep their resting pose; sleepers wake. A walk or flight ends on its destination
  when it scrolls away, then waits there too. Something on top of its spot (a modal dialog and its
  backdrop, a banner) works the same way: it waits on the spot out of sight and is back there when
  the spot shows again. This also works in Still. If the element is gone,
  or its spot is unusable when it returns, the companion waits out of sight; once the page is
  quiet it fades in at the nearest free spot, or keeps waiting if there is none. Spots on the
  bottom edge of the window keep their usual rules. Picking one up and letting go still works
  as usual. Without this option scrolling keeps its usual behavior.
- **A page that draws itself anew:** when a page replaces a part of itself by the same again (`innerHTML`, a
  framework, a copy in the element's place), whoever is on it or on the way to it stays. A new element goes on as the
  old one when it is equal to it (elements, attributes and texts) and in its place: between the same neighbors that
  stayed, counted from the same end. New text in an element moves the line's end at once. Everything else is new to
  them, and a companion there falls and finds another place. So do these, which look the same to the eye:
  - an element that was off the page for a frame or more before its copy came, and one put back on the other side of
    something that stayed;
  - a list drawn anew with entries added or taken away at both ends at once, or in the middle of what is left;
  - equal parts inside a new element that differs elsewhere;
  - a part too big to compare between two frames: one look touches at most 30,000 nodes, about three for each
    node the page took away (a list of 3,000 rows is kept, one of 10,000 isn't);
  - an element the page changed after taking it away, before the next frame: it is compared as it is then.
  - a copy that replaced the original while the companions were paused or hidden. They take a fresh
    look when they return.

  For up to half a second, until the page is looked through again: a live element moved into another box that cuts it
  off is still cut by the old one; a block replaced by its copy whose text moves with the focus keeps its old line
  ends; and changes inside a shadow root that is new aren't seen.
- **Nowhere to stay:** they stay on the bottom edge of the window only where nothing passes under
  it. With no such stretch and no free place on the page either (a dialog covers everything, say),
  a companion fades out instead of standing over the page, and fades back in at the first place
  that turns up.
- **Still:** they do nothing of their own: no walking, hopping, falling or flying, no parties, no
  moving skins. They sit or stand on the page's own places (the ones they use while moving, where
  they fit and cover nothing) and ride along with them as the page scrolls, like a picture in the
  text. With the default `scroll: 'fall'`, when a place leaves the screen or loses its room, the
  companion is gone at once; once the page has stopped scrolling for a moment, it appears at the
  free place nearest to where it was,
  fading in (no trip there). The bottom edge of the window only where nothing passes under it, as
  the last resort; with no free place at all it waits out of sight and comes back when one is
  free. It never stands over text, links, buttons or fields. Visitors can still pick one up: let
  go, it goes straight to the nearest place, without a fall. Choosing Still, each takes its place
  the same way; back to Moving, they carry on from where they are.
- **Show me:** every action on a companion's page in the settings has a Show me button: it does
  it now, once (`showMe()` above). In Moving it simply plays. In Still it plays too, moving skins
  and all; then they hold still again, each where it can stay (one that can't takes the nearest
  free place, as when Still is chosen). In Hidden they all show for the move, the others holding
  still as in Still, and are hidden again once it's over. One that came only for the move leaves
  again in a puff in Still and Hidden, and walks off in Moving.
- **Pause:** the settings sheet has Moving, Still and Hidden. The choice lasts for the visit.
  Beside it a globe picks the language: like this page (or like the system, when the page names none of ours), or one of ten. The sheet is the shared
  menu (`ui/menu/`, its README says what this host has) in its own look (light or dark like the system, or
  as picked in its Settings), a window in the middle on a computer and a sheet along the
  bottom on a phone, where the side bar comes first and every page over it. How often they get together is the page's to say
  (`data-gatherings`), so the settings have no line for it. A move picked there plays on the page itself.
- **Phones:** one companion at size 3 (unless `phone` says otherwise). Touching a companion holds
  it instead of scrolling the page. They stand above the browser's toolbars. While the visitor
  types in a field they pause out of sight until focus leaves it. The on-screen keyboard can't push them over the field.
- **Clicks:** a click on a companion stays with the companion and never reaches the element under
  it. Everywhere else, also in the empty corners around a companion, the page gets its clicks,
  scrolling, hover and text selection as before.
- **The page's controls:** a companion may cross a link, a button or a field on its way, but none
  stays over one (standing on its top edge is fine). The browser is asked what a click would go to,
  point by point, where they rest and along the bottom edge; one that is over a control walks on
  within about a second. One that can't leave just then (asleep, on `hold()`, in a duel or a Show me)
  goes on with what it does, and all clicks on it go through to the page until the control is gone or
  it has left. So it is with one that only reaches a control for a while (a stretch, a nightcap, a wide arm)
  while its body is beside it: it stays. On an edge with a control right under it (a card that takes the
  click all over) they stand rather than sit. One the visitor drags stays in their hand. On a place you chose (`spots`, or
  `data-companions-surface` for as long as the element has it) and inside an empty search field, up to
  the first click or key in it, a companion stays and takes its clicks. While they are paused or the
  tab is hidden, no companion takes a click.
- **Drawing** runs at about 30 frames a second, about 10 when settled in Still on a quiet page.
  Moves take as long as they should. Once everyone and their effects are gone, frames and
  discovery of places stop until someone comes back. They also stop during `pause()`, in a
  hidden tab, in Hidden and while typing on a phone. Each pause lasts until its own reason
  ends. With nobody on the page, in Hidden and while typing on a phone the settings button still
  checks its corners when the page changes.
- **Large windows and frames** use a canvas of at most 8,192 pixels on either side and about
  16 million pixels in all. Above that the picture may look softer. Sizes, places and clicks
  still use the same CSS pixels.
- **Printing:** they are not printed.
- **One copy per page:** a second copy of the script only warns in the console.
- **What it adds to the page:** one `<companions-overlay>` element at the end of the body or
  your `mount`. Its shadow root holds the canvas, settings button, sheet and safe-area probe.
  `destroy()` removes it. Use a dedicated mount if your styles depend on the last child.
  When the probe detects a shift or change of scale, or the browser reports an invisible
  layer, the companions and button hide and give up their clicks. A `transform`, `filter` or `zoom`
  on the body does that as soon as the page scrolls: after two seconds a warning in the console
  says so. Then start them with a `mount` outside of it, like `document.documentElement`.
- **Pages that swap their body** without a reload (Turbo, htmx and other routers): the element goes
  to the new body, and open settings close. An empty copy of it in a body kept for Back or Forward
  is removed. Only `destroy()` keeps it away. In a `mount` of yours it stays where you put that:
  when your page takes the mount away, the companions are gone until it is back.

### Pages they can't work with

When something on a page keeps them from being drawn, they get out of its way. A start that fails takes
away all it had put there, and `start()`'s promise says why. After a frame that fails the page gets its
clicks where they stand, until the next good one. After 30 that failed (about a second in Moving), without as many
good ones in a row in between, they leave the page as with `destroy()`, with one line in the console that
has the first error. They don't come back by themselves; `start()` tries again. While the browser has lost its
pictures (its graphics start anew), nobody is there and the page gets its clicks. They wait for the pictures and don't leave.

Known limits:

- A form, image, embed or iframe whose name is something of the document that the script needs hides it:
  `createElement`, `addEventListener`, `querySelector`, `createRange`, `elementsFromPoint`, `nodeType`,
  `defaultView`, `currentScript`, `scripts`, `readyState`, `activeElement`, `fonts`, `hidden` or
  `visibilityState`. There are no companions on such a page, or they leave it, or what the name stands for
  (keeping still in a hidden tab, say) doesn't work. Names of form fields do no harm.
- A page that replaces the DOM's own methods with others (some old libraries) can stop them the same way.
- What is in a closed shadow root is unknown to them (a component with one counts as a control), and an
  element that came from another document can't be an opening spot (`spots`).
- They look up to two screens above and below, visiting up to 5,000 elements and 512 levels.
  Four hidden elements, scripts or line breaks count as one. In a long list of rows they can
  start near the screen, assuming the rows go from top to bottom. When the walk skips rows
  or runs out of room, they stay off the bottom edge and avoid flying through unverified space.
- A control smaller than 16 pixels, or one a companion covers by less than that, can take a few seconds to be
  noticed, and a thinner strip may never be: until they walk on, clicks there go to the companion. Give
  controls near their places at least 16 pixels.
- On a page where one question to the browser takes long (20,000 rows in one list, say), it can take seconds
  until a companion notices a control. These checks get a quarter of a millisecond a frame.
  The settings button checks its corners separately at intervals, and when the page changes while nobody is seen.
  A thin strip or a control that moves between checks can be missed. If the checks take too
  long the button hides until it can find a free corner.
- What hears clicks only in the page's scripts, on an element without a link, a role, `onclick`, `tabindex` or a
  hand for a pointer, looks like plain text to them, and so does a closed shadow root in an ordinary element
  like a `<div>`. Give such an element `role="button"`, or an empty `onclick=""` where a role doesn't fit, and
  they keep off.
- A gap between controls along the bottom edge counts as up to 16 pixels narrower on each side, so a large
  companion may wait out of sight although it would just fit.
- One text of tens of thousands of lines that keeps changing costs up to 50 ms a frame.

## As a module

The source runs unbundled as ES modules, from a copy of this repository on any static server:

```js
import Companions from '/companions/web/embed.js';

await Companions?.start({ companions: ['clawd', 'chrome'] });
```

A module has no tag, so it reads no `data-` attributes. Call `start()` yourself. If the page
already uses `window.Companions` for something else, the default export is undefined.
Unbundled, every design is fetched from `companions/` at the start (and the
abilities of those on screen from `engine/abilities/` when they come), so `companions/`, `engine/`,
`runtime/`, `ui/` and `web/` must be served next to each other.

The page world works on its own too, for a host of your own (see the
[runtime's host API](../runtime/README.md)):

```js
import { createPageWorld } from '/companions/web/page-world.js';

const world = createPageWorld({ root: document, exclude: [myOverlay] });
```

Pass your own overlay in `exclude`, so the companions don't stand on it. The world's coordinates
are viewport pixels: the canvas must be `position: fixed` at 0, 0 and as big as the layout
viewport.

## For contributors

### Files

| File | What it does |
|---|---|
| `embed.js` | The host: reads the tag, picks the options, wires the runtime, the page world, the overlay and the sheet, and makes `window.Companions`. |
| `page-world.js` | The world provider for a web page: what companions can stand on, kept up to date while the page scrolls and changes. |
| `page-scan.js` | The page world's bounded walk over the page: text, headings, boxes, images, controls and search fields, and what they must not cover. It looks into 512 levels of elements, as many as a page's HTML can have, and at no more than 5,000 elements (four that don't show, scripts or line breaks count as one). What is out of reach above is skipped with all it holds, unless that comes down past its own box, as on a page with `body { height: 100% }`. |
| `under.js` | What of the page is under a companion, asked of the browser (`elementsFromPoint`): the points where a control takes the click, under those who stay where they are, along the floor and at the places somebody could go to. It has a time and a number of questions for each frame. |
| `dom.js` | How the script reads a page's nodes: with the DOM's own getters and methods, taken from their prototypes once. In a form a field's name hides the form's property of that name (`<input name="children">`), and the document does the same with the names of forms and frames. Everything here that reads the page's own elements does it this way. |
| `redraw.js` | Which new element stands for which old one when a page draws a part of itself anew (`innerHTML`, a framework, a copy in the element's place): equal ones in the same place between the children that stayed. The page world lets them keep their ids, so whoever is on one stays there. It has a limit of nodes for each look and never throws. |
| `ink.js` | Where the ink of a line of text starts (canvas text metrics in the line's own font), so companions on a heading stand just above its letters. |
| `still.js` | Still: the page's places instead of moves of their own, riding along, back in view once the page stops scrolling, out of sight when there is no room. |
| `overlay.js` | The layer over the page: one fixed element that lets clicks through, with the canvas, a pointer target over each companion, cut to the parts of it that take clicks, and the round settings button. |
| `sheet.js` | The settings sheet: the shared menu in a dialog, with its head: the Pause control, the language and close. |
| `keep-inside.js` | What is pressed in the open sheet stays there: the page around it hears of no click, and of no key that is for the sheet. |
| `sheet-new.js`, `sheet-old.js` | Which menu the sheet shows, and how its head looks: `ui/menu/`, or the one there was before (`ui/panel.js`). `sheet.js` names one of them, a build has only that one, and `node web/build.mjs --menu old` builds the other. |
| `menu.js` | Where the sheet and its menu come from: `sheet.js` and `ui/` when unbundled; in the build, their own file next to the script (`build.mjs`), loaded when the visitor reaches for the settings (a pointer or a finger on the button or a `data-companions-settings` element, or the keyboard's focus there). |
| `on-demand.js` | Where the parts come from that only a page's own script asks for (`made.js`, `directed.js`): modules when unbundled; in the build, their own files. |
| `made.js`, `made-moves.js` | The companions a page brings itself (`addDesign`): checked, with their moves, kept for the next start. |
| `directed.js` | What a page's script has them do at a point or a moment it says: `setOnScreen` and `showMe` with a `place`, a snowman, and `party`. |
| `storage.js` | The visitor's choices under a prefix, with a fallback to memory. |
| `clock.js` | The 30-frames-a-second clock, and what happens when frames fail (`guardFrames`): the page gets its clicks at once, and a fault that stays ends the companions. |
| `languages.js` | Where the languages' texts come from (the runtime's `languages.load`): `i18n/<code>.json` when unbundled; in the build, the language's own file next to the script (`build.mjs`). |
| `designs.js` | Where the companions come from: the list of them all (ids, names and groups) and a loader (the runtime's `catalog` and `load`). Fetched from the repo when unbundled; in the build, each companion's own file next to the script (`build.mjs`). |
| `build.mjs`, `package.json`, `package-lock.json` | The release build (esbuild, pinned). |
| `parts.mjs` | What goes into each companion's file and each language's, for the build. |
| `check.mjs` | The embed's check in headless Chrome. |
| `check-world.mjs` | The page world's check on the fixture pages. |
| `test/` | `controls.mjs`: nobody stays on a control, whatever the page is like. `sheet.mjs`: what is in the settings sheet and what isn't, what is kept, moves on the page, narrow windows and phones, and the sizes. The embed check's pages, the page world's fixtures in `test/world/`, the shared check plumbing (`harness.mjs`: a server with the CSP, Chrome, the DevTools client; `cover.mjs`: what a companion's body covers, words by their ink, fields and controls' icons) and `floor.mjs`, which measures how much of their time companions spend covering text or controls, and on the bottom edge. |
| `demo/` | The demo page (the GitHub Pages front page). |
| `dist/` | The build's output (not in git). |

### Building

```sh
cd web && npm ci && cd ..                # once: esbuild, pinned in package.json
node web/build.mjs                       # web/dist/companions.min.js, its .map, web/dist/companions/ and LICENSES.txt
node web/build.mjs --only clawd,chrome   # with just these
node web/build.mjs --out <file>          # the script somewhere else (companions/ and LICENSES.txt next to it)
node web/build.mjs --menu old            # with the settings menu there was before
```

The script is a classic script (one tag, `window.Companions` right away) with the engine, the
runtime, the sheet, the page world and the list of every companion: ids, names and groups, what a
page's menu needs before any design is here (descriptions are in the designs). Each companion's
file is an ES module with its design and the abilities it uses, how far its idle animations reach (its
lines of `engine/idle-reach-data.js`: the script's own table is empty), and the designs its abilities draw
(Hades brings Cerberus); what several of them use is in shared files, and the engine they import is
the script's own (one engine, one state). Floating companions and the part for designs of your own
bring the code for flying around in open air. Each language's texts (`i18n/<code>.json`, those written so
far) are a file of their own too, loaded only when that language is in use. The still pictures of a companion's moves
(`companions/<id>/stills.png` and `.json`, made by `tools/stills.mjs`) go into `companions/stills-<hash>/<id>/`.
The hash covers both the indexes and the pictures. Moves asks for one companion's pair when it opens
and can retry a failed index on a later visit. The build empties `companions/` first, but only a folder
it made itself (it leaves a `.companions-build` file in it).

`LICENSES.txt` is put together from `LICENSE`, `NOTICE.md` and each `companions/<id>/LICENSE.txt`
(`tools/licenses.mjs`; `node --test tools/licenses.test.mjs` checks it and that the build writes it).
The script's first line names it. The bundle holds only this repository's code: esbuild is a build
tool, and nothing of another package goes in.

The engine's code for `"fit": "careful"` and `"hanging"` (`engine/careful.js`) stays out of the script: few companions
use these fields. The script has empty functions in its place (`WITHOUT_CARE` in `build.mjs`), and the file of a companion
with one of them brings the code along, as does the one for the companions a page brings itself.
Weather (`runtime/weather.js`) stays out as well, since the website has none yet (`LEFT_OUT`), and so does what a companion does
only in snow, `"weather"` in its moves: `companionParts` in `parts.mjs` leaves it out unless a page that has weather asks for it
(`{ snow: true }`), and `WITHOUT_SNOW` in `build.mjs` stands in where the same file has something for dry weather, too.
The website skips travel between monitors (`runtime/edges.js`). The Show me player brings
the walk off the side of the screen that visitors use.

The code for animations a person drew (`"plays"` in a design: `engine/plays.js` and what only that needs) isn't in the
script either: the engine asks for it through `engine/plays-here.js`, and a companion's file brings it when the design has
some. None of ours has. In general the script holds the modules it uses itself, and a module that only the companions'
files or the menu import goes with those (the plans and main colors of player skins, what lies over a skin for a while).
Following the skins and animations a person made (`runtime/follow-own.js`) is replaced by a few empty functions (`WITHOUT_OWN` in
`build.mjs`): `setOwn` says that it isn't there, and `setSkins` answers `false`. `node --test tools/web-build.test.mjs tools/web-plays.test.mjs` fails
when one of these comes back into the script.

The fights (`engine/fights.js`) are a file of their own, `fights-<hash>.js`: the build replaces `runtime/fights-source.js`
with a function that loads it, and the runtime asks for it when a duel or an evil spell is due, or for a Show me of one
(`runtime/README.md`, Fights a host brings later). A page with one companion never loads it on its own, and where it can't be had there
are no duels. Only the runtime brings it: the build stops when an ability imports `engine/fights.js`, which would load it
with that companion. Who duels is in the script (`engine/duel.js`), once for the page. `check.mjs`
looks that the file comes only with something to fight, once, and that nobody misses it when it can't be had.

What companions play together (`engine/together.js`: parties, dancing, file basketball) is a file of its own in the same way,
`together-<hash>.js`, which the runtime asks for when a party or a game is due with somebody free for it, for a Show me of one or
of a dance, and for the page's `party()` (`runtime/README.md`, Parties and games a host brings later). The build stops when
anything else in the script or in a companion's file imports it. Who has a party on is in the script (`engine/party.js`).

What plays a Show me (`runtime/showme-play.js`) is a file of its own as well, `showme-<hash>.js`. The script knows what there is to
show (`runtime/showme.js`) and asks for the file with the first ordinary `showMe()`, for travel side by side with `directed-<hash>.js`,
and when it loads the menu, so a press on a Show me button there plays at once (`runtime/README.md`, Show me's a host brings
later). Where it can't be had, `showMe()` answers `false`, and the next one asks again. The build stops when anything else imports
it. It is built apart from the companions' files, as `made-<hash>.js` below: so it is one file that brings no other along, and theirs
aren't split into more of them for it.

The sky windows (`engine/skywindows.js`), one of the general ways to travel, are a file of their own too, `sky-<hash>.js`. The
script has `sky-later.js` in their place: the first companion that would go by them sends for them and takes another way that
once (`engine/travel.js`), and a Show me of them, or one with a `place`, waits until they are here. Where they can't be had,
everybody goes by the other ways, a trip asks for them again ten minutes later at the earliest, and that Show me says no.
The other four, the jetpack, the parachute, the grappling hook and the wormhole (`engine/generalways.js`), aren't in the script
either, which has `ways-later.js` in their place. All of ours have ways of their own, so only those a page brings itself go by
these, and `made-<hash>.js` (below) brings them: they are here before the first such companion is, and nobody waits for them. One
of ours without a way of its own would have them in its own file.

The colors a person chose (`engine/paint.js`) are a file of their own as well, `paint-<hash>.js`, and come along with the menu,
where they are chosen. The script has `paint-later.js` in their place, which says that they aren't here. The runtime asks for
them before it makes a companion whose saved settings hold a choice (`runtime/README.md`, Colors a person chose, brought
later), so a visitor who has none never loads them. Where they can't be had, a companion wears its skin as its design has it,
and the choice stays saved.

The companions a page brings itself (`addDesign`) have `made-<hash>.js`: the check of a design (`engine/made-file.js`, `engine/design-check.js`),
what a player skin's plan adds, the code for `"fit": "careful"` and `"hanging"`, and the four ways to travel above. Each move they can have
(`engine/made-moves.js`, and those of the plans) is a file of its own next to it, `made-<move>-<hash>.js`, loaded for the companion that uses
it unless one on the page has brought it already. They are built apart from the other companions' files. Built together, those would be split into
more files, and every page would load a few more of them (33 for a companion on average instead of 28, and 6% more bytes).
`directed-<hash>.js` (`setOnScreen` and `showMe` with a `place`, `party`) is built apart for the same reason. What two need to build a snowman
(`engine/weather/scene.js`, with what the app has for it in `engine/weather/`) is a file next to it, `directed-scene-<hash>.js`, that only the first one asks for.

What only the parts use (`engine/plans.js` for player skins, the menu's pictures in `ui/portrait.js`) goes into their files, not into the script: the build looks
which modules the script holds without them.

The menu has pages that only other hosts lead to: making a companion of one's own, with its files, and which of them a click opens the
menu for. The website's has a few empty functions in their place (`MENU_WITHOUT` in `build.mjs`).

It prints the sizes and budgets (the script, the designs, the biggest companion with what it
shares and each language) and fails on any esbuild warning or when the script exceeds 121 kB gzip
or the designs exceed 255 kB gzip. Both limits are fixed. The designs budget takes the measured
190.4 kB for 127 companions, adds room for 40 more at that average (about 1.5 kB each), and rounds
up to the next 5 kB. Above it, reduce the payload or load the menu's designs per group; only raise
the limit after reviewing the size and documenting new headroom here. (The script's was 120 kB until December 2026. What falls and what stands on something that moves is the
same code on a page and on a desktop, and with windows that shake companions off it came to 120.3 kB. What only a desktop needs of that is
left out: `LEFT_OUT` in `build.mjs`. So is what the runtime does only for the apps, wherever the code asks for `import.meta.companionsEmbed`. Without the jetpack and the other three it is 118.6 kB.) The designs already weigh
more than the main script; loading them by group is the next step if menu loading becomes slow.
The version is in two places
that must agree: `VERSION` in `embed.js` and `version` in `package.json`.

### Checks

They need Node 22 or newer and Chrome (set `CHROME` to its path if it isn't found). On a Mac they take the test Chrome
(`npx playwright install chromium`) when there is one: while a hidden run of your own Chrome is open, a click on its icon
opens nothing.

```sh
node web/check.mjs                           # builds, then checks the embed under a strict CSP
node web/check.mjs --no-build --shots <dir>  # with the file already built; screenshots there
node web/check.mjs --menu old                # with the settings menu there was before
node web/test/sheet.mjs                      # what is in the settings sheet; --shots <dir> takes pictures of its pages
node web/test/sheet.mjs --only sizes         # which files its first opening and its tab Moves bring, and how large they are
node web/check-world.mjs                     # the page world on every fixture page
node web/check-world.mjs --only article,sticky --out <dir>
node web/check-world.mjs --only glyphs       # companions on headings and line ends change no pixel of the text
node web/check-world.mjs --only redraw       # lines the page draws anew are kept, with whoever is on them
node web/check-world.mjs --only forms        # forms whose fields are named like the DOM's own properties
node web/check-world.mjs --only tall         # far down a page whose body is only as high as the window
node web/test/controls.mjs                   # nobody stays on a control: pages made by chance and some made on purpose
node web/test/controls.mjs --seed 7 --only chance --page 3   # one of those pages again
node web/test/floor.mjs                      # time covering text or controls, and on the bottom edge (3 minutes)
node web/test/floor.mjs --still --only portfolio   # the same in Still, on one page
node web/test/floor.mjs --companions spark,ghost,cupid,docker --only blog,docs,portfolio   # with fliers
```

`check.mjs` drives the test pages with real mouse, touch and key input: clicks on and next to
companions, the settings sheet, a hidden tab, 30 frames a second, reduced motion, blocked storage,
phones, a second copy of the script, `destroy()` and `reset()`, `hold()` and `asleep`. On pages the script
can't work with, from the start or from later on, the page's own button under a companion gets its click and
nothing of the script is left; a single bad frame is got over. Still runs on
the blog, docs and portfolio fixtures at 1280×800, 1440×900 and on a phone while the check scrolls
through the page and back: nothing under a companion may be a word, a field or a control's icon
(every third frame), and positions may only stay, ride along with the page or change while out of
sight (every frame); then switching Moving and Still, and letting go of one in Still.
`check-world.mjs` checks what the page world finds and leaves out on 17 fixture pages, desktop and
phone, and lets the companions live on each for a while; on the glyphs page it puts 17 companions
on headings and line ends set in many fonts and checks that no pixel of the text changes, at 1x and
2x (`--only glyphs` runs just that). On the redraw page it draws parts of the page anew and changes
texts while companions sit there, walk along or are on their way (`test/redraw.js`): the same lines
are there at once, before the next discovery, and nobody falls; an equal element on the other side of
one that stayed is another one, a form whose fields are named `parentNode` and `isEqualNode` changes nothing, and
lists of 3,000 and 20,000 rows are drawn anew. The timing page has a poem of 3,000 lines and a text too long
to be known whole. Far down a long article the places are the same when its body, or a box around it all, is only as
high as the window. The forms page (`test/forms.js`) has a booking form with fields named
`children`, `parentElement`, `contains` and the like, with companions on its lines, fields and buttons; then a form gets every
name there is on a node or the document, first for a field and then for itself, and the page world has to find the same as
with a harmless one. `node web/test/redraw-cost.mjs` measures what the page world costs per
frame on pages that redraw much. Both serve every file with a strict Content-Security-Policy and
fail on any console error or policy violation. In a restricted test runner only,
`COMPANIONS_NO_SANDBOX=1` starts Chrome without its sandbox.

To look at a page yourself, build, then run `python tools/serve.py` and open
<http://127.0.0.1:8765/web/demo/>, or a fixture with the page world drawn over it, like
<http://127.0.0.1:8765/web/test/world/article.html?debug>. The fixtures' test host also takes
`?companions=clawd,chrome`, `?size=4`, `?still` (they stay where they are put) and `?ride` (they wait
on a spot that scrolls out).

### Releases and GitHub Pages

`.github/workflows/test.yml` builds and checks the embed for every change that can reach it
(`node web/check.mjs` and `node web/check-world.mjs`, as you can run them yourself) and keeps the
built file as an artifact for three days. It runs in a public repository only: a private one would
pay for every run.

To publish a version:

1. Set the new version in `web/package.json` and `VERSION` in `web/embed.js`, and merge that to
   `main`.
2. Tag that commit `web-v<version>` and push the tag:
   `git tag web-v0.1.0 && git push origin web-v0.1.0`.

`.github/workflows/web-release.yml` then checks that the tag matches `package.json`, builds,
runs both checks and adds the folder `v<version>/` to the `gh-pages` branch: `companions.min.js`,
its `.map`, its folder `companions/`, `LICENSES.txt` and the demo. It never changes or removes a version folder that is already there (a
tag for an existing version fails). The front page is the demo, pointing at the newest version.
The job summary shows the file's `integrity` hash for the docs.

Web versions are tagged `web-v…` and don't make a GitHub Release: the desktop app will read the
repository's latest release for its updates, and a web version must never become it.

Before the first web tag, choose **Settings → Pages → Build and deployment → Source → GitHub Actions**.
Allow the tag pattern `web-v*` in the `github-pages` environment's deployment rules.
The workflow keeps the history on `gh-pages` and deploys the entire site, including earlier
versions, from the same run. A [push with the workflow token](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
doesn't start a branch-based Pages build. If only deployment failed, re-run the failed job
while the Pages artifact is available (one day).
