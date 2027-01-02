# Companions for the desktop

The Windows and macOS app, built with [Tauri v2](https://v2.tauri.app/). A transparent
overlay covers each monitor and runs the shared runtime (`runtime/`, `engine/`) in that monitor's
real world: companions sit on window tops, lean on windows in front, fall when a window goes
away and walk along the taskbar (the Dock on macOS). Clicks pass through everywhere except on
the companions. The tray icon (the menu bar icon on macOS) opens the settings window. What is
different on macOS is under "On macOS" below.

## Windows requirements

The x64 installer requires 64-bit Windows 10 version 1709 (build 16299) or later, including Windows 11,
and the Microsoft Edge WebView2 Runtime. Setup installs WebView2 if it is missing.
On older builds setup exits before installing anything, with Windows error 1150 (`ERROR_OLD_WIN_VERSION`).

The app's direct DPI calls, `GetDpiForWindow` and `SetThreadDpiAwarenessContext`, require Windows 10
version 1607. The app uses Per-Monitor V2 for overlay coordinates, which requires version 1703.
WebView2 follows Edge's support list, which starts at 1709 for regular Windows 10 releases.
Tauri 2.12 and the Rust MSVC target add no later documented build requirement.
[DPI calls](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdpiforwindow),
[thread DPI context](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setthreaddpiawarenesscontext),
[Per-Monitor V2](https://learn.microsoft.com/en-us/windows/win32/hidpi/dpi-awareness-context),
[WebView2 platforms](https://learn.microsoft.com/en-us/microsoft-edge/webview2/#supported-platforms),
[Edge support](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-supported-operating-systems),
[Tauri 2.12](https://v2.tauri.app/blog/tauri-2.12/#dropping-official-windows-7-support),
[Rust MSVC target](https://doc.rust-lang.org/stable/rustc/platform-support/windows-msvc.html).

## Screenshots and screen sharing

On Windows and macOS, visible companions can appear in screenshots and shares of an entire
display. When you capture or share a single window, whether companions appear depends on how
the capture tool picks up the overlay. To take them off the screen before you capture or share,
choose **Hide everyone** in the tray menu (the menu bar on macOS).

## Run it for development

You need Rust (stable), Node 22 or newer, and on Windows the WebView2 runtime (built into
Windows 11); on macOS 13 or newer, Xcode's command line tools. Importing player skins in the
Mac app needs macOS 13.3 or newer for WebKit's compression streams.
The overlay host tests also need
Chrome, Edge or Chromium (`CHROME` can select its path); they use a disposable profile and a fake
native bridge, without opening desktop overlays.

```sh
cd desktop
npm install       # the Tauri CLI, locally
npm run dev       # build and start the app
npm run build     # release build and installer (below: The installer and updates)
npm test          # frame pacing, where they stand, the version, the store, the macOS permission's row and offer (Node), the native logic (settings, placement, worlds, monitors, updates)
```

`npm run stage` copies `runtime/`, `engine/`, `ui/`, `maker/`, `companions/`, `i18n/` and `app/` into `dist/`, which
the app serves, and writes a small `companions/catalog.json` (ids, names and groups) and
`LICENSES.txt` (Licenses, under The installer and updates). `dev` and `build` run it for you; there
is no other build step for the web code.
The tray icon may sit in the hidden-icons area (the ^ next to the clock).

On macOS, `cargo build --manifest-path src-tauri/Cargo.toml` and `src-tauri/target/debug/companions`
run it without a bundle. Open at login needs the app bundle: `npx tauri build --debug --bundles
app --no-sign` makes `src-tauri/target/debug/bundle/macos/Companions.app` (about 20 s after a
build; `--no-sign` skips the updater's signature).

**A development copy runs beside the installed one.** Only the copy the installer put in place
(its folder has `uninstall.exe`) is "Companions". On macOS it is the other way round: a bare
executable, a bundle in the build output (`bundle/macos/`, or under a `target` folder) or one
with another identifier is a development copy, and any other bundle is "Companions", wherever it
is (Installing on macOS, below). One built with an identifier that ends in `.dev` is a development copy
everywhere, on both systems. Any other copy, such as a build started from the
target folder, is decided at start to be a development copy (`src-tauri/src/identity.rs`) and has
an identity of its own: the identifier `io.github.ares-empire.companions.dev`, so its own
single-instance lock (launching it again opens its own settings window), its own settings folder
(`%APPDATA%\io.github.ares-empire.companions.dev`; `COMPANIONS_DEBUG_CONFIG` still overrides it)
and its own WebView2 profile (`%LOCALAPPDATA%\io.github.ares-empire.companions.dev`), and the
name "Companions (development copy)": the tray tooltip, the settings window's title and its own
Start with Windows value. It never updates itself. So it can run while the installed app runs,
and neither notices the other.

## Where settings are kept

One file, `settings.json`, in the app's config folder: on Windows
`%APPDATA%\io.github.ares-empire.companions\` (macOS: `~/Library/Application Support/` and the same
name). `{ "version": 1, "values": { ... } }`, strings under string keys: the runtime's
(`companion.<id>`, `activity`, `events` (JSON: what is switched for everyone at once), `together` (how often they get together, the runtime's `gatherings`), `language`, `weather`, `weather.often`, `weather.started`, `weather.more`, `weather.piles`, `weather.balls`, `weather.atYou`, `weather.bottom`, `weather.overFull`, `weather.calm` (snow in Ambient), `weather.once` (snow for once, written by the app only: What is saved for the modes, below), `weather.hinted`, `pointer.calm` (playing with the pointer in Ambient), `files.opened` (JSON: the ids that came in through a file somebody opened, for Less flashing: `engine/opened.js`), `files.ask` (`false` when nobody wants to be asked before a file is opened: `ui/made.js`), the menu's `panel.theme`, `panel.color`, `panel.density`, `panel.moves`, `panel.dots`, `panel.known` (who was here when it was open last, so that
those a newer version brings are New) and `panel.used`; `panel.colors`, `panel.list`, `panel.filter` and `panel.columns` stay unread, as do
`gatherings` and `panel.tab`) and the desktop's
own (`mode`, the screen's mode, `mode.<id>` one companion's own, and `desktop.modesBegun`: The modes, below;
`modes.<mode>`, `modes.of.<companion>`, `modes.all` and `modes.taken`, what a person changed about the modes, which no page writes as a setting: What is saved for the modes, below; `desktop.cast` who is on screen, `desktop.size` once a size is chosen (until then it's 3),
`desktop.extraSharp` (`true` when switched on; anything else is off), `desktop.bigAttacksOver` (`false` when the big attacks stay behind windows), `desktop.lessFlashing` (`true` when switched on: Less flashing, `engine/less-flashing.js`), `desktop.updatesByItself` (`false` when the app doesn't look for updates by itself: The installer and updates, below), `desktop.alive` (a saved pause, left unread), `desktop.hinted`, `desktop.flashingTold` (that the notice about flashing light was on screen: First start, below),
`desktop.look` (the settings window's title bar and ground, JSON, written by the app only: The settings window),
`desktop.settingsSize` (the size somebody gave the settings window, such as `380x560`, written by the app only),
on macOS `desktop.overFullScreen`, `desktop.moveAsked`,
`desktop.axOffered` and `desktop.axGiven` (the Accessibility permission: what became of offering it, and that it was given
once: On macOS, The offer), `desktop.picturesAllowed` (that macOS let this copy of the app open the desktop's pictures:
On macOS, Pictures on the desktop), whose click opens the settings: `desktop.clickOpens.<id>` for one of them, else
`desktop.clickOpens` for all (`all` or `none`), else the companions of the first start (switches are `true` or `false`, set
once the switch is used; an empty one is no choice), and where companions go: `desktop.places.icons`,
`desktop.places.taskbar`, `desktop.places.windows`, `desktop.places.apps` (`false` when switched off), `desktop.places.keepFree` (`true` when switched on),
`desktop.apps.off` (the apps whose inside is switched off, a JSON list of program names in lower case), `desktop.apps.windowsOff`
(those whose windows are, a list like it), `desktop.apps.pages` and `desktop.apps.pagesOff` (the apps whose
web page somebody switched on, and off, lists like it; the page of one in neither is on, `Engine::pages_on`) and `desktop.apps.seen` (the apps
that had a window on screen, `{ "app", "name", "file", "web", "engine" }` with `web` `"page"` or `"browser"` for those
that show web content, and `engine` `"webkit"` where it isn't Chromium's; written by the app only; see
What companions stand on). A damaged file is kept as `settings.corrupt.json` (then `settings.corrupt-2.json` through
`settings.corrupt-5.json`, using the first free name) and the app starts
from the defaults, or with those settings that can still be read. The settings window says so, with the file's name.
A file with a higher `version` or too large to read stays in place, even when
opening an older copy that starts the one in Applications. The older app uses defaults and loses
any settings changed in it on exit. The settings window warns that changes can't be saved, and for a higher `version`
that the app needs an update. It installs one by itself like any other app: nothing it could lose waits to be saved.
If a file is there but can't be read, for example because another program holds it, the app tries
again for 0.6 seconds. Then it uses defaults and saves nothing until it starts again and reads the file.
The same holds for a damaged file that can't be kept. (A file that can never be read, since its rights
are wrong, means that nothing is ever saved; the debug log says so at each start, `"saving":false`.)
If the file changes outside the app while it is running, the next save leaves that file in place
and puts the app's pending version in a free `settings.corrupt*.json` recovery slot. A later save of the same run
takes the place of that recovery file, unless somebody changed it. The settings
window reports a failed save and the log gives the recovery filename. To use the external settings,
reopen the app. Known limit: nothing removes those files, and there are five names. With all of them taken, what is changed in a run whose
file somebody else changes is kept nowhere (the window says that it couldn't be saved): remove the old ones by hand.
To start over, quit the app and delete the file (the first-start hint and the notice about flashing show again). While the app runs, the next
save writes it anew.

**What a person made** is a file of its own in the folder `made` beside it, `made/<id>.json` with
`{ "format": "companion", "version": 1, "design": { ... } }` and whatever the editor keeps with it
(`src-tauri/src/made.rs`; the folder's rules are in `src-tauri/src/kept.rs`). An id is `my-` and 12 of `a-z0-9`.
At most 200 files of at most 256 KiB, and 16 MiB together. Only native code reads and writes there, and it looks at
no more than the format and the version: whether a design can be used is for the pages to say.
- The kinds are in `KINDS`, the same table as in `engine/made-file.js`: `companion`, and all others (`companion-skin`,
  `companion-animation`, `companion-hat`, …), which are kept, changed, deleted and brought back like companions but are never on screen.
  An overlay gets a text without its `source`, but those of `companion-object` and `companion-scene` whole: the pages open such a
  file only when they know everything in it.
- A file of a kind or a version this app doesn't know stays exactly as it is, in `made/` and in `made/deleted/`:
  not loaded, never written over, kept aside, deleted, brought back or removed after its 30 days.
- Files are read in the order of their ids. One there is no room for stays, is named (`too-many`, `too-much`), and
  its id is taken: a save is refused, a delete looks at the file first and then takes it away.
- Another program can write there while the app runs. A save and a delete look at the file first: if it isn't what
  was read or written last, it is loaded, the pages are told, and what was asked for is refused with `changed`.
- A damaged file is kept as `<id>.damaged.json` (the next one of that id as `<id>.damaged-2.json`)
  and the rest goes on. One that is too big stays as it is, like one from a newer version, and so does one
  that can't be read: it is tried again for 0.6 s at the start. A folder or a link to nothing with such a name can't be read either; a link to a
  file is read like the file. The settings window hears of all of them (`madeProblems`). When the whole
  folder can't be read, it is tried again for as long and is then one entry without an id and a file.
- A companion's file without a design is loaded as it is, so it can be deleted and brought back. When a save takes its place,
  it is kept like a damaged one: another program left it there, and the page that saves can't have read it.
- A deleted one moves to `made/deleted/`, from where Undo brings it back; at start those deleted more
  than 30 days ago are removed (below). If its
  file was damaged or taken away while the app ran, the text the app has in memory goes there.
  Files with other names are never touched. The time of a file there is when it was deleted: from then on its 30
  days count, and the settings window can list it (`made_deleted`, below).
- Every deletion has a file of its own there, `<id>.<number>.json`. The number has 16 digits: the time in ms since 1970,
  or more, so that it is higher than every number in the folder and every one given since the start, whatever the clock
  says. No name that is taken is written over. An id keeps the 20 newest that can be brought back; with one more the oldest
  goes. A file called `<id>.json` there is an older version's: it keeps its name and counts as the oldest of its id.
- A clock that is wrong once removes nothing: a start that finds a deleted one older than 30 days only notes that, in
  `too-old.json` beside it (the file's name and time, and what the clock said). It goes at a later start that finds the
  same at least 7 days after the note. A start that finds it young enough drops the note. One that can't be read, is from a
  time to come or about a file with another time counts for nothing.
- The settings of a companion (`companion.<id>`, `desktop.clickOpens.<id>`) go at the start that removes the last of it, when
  neither its file nor a deleted one is left.

**Drawings somebody still works on** are kept in `made/drafts/`, deleted ones in `made/drafts/deleted/`
(`src-tauri/src/drafts.rs`), by the same rules (`src-tauri/src/kept.rs`). A draft has the id of its companion. They have
limits of their own, 50 drafts of at most 256 KiB, and don't count among the files above. Neither waits for the other. A
draft with a higher `version`, whatever its format is, or with a field this version doesn't know is one from a newer version:
it stays where it is, and is there again when the newer app is. A version written as `1.0` is 1. Their delete and their Undo can leave out the
number they build on.

Known limits of what is kept:
- An older version of the app that is started again sees only the deleted ones without a number, and treats them by its own
  rules: one place for each id, and gone at the first start after 30 days.
- A clock that is wrong twice, the second time at least 7 days further than the first, removes what was deleted before its time.
- An interrupted save can leave a temporary file, `.companions-<number>-<n>.tmp`. The first start a day or more later removes it.
- Links somebody makes inside the app's folder are followed.
- A file that another program changes in the very instant in which the app moves or replaces it can be lost.
- What was deleted is listed up to the 50 newest and 4 MiB of text of each of the two folders. What is older isn't
  shown until something newer is brought back. One can be listed for longer than 30 days while the app goes on running:
  it can be brought back until the next start removes it.
- "Save as a file" writes a new file beside the place that was chosen and then renames it. A file that was there loses its
  rights, tags and other names, and a folder that takes no new file refuses it (`no-rights`), also if the file in it
  could be written. Cut off by a power cut, `.companions-<number>-<n>.tmp` can stay there: the app removes these only in its own folders.
- A write to a drive that hangs keeps "Save as a file" busy until the app is started again: a later one to another drive is
  confirmed in the system's window, but not written.
- What goes out is what was saved when it was asked for. A change made while the system's window is open isn't in it.
  If the file was damaged or taken away while the app ran, the text the app has in memory goes out.
- A window for saving that couldn't be opened looks like one that was closed: the system doesn't say so.
- An answer means that the file is in place, not that the disk has written its folder down: a power cut
  right after it can undo a change. The file is whole either way, the new one or the old one.
- While the settings window closes (less than a second, after Quit up to one and a half, on a slow computer up to three), nothing in
  it can be changed, and a file dropped on it then is not taken.
- Closed twice in a row, before its page has answered, the settings window counts that as once: if something
  can't be saved then, it takes a third time to close it.
- Closing the settings window, Quit and "Install update" ask the page for what is still being typed and
  for a stroke still held in the editor. A finished stroke is sent within 0.8 seconds and when the window
  is hidden. Ending a Windows session or logging out of macOS doesn't ask the page.
- On a disk that stalls, a Quit that isn't held (no settings window is open, or it's the second one) loses what isn't written
  when its time is over (Closing the settings window, below). It waits for the change of a companion that is running then, not for others that wait behind it. So with
  "Use it" under way, Quit can end after 4 seconds between two of its steps: the drawing is still there as a draft
  then, and the companion is either the old one or the new one.
- Settings the disk refuses (it is full, or read-only) are tried again, and kept in memory only until Quit.
- A settings window that stays open says two things in one sentence when they have the same name, or none ("My skin"), and the same
  happened to them. And while the app doesn't answer it leaves out what the open editor can't keep at all (a skin with too
  many colors): the bar in the editor says that. Something without a name that still isn't through, as a file that is being
  read, isn't mentioned beside things with one.
- What is changed after the window stayed open isn't named when it closes the next time, while something else still isn't saved: it
  goes then. The same with a second Quit within a minute. The menu says of each skin and drawing that couldn't be kept that it wasn't, also in between.
- "Everything is saved now", said after a held Quit, stays there until the message or the window is closed, also when something
  is changed after that.
- When a companion's design changes just as the one before it fails on its monitor, the new one can count as
  stopped and stay off the screen: Try again, or switching it off and on, brings it back.
- Two copies of the app saving to the same destination can replace each other’s changes.
- Two companions deleted one after the other and brought back in the same order may have swapped places
  in the list of who is on screen: each gets the place it had when it was deleted.
- A damaged companion is named (`madeProblems`) only in the run that finds it. Its file stays.
- When a monitor goes away while one of its companions is stopped by an error, that one is tried again on
  another monitor, but a settings window that is open goes on saying that it stopped.

## What it does

- **Settings.** `settings.rs` is the one store: every page gets all values when it starts and
  reads them from memory (`app/store.js`); a change is sent to native code, saved (about half a
  second later, written whole into a temporary file that then replaces `settings.json`; at once
  on close, Quit and when Windows ends the session) and passed to every other page, which applies it to
  its runtime. A failed write is retried. The menu shows a warning until a write succeeds, even if the
  settings window opens after the failure (`settingsWrite` in the opening data and on its channel).
  So a change in the settings window shows at once on every monitor. One that the app refuses (too long,
  or too many of them) stays in the page it was made in, and no other page hears of it. The store knows it as not saved
  (`unsaved`, which the runtime's `isSaved` asks) and sends it again when the same is chosen once more. Taken back to what
  the app has, it's nothing unsaved any more, whether the app takes that or not. (Of settings that aren't a companion's the page only
  knows that once one was chosen: before that, one that was refused and taken back still counts, and a closing window stays once.)
- **Whose click opens the settings** (`app/store.js`): what was chosen for that companion (`desktop.clickOpens.<id>`), else what was
  chosen for all (`desktop.clickOpens`), else the companions of the first start. Choosing for all empties the keys there are of
  single ones, since a page can't take a key away; it needs one key for everybody, and holds for companions that come later. One
  that is switched to what holds for all has no choice of its own any more. `store.opens` gives this to the menu, with a way to
  have all of it at once and put it back (`saved`, `restore`), also what was chosen for one that is deleted and can still be brought back.
  Those are many keys and one change: the app gets them one after the other, the one for all first, and when it refuses one of them all go
  back to what they were, in the page and in the app, and the menu says that it didn't work.
- **The modes** (`src-tauri/src/modes.rs`): how much the companions do, `ambient`, `relaxed`, `lively` or `wild`
  (`runtime/README.md`), is one choice for all monitors, made in the tray or in the settings window. It is saved as `mode`, a JSON
  text: `{ "mode": "wild", "until": 1800000000000, "back": "lively" }`. Only the app writes it, and fields it doesn't know stay in it.
  `until` (ms since 1970) and `back` are there for Wild alone, which ends after 30 minutes and gives way to `back`. Without
  `until` it stays. The clock on the wall counts, so whoever wakes the computer an hour later finds it over. Until somebody has chosen,
  it is Lively. The same holds for a text that can't be read or a mode this version doesn't know, which stay as they are saved until then.
  - Every page has the mode from the start (`config.mode`: `{ mode, until, back, chosen, rev }`), and each change comes as an event
    `mode` with the same fields and `gently`, which is true when Wild ran out by itself: then everybody finishes what they are at.
    `rev` counts the changes, and a page takes only a higher one than it has. `chosen` is false until somebody has chosen a mode; until then
    people who ask their system for less motion have the companions at Still.
  - The settings window asks with `set_mode { mode }` and `stay_in_wild { on }`. Both answer with the state that counts then, and are
    refused where nothing could be saved, and `stay_in_wild` also while there is no Wild. `app/modes.js` makes the menu's
    `host.modes` of that. (`now()`, `set(mode)`, `stay(on)`, `of(id)`, `setOf(id, that)`, `on(fn)`: described there.)
  - A companion's own mode is a setting like any other, `mode.<id>`: `ambient`, `relaxed`, `lively` or `still`. Empty is none, and any
    other word counts as none, `wild` too. It stays when a companion that somebody made is deleted, and goes with it once that is
    gone for good.
  - At the first start with modes the app looks once at the activity levels chosen before (`desktop.modesBegun` says that it has): lively
    and normal become Lively, calm Relaxed, chill and background Ambient, and a companion's still stays Still. The old
    settings stay as they are, for an older version of the app, and count for nothing here. Neither does `together`.
- **What is saved for the modes** (`modes.rs`, `Settings::commit`): what a person changed about the modes themselves. `engine/saved-modes.js`
  says what is in which key; for the app they are texts, and what it or a page can't read stays as it is. `MODES_IN_FORCE` there says whether any of it
  counts (`IN_FORCE` in `modes.rs` says the same to the app), and it does only where `modes.taken` is there. Until then a page keeps it, and
  the settings from before count. Where it isn't in force, the app and the pages keep what is there and do nothing by it: they neither read nor
  touch what a later version left, `weather.once` (below) neither. (Only what belongs to a companion that is gone for good goes with it, also then.) In
  force, a new installation has `modes.taken` in the first file it writes. Any other gets it from the settings window,
  with what somebody had switched before, once (`app/take-over.js`; nothing calls it as long as none of this is in force).
  - Every page has all of it from the start (`config.savedModes`: `{ is, rev }`, `is` the texts by their keys; `config.store` has none of them).
    After each change an event `modes` brings all of it again, to every page, with the next `rev`. A page takes only a higher one than it has, and
    then as a whole. `app/store.js` hands it to the runtime, in one place (`setModes`).
  - The settings window alone changes it, with `change_modes { of, was, now, rev }`. `now`: the new texts by their keys, null for one that goes. `was`: what
    each of them was, null for none; also other settings the change was worked out from, which are compared and never written. `rev`, if
    it is there: nothing at all may have changed since. The answer is `{ ok, why, is, rev }`. `of` is the mode the change is about, or null: with
    `wild`, while Wild counts and ends by itself, its 30 minutes start anew in the same write, if anything changed (and if it is in force). A
    Wild that was over before the change could be written stays over.
  - Whoever changes the mode or what is saved for the modes does it in turn, and a change waits for the disk in its turn. The app's look once a
    second never waits for that: whether Wild or snow for once is over it then looks a second later.
  - All of it is saved or nothing. The app puts it on top of everything that is saved or waits to be, writes the file, and only then counts
    on it, tells it and answers. `why` is null, `conflict` (what is saved isn't what `was` says; `is` and `rev` are what it was refused by), `full` (a
    text over 16 KB, more than 4,096 settings, or too large a file: nothing makes room for it; `was` and `now` have the same bounds, and nobody waits
    for more than that), or `failed` (not written: nothing has changed, and no
    page hears of it). If somebody else wrote the file meanwhile, that is `failed` too: theirs stays, and the app's settings, without the change, go into
    the recovery file, as at any save then. In a run that saves nothing (a newer version wrote the file) it counts until the app
    ends, like any other setting then: `ok`, and `why` is `readonly`.
  - `app/modes.js` makes `saved()` and `change(what)` of the menu's `host.modes` of that: one change after the other. A window that closes waits for them.
  - What a companion somebody made does in each mode goes with its other settings once it is gone for good: once no name in the folder
    of those there are, nor among the deleted ones, has its id in it, whatever else that name says. If one of the two can't be read to the end, it all stays. An
    older version that deleted it left `modes.of.<id>` behind: that is cleared at the start, by the same question.
  - **Snow** (`snow.rs`). In force, each mode has a switch for it, `on.snow` in `modes.<mode>`; without a choice it is off in Ambient and on in
    the others, as in `engine/mode-rules.js`. The app goes by that where it has to know whether there can be snowballs.
    `snow_now` lets it snow from now on, also where the switch is off (`snowNow()` of `host.modes`; false, and nothing happens, as long as the
    settings from before count). The switch stays off then. With the shower's time in `weather.started` the app saves `weather.once`,
    `{ "started": <the same time>, "mode": "ambient" }`, in one step. While that is there, snow counts as on in that mode, for this shower
    (`runtime/README.md`). The app takes it away when its snow has melted (an hour after it began), when somebody stopped it, asked for another shower
    or switched Snow on, and as soon as the screen is in another mode.
- **The settings window** (`panel.rs`, `app/settings.*`): the shared menu (`ui/menu/`,
  its `README.md`) for a runtime of its own that knows every companion and never runs, in the
  menu's colors (its look is on the page too, so the window around it matches). In its big picture companions live in a frame, a
  page of its own (`maker/scene.html`, `maker/SCENE.md`): it rests while the window is hidden or something lies over it, loads only what
  comes with the app and can ask the app for nothing (`tests/allowed.test.mjs`, `tests/big-picture.test.mjs`). What only the app can
  set the menu gets as plain data and draws itself (`app/menu-rows.js`;
  `ui/menu/README.md`, What a host has): `everyone` (hiding them, `set_hidden`), `modes` (above), `opens` (whose click opens the settings, above) and
  `settings`, the rows of This computer ("Start with Windows" or "Open
  at login", and "Big attacks over windows"), of Where companions go (What companions stand on, below; on macOS with "Also in full screen"
  and the row for the Accessibility permission), under Size "Extra sharp" (only while a screen has two or more pixels to a point
  and only on macOS: Points, below) and of About, the app's version with
  "Check for updates", "Check for updates automatically" and Licenses (which shows `LICENSES.txt` in the window). Each row says what is so when it's asked for, and one
  that has no use then isn't there. A Show me plays on the overlay that has the companion (`show_me`). Made when opened
  (the tray icon, launching the app again, or a click on a companion), gone when closed: on macOS it is
  hidden and emptied at once and taken down two seconds later, like the overlay of a monitor that is gone (`take_down.rs`).
  Asked for in those two seconds (the tray, its icon in the Dock), the next one opens when they are over.
  One that is only out of sight, minimized or set aside by Stage Manager (the system's list of windows has it as off the
  screen then), is still open and keeps its memory.
- **The window around the menu** looks as the menu says (`src-tauri/src/look.rs`): `settings_look` with
  `{ theme, light, dark }`, `theme` being `"light"`, `"dark"` or `null` for the same as the computer, and the other two the
  grounds of the two themes as `#rrggbb`. All three have to be there. Anything else is refused and changes nothing. The title
  bar takes the theme and the window that theme's ground at once, and it is kept (`desktop.look`), so the next window opens in
  it. The page says it when it opens and whenever somebody chooses another look (`app/window-look.js`). With `null` the window
  takes the other ground by itself when the computer changes between light and dark. Until there is one, or when it can't
  be read, it is `null` with the menu's first color (`BACKGROUND_LIGHT` and `BACKGROUND_DARK` in `panel.rs`).
  Only the settings window has it, not the companions' windows or the tray's menu. Its page is in that theme too: with
  `"dark"` its `prefers-color-scheme` is dark, whatever the computer is.
- **Closing the settings window** loses nothing without saying so (`app/closing.js`, `panel.rs`):
  1. The app sends `closing { ticket, wait }` and waits for three seconds at most.
  2. The page takes over what is typed, picked or colored but not sent yet (a name in its field, a stroke that is
     still held), sends every drawing that isn't kept yet, takes no more changes, and waits for every request on
     its way: settings, companions, drawings, files still opening. With "Use it" under way it sends what was colored
     since once more after that. It asks for the settings to be written now (`settings_flush`) and checks the
     disk result. It gives all this 0.7 seconds, and 1.5 when the app is to quit (`wait`).
  3. It answers `settings_sent { ticket, stay }`. With `stay: false` everything is in the app, and the
     window goes. `stay: true` means that something was refused or isn't through yet: the window stays
     open, says above the menu what isn't saved, and can be used again. It comes to the front for that (it may
     be minimized or covered), but never takes the keyboard from the window in use, and stays behind a
     full-screen one. It says all of it, since the next time it goes: every companion, skin and animation by its
     name and once, whether a change of it is under way, was refused, or it's an unfinished one that isn't kept. The page
     knows that by itself, also when the app doesn't answer. When the answers come after all, what they
     say is saved goes from it.
  4. The next time it is closed it goes, whatever its page answers. It also goes when the page doesn't
     answer within three seconds; native code keeps that limit. Only if everything was saved in between, it
     can stay once more: the page looks for that after it stayed (nothing typed, nothing refused that is still
     in its field, nothing on its way), and then sends `settings_sent` with that ticket and `stay: false`.

  Closed again while the first question waits, nothing more happens. Asked for again meanwhile, the window
  stays, or opens again once it is gone if it was too late for that. (Then the old one is taken down at once. On macOS that
  is what now and then crashed inside WebKit, about once in a thousand times, before windows were emptied first: a known limit.)

  Quit Companions, and Cmd+Q on macOS, ask an open settings window the same way, also while it closes already. With `stay: true`
  the app doesn't quit but runs on as if nobody had asked: nothing was saved for the end, and no update looked up or
  installed. The window comes up as with the tray's Settings…, with the keyboard, and says what isn't saved. The answer to
  `settings_sent` tells the page what was held, `"closing"` or `"quit"`, so its last sentence says how to do that anyway. Then:
  - The next Quit ends the app, whatever the page answers. Only a minute after the words, or once everything was saved in
    between, a Quit can be held again, for what isn't saved then. (Once everything is saved after a held Quit, the window says
    so, and that quitting works now.)
  - A held key or a double press is one Quit: another one counts from a second after the first one, and from a second after the words
    came, also when everything is saved by then. While the page still hasn't answered, it ends the app at once.
  - Closed after a held Quit, only the window goes, without being held again. Quit after a window that stayed open when it was
    closed isn't held for the same again either, from a second until a minute after its words.
  - Without a settings window, a failed settings write at Quit opens one for the same question.
    If the page doesn't answer in time, Quit goes ahead.

  A Quit that ends the app waits after that for a made companion and a drawing that are still being saved, deleted or
  brought back, and for the settings. All of this together takes 4 seconds at most, counted from when that Quit was asked for
  (`QUIT_WAIT` in `panel.rs`). Only when an update waits
  does Quit take longer: up to two seconds to ask whether it is still offered, and the time to install it.

  Quit in the Dock's menu is the same Quit. Logging out and the end of a Windows session don't ask the page.
  "Install update" in the tray asks the page to close first, with the same time as at Quit. If the page
  stays open to say what couldn't be saved, the update stays in the tray too.
- **Made companions** come and go while the app runs. The settings window saves, deletes and brings
  back (`made_save { id, text, on }`, `made_delete { id, on }`, `made_restore { id, on, which }`), and the answer comes
  once the file is in place. Every page starts with the ones there are (`made`: `{ rev, files: [{ id, rev,
  text }] }`) and hears each change (`madeSaved { id, rev, text }`, `madeRemoved { id, rev }`): the settings
  window gets the whole file, the overlays all of it but `source`, which is the editor's, and nothing when the
  rest stayed the same. An overlay knows a companion before it is told to show it, and a deleted one leaves
  the screen before it is forgotten.
  - **`rev` says which of two is newer.** Native code gives every change a number, higher than that of
    every change before it: one count for all companions and for who is on screen, which starts with the
    app. The answers carry it too: `{ id, rev, text }`, the text null after a delete and left out after a
    save, whose page has it. A page takes only what has a higher number than what it has. An answer and its
    event come in either order: Tauri sends an event of 8 KB or more in two steps, so a file's event
    usually comes after the answer.
  - `on` is the number of what the page has for it, 0 for a new one. If that isn't the newest any more, the
    save or delete is refused with `changed`: it can't touch a newer one or bring back a deleted one. For an Undo it
    is the number of the deletion, 0 after a new start.
  - `which` names one deletion, for there can be several of an id: its number in the file's name, or `unnumbered` for an
    older version's. The answer to a delete has it too (`{ id, rev, text: null, which }`). It stays the same after a new
    start, and as long as the app runs no other deletion gets it. `made_restore` with it brings back exactly that one. Is there none of that name (any
    more), or was it deleted with another change than `on`, it is refused with `not-found`; is there something under its id
    now, with `changed`. Without `which` it is the one deleted last, and `on` has to be the newest number of the id.
  - `made_deleted` lists what can be brought back: `{ all: [{ id, rev, text, at, which }], more }`, the newest first. `at` is when
    it was deleted (ms since 1970), `rev` and `which` are what `made_restore` takes, and `more` says that there are older ones
    which weren't looked at. Left out are those whose id is there again, and files of a newer version, damaged ones and
    ones that can't be read. Nobody hears of it. If the folder can't be read, it is refused (`write-failed`).
  - A refusal is `{ code, message, now }`. `now` is what is kept, as in an answer, where that is known: not
    for an id or a text that can't be used, nor when a newer version's file is there. With `list-not-saved`
    from `made_restore` the companion is back and on screen, only who is on screen couldn't be saved.
  - They are made and changed in the settings window (`maker/companions.js`): the file of a player skin can be
    dropped anywhere on it, also before its page is ready (`app/drops.js`). The files that couldn't be used
    are listed on the menu's page "Make your own", with what helps.
  - `app/made-host.js` is the menu's side of the commands. For each companion one request is on its way at
    a time, turning it on or off among them.
  - An overlay brings a changed one in the place of the one before: it goes on where it stands, or drops
    when it was in the hand or on its way to the edge. In the hand, the page also tells the app that it
    isn't held any more (`set_capture`). Whatever is asked for a companion waits until its
    last change is there; pausing and the windows' places never wait.
- **Drawings somebody still works on** (`maker/drafts.js`) are the settings window's alone: no overlay hears
  of them, and nothing about them changes who is on screen or what they look like. The commands are
  `draft_save { id, text, on }`, `draft_delete { id, on, used, into, intoRev }` (without `on`: any that was told) and
  `draft_restore { id, on, which }` (as `made_restore`, but `on` can be left out), `draft_deleted` (as `made_deleted`), the events
  `draftSaved { id, rev, text }` and `draftRemoved { id, rev }`. The window
  starts with `drafts` (as `made`) and `draftProblems`. Their `rev` is a count of its own. With `used: true` its companion
  has the drawing, so it isn't one of the deleted: `draft_deleted` doesn't list it, and it pushes none of them out. In case the companion
  changed meanwhile, the last one used of each id is kept beside them all the same (`<id>.<number>-used.json`), and
  `draft_restore` with its `which` brings it back. With `into` and `intoRev`, the id of what the drawing was used in (a companion,
  a skin or an animation) and the number that had then, it goes only if that is still there and has that number, and the app
  changes neither meanwhile. (Another program could, in that very moment: then the one kept beside the deleted is left.) If not,
  it stays, refused with `changed` and, as ever, the draft itself in `now`.
- **Save as a file** (`src-tauri/src/save_as.rs`): `save_as_file { id }` puts what is saved under this id into a file of
  its own, to the letter, where the person says in the system's own window. The page names nothing but the id and never
  hears of the place. The answer is `"saved"`, or `"closed"` when they chose none, or when such a window is open already:
  a settings window has one at most. (On Windows one whose settings window was closed stays until it is answered, and what is
  confirmed there is still saved; the next settings window can open its own beside it.) It is refused with a code before the window opens (`bad-id`, `not-found`, `changed`, `newer`,
  `not-a-companion`, `write-failed`, and `too-many` or `too-much` for one that wasn't loaded for want of room), or after
  it: `bad-place` (a link, a folder, a device), `no-space`, `no-rights`, `place-gone` (the
  folder or its disk is gone) and `write-failed` (also for any place in the app's own folder, the one of `settings.json`). What
  was there before is whole then. The proposed name comes from the thing's own name, without what Windows or macOS don't
  take (`tools/file-names.json`). While the window is open everything else goes on. Neither closing the settings window nor Quit waits for it, only for a file that is being
  written just then. With `COMPANIONS_DEBUG=behind` no window opens, and the answer is `"closed"`.
- **A resting companion** takes clicks in the boxes the page reports. Both ends round up in screen pixels so adjacent
  boxes meet even at 125% scale. Only one that moved since the previous drawing gets two logical pixels of extra room
  to catch it in motion (`app/regions.js`).
- **A thing a person can grab** (`runtime/README.md`, Things that can be grabbed) goes to the app with the companions' parts,
  marked `exact`. The page rounds its box inwards to whole pixels (`app/regions.js`), and the app turns that into the
  screen's pixels inwards too, without the margin moving companions get. So what the app takes for a thing the page takes
  as well, and a click beside it goes to what is underneath. `set_capture` for one names no companion, so
  it stays on its monitor. Taken out of the hand while the button is down, it is let go at once, but the overlay keeps the
  mouse until the release: the app underneath would else get a release without a press. Only a pause (the tray, a locked
  screen, the display off, full screen) and the loss of its page end that.
  One that gives way (`lets`) has no part any more from the moment it does, so the next notch or press is the app's underneath. While such a thing
  has a part, a world in which windows changed (or what lies over them) brings the page's next frames at the active rate for 0.15 seconds
  (`app/overlay.js`), so that its part goes along with a window that moved by itself. Without one a changed world costs no frame more, and neither does a
  line of text that changed in a window.
- **Where clicks are taken holds for three seconds** (`app/lease.js`, `overlay/lease.rs`). The page sends the whole list
  (`set_hit_regions { page, stretch, seq, regions }`) at once when it changes, also the last, empty one, and again on the
  first successful frame after 0.7 s while there is any. Losing the stage's drawing context clears the list at once.
  Only a fresh drawing brings it back. Three seconds after the last
  one the app takes no more clicks there: such a page counts as hanging. Each says which loading of the page it is from and which stretch between two
  pauses (both come with the page's configuration, the stretch also with `resume`), and counts up; the app ignores what was
  overtaken or is from before a pause or a new page. A pause, a page that begins to load anew and one whose process ended clear them at once.
- **If the main thread hangs** (`overlay/watch.rs`), a separate thread watches while any native overlay takes input.
  Asking to let clicks through leaves the watch running until the window confirms the change. The watch starts at
  the end of setup. It sleeps between uses and checks once a second across all monitors. A helper handles native
  calls so a blocked call can't stop the count. Windows answers a sent `WM_NULL` and macOS runs a block in the main
  run loop's common modes. Both work inside system dialogs, menus and window drags. A debugger, a gap of two
  seconds or more (including sleep), or a clock going backwards resets the count.
  After five missed answers the helper tries the Windows click-through style directly or asks AppKit through the
  common modes. If the window still takes input and the main thread stays silent for three more checks, the watch
  ends the process immediately. Unsaved changes can be lost. When only the clicks had to be let through and the main thread
  answers again, whoever is under the mouse takes it again.
- **A press belongs to whoever it began on** (`overlay/press.rs`), until every button is up: an overlay, or the app
  underneath. One that began elsewhere and is dragged over a companion stays elsewhere, for all overlays; more buttons change nothing.
- **What is in the hand has one number** (`app/hand.js`, `overlay/press.rs`), wherever it is carried. The page says `set_capture
  { page, grab, turn, active, companion }` once when it grabs and once when it lets go. On to another monitor, the app says
  `remove { id, grab }` there and `hold { id, x, y, grab, turn }` here, `turn` one higher: what the page before still says changes
  nothing. A grab ends once: the page says so, or the app does, with `release { grab, x, y }` when the button it began
  with is up (for every grab, whoever sees it first counts), or `cancel { grab }` when its page, its monitor or the one it was pressed on pauses or goes, or the app
  quits. `cancel` drops a companion as a release does. A companion whose holder is gone is on a monitor that is there, not in the hand.
  A page that speaks before the app saw the press means that press; once it is over, what it says only tells whether that was work.
- **Known limits** of all this:
  - The app looks at the mouse every 8 ms. A press that begins and crosses a companion's edge between two looks is judged where the second one finds it.
  - The wheel over a companion or a snowball is ours: the app underneath doesn't scroll there.
  - Only the primary button picks up or clicks a companion. The overlay can't pass other buttons on to the app underneath.
  - The first notch of the wheel and the first right click over a thing that gives way are lost: they make it give way.
  - On a Mac a press up to 36 ms after the pointer left a thing can still be ours.
  - For up to about a third of a second after a window moved by itself, a thing that lay on it still takes presses at its old place.
  - That the person works again can reach a page up to a second late (`idle` comes once a second).
  - Two windows that change the same switch in the same instant can show different things until it is switched again.
  - A hint that was said can come back after a restart when the disk refused to write that.
  - Windows: when WebView2's whole browser process ends, nothing of ours takes clicks any more, but the companions only
    come back when the app starts again. When a renderer ends, its page gets five reload attempts with growing pauses.
    Five minutes of regular replies reset the count. After the fifth failed recovery the tray offers Try again
    (`overlay/reloads.rs`). One that gives no sign of life within 30 seconds after it was loaded again is to be loaded once more, and its
    companions wait on the other monitors from then on. If it gives one before that, it goes on as it is.
  - A page that hangs without its process ending is not loaded again, except right after it was (above). It takes no clicks after three seconds, but its picture stays
    until the app starts again; Hide everyone hides it.
  - Windows, while a permission prompt is there: the app can't see the mouse, so whoever is in the hand is let go.
  - Two buttons pressed between two looks: the grab ends when both are up.
  - A click on one of ours while its page is stuck for a moment, and a press in another app less than a tenth of a second before
    the page's late word of that click comes: that one press can be taken for ours until it ends. The next one is judged anew.
  - Pressed on the edge of a companion that moves fast, and out of it again before the app looks at the mouse: it drops at once.
  - Carried to another monitor and let go there, or with a second button pressed meanwhile, that counts as work once more: a snowball
    is thrown back later.
- **When the person last worked** (`work.rs`), for a snowball that a companion throws back only while nobody works: the pages get the time since the last
  key, turn of the wheel or press with `idle`, once a second (`worked`). A press on one of our things doesn't count, and what a page sees itself it adds at
  once. The app never listens to keys: macOS tells how long ago the last one of each kind of input was (no permission needed), Windows only
  how long ago there was any (asked every 8 ms, so only while there can be snowballs to throw: `snow.rs`). There, input while the cursor and the buttons rest counts, and a key pressed while the mouse moves passes for a move.
- **Whether somebody else could be watching** (`cover.rs`, `app/big-snow.js`), for the big snowballs, which cover much of the screen for some seconds: a page asks (`watch_alone`) as long as it
  wants to know, and is told twice a second (`alone`): false while a microphone or a camera is in use anywhere or anything fills a monitor (whichever it is), null when
  the system doesn't say, and anything but true means no big snow. Nobody looks unless a page asks, and the look ends three seconds after the last question. It is only whether: neither is ever opened, which app it is isn't
  asked, and nothing is kept or written down. On macOS that comes from Core Audio and Core Media I/O (`system/macos/calls.rs`; before macOS 14 sound on a headset with a microphone counts, too), on Windows from the
  list behind Settings > Privacy & security > Microphone (`system/windows_calls.rs`; Microsoft doesn't describe it). While they get ready and until all is
  clear again the pages hear of work as soon as it is seen (within about 40 ms; a press so short that only the system counted it, within 140), and with snow on the glass no page takes a click. Somebody who shares the screen without a microphone and a camera isn't
  noticed.
- **The installed apps** (`src-tauri/src/installed.rs`, `app/installed.js`), for a companion made of an app's icon: `installed_apps`
  gives the settings window every app once, by name (`[{ id, name, category, files }]`), and `installed_app_icon { id, size }` one's
  icon, up to 256 pixels. On a Mac these are the bundles in the folders for apps, with the category they say; on Windows what the
  Start menu lists (`shell:AppsFolder`), so also the apps from the Store, without uninstallers, documents and web pages. The page never hears
  where an app is, an app on a network share or with its icon there is left out, no permission is asked for, and the list is forgotten
  with the window. On a Mac an app is also left out when its Info.plist can't be read, is larger than 1 MB or unfolds into more than
  100,000 entries: macOS itself gets stuck on such a one when it's asked for the app's name.
  The page for it is the menu's (`ui/app-icons.js`), under "Make your own": it asks for the list when it's opened, for the small icons
  when they come into view and for the one at 256 pixels when an app is picked. An app dropped on the window is told by its file's
  name. Known limits: while the app still works on the list, "Try again" waits for that same list. An app dragged from the Windows Start menu
  may bring no file, and then nothing happens. The settings window's closing waits for a "Use it" as for every change (`tests/app-icons.test.mjs`).
- **A companion that stops with an error** (`runtime/README.md`, When one fails) goes off its overlay, and
  the others go on. The overlay tells the app (`failed { id, text, last }`), which keeps it for this run and
  tells the settings window (`failed`, and a list of them when it opens). Nobody took it off, so it stays in
  the saved list and is tried again at the next start. "Try again" on its page, its switch, or a new design
  brings it back at once where it was (`appear`); after the third time (`last`) only a new design does.
- **A click on a companion opens the settings**, when its switch "Clicking it opens the
  settings" is on: the window opens, or comes to the front, showing that companion's page, and the
  companion gives its usual little hop. A drag or a throw is no click (the runtime's own click,
  `click` in `runtime/README.md`). The switch is on for the companions of the first start (Bit,
  `cast.rs` `DEFAULT_CAST`) and off for everyone else until it is used; then it is saved like
  every setting (`app/store.js`), the same on every monitor and wherever the companion goes. Off,
  a click is just the usual hearts and hop.
- **Who is on screen** is native (`cast.rs`), saved under `desktop.cast` and restored at start,
  dealt over all monitors. Turned on in the settings, a companion appears on the monitor where there is
  the most room for one more (Who is where, below). Turned off, it goes
  with a puff from wherever it is. `set_on_screen { id, on }` answers with who
  is on screen now, `{ rev, companions }`, which the settings window also hears whenever it changes
  (`cast`). It fails with `list-not-saved` when only that couldn't be saved: the screen has changed all the
  same (`now` says who is on it), the menu shows that and says that it may be otherwise after a restart. In a run that saves no
  settings at all (above) the window says that once, at the top. The menu only ever sends what a person
  switched there; changes of its own runtime's list are never sent. An id the app doesn't know (a made companion
  whose file is damaged or missing today) is skipped on screen and keeps its place in the saved list,
  so it is back once its file is. With only such ids Bit is on screen; if the person then takes
  everyone off, a `null` at the end of the list says so. A deleted companion leaves the list, and
  Undo gives it its place back. Each overlay starts with only
  its monitor's designs and abilities, and a catalog of everyone it can bring. Arrivals,
  appearances, drag handoffs and Show me partners wait for `runtime.ready`; what the app says about a companion stays
  in order while that one loads, including a later removal, and holds up nobody else; the release of what is in the hand counts at once. Once it
  has loaded it comes only if the app still wants it there (by its answer to the newest sign of life, below). Settings for unloaded
  companions stay in the store until they arrive. An ability also loads any design it draws
  (`designFor`), without bringing that helper on screen. The settings window still loads everyone.
  On the MacBook measured below, Bit alone loads in 6 ms and its overlay renderer uses 71.9 MB RSS.
- **Show me** (the menu's buttons: `runtime/README.md`). The settings window's runtime never runs
  (nothing is drawn there), so a Show me plays on an overlay: the menu's host hook is
  `showMe(id, key, { with, what })` → `invoke('show_me', { id, key, with, what })`, a promise of
  `{ played, reason }` once it is over (`panel.rs` `show_me`, which waits for the overlay's answer,
  at most six minutes). The hook passes the partner the settings window's runtime picks when the
  menu names none, `with: options.with ?? runtime.showMe.partner(id, key)`, so the app can bring
  it along. It plays on the overlay of the monitor the companion is on; one off screen visits the
  monitor its partner is on, else the first one that isn't paused, the primary before the others (`Cast::show_place` in `cast.rs`). A partner on
  screen on another monitor comes over first: a puff there and a puff here, like a monitor that
  went away (who is on screen stays the same, only where; one on its way to another monitor or in
  the mouse's hand can't, and the Show me answers false). It comes only once that overlay is ready
  and not paused: a Show me that can't play moves nobody. The overlay hears `ShowMe` (with the ids
  on the other monitors, which never visit it), plays it with `runtime.showMe.play`, waking itself
  if nobody was on it, and answers with `shown`: whether it played, and if not the runtime's word
  for why (`reason`; `error` when something went wrong), which the menu says and the debug log
  keeps. A visit leaves the app's list of who is on screen (`desktop.cast`) and the menu's On
  screen as they were: the visitor leaves again once the move is over. While everyone is hidden, or a
  locked screen or full screen pauses that overlay, it doesn't play (`paused`); paused on its way,
  it answers `paused` at once, and the companion goes on when the overlay resumes.
- **Languages.** Like the system (WebView2 reports Windows' display language, WKWebView the
  system's preferred languages) or one of ten, picked in the settings window and saved as
  `language`; every page applies it at once, the overlays too (`app/languages.js`, `store.js`).
  The tables are `i18n/<code>.json`, staged into `dist/i18n/` with the app; one missing is English.
  What the app writes itself, without a page (the tray's menu, the Mac's messages about moving to
  Applications and the Mac app's own menu), follows the same choice (`texts.rs`): `build.rs` takes the texts listed in
  `texts/keys.rs` out of the same tables and builds them into the program, so a new one gets its
  English in `ui/strings.js` like any other (then `node tools/strings.mjs`). For "Like the system" the app
  asks the system for its first language and picks by the pages' rule (`tests/language-cases.json` holds
  both to it). A text that is missing or damaged is English. The menus change at once with the
  setting.

  What the system writes for the app follows the system and not the choice in the settings. On a Mac that is the
  window to choose a file, the right-click menu in text, the About window and what macOS adds to the app's
  menu (dictation, emoji, Close All). `CFBundleLocalizations` in `Info.plist` lists the languages there are, and
  macOS takes the person's first one of them, or the one chosen for Companions in System Settings > General >
  Language & Region, which "Like the system" follows too. So with Japanese chosen in the app on a French Mac, the
  menus are Japanese and the window to choose a file is French. (The app could tell macOS another language only
  when it starts, and then a page couldn't find out any more what "Like the system" is.) The Windows installer is
  in Windows' display language, English if there is no such translation (`languages` in `tauri.conf.json`, with
  Tauri's own translations of its sentences); it runs before there is a setting. Known limits:
  - A Windows in Traditional Chinese gets the installer in Simplified Chinese: NSIS goes by the main language.
  - On a Mac whose first language isn't among the app's but whose second one is, macOS's own parts are in the
    second and the app is in English: a page hears of the first one only.
- **Who is where.** They are spread over all monitors by the room there is: one on each first (the primary, then the one with the
  most room), the others one by one where there is the most room for each (`screens.rs`). A monitor's room is its edge length as large as
  things are shown on it, so an upright one has as much as a lying one. Two equal monitors have 2 and 1 of three, three equal ones
  17, 17 and 16 of fifty. That is how they are dealt at the start, where one that is turned on appears, and where those of a monitor that
  went away appear; whoever is there already stays. A monitor takes part while its page answers and nothing pauses it. At the start,
  before any page is there, those count that nothing hides (Pausing on its own, below), and if there is none the primary.
  - **On their own** a free companion goes to a neighbouring monitor now and then (about every 15 minutes, the first time after 1 to 20):
    it leaves over the edge its own way and comes in on the other overlay. Nobody goes where there would be two more than belong there
    then, or from where there would be two fewer. So a monitor can be empty for a little while when there are few.
  - **To make room** one is asked when a monitor that is to have somebody has nobody for about a minute, or when a monitor has two more
    or two fewer than belong there for about a minute and a half, sooner the more it is. They go one after the other, a monitor at a time: those of three in a row
    go over the middle one. Who had to leave a monitor because that went away goes back there first, else whoever has been
    where it is the longest. One that says no is left alone, and after ten seconds the next one is asked.
    Here its mode and its way keep nobody (`quiet` of `leave` in `runtime/README.md`): in Ambient, where nobody goes on their own, and
    wherever its way is too big for its mode, it goes with a puff and comes in quietly on the other monitor.
  - Only one at a time is on its way, and the next one sets off 8 seconds after it is over there at the earliest. Nobody does for 20
    seconds after the monitors changed or one of them was paused, however short that was. Whoever
    is busy, in the hand or stopped by an error isn't asked. Neither is who was carried to another monitor or more than 50 pixels away,
    for an hour.
  - Monitors are neighbours over every stretch of edge they share. Where that leaves some apart (they touch at a corner, or the one
    between them is paused), the two nearest count as neighbours too, so everybody can get everywhere.
  - Parties and games stay on one monitor. The app's question (`wander`) has a number. The page answers each once (`wandered
    { page, id, question, gone, x }`), and only the answer to the open question from the page that was asked counts, once: whatever comes late, twice or from a
    page that was replaced changes nothing. Gone, it comes in on the monitor it was asked to go to, or where it went out when that one doesn't take part any
    more. A pause calls the trip off, also for a question whose turn hasn't come on the page yet: who is on the way stays (`stays` in `runtime/README.md`),
    and who had just gone is back with the page's next signs of life (Pages answering, below). So is one that isn't gone after three minutes. When its page
    loads anew it is on the new one.
  - A monitor the system doesn't list any more takes part no longer from that moment on, also before its window goes, and while nothing is
    listed for a moment.
- **It snows on all monitors**, also on one with nobody, as long as somebody is on any monitor that isn't hidden or paused. (Whoever stopped with an
  error doesn't count, nor a visitor for a Show me.) The app tells the pages when that changes (`Inhabited`, within a second), and the clock tells each when it
  snows, so all have the same snowfall. With one monitor the page knows by itself. A page with nobody runs only for the snow
  (`app/running.js`): while it snows, in the minute after that and while it melts, never with more frames than falling snow gets. While nothing of a
  snowfall would show there (to save the battery no flakes are made, and no window has an edge for any to lie on) it rests too. In between what lies
  there stays on the canvas without a frame, until a window there or the floor changes: then it draws for a second. (Known limit: on such a monitor the snow on a window that
  somebody moves is drawn 15 times a second, so it lags a little behind.)
- **The tray.** A click opens the settings; the menu has Settings…, the four modes with a tick at the one that counts, Hide everyone or
  Show everyone, Start with Windows and Quit Companions. While there is Wild, two more are below the modes: when it is over and what comes
  then ("Back to Lively in 12 min", only to read, and gone while it stays) and Stay in Wild. The minutes are written when their number
  changes. The settings window can hide everyone too (`set_hidden { on }`, which says how it is to be and
  isn't a switch), and says so when they are; the tray's item and the window always know it from each other. It isn't kept:
  after the next start everyone is there. Start with
  Windows (`autostart.rs`) uses only the current user's Run entry and Task Manager's StartupApproved
  setting. It starts off. Only the quoted path of this executable counts, including the trailing
  space older copies wrote. If the name is taken by another command or the value can't be read,
  the tray and Settings say “Can’t start with Windows” and leave the entry alone. Machine-wide
  entries are ignored even when running as administrator. On macOS it is the menu
  bar icon (Bit, colored by the system for light and dark menu bars); a click opens the menu,
  as with every menu bar icon, and the switch is Open at login: the app itself as a login item
  (System Settings > General > Login Items lists it as Companions), only from the app bundle and
  not from a copy left on the disk image (it would point at nothing once the image is ejected).
- **One instance.** Launching the app again opens (or brings forward) the settings window of the
  one that runs, and the second process exits. On macOS opening the app again (Finder,
  Spotlight) does the same. Before counting a start or reading settings, the app takes an exclusive
  system lock on `settings.lock` in that folder. The file stays, and the system releases the lock
  when the process ends, even after a crash. An app that ends lets go of it as soon as everything is saved, so the one an
  update starts gets the folder at once. If the folder can't be locked (a full disk at the first start, no right to write there)
  the app starts without the lock and logs it.
  Two launches that both get past the single-instance plugin still have only one writer. The other
  retries for 0.6 seconds in case of a restart, then leaves a `show-settings` request for the
  running app's next tick. With `COMPANIONS_DEBUG_CONFIG` only the folder decides which app to ask.
- **First start.** With no settings file yet, Bit says once "Click me for settings" (a few
  seconds after it appears), and that is remembered. If no one on screen has the switch on, a
  companion says where the tray icon is instead ("Find me by the clock, under ^"). On macOS a
  companion offers the Accessibility permission once, a few minutes later (On macOS, below).
  After the hint, and once also for who has had the app before, one of them says that some animations contain flashing light and
  that "Less flashing" is in Settings (`panel::FLASHING_NOTICE`, `app/notice.js`): when somebody is at the computer, in a bubble with a
  button, "Close", that stays until somebody clicks it, or anywhere on the bubble or on whoever says it. That click does nothing else, and it
  alone is remembered (`desktop.flashingTold`). If the companion is picked up, loses its window or leaves the screen before, the next one that is
  free says it: on the primary monitor, or on another one while nobody is there (`State::says_notice` in `overlay/mod.rs`). The offer and the weather's hint about snowballs wait for it during its first minute; then they come from another companion.
- **Monitors coming and going.** When a monitor is added or removed or changes position or scale,
  the overlays are rebuilt. Each missing window gets three more tries after 1, 2 and 4 seconds.
  After the last one that monitor stays empty until the monitors change or the app starts again: Try again in the tray is only for pages whose process ended.
  Companions on a removed monitor appear on the others, and so do those of a monitor whose window or page gave up, while there is another
  one.
- **Dragging across.** The overlay where the press started keeps the mouse until release; when
  the cursor crosses onto another monitor the companion is handed over held, and the cursor is fed
  to that page until it is dropped (What is in the hand has one number, above).
- **Pausing on its own.** Full screen on a monitor hides and pauses its overlay (on macOS only
  with "Also in full screen" switched off, or for an app at Never, below). Locking, switching users or disconnecting,
  sleep and display-off each pause everyone independently. Coming back waits for a complete watcher pass
  with the usual places and widget rules. Hide everyone also hides the native windows.
  Windows presentation mode clears every monitor, even for windowed slides. A small window
  taking focus over a full-screen video leaves that monitor clear. On macOS, a game above
  ordinary windows counts when the foreground app has an opaque window matching the display. Known limit: so does a clear one that
  large, for drawing on the screen or recording it, since macOS tells of it as opaque: everybody there is hidden while that app is in front.
  On Windows what the shell opens over the screen (Alt+Tab, Task View, Start: `system/shell.rs`) is
  neither full screen nor a window: companions stay where they are, below it.
  Hiding everyone wins. When no visible overlay has a companion, the finder keeps its places
  as during Pause and leaves the recent apps list alone. Webviews with nothing to show (paused, hidden, nobody on the monitor and no snow
  drawn there: `draws` in `page_alive`) are asked to use little memory.
- **Pages answering.** Even an empty overlay replies once a second. After three seconds of silence the page
  drops out of transfers and Settings' live list. (Not out of that list while it is paused: a hidden page may answer late.) The saved list stays intact. The page acknowledges each
  desktop picture after applying it, also one that failed there (the error is reported). While one is on its way, the app keeps only the newest replacement,
  and sends that after three seconds without a receipt. Grabs, holds and cancellations still go in order.
- **Pages and the app come to agree** (`app/agree.js`, `Truth` in `overlay/transfer.rs`). What the app tells a page and what a page says can get lost, or come
  too late or in another order. So every sign of life is answered with what is true for that page now: who is to be seen there, whose question is
  open, which grab it has in the hand, and whether it is paused, or in which stretch between two pauses it runs. What is another way on the page for the second
  answer in a row it sets right by itself: a companion appears or goes, one on its way out stays, one in the hand is let go, the page pauses or runs on. (Once
  could be something that is just on its way, or an answer from before something happened there; so the page asks for the second one only when it has the
  first.) That takes two seconds and twice the time of an answer at most, whatever else goes on, and two monitors can both show somebody until then. Visitors of
  a Show me don't count, nor does a companion whose file still has to come or whose design loads, nor one of whom the page has just said that it went or failed,
  until the app has heard that (ten seconds at most). Each of these is a line `{"kind":"set_right","what":"appear","about":"bit"}` in the debug log:
  in ordinary use there is none. A page that was replaced, or whose monitor is gone, is told that instead, and shows nothing and asks for nothing more.
  Known limits: a question or an answer that got lost keeps the others from going to another monitor for up to three minutes, and a change of a companion somebody made
  that got lost shows with the next one, or the next start.
- **Crisp pixels.** Each overlay's webview draws at scale 1 (`overlay/windows.rs`,
  `device_pixels`): its CSS pixels are the monitor's device pixels, the world comes in them, and
  the runtime's sizes become whole device pixels (`pixelScale`). So every art pixel has the same
  size on every monitor: size 5 is 5 device pixels at 100 % and 6 at 125 % (it was 6 and 7 in
  turn). The canvas has all of the monitor's pixels, at 200 % too: places are whole device pixels, every other one odd, so
  with half as many some squares would come out wider than others.
- **Staying on top.** A window that was just activated in front of an overlay is covered again
  without activating the overlay, at most once a second and six times a minute, and never
  because a window raised itself (so an app that insists on the top wins, no loop). That is an
  always-on-top window, or one Windows left in front of the always-on-top windows: a WinUI 3 app
  like the new Paint starts there, and whatever is activated after it lands there too. The
  taskbar comes in front of the overlays when it is clicked: while it, Start, search, a flyout,
  a jump list or task view has the focus, it stays there; once the focus goes to any other
  window, the overlays go back in front of it (the same pace), so a companion in its search box
  shows again.
- **Idle and the pointer.** The idle time of the whole computer reaches every page once a second
  (naps follow real absence; a key or a click elsewhere wakes sleepers; no keys are read). The
  cursor's moves over an overlay that ignores the mouse reach its page at most 30 times a second,
  with whether a button is down (`pressed`; a press or release is sent even without movement), and
  the other monitors' pages get one `pointerOut`, so companions there don't play with a pointer they
  can't reach (pointer play, `runtime/README.md`). Only the position is sent, never what's under it.

## On macOS

- **A menu bar app.** No Dock icon, not even for a moment at the start, and no menu bar of its own. Starting it, and clicking or
  dragging a companion, never takes the keyboard from the app you are in: each overlay is a
  panel that never activates the app (`overlay/macos.rs`).
- **While the settings window is open it is an app like any other** (`macos/front.rs`): its icon is in the Dock and in
  Cmd+Tab, its menu (`macos/menu.rs`) in the menu bar, and Stage Manager and Mission Control treat the window like any
  app's. Minimized, hidden or on another Space, it is still open. A click on the icon in the Dock brings it to the front, like
  the tray's Settings…. When it closes, the keyboard goes back first, to the app you used last, and then the app is a menu bar
  app again (a moment later: an app that comes and goes within a second can leave a second icon in the Dock).
  - The companions stay as they are: their overlays are on every Space and, with Stage Manager, on every app's stage
    (`canJoinAllApplications`), out of the window cycle, Mission Control and the menu Window. Hide Companions and Hide Others
    (Cmd+H) hide only the settings window (`canHide`); Hide everyone hides the companions.
  - Cmd+Q, the menu's Quit, and Quit in the Dock's menu (`macos/dock_quit.rs`) can be held by what isn't saved (Closing the
    settings window, above): when macOS ends the app (logging out), or another program asks it to end, it does, without
    asking the page. Open at a log out, the app isn't started again by macOS at the next login, only by Open at login.
  - The question about moving to Applications, the first start with its hint and an update that installs itself come without
    a Dock icon. After an update from the tray the app starts without its settings window, so without one, too.
  - Known limits: the green button zooms the window, it has no full screen (closing, it would leave an empty Space for two
    seconds). A window About Companions that is still open when the settings window closes stays until it is closed. Where macOS doesn't
    switch to a Space with an app's windows (System Settings > Desktop & Dock), a settings window on another Space stays there.
- **Where the overlays are.** One above the Dock's level, so companions are drawn over the Dock;
  Spotlight, the menu bar, menus and Control Center stay above them, and notification banners
  (the same level) come in front when they appear. On every Space; hidden while Mission Control
  shows. Each overlay covers its whole screen, the menu bar's rows included.
- **Also in full screen.** The first switch under Where companions go in Settings, on until switched off (saved
  as `desktop.overFullScreen`): many people work in full-screen apps on a Mac. On, the overlays
  join full-screen apps' Spaces and a monitor with an app in full screen keeps its companions
  (along the bottom edge of the screen and at places inside the app; its top has no room for them:
  Always in sight, below). Off, full screen hides and pauses them, as on Windows. A change applies at once. On, full screen also doesn't hold back
  an update's quiet moment (the companions are on screen anyway). Windows has no such switch.
  An app at Never (Choose apps, below) that fills a monitor hides and pauses that monitor's companions all the same, and holds back an
  update; the other monitors keep theirs. The watcher names whose window fills each monitor (`fullscreen_owners` in `system/mod.rs`) and
  `keeps_out` in `overlay/mod.rs` compares its app with the choice, at each look and whenever a choice changes, so that counts at once.
  While no program is known for that window the switch alone decides. Known limits: a monitor sliding into the Space of such an app shows
  the companions until the watcher sees it in full screen. A game that draws above the ordinary windows fills its monitor only while its app
  is the active one (Pausing on its own, above), so with the focus on another monitor companions come over it, at Never too; and with an
  app in ordinary full screen behind it, that app's choice counts.
  When a window goes to full screen or comes back, and from one Space to the next, everything slides to the side and the overlays with it,
  so for about a second nobody is where they were. Only in a build made with `COMPANIONS_TRIALS=1`, on macOS 26 and 27 and with this switch
  on, the overlays are in a Space of their own instead and stay where they are (`overlay/space.rs` decides, `overlay/own_space.rs` and
  `macos.rs` do it). macOS has no public way into one, so each step is looked at afterwards, and once a second whether each window is still
  in that Space and in no other. After the first step that didn't work, or two seconds elsewhere, they are in the ordinary Spaces for the
  rest of the run, and the log says why (`own_space`). An overlay that came out of it and is in no ordinary Space is ordered front again once
  a second until it is in one. Who stands on a window there would still be taken along by it: so while the Spaces of a monitor slide its
  page gets no new world, until nothing of that was seen for a tenth of a second or it has gone on for a second and a
  half (`Snapshot::sliding`; the desktop's own windows lie beside the display then, and only then). Everything else goes on there, and on the
  other monitors all of it: who is on its way over the edge, what is in the hand, and that the pages and the app agree once a second. Only
  that windows which lie over another monitor in the list meanwhile, and weren't on it before, aren't there for its page. In Mission
  Control, one app's windows and show desktop the overlays hide themselves, since a Space of its own stays over that, too. On macOS 27 that
  can take up to 0.53 s when nothing went on before: what tells of it comes up to 0.28 s late there, and the app looks around four times a
  second then. And while the session is locked, asleep or another user's, the display is off or the screen saver is there, their windows are
  off the screen, whatever their pages do, and come back after the next look at the desktop. What the system does with the Spaces isn't
  looked at while the overlays are in the ordinary ones (`AppsControl::watch_spaces`). Known limits: of two monitors of the same size side by
  side, the other one can stand still for a moment as well; a page that loads anew while its monitor's Spaces slide begins with the world
  as it is just then, so
  somebody can appear beside their place; a move that macOS doesn't make at once holds the app's main thread for up to 0.18 s; and that a
  function of macOS changed what it takes can't be seen before it is called.
  Snow falls in front of such an app, and of a zoomed window, only with the weather's own switch, "Snow over full-screen windows"
  (`overFull` in `runtime/README.md`, Weather).
- **Icons and text** (`macos/accessibility.rs`, `app/access.js`, `app/offer.js`). Desktop icons,
  the Dock's icons and spots inside apps need macOS's Accessibility permission (System Settings >
  Privacy & Security > Accessibility); window tops, widgets and the Dock itself need nothing. The app works
  without it and never asks at start; saying no changes nothing. Until it is given, Where
  companions go in Settings shows the switch for desktop icons and widgets, Windows, its app choices and a row "Icons and text" that says
  "Not allowed" and "Companions can sit on them and only see where things are, never what they say." Its
  Allow… asks macOS, which shows its own dialog (Open System Settings or Deny); when macOS
  doesn't show it (on macOS 26 it comes once per run of the app), System Settings opens at the
  Accessibility list instead, where Companions is listed. After a press the row
  says where to switch it on and its button opens System Settings there. Once allowed, the
  section also shows the choices for the Dock and app contents (What companions stand on, below), and the row under them
  says "Allowed" with a check mark and nothing more, beside a button to change it in System Settings. It follows the permission within a second
  or two, no restart.
- **A permission that is lost.** macOS ties the permission to how the app was signed when it was given. Of a copy signed
  in another way the list goes on showing Companions as switched on, though it isn't trusted, and macOS shows no dialog,
  since there is an entry. So where the permission was given before (`desktop.axGiven`), and after a press that brought no
  dialog, the row says: "Switch on Companions under Accessibility, or if it’s on already, remove it with − and add it again
  with +." The app can't tell an entry that is switched off from
  one that doesn't count (that would take reading macOS's own files), so the text holds for both. In that state the
  first press still asks macOS, which shows its dialog and lists Companions again where the entry is gone.
- **Pictures on the desktop** (`macos/desktop_pictures.rs`, `app/pictures.js`; what is read: What companions stand on, below).
  Finder doesn't say where in an icon's square a picture is drawn. To know, the app opens the picture files on the desktop, and for
  that macOS asks the person ("“Companions” would like to access files in your Desktop folder.", with the reason from
  `NSDesktopFolderUsageDescription` in `Info.plist`). It asks at the first call into that folder, whatever made the app do it, and has no
  public call that says whether it would. So the app touches nothing in there before somebody pressed "Allow…" in the row
  "Pictures on the desktop", in Where companions go under the row above. The row shows only while the Accessibility permission is
  given and the switch for icons and widgets is on. The press opens the folder and one picture in it, on a thread of its own, since
  macOS answers when the person does; meanwhile the row says that macOS is asking. Before the press it says that macOS asks if
  Companions may see all files on the desktop, and that nothing leaves the Mac. Allowed, it looks like the row above it then.
  Refused, its button opens System Settings (Privacy & Security > Files & Folders): macOS asks once and keeps the answer. What is
  changed there is followed while the app runs: within a second or two while the row shows, else at the next look at the desktop.
  Kept is only that macOS allowed it, with the app's designated requirement (`desktop.picturesAllowed`): by that macOS tells one app
  from another, so a copy signed otherwise would make it ask again at its first look. For such a copy (every version signed ad hoc is
  one) nothing is touched, and the row says "Allow…" again. A refusal isn't kept: after the next start the row says "Allow…", and a
  press opens System Settings, as macOS has its answer. Known limit: where macOS's own list was emptied (`tccutil reset`) after the
  app had kept that it is allowed, or where the settings are taken to another Mac and its answers aren't, macOS asks at the next look
  at the desktop, without a press.
  The sentence in `Info.plist` is English. For another language it goes into `Contents/Resources/<language>.lproj/InfoPlist.strings`,
  as `"NSDesktopFolderUsageDescription" = "…";`. Tauri puts such files there with `bundle.macOS.files` in `tauri.macos.conf.json`, and
  macOS picks the language as it does for the app's menu.
- **The offer.** Once, after the companions have been on screen three minutes (so the first-start
  hint is long over), when someone is at the computer and while the permission isn't given, a
  companion on the primary monitor says "I can sit on your icons and text. Click me!". A click on
  it while it says so (and a moment after) opens the settings window at that row, pointed out.
  It comes once (`desktop.axOffered`); the row stays. If the app quits before its moment, it comes three minutes into the
  next start. Where the permission was given before, or Allow… was pressed, and it isn't there, a companion says "I can't
  sit on your icons and text. Click me!" at the same moment of a start: once, and again only for the next loss, after it
  was given in between. Not in the run in which Allow… was pressed. A setting saved by a version up to 0.1.5 doesn't tell
  whether Allow… was pressed or a companion only offered it: then it is said once, too.
- **Trying it without the permission.** A copy started from a terminal has the terminal's
  permission (the row says "Allowed"), so build a bundle with an identifier of its own (`npx tauri build
  --debug --bundles app --no-sign --config '{"identifier":"io.github.ares-empire.companions.dev"}'`)
  and start it with `open` (debug switches with `open --env NAME=value`). Afterwards `tccutil
  reset Accessibility io.github.ares-empire.companions.dev` takes it off the list again.
- **Points.** Desktop units are points (the main display's top-left, y down); the pages are in
  points too and WKWebView draws them at the screen's backing scale, so an art pixel is whole
  device pixels on Retina screens.
- **The canvas's pixels** (`app/sharp.js`). On a screen with two pixels to a point the overlay's canvas has one for each
  point, a quarter as many as the screen, and is enlarged without smoothing (`app/overlay.css`). Places and sizes are whole
  points, so whatever stands straight looks the same, square for square (a few small things that are drawn half a square off have soft edges, as on
  an ordinary screen). What is turned has edges in steps twice as large, and
  snowflakes go by whole points, not by half ones. "Extra sharp" (under Size, off at first) gives the canvas all of the
  screen's pixels: every overlay changes in one of its next frames, and nobody's move or the snow starts anew. A size between two
  whole ones (2.5, 3.5) has them anyway, since its squares end between two points. Each screen goes by itself: one with one pixel
  to a point has all of its own either way. Boxes for clicks and the cursor are in points and stay the same.
- **What it sees** (`system/macos/`): without any permission, displays, app windows and the desktop's widgets
  from the window list (no titles, no screen recording), the Dock as the taskbar (a Dock that hides itself
  is no floor; the screen's bottom is, and with the Accessibility permission the Dock's top while it shows), full screen, idle time, power, lock and sleep: companions
  stand on window tops, widgets and the Dock. Desktop icons, the Dock's icons and spots inside apps need the
  Accessibility permission (Icons and text, above; What companions stand on, below).
- **What lies between the windows and our overlay** (`over` in the page's world, `runtime/README.md`, World provider): what an app keeps in
  front of all windows, a palette or a small player. Our overlay is above it and gets its presses, so a thing leaves it its place. The Dock's, the
  menu bar's and our own windows don't count, nor what is wholly see-through, nor what covers a whole monitor (another program's overlay, which lets clicks
  through; whether a smaller one does, macOS doesn't tell, so that counts; and an app's window that is kept in front and as large as the monitor can't be told
  from such an overlay, so there a thing takes the first press). One that moves or changes its size all the time and is all that changes
  is told once a second (`system/macos/watch.rs`), so that it wakes no resting page each time: until then a thing goes by where it was. On Windows there is no such
  list: small floating windows lie above our overlay there.
- **A browser in full screen on a Mac.** Chrome shows its window in parts there: the tabs, the toolbar and the page are windows of their
  own for macOS, one below the other, while Accessibility has one window, the page's. They count as that one (`join_parts` in
  `system/macos/mod.rs`): it has the page's id and the frame of all of them, so the page, the address bar and the tabs have their places as in
  an ordinary window, the screen counts as full, and no part covers whoever is on it. Joined are windows of one process, each as wide as the
  screen, that lie without a gap from the menu bar or the screen's top to its bottom in just one way, with others over them only where
  those hang from the top (a toolbar that slides down), and only in a Space of its own: the process shows the title bar strip that macOS
  makes there, or everything is as it was when that was last there. So two windows one above the other, a palette over a document
  and the halves of a Split View stay what they are, and so do parts that Accessibility lists as standard windows of their own. Known limits: a
  Split View isn't joined, so in its Chrome half only the page can be the window in front; without the strip, before it was ever seen (the app
  starts while the menu bar is down there), the parts stay apart until the menu bar goes up; and while a hidden toolbar slides down over the
  page, whoever stands near the page's top is drawn over it and gets the presses there. Whichever part is in front, the page counts as the
  window in front, so its places are read. `live_browser_in_full_screen` takes Chrome and Safari to full screen and
  back with a page of ours, prints their windows, their layers and their places, and fails when something of this isn't so. It
  starts browsers and moves the pointer, so it runs on a Mac of GitHub's only:
  `gh workflow run soak.yml --ref <a branch with it> -f kind=tests -f system=macos -f rust=live_browser_in_full_screen -f commit=<40 digits>`.

## What it costs

**Loading only this monitor's companions** (a recent MacBook, macOS 26, one monitor,
unoptimized debug build, 127 designs available). Medians of three fresh launches per cast size,
before and after this change. Each cast is the first 1, 5 or 20 ids in `companions/index.json`;
the first is Bit. The settings window stays closed.

| On screen | Design loading, ms before → after | Runtime creation, ms before → after | Page creation mark, ms before → after | Overlay renderer RSS, MB before → after | App + WebKit RSS, MB before → after |
|---|---|---|---|---|---|
| 1 | 102 → 6 | 11 → 7 | 167 → 69 | 113.6 → 71.9 | 292.2 → 244.1 |
| 5 | 107 → 11 | 12 → 8 | 172 → 73 | 127.8 → 94.7 | 310.2 → 270.3 |
| 20 | 102 → 24 | 12 → 8 | 168 → 86 | 169.8 → 139.2 | 354.0 → 319.5 |

Build with `node desktop/scripts/stage.mjs` and
`cargo build --manifest-path desktop/src-tauri/Cargo.toml`, then launch
`desktop/src-tauri/target/debug/companions`. Use `COMPANIONS_DEBUG=log,freeze,awake`, a fresh
`COMPANIONS_DEBUG_CONFIG` folder and `COMPANIONS_DEBUG_LOG` file for each launch, the cast in
`COMPANIONS_DEBUG_COMPANIONS`, `COMPANIONS_DEBUG_APPS=0`, `COMPANIONS_DEBUG_AX_SETTINGS=0`,
`COMPANIONS_DEBUG_FPS=30` and `COMPANIONS_DEBUG_POWER=mains`. The runner was otherwise idle.
The `started` log's existing marks measure `loaded - loading`, `created - loaded`, and `created`
since page navigation; the last is not time from launching the native process. RSS is sampled
with `ps -axo pid,ppid,rss,comm` five seconds after `started`, in decimal MB. The renderer is
the overlay's WebContent process; the total sums the native app, WebContent, GPU and networking
processes (shared resident pages can be counted more than once). These are resident process
measurements, not JavaScript heap or source-file sizes. All test processes were quit afterwards.

**One pixel of the canvas for a point, or all of the screen's** (Extra sharp; Points, above). A MacBook with a Retina screen,
macOS 26: the runtime on a page of 1512 × 982 points in a hidden WebKit view with the overlay's `image-rendering`, not the app
itself, companions of size 5, five of them awake. The memory (`footprint`) of the page, of the process that draws and of the
view's program together, in MB, the average and the range:

| On screen | One for a point | All of them | Runs of each |
|---|---|---|---|
| Five | 259 (252 to 269) | 307 (285 to 326) | 8 |
| Five, and snow for a minute | 294 (283 to 311) | 350 (321 to 371) | 5 |

WebKit enlarges the canvas into a picture of the page in the screen's own pixels, about 50 MB either way; only one that is
smoothed goes to the screen without that.

**Over hours** the overlay's page on macOS grows for about two hours and then stays (a run of four hours at GitHub, before its events
came as data: 85 MB after ten minutes, 153 after 130, 151 to 156 from then on); on Windows the same day showed no growth. Little of it
is what the page keeps. The same day played quickly in a hidden WebKit view on macOS 26, one run each, with the memory of the page's
process after WebKit had cleaned up: 117 to 120 MB after ten minutes, 160 after 240, and its canvases together, without the one that
everything is drawn on, below 1 MB all that time.
When everything of ours was let go after 80 minutes, 134 of 143 MB stayed: WebKit's own, which grew in step with the scripts it
had compiled. In Chrome the page's JavaScript memory went from 8.4 to 11.4 MB in those hours, most of it compiled scripts too.
What the app says to the page added 10 to 20 MB as long as each event was a script (`as_data` in `overlay/mod.rs`).

Measured on a 13th-generation Core i5 laptop (one Full HD screen,
release build): CPU in % of one core for the app and all its WebView2 processes together, the
median of three 60 s runs, before this pacing and now.

| | before | now |
|---|---|---|
| One companion going about its day | 16.8 % | 6.1 % |
| One asleep | 15.6 % | 2.8 % |
| Four going about their day | 26.9 % | 14.2 % |
| Nobody on screen | 0.8 % | 1.0 % |
| Memory, one companion (working set) | 408 MB | 378 MB |
| Memory, nobody on screen | 464 MB | 109 MB |

Every frame an overlay draws costs WebView2 about the same, a few milliseconds of CPU, however
little changed, so it saves by drawing fewer frames (`app/pacing.js`):

- 60 frames a second only while a companion is held or moves fast (a fall, a flight), 30 while
  anything moves, 15 for what goes slowly all the time (falling snow, rising embers, a sleeper that sways),
  5 for what hardly moves (z's over sleepers, a sleeper's breath), 3 while nothing moves at all. A glance
  still shows at once, and the cursor coming close wakes it up.
- What companions have with them (a lamp, a bed, a nest) can say how often it has to be drawn: `redraw` on the
  prop, a level or a function of the time (`app/pacing.js`), and so can an effect (`engine/particles.js`). One
  that says nothing gets 30, 15 beside its sleeping owner. `node tools/rest-pace.mjs` shows, for everybody asleep
  and awake at rest, how many frames are drawn, why, and how many of them show anything new; with `--check`
  it fails where something changes more often than it says.
- While a window moves that somebody stands on, 60 as well, from the first move on, and while windows move and lying snow can be seen
  or somebody is behind a window: that lies on one window and behind another, and a frame that comes late shows it in front of that one. A picture
  still takes a moment to the screen, so everything is drawn where the window that moves will be by then (`app/ahead.js`); one that jumped
  somewhere else is taken to be there. (Known limit: a single jump of less than 160 px, as window managers make them, looks like
  the first step of a drag, and carries whoever is on the window too far for about 40 ms.) Where windows leave nothing to see of it, it snows without flakes and
  asks for no frames (`open` in `engine/weather/snow.js`).
- A companion that windows cover, all of it, asks for none while it rests, whatever it does there, and 30 on its way.
- With more than 12 companions on one screen, at most 30 frames a second even while windows
  move. Only while somebody holds a companion can the rate rise to 60.
- What a drawing does by itself in steps (coffee's steam, a floater's bob, a cursor that blinks:
  `runtime/steps.js`) gets a frame when a step is due, and a blink one to close the eyes and one to open
  them. All but the last wait for the next beat, 30 a second, so that several share their frames. An animation
  that somebody drew says when its next picture comes (`engine/plays.js`), so each comes at its time.
- On battery the rates drop to at most 30, 10 for what drifts and 2 to 4 while resting.
  Battery saver or energy saver lowers these to 20, 5 and 2 to 3. These limits apply to steps
  and blinks too. How lively the companions are decides most of the cost (the mode).
- Hiding everyone, a locked screen, sleep, the display turning off and full screen in front stop
  drawing altogether; an overlay with nobody on it draws nothing but snow (Who is where, above). Webviews with nothing to show
  are asked to use little memory, the network service runs inside WebView2's browser process and
  the overlays of all monitors share one renderer (`BROWSER_ARGS` in `lib.rs`). The settings window's page has one of its own
  while it is open, since a renderer has one thread for all its pages: in theirs nobody would move while it starts. With
  `npm run dev` all pages come from one local server and share a renderer all the same: only the packed app shows it.
- The system tells when the lock, sleep, another user's turn or a display that is off begins and ends. On macOS it is also asked once a
  second while one of these lasts, and when it says for two seconds that it is over the companions come back, also without the message
  (`src-tauri/src/overlay/missed.rs`). Known limit: a lock that is over within a second, or on a system that gives no flag for it, can't be
  told from one that lasts; then only that message ends it.

## What companions stand on

The windows of the desktop lie over each other, and so they do for the companions (`layered` in the page's world, `runtime/README.md`,
World provider): a window in front of the one a companion sits on covers the companion, too, up to its edge, and gets the clicks there. It is
seen again when that window is moved away, minimized or closed, or its own comes to the front. The strips of a taskbar and of the Dock hide
what is under them but cut nobody (`strips` in `app/overlay.js`): the Dock's is wider than the Dock. Known limits:
- What an app keeps in front of all windows, a palette or a small player (`over`), covers nobody: a companion is drawn over it.
- A window's rounded corners cut as square ones: there a companion ends a few pixels before the window begins.
- Sparks and stars that fly off a companion aren't cut: they show in front of the window that covers it.

Besides window tops and the taskbar, companions find places inside apps:

- **Desktop icons**, where the desktop shows: they stand and sit on top of an icon (behind every
  window, like the desktop) and hop between them. On a Mac only while no setting hides them:
  with Stage Manager on and its "Show Items: On Desktop" off (Desktop & Dock), there are none until somebody
  clicks the wallpaper: then they are places a moment later, and whoever is on one falls when they are hidden again.
  All of them count, up to 200 (`MAX_DESKTOP_ICONS`), so a companion let go above any icon lands on it.
  On a Mac Finder tells an icon's square and nothing of the picture drawn in it, so the top of an icon is taken to be a tenth of
  the square down. A picture that is wider than high begins lower than that, and they would sit a little above it (about 8 points with
  one of 3 to 2 at the usual size). So once the person allows it (On macOS, Pictures on the desktop, above), they stand on the picture:
  for PNG and JPEG files right on the desktop, by their proportions (`drawn` in `macos/apps/icons.rs`: Finder draws a file's picture in
  the middle of the square, with 4 points free around it in one of 64 and 7 in one of 128). Everything else keeps the place it has: other kinds of files (HEIC, PDF,
  videos), folders, disks, stacks, links and aliases, files that are only in iCloud, and all of them while Finder's "Show icon preview"
  is off. Known limits: a file that was given an icon of its own can't be told from one that shows its picture, so there they stand
  where the picture would begin, up to a third of the square too low; and a place is at least as wide as a companion needs, so a small
  companion can stand a little beside a narrow upright picture. `live_pictures_as_drawn` puts made-up files on the desktop and compares
  the rule with a picture of the screen; like `live_dock_as_drawn` (below) it runs on a Mac of GitHub's only.
- **The desktop's widgets** (macOS): the top of each card, without its round corners, is a place like a window's
  top, behind every window. Icons and widgets lie equally far in front (`DESKTOP_Z` in `system/mod.rs`): a widget hides nobody
  who stands on an icon below it, nor an icon anybody on a widget, and only the part of an icon's top that no widget
  lies over is a place. A widget that is moved takes them along, and when it is taken away they fall. With widgets in rows, one right
  under another has no room on top; where only a part of its top is under another one, they stand on the rest. macOS tells of each widget's window without any permission
  (`system/widgets.rs`, `widgets` in `system/macos/mod.rs`), in the same look at the window list as the windows, so
  they cost no call of their own. The card is taken to be 8 points smaller than its window on every side, which was
  measured on macOS 26 with a small widget; other sizes and versions weren't looked at.
- **The taskbar's search box** (Windows): they hop down inside it and lean on its right end,
  small enough to fit.
- **The Dock's icons** (macOS): they stand on top of an app, a folder, a document or the Bin,
  up to 16 of them spread along the Dock, while it shows. A Dock that hides itself has them once
  it has slid in and holds still. Whoever is on one goes down with the Dock and comes up with it again when it turns round
  on its way; when the icon goes and the Dock stays, they are on the Dock then. macOS tells that a Dock along the bottom is about 6 points higher up
  than it is drawn (measured on macOS 26 with one that hides itself and one that stays up), and that is put right for its top and its icons from macOS 26 on (`drawn` in
  `macos/apps/dock.rs`). `live_dock_slides` (the same way) brings it out and sends it away with the
  pointer and prints where its list is every few milliseconds, from before the pointer sets out, and when the Dock said something, to compare with the course that `app/slide.js` has. Hidden, it lies beyond the edge of its screen; a second screen there doesn't show it (`screens_of`). Known limit: for a Dock at a side of the screen this isn't measured, and it counts as
  drawn where macOS says. `live_dock_as_drawn` lays both kinds along the bottom over a picture of the screen. It changes the Dock's settings
  and takes pictures, so it runs on a Mac of GitHub's only:
  `gh workflow run soak.yml --ref <a branch with it> -f kind=tests -f system=macos -f rust=live_dock_as_drawn -f commit=<40 digits>`.
- **Boxes inside apps**: the top of search and address boxes and text fields, such as Chrome's
  address bar, Explorer's address bar and search box, the search box of Settings or Word, on a
  Mac Safari's and Chrome's address field and search fields in toolbars, only where nothing
  would be covered above it.
- **Any other free edge inside apps**: the top of
  anything with a clear top edge that is long enough for a companion and has free room above it,
  in every app by one general rule (by what
  kind of thing it is, its size and where it is, never per app): pictures and what an app draws
  itself (a canvas, a grid), buttons, cards and panels whose content starts right under their
  top, bars (a status bar under a short list of files), and a list's rows where they are spaced
  apart (at most the top two of a list, never a staircase of rows). A companion stands there
  only where its body covers nothing: no text, button, picture or other box above it, nothing
  the app draws there, not the title bar, not the inside of a card or a toolbar above it (a box
  right above counts unless its lower part is empty, like a short file list's), and not the
  space between a label and its control on the row above. Where its legs would hang over a
  label or a button right under the edge it only stands (no sitting). In Explorer it is the
  line under a short file list (the status bar's top); in Settings the screens on the Display
  page (with two monitors) and a card with room above it; in Paint the top of the canvas when
  the window leaves room above it; in Character Map (a classic dialog) its status bar. Apps
  whose controls are packed edge to edge (Calculator, Control Panel, Snipping Tool, Photos,
  Word's ribbon and page) have none, and browsers have none while their pages are switched off
  (what lies under their toolbars is unknown then). Boxes count most, then pictures and long
  edges, list rows least, and a window keeps a handful (`spots::choose`).
- **By hand, any other clear line inside apps** (`Surface::byHand`): the top of a bar, a picture, a search
  field, a card, a button in a row, the line above a list, the track of a slider or a progress bar, also where a
  companion covers what is behind it. Nobody goes there on their own; whoever is put there, or falls onto it after
  being let go, stays until it moves on by itself. At most 40 in a window, none closer than 6 points to another
  place. When what covers a part of a line grows or shrinks (another song's title in a player's bar), whoever stands
  on that line, free or by hand, stays where they are. **Keep text free** (below) takes them away. Known limit: one put on a place that is
  free at that moment leaves once something comes to be right above it.
- **Web pages, app by app** (switched on or off, below): in an app made of
  web content (Discord, Slack, Teams, new Outlook: apps made with Electron, WebView2 or CEF) and
  in a browser's pages, the lines a person sees in the page (What is a place in a page, below), read only while that
  app's window is the one in front. (On Windows it stays that while a bubble of its own, the taskbar, Start or Alt+Tab has the
  focus: `system/shell.rs`.) Its spots go when its window goes behind another, and while it scrolls; they
  come back once it holds still (a chat showing a new message at its bottom only jumps: its
  spots stay and follow a moment later). A list reports its whole length (only what shows is read), and nobody reaches
  above the page's top (what an app shows above its page, its own menu bar, isn't read). Gaps between a chat's
  messages, a call's avatars (80 pixels wide) and a header full of text are too small at
  size 5; in the test chat the message box had just the room a
  companion of size 5 needs (35 pixels at 100 %), so whether it is a spot depends on how the last
  message ends.
- **The ends of lines of text** in apps that report where their lines are, such as Notepad and
  Word, on a Mac TextEdit and other apps with Cocoa's text view: a companion sits, sized to the
  text, right after the last word of a line whose neighbours are shorter, and falls or hops off
  when the text scrolls away. The text views of a window have 60 ms of a pass between them, at least one stretch of one is read,
  and what is left goes on 100 ms later with the next view first. Until a round is over the places at the lines known so far stay. A line the app
  can't tell of is passed over; only an app that lets a call run into the system's time limit is left alone for a while, or one whose
  turn took over a quarter of a second all the same (`system/lines.rs`).

Spots inside a window move with it at once and are hidden by what is in front of it; new ones
show up within a fraction of a second after a window opens or its text scrolls. Edges come from
the same read of a window as its boxes, so they cost no extra calls; they are looked at again
with the boxes (every 6 s for the window in front, 20 s for those behind, and when a window
changes size). So when a list scrolls in an ordinary window, whoever stands in it stays where it was for up
to 6 or 20 s (a known limit). A web page is read on its own schedule (Pages, app by app, below).

**What is a place in a page.** A page tells what its parts are and where, never whether anything is drawn around them:
most of its boxes and rows only hold others. So a page's part (`Part::page`, marked by `join_page`) has places only where
its kind and its frame tell that a line is drawn there (`Tree::draws` in `system/spots.rs`), its bottom as well as its top:

- a picture at least 40 pixels high (one just long enough for a companion to its very ends: a small cover in a list), a text
  field (its box, where the page tells of one around it), the track of a slider, a separator (its middle, where it is thicker
  than a line) and an empty box as thin as one;
- a box with a line around it: what it holds fills it but for a pixel or two;
- a card, a panel, a chip: what it holds keeps a distance to it on all sides, about as much above as below, and it keeps
  one to the next of its kind. Alone it needs more around what it holds. What reaches a side of the page is a column or a
  band and counts as nothing;
- a button by its frame alone, since most pages tell nothing of what is in one: as high as buttons are, with others like it
  beside or below it that don't touch it;
- the rows of a table with cells side by side that keep a distance to its lines. A list's rows have none, the pictures in them do;
- the bar along the page's bottom its top, the one along its top its bottom, once something of the page lies under it.

Everything else in a page has none that companions go to. But of its other edges some are drawn after all (in the bench one in five on public pages, half of them on the made-up ones), and a person sees which:
the tops and bottoms of its other boxes, rows, buttons, links and pictures at least 24 pixels high are lines for whoever is
let go right at one, with their feet at most 8 pixels away (`SpotKind::Guess`, `NEAR_BY` in `system/spots.rs`). Nobody goes there on their own,
and whoever is let go further away falls past. At most 80 in a window, none closer than 6 points to another place. What is no page (a browser's toolbar, an ordinary window) goes by the rules above.

**What lies over a page** (`system/covered.rs`): a page doesn't tell that one of its parts hides another, and may not tell
of the panel that does. So the page is asked what is at a point, just inside the lines of the places it has: a line's
middle and its ends, one point where what covers it tells that it reaches from end to end, and some ten at most where something
covers a part of it, until it is known where a stretch long enough for the smallest companion shows. A browser answers at once with a guess, from the frames of its
parts or with what it found last, and looks meanwhile; what it finds only the next question gets, and only the one it was
asked last. So one point is asked at a time, again with every pass (50 ms apart meanwhile), until its answer has stayed the
same for as long as the browser needs at most; nothing waits in between. How long that is shows where an answer changes while
it is asked: a line's turn in the round (below) begins beside the line, where something else is. Until that is known it is
0.16 seconds. What is known is
kept. Of a line that shows only in part, each part long enough is a place: a button over the middle of a picture leaves both
sides of it.

What is at a point isn't always what is seen there: a picture that takes no clicks answers with what holds it, and a card
under one clear link with the link. **An answer makes sure only of what it names** (`over`):

- The part itself or something in it: the line shows. So it does when a link or a button that holds the part answers: that is one
  thing with it.
- Another thing: it covers the line, from edge to edge. Not when it ends on the same line, then a line is there all the same,
  nor when it is a clear link over the whole of the part, smaller than half the page and with nothing in it.
- Only what holds the part, however small that is and wherever it ends: nothing is sure. A panel the page doesn't tell of answers
  with just that in Safari and on Windows, and so does a part that takes no clicks. (Chrome tells such a panel's own frame; one that isn't
  around the part covers it so far.) Was the part there itself before, at any point, it is covered. If it never was, up to two
  things beside it that people read or click are asked for, in two directions (`witnesses`). When they are there, the part most likely
  takes no clicks: its lines are places by hand, and nobody goes there on their own (`Known::guess`), since what is beside a line
  says nothing about what lies just there, a notice that was open before the page was read. When they aren't, or there is none within 80 points,
  it counts as covered (a place on nothing is worse than a line without one).

Such a guess is asked for again at every turn of its line, the part itself first, so its lines are sure once a notice closes (in made-up pages
after up to 13 seconds the way Safari answers, 8.5 the way Chrome does; in the real ones 10 and 11). WebKit
tells the whole frame of a part that shows only as far as the edge of a box that scrolls (`cut_by`): only what is in the same box tells about such a part,
nothing whose own middle is cut off is asked, and beyond that edge it counts as covered. A box that something in it shows wholly outside of
cuts nothing off (`open`): what is really cut off WebKit doesn't tell of.

Only lines are asked for. What else a panel hides (a heading, a word) goes by the frame of what answered for a covered line: all that lies wholly in it
and comes before it in the page, or is on the same side of it as that line, is hidden too and in nobody's way on the lines that show (`Cover::behind`).
What sticks out from under it, even a little, is in the way.

**Only an answer makes a line sure** (`Known::doubt`): nobody chooses one of its places before the page said that it shows
there. That goes for a line that is new (the page was opened or scrolled, or what it holds has moved), for all of them after something came or went
(below), and for one about which the page says nothing any more: nothing is there, or something that isn't at that point (our own
overlay on Windows), or the question fails. Whoever is there, or on the way there, isn't sent away, and a person can still put one there. That is
a mark of its own (`Hold` in `system/mod.rs`), apart from the places by hand: it holds whether those are switched on or off, and such a line
doesn't count among the forty of them. With many lines it takes seconds until all were asked for, and in a page that never answers
nobody chooses a line at all. The same goes for a page that never answers for six of its lines or more, when those weigh more than the others: they
take the six places that companions choose from (`choose` in `spots.rs`), and nobody goes to the page's other lines on their own. A person can
still put one on any of them (`SpotRules::by_hand`).

WebKit answers at once, but for a picture that is an SVG not with the picture (`macos/apps/page.rs`). Safari says the page's own scroll area
there, and nowhere else on a page: it is taken for the last picture at the point that never answered for itself, as photos do, and
if there is none for something the page doesn't tell of (`svg`). Other apps' pages say the document in the picture, something
nothing holds, with the right size in a wrong place: that is the last picture of that size (`picture`). Where there is none (the page
doesn't tell of a picture without a description, shows it cropped or with room around it, or shows the same file elsewhere in another
size), it is an answer that says nothing.

A line that is only a guess is asked for once somebody is on it.

Nothing tells of a panel that opens or closes, so half a
second after the last question one line is asked for again, each in its turn and never one beside the last; is the answer
another than before, all the others are asked for at once, those that say the same as before twice, and the page is read
again. Until then nobody is sure of them. On a page where something comes and goes all the time that happens
six times one after the other and then once in half a minute (`DOUBTS`). Is only a part of a line said to be covered, the older answer
beside it is asked for again first: something may have come or gone since. When that was in vain (only that one line had changed) it isn't done again for five seconds. The line somebody is on
is asked for again every half a second, and at once when they arrive, so nobody stays on one that was covered while
nobody looked. With more than five of them it is ten such questions a second for all of them together, and after three in a row
another line has its turn, so the rest of the page is followed as well. A page that changes by itself all the time (a counter, a
video's time) is read again and asked about its other lines only so often: six reads and 300 questions at once, then a read every
five seconds and 1.5 questions a second (`Allowance`), so it costs at most about twice what a still one does. One that is
scrolled or jumps is always read again. On battery all of this goes at half the pace. Something over it for less than two seconds (a menu) leaves them where
they are, and so does a read that misses it; nobody new goes there meanwhile.

Known limits: a page tells of frames that nothing draws, and companions choose such a place as readily as another: a field that tells only of
its words and not of its box, lettering with room around it, a round picture, one that is clear at its edges or fades into the page, a button without a box among
others, a card in the page's own color, a table without lines. They stand on nothing then. On 27 public pages 125 of 147 places that they
chose lay on an edge one can see (at size 3; measured in the pictures, and where nothing was measured looked at one by one), so that is about one in seven. Nothing a page tells sets these apart, and the app doesn't look at the screen's pixels. The other way round, some
lines have no place, not even for who is let go at them, because nothing tells of them: a box or a line that the page doesn't report,
one inside a picture. Pictures that take no clicks have places by hand only, unless a link holds them, and none at
all where what is nearest to them takes no clicks either (another such picture, with a caption right below or not: one to four pictures on
2 or 3 of 27 public sites). Whoever was put on one falls when something covers only the caption beside it that told for it. In a page whose lines are all other ones every few seconds companions choose few of them. Behind a panel that the page doesn't tell of (Safari often
doesn't), or that never answers itself because something in it lies over every point that is asked, a hidden heading or word still counts as being
in the way: a line in or beside the panel has a place by hand only where one reaches into the room above it. Where a menu hangs out of
the bar that holds it, Safari and Windows answer in the menu's empty room with the bar, whose frame isn't there. That says nothing (`over`), so a wide
picture with only one end or its middle behind the menu keeps its whole line, and companions choose it, while the menu is open. (Taking such an
answer for something in the way isn't safe as it stands: on a Mac the frame of a part that was read is the one from that read, so it isn't at the point either while a page
scrolls, and Safari names a label's control, which is elsewhere.) In Safari a panel's own SVG picture can
pass for one behind it: when the page doesn't tell of it, or when the panel comes before the page's pictures and the picture in it is large (280 points
in a try, not 160). Then companions choose a line there that nobody sees; a photo that never answered yet can be taken for it too. Words that show through a clear
box lying over them count as hidden: a companion may choose a line right below them and cover them. With **Keep text free** on,
whoever sits on a line that an open panel leaves free falls when what is in the panel scrolls: what the panel hides is out of the way only while
the panel itself answers at some point, and a row of it may be there next. A chat's message box often tells only of its line of words (one up to 31 points high counts as
that; that it is 31 and not 27 rests on the boxes for code of one site) and not of the box around it. A page with more than 900 elements on screen (Windows: 300) has none in the middle of it. A panel
that covers only one end of the lines, or one or two of them, can take 20 seconds and more to be noticed when it opens or closes (in 6 of
120 made-up runs a covered piece was still offered after 90), and one that opens again while the lines are
still asked for is followed line by line. While a browser hangs, a question on Windows can take a second in every pass until the next read of the
page fails (10 seconds, longer on battery): windows are followed meanwhile, the places on icons, on the taskbar and in other windows come later. On a Mac the page has a rest after
a call without an answer, but one question can take up to 13 calls of just under a quarter of a second each.

**Which size counts.** Places are measured for the smallest companion on screen, never smaller than size 3
(`AppsControl::set_size`), and each says how much room it has: a larger one goes on its own only where all of it
fits. Where it doesn't, it can still be put.

**Where they spend their time.** The taskbar is one place among many: its top counts less than
any window's top or place inside an app (`FLOOR_WEIGHT` in `system/mod.rs`, 0.4 against the
engine's own 1.2), and a companion on it that goes somewhere nearby may go anywhere it can see
(hops climb much less than they drop, so from the taskbar only its search box was in reach and
companions hardly left it). On a place with nothing to walk along (the end of a line of text, a
short box) a companion stays a while and looks around instead of leaving at its next little
move. It still lands on the taskbar when what it stood on goes, and naps and parties there.

What a window shows but doesn't report can't be seen: an app may draw a picture or a panel
without telling the accessibility interface (Settings' theme preview is one), so the rule only
trusts room above an edge up to the nearest box, row of the layout or holder it knows of.

**The app's own settings window** is a window like any other: they stand on its top, and when it
closes they fall. It opens with room for them above it, on a small screen a little less high for
that (`ABOVE` in `panel.rs`). It is never looked into, so its top is its only place, and it isn't in
the list of apps under Where companions go. It stays a place when single apps are switched off there, and is none while
**Windows** is off as a whole: whoever switches that off sees it happen on this very window. The overlays themselves never count.

**Dropped by hand.** A companion goes to what is nearest to its feet (`fallDown` in
`engine/travel.js`). Let go above a window's top, it falls onto it. Let go with the edge across its
body, it gets up onto the edge, unless the floor or the next place below is nearer. With all of it
below the edge, in front of the window, it falls past the window to the next place below. An edge
too short to stand on (under 18 of its pixels, so 54 at size 3: a window that hangs almost wholly
over the screen's side) doesn't catch it. Nor does a place where windows in front would hide half of its body or more, at its
real size (`hiddenOn` in `engine/cover.js`): it goes on to the next one where it can be seen, or to the floor. The same holds for whoever falls
by themselves, and nobody goes to such a place on their own. Whoever is somewhere already and gets covered there stays.

**Always in sight.** A companion only stands where its whole body, hat included, shows: below the
menu bar, or below a taskbar at the top, or else the screen's first row (`World::ceiling`). That is
one rule for every place, a window's top as well as a box inside an app, and it goes by how tall
each companion is: a short one still fits on a window a little below the menu bar, where a tall one
doesn't. So nobody stands on a maximized or full-screen window's top. When a window rises that far
with companions on its top (zoomed, dragged up, or gone full screen), they go up with it as far as all of them
shows, and fall from there in front of it, onto the next place below or the floor (`runtime/over-top.js`);
those on their way to it fall from where they are. (On a Mac a window that goes full screen is gone from the list at once,
as another one comes that covers the whole screen, and is back half a second later: the one is
taken for the other. Going to the Space of an app that is full screen can look the same. So a window that has covered the
screen for more than a second and a half before isn't taken for another one; known limit: at the first visit to such a Space
whoever is on a window may go up and come down again.) One with room for its body but not for a nightcap on top
sleeps there without the cap.

**Keep text free** (Settings, Where companions go; off until switched on) keeps them off text, buttons and pictures: nobody stays over
what a window shows, on their own or put there. They stay on window tops with the desktop behind them, on the desktop and its floor, on icons
and widgets where they cover no other one, and inside apps where the app looked and found room (`room` of a place). They still pass over
anything, and what they are in the middle of (a nap, a fight, a Show me) goes on first. The engine does all of it
(`keepFree` in `runtime/README.md`, World provider); the app tells its worlds so (`fit` in `app/overlay.js`) and gives what it needs:
- All of a window counts as occupied but the room above the places in it, also a window that is switched off as a place, one nothing was read of,
  and the settings window. So does what lies in front of the windows (`Snapshot::over`).
- Where the desktop's icons and widgets are (`Snapshot::icons`, `World::icons`), also with their switch off: then the finder still asks for the
  icons' frames, but nothing is a place on them and nothing is asked about the pictures of their files (`SpotRules::looks_at_icons`). On
  a Mac an icon's frame is its picture without the name below it, and needs the Accessibility permission; without it only windows and widgets are known.
- There are no places by hand (`SpotRules::by_hand`), and one that is only held for whoever is on it (`Hold`) is left after three seconds.

Whoever has no place left on its screen fades out and comes back when there is one; the menu still shows it as on screen. While it is out
of sight it may go to another display, as companions do on their own (`runtime/README.md`, `leave` and `enter`). With the switch off nothing of this is asked, told or worked out.
Known limits:
- The names under a Mac's icons can be covered.
- A window that is maximized leaves nobody a place but in it, and most apps have few.
- Where a page is read again, or its window goes behind another one, its places go and whoever is there moves on.
- A fall or a trip can end over content; whoever came down there goes on after half a second.
- A Show me brings out one that is out of sight in any case, also where there is no free place for it.
- Another display that is free isn't gone to at once, only when one would go there anyway.
- A place inside an app is as good as its last reading: what the app shows there since then can be covered until the next one.
- A gap that a body fits into only by the pixel that two things may overlap isn't found.

**While it falls** a window can catch it: one dragged in under it, one that comes up from below, or the next one down
when the one it was falling to is closed or moved (`fallOn` in `engine/travel.js`), as long as it would be seen there (Dropped by hand, above).

**A Dock or taskbar that hides itself** is a place to stand while it shows, as wide as it is drawn: it catches who falls
onto it, takes up who stands at the screen's bottom edge there, and brings them down again as it goes (surfaces of the kind
`bar` in `system/mod.rs`), also when it turns round halfway. On a Mac they are right on it on its way: the app looks at the Dock every 50 ms then, and as it
always goes the same way at the same pace (measured in a film of macOS 26: out in 0.19 s, gone in 0.18), each look tells the page where it is in every picture until the next one
(`app/slide.js`), its glass, its icons and whoever is on them alike. A look always wins over what was expected. Known limits: nobody knows that it begins to move, or turns round, before a look has
seen it and the page has drawn that, up to a tenth of a second: until then who stands at the screen's edge is in it as it comes, who is on it is above it as it goes, and after a turn (one or two
looks) they are up to its height off; and the first time after the app has started nobody knows how far out it comes, so then they go after it bit by bit, as with
a taskbar on Windows. For another pace (another macOS, a Dock whose slide somebody made slower or faster) each look puts them right, with a small jump. While a Dock gets wider and narrower under the pointer (it magnifies its icons), whoever
stands on it stays where they are. On a Mac this needs the Accessibility permission, without which macOS doesn't say where such a Dock is.
Known limit on Windows: with another display right below or beside it (on the side the taskbar hides to), a hidden taskbar
counts as that display's, since most of it lies there: companions there are hidden behind a strip as high as the taskbar that nobody sees.

**A Dock or taskbar that stays up** is the floor, over the whole width of the screen: the strip it reserves (`floor` in `system/mod.rs`).
The app's own looks at the Dock add its icons and nothing else, so the floor is the same before the first of them, after one that failed or came late, and without
the Accessibility permission. Known limit: a Dock is narrower than its strip, and so is a taskbar that isn't as wide as the screen. Beside it companions stand as high up
as on it, with nothing under them.

**When the floor moves.** Full screen takes a Dock that is always shown away, and the floor with it.
Whoever stood on it falls to the screen's bottom edge, and is lifted onto the Dock when that comes
back, asleep or not (it wakes up). Known limits, all over within a moment: a bed or a deck chair that
is out just then stays at its old height until the companion has folded it up; when a Dock on the left
comes back, whoever stands where it goes jumps aside in one step; so does a fall whose floor moves just
before it lands; baby crabs in the air on their way to a window that goes full screen, and two
companions racing along its top, are carried up with it first and come down after.

On a Mac with a camera notch the same goes for the notch, where it reaches lower than that: a
window's top or any other place just below it is cut there, only companions short enough stand right
under it, and those beside it keep their whole body out of it (`Monitor::cutouts`). Whoever is on a
window goes along with it all the same, also under the notch, where it moves on if it has no room there,
and out over the side of the screen, until its place isn't on the screen any more (`from` and `edge` in
`runtime/README.md`, World provider).

**Where companions go** in Settings has, on a Mac, **Also in full screen** (On macOS, above), and everywhere **Desktop icons** (on a Mac **Desktop icons and widgets**),
**The taskbar's search box** (on a Mac **The Dock's icons**), **Windows** and **Inside apps**, which all start on, and
**Keep text free** (above), which starts off. Windows off hides Inside apps
and keeps its choice. Inside apps off leaves the windows available.

**Choose apps** lists each app with a window, or that fills a monitor without an ordinary one, by name and icon, most recent first, each with one choice:

| | what it saves |
|---|---|
| **Everywhere** | the app is in neither `desktop.apps.windowsOff` nor `desktop.apps.off`; for an app that is only its page, the page is switched on, too |
| **Only its windows** | in `desktop.apps.off`, not in `desktop.apps.windowsOff` |
| **Never** | in `desktop.apps.windowsOff`; on macOS nobody is over it in full screen either |

`windowsOff` is read first, so an app that is in both is at Never. An app that is only its page, with that page off, is at Only its
windows. A choice changes nothing else that is saved: what was chosen for a browser's pages waits while it is not at Everywhere, where
its row stands under it. While nobody goes inside any app (Inside apps or Windows off, or no permission on a Mac) an app is at
**Its windows** or **Never**, and what was chosen for its inside waits. Warp always has only those two: it says of nothing in its window
where it is (`NO_INSIDE` in `places.rs`, which the page gets as `noInside`). The closed list says for how many apps something else is
chosen than they have until somebody chooses.
One choice can change more than one of the lists. They are saved one after the other, first what keeps companions out of something, then
what lets them in (`sendLists` in `app/store.js`), so what is saved in between never lets them further than before the choice or after it.
If one of them can't be saved, those before it are put back, and the row says what is saved. Undo works the same way and puts back what each list said of the
app. Known limit: once the Accessibility permission was taken away, the rows that need it are gone. Undo passes over what was changed in
them, for good, and takes back what was changed before.
The list remembers apps after they close, so an app can be switched off before it opens
again; it keeps the 24 most recent apps that are on (older ones drop off), every app switched off (its inside or its windows)
and every app whose page somebody switched on or off. (Known limit: 120 in all. An app that drops off with a choice made for it is listed by its
program, and a browser then as an app that is only its page.) An app somebody has seen in the open settings stays there as long as that window is open,
whatever is seen since. An app is told by its program (`notepad.exe`, without case;
on a Mac its bundle id, `com.apple.TextEdit`, and its icon is the app bundle's), so all its windows
go together; the ends of lines of text have no switch of their own (the apps that have them, Notepad
and Word, are mostly text). What is switched off is not read at all: an app's windows are passed
over before any accessibility call, the desktop's icons (but for Keep text free, above) and the taskbar likewise, and with
everything off nothing inside any app is read. A switch applies at once on every monitor: spots that were
switched off are gone from the next look (about 10 to 80 ms; companions standing there fall or hop
off), and what was switched on is looked at again within a fraction of a second (`places.rs`,
`system/spots.rs` `SpotRules`). On a Mac the window choices, the switch for icons and widgets and Keep text free are available
before the Accessibility permission is given. The choices for the Dock and contents
appear when it is given (On macOS, Icons and text, above).

**Whole windows** have rules of their own beside those for their inside: `desktop.places.windows` for all of them (on unless it is
exactly `false`) and `desktop.apps.windowsOff` for the apps at Never (empty by default). A window that is off by either still hides what is behind it, but
nothing about it is a place: its top and every spot in it, those by hand too, are left out of the world, and its occluder says
`walkable: false` (`runtime/README.md`, World provider). The desktop's icons and widgets, the taskbar and the Dock aren't windows here
and follow their own switches. The settings window itself stays available. A lost place has the same
effect as closing the window, including for snow. Older settings in `desktop.apps.off` apply only
to the inside of apps.
The watcher asks for the program of every window (`system/programs.rs`): on a Mac its bundle id, or the executable's name where it has
none, on Windows the executable's name, for a store app that of the program inside its frame. That needs no permission, and a
window's title plays no part in it. A process is asked once, for as long as it has a window on screen; one that can't be named is asked
again after 5 seconds, then more and more rarely (every 2 minutes at most), and while any app's windows are off its own aren't used either, as it may
be that app. A changed rule has the watcher look again at once, also when nothing on the screen moves.

**Pages, app by app.** The page of an app that shows web content is, from when its window was looked into,
**on until switched off** (`Engine::pages_on`; what somebody chose for an app stays, on or off). For an app that is only its page
(Discord, Teams) Everywhere means its page too, and beside that choice stands "More memory and power until the app restarts, a lot if its
page is huge". A browser at Everywhere has a switch of its own under it, "Its pages", which says what they cost (its address bar works
as before with its pages off). The first call into a page makes the app build its accessibility tree, which it keeps
until it quits; that is the cost the line states (What a page costs, below). With the switch off
nothing goes into the page: the window is passed over as before (a browser's toolbar alone), so the
app's accessibility stays off. While it is on, the page is read only while its window is the one in
front: its visible part (at most 300 elements, 200 ms), when its events say something changed, at
most once a second, and every 10 s anyway (twice and three times as rarely on battery and with
saver), never while it moves: scroll events again and again (one about every half a second while a
page is scrolled by hand) are scrolling, and its spots go; a burst of them at once (a chat jumping
to a new message, a flick of the wheel) is a jump, and its spots stay; either way it is read again
1.2 s after its last scroll event (`spots::Scroll`). When the window goes behind another, its page's
spots are gone from the next snapshot and nothing is read; switched off, no call goes into it from
then on (what the app turned on in itself stays until it restarts: that is what the line says).
Firefox and Thunderbird (Gecko) and old Internet Explorer views stay out of reach and aren't listed:
reading any of them turns on the whole program's accessibility, and they weren't measured.

**What the app reads.** It reads where controls are through Windows' accessibility interface (UI
Automation): rectangles, what kind of control something is, and the positions of the visible lines
of text. It never reads what is written in them: no text, no names, no values, and nothing of
password fields (in a page the same: what kind of element, where, whether it is on
screen or a password field, never its text). It looks only while a companion is on screen (not while
paused, locked, asleep or with the display off), less often on battery, and leaves an app alone for
a while when it answers slowly. Nor does it read what is switched off under Where companions go, with one exception, the same on a Mac:
while **Keep text free** is on, it still looks where the icons on the desktop are when **Desktop icons** is off, since nobody may
cover them. That is their frames and nothing else: no names, and on a Mac nothing about the pictures of their files.

**Out of reach.** Web content whose page is switched off (Pages, app by app, above): web pages,
apps made with Electron, and web content inside other apps (new Outlook, Teams, the Widgets
board, apps built with WebView2 or CEF). A browser builds a page's accessibility tree for any
client that reads it, which costs it memory and CPU for as long as it runs, so with the switch off
the app reads only Chrome's and Edge's own address bars, nothing in Firefox or Thunderbird (Gecko
draws their toolbars too, so even reading those would turn on their accessibility; they have no
switch), and nothing in a window it doesn't recognize, that holds a web view (its child windows'
class names, old Internet Explorer views among them), or whose program runs WebView2: all told
apart before any accessibility call. One case it can only stop after the fact: an app that draws
web content without a window of its own for it and without running WebView2 itself; its first
read meets the page's elements, and that window is then never read again (but its page, while
that is on). Windows Terminal's text (it reports its rows as wide as the window, so where
the text ends can't be told without reading it), tabs in title bars (they are the window's top,
where companions already stand), the taskbar's app buttons, windows of apps running as
administrator, and the Start menu.

**What it costs** (measured as in What it costs above, with Notepad, Chrome, Explorer and a Terminal
window open): about 0.3 to 0.5 % of a core for the app itself, with the
companions held still so only the looking differs; about 10 MB of memory; nothing while nobody
is on screen (0.9 % in all, as without it). An app being read costs that app a little: Notepad
0.4 to 4 % (1 to 4 more while it scrolls), Windows Terminal 0.3 %, Explorer up to 1 %, Chrome
about nothing while its pages are switched off (its memory stays the same). Calls go to apps 5 to
11 times in 10 s (2 to 3 on battery), the foreground window first; a new window's spots come
within about 25 ms, a scrolled text's within a few hundred milliseconds. The other free edges
cost nothing more: they come from the same read (measured with Explorer, Settings, Paint,
Notepad and Character Map open, one companion: 2.7 % of a core for the app with them and 2.8 %
without, 9 to 11 calls in 10 s either way; deciding the edges takes under a millisecond a
window).

**What a page costs** (Pages, app by app, above; the same laptop,
release build, one companion held still, a Discord-like chat page with 300 messages in stand-ins
made for the test: an Electron app, a WebView2 app and Chrome with a profile of its own, each in
front, CPU in % of one core over 30 s, while the rest of the machine used about two cores, so
differences under half a percent are noise):

| The app, % of a core | quiet: off / on / behind / off again | messages: off / on / behind / off again | scrolling: off / on | memory, MB: before to 15 s after the first read | Companions itself: quiet off / on, messages off / on |
|---|---|---|---|---|---|
| Electron | 0.1 / 0.5 / 0.1 / 0.1 | 1.6 / 2.9 / 1.9 / 2.1 | 14.7 / 15.2 | 224 to 235 | 0.5 / 0.7, 0.7 / 1.9 |
| Electron (again) | 0.5 / 0.4 / 0.1 / 0.2 | 1.4 / 3.1 / 2.2 / 1.7 | 14.9 / 15.2 | 224 to 235 | 0.6 / 1.0, 0.3 / 1.5 |
| WebView2 | 0.2 / 0.7 / 0.6 / 0.1 | 1.5 / 5.2 / 2.2 / 2.0 | 17.0 / 14.7 | 269 to 277 | 0.3 / 0.7, 0.5 / 1.4 |
| Chrome | 1.1 / 1.0 / 0.3 / 0.7 | 2.0 / 3.6 / 2.3 / 2.8 | 15.9 / 15.7 | 322 to 327 | 0.4 / 0.6, 0.9 / 1.6 |

With the switch off the page sent no events at all while messages arrived and while it scrolled:
its accessibility stayed off (nothing went into it; Chrome's own accessibility page said so too).
The first read turns it on, and it stays on until the app quits: the app then sends events for
what changes on its page whether or not it is read, which is the lasting cost (about 0.3 to 0.9 %
of a core with a message every 2 s, behind another window or switched off again; about nothing on
a quiet page), and its memory grew by 5 to 11 MB. In front and read, a busy chat costs it 1.4 to
3.8 % more. A read takes the visible part, about 160 elements of the chat page, in about 95 calls
and 45 to 70 ms; reads come once every 10 s on a quiet page, and once a new message settled
(about one a message) in a busy chat; none while it scrolls, none while its window is behind
another or the switch is off. Companions' own app pays about 0.2 to 0.5 % of a core more on a
quiet page and about 1 % with a message every 2 s. A real app's page is bigger than the test
chat: a read is cut short at 300 elements, and the app's cost may be larger.

**A page with a very long list** (Windows). "Which of its rows are on screen" is one call in which the browser looks at every row,
and nobody can cut it short: with 20,000 rows it took a fifth of a second alone, and up to 0.8 seconds with what the rows hold.
So what is more than 100 pixels high is first asked for its ends and, when they lie more than ten views apart, for a few of its first
(`system/long.rs`): how far those go says about how many there are. From a thousand on only the row at a point is asked for, and
from there one after the other to both sides, some thirty short calls however long the list is. It takes them to be in order:
where they aren't, it finds less, never something wrong, and what it couldn't look into is kept free. What a page's parts hold is
remembered from one read to the next, so the first one asks more: some 190 calls for a busy page and 130 later, where it was 115
(counted on 46 recorded pages, the one in the middle; not measured). A read that its time cuts short is followed by another soon,
twice in a row at most (`Cut`).
Links and buttons alone are read with their words. Whatever is shorter than 100 pixels and
holds a great many all the same costs one long call, once; one that takes more than a second (some 100,000 entries) Windows gives up,
and then it isn't remembered: each read of the page tries it again. A read waits for the call it is
in: where the windows are is followed meanwhile (another thread), the taskbar and the desktop's icons are looked at after it.

**On a Mac** the same comes through the Accessibility API (`system/macos/apps/`), which needs
the Accessibility permission (System Settings > Privacy & Security > Accessibility). Without it
nothing is read; granted while the app runs, the reading starts within a second, and revoked, it
stops and everything found is forgotten. It reads roles, subroles, frames, character ranges and
where lines are drawn: never values, titles, names, descriptions, selected text, the text
itself or addresses, and nothing of password fields. There is one exception, which the person allows apart from this:
which files the icons on the desktop stand for (The pictures on the desktop, below). Only windows that are on screen are
read (the window list decides: Accessibility also lists windows in Stage Manager's other stages
and other Spaces), the foreground one first. A window in front, or one behind it that shows at least a third, is read
whole: at most 1,500 elements, 30 ms at a time, 150 ms in all; until a read is done the last one counts. When one stops early and has
found less than the last (the app was busy), that one counts a second longer, but never one from before the window changed its size: its
places lay where nothing may be now. After a change of size a window is read as soon as its frame holds still for two looks, and nothing tells
whether the app has laid out all that is in it by then. So it is read again 0.3 s later, its page as well, and once more when the two reads
differ (three at most; `Refit` in `macos/apps/mod.rs`), and nobody comes down on a place in it before two reads in a row have found it. Whoever is
on one that is still there stays, and a person can put somebody there. Known limit: a place that two reads 0.3 s apart both find where it was
a moment earlier counts until the next read.
`live_places_through_a_zoom` zooms a small window like an app's settings (`tests/live/zooming.swift`), also while its app is busy, prints what
is told of it all the way, and fails when somebody could have come down on a place that isn't there in the end, or nobody can come down
anywhere in it by then; it runs on a Mac of GitHub's only:
`gh workflow run soak.yml --ref <a branch with it> -f kind=tests -f system=macos -f rust=live_places_through_a_zoom -f commit=<40 digits>`. Of the others only
the fields are looked for. A window whose frame Accessibility tells differently from the window list (it moves, or it is
a thumbnail of Stage Manager's) has no places until both agree.

- **The pictures on the desktop** (`pictures.rs`, `address.rs`, `head.rs`, `desktop_folder.rs`), once the person allowed the app the files there, and
  only while Finder shows previews and the switch for icons and widgets is on. With each look at the desktop (every 10 s at most) Finder is asked for the address of the file that
  an icon stands for, of up to 200 icons on a screen. It has the numbers of the disk and of the file in it and no name (seen on macOS
  26); a stack has none. Folders and disks are told by the address alone and passed over, and so is every file on another disk than the
  desktop folder's: no other disk is asked for anything. Of the rest that one disk says the path, and only a PNG or JPEG right in the
  desktop folder is looked at. Address and path serve for this look and are forgotten then: they are never kept, written to a log or the
  settings, or given to a page. Of the pictures the app looks at the kind of file, its number and
  its times. A link isn't followed, and a file whose bytes are only in iCloud stays there: it isn't opened, and the thread has macOS
  refuse whatever would fetch one (`setiopolicy_np`). A file that is new or has changed is opened once, and its head is read: 16 KB, or
  up to 256 KB where the size comes later. From that the app takes width, height and which way up, with a small reader of its own
  (`head.rs`) and not with macOS's: anybody can have made a file that lies on a desktop, and here nobody clicked on it. Kept in
  memory are the proportions, and the file's number and times. The picture itself is neither decoded nor shown, and nothing leaves the
  Mac. All of it is on a thread that nobody waits for: until it knows something, or when a disk doesn't answer, an icon has the place
  it always had.
- **Web pages** (`page.rs`). The walk through a window never steps into a web area (a page). WebKit's pages are read
  apart from it, for the window in front: one call finds the elements on screen, one more for each tells what it is, where
  it is and what holds it, at most 900 elements or 200 ms, at most once a second. Of a page with more on screen the first 840 and
  the last 60 are read: a bar along the bottom often comes last. A page that told nothing yet is asked
  again after 1, 2 and 4 seconds. WebKit doesn't say when a page scrolls, so three of its elements, from its beginning,
  middle and end, are looked at every quarter of a second while a companion is on the page or the page moves, else once
  a second; the places go while it moves, and after a single jump it is read again as soon as it holds still. When it
  doesn't answer such a look, its places go at once.
  A page too large to be searched within a quarter of a second isn't asked again for 5 seconds, then longer each time,
  up to two minutes; one that takes long to read is read at most every ten times as long.
- **Chromium's pages** (Chrome, Edge, web apps they installed, and apps made with Electron, CEF or Qt, told by the helper
  app for pages in their bundle, however deep it lies; an app with too many folders to look through counts as one) are
  read like WebKit's; of a window whose app has them switched off only the fields are read. Chromium tells nothing of its pages
  before somebody asks its application element for its role. While an app's switch is on, and only then, the reading asks
  that (`Looker::ask`): when its window in front was read and has no page in it, while a companion is on screen. Nothing
  is ever set in an app (`AXEnhancedUserInterface`, `AXManualAccessibility`), and no other call can ask an application
  element for its role in passing (`ax::Application` has all that one is ever asked). An app is asked once, and again
  only when the window in front has no page any more or it was started again; one that never tells of a page is asked
  after 5, 10 and 20 seconds more, then left until its window changes. Gecko's pages (Firefox) are never read, and have
  no switch.
- **Another tab in front** (`system/tab.rs`, `macos/apps/tab.rs`). The browser may go on answering for the page of a tab that is behind, with the frames it had, so
  the page itself isn't what is asked. The window in front says when its title changes, as it does with the tab (`Observer::of_window`,
  registered on that window alone, while its page is read). It says only that, and nobody asks which title it is. Then the elements that
  led to the page are asked from the window down whether each still holds the next one, a call for each. If one doesn't, the
  places in the page's frame go at once, also those on what the browser itself lays over the page (a bubble with a link's
  address, say), and the toolbar's stay. Whoever is on one that goes falls or goes on as when a window closes, and the page
  behind is asked nothing more. The window is looked at for the page that is there now 1.5 s after the last title, or 4 s after it was
  noticed when the title doesn't rest that long, so ten tabs in ten seconds take two looks. A title that changes all the time (a clock, a
  count of messages) costs that question six times at once and then every 2 seconds, on battery every 4 and with the energy saver every
  6, and no look as long as the page is the same. In a window that comes in front it is asked once, for what changed before. Known
  limits: between two tabs with the same title nothing is said, so the places of the one behind stay until the window's regular look
  (6 s, on battery 12, with the energy saver 18); and with the six questions used up a tab is noticed that much later.
  `live_another_tab_in_front` switches between two tabs of our own in Chrome and in Safari with the keyboard, on the mains and on
  battery. It prints which places are told before and every tenth of a second after, what the page behind answers meanwhile and what the
  browser says by itself, and fails when places are told a second after the switch. Then it prints the finder's calls in 10 s with a page
  that is still, ten switches in ten seconds, and a page whose title changes every second, and how long that one had no places at first. It presses
  keys, so it runs on a Mac of GitHub's only:
  `gh workflow run soak.yml --ref <a branch with it> -f kind=tests -f system=macos -f rust=live_another_tab_in_front -f commit=<40 digits>`.
  **On Windows** (`Looker::follow_tab` in `windows_apps/mod.rs`) it goes the same way with the same limits. The window's title is heard as
  a WinEvent (`EVENT_OBJECT_NAMECHANGE` of the window itself, from its process alone, while it is in front and its page is read). The question is two
  calls: which document the window's tree leads to, and whether that is the one that was read, by its runtime id. While a window is
  left alone because it was slow nobody asks: its page's places go with the title. Between two tabs with the same title those of the one behind
  stay until the page's regular read (10 s, on battery 20, with the energy saver 30), and longer if the browser then still says that it is on
  screen. The live test has the same name there (the command without `-f system=macos`): Chrome and Edge, each with a profile of its own, whichever
  is installed. It also prints which WinEvents come in the seconds after a switch and, in one more switch, UI Automation's own events. (Seen there: the places gone
  after 0.14 to 0.17 s in both, on mains and on battery; the title changes when the window's tree has the new page already.)
- **Known limits.** With "The Dock's icons" off, a Dock that hides by itself isn't followed. A tall picture that is cropped can leave somebody on
  an edge until the next look. Windows hands over an app's whole tree of elements in one call, so a very large one takes a moment. Text that
  runs from right to left gives fewer places.
- **What Chromium tells** (seen with a hidden Chrome for Testing 159, whose own page about accessibility says what is
  on, and a hidden Electron 45). Reading its window switches nothing on. Asked, it tells of its pages within a second
  (two with its `SonomaAccessibilityActivationRefinements` on), and a page is read like WebKit's: the made-up player,
  chat, shop and article take 35 to 184 calls and 4 to 17 ms. **Switched off, the reading ends at once, but Chromium
  goes on telling**, and pays for it, until it quits: nothing from outside ends that, and only tabs out of sight for
  five minutes stop by themselves, all but the last five. The cost for Chromium: 10 to 15 MB
  for a page with a list of 300 rows, 40 to 100 MB and 1 to 3 % of a core for one with 4,000; with five such tabs that
  were all in front once, 30 MB and about 330 MB.
- **What reading a page adds** (a hidden Chrome for Testing 159 with one made-up page in front, a list with a search field
  and a player's bar; the finder reading it with its pages on and off at the same time, 12 s for each part, two rounds, on
  a Mac in use; Chrome's processes together, memory against what each had at its start, processor time in % of one core):

  | Elements on the page | memory | quiet: off / on | something changes twice a second: off / on | scrolling: off / on | one read |
  |---|---|---|---|---|---|
  | 300 | nothing that shows | 0.2 to 0.3 / 0.3 to 0.7 | 1.4 to 1.6 / 2.1 to 2.3 | 1.7 / 1.9 to 2.0 | 10 to 35 ms |
  | 3,000 | 6 to 14 MB | 0.2 / 0.4 to 0.6 | 1.5 to 3.1 / 2.3 to 3.7 | 2.3 to 4.1 / 2.5 to 4.4 | 12 to 58 ms, once 191 |
  | 20,000 | 19 to 55 MB | 0.3 / 0.7 | 2.7 to 3.8 / 4.9 to 6.1 | 4.2 to 5.0 / 4.3 to 5.7 | 15 to 40 ms |

  The first places in the page came 1.1 to 1.2 s after the finder first saw the window, however long the page.
- **What sitting in a page costs** (`tests/lines/costs.mjs`: a made-up page of 25 pictures, 96 elements, in Chrome on a Mac of
  GitHub's, an unoptimized build, companions of size 3, one run of 60 s for each; the same page still, and changing twice a second).
  Calls into Chrome a second, and the milliseconds a second the finder waited in them:

  | Companions on its lines | mains: still / changing | battery: still / changing |
  |---|---|---|
  | 1 | 36 calls, 14 ms / 40 calls, 16 ms | 19 calls, 6 ms / 23 calls, 10 ms |
  | 4 | 38 calls, 19 ms / 40 calls, 16 ms | 23 calls, 11 ms / 23 calls, 10 ms |
  | 8 | 39 calls, 14 ms / 40 calls, 15 ms | 23 calls, 11 ms / 24 calls, 11 ms |

  The page is read 6 times a minute, on battery 3 times, changing or not. Chrome's answering is in these milliseconds. What the finder
  works out between the calls isn't, nor what Chrome spends on telling of a page that changes (the table above).
- **Not read** either: terminals (Warp has no geometry for its lines, Terminal's rows are as wide
  as the window), what the rows of lists and tables hold (they are only kept free), a Finder window's icons, and apps
  switched off. Finder's search is a round button until it is clicked, so its windows have no box to stand on.
- **When.** As on Windows: the foreground window first, less often on battery, nothing at all
  while nobody is on screen or everything is paused, and an app that doesn't answer within a
  quarter of a second is left alone for a while; there are no places in its page's frame as long, since nobody sees it scroll or go. Apps whose text is read say when it changes
  (typing, scrolling), and it is read again within 100 ms; otherwise the foreground window's text
  gets a glance (two calls) every quarter of a second. The frame of a Dock that hides itself is looked at every 50 ms while the
  pointer is near its side of a screen (as deep as the Dock, and 40 points more) and until it is away again, also on battery, and first
  in each pass; else once a second, for what brings it out without the pointer (at once when it says it shows or hides), and so is any Dock
  that hasn't stood still for three seconds. The pointer's place
  is asked by the watcher, which looks at the input 20 times a second anyway, and only while there is such a Dock. In the 0.7 s after the pointer
  came closer or went away, and while the Dock slides, what takes long waits: pages, windows and the desktop's icons (`Pace` in `dock.rs`), and then not again for as long.
  Whether the desktop's icons show, the window list tells on each display with every look at the windows:
  Finder's window for them is there, and not Stage Manager's over it (seen on macOS 26; on a macOS where that window
  never shows up, icons that Stage Manager's setting hides count as hidden all the time). The settings are read
  every two seconds, while the list has icons that may show. The icons themselves are read the moment they come into view
  and every 10 s while they show; when they are hidden, they are gone with the same look.
- **What it costs** (a recent MacBook, release build, six companions
  held still, a TextEdit document in front): about 0.1 % of a core for the app (4.3 % with
  the reading, 4.2 % without: within the noise; the overlays' drawing is the rest), no memory that
  shows, and no calls at all while nobody is on screen. 110 to 140 calls in 10 s with that document in front
  (20 to 30 ms of waiting on apps), 15 to 25 with only a full-screen terminal (the Dock's frame
  once a second with the pointer away from it, the window now and then); a window's first look takes 15 to 50 ms while the
  connection to its app is made. Asking for the pointer takes about 10 µs and a look at the Dock's frame 35, 20 times a second at
  most. The apps read pay little: TextEdit 0.2 to 0.4 % of a core (0
  without), Safari, and Chrome with its pages off, nothing that shows (their memory stays the same too), the Dock and
  Finder nothing that shows. A scrolled or typed text's seats come within about a tenth of a
  second.

## The installer and updates

`npm run build -- --no-sign` makes the installer,
`src-tauri/target/release/bundle/nsis/Companions_<version>_x64-setup.exe` (about 2.3 MB; under
`CARGO_TARGET_DIR` if that is set). Without `--no-sign` the build also makes its updater signature
(`.sig`) and needs a private key for it in the environment. Never give it the real one: a build runs the
code of every crate and package, which could read it (Releasing, below, says how a release is
signed). To try updates on your own computer, make a key and build with its public half:

```sh
npx tauri signer generate -w <a new file>
TAURI_SIGNING_PRIVATE_KEY=<that file> TAURI_SIGNING_PRIVATE_KEY_PASSWORD=<its password> \
  npm run build -- --config '{"plugins":{"updater":{"pubkey":"<the contents of the new .pub file>"}}}'
```

On macOS, `npm run build -- --target universal-apple-darwin` makes one app for Apple silicon and
Intel (once: `rustup target add aarch64-apple-darwin x86_64-apple-darwin`), in
`src-tauri/target/universal-apple-darwin/release/bundle/`: `macos/Companions.app` (11 MB), its
update `macos/Companions.app.tar.gz` (6 MB) with the `.sig`, and the disk image
`dmg/Companions_<version>_universal.dmg` (6 MB: the app and a link to Applications, side by side).
About 2 minutes from nothing on a recent MacBook, 1 minute after a change; Finder opens the disk
image for a moment to arrange its window. Without a key for the update, `--no-sign` skips both signatures, the
updater's and the code signature; `--config '{"bundle":{"createUpdaterArtifacts":false}}'`
instead leaves out only the update and its `.sig`. The code signature depends on what the build
finds:

- **Nothing** (the default: `signingIdentity` `"-"` in `tauri.macos.conf.json`): signed ad hoc,
  with the hardened runtime. Fine on the Mac that built it. Downloaded on another Mac, macOS
  refuses to open it until it is allowed once in System Settings > Privacy & Security (Open
  Anyway).
- **A Developer ID in the Keychain:** `APPLE_SIGNING_IDENTITY="Developer ID Application: <name>
  (<team ID>)"` (`security find-identity -v -p codesigning` lists it). With notarization
  credentials as well (Tauri's `APPLE_API_ISSUER`, `APPLE_API_KEY` and `APPLE_API_KEY_PATH`), Tauri
  notarizes the app and staples the ticket to it.
- **The release workflow** (Releasing, below) builds with `--no-sign`. `scripts/release-mac.mjs`
  signs the finished app in another job, with the certificate in a keychain of its own, has it
  notarized with an App Store Connect API key, and makes the update and the disk image from it.

No entitlements: the pages' JavaScript runs in WebKit's own processes, so the hardened runtime
needs no exception for it, and the app uses nothing else the runtime guards (camera, microphone,
location, Apple events to other apps).

- **Installing.** Tauri's NSIS installer, for the current user: no administrator rights, the app
  in `%LOCALAPPDATA%\Companions`, a Start menu entry (a desktop shortcut too, unless its box on
  the last page is unticked), and the last page starts the app. WebView2 comes with Windows 11;
  where it is missing, the installer downloads it. Over a running copy, the copy is closed first
  without asking (Restart Manager, as at sign-out, so it saves its settings:
  `src-tauri/windows/hooks.nsh`). Over an older version, the wizard offers to uninstall that
  first (Tauri's default; updates skip it); that uninstall also switches Start with Windows off. It is in
  Windows' language without asking (Languages, above), an update's progress bar too, and the uninstaller is in
  the language of the last installation or update.
- **Uninstalling** (Settings > Apps) closes the app and removes it, its shortcuts and Start with
  Windows (the Run value and Task Manager's StartupApproved entry). Settings stay unless "Delete
  the application data" is ticked (Tauri's choice).
- **Installing on macOS.** Open the disk image, drag Companions onto Applications and open it from
  there (Launchpad, Spotlight). The companions appear a few seconds later; Bit in the menu bar
  has the settings. Opened straight from the disk image (or from Downloads, the Desktop), it
  asks once "Move Companions to your Applications folder?" (`macos/moving.rs`): Move to
  Applications copies it into `/Applications` (`~/Applications` where `/Applications` can't be
  written), quits and starts the copy there; "Moving to Applications" below says what happens to
  what was there. Not Now keeps it where it is, and it doesn't ask again
  (`desktop.moveAsked`); it is still Companions (the same settings), it just can't update itself
  on the disk image or while Gatekeeper runs it translocated (a quarantined app started where it
  was downloaded runs from a hidden read-only copy). To uninstall, quit it from the menu bar and
  move it to the Bin; the settings stay in
  `~/Library/Application Support/io.github.ares-empire.companions`.
- **Moving to Applications** never leaves less than there was (`macos/installing.rs`). The copy is
  made in a hidden folder beside its place (`.Companions-moving-<user id>`) and checked: every file
  is there, it is this app in this version, and `codesign --verify` accepts its signature (a build
  made with `--no-sign` has none for the whole app, so it can't be moved this way). Then it gets to
  its place in one step, as `Companions.app`. When something fails, everything is as it was,
  the person is told, and the app goes on running where it is. The message has a reason where a person can do
  something about it (this account may not write there, the disk is full, the copy is gone with its disk image);
  the system's own words for it are in the log only. What is in Applications already:
  - an older Companions is swapped with the copy and then goes to the Bin;
  - the same version stays, and that one starts;
  - a newer one stays, the person is told, and that one starts;
  - another app of that name, something that can't be read, or an older Companions that is open (also
    in another account) is left alone, and the person is told.

  The original goes to the Bin once the new copy has run for at least three seconds and the
  current page on each monitor with companions has reported drawing one. An empty desktop
  needs no frame. Until then `moving.json` stays beside the settings. On a disk image the
  original stays and the helper ejects the image only after the same confirmation, if nothing
  else has it open. If the note is still there after a minute, the helper tries to reopen
  the original, which explains that the move failed (`macos/handover.rs`).
- **Licenses.** `LICENSES.txt` has the code's license, the characters' owners and credits, the
  license texts some characters come with (`tools/licenses.mjs`), and, in a build of the app, the
  Rust crates compiled into it with theirs (`scripts/crate-licenses.mjs`; about 350 kB in all). It is
  a file of its own in the installed app, `LICENSES.txt` in the install folder on Windows and in
  `Companions.app/Contents/Resources` on macOS (`bundle.resources` in `tauri.conf.json`), and the
  settings window shows the same text from the app's own pages, so the page needs no permission to
  open files. Which crates those are comes from `Cargo.lock` at every build, one list for Windows and
  macOS. Their texts come from their packages, also those further inside, for code of others that a
  crate brings along (not from its tests, benches, examples and fuzzing). A crate that is published
  without its license text stops the build, until its text is in `src-tauri/licenses/`. Rust's standard
  library has its license there too (`rust.txt`), and in `rust/` one file for each piece of code of
  others in it; `npm test` fails when the toolchain's standard library has a crate without one.
- **Updates** (`updater.rs`, `tauri-plugin-updater`). A minute after start and then every four
  hours the app reads `latest.json` from the repository's latest release, downloads a newer
  version in the background and checks its signature against the public key in
  `tauri.conf.json`: an installer that isn't signed with the release key, or was signed for
  another version, is refused. It installs at a quiet moment (nobody has used the computer for
  five minutes, nothing is full screen unless "Also in full screen" keeps the companions
  there, the settings window is closed, nobody has hidden everyone, not locked), at Quit (the app
  then stays closed), or from the tray's "Install update", shown while one waits.
  At a quiet moment the update waits while settings can't be saved, a change is pending (including
  a failed save due for another try), or a companion, draft or exported file is being written. The app checks again every
  ten seconds. At Quit it skips the install if a save is still outstanding after the usual wait.
  Choosing "Install update" by hand can go ahead after that wait even if a save failed.
  The Windows installer runs in passive mode (a progress bar, no questions) and starts the app
  again except at Quit. Start with Windows is kept, and the next start removes the downloaded
  installer from the temporary folder. Background failures (offline, nothing published, a 404) go to the
  log (`COMPANIONS_DEBUG=log`, below) and are tried again an hour later. On macOS an install chosen
  from the menu also shows an alert if it fails. Only an installed copy updates
  itself, so a build started from the target folder never replaces itself with a release. The
  pages have no updater permissions.
- **"Check for updates automatically"** (a switch under the version in the settings, on until somebody switches it off; `desktop.updatesByItself`,
  `updater/turns.rs`). Off, the app asks nobody by itself from that moment on: not in its turn, not whether an update that waits
  is still offered, not at Quit, and not before a start that needs a repair (below).
  - If the app is just asking for `latest.json` when it is switched off, the answer still comes, but nothing is downloaded.
    A download that has begun is finished and not begun again.
  - What is downloaded by then still installs by itself in the five minutes in which the answer counts. After that it
    waits for "Install update" in the tray, which asks whether it is still offered, as always. When the app quits it is gone.
  - On again, the app looks after 20 seconds and then every four hours.
  - "Check for updates" works as before. If it finds a newer version while the switch is off, also when somebody switched it off
    while that look was under way, the app downloads the version at once (after an hour again if that fails) and installs it as it
    does otherwise: at a quiet moment, at Quit or from the tray, and right before that it asks whether it is still offered. Nobody
    is asked in between. It ends with one try to install it, when nothing newer is offered any more, or when the switch is used.
  - When the settings file can't be used (damaged, of a higher `version`, or held by another program), this switch is on, as every
    setting is at its default then. A start that needs a repair reads the file the same way (`saved` in `settings.rs`).
  - Known limit: a request that begins in the same moment in which it is switched off still goes out.
  - Known limit: switched on again during a download, the app looks once that has ended.
- **Windows installation folder and version.** Only `companions.exe` in the folder registered by the
  installer for the current user can update itself. The app checks at startup, before downloading
  and immediately before installation. If the registration goes missing or points elsewhere, nothing is
  downloaded, and a waiting update is discarded. Copying the whole folder, including `uninstall.exe`, doesn't give
  the copy permission to update the original.
  With [`bundle.windows.allowDowngrades`](https://v2.tauri.app/reference/config/#allowdowngrades)
  set to `false`, the NSIS installer refuses to overwrite a newer registered version in update,
  passive or silent mode. Open an older installer built with this setting by hand and it offers
  to uninstall the newer version first. Only after removal can the older version be installed.
  The setting belongs to each installer and can't change an installer already distributed.
- **A release that needs a newer system** than the computer has isn't one for it (`updater/needs.rs`): it is neither
  downloaded nor offered, and the settings say that there is one, but that it needs a newer system. `latest.json` names the oldest macOS and
  Windows (`minimum_system`), which `scripts/latest-json.mjs` reads from `minimumSystemVersion` in
  `tauri.macos.conf.json` and from the installer's own check in `windows/hooks.nsh`. If it names none, or something that
  isn't a version, the update goes on. On a Mac the unpacked bundle's `LSMinimumSystemVersion` is compared once more
  before anything is moved: a newer one, or one that can't be read, is refused, the app stays as it is, and this
  update isn't tried again until the app starts anew. On Windows the installer refuses by itself, but only after the app
  has closed for it, and doesn't open it again.
- **Asking for a newer version** (`check_for_updates`, the settings window's alone, `Updates::check`). It asks `latest.json` and
  answers with one word. `newest` means there is no newer offer or this copy already refused it for good.
  `newer` means an update is offered. `system` means the release needs a newer system. `computer` means
  it has no file for this kind of computer. `unknown` means there was no usable answer within 20 seconds
  or a newer version cannot replace this copy because it isn't installed. The check starts no download.
  If the feed withdraws the offer, names an incompatible release or changes the version or signature,
  the app discards the old download, even if it is still coming in or you quit immediately. A failed
  check leaves it alone. Settings shares one
  answer for ten seconds unless a later check supersedes it. When checks overlap, the last
  question with a definite answer counts, even if an earlier answer arrives later. If a
  Settings check is still in progress at Quit, the app exits without installing.
- **Only what is offered now is installed** (`updates.rs`). A download can wait for its quiet moment
  for days, and the app goes on looking every four hours meanwhile (unless that is switched off). Before any install, an update
  that `latest.json` named more than five minutes ago is looked up there once more: still the same
  one is installed; a newer one is downloaded and installed instead; if nothing newer than the app is
  offered any more, the download is dropped. So a release that was taken back isn't installed later.
  Without an answer (offline) nothing is installed and the update goes on waiting. Quit asks for two
  seconds at most and downloads nothing: unless the answer is "still the same one", the app just
  quits, and the next start finds the update again.
- **A version that doesn't start properly** can still be repaired by the next release (`starts.rs`).
  A start is a good one once the app has run for ten minutes and doesn't hang, or was quit in an orderly way; every other
  one (a crash, a killed app, a power cut) counts once, in `starts.json` beside the settings, which
  is there only while there is something to count. After two in a row, the next start looks for an
  update before anything else (20 seconds at most, and two minutes for a download), installs a newer
  version at once and starts again as that one; without one it starts as usual. Nothing can be seen of
  the app meanwhile: when somebody ends it then, the next start is a usual one. It doesn't look while "Check for updates automatically" is
  off, and this can't help when
  the app ends before it gets that far (the program doesn't load, or a plugin fails), when looking for
  updates is itself what is broken, when there is no newer version or no connection, or when the
  update needs an administrator's password. Then the app has to be installed again by hand; settings
  and own companions stay.
- **Updates on macOS** come the same way, from the same `latest.json` (both Mac keys,
  `darwin-aarch64` and `darwin-x86_64`, name the one universal `.app.tar.gz`). The updater keeps
  the running bundle's folder open from startup. After signature verification, the app unpacks
  the archive into a private folder on the same volume and waits until all of it is on the disk, so that
  a power cut right after the exchange can't leave an app with empty files. Immediately before exchanging the bundles
  it checks the original path's device, inode, bundle identifier and version again. If the running
  copy moved, another copy took its place or its version changed, nothing installs. An authorized
  exchange repeats the checks after the password prompt. The previous bundle is checked before
  removal. The folder of an update that was cut off is removed once it is a day old: at the next start, or
  with the next update when the app is on another volume than the temporary folder. At the quiet moment or from
  the menu's "Install update" the app then starts
  the new one, at Quit it stays closed (the menu's Quit Companions, Cmd+Q while the settings window
  is in front, logging out). An app the person can't replace (put into `/Applications` by another
  account) needs an administrator's password. Such an update never installs on its own and not at Quit:
  it waits for the menu's "Install update", which asks for the password, and goes on waiting when it
  isn't given.

Known limits of installing and updating:
- After an update that was approved with an administrator's password, the app belongs to the account
  that installed it. On a Mac that several people use, that account can then change the app the others
  open.
- A Windows installer interrupted while it writes the executable can require reinstalling.
  Settings and own companions are in another folder and stay.
- A Mac update requires the filesystem to exchange the two bundles in one operation. If that
  operation fails, the current bundle stays at its installed path. This applies with administrator
  authorization too.
- If the copy in Applications hangs while it starts for the first time after a move, instead of ending, the
  original can't open beside it: end the one that hangs, and open the original again.
- A copy in Applications that is damaged but has the same version isn't replaced by a move: delete it first.
- An update that installs on its own looks whether the companions are hidden before it begins, not once more while it does.
  Hidden in that very moment, they are back when the app has started again.
- Whoever hides everyone in the settings and clicks the same in the tray before its menu has the new words (an instant)
  gets the opposite: the click counts for what is so by then.
- Everybody who asks for a newer version at the same time waits on a thread of their own. The settings have one button for
  it, which asks once; a broken page that asked hundreds of times could hold up saving for the 20 seconds an answer may take.
- A download has no size limit, only a time limit. What isn't signed with the release key is never
  installed, however big it is.
- Moving to Applications can't tell that an older Companions there is opened in the very moment it is
  swapped. That one goes on running from the Bin until it is quit.

### If Windows installation is interrupted

The table follows the [Tauri 2.12.4 NSIS template](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.12.4/crates/tauri-bundler/src/bundle/windows/nsis/installer.nsi)
and `src-tauri/windows/hooks.nsh` for installation over an existing copy. A power cut can also
lose recent writes that Windows has not flushed.

| Where the installer stops | What the next start has |
| --- | --- |
| Before copying the app, including while provisioning WebView2 or while the pre-install hook closes Companions | The old executable, resources, uninstaller, registration and shortcuts. WebView2 provisioning, if needed, may be unfinished. |
| During the executable write | The live executable path can hold an empty or partial new file. The old shortcuts still target that path. The old uninstaller and registration still exist. |
| After the executable, during resource writes | The new executable and potentially mixed or partial resources. The current installer's only external app resource is `LICENSES.txt`. |
| During the uninstaller write | The app files have been copied. The uninstaller can be partial. Registration and shortcuts still describe the previous install. |
| During registry writes and shortcut creation | The new app and uninstaller have been copied. The registry and shortcut changes can be incomplete. Existing shortcuts that still point at the executable can open it. |
| In the post-install hook or before the installer relaunches the app | The new files and shortcuts are in place. The saved installer language or the automatic relaunch can be missed. |

An updater install skips uninstalling first. A manual upgrade that selects uninstall first can
stop sooner. The pre-uninstall hook closes the app while its files and shortcuts are intact.
The uninstaller removes the old executable, then resources and the uninstaller, then shortcuts
and registration. A cut after the executable is removed leaves any surviving shortcuts pointing
at a missing file until installation reaches the new executable write.

The [documented hooks](https://v2.tauri.app/reference/config/#installerhooks) bracket the template's
live write. A free-space check catches an already full volume, but space can run out later and
power can be lost at any point. A backup copy costs another executable's worth of space and still
requires manual recovery because the existing shortcuts open the live path. Retargeting shortcuts
around the write leaves other entry points, such as pinned shortcuts and Start with Windows,
uncovered. Recovery through those entry points needs a stable launcher or a custom installer
that stages and flushes the app, replaces it without an absent path, and keeps the previous copy
until startup is confirmed. Either requires migration and interruption tests for both update and
manual upgrade. The installer uses the template's existing hooks and writes.

## Releasing

Whoever has the updater's private key can update every installed copy, and nobody can take it back.
So the release workflow (`.github/workflows/release-desktop.yml`, **Release desktop app**) builds
without any secret, and signs in other jobs that run none of the app's code. The first release needs the
settings below; then each one goes like this:

1. **Try it.** Run a trial of the commit (below) when the app's build or the workflow has changed.
2. **The version.** `npm run set-version -- 0.2.0` writes it into `package.json`,
   `package-lock.json`, `src-tauri/tauri.conf.json`, `Cargo.toml` and `Cargo.lock` (`npm test`
   fails if they disagree). Commit, and get it onto `main`. A version with a hyphen (`0.2.0-rc.1`)
   becomes a prerelease: installed copies don't update to it.
3. **Test.** Run all tests on that commit by hand (Actions > Test > Run workflow, on `main`) and wait until they have passed:
   without that the release stops at once. (A push tests only what it changed, and plays the app's tests in Node on Linux
   alone; by hand they play on Windows and macOS, too.)
4. **Start.** Tag that commit `v0.2.0` and push the tag. Or start it by hand on `main` (Actions >
   Release desktop app > Run workflow, "trial" not ticked); publishing then makes the tag.
5. **Approve.** When Windows and macOS are built and the Mac app is signed, the run waits: Review
   deployments > `release` > Approve and deploy. Look first whether it is the run you started, on
   the commit you meant. This is the only moment the updater's key is used. (Other runs wait until
   this one is done, or its approval refused.)
6. **Try the draft.** The run makes a draft release with six files: the Windows installer, the macOS
   disk image, the `.app.tar.gz` Macs update from, the signatures (`.sig`) of the installer and of that
   one, and `latest.json`. It has checked them as an installed copy will. Install the first two.
7. **Publish** the draft (Releases > the draft > Edit > Publish release). Installed copies install it
   within a few hours, at their next quiet moment. A published release is never changed: what is wrong
   with it is put right by the next version.

What the jobs do, one after the other:

- **check** stops a run whose tag isn't the app's version, whose commit isn't on `main`, whose version
  has a tag on another commit or a published release, for which not all tests have passed, or a secret or an environment
  that isn't kept as below (`scripts/release-check.mjs`). **drafts** stops it when there is a draft of the version.
- **build** runs `npm run test:build` (what the build itself needs, and the native tests on that system) and builds on
  Windows and macOS, unsigned. `scripts/release-build.mjs`
  extracts `companions.exe` with 7-Zip and compares it with the build, allowing only
  [Tauri's NSIS marker change](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.12.4/crates/tauri-bundler/src/bundle.rs#L35-L90).
  It checks the Windows product versions and compares both Mac slices with their separate builds.
  Each executable must contain the release version used by the app, the updater key and the feed address.
- **mac** signs the Mac app and has Apple notarize it, then makes the update and the disk image from
  it (`scripts/release-mac.mjs`, environment `release-apple`). Before signing it checks the bundle
  metadata and the build's executable hash. Both packages must contain the same signed executable and plist.
- **publish** signs both updates (`scripts/release-sign.mjs`; the environment `release`), checks them
  with the public key inside the app and writes `latest.json` (`scripts/latest-json.mjs`), makes the
  draft and checks what comes back from GitHub (`scripts/release-draft.mjs`).
  Signing and manifest checks require the package hashes from **build** and **mac**, passed separately
  from the files as `WINDOWS_SHA256` and `MAC_SHA256`.

**The settings**, once, in the public repository. They are what keeps the keys safe: a workflow on any
branch can ask for an environment, and only the environment says no.

1. **Nothing at the top.** Settings > Secrets and variables > Actions: none of the seven secrets below is a
   repository secret, nor one of the organization. Every workflow on every branch could read it there.
2. **The environment `release`** (Settings > Environments > New environment):
   - Required reviewers: whoever may release. "Prevent self-review" stays off if that is one person.
   - "Allow administrators to bypass configured protection rules": off.
   - Deployment branches and tags > Selected branches and tags: the branch `main` and the tag `v*`,
     nothing else.
   - Environment secrets: `TAURI_SIGNING_PRIVATE_KEY` (the key file's contents) and
     `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. With the CLI the key stays off the screen:
     `gh secret set TAURI_SIGNING_PRIVATE_KEY --env release < <the key file>`.
3. **The environment `release-apple`:** the same branch and tag, no reviewers needed. Its secrets, all
   five once there is a Developer ID (below), none before. So whoever can merge into `main` can get at
   them with a workflow of their own: only people who may have the certificate. `APPLE_CERTIFICATE`,
   `APPLE_CERTIFICATE_PASSWORD`, `APPLE_API_ISSUER`, `APPLE_API_KEY` and `APPLE_API_PRIVATE_KEY`.
4. **The tags** (Settings > Rules > Rulesets > New tag ruleset): active, for `v*`, with Restrict
   creations, updates and deletions; only the maintainer's role may bypass it. A tag brings its own
   copy of the workflow, so whoever can push one can ask for the environments.
5. **`main`** takes changes only through pull requests with green tests (a branch ruleset), for the
   same reason.
6. **Immutable releases** (Settings > General > Releases > Enable release immutability): a published
   release's files and tag can't be exchanged.

GitHub makes an environment that doesn't exist by itself, empty and open to every branch, when a
workflow asks for it. So make both before the first run; **check** looks at them every time, and at 1. It
doesn't look at 4, 5 and 6.

**A trial** builds, signs and checks everything without a release and without the real key: Actions >
Release desktop app > Run workflow, any branch, "trial" ticked (or `gh workflow run
release-desktop.yml --ref <branch> -f trial=true`). It makes a key of its own, and an app of its own
too, CompanionsTrial, with settings of its own, which can be installed beside Companions and looks for
updates only on its own computer. It asks for no environment, so nobody has to approve it.
`scripts/release-trial.mjs` checks that the release scripts reject an update signed with another
key, changed after signing, signed for another version, or missing the Mac archive.
The installed updater runs on both native runners (`tests/live/update.mjs`). The loopback server
offers the earlier installed trial app the signed release with a wrong key, with a changed byte, with a
signature for an older version, as an older version, and as one that needs a newer system. The app must
leave its executable untouched in each case.
Then the same app installs the good release through startup repair and restarts. The server sees
the new version ask for the same release, and a logged check from the updated app reports that it
is current. The signed files are in `trial-release-<attempt>` and the native logs are in
`trial-updater-<runner>-<attempt>`, for three days. Apple's notarization and the GitHub draft
are exercised when releasing. In a trial **check** only warns about the environments.

**When a run stops halfway**, its red job says why. Nothing is public before you publish the draft.

- **Start again with "Re-run all jobs"**, never "Re-run failed jobs": that would put files of two
  attempts into one release, and stops itself for that reason.
- **A draft called "INCOMPLETE, delete: Companions v0.2.0"** is one whose files didn't all arrive, or
  didn't come back as they were sent. Delete it on its page, then re-run all jobs. The tag stays.
- **A draft of this version is in the way**, from an earlier run: nothing is added to it. Delete it, then
  re-run all jobs.
- **The draft can't be made**, "Not Found" or "Resource not accessible": probably a file in
  `.github/workflows/` has changed on `main` since the commit, and GitHub's token may not release that
  one any more. Release a newer commit.
- **The commit itself was wrong:** set a new version. A version's tag is never moved.
- **"signed with another key"**: `TAURI_SIGNING_PRIVATE_KEY` isn't the one that belongs to `pubkey`
  in `tauri.conf.json`. Put the right one in; never change `pubkey` to fit.

**To keep in mind:**

- **Keep a backup of the private key and its password**, outside the repository. Installed copies
  accept only updates signed with that key: if it is lost, they can never update again, and
  everyone has to download a new installer by hand.
- Installed copies read `releases/latest/download/latest.json`, which follows GitHub's *latest*
  release. Keep the desktop release the latest one: publish any other release (a website bundle,
  say) as a pre-release or with "Set as the latest release" unticked (`gh release create
  --latest=false`).
- **Without the Developer ID** the Mac app is signed ad hoc and not notarized: the workflow says so (a
  warning), and the draft's text tells people how to open it anyway (Privacy & Security > Open
  Anyway). With it, the app and the disk image are notarized and stapled, so macOS only asks once whether
  to open an app from the internet.
- The installer isn't code-signed yet, so Windows SmartScreen warns about it ("More info", "Run
  anyway"). Code signing (Windows, macOS) is separate from the updater's signature, which is always
  required.

**The Developer ID for macOS** needs a membership in the Apple Developer Program. Only the
account holder can make the certificate.

**Decide first whose name it shows.** The certificate's name and team ID are in every signed app
and disk image, for good: whoever has one can read them (`codesign -dvv`). For a person's membership that is the
person's legal name, for an organization's the organization's. Without a decision by the account
holder no certificate goes into the environment, and releases stay signed ad hoc. (The workflow's
log shows neither.)

On a Mac:

1. **The certificate.** Keychain Access > Certificate Assistant > Request a Certificate From a
   Certificate Authority: your email, the name "Companions Developer ID", "Saved to disk". That
   makes a private key in the login keychain and a `.certSigningRequest` file. Then on
   [developer.apple.com/account](https://developer.apple.com/account): Certificates, IDs &
   Profiles > Certificates > +, choose **Developer ID Application** (the G2 Sub-CA, as offered),
   upload the request, download the `.cer` and open it. Keychain Access now lists "Developer ID
   Application: <name> (<team ID>)" under My Certificates, with its key.
2. **The .p12.** In Keychain Access > My Certificates, select that certificate > File > Export
   Items, as `DeveloperID.p12`, with a new strong password. `base64 -i DeveloperID.p12 | pbcopy`
   copies the secret `APPLE_CERTIFICATE`; the password is `APPLE_CERTIFICATE_PASSWORD`. Keep the
   .p12 and its password with the updater key's backup, then delete other copies.
3. **The notarization key.** On [appstoreconnect.apple.com](https://appstoreconnect.apple.com):
   Users and Access > Integrations > App Store Connect API > Team Keys > + (the first time,
   request access), the name "Companions notarization", access **Developer**, Generate. Download
   `AuthKey_<key ID>.p8` (only possible once). The secrets: `APPLE_API_ISSUER` is the Issuer ID
   above the table, `APPLE_API_KEY` the key's Key ID, `APPLE_API_PRIVATE_KEY` the whole .p8 file
   (`pbcopy < AuthKey_<key ID>.p8`). It has to be a team key: individual keys can't notarize.
4. **The secrets.** All five into the environment `release-apple` (Settings > Environments), not into
   the repository's secrets, or `gh secret set APPLE_CERTIFICATE --env release-apple` and paste.
5. **Check** the next release's disk image: on another Mac, download it from the draft, open it and
   start Companions from Applications; no question appears. `spctl -a -vv -t open --context
   context:primary-signature Companions_<version>_universal.dmg` and `spctl -a -vv
   /Applications/Companions.app` both say `source=Notarized Developer ID`. Apple's very first
   notarization can take longer than usual; the job waits up to an hour for each of the two.

## Debug switches

Environment variables, all off by default:

- `COMPANIONS_DEBUG=log,freeze,awake,away,behind,ordinary-spaces,often,measure`: `log` prints pointer events, hit regions (by
  companion, a list of the parts that take clicks),
  click-through switches, worlds, moves between monitors, settings problems and every 10 s the
  frames drawn at each rate and why, as JSON lines, and gives each page a `window.__companions`
  handle for tests over the DevTools protocol; `freeze`
  keeps the companions in place; `awake` reports no idle time, so they never nap (tests without
  input), but not that somebody works; `away` reports an hour of idle time, so they nap as if nobody were there;
  `behind` is for tests on a computer in use: nothing comes to the front or takes the keyboard, the
  settings window opens behind all others (on macOS without an icon in the Dock), and the app asks no question (the companions
  still show); `ordinary-spaces` keeps the overlays out of a Space of their own (Also in full screen, above) in a build that has one;
  `often` says ten times a second where everyone is, for a check of something that takes less than a second;
  `measure`, with `log`, times every frame (`app/timing.js`): every 2 s a `{"kind":"timing"}` says when each
  frame began, the pace it was planned at and the power mode that was for, how many ms its parts took (moving, drawing,
  working out where companions can be clicked, telling the app that, the companions' scripts, deciding on the next one),
  the pace the weather asked for after it, what there is of the weather (`snow`: the
  flakes in the air, the heaps that show, and how many pictures of heaps were drawn since it began; null without any), and
  when each world and each move of the pointer reached the page, and
  `{"kind":"everyone"}` comes once all of the start have been drawn. What is said as often as a frame comes is then
  left out (hit regions, where someone on their way is, single moves of the pointer), as with everyone on the screen
  that would cost more than what is measured. Without the switch nothing is timed.
  With `log` each page also says once a minute what it keeps to draw with (`app/kept.js`), as `{"kind":"kept"}`: how many
  canvases there are, their bytes (four a pixel), how many it has made since it began and how many things are on the
  screen (`counts`), and which files made the canvases that are there (`canvases`; `page` is the one everything is drawn on).
  Three of the engine's own aren't in it, made before the counting begins; each is as large as the last thing drawn with it.
  `marker` is the age of a marker, in ms: each of these lines throws one small object away, and this is how long ago
  the oldest was thrown away that the browser hasn't cleaned up yet. 0 says that all of them are cleaned up, not that nothing
  else waits for it, nor that memory was given back.
- `COMPANIONS_DEBUG_LOG=<file>`: write that log to a file instead of stdout.
  Each page reports how many companions it started with in `{"kind":"started","companions":2}`.
  Where everyone is comes as `{"kind":"where"}`, for each overlay (`app/whereabouts.js`): each
  companion's feet and body in the page's pixels, how far the body reaches off the screen, what it
  stands on with that edge, and whether it is on its way, or thrown off a window (`thrown`). For one a person made, the line
  includes a checksum of its drawing and colors and leaves out its name. It also reports an applied hat, color or
  building block from a file when there is one. At once on a change, five a second while
  one is on its way, one a second at rest. `{"kind":"panel","window":"win:2a"}` says which window the
  settings are, as the worlds name it. Quitting waits until the log is written.
  What becomes of the snowball comes as `{"kind":"ball"}` (`app/ball-log.js`): its state, its place and its size, and on
  its way how it was let go and how fast it is; at once when its state changes, twenty a second while it moves, and once
  when it is gone, or put down on the snow as a snowman of the person's own (`put`), with whom it touched. How one that it touched took that is a line `{"kind":"met"}` a second later.
- `COMPANIONS_DEBUG_DO=<file>`: do what each line added to that file says (tests, below): only
  in a development copy, together with `COMPANIONS_DEBUG=log`, and only if both are there when the
  app starts. The app people install never takes commands.
  `{"do":"go","id":"bit","to":"win:1f"}` (or `"floor"`, or a surface's id) sends a companion there
  now, `{"do":"showMe","id":"bit","key":"jetpack"}` shows something (`"fromSettings":true`: through
  the open settings window's page), `pause` is the tray's Hide everyone, or Show everyone while they are hidden,
  and `openSettings`, `minimizeSettings`, `closeSettings` and `quit` do what they say. `quit` is the tray's, so it can be held:
  then the log says `{"kind":"panel","says_first":…,"held":"quit"}`. `{"do":"stall","ms":15000}` keeps nothing for that long: what
  is asked for meanwhile about companions, skins, animations and drawings somebody made is done and answered after it, as with
  a disk that takes its time. It holds once the command is logged, and `{"kind":"stall","over":true}` is its end.
  In the open settings window, `{"do":"drop","file":"/tmp/Nova.png"}` drops a file on it,
  `{"do":"press","on":"made:delete"}` clicks a control (by its `data-focus`; `"weather/3"` is the third choice in the small menu that `weather` has opened),
  `{"do":"type","into":"made:name","text":"Ada"}` types into a field and stays in it
  (with `"busy":1500` its page is busy for that many milliseconds afterwards, as on a slow computer), and
  `{"do":"look"}` tells its title, its notices, what the cards on the open page say (`notes`), what a screen
  reader was told last (`said`), what stands over the companions in the side bar (`lists`: "Hidden" while all are) and whether the system tells the page that nobody can see
  it (`hidden`); with `"drawn":true` not at once, but when the page draws its next picture, which for a
  window the system doesn't draw is as soon as it can be seen again. Its page does these (`app/by-hand.js`) with the
  events the browser sends for a person's mouse and keyboard, only to what is there, not covered and
  not switched off, and logs what came of it (`{"kind":"settings_did"}`).
  Each command is logged (`{"kind":"command"}`, with the error if there was one). Lines added
  together are done right after each other.
- `COMPANIONS_DEBUG_CONFIG=<folder>`: keep `settings.json` there instead (tests, a clean start).
- `COMPANIONS_DEBUG_COMPANIONS=clawd,chrome;terminal`: who is on each monitor at start (primary
  first), instead of the saved list and of dealing it. From then on they go where there is room, as always.
- `COMPANIONS_DEBUG_SPLIT=1` or `=<file>`: show every monitor as two overlays (its halves), to try
  wandering, dragging across and rebuilds on one screen. With a file: split while it exists; its
  text `left` or `right` keeps only that half (the other one "unplugged").
- `COMPANIONS_DEBUG_WANDER=<seconds>`: how often a companion may wander to another monitor. The other waits of "Who is where"
  get shorter (or longer) in the same proportion.
- `COMPANIONS_POLL_MS=8`: how often the cursor is sampled (milliseconds).
- `COMPANIONS_DEBUG_FPS=30`: a cap on every frame rate (measurements).
- `COMPANIONS_DEBUG_POWER=battery`, `saver`, `mains` or `display-off`, or `=<file>`: pretend that
  power state (the file's text is read every second, so a test can switch; without it, the real
  state).
- `COMPANIONS_INSET=1`: pixels left uncovered at each monitor's bottom (without it one on Windows, none on a Mac).
  Covering a monitor exactly makes Windows think a full-screen app runs and hold back notifications.
- `COMPANIONS_DEBUG_UPDATER=<url>`: read updates from this `latest.json` instead of the latest
  release, also in a copy that isn't installed. Plain http only on this computer (`127.0.0.1`,
  `localhost`); the signature is checked the same way. A copy that isn't an installed one (Windows:
  not in the folder the installer wrote down; macOS: no app bundle, or a development copy) looks, but
  downloads and installs nothing, and the log says so (`"event":"not installed"`). An address that
  can't be used turns updates off for that run.
- `COMPANIONS_DEBUG_QUIET=<seconds>`: how long the computer must be idle before an update installs
  (default 300).
- `COMPANIONS_DEBUG_APPS=0`: no spots inside apps (measurements; a Mac's widgets stay); a list keeps only some of
  `desktop`, `taskbar`, `controls` (boxes), `edges` (the other free edges), `text`. With `COMPANIONS_DEBUG=log` their numbers go to the
  log every 10 s (`{"kind":"apps"}`: calls in all, for the desktop's icons and for the taskbars,
  time, the switches, windows passed over because their app is off, and what each window has and
  how often it was called; on a Mac what the last read of it and of its page took: elements, calls, time).
  On a Mac `cargo test --lib live_window -- --ignored --nocapture` prints the same for the window in front, with how many
  places of which kind it has and what the app read uses, without starting the app.
  `COMPANIONS_DEBUG_PAGES_FRONT=<program>`, `=pid:<process id>` or `=<file>` (its text says it,
  read every second; `none` for no window): pages switched on are read as if that window were the
  one in front, and the window really in front never counts (tests on a computer in use: no
  focus taken, and the pages of the apps in use never read). With `COMPANIONS_DEBUG=log` the
  `apps` lines also say per window what it shows of the web (`web`) and what its page cost
  (`page`: reads, calls, elements, whether cut short, spots), and in all (`page_reads`,
  `page_calls`, `page_ms`, and on Windows `page_longest_ms`, the longest single call).
  `COMPANIONS_DEBUG_APPS_ICONS=always` reads the desktop's icons even where windows cover them
  (tests on a desktop in use; on a Mac also while a setting hides them).
- `COMPANIONS_DEBUG_AX_OFFER=<seconds>` (macOS): a companion offers the Accessibility permission
  that many seconds after the companions appear instead of three minutes (still once per settings
  folder: start with a fresh `COMPANIONS_DEBUG_CONFIG` to see it again, and without the
  permission: Trying it without the permission, above).
- `COMPANIONS_DEBUG_AX_SETTINGS=0` (macOS): System Settings never opens for the permission; the
  log says when it would have (tests on a Mac in use, where it would come to the front).
- `COMPANIONS_DEBUG_NO_CARD=1` (macOS, only in the app that the live test builds): every page is drawn without the graphics card, by two
  switches of WebKit's own (`macos/no_card.rs`); with `COMPANIONS_DEBUG=log` each window says so (`{"kind":"no_card"}`, with the `problem`
  when one stayed on). The app people get doesn't have it: it is behind the feature `live-test`, which only `tests/live/build.json` asks
  for, `build.rs` refuses it under an identifier that doesn't end in `.dev`, and `scripts/release-build.mjs` takes no program that has it.
- `COMPANIONS_DEBUG_SOURCE=0`: the menu's link to the source code opens no browser; the log says that it was asked
  (`{"kind":"panel","source":…,"opened":false}`).

## The live test

`tests/live/run.mjs` starts a built app on a real desktop, opens ordinary windows of its own and
checks from the debug log where the companions are: that one gets onto a window, goes with it and
falls when it closes, the same with the settings window, that every body stays wholly on the screen
near its top, under a window that covers it and in full screen, that Show me makes a companion travel
every general way, that one finds a window by itself, that nobody is ever drawn off the screen for
long, what the app uses at rest, and that it quits cleanly. While the page of the settings window has
work for three seconds without a break, a companion that is sent off has to be on its way. On macOS the process of that
page has to end within 30 seconds after the window is closed, and the check says how much memory it had. On Windows,
where the system doesn't say which process that is, the window is opened and closed once, then five more times after a minute. Over the next two minutes the memory must come down to at most 25 MB above what remained after the first
closing. The settled difference in completed runs with these timings was 0 to 25 MB. On those samples a uniform increase above
5 MB per close would always cross the limit, and 5 MB can still pass. The readings between closings vary too much to resolve
a steady 4 MB per close.

On Windows a real pointer also takes a window by its title bar, slowly there and back and then at an ordinary speed. The companion has to
stay on the window both times, and to go along in samples taken in the middle of the slow drag. A window jerked to and fro has to throw it off
(the log distinguishes a throw from a fall). The checks use positions from the log, with pictures for the part `taskbar`.

The part `made` makes a companion of a person's own and starts the app four times, each time with what
the start before left. A skin file dropped on the settings window becomes a companion that is saved and
stands on the screen; it is there again after a restart, with its name and looks; a name still being
typed when the window closes, or when the app quits, is saved; hiding everyone stops them, showing them lets them go on, and the settings
window knows both; a deleted one is gone, comes back with Undo, and deleted again is not there at the
next start; and a change made just before Quit is saved. In the
editor every animation to pick gets its picture, and one that is picked there ("Chases tail", for
"Now and then") is in the companion's file after "Use it", and is what the companion on the screen plays,
to its end, when Show me asks for it; that companion is then deleted. A skin for Bit that is colored when the window closes, in
the same moment, is on Bit's page as unfinished afterwards; where it can't be saved the window stays open and says so, and closes
as soon as it can. The apps installed on this computer are in the list of "From an app" with their icons, and the first of them
has companions to choose from; Safari or Microsoft Edge, dropped on the window, becomes one that is saved and stands on the screen.
Of the list the results only say counts. The drop is a drop event with a real
`File` in it, given to the page. Whether the web view hands the page a file dragged from the system has to
be tried by hand.

The part `unseen` is about the settings window while nobody can see it: another window covers all of it, it
is minimized, or another app is full screen (on macOS on a Space of its own). The system may stop drawing it
then, and slows its page's timers. That everyone was hidden meanwhile has to be in the first picture it draws again; from
the tray it has to come to the front; a name typed before has to be saved when it closes; and what can't be
saved then has to be named there, in front, but without taking the keyboard or pulling anyone out of full
screen. Each check says whether the system had stopped drawing the window, and is not tested when the window
never got out of sight.

The part `unsaved` is about what isn't saved when the settings window closes or the app quits. The app keeps nothing for a
while (`stall`, above). In that time one unfinished skin gets another name and a second one another color. Then the window is
closed: it has to stay, to name both with how to close it anyway, and to go when it is closed again; both changes have to be there
once the app keeps things again. The same with Quit: the app has to be there still, also after the time that Quit takes at most,
its window has to name both with how to quit anyway, and a second Quit has to end it. Neither is tested when both changes were kept
before the window could say anything. In every part a Quit that is held is asked for again, and the report says so.

The part `files` is about "Save as a file" (`src-tauri/src/save_as.rs`) with the system's own window for saving, which no other
test sees. The test opens it from the page of a companion somebody made, types a place into it and presses its buttons:

- one window opens, above the settings window, with the proposed name, also when the button is pressed twice quickly;
- confirmed into an empty folder, the file is there, equal to the byte to the one the app keeps, and no `.companions-*.tmp`
  beside it (if it isn't, the check says where there is a new one instead, or that there is none); cancelled, there is none,
  and the page is as before;
- over a file that is there the system asks first, and after yes the new text is in it;
- where nothing can be written the page says so, and what was there is unchanged;
- while the window is open the companions go on, and a new name typed in the settings is saved;
- the settings window closes with the system's window open, and opened again it saves (the check says whether the
  system's window went with it);
- Quit with the window open ends the app within the 4 seconds above, and one more for the test to hear of it, and the system
  has written no report about a crash or a hang;
- the companion, deleted, is in the list of deleted ones after a restart, and comes back with the same file. It is on the
  screen once it is switched on: whether it was there before, the app only knows until it is started again.

On macOS the helper reads the window through accessibility and types with the real keyboard (Cmd+Shift+G for the folder);
on Windows it types the whole path into the field for the name, with the real keyboard too, and Enter saves. It never saves
before it has seen that the place is the one it means. What the system doesn't let it do, or refuses itself in its own
window, is not tested, never a failure. macOS needs the permission for Accessibility here as for the pointer below. All files go into a
folder of the test's own, under a name the app doesn't propose. One that ends up in one of the usual folders on Windows
all the same (Documents, Desktop, Downloads, the home folder, or where the system's window opened) is taken away there, and
nothing more is saved after that if it was the first one. `saving.log` beside the app's log has everything that was seen of the system's window and
done to it, with the time. Only on a computer that GitHub lends out one also goes into the Documents folder on macOS, for a
moment: the report notes whether macOS asks first, and nothing fails for it. In this part there is also a picture of the
screen for a check that could not be tested (only the first, when the system's window can't be looked at at all).

The part `own` makes a hat and a color for Bit, drops a building block for a player skin, and makes a companion
from a PNG in the picture editor. It reads the files and saved choices and checks what the overlay shows.
After a restart the files and choices are still there, with no drafts from the editors that were used.
A new hat is then left unfinished. On the third start its draft is still there and Continue opens its
editor. Discard and Delete in settings empty the active files and drafts from the test's folder.

The part `dock`, on macOS only, is about what the app is to macOS (A menu bar app, above). The system itself is asked, every 50 ms:

- without its settings window it is a menu bar app; with it a regular one, with one icon in the Dock and that window in front. Each
  time the window is opened or brought back, the app has to be the active one with the menu bar its own, within ten seconds;
- minimized it stays in the Dock, and a click on the icon there brings the window back; so does opening the app as from the Finder;
- hidden as with Cmd+H or another app's Hide Others, the window goes, and opened from the tray it is back;
- when the window closes, the test's own window has the keyboard back before the app leaves the Dock; closed and opened again at
  once there is one window and one icon;
- with Stage Manager another app takes the settings window off the stage. That is a setting of the whole computer, so it is switched on only
  on one that GitHub lends out, and off again. Where the test's own window doesn't leave the stage either, the report says that nothing
  is known of it;
- Quit in the Dock's menu ends the app as the tray's does: a name that is still being typed in the settings window is saved.

In every one of these looks the companions' own window has to be on the screen, where the app put it (the log says which it is: `native`
of the overlay). The Dock is read and pressed through accessibility, which needs the same permission as the pointer below; without it, or
where the Dock isn't in English, those checks are not tested. An icon or a Quit that is missing there is a failure.

The part `taskbar`, on Windows only, measures in a picture of the screen how many rows of pixels are between a companion's feet and what it
stands on, a window and the taskbar: one at most, at 100, 125, 150 and 175 % (`live/picture.mjs`,
`rowsUnder`; the pictures are kept). A scale that Windows doesn't show makes it "not tested", with its name. Then the taskbar hides itself: the floor has to be the bottom of the screen, and the taskbar a place that
carries whoever is there while the pointer at the screen's edge keeps it out. Windows must give the same visible edge in three
successive samples, again after the companion settles. A bar that Windows keeps moving is reported as "not tested".
Both are settings of the whole computer, so they are changed
only on one that GitHub lends out, and back again.

The part `clicks` is about where clicks go (Clicks in `runtime/README.md`), with the real pointer. Two companions
somebody made, `tests/live/corners.json` and `ribbons.json`, are in the app's `made` folder at the start and rest in
front of one of the test's windows, which counts the clicks it gets. Corners is four small squares far apart: once it
has rested for 13 seconds (a spot that took clicks goes on taking them for 12), clicks at nine places between and beside
them have to reach the window behind and no companion, a click on each of the four the companion and not the window (so a
part that is missing or one too many is found), and a drag that starts there carries it along. The ribbons of the other one swing all the while it stands still. The pointer comes from the side to
16 squares left of its middle and 8 above its feet, an edge that swings back and forth, and stays there for 20 seconds:
the log may have one `accept` line in that time, not more, and that one has to say that it takes clicks now. A click
there goes to whoever is there by the log and to nobody else. A click counts only when it came down and up. A check that
fails says where it clicked, whether a part of somebody is there by the log, and who got the click. It takes about a
minute and a half. On macOS a program needs the permission to move the pointer and press its button (Accessibility, for
whatever started the test), which is asked before each press; without it these checks are not tested, and neither is a
place where another program's window is in front of the test's.

The part `free` is about "Keep text free" (`keepFree` in `runtime/README.md`), switched on. The test's window counts wholly as
text, since the app can't know what is in it. It opens right behind a companion on the floor: within 20 seconds nobody's body
may be over it any more (on its upper edge one may stand, over the desktop), and that has to stay so; sent somewhere else three
times nobody comes to rest over it; and one that the real pointer puts down in the middle of it goes to a place beside it by
itself. Then, with everyone on the floor, a window covers the whole screen: they have to go out of sight, once, still be in the list of who is there, and
be back when it closes.

The part `snow` is about the snowball, with the real pointer, too. It snows on two companions in front of one of the
test's windows, and one of them makes a ball for the pointer beside it. A press on the ball takes it and the window
hears nothing of it; let go standing still it falls straight down and lies there;
set on one that stands in the snow it stays on that one, and can be taken off again; a click right beside it, in the corner
of the square around it, is the window's; so is a press that begins in the window and goes across the ball and a
companion, with its release; let go over a companion or at the top of the screen it does not stay at the pointer; swung
and let go it flies that way; thrown at a companion it shows on that one; pressed into a hill of snow on the window's edge and dragged, a ball comes out
of it, while the title bar 12 px under that hill still gets its press; and when the snow is switched off while the
ball is in the hand, it is gone, and the release is nobody's. After each of these the next click on the window has to
arrive there. A check that needs a ball when nobody makes one within 40 seconds is not tested, nor is the one with two
balls where no snow lies yet. It takes about two and a half minutes: a hill
can be pressed into once it has snowed for a good minute.

The part `modes` is about the modes (`src-tauri/src/modes.rs`), with two companions and two starts:

- started with settings that have Wild for one more minute, every overlay is given Wild; when the time is over the app goes back to
  Relaxed by itself, not before, every overlay is told, and the settings have Relaxed without an end;
- the settings window chooses Ambient in its page, with the call the menu has for it (`host.modes`, above): the window and every overlay
  are in Ambient, and it is saved;
- one companion gets a mode of its own there and the other one Still: every overlay's page knows both, and the one at Still keeps its place;
- Wild chosen there has an end, and none any more once it is to stay, in the settings neither;
- after Quit and another start it is Wild still, both have their own modes, and in 20 seconds of Wild the one at Still doesn't leave its place.

What a page goes by, and the choices in the settings window, are asked of the pages themselves (`tests/live/pages.mjs`), through
`window.__companions` (Debug switches, above). That works on Windows, where WebView2 opens a port for it on `127.0.0.1` while the
app of this part runs; its web views' files are in a folder of the test's own then. (On GitHub's machines everything runs as
administrator, where WebView2 takes both only from the computer's registry. There the test writes them for the app's program and takes
them away at the end.) The web views of macOS have no such port. So
there nothing is chosen in the settings window, the log alone says what a page was given and told, and the second start gets its
settings from the test: Wild without an end, and the two modes of their own, of which only Still shows. The tray's items are
clicked on neither system: the test commands have none for them.

```sh
npx tauri build --bundles app --config tests/live/build.json   # Windows: --no-bundle
node tests/live/run.mjs --app src-tauri/target/release/bundle/macos/Companions.app --take-the-screen
```

`build.json` gives the copy an identifier of its own that ends in `.dev`. So it is a development copy
wherever it lies (`identity.rs`): it never asks to move to Applications, never updates itself, and
neither meets an installed copy nor another development copy. `run.mjs` starts no other bundle, and no
installed copy. The app gets settings of its own too.

It takes the screen, the keyboard focus and the pointer for some minutes, so away from a test runner it only
starts with `--take-the-screen`. `--only windows,travel` runs some parts. `--out <folder>` (a new or an
empty one, or one from an earlier run, which is emptied) gets the report, the logs and a picture of the
screen, with whatever is on it, for each failed check. A check passes, fails or is **not tested**: what
it needs didn't come about on this computer (the window never went full screen, the screen is too
small), which the report counts and shows on its own. With `--all` that counts as a failure: the test
runners manage every check. Where a picture of the screen misses something of the app, `painted.mjs` shows a canvas and a line of text in
an ordinary web view: a machine that doesn't bring that canvas onto its screen either can't show the app, and the check is **not judged**,
which fails nothing. (Companions are canvases, so what became of the text is only told.) The same is asked before that check's own start of
the app (the part `picture`): a machine that shows the canvas only when it is drawn without the graphics card (GitHub's with macOS 27) gets
the app drawn so (`COMPANIONS_DEBUG_NO_CARD`, above), and the report says it. Nothing else of the live test runs that way.

The checks are in `tests/live/checks.mjs`, how they drive the app in `tests/live/driving.mjs` and the system's window for
saving in `tests/live/saving.mjs`, how they read
the log in `tests/live/log.mjs`, who takes
part, the skin that is dropped and the places that are clicked in `tests/live/cast.mjs`, the folders that files are saved in
in `tests/live/places.mjs`, how the app's pages are asked in `tests/live/pages.mjs`, the system's reports about crashes and hangs in
`tests/live/reports.mjs`, and the windows are
`tests/live/windows.swift` and `windows.cs`. All but the windows has tests without a desktop:
`tests/live-log.test.mjs` on made-up lines, `tests/live-places.test.mjs` on folders, `tests/live-pages.test.mjs` on made-up pages, and
`tests/live-checks.test.mjs` runs every check on a made-up desktop (`tests/live-desktop.mjs`), once
with a good app and then with one thing after another going wrong. `tools/clickable.test.mjs` checks with the real
engine what is at the places that are clicked.

`.github/workflows/test.yml` runs it on macOS 26, macOS 27 and Windows for every change that can reach the app
(for a draft pull request, a try, on Windows only: macOS machines are few), and keeps the built app for three days (artifact `companions-app-macOS`,
`-macOS 27` or `-Windows`). GitHub's machines with 27 bring no canvas and no text onto their screen that a web view draws with the graphics
card, so the picture of the screen there says nothing of how the app is drawn on a Mac with 27 that somebody uses. It runs in a
public repository only: a private one would pay for every run. Its last job, "All tests", fails unless
every job passed or had nothing to test (`tools/ci.mjs`), so that one name can be required.

### How fast the settings window answers

A measurement beside the live test, not a check: how long a click on an entry of the companion list takes, before
and after a change. The time runs from the click until the companion's page is there with its name and
its picture, has been drawn, and nothing holds the window up for more than a tenth of a second any more. It
measures a companion with a big page (a player skin) and one with a small page, each opened for the first and
for a second time, in four rounds with a fresh start each, taking turns at which state goes first, and gives
the median and the worst. Both are on the screen and keep still, since the list has only those on the screen. By hand only:

```sh
gh workflow run soak.yml --ref <a branch with it> -f kind=settings -f before=<commit> -f after=<commit>
```

It builds both commits and runs them by turns on the same machine, on macOS and on Windows, and writes the table
into the run's summary. The commits need the live test's commands (`COMPANIONS_DEBUG_DO` with `drop` and `press`).
`tests/live/answers.mjs` runs it and says how to do so on a computer of your own, `tests/live/answering.mjs` says what is
clicked, and `tests/live/answers-page.js` measures in the page: it is put into the two checkouts only, so the
app has nothing of it. `tests/live-answers.test.mjs` tests them on a made-up app and in a headless browser.

The same run first measures whether the companions stand still while the window opens (`tests/live/opening.mjs`, with
`tests/live-opening.test.mjs`): the longest time between two frames of an overlay, with five companions on the screen that are
kept awake. In each of four rounds, with a fresh start for each state, that is while nothing opens, while the window opens, while it
opens again with a click on App settings at once, and while its page has work for two seconds without a break: whoever shares
a thread with it gets no frame then. An overlay that draws nothing for all of that time is named above the table and in a
warning of the run. Where an overlay didn't note its frames to the end, the run says that it isn't proven, and stops. It also says how long its page takes to start, and how much memory all the app's processes
have without the window and with it. What the system loads for the very first time on a computer (the letters of other
writing systems, say) makes the first start of all the slowest, and only one of the two states can have that one: a second run
with `before` and `after` swapped gives it to the other.

### The long run

Whether the app is after hours still as small, as quick and as lively as in its first minutes: `tests/live/long.mjs`
lets the built app live through a person's day in quick motion, two hours unless told otherwise, with six companions.
Each round of ten minutes begins with less than four in which a lot happens (windows open, move, change their size,
are covered, minimized and closed; two dozen more come and go quickly, so that a day of two hours has over three
hundred; in the settings two companions are switched off for two others and back again, with a Show me; a pause; more
Show mes) and is quiet for the rest. The window that is there all day has a text of 60 lines, which the test's helper
scrolls every ten seconds, in the quiet part too, without the pointer or the keyboard. A seed makes the day, so the same one can be played
again. Once a minute it reads the memory and the processor time of the app with all its web views' processes, and in
each pause what they use while nobody moves; the report has both also by kind of process, so growth has an address. On
macOS it also says what the memory of the overlay's page is used for (the page's scripts, their compiled code, graphics),
in the system's own names, and on both systems what that page says it keeps (`app/kept.js`). At
GitHub, on macOS and Windows, or on a computer nobody uses meanwhile (it opens windows and takes the keyboard all the
time):

```sh
gh workflow run soak.yml --ref <a branch with it> -f kind=app -f minutes=120 -f commit=<40 digits> -f seed=<number>
node tests/live/long.mjs --app <the app built for the live test> --for 120 --seed 1 --take-the-screen
```

With `-f steps=weather`, or `--weather`, it snows again and again on such a day: whether something stays of each snowfall,
and whether somebody gets stuck in one.

**What would make the comparison lie,** and what is done about it:
- Pages free memory late: theirs goes up for minutes and comes down at once, and a settings window that was closed
  leaves something behind for a while (its page has a process of its own, on macOS gone within a minute in every run so
  far). So only the quiet stretches are compared, each from two minutes after the last thing that happened, by its
  median, and only the processes that are there in all of them. The others are counted, and shown with their memory.
- Each line of a text is a place of its own for the companions, and has a new name after every scroll. Whatever keeps
  something for each of them grows only while a text is scrolled, and only where the app sees its lines, which is up to
  the system (a Mac has to be told to let it, under Accessibility, and a runner's isn't). So the report says how many
  different lines the app named as places, and when it named none, or fewer than one for two scrolls, that this was
  **not tested**, in its title too.
- The first time costs memory for good: a companion's design, the settings, a way to travel. So every round has the
  same things in it, with the same two visitors, and the first round is never compared.
- What is on the screen decides the load. So all quiet stretches have the same six companions, one window at the same
  place, and no settings window; one that turns out otherwise, or in which the overlay was paused or silent, is left
  out, and the report says so. The log that is kept has the lines that show it, from both sides of each change, however
  short it was (`shown` in `results.json` has their times).
- A system that is short of memory takes it from whoever rests: a page's resident memory can shrink to a tenth while
  it needs as much as ever. So it is the physical footprint on macOS and the private bytes on Windows that count.
  (They are not the numbers of the tables above, which are of resident memory.)
- What else runs on the computer isn't in the app's processor time, but slows it down. The report shows how busy the
  whole computer was beside it.
- Windows counts processor time in ticks of 1/64 s, for whoever works just when one comes, and can miss much of what
  is done in shorter pieces (a run with 37 frames a second said 2 % of a core, where the 2.5 ms measured for a frame,
  `app/pacing.js`, would make 9 %). So there the processor's cycles are read. How many of them make a second is
  measured: the registry has one number for good, and a processor runs faster or slower than that. Before the first
  sample and after each round (in the runs below: before and after each start of the app, and in each turn) the test's
  helper keeps a thread at work for a second and counts its cycles, and a sample goes by the times just before and after
  it. The report has what was measured beside what the registry says. When it can't be told, no share of a core is told
  either: "not known", and nothing is compared by it.
- A runner isn't a person's computer: its screen, its graphics and its processor are a virtual machine's. The numbers
  of a run are there to be compared with each other, not with another system's or with those above.
- The debug log is on, a few lines a second. It costs a little, and what grows with it has to be looked for without it
  too.

**What counts as a finding** (exit code 1, and a red job):
- *Memory* that is higher in the last third of the quiet stretches than in the first by more than 15 MB (as much as it
  goes up and down by itself) and more than 5 MB an hour (40 over a working day); *processor time* by more than a
  quarter and 3 % of a core; four *processes* more. And it has to be three times what chance does to such a
  difference, told from the steps between one stretch and the next: when it isn't, the report says that it can't be
  told. It also says how much growth it would have noticed, so "nothing found" isn't more than it is. Under 50 minutes
  nothing is compared.
- The overlay's page process or WebView2's own ended, the page started again or said nothing for a minute, the app is
  gone or doesn't quit cleanly.
- A companion that is gone for 20 s, not drawn for a minute, on its way to the same place for three, on the same spot
  for ten (awake ones go somewhere about every 20 s), or off the screen for 5 s at rest or 10 s on its way. (Up to a
  third of one that rests, for up to 30 s, is only told: what some do beside the edge takes a tail or an arm past it.)
- An error in the log, a switch, the settings window or a pause that didn't do what it should, a Show me without an
  answer.

The run's summary has it all with a line for each round; the artifact has every sample (`results.json`) and what
matters of the log. The day and its playing are `tests/live/day.mjs`, the comparison, the limits and the report
`tests/live/growth.mjs`, whose processes are the app's `tests/live/processes.mjs`; `tests/live-long.test.mjs` tests
them with made-up numbers and with whole days on the made-up desktop, where one thing after another goes wrong.

### With many companions

What the app needs with more and more companions, and what somebody at the computer would notice of it:
`tests/live/many.mjs` starts the built app with 1, 5, 20, 50 and all of them, about five minutes each. The same number
is always the same companions, spread over the whole list (every so-manieth of `companions/index.json`), so a few are
of many kinds already; `tools/soak/crowd.mjs`, which measures the page alone, takes the same. Once everybody is there
and 20 s have passed, three minutes are measured in which nobody touches the computer, and one in which the pointer
moves about and then a window is dragged around with it. The same is done before that without the app. At GitHub, on
macOS and Windows, or on a computer nobody uses meanwhile (it moves the pointer and takes the keyboard):

```sh
gh workflow run soak.yml --ref <a branch with it> -f kind=many -f commit=<40 digits> [-f steps=1,5,20,50,all]
node tests/live/many.mjs --app <the app built for the live test> --steps 1,5,20,50,all --take-the-screen
```

The run's summary is one table for each system, with the difference from one number to the next, for each companion more.
Where the larger number isn't the smaller one and some more (of 20 only 10 are among the 50), the report says that this is
the difference between two casts, and not what one more of them adds:
- memory and processor time, by kind of process, read as in the long run;
- the same of the system's own compositor (WindowServer on macOS, dwm.exe on Windows), which puts all windows together into
  one picture: what a transparent window over the whole screen costs is often its work, in none of the app's processes. It
  works for every program, so it stands apart, is never added to the app's, and is there without the app too. macOS says of
  its memory only what is resident. Where it can't be read, the table says so;
- the frames that came of those that were wanted. How many are wanted depends on what goes on (`app/pacing.js`), so it is
  counted from one frame to the next, from the pace each was planned at in the power mode of that moment, and never more
  than `COMPANIONS_DEBUG_FPS` allows;
- for each pace (from 60 a second down to 3) its share of the time, the frames that came at it and how much of that time
  the page worked (by the clock), as one companion that moves fast has all of them drawn 60 times a second; and how many
  frames less it would be if 30 were the most;
- how much later than planned a frame came, and how long the page's scripts worked on one, by part. What the system does with
  the picture after that is not in it, but in the processes' time;
- how late a move of the pointer and of a window reached the page, from the moment the test made it;
- what another program notices: the test's own window wants to be drawn anew every 33 ms, and notes how late its turn comes
  and when it is drawn (on Windows: when the picture is on the screen, which even without the app takes up to a frame).

A stall has a line of its own: each time no frame came for more than half a second although one was wanted sooner (a pause,
a screen with nobody on it and the wait of a slow pace are none). It says when, for how long and during what; whether the
page's own code ran meanwhile (moves of the pointer, changes of windows, its timer) or stood still although some of that
was due, or worked on one frame all the time; and by how much the test's own window was late then, as the whole computer
may have been. It is told and not red. The run with snow has the same lines; the long run can't, as its page doesn't time
its frames.

Compare the numbers of one run with each other, and with the column without the app: a runner is a virtual machine with
few processors, and the next one may be a quarter slower under the same name. So never set two runs beside each other; each
report says how long the same piece of work took its computer. Two versions are compared in one run (next part). A page's clock counts in whole milliseconds on macOS, so there one frame's work is
rough and only the average is right. The debug log is on. In it where everybody is comes once a second, which
is more to say the more there are.

No number is too much yet. Red is only what is wrong with any number of companions: one that never comes (in two minutes) or
goes missing, an error, a page that starts again or says nothing for a minute, an app that is gone or doesn't quit
cleanly. The artifact has the numbers (`results.json`), for each number of companions all that was noted
(`with-5.json`) and what matters of the log with every frame's times (`with-5.log.jsonl`). The playing is
`tests/live/steps.mjs`, the numbers and the table `tests/live/lag.mjs`; `tests/live-many.test.mjs` tests both with made-up
numbers and on the made-up desktop. What it has in common with the long run is `tests/live/unattended.mjs`.

### Two versions with many companions

Whether a change made the app need more or less: the same `tests/live/many.mjs` with a second build of the app. Both are
built in one job and live on the same machine in turns, with each number of companions earlier, later, later, earlier, so
that a machine that gets faster or slower meanwhile favors neither. The companions are the same (only those both versions
know), and so are the ways of the pointer and the window; what the companions do by themselves is chance, as the app has
no seed. Each start is shorter than with one version, two minutes with nobody at the computer and 40 seconds with the
pointer, about a quarter of an hour for each number:

```sh
gh workflow run soak.yml --ref <a branch with it> -f kind=many -f against=<the earlier commit, 40 digits> -f commit=<the later one> [-f steps=5,20,50,all]
node tests/live/many.mjs --app <the later app> --against <the earlier one> --take-the-screen
```

In these runs everybody is kept awake, so somebody is always moving and the frames come anyway: what a version saves while
they rest doesn't show. For that there is `--at-rest` (`-f steps=rest:5,20`): nobody is at the computer and the behavior is
Background, so all of them nap until the pointer moves. It works without `against`, too.

The summary has a table for each number of companions: both turns of each version, the difference of the turns beside each
other, how far two turns of the same version lie apart, and the difference. One that isn't more than that "can't be told".
Of those that are, about one in five is still chance (four numbers aren't many), so what differs with at least three
numbers of companions, always in the same direction, stands above the tables: believe that. No difference is too much.
Red is what the later version does wrong, as above; what the earlier one does is only told. Both have to know
`COMPANIONS_DEBUG=measure`; where the earlier one's page doesn't time the click areas by themselves, they count as drawing
for both. The rules are in `tests/live/pairs.mjs`, tested by `tests/live-pairs.test.mjs`.

### While it snows

Whether somebody with about five companions notices in the computer's speed that it snows: the same `tests/live/many.mjs`
with `weather` in place of the numbers. Five companions (those of `5`) are on the screen, the app is started once, and the
settings window switches the weather in turns: none, it falls, it lies, none, falls, lies, none, falls, none, about five
minutes each. (The third snowfall is there for the memory: whether what the second one left behind goes on growing.)
Turns and not two starts, because a runner's speed changes within an hour. All of it once with everybody awake, and once at
rest: nobody is at the computer (without `awake` in COMPANIONS_DEBUG), the behavior is Background, all of them nap, and the
snow alone keeps the frames up. About two hours in all, or 45 minutes with `snowfall`, which is only what falling snow costs
at rest: twice when nobody has touched anything for three minutes (`alone`: that is what the flakes cost), and once right after
a touch, when everybody stays up to play in it for whoever watches:

```sh
gh workflow run soak.yml --ref <a branch with it> -f kind=many -f steps=weather -f commit=<40 digits>
gh workflow run soak.yml --ref <a branch with it> -f kind=many -f steps=snowfall -f system=windows -f commit=<40 digits>
node tests/live/many.mjs --app <the app built for the live test> --steps weather --take-the-screen
```

Each turn begins with a touch of the mouse and the settings window open for a moment, also where nothing is switched. It
counts from 75 s later on, for three minutes; "it lies" begins five minutes after the last flake, when the snow has settled. How often is set to Rarely, and
the snow is switched on when no shower would come by itself before it has fallen and lain.

Two settings of the system decide how many flakes there are, so the report says what they were:
- whether the system shows animations. Where it doesn't, the page is told that less motion is wanted and makes about a third
  of the flakes. As all of them are to be measured, the run switches the animations on before the app starts and off
  again at the end (on Windows without writing it to the profile): only on a machine GitHub lends out
  (`lentOut()` in `tests/live/unattended.mjs`), never on somebody's own computer. Where they stay off, the report and its
  title say that what all the flakes cost is **not measured**;
- how long ago the last input was, right before and right after the test touches the mouse. If the touch doesn't count,
  it is over ten minutes at rest, and the app makes no flakes: then the falling turns there are **not measured**, which is
  no finding. Awake it doesn't matter, as `awake` reports no idle time.

On a computer that others need now and then, the run can be made of shorter series that give way:

```sh
node tests/live/many.mjs --app <the app> --steps weather --turns off,falling,lying,off --runs awake,awake,resting --free <folder> --take-the-screen
```

`--runs` are the series, each a start of the app of its own, and `--turns` what is played in each. While anything is in the
folder of `--free` (hidden files don't count), somebody else needs the computer. The run looks before the app starts and
before each turn, not in the middle of one, so it can take five minutes until it gives way. Then it quits the app, closes its
own window, looks every 20 s, and begins the series anew once the folder is empty. The turns it had played still count when
one without weather came before them. After four hours no turn begins any more, and the report says which series are missing.
It also says how often it gave way and for how long. What is so in every turn of its kind, over all series, and more than
once is a finding. What a whole snowfall leaves behind in memory is only looked at in a series with two of them. Except on
Windows, which has none, the table has the computer's load average as each turn begins to count and at its end.

Whatever ends a run, an error or Ctrl-C too, the app, the test's window and caffeinate end with it. Only a run that is killed
outright (`kill -9`) leaves the app behind.

On a Windows machine that GitHub lends out there is also one picture of the whole screen in the artifact
(`falling-snow.png`), from the first turn with falling snow. It is taken before that counts, as taking it is work for the computer.

The table is the one above with a column for each turn. Falling and lying have the difference to the turn without weather
before them and to the one after them in brackets. The load is that of the middle one of the three minutes, and only
processes that are there in every turn count. More rows say what the weather did, from the log (`measure`): how many frames came
because of it, what pace it asked for after how many frames, the flakes in the air, the heaps that lie, how often a heap's
picture was drawn, and how many companions slept.

Red, whatever the computer:
- in one of the turns the weather wasn't what the turn is about: no flake though it was switched on (the message names what
  keeps the app from it), no snow that lies, or still some after it was switched off; or "The weather ended" in the log;
- a frame that came because of the weather while the snow lies, but for a companion's snowball in the air (awake);
- a picture of a heap drawn while nothing changes, or more than 4 a second of one that grows. (Lying snow is drawn again for
  who walks, lands or digs in it: awake that is told and not judged, at rest nobody does.)
- a pace over 30 frames a second asked for by the weather. A snowball in the air wants 60: awake, companions throw one now and
  then, and up to 6 % of the frames at that pace are told and not judged.

And, as it is measured, only when it is so every time and more than once (what is so once is told in a line):
- awake, falling costs over a quarter more of a core than the turn without weather before it, the app or the compositor. At
  rest that is told and not judged: there every frame is the snow's;
- lying snow costs more than the turn without weather before it, by more than two such turns differ from each other;
- the app's memory is over 10 MB higher than in the turn without weather before it, or over 35 MB higher after the third
  snowfall than after the second. (The page's place for what it soon throws away doubles once, by up to 32 MB, at any time.
  Whether a little stays of each snowfall, a long run with snow says.)
A difference of less than half a percent of a core, or a twentieth of the load, counts as none.

What is wrong with any number of companions is red here too. The playing is `tests/live/snow.mjs`, the numbers, limits and
the table `tests/live/snowcost.mjs`; `tests/live-snow.test.mjs` tests both on the made-up desktop, with an app that breaks each
of these once.

### A press over something of ours

A measurement as well: what the overlay does to the windows below where it takes presses and no companion is, as with a
snowball. A plain box on the overlay stands for that. Two programs of the test's own have a window each, and it is tried
what becomes of what a person does over the box:

- **T1** Somebody types in the window in front while the box is pressed and dragged for three seconds: does every letter
  arrive, and does the same window stay in front? The same press without the box has to change something, or the table says
  that nobody can tell.
- **T2, T3** The wheel and a second right click, to the first of which the box gives way (`lets`, `runtime/README.md`): how much of it reaches the
  window behind.
- **T5** From how far outside a window its size can be changed, by really dragging there (on Windows also at 150 %).
- **T6, T7** How long the old place still takes presses after the pointer left the box, and after its window moved: with a box that
  gives way and, to compare, with one that doesn't. Who got the press is said, also when it was neither of the test's windows.
- **T4, T8** The pointer's shape over the box, and a floating window (which the box leaves its place, where the page is told of it) and an open menu at the
  same place.

```sh
gh workflow run soak.yml --ref <a branch with it> -f kind=press [-f commit=<all 40 digits>] [-f steps=T1,T6]
```

It takes under twelve minutes after the build, on macOS and on Windows, and writes a table into the run's summary. What a system
doesn't allow is in it with the reason. Red is only an app or a script that broke. `tests/live/pressing.mjs` runs it and says how
to do so on a computer of your own, `tests/live/presses.mjs` says what is done, `tests/live/pressed.mjs` what the numbers mean, and
`tests/live/pressing-page.js` is the box: it is put into the checkout that is built for this only, so the app has nothing of it.
`tests/live-pressing.test.mjs` tests them on a made-up desktop and in a headless browser.

### When the displays change

Whether the overlays are right again when a second display comes and goes, twice, and when the only one gets another size and its own
back. Each time the overlays from before are closed and new ones opened. The app has to live on, every display has to have one overlay
as large as it, and whoever is on it has to be drawn, move and take a press, which beside them goes through to the window behind. While
there are two, a companion is carried from one to the other. And once the app only starts and quits, without any change. By hand only, and
only on a Mac that GitHub lends out, as it changes the displays:

```sh
gh workflow run soak.yml --ref <a branch with it> -f kind=tests -f system=macos -f script=desktop/tests/live/displays.mjs [-f commit=<all 40 digits>]
```

Where the machine shows nothing else, the app is drawn without the graphics card, as for the live test's picture, and the report says it.
The report says which exceptions were thrown in the app and by whom, and has what macOS wrote when it crashed. `tests/live/displays.mjs`
runs it, `tests/live/displays.swift` changes the displays, and `tests/live/screens.mjs` says what is tried;
`tests/live-displays.test.mjs` tests that on a made-up desktop.

### The overlays in a Space of their own, on macOS

Whether the overlays and the companions on them stay where they are while everything else slides away (Also in full screen, above): when a
window goes to full screen and comes back, and from the full-screen Space to the desktop and back by the keyboard (control and an arrow;
a swipe on a trackpad can't be made there). And whether the overlays are gone soon in Mission Control, one app's windows and show desktop,
and there again afterwards; with Stage Manager, and after the Dock ended and came back. With a second display everything slides on one of
the two, first on the one and then on the other, and where nothing slides the companions have to hear of a window that moves. While the
screen saver is there and the session is locked the overlays have to be off the screen, and after Quit no window and no Space of the app may
be left. First the same app runs with the overlays in the ordinary Spaces: what they do there is what they have to do with "Also in full
screen" off, and then they have to be gone in full screen. What can't be seen makes a check "not tested", never green: a companion that found
no place, a page that says nothing of its companions while everything slides, windows or Spaces that can't be counted. By hand only, and only
on a Mac that GitHub lends out, as it changes how all of it moves:

```sh
gh workflow run soak.yml --ref <a branch with it> -f kind=tests -f system=macos -f script=desktop/tests/live/own-space.mjs [-f commit=<all 40 digits>]
```

The windows are read in the window list every few ms, and the report has what was seen of each, what became of the companions meanwhile,
and films as single pictures. `tests/live/own-space.mjs` runs it, `tests/live/own-space.swift` looks and opens Mission Control, and
`tests/live/spaces.mjs` says what is tried and what counts; `tests/live-own-space.test.mjs` tests that on a made-up desktop.

### What an app made with Electron says about a screen reader

Editors made with Electron ask it whether a screen reader is there (`app.accessibilitySupportEnabled`, and the event
`accessibility-support-changed`) and work another way then. A measurement of what it answers while places are looked for in
such an app's window: a small page of our own (`tests/live/electron/`) in the Electron that the newest VS Code has, which
writes the answer down every second. For ten seconds nobody looks, then the app's own code does (the test
`live_pages_off_on_and_off_again` in `src-tauri/src/system/tests.rs`), a minute with the page switched off, one with it on and
one off again, and for ten more seconds nobody. By hand only:

```sh
gh workflow run soak.yml --ref <a branch with it> -f kind=electron [-f commit=<all 40 digits>] [-f system=windows]
```

The table in the run's summary has for each part how often Electron said yes and from when on, what it told of by itself, what
Chromium had switched on (`app.getAccessibilitySupportFeatures()`), how many places the window had and how often its page was
read. The answer is a result, never a failure: red is only a run in which the page wasn't read, or something broke.
Measured with Electron 43.8.13 (Chromium 150) on macOS and on Windows: always no, with its page off, on and off
again. With the page on, Chromium had `nativeAPIs` and `webContents` switched on, on Windows `extendedProperties` too, and kept
them. On Windows it was the same whether the window's own controls were asked about text or not; they no longer are.

`tests/live/electron.mjs` runs it and says how to do so on a computer of your own, `tests/live/electron-said.mjs` makes the
table, and `tests/live-electron.test.mjs` tests that and the job. Electron is downloaded for the run and is in no `package.json`.

## The bench for places in pages

How many of the places in a web page are on a line that a person sees (`tests/lines/`, on a Mac, with the hidden test browser and the
app's own rules):

```sh
node desktop/tests/lines/bench.mjs --out <folder>            # the made-up pages in tests/lines/pages/
node desktop/tests/lines/bench.mjs --out <folder> <url>...   # any page that needs no signing in
```

Each page is opened in a hidden browser of 1400 by 900. Its elements are handed to the rules as macOS would tell them
(`tree.mjs`: made from the browser's own accessibility tree, compared with what the reader got from the same browser through
macOS), with the same first and last elements as the app reads and the same choice at the end. What lies at a point is answered as Chromium
does it, first with a guess. A picture says what is drawn (`lines.mjs`): a line is where a row of pixels differs from the one
above it along at least 24 pixels, in the same way; #ddd on white counts, a photo's noise and letters don't. A place is
**on a line** when at least 70 % of it has one within 2 pixels. These numbers for each page and size (3 and 5):

- the places companions go to on their own that are on a line, those by hand, and those that are only a guess;
- the lines long enough for a companion, with room above, that have a place, and how often one stays that is let go right at such
  a line (a few pixels above or below it, at three points along it);
- over a grid of points, the companions let go there (the engine's own choice) that come down on a line; those that find no
  place and fall to the screen's bottom are counted apart, and how far the others fell.

`--out` writes a picture of each page with its places on it: green on a line, red on none, dotted a guess, a line without a place blue.
`--kept <folder>` keeps the recorded pages, to try other rules on the very same ones.

`tests/lines/check.mjs` is the test: it runs the made-up pages after the app's own tests on macOS and is red when one of them has
a place where nothing is drawn, or fewer lines have one, or take who is let go at them, than before. `tests/lines.test.mjs` tests what counts as a line.
`tests/lines/live.mjs` tries the real thing, on a Mac nobody works on: the made-up player in Chrome and in Safari, its queue opened over
the page and closed again while the finder reads it, for companions of size 3 (the app's own) and in Chrome once more of size 5. Three seconds after it opened nobody may choose a place it hides,
the lines it leaves free are chosen again while it is open, if only on another stretch of them, and 12 seconds after it closed (Safari: 20) all are back. Then, in
both browsers, a page of pictures that opens with a notice over one row of them, of which the page itself tells nothing: from three seconds after the first
places nobody may choose one of that row at any moment, and 20 seconds after the notice closed all of them are chosen. Every
question and what the browser said is printed. `chrome:notice` runs only one of these rounds. `tests/lines/costs.mjs` measures there what
companions sitting in a page cost: the calls a second with 1, 4 and 8 of them, on mains and on battery, in a page of 25 pictures that
is still and in one that keeps changing, which may cost twice as much at most.
On Windows `cargo test --lib live_a_panel_over_the_lines_of_a_page -- --ignored --nocapture` tries the same in the browser there, with a page of its own whose
panel opens and closes by itself, and once more with the panel over it from the start (`src-tauri/src/system/windows_apps/live.rs`); it prints what the browser says to every question. The
window's title says which of them it is, a moment after the page has changed: what is told in the last second under the old title counts for the new one.
`live_another_tab_in_front` (`windows_apps/tab_switch.rs`) switches between two tabs (Another tab in front, above).
Two more are in `live.rs`. `live_what_windows_opens_over_the_screen` opens Alt+Tab, Task View, Start, search, quick settings, the notifications, the
widgets and the snap layouts over a browser's window and prints each window that comes, with its class: none may count as a window or as full screen
(`src-tauri/src/system/shell.rs`), and the browser stays the one in front. `live_a_browser_in_full_screen_and_out_of_it` maximizes Chrome and Edge, takes
them to full screen and back, and prints the native maximize state and how many places are on their bars and in the page each time.
The maximize step requires Windows to report a maximized window. Each installed browser has to have places on its bars and page
when windowed, and places in the page and just its own monitor in full screen (`src-tauri/src/system/f11.rs`). A step that takes longer
than a minute and a half ends the test with its name, including closing the browser and its watcher.
Browser discovery reads App Paths for the user and the machine before checking the usual installation paths. The test names any missing browser.

## Layout

- `app/overlay.js`: the overlay page: the world provider fed by the host, host input (cursor,
  idle), hit regions (the parts of each companion that take clicks, sent when they change; Clicks in
  `runtime/README.md`), the moves between monitors, a click that opens the settings and the
  first-start hint and (macOS) the offer of the Accessibility permission. No bundler;
  `window.__TAURI__` is global.
- `app/whereabouts.js`: where everyone is, for the debug log and the tests that read it. `app/ball-log.js`: the same for the
  snowball (tested in `tests/ball-log.test.mjs`). `app/timing.js`: what each frame costs, for measurements (tested in
  `tests/timing.test.mjs`). `app/kept.js`: how many canvases the page has, who made them, and how long what it threw away stays (tested in
  `tests/kept.test.mjs`).
- `app/by-hand.js`: what a test does in the settings window as a person would (`COMPANIONS_DEBUG_DO`;
  tested in `tests/by-hand.test.mjs`).
- `app/regions.js`: the parts that take clicks as the app gets them (tested in `tests/regions.test.mjs`; the page with a thing
  on it in `tests/things.test.mjs`).
- `app/lease.js`: how the page tells the app where it takes clicks, and that it still lives (tested in `tests/lease.test.mjs`).
- `app/hand.js`: what is in the hand, as page and app speak of it (tested in `tests/hand.test.mjs`, in every order of events).
- `app/agree.js`: how a page comes to agree with the app, whatever got lost between them (tested in `tests/agree.test.mjs`, which runs the real
  page without a browser: `tests/page-in-node.mjs`).
- `app/pacing.js`: how often an overlay draws (tested in `tests/pacing.test.mjs`).
- `app/running.js`: when an overlay draws at all, and how long with nobody there (tested in `tests/empty-monitor.test.mjs`).
- `app/slide.js`: where a Mac's Dock that hides itself is in the picture that is drawn now, from the last look at it and its measured course
  (tested in `tests/slide.test.mjs`, also as a film of it coming, going and turning round).
- `app/ahead.js`: where a window that moves will be when the next picture is on the screen. The page's world has it there, with
  the places on it, so companions on it, their things, bubbles and clicks and its snow go along with it instead of trailing
  32 ms behind (tested in `tests/ahead.test.mjs`, with drags looked at 60 times a second). The window that a person drags also says where it
  really is (`look`): dragged too quickly it shakes off whoever is on it (`runtime/README.md`, World provider). The app says which one that is
  (`Drag` in `src-tauri/src/overlay/desktop.rs`): the one in front, while a button is down and it goes the way the pointer went, in the size it had. Not one that
  its program or the system moves meanwhile.
- `app/modes.js`: the modes as the menu gets them (tested in `tests/host-modes.test.mjs`, and in `tests/modes.test.mjs` with the settings
  window and two overlays).
- `app/take-over.js`: the switches from before each mode had its own, taken over into what is saved for the modes. Its head says what becomes of
  every setting there is (tested in `tests/take-over.test.mjs`, over many made-up stores).
- `tests/weather.test.mjs`: the weather's settings on every page, and that the frames follow it (`runtime/README.md`, Weather).
- `tests/standing.test.mjs`: where companions stand in made-up worlds (the real runtime on a
  pretend clock, without a browser).
- `app/offer.js`: when a companion makes its offer, and which click is the offer's (tested in
  `tests/offer.test.mjs`).
- `app/notice.js`: the notice that stays until somebody has clicked it (tested in `tests/notice.test.mjs` on a pretend clock, and in
  `tests/flashing-notice.test.mjs` on the real page).
- `app/settings.html`, `settings.js`, `settings.css` mount `ui/menu.js`. `app/window-look.js` gives the window the menu's look.
- `app/access.js`: the row for the Accessibility permission in Where companions go (macOS),
  which builds its own markup, its texts from the menu's (tested in `tests/access.test.mjs`);
  `app/pictures.js`: the one for the pictures on the desktop below it (tested in `tests/pictures.test.mjs`).
- `app/menu-rows.js`: what only the app can set, as plain data for a menu that draws it (tested in `tests/menu-rows.test.mjs`, and
  on the real page, pressed where it's drawn, in `tests/menu-host.test.mjs` and `tests/settings-rows.test.mjs`; the mouse and the keyboard for that are
  `tests/window-hands.mjs`). `tests/saved-settings.test.mjs` checks earlier settings after a restart.
- `app/store.js`: every page's view of the settings store (tested in `tests/store.test.mjs`; whose click opens the settings in
  `tests/clicks.test.mjs`).
- `app/made-host.js`: the menu's side of a person's own companions (tested in `tests/made-host.test.mjs`);
  `app/drops.js`: files dropped on the settings window before its menu is there; `app/closing.js`: the page
  before its window closes (tested in `tests/closing.test.mjs`); `app/tracked.js`: somebody's skins and
  animations as the menu gets them, so that a closing window waits for what is asked of them (tested in
  `tests/tracked.test.mjs`). `tests/made.test.mjs` tests all of it
  together, the settings window with two overlays, against `tests/fake-app.mjs`, `tests/drafts.test.mjs`
  the drawings somebody still works on, `tests/drawing.test.mjs` coloring one in the window, and
  `tests/skins.test.mjs` a skin for one, and `tests/animations.test.mjs` an animation.
- `app/languages.js`: the runtime's languages for every page (the system's, and each language's
  table from `i18n/`).
- `src-tauri/src/settings.rs`: the settings store and file (tested), `store_set`, and several values saved together (`commit`).
- `src-tauri/src/modes.rs`: the screen's mode, Wild's end, what became of the activity levels from before, and `change_modes` (tested).
- `src-tauri/src/snow.rs`: whether there can be snowballs, and snow for once, `snow_now` (tested).
- `src-tauri/src/panel.rs`: the settings window and its commands (`show_me` among them; the overlay
  answers with `shown`, `overlay/mod.rs`).
- `src-tauri/src/look.rs`: the look of the settings window around its page (tested): what is accepted, what is kept, and
  which ground it has when.
- `src-tauri/src/kept.rs`: a folder of files a person made, and all that can become of one of them. Two use it:
  `src-tauri/src/made.rs`, the companions, skins and animations: what such a file is, their limits, and the commands
  (tested, with a table of what each command does with whatever lies there), and `src-tauri/src/drafts.rs`, the drawings
  somebody still works on, and their commands (tested). What becomes of the deleted ones is tested in
  `src-tauri/src/deleted_tests.rs`, with a clock of its own.
- `src-tauri/src/save_as.rs`: a made one saved as a file where the person says: the proposed name, writing it there, and
  the system's window (all but the window tested).
- `src-tauri/src/overlay/`: one overlay per monitor and click-through (`mod.rs`), snapshots,
  worlds, full screen, staying on top and rebuilds (`desktop.rs`), wandering and dragging across
  (`transfer.rs`), whose the pressed button is and what is in the hand (`press.rs`), where a page takes clicks and for how long
  (`lease.rs`), when the person last worked (`work.rs`), a pause whose end was never told (`missed.rs`), Win32 window styles and
  the cursor (`windows.rs`), the AppKit counterpart
  (`macos.rs`: non-activating panels, their level and Spaces, click-through, the cursor).
- `src-tauri/src/macos/`: the app's other macOS pieces: the menu bar icon (`mod.rs`), being a menu bar app, or a regular one while
  the settings window is open, and giving the keyboard back when it closes (`front.rs`: when it is which is tested), Quit from the
  Dock (`dock_quit.rs`), the app's own menu (`menu.rs`), where the app bundle is (`place.rs`: the build
  output, Applications, a read-only volume, translocation), moving it into Applications
  (`moving.rs` the question, `installing.rs` putting the copy there, `handover.rs` from the old copy
  to the new one; the last two tested on made-up bundles), the Accessibility permission (`accessibility.rs`: whether it is given, asking
  for it, the offer) and the one for the pictures on the desktop (`desktop_pictures.rs`); only in the live test's build, drawing without the graphics
  card (`no_card.rs`). `src-tauri/Info.plist` (no
  Dock icon, the app's languages, why it asks for the files on the desktop) and `src-tauri/tauri.macos.conf.json` (the .app and the disk image, macOS 13 or
  newer, signed ad hoc unless a Developer ID is given) are merged in on macOS only.
- `src-tauri/src/system/`: what is on screen, idle time, lock and sleep, power and the display, one
  module per system behind the same functions (`mod.rs` documents them; `windows.rs` and
  `windows_session.rs`, the folder `macos/`). `spots.rs`: which spots inside apps are kept
  (`choose`), which windows are looked into (`order`), how often they are looked for, where a
  companion fits, and what in a window can be stood on (`window_spots`: boxes and every other free
  edge, from a window's elements as `Part`s with a `Role`), shared by every system. `lines.rs`: the lines of a window's text
  views, over as many passes as they take. `programs.rs`: which program each window is of, and
  which windows nobody may use. `widgets.rs`: where to stand on
  the desktop's widgets. `windows_apps/`:
  finding them through UI Automation on a thread of its own (`uia.rs`; `controls.rs` what each
  control is for the shared rules, a browser's own controls and web content; `page.rs` a web page's
  visible part, when switched on; `icons.rs`; `taskbar.rs`). When a page is read and whether a
  window counts as in front is shared (`spots::page_step`, `spots::Scroll`, `spots::join_page`,
  `Snapshot::web`), and so is when a window is asked whether another tab is in front (`tab.rs`). `macos/apps/`: the same through the Accessibility
  API (`ax.rs` the calls, `observe.rs` apps' notifications, `controls.rs` the walk and what each element is, `page.rs` web pages,
  `text.rs` lines, `icons.rs` desktop icons, `pictures.rs`, `address.rs` and `head.rs` the proportions of the pictures among them, `dock.rs` the Dock's icons).
  `macos/desktop_folder.rs`: whether the app may open the files on the desktop.
- `src-tauri/src/cast.rs`: who is on screen and on which monitor, saving it, and who goes to another monitor and when (pure, tested, also
  over hours on thousands of made-up desks: `cast_tests.rs`). `src-tauri/src/screens.rs`: how many belong on each monitor,
  neighbours, and from where to where somebody goes (pure, tested).
- `src-tauri/src/places.rs`: where companions go: the switches as `SpotRules` (the windows switched
  off and the pages switched on among them), and the list of apps that had a window on screen
  (tested); `windows_apps/exe_icon.rs` draws an app's icon for it.
- `src-tauri/src/test_commands.rs`: what a test asks of the running app (`COMPANIONS_DEBUG_DO`).
- `src-tauri/src/tray.rs`: the tray icon and its menu; `autostart.rs`: starting with the system.
- `src-tauri/src/texts.rs`: what the app writes itself, in the app's language (tested, also in
  `tests/texts.test.mjs`); `texts/keys.rs`: which texts those are.
- `src-tauri/src/updater.rs`: updates: the feed, the downloads, the quiet moment, the installer, the
  test switches; `updater/turns.rs`: when the app looks by itself, and that it doesn't when that is switched off;
  `updater/needs.rs`: whether the system is new enough for one. `updates.rs`: the update that waits, and
  when it may be installed (tested without a network). `macos/updating.rs` checks and exchanges Mac bundles, with `macos/exchange.js`
  for the exchange after authorization. `starts.rs` records whether the last starts went well.
- `src-tauri/src/identity.rs`: which copy this is (the release copy, and whether it updates
  itself, or a development copy with an identity of its own), decided once at start.
- `src-tauri/windows/hooks.nsh`: the installer's additions (closing a running copy, its language for
  the uninstaller, Start with Windows on uninstall).
- `scripts/stage.mjs`: puts what the app serves into `dist/` (`npm run stage`), of the two settings menus the one it shows, and `LICENSES.txt`
  among it; `scripts/crate-licenses.mjs`: the Rust crates in the app and their license texts, for a
  build of the app (`--crates`); `src-tauri/licenses/` has the texts of the crates published without
  one (both tested in `tests/stage.test.mjs`).
- `scripts/version.mjs`: the app's one version in five files (`npm run set-version`).
- `scripts/icons.mjs`: every icon from one drawing (Bit, the app's face, a pixel popping off its
  corner): `icons/` (icon.png, the PNG sizes, icon.ico with every small icon size, icon.icns) and
  the website's favicon; `--template` prints the menu bar's one-color rows for `macos/mod.rs`.
  `tests/icons.test.mjs` checks the files match the drawing. The Windows tray takes the .ico's
  picture for the screen's small icon size (`tray.rs`), so it stays sharp.
- A release's scripts, for the release workflow: `scripts/verify-update.mjs` (is this update one an
  installed copy takes?) and `latest-json.mjs`, which checks every update with it first;
  `release-files.mjs` (which files a release has, and how they go from job to job),
  `release-check.mjs`, `release-build.mjs`, `release-mac.mjs`, `release-sign.mjs`, `release-draft.mjs` and
  `release-trial.mjs`, one for each thing a job does (Releasing, above). Each has its tests in `tests/`, with
  keys, files and a GitHub made up in `tests/release-fixtures.mjs`; `tests/release-workflow.test.mjs`
  reads the workflow itself: which job gets which secret, and what else runs there.
- `src-tauri/src/geometry.rs`: the one rectangle type.
- `capabilities/overlay.json` and `capabilities/settings.json` allow each page only the commands
  it uses.
