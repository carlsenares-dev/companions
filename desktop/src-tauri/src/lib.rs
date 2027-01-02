//! The Companions desktop app: a transparent overlay on every monitor runs the shared runtime
//! (runtime/, engine/) in the world the system layer sees (windows, taskbars), clicks pass through
//! everywhere except on the companions, a tray icon opens the settings window, one settings
//! store (`settings.rs`) serves every page, and signed updates install themselves quietly
//! (`updater.rs`).

mod autostart;
mod cast;
mod drafts;
mod geometry;
mod identity;
mod instance;
mod installed;
mod kept;
#[cfg(test)]
mod deleted_tests;
#[cfg(test)]
mod kept_outside_tests;
mod look;
#[cfg(target_os = "macos")]
mod macos;
mod made;
#[cfg(test)]
mod made_kinds_outside;
#[cfg(test)]
mod made_outside_tests;
mod mistakes;
mod modes;
#[cfg(test)]
mod modes_outside_tests;
mod overlay;
mod panel;
mod places;
mod save_as;
mod screens;
mod settings;
mod snow;
mod starts;
mod system;
mod take_down;
mod test_commands;
mod texts;
mod tray;
mod updater;
mod updates;
#[cfg(test)]
mod updates_outside;

use std::path::PathBuf;
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, RunEvent};

use crate::drafts::Drafts;
use crate::identity::Identity;
use crate::installed::Installed;
use crate::made::Made;
use crate::overlay::Overlays;
use crate::save_as::SaveAs;
use crate::settings::Settings;

/// The id of every companion that comes with the app (`companions/index.json`, served with the
/// pages), so saved and requested ids can be checked. None if the list can't be read; then none of these is
/// filtered. The made ones come and go while the app runs: `made.rs` knows them, whatever became of this list.
struct Companions(Option<Vec<String>>);

impl Companions {
    fn of(app: &AppHandle) -> Companions {
        let asset = app.asset_resolver().get("companions/index.json".into());
        Companions(asset.and_then(|asset| serde_json::from_slice(&asset.bytes).ok()))
    }

    /// Whether there is such a companion now, one of the app's own or a made one: only those can be on screen.
    fn has(&self, made: &Made, id: &str) -> bool {
        if made::is_id(id) {
            return made.is_companion(id);
        }
        self.0.as_ref().is_none_or(|ids| ids.iter().any(|x| x == id))
    }
}

/// WebView2's browser arguments for every window of the app (they all share one browser, which
/// needs the same arguments from each). Tauri's defaults (no mini menu, no SmartScreen), plus two
/// that save memory (measured): the network service runs inside the browser process instead of
/// a process of its own (about 40 MB), and pages of one site share a renderer, so a second
/// monitor's overlay doesn't start another one (about 40 MB each). A renderer has one thread for all
/// its pages, so the settings window is of another site (`panel.rs`, `build`).
/// The place for what a page makes and soon throws away gets at most 8 MB for each half of it: it
/// grows by itself otherwise and stays that large, and a page that draws makes something in every frame.
/// Other systems ignore them.
pub(crate) const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
    --enable-features=NetworkServiceInProcess2 --process-per-site --js-flags=--max-semi-space-size=8";

/// What the app keeps, as far as a change of who there is, or of who is on screen, touches it. A
/// command takes it from the app; a test brings its own.
pub(crate) struct Parts<'a> {
    pub settings: &'a Settings,
    pub overlays: &'a Overlays,
    pub panel: &'a panel::Panel,
    pub made: &'a Made,
    pub companions: &'a Companions,
}

impl<'a> Parts<'a> {
    pub fn of(app: &'a AppHandle) -> Parts<'a> {
        Parts {
            settings: app.state::<Settings>().inner(),
            overlays: app.state::<Overlays>().inner(),
            panel: app.state::<panel::Panel>().inner(),
            made: app.state::<Made>().inner(),
            companions: app.state::<Companions>().inner(),
        }
    }

    /// Whether there is such a companion now (`Companions::has`).
    pub fn is_companion(&self, id: &str) -> bool {
        self.companions.has(self.made, id)
    }
}

pub(crate) fn is_companion(app: &AppHandle, id: &str) -> bool {
    Parts::of(app).is_companion(id)
}

/// A problem, for whoever started the app from a terminal (`to`: stderr). Where there is nothing to write
/// to it is in the debug log only (`eprintln!` would panic, and that ends the app).
pub(crate) fn complain(mut to: impl std::io::Write, entry: impl std::fmt::Display) {
    let _ = writeln!(to, "companions: {entry}");
}

/// A test can keep its settings, made companions and drafts in a folder of its own.
fn debug_config() -> Option<PathBuf> {
    std::env::var_os("COMPANIONS_DEBUG_CONFIG").filter(|d| !d.is_empty()).map(PathBuf::from)
}

/// What keeps the desktop watched; taken and dropped when the app quits (the watchers stop).
struct Watching(Mutex<Option<overlay::Running>>);

// release-build.mjs reads this same version from each executable without starting it.
// Keep the entire delimited string through link-time optimization.
#[cfg(any(not(debug_assertions), test))]
fn release_version() -> &'static str {
    let record = std::hint::black_box(concat!("Companions/version/", env!("CARGO_PKG_VERSION"), "\0"));
    record.strip_prefix("Companions/version/").unwrap().strip_suffix('\0').unwrap()
}

pub fn run() {
    mistakes::end_the_app();
    let mut context = tauri::generate_context!();
    #[cfg(not(debug_assertions))]
    {
        context.package_info_mut().version = release_version().parse().unwrap();
    }
    // Which copy this is, decided once and first: a copy that isn't installed gets an identifier
    // of its own here, before anything reads it (the single-instance lock, folders, webviews).
    let identity = identity::decide(context.config_mut());
    // The updater's test switches; the plugin reads its configuration when it starts.
    let updates = updater::Switches::apply(context.config_mut());
    let builder = tauri::Builder::default();
    // macOS: starting never takes the keyboard from the app you are in.
    #[cfg(target_os = "macos")]
    let builder = builder.activate_ignoring_other_apps(false).menu(macos::menu::create);
    // macOS: the process of a window's page ended: it loads again, and what an overlay's page held is let go
    // at once. (Windows: `overlay/windows.rs`.)
    #[cfg(target_os = "macos")]
    let builder = builder.on_web_content_process_terminate(|webview| {
        webview.state::<Overlays>().page_ended(&webview.state::<panel::Panel>(), webview.label(), true);
    });
    // Only in a build for the live test (`macos/no_card.rs`).
    #[cfg(all(target_os = "macos", feature = "live-test"))]
    let builder = match macos::no_card::plugin() {
        Some(plugin) => builder.plugin(plugin),
        None => builder,
    };
    // The plugin goes by app identifier. Live checks have independent folders even with
    // the same identifier, so there only the folder decides.
    let config = debug_config();
    let builder = if config.is_none() {
        builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| panel::open(app)))
    } else {
        builder
    };
    let app = builder
        // Updates are native only: no page has the updater's permissions.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(identity)
        .manage(Overlays::new(overlay::Config::from_env()))
        .manage(panel::Panel::default())
        .manage(places::Places::default())
        .manage(SaveAs::default())
        .manage(Installed::default())
        .invoke_handler(tauri::generate_handler![
            overlay::attach,
            #[cfg(target_os = "macos")]
            overlay::first_frame,
            overlay::made_ready,
            overlay::first_start,
            overlay::page_alive,
            overlay::set_hit_regions,
            overlay::set_capture,
            overlay::cover::watch_alone,
            overlay::wandered,
            overlay::failed,
            overlay::shown,
            overlay::debug_log,
            settings::store_set,
            made::made_save,
            made::made_delete,
            made::made_restore,
            made::made_deleted,
            drafts::draft_save,
            drafts::draft_delete,
            drafts::draft_restore,
            drafts::draft_deleted,
            save_as::save_as_file,
            panel::settings_attach,
            panel::settings_flush,
            panel::settings_sent,
            panel::settings_look,
            panel::set_on_screen,
            panel::set_hidden,
            modes::set_mode,
            modes::stay_in_wild,
            modes::change_modes,
            snow::snow_now,
            panel::set_start_with_windows,
            panel::open_settings,
            panel::app_icon,
            installed::installed_apps,
            installed::installed_app_icon,
            panel::open_source,
            panel::check_for_updates,
            panel::show_me,
            #[cfg(target_os = "macos")]
            macos::accessibility::accessibility_state,
            #[cfg(target_os = "macos")]
            macos::accessibility::ask_accessibility,
            #[cfg(target_os = "macos")]
            macos::desktop_pictures::desktop_pictures_state,
            #[cfg(target_os = "macos")]
            macos::desktop_pictures::ask_desktop_pictures,
        ])
        .setup(move |app| {
            let handle = app.handle();
            let dir = config.unwrap_or_else(|| {
                handle.path().app_config_dir().unwrap_or_else(|_| std::env::temp_dir().join("companions"))
            });
            let overlays = handle.state::<Overlays>();
            let log = overlays.logger();
            let report: Arc<dyn Fn(Value) + Send + Sync> = Arc::new(move |entry: Value| {
                if entry.get("problem").is_some() {
                    complain(std::io::stderr(), &entry);
                }
                log(entry);
            });
            let Some(only) = instance::Instance::start(&dir, &report) else { std::process::exit(0) };
            app.manage(only);
            // Before everything that can fail: a version that didn't start properly lately looks for an
            // update first (`starts.rs`). With a new one in place the app only ends, and starts again.
            if updater::repair(handle, &updates, &dir) {
                return Ok(());
            }
            let opened = Settings::open_with_panel(&dir, settings::Timing::default(), Arc::clone(&report), handle.state::<panel::Panel>().inner().clone());
            // What a person made is known before who is on screen is restored.
            let made = Made::open(&dir, Arc::clone(&report));
            let drafts = Drafts::open(&dir, report);
            made.clear_settings(&opened.settings);
            // What was chosen before there were modes, once. (Not saved: the next start tries it again.)
            if let Err(problem) = modes::begin(&opened.settings) {
                overlays.logger()(json!({ "kind": "mode", "problem": format!("the older settings didn't become modes: {problem}") }));
            }
            let companions = Companions::of(handle);
            let on_screen = cast::restore(opened.settings.get(cast::SAVED_KEY).as_deref(), |id| companions.has(&made, id));
            overlays.logger()(json!({
                "kind": "settings", "fresh": opened.fresh, "values": opened.settings.values().len(), "on_screen": on_screen.len(),
                "identity": handle.state::<Identity>().describe(),
            }));
            if opened.fresh {
                overlays.offer_hint(overlay::Hint { click: panel::CLICK_HINT, tray: tray::HINT });
            }
            if opened.settings.get(overlay::FLASHING_TOLD).is_none() {
                overlays.offer_notice(panel::FLASHING_NOTICE);
            }
            // Where companions go, before anything is looked at.
            overlays.set_places(|| places::rules(|k| opened.settings.get(k)));
            #[cfg(target_os = "macos")]
            macos::desktop_pictures::start(&opened.settings);
            app.manage(opened.settings);
            app.manage(made);
            app.manage(drafts);
            // macOS: a release copy outside Applications offers to move itself there; moving, it
            // quits now and the moved copy starts.
            #[cfg(target_os = "macos")]
            if !overlays.stays_behind() && macos::moving::offer(&handle.state::<Identity>(), &handle.state::<Settings>(), &dir, &*overlays.logger()) {
                handle.exit(0);
                return Ok(());
            }
            // macOS: a while after the companions appear, one offers the Accessibility permission
            // (spots inside apps), only while it isn't given: once, and once more for each time it is lost.
            #[cfg(target_os = "macos")]
            if let Some(offer) = macos::accessibility::offer(&handle.state::<Settings>()).filter(|_| !overlays.stays_behind()) {
                overlays.offer_once(offer);
            }
            app.manage(companions);
            app.manage(autostart::Autostart::new(handle));
            let running = overlay::open(handle, on_screen)?;
            app.manage(Watching(Mutex::new(Some(running))));
            tray::create(handle)?;
            panel::started(handle);
            #[cfg(target_os = "macos")]
            macos::dock_quit::start(handle);
            updater::start(handle, updates);
            test_commands::start(handle);
            // macOS: the copy it was moved from goes only now that this one runs.
            #[cfg(target_os = "macos")]
            macos::moving::arrived(handle, &dir);
            overlay::watch_input_windows()?;
            Ok(())
        })
        .build(context)
        .expect("Companions could not start");
    #[cfg(target_os = "macos")]
    let app = macos::front::start(app);
    app.run(|app, event| match event {
        // Only Quit ends the app: not the settings window closing, nor the overlays being
        // rebuilt for new monitors (for a moment there may be no window at all).
        RunEvent::ExitRequested { code: None, api, .. } => api.prevent_exit(),
        // Quit, and Windows ending the session (tao turns WM_ENDSESSION into this).
        RunEvent::Exit => {
            updater::started_well(app);
            // macOS: logging out, or another app that asks this one to quit, ends it through AppKit
            // (`terminate:`), which arrives only here. Like Quit Companions, that installs a waiting
            // update and the app stays closed (after Quit Companions nothing waits any more). The
            // settings page isn't asked any more: it could only answer after this.
            // Saved first: asking whether the update is still offered and unpacking it can take longer than
            // the end of a session waits.
            #[cfg(target_os = "macos")]
            {
                save_all(app);
                updater::ask_for_quit(app);
                updater::install_at_quit(app);
            }
            shut_down(app)
        }
        // macOS: the app opened again (Finder, Spotlight) while it runs opens the settings, as a
        // second launch does elsewhere (the single-instance plugin). So does a click on its icon in the Dock.
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => panel::open(app),
        _ => {}
    });
}

/// The app may end now: writes the settings, and waits for a made companion or a draft that is still being saved,
/// deleted or brought back. Not for longer than `Panel::quit_by` says, whatever the disk does.
pub(crate) fn save_all(app: &AppHandle) {
    save_with(app, |settings| {
        let _ = settings.flush(); // (what goes wrong is logged there)
    });
}

/// `save_all`, with `write` for the last write of the settings. Whether everything was done in time.
fn save_with(app: &AppHandle, write: fn(&Settings)) -> bool {
    let saving = app.clone();
    let save = move || {
        write_all(saving.try_state::<Settings>().as_deref(), saving.try_state::<Made>().as_deref(), write);
        // Last: a draft that hangs keeps neither the settings nor a companion waiting.
        if let Some(drafts) = saving.try_state::<Drafts>() {
            drafts.finish();
        }
        // And what a person just said where to save: the thing itself is kept here all the same.
        saving.state::<SaveAs>().finish();
    };
    match within(app.state::<panel::Panel>().quit_by(), save.clone()) {
        Ok(true) => true,
        Ok(false) => {
            app.state::<Overlays>().logger()(json!({ "kind": "quit", "problem": "the disk took too long: what was still being saved may be lost" }));
            false
        }
        // No thread to be had: then without the limit.
        Err(_) => {
            save();
            true
        }
    }
}

/// The settings come first too, so a companion's change that hangs doesn't keep them from being written. That
/// change can change them once more (who is on screen).
fn write_all(settings: Option<&Settings>, made: Option<&Made>, write: fn(&Settings)) {
    if let Some(settings) = settings {
        let _ = settings.flush();
    }
    let _no_change = made.map(Made::hold);
    if let Some(settings) = settings {
        write(settings);
    }
}

/// Does `work` on a thread of its own and waits for it until `by`: whether it was done by then. If not, it goes
/// on, for as long as the app is there.
fn within(by: Instant, work: impl FnOnce() + Send + 'static) -> std::io::Result<bool> {
    let (done, finished) = mpsc::channel();
    std::thread::Builder::new().name("companions-quitting".into()).spawn(move || {
        work();
        let _ = done.send(());
    })?;
    Ok(finished.recv_timeout(by.saturating_duration_since(Instant::now())).is_ok())
}

/// How long the app waits at most for the watchers' threads to end when it quits.
const WATCHERS_STOP: Duration = Duration::from_millis(500);

/// Saves what is left and stops the settings' writer, the watchers, the cursor tracker and the tick.
fn shut_down(app: &AppHandle) {
    let saved = save_with(app, Settings::close);
    let overlays = app.state::<Overlays>();
    overlays.stop();
    // Dropping them waits for their threads, and one of those may be waiting for this one, the UI thread
    // (`SetWindowLongPtrW` on Windows). So not for ever: the app ends all the same.
    if let Some(watching) = app.try_state::<Watching>() {
        let running = watching.0.lock().unwrap_or_else(|e| e.into_inner()).take();
        let _ = within(Instant::now() + WATCHERS_STOP, move || drop(running));
    }
    overlays.logger()(json!({ "kind": "quit" }));
    overlays.finish_log();
    // Last: after an update the new app is started as soon as this returns.
    if let (true, Some(only)) = (saved, app.try_state::<instance::Instance>()) {
        only.release();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_version_read_from_the_program_matches_the_release_configuration() {
        let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(config["version"], release_version());
    }

    #[test]
    fn work_that_hangs_is_not_waited_for_longer_than_its_limit() {
        let start = Instant::now();
        assert!(within(start + Duration::from_secs(20), || {}).unwrap());
        assert!(start.elapsed() < Duration::from_secs(10), "done is done");

        let (free, held) = mpsc::channel::<()>();
        let start = Instant::now();
        let hangs = move || {
            let _ = held.recv();
        };
        assert!(!within(start + Duration::from_millis(50), hangs).unwrap());
        assert!(start.elapsed() >= Duration::from_millis(50) && start.elapsed() < Duration::from_secs(10));
        drop(free);
        assert!(!within(start, || std::thread::sleep(Duration::from_millis(50))).unwrap(), "its limit is over already");
    }

    #[test]
    fn a_problem_with_nowhere_to_write_it_ends_nothing() {
        struct Closed;
        impl std::io::Write for Closed {
            fn write(&mut self, _: &[u8]) -> std::io::Result<usize> {
                Err(std::io::ErrorKind::BrokenPipe.into())
            }
            fn flush(&mut self) -> std::io::Result<()> {
                Err(std::io::ErrorKind::BrokenPipe.into())
            }
        }
        complain(Closed, json!({ "problem": "damaged" }));
        let mut written = Vec::new();
        complain(&mut written, json!({ "problem": "damaged" }));
        assert_eq!(written, b"companions: {\"problem\":\"damaged\"}\n");
    }
}
