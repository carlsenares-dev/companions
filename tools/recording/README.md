# Runtime recordings

`node tools/recording.mjs --out /tmp/recording.ndjson` plays all thirty scenes for ten pretend minutes each. `--scene <name>` selects a scene and can be repeated. `--list` lists the names. The clock runs at 30 frames a second. Each scene starts in a fresh Node process with fixed seeds, UTC wall time and a fixed viewport. The Chill snow scene starts with two individual settings in storage.

`node tools/recording.mjs --compare /tmp/recording.ndjson` plays the scenes from that file against the current tree. `node tools/recording.mjs --before <commit>` extracts an available Git commit to a temporary directory and compares the same scenes against both trees. A difference exits with status 1 and prints the first changed field and the surrounding frame lines. Keep recordings outside the repository.

Add `--web-records` to use the website's lightweight action records for the current tree.

`node tools/recording.mjs --digest` prints a line for every ten seconds of each scene in place of the recording: `digest <scene> <second> <hash> <random numbers so far>`. Two trees that aren't in one checkout, or are played on another computer, are compared by these lines; the full recordings then say what it is.

| Scene | Setup and events exercised |
|---|---|
| `lively-active` | Lively, active person, four companions, gatherings often. Show me asks for a party, duel, evil spell and bug. Bit travels from the browser window to the writer window. |
| `normal-idle` | Normal, idle person, twelve companions, gatherings sometimes. |
| `calm-away` | Calm, away person, two companions, gatherings sometimes. A nap and shared bed use the real nap and bed-sharing code, with the companions placed within reach of each other. |
| `chill-snow` | Chill, idle person, four companions, snow. Bit has Lively and Chromie has Still. At five minutes the screen changes to Normal, then Chromie gets a Show me. |
| `background-active` | Background, active person, two companions, gatherings never. A skin choice is saved during play. |
| `moving-text` | A window with text moves, fills the screen and shrinks again with keepFree on. The host carries Bit, requests a monitor crossing and picks up Clawd. |
| `friends` | A panda topples, Lag replies, Santa checks a list. Show me asks for basketball, babies, a bed, pointer play, habits, a glitch and Termi alone. |
| `wake-up` | Pocket bed, a dream, an alarm on the hour, snow, a win for lion armor, hanging and hovering. The win is supplied to the armor via the duel interface. |
| `snow-at-play` | On deep snow a hand sets two snowballs on the writer window. Bit waits nearby to bring a gift. |
| `duel-help` | Repeated duels with Ares available to help Aphrodite, an evil spell and room made for a game. |
| `called-in` | Byte rides a shaken window and can help Bit in a duel against Ares. Santa reads his list with Krampus there while Bit is evil. |
| `clear-floor` | Byte speaks the first hint. With the floor clear, Byte has room to help Bit in repeated duels against Ares. |
| `snow-for-one` | Bit near a hand-built snowman, with drifts deep enough to build another. |
| `page-default` | The website's empty options choose Bit and Calm. |
| `page-scene` | The page asks for its own cast, size, pace and looks. |

On a screen with a mode. Nobody has chosen an activity level there.

| Scene | Setup and events exercised |
|---|---|
| `mode-ambient` | Four companions, nobody at the computer: naps, and somebody comes back after seven minutes. |
| `mode-ambient-busy` | Twelve companions, active person, the pointer beside each of them in turn. Pointer play in Ambient is switched on, then off again in the middle. |
| `mode-ambient-windows` | A window with text moves, fills the screen and shrinks. One is carried to another screen and comes back. Snow is switched on for Ambient. |
| `mode-relaxed` | Five companions, resting pointer, snow as the mode has it. |
| `mode-relaxed-busy` | Twelve companions, active person, one on another screen for a while, and a game asked for. |
| `mode-lively` | Six companions, active person: the first party, a duel, an evil spell and a bug asked for. |
| `mode-lively-idle` | Twelve companions, idle person, snow with more of it, resting pointer. |
| `mode-wild` | Four companions, active person: parties, duels, basketball by their clocks. |
| `mode-wild-gods` | Four gods and four others with snow: last resorts, helpers, an evil spell. |
| `mode-own` | Relaxed on the screen, and companions of their own in Wild, Lively, Ambient and at Still. |
| `mode-own-wild` | Wild on the screen, and companions of their own in Relaxed, Ambient, Lively and at Still. |
| `mode-switches` | Wild with switches saved before: parties and pointer play off for everyone, habits, attacks and fights off for some. Fights go off and on again in the middle. |
| `mode-louder` | From Ambient to Relaxed, gently to Lively, then to Wild. |
| `mode-calmer` | From Wild to Ambient in the middle of a duel, back, gently to Relaxed in the middle of an evil spell, and down step by step. |
| `mode-one` | Single companions change to another mode in the middle of a duel and of an evil spell, to Still and back, then the screen changes, too. |

Timing, first occurrences and the names of actions observed in trees with action records are printed to standard error. These names do not enter the frame data. Each scene's first line records the state at creation. The file groups changed frame lines into one-second blocks, each with a SHA-256 digest and byte length. Comparison can skip equal blocks. Frame rows contain state changes and ordered events since the preceding frame. The random entries contain each value in full and its source file and function where available. Positions preserve changes down to a billionth of a screen pixel. The picture fingerprints include canvas operations and offscreen canvases.

The website scenes use the embed's option selection and a fixed page geometry fixture. This is a Node capture of runtime state and paint commands. Browser layout, rasterization, Web Audio and the operating system compositor are outside the capture. The runtime currently represents sound through visual effects such as the party beat. The harness also records HTML audio playback requests if made.
