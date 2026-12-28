//! For the tests: the pages between which the live checks of another tab in front switch (`live_another_tab_in_front`, in
//! `macos/apps/tab_switch.rs` and in `windows_apps/tab_switch.rs`).

/// Fields and buttons with room above them, and at the left two links that open another tab in front.
pub const LINES: &str = r#"<!doctype html><meta charset="utf-8"><title>Lines</title>
<style>body { margin: 0; font: 24px sans-serif } main { width: 500px; margin: 140px auto }
input, button { display: block; box-sizing: border-box; width: 500px; height: 60px; margin: 0 0 160px; border: 3px solid #333; font: inherit }
a { position: absolute; left: 0; width: 120px; height: 60px; background: #ccc }</style>
<a style="top: 0" href="none.html" target="_blank">None</a><a style="top: 80px" href="counts.html" target="_blank">Counts</a>
<main><input value="One"><button>Two</button><input value="Three"><button>Four</button><input value="Five"></main>
"#;
pub const NONE: &str = r#"<!doctype html><meta charset="utf-8"><title>None</title>"#;
/// The same lines under a title that is another one every second.
pub const COUNTS: &str = "<script>let n = 0; setInterval(() => { document.title = `Lines ${++n}` }, 1000)</script>";
