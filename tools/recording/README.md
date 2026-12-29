# Runtime recordings

`node tools/recording.mjs --out /tmp/recording.ndjson` plays all seven scenes for ten pretend minutes each. `--scene <name>` selects a scene and can be repeated. `--list` lists the names. The clock runs at 30 frames a second. Each scene starts in a fresh Node process with fixed seeds, UTC wall time and a fixed viewport. The snow scene starts with two individual settings in storage.

`node tools/recording.mjs --compare /tmp/recording.ndjson` plays the scenes from that file against the current tree. `node tools/recording.mjs --before <commit>` extracts an available Git commit to a temporary directory and compares the same scenes against both trees. A difference exits with status 1 and prints the first changed field and the surrounding frame lines. Keep recordings outside the repository.

| Scene | Setup and events exercised |
|---|---|
| `lively-active` | Lively, active person, four companions, gatherings often. Show me asks for a party, duel, evil spell and bug. Bit travels from the browser window to the writer window. |
| `normal-idle` | Normal, idle person, twelve companions, gatherings sometimes. |
| `calm-away` | Calm, away person, two companions, gatherings sometimes. A nap and shared bed use the real nap and bed-sharing code, with the companions placed within reach of each other. |
| `chill-snow` | Chill, idle person, four companions, snow. Bit has Lively and Chromie has Still. At five minutes the screen changes to Normal, then Chromie gets a Show me. |
| `background-active` | Background, active person, two companions, gatherings never. A skin choice is saved during play. |
| `page-default` | The website's empty options choose Bit and Calm. |
| `page-scene` | The page asks for its own cast, size, pace and looks. |

Timing and first occurrences are printed to standard error. Each scene's first line records the state at creation. The file groups changed frame lines into one-second blocks, each with a SHA-256 digest and byte length. Comparison can skip equal blocks. Frame rows contain state changes and ordered events since the preceding frame. The random entries contain each value in full and its source file and function where available. Positions preserve changes down to a billionth of a screen pixel. The picture fingerprints include canvas operations and offscreen canvases.

The website scenes use the embed's option selection and a fixed page geometry fixture. This is a Node capture of runtime state and paint commands. Browser layout, rasterization, Web Audio and the operating system compositor are outside the capture. The runtime currently represents sound through visual effects such as the party beat. The harness also records HTML audio playback requests if made.
