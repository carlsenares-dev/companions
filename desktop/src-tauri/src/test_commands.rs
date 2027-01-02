//! Commands for tests (`tests/live/`): with `COMPANIONS_DEBUG=log` and `COMPANIONS_DEBUG_DO=<file>`
//! the app does what each line added to that file says, one JSON object a line, and logs it
//! (`{"kind":"command"}`), so a test can ask for one thing at a time and read in the log what came of
//! it. Only a development copy listens (`identity.rs`; the test's own build is one), and only with
//! both variables there when it starts: the app people install never looks for the file. The commands can do no more
//! than a person at the computer, or a disk that takes its time (`Stall`).
//! What happens in the settings window goes through its page, as the mouse and the keyboard do there
//! (`app/by-hand.js`), and the page logs whether it could (`{"kind":"settings_did"}`).

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use serde::Deserialize;
use serde_json::json;
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::drafts::Drafts;
use crate::identity::Identity;
use crate::made::Made;
use crate::overlay::Overlays;
use crate::panel::{self, Hand};

/// How often the file is looked at.
const EVERY: Duration = Duration::from_millis(100);
/// Bytes read at a look, and kept of a line that isn't whole yet: many times what commands need.
const MOST: usize = 64 * 1024;
/// Bytes of a file a test drops: many times what a player skin has.
const MOST_DROPPED: u64 = 64 * 1024;
/// How long a change that runs already may keep `Stall` waiting.
const STALLS_WITHIN: Duration = Duration::from_secs(5);

#[derive(Debug, PartialEq, Deserialize)]
#[serde(tag = "do", rename_all = "camelCase", deny_unknown_fields)]
enum Command {
    /// `id` goes now to a place of its choosing on `to`: a window, taskbar or surface as the world
    /// names it (`win:1f`, `floor`). The page logs whether it found one (`{"kind":"go"}`).
    Go { id: String, to: String },
    /// Show me: `id` does `key`, asked of the overlays; `from_settings`: through the settings
    /// window's page, as its button does (the window has to be open).
    #[serde(rename_all = "camelCase")]
    ShowMe {
        id: String,
        key: String,
        #[serde(default)]
        from_settings: bool,
    },
    /// The settings window opens, as from the tray.
    OpenSettings,
    CloseSettings,
    MinimizeSettings,
    /// The file `file` is dropped on the open settings window. Its page gets a drop as from the system,
    /// with the file in it; whether the web view hands one over from the system isn't in this.
    Drop { file: PathBuf },
    /// The control of the open settings window that its page calls `on` is clicked (`data-focus`:
    /// `made:delete`, `roster:bit`).
    Press { on: String },
    /// `text` is typed into the field `into` of the open settings window, in place of what is there. The
    /// field isn't left, so nothing says yet that the person is done. Its page is busy for `busy` ms after that.
    Type {
        into: String,
        text: String,
        #[serde(default)]
        busy: u32,
    },
    /// What the open settings window says: the title of its page and its notices, and whether the system tells the
    /// page that nobody can see it. `drawn`: not now, but when the page draws its next picture, which it doesn't
    /// while the system doesn't draw the window.
    Look {
        #[serde(default)]
        drawn: bool,
    },
    /// For `ms` ms the app keeps nothing a person makes: what a page asks to save, delete or bring back in that time, a
    /// companion, a skin, an animation or a draft, is done and answered only after it, as with a disk that takes its time.
    /// It holds when this is logged, and its end is logged too (`{"kind":"stall","over":true}`).
    Stall { ms: u32 },
    /// The tray's Hide everyone, or Show everyone while they are hidden.
    Pause,
    /// Quit Companions, as from the tray.
    Quit,
}

/// Whether this copy takes commands at all: never the app people install, whatever it is started with.
fn listens(release: bool, logging: bool) -> bool {
    !release && logging
}

/// Follows the file, if the switches ask for it. Once, at start.
pub fn start(app: &AppHandle) {
    let Some(path) = std::env::var_os("COMPANIONS_DEBUG_DO").filter(|p| !p.is_empty()).map(PathBuf::from) else { return };
    if !listens(app.state::<Identity>().release(), app.state::<Overlays>().logging()) {
        return;
    }
    let app = app.clone();
    let _ = std::thread::Builder::new().name("companions-test-commands".into()).spawn(move || {
        let mut lines = Lines::new(path);
        loop {
            std::thread::sleep(EVERY);
            for line in lines.added() {
                let result = serde_json::from_str::<Command>(&line).map_err(|e| e.to_string()).and_then(|command| run(&app, command));
                app.state::<Overlays>().logger()(json!({ "kind": "command", "line": line, "error": result.err() }));
            }
        }
    });
}

fn run(app: &AppHandle, command: Command) -> Result<(), String> {
    let known = |id: &str| if crate::is_companion(app, id) { Ok(()) } else { Err(format!("{id} is not a companion")) };
    match command {
        Command::Go { id, to } => {
            known(&id)?;
            app.state::<Overlays>().go(&id, &to)
        }
        Command::ShowMe { id, key, from_settings: true } => {
            known(&id)?;
            panel::try_show_me(app, &id, &key)
        }
        Command::ShowMe { id, key, from_settings: false } => {
            known(&id)?;
            // Its answer is in the log (`{"kind":"shown"}`).
            app.state::<Overlays>().show_me(&id, &key, None, None).map(|_| ())
        }
        Command::OpenSettings => {
            panel::open(app);
            Ok(())
        }
        Command::CloseSettings => settings_window(app)?.close().map_err(|e| e.to_string()),
        Command::MinimizeSettings => settings_window(app)?.minimize().map_err(|e| e.to_string()),
        Command::Drop { file } => panel::by_hand(app, dropped(&file)?),
        Command::Press { on } => panel::by_hand(app, Hand::Press { on }),
        Command::Type { into, text, busy } => panel::by_hand(app, Hand::Type { into, text, busy }),
        Command::Look { drawn } => panel::by_hand(app, Hand::Look { drawn }),
        Command::Stall { ms } => stalls(app, Duration::from_millis(ms.into())),
        Command::Pause => {
            crate::tray::set_hidden(app, !app.state::<Overlays>().is_paused());
            Ok(())
        }
        Command::Quit => {
            crate::tray::quit_app(app);
            Ok(())
        }
    }
}

/// Returns when it holds.
fn stalls(app: &AppHandle, time: Duration) -> Result<(), String> {
    let (app, (begins, begun)) = (app.clone(), mpsc::channel());
    let stalling = move || {
        stall(&app.state::<Made>(), &app.state::<Drafts>(), time, || {
            let _ = begins.send(());
        });
        app.state::<Overlays>().logger()(json!({ "kind": "stall", "over": true }));
    };
    std::thread::Builder::new().name("companions-stalling".into()).spawn(stalling).map_err(|e| e.to_string())?;
    begun.recv_timeout(STALLS_WITHIN).map_err(|_| "a change before it isn't through".into())
}

fn stall(made: &Made, drafts: &Drafts, time: Duration, begins: impl FnOnce()) {
    let _nothing_made = made.hold();
    let _nor_drawn = drafts.hold();
    begins();
    std::thread::sleep(time);
}

fn settings_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window(panel::LABEL).ok_or_else(|| "the settings window is not open".into())
}

/// A file as the page gets it: its name and what is in it.
fn dropped(file: &Path) -> Result<Hand, String> {
    let name = file.file_name().ok_or("not a file's name")?.to_string_lossy().into_owned();
    let mut bytes = Vec::new();
    File::open(file).and_then(|f| f.take(MOST_DROPPED + 1).read_to_end(&mut bytes)).map_err(|e| format!("{name}: {e}"))?;
    if bytes.len() as u64 > MOST_DROPPED {
        return Err(format!("{name} is bigger than {MOST_DROPPED} bytes"));
    }
    Ok(Hand::Drop { name, bytes })
}

/// The lines added to a file since the last look: whole lines only (one still being written comes
/// with a later look), and none while the file isn't there. Never more than `MOST` of it is held; of
/// a longer line only the end is left, which is no command.
struct Lines {
    path: PathBuf,
    read: u64,
    rest: Vec<u8>,
}

impl Lines {
    fn new(path: impl AsRef<Path>) -> Lines {
        Lines { path: path.as_ref().to_path_buf(), read: 0, rest: Vec::new() }
    }

    fn added(&mut self) -> Vec<String> {
        let Ok(mut file) = File::open(&self.path) else { return Vec::new() };
        let mut new = Vec::new();
        if file.seek(SeekFrom::Start(self.read)).is_err() || file.take(MOST as u64).read_to_end(&mut new).is_err() {
            return Vec::new();
        }
        self.read += new.len() as u64;
        self.rest.extend(new);
        let Some(end) = self.rest.iter().rposition(|&b| b == b'\n') else {
            if self.rest.len() > MOST {
                self.rest.clear();
            }
            return Vec::new();
        };
        let whole: Vec<u8> = self.rest.drain(..=end).collect();
        String::from_utf8_lossy(&whole).lines().map(str::trim).filter(|l| !l.is_empty()).map(String::from).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::sync::Arc;
    use std::time::Instant;

    fn parse(line: &str) -> Result<Command, serde_json::Error> {
        serde_json::from_str(line)
    }

    #[test]
    fn the_app_people_install_takes_no_commands() {
        assert!(!listens(true, true) && !listens(true, false));
        assert!(listens(false, true) && !listens(false, false));
    }

    #[test]
    fn a_line_is_one_command() {
        assert_eq!(parse(r#"{"do":"go","id":"bit","to":"win:1f"}"#).unwrap(), Command::Go { id: "bit".into(), to: "win:1f".into() });
        assert_eq!(
            parse(r#"{"do":"showMe","id":"bit","key":"jetpack"}"#).unwrap(),
            Command::ShowMe { id: "bit".into(), key: "jetpack".into(), from_settings: false }
        );
        assert_eq!(
            parse(r#"{"do":"showMe","id":"bit","key":"hook","fromSettings":true}"#).unwrap(),
            Command::ShowMe { id: "bit".into(), key: "hook".into(), from_settings: true }
        );
        assert_eq!(parse(r#"{"do":"openSettings"}"#).unwrap(), Command::OpenSettings);
        assert_eq!(parse(r#"{"do":"drop","file":"skins/Nova.png"}"#).unwrap(), Command::Drop { file: "skins/Nova.png".into() });
        assert_eq!(parse(r#"{"do":"press","on":"made:delete"}"#).unwrap(), Command::Press { on: "made:delete".into() });
        assert_eq!(parse(r#"{"do":"type","into":"made:name","text":"Ada"}"#).unwrap(), Command::Type { into: "made:name".into(), text: "Ada".into(), busy: 0 });
        let slow = parse(r#"{"do":"type","into":"made:name","text":"Ada","busy":1500}"#).unwrap();
        assert_eq!(slow, Command::Type { into: "made:name".into(), text: "Ada".into(), busy: 1500 });
        assert_eq!(parse(r#"{"do":"look"}"#).unwrap(), Command::Look { drawn: false });
        assert_eq!(parse(r#"{"do":"look","drawn":true}"#).unwrap(), Command::Look { drawn: true });
        assert_eq!(parse(r#"{"do":"minimizeSettings"}"#).unwrap(), Command::MinimizeSettings);
        assert_eq!(parse(r#"{"do":"stall","ms":8000}"#).unwrap(), Command::Stall { ms: 8000 });
        assert_eq!(parse(r#"{"do":"pause"}"#).unwrap(), Command::Pause);
        assert_eq!(parse(r#"{"do":"quit"}"#).unwrap(), Command::Quit);
        assert!(parse(r#"{"do":"go","id":"bit"}"#).is_err(), "a part is missing");
        assert!(parse(r#"{"do":"dance"}"#).is_err());
        assert!(parse("quit").is_err());
    }

    #[test]
    fn what_is_asked_of_a_stalling_app_is_done_after_it() {
        const ID: &str = "my-aaaaaaaaaaaa";
        const DRAFT: &str = r#"{"format":"companion-draft","version":1,"name":null,"was":null,"source":{"plan":"free","by":1}}"#;
        const TIME: Duration = Duration::from_millis(300);
        let config = std::env::temp_dir().join(format!("companions-stall-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&config);
        let (made, drafts) = (Made::open(&config, Arc::new(|_| {})), Drafts::open(&config, Arc::new(|_| {})));
        std::thread::scope(|scope| {
            let (begins, begun) = mpsc::channel();
            let (made, drafts) = (&made, &drafts);
            scope.spawn(move || stall(made, drafts, TIME, || begins.send(Instant::now()).unwrap()));
            let since = begun.recv().unwrap();
            let saved = scope.spawn(move || {
                crate::drafts::outside::save(drafts, &panel::Panel::default(), ID, DRAFT, 0).unwrap();
                since.elapsed()
            });
            assert!(made.whole().files.is_empty() && since.elapsed() < TIME, "what is there can be read meanwhile");
            assert!(saved.join().unwrap() >= TIME);
        });
        assert_eq!(drafts.whole().files.len(), 1);
        std::fs::remove_dir_all(&config).unwrap();
    }

    #[test]
    fn a_dropped_file_comes_with_its_name_and_only_a_small_one() {
        let path = std::env::temp_dir().join(format!("companions-dropped-{}.png", std::process::id()));
        std::fs::write(&path, [137, 80, 78, 71]).unwrap();
        let name = path.file_name().unwrap().to_string_lossy().into_owned();
        assert_eq!(dropped(&path), Ok(Hand::Drop { name, bytes: vec![137, 80, 78, 71] }));
        std::fs::write(&path, vec![0; MOST_DROPPED as usize]).unwrap();
        assert!(dropped(&path).is_ok());
        std::fs::write(&path, vec![0; MOST_DROPPED as usize + 1]).unwrap();
        assert!(dropped(&path).unwrap_err().contains("bigger"));
        std::fs::remove_file(&path).unwrap();
        assert!(dropped(&path).is_err(), "it is gone");
    }

    #[test]
    fn lines_come_once_and_whole() {
        let path = std::env::temp_dir().join(format!("companions-commands-{}", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let mut lines = Lines::new(&path);
        assert!(lines.added().is_empty(), "no file yet");
        let mut file = std::fs::File::create(&path).unwrap();
        write!(file, "one\ntw").unwrap();
        assert_eq!(lines.added(), ["one"]);
        assert!(lines.added().is_empty());
        write!(file, "o\r\n\nthree\n").unwrap();
        assert_eq!(lines.added(), ["two", "three"]);
        assert!(lines.added().is_empty());
        drop(file);
        std::fs::remove_file(&path).unwrap();
    }

    #[test]
    fn a_file_of_anything_is_read_in_pieces() {
        let path = std::env::temp_dir().join(format!("companions-commands-long-{}", std::process::id()));
        let long = "x".repeat(5 * MOST);
        std::fs::write(&path, format!("{long}\none\n")).unwrap();
        let mut lines = Lines::new(&path);
        let mut found = Vec::new();
        for _ in 0..8 {
            found.extend(lines.added());
            assert!(lines.rest.len() <= MOST, "{} bytes kept", lines.rest.len());
        }
        assert_eq!(found.last().map(String::as_str), Some("one"), "and goes on after it");
        assert!(found[0].len() <= 2 * MOST && parse(&found[0]).is_err());
        std::fs::remove_file(&path).unwrap();
    }
}
