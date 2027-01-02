//! Updates, quiet and automatic. A minute after start, and then every few hours, the app reads
//! the latest release's `latest.json` (`plugins.updater` in tauri.conf.json), unless "Check for updates automatically" is
//! switched off (`updater/turns.rs`). A newer version is
//! downloaded in the background and its signature checked against the public key there: an
//! installer that isn't signed with the release key, or signed for another version, is refused.
//! It installs at a quiet moment: nobody has used the computer for a few minutes, nothing is full
//! screen (unless "Also in full screen" keeps the companions there), the settings window is
//! closed, nobody chose Hide everyone and the session isn't locked. Or at Quit, or when the user
//! picks the tray's "Install update" item, which appears once it is ready. While it waits, the
//! app goes on looking, and before it installs it is still what the feed offers (`updates.rs`).
//! On Windows Tauri's
//! installer then runs in passive mode (a progress bar, no questions) and starts the app again
//! (not after Quit). On macOS the plugin verifies the bytes and `macos/updating.rs` checks
//! the running bundle again after unpacking, then exchanges it and restarts unless quitting.
//! Settings live outside the app's folder and are saved first. Background failures go to
//! the log and the next look comes later. On macOS an install chosen in the menu also shows
//! an alert if it fails.
//!
//! A release that needs a newer system than this computer has isn't one for it (`updater/needs.rs`).
//!
//! Only a release copy that can replace itself updates itself (`identity.rs`: on Windows its exe
//! sits next to the installer's `uninstall.exe` in the registered folder; on macOS a release bundle that isn't on a
//! read-only volume or translocated), so a development build never replaces itself with a
//! release. The pages have no updater permissions: everything happens here.
//!
//! Test switches (environment variables):
//! - `COMPANIONS_DEBUG_UPDATER=<url>`: read this `latest.json` instead, from any copy. Plain http
//!   only on this computer (127.0.0.1, ::1 or localhost). The signature is checked the same way.
//!   A copy that isn't an installed one looks, but downloads and installs nothing (`may_replace`).
//!   An address that can't be used turns updates off for the run (never the real releases).
//! - `COMPANIONS_DEBUG_QUIET=<seconds>`: how long the computer must be idle (default 5 minutes).

pub mod needs;
pub mod turns;

use std::net::IpAddr;
use std::path::Path;
use std::sync::mpsc;
use std::time::{Duration, Instant, SystemTime};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, Url};
use tauri_plugin_updater::{Error, Update, Updater, UpdaterExt};

use crate::identity::{self, Identity};
use crate::overlay::{self, Overlays};
use crate::panel;
use crate::settings::{self, Settings};
use crate::starts::{self, Starts};
use crate::tray;
use crate::updates::{Feed, Incompatible, Installed, Moment, Offer, Outside, Shown, Updates, When, ASK_AT_QUIT};

/// How long nobody must have used the computer before an update installs on its own.
const QUIET: Duration = Duration::from_secs(5 * 60);
/// A look or a download has failed when nothing has come for this long.
const STALLED: Duration = Duration::from_secs(20);

const ENDPOINT_SWITCH: &str = "COMPANIONS_DEBUG_UPDATER";
const QUIET_SWITCH: &str = "COMPANIONS_DEBUG_QUIET";

/// The test switches, read once before the app is built (the plugin reads its configuration
/// when it starts).
pub struct Switches {
    quiet: Duration,
    /// `COMPANIONS_DEBUG_UPDATER` is set (any copy updates then).
    redirected: bool,
    /// `COMPANIONS_DEBUG_UPDATER` is set but can't be used: no updates in this run.
    problem: Option<String>,
}

impl Switches {
    /// Reads the switches and points the updater's configuration at the test address, if any.
    pub fn apply(config: &mut tauri::Config) -> Switches {
        let var = |name: &str| std::env::var(name).ok().map(|v| v.trim().to_string()).filter(|v| !v.is_empty());
        let quiet = var(QUIET_SWITCH)
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|s| s.is_finite() && *s >= 0.0)
            .map_or(QUIET, Duration::from_secs_f64);
        let Some(address) = var(ENDPOINT_SWITCH) else {
            return Switches { quiet, redirected: false, problem: None };
        };
        let problem = redirect(config, &address).err().map(|why| format!("{ENDPOINT_SWITCH}={address}: {why}"));
        Switches { quiet, redirected: true, problem }
    }
}

/// Makes `address` the only endpoint; plain http (allowed only for this computer) needs the
/// plugin's insecure-transport flag, which is set only then.
fn redirect(config: &mut tauri::Config, address: &str) -> Result<(), String> {
    let url = Url::parse(address).map_err(|e| e.to_string())?;
    let insecure = transport(&url)?;
    let Some(Value::Object(updater)) = config.plugins.0.get_mut("updater") else {
        return Err("tauri.conf.json has no updater configuration".into());
    };
    updater.insert("endpoints".into(), json!([url.as_str()]));
    if insecure {
        updater.insert("dangerousInsecureTransportProtocol".into(), json!(true));
    }
    Ok(())
}

/// Whether the address may be used, and whether it is plain http.
fn transport(url: &Url) -> Result<bool, String> {
    match url.scheme() {
        "https" => Ok(false),
        "http" if is_loopback(url) => Ok(true),
        "http" => Err("plain http only on this computer (127.0.0.1, ::1 or localhost)".into()),
        other => Err(format!("{other}: not an http(s) address")),
    }
}

fn is_loopback(url: &Url) -> bool {
    let Some(host) = url.host_str() else { return false };
    host.eq_ignore_ascii_case("localhost")
        || host.trim_start_matches('[').trim_end_matches(']').parse::<IpAddr>().is_ok_and(|ip| ip.is_loopback())
}

/// Whether an update may install now: nobody has used the computer for `quiet`, the settings window is
/// closed (what is half typed there would be lost), nothing fills a
/// monitor (unless the companions stay over full-screen apps: then they are on screen anyway,
/// and someone who always works in full screen would otherwise only get updates at Quit), the
/// user hasn't paused the companions, the session isn't locked (the app that starts again
/// wouldn't know) and the computer isn't going to sleep.
pub fn is_quiet(moment: &overlay::Moment, settings_open: bool, quiet: Duration) -> bool {
    if settings_open {
        return false;
    }
    let full_screen = moment.full_screen && !moment.over_full_screen;
    u128::from(moment.idle_ms) >= quiet.as_millis() && !full_screen && !moment.paused && !moment.locked && !moment.asleep
}

/// The real outside of `Updates`: the plugin, the tray and the computer's clocks.
pub struct Real {
    app: AppHandle,
    started: Instant,
    #[cfg(target_os = "macos")]
    running: Option<crate::macos::updating::Running>,
}

impl Real {
    fn updater(&self, limit: Duration) -> Result<Updater, Error> {
        let saver = self.app.clone();
        self.app
            .updater_builder()
            .timeout(limit)
            .configure_client(|client| client.read_timeout(STALLED))
            // The plugin exits the app right after starting the installer: save first (only save, so the
            // settings keep working if the installer can't start).
            .on_before_exit(move || {
                started_well(&saver);
                crate::save_all(&saver);
            })
            .build()
    }

    fn failed(&self, event: &str, e: &Error) {
        report(&self.app, json!({ "kind": "update", "event": event, "problem": e.to_string() }));
    }
}

/// What the feed's answer comes to. A newer version comes with whether it needs a newer system; the plugin looks for a
/// file for this computer only in a newer one.
fn feed_reply<U>(reply: Result<Option<(Offer, U, bool)>, Error>) -> Feed<U> {
    match reply {
        Ok(Some((_, _, true))) => Feed::Incompatible(Incompatible::System),
        Ok(Some((offer, update, false))) => Feed::Offers(offer, update),
        Ok(None) => Feed::Nothing,
        Err(Error::TargetNotFound(_) | Error::TargetsNotFound(_)) => Feed::Incompatible(Incompatible::Computer),
        Err(_) => Feed::Unknown,
    }
}

impl Outside for Real {
    type Update = Update;

    fn now(&self) -> Moment {
        Moment { steady: self.started.elapsed(), day: SystemTime::now() }
    }

    fn ask(&self, limit: Duration) -> Feed<Update> {
        let version = self.app.package_info().version.to_string();
        let reply = match self.updater(limit).and_then(|updater| tauri::async_runtime::block_on(updater.check())) {
            Ok(Some(update)) => {
                log(&self.app, json!({ "kind": "update", "event": "found", "version": update.version, "current": version }));
                let system = needs::newer_system(&update.raw_json);
                if let Some(system) = system {
                    let why = format!("it needs a newer system ({system})");
                    log(&self.app, json!({ "kind": "update", "event": "not installed", "version": update.version, "why": why }));
                }
                let offer = Offer { version: update.version.clone(), signature: update.signature.clone() };
                let needs_newer_system = system.is_some();
                Ok(Some((offer, update, needs_newer_system)))
            }
            Ok(None) => {
                log(&self.app, json!({ "kind": "update", "event": "newest", "version": version }));
                Ok(None)
            }
            Err(e) => {
                self.failed("check", &e);
                Err(e)
            }
        };
        feed_reply(reply)
    }

    fn download(&self, update: &Update, limit: Duration) -> Option<Vec<u8>> {
        // (The limit of the check doesn't count for the download: the plugin gives each its own.)
        let mut update = update.clone();
        update.timeout = Some(limit);
        // `download` checks the signature before it returns the bytes.
        match tauri::async_runtime::block_on(update.download(|_, _| {}, || {})) {
            Ok(bytes) => {
                log(&self.app, json!({ "kind": "update", "event": "ready", "version": update.version, "bytes": bytes.len() }));
                Some(bytes)
            }
            Err(e) => {
                self.failed(if refused(&e) { "refused" } else { "download" }, &e);
                None
            }
        }
    }

    fn may_replace(&self, offer: &Offer) -> bool {
        // The installer can have registered another folder since this copy started.
        let copy = self.app.state::<Identity>();
        let may = copy.updates_itself() && identity::is_registered(copy.name());
        #[cfg(target_os = "macos")]
        let may = may && self.running.as_ref().is_some_and(|running| running.in_place());
        if !may {
            log(&self.app, json!({ "kind": "update", "event": "not installed", "version": offer.version, "why": "this copy isn't an installed one" }));
        }
        may
    }

    fn needs_password(&self) -> bool {
        #[cfg(target_os = "macos")]
        return crate::macos::replacing_needs_password();
        // (The Windows installer installs for the current user.)
        #[cfg(not(target_os = "macos"))]
        false
    }

    fn saved(&self, when: When) -> bool {
        // Never block the main thread at Quit or start a second save while the first
        // is stuck. The writer retries failures and the quiet check comes round again.
        let app = &self.app;
        (when != When::Quiet || app.get_webview_window(panel::LABEL).is_none())
            && !app.state::<crate::Made>().busy()
            && !app.state::<crate::Drafts>().busy()
            && !app.state::<crate::SaveAs>().busy()
            && app.state::<crate::Settings>().saved()
    }

    fn finish_panel(&self) -> bool {
        panel::finish_for_update(&self.app)
    }

    /// On Windows a successful start of the installer ends the app here (the plugin saves the settings
    /// first and exits). On macOS the new bundle is in place before the restart request. Unless quitting,
    /// the app then asks to restart, which ends it through `RunEvent::Exit` (the settings are saved) and
    /// starts the new bundle.
    fn install(&self, update: &Update, bytes: &[u8], when: When) -> Installed {
        let restart = when.starts_again();
        log(&self.app, json!({ "kind": "update", "event": "install", "version": update.version, "when": when, "restart": restart }));
        #[cfg(not(target_os = "macos"))]
        let result = update.clone().restart_after_install(restart).install(bytes);
        #[cfg(target_os = "macos")]
        let result = update.verify(bytes).and_then(|()| {
            let running = self.running.as_ref().ok_or_else(|| std::io::Error::other("No running bundle"))?;
            running.install(bytes, &update.version, when == When::Tray).map_err(Error::Io)
        });
        if let Err(e) = result {
            self.failed("install", &e);
            #[cfg(target_os = "macos")]
            if when == When::Tray {
                crate::macos::moving::tell_update_failed(&self.app, &update.version);
            }
            #[cfg(target_os = "macos")]
            if matches!(&e, Error::Io(e) if crate::macos::updating::needs_another_system(e)) {
                return Installed::Never;
            }
            return Installed::Failed;
        }
        // The Windows installer starts the app again itself (and never gets here).
        #[cfg(target_os = "macos")]
        if restart {
            log(&self.app, json!({ "kind": "update", "event": "restart", "version": update.version }));
            self.app.request_restart();
        }
        Installed::Done
    }

    fn show(&self, shown: Shown) {
        tray::show_update(&self.app, shown);
    }
}

fn updates(app: &AppHandle) -> Option<tauri::State<'_, Updates<Real>>> {
    app.try_state::<Updates<Real>>()
}

/// Whether the app asks for updates by itself, as it is saved.
pub(crate) fn by_itself(settings: &Settings) -> bool {
    turns::is_on(settings.get(turns::SWITCH).as_deref())
}

/// The switch "Check for updates automatically" was used, and is saved: what it says counts from now on.
pub fn follow(app: &AppHandle, settings: &Settings) {
    if let Some(updates) = updates(app) {
        updates.follow(|| by_itself(settings));
        log(app, json!({ "kind": "update", "event": "by itself", "on": by_itself(settings) }));
    }
}

/// Whether this start looks for an update before anything else: the last ones weren't good, and the app may ask by
/// itself. The settings aren't open yet, so this reads that one value in their file, as they do.
fn repairs(starts: &Starts, dir: &Path) -> bool {
    starts.needs_repair() && turns::is_on(settings::saved(dir, turns::SWITCH).as_deref())
}

/// First of all, from the app's setup: counts this start (`starts.rs`, in `dir`), and after starts that
/// weren't good looks for an update and installs it. True when the app is about to start again as the new
/// version; nothing else may start then.
pub fn repair(app: &AppHandle, switches: &Switches, dir: &Path) -> bool {
    let updates = Updates::new(Real {
        app: app.clone(),
        started: Instant::now(),
        #[cfg(target_os = "macos")]
        running: crate::macos::app_bundle().and_then(|path| {
            crate::macos::updating::Running::capture(path, &app.config().identifier, &app.package_info().version.to_string())
        }),
    });
    // A copy that can't replace itself has nothing to count for, and a development copy never does any of
    // this, also not with the test switch.
    let mut repaired = false;
    if switches.problem.is_none() && app.state::<Identity>().updates_itself() {
        let starts = Starts::begin(dir);
        if repairs(&starts, dir) {
            log(app, json!({ "kind": "update", "event": "repair", "bad_starts": starts.bad_before() }));
            repaired = updates.repair(&starts);
        }
        app.manage(starts);
    }
    // (With a test address that can't be used there are none in this run: the settings can't ask the real feed instead either.)
    if switches.problem.is_none() {
        app.manage(updates);
    }
    repaired
}

/// This start was a good one: the app has run for a while, or ends in an orderly way.
pub fn started_well(app: &AppHandle) {
    if let Some(starts) = app.try_state::<Starts>() {
        starts.clear();
    }
}

/// Waits until the app's main thread does what it is asked (`run`): one that hangs looks like a running app
/// from outside, but nobody can use it, and no update installs. False when it never will, as the app ends.
pub fn main_thread_answers(run: impl FnOnce(Box<dyn FnOnce() + Send>) -> tauri::Result<()>) -> bool {
    let (answer, answered) = mpsc::channel();
    let asked = run(Box::new(move || {
        let _ = answer.send(());
    }));
    asked.is_ok() && answered.recv().is_ok()
}

/// The app has run for `time`: `good`, if its main thread answers then.
fn good_after(time: Duration, run: impl FnOnce(Box<dyn FnOnce() + Send>) -> tauri::Result<()>, good: impl FnOnce()) {
    std::thread::sleep(time);
    if main_thread_answers(run) {
        good();
    }
}

/// Starts looking for updates (from the app's setup, once there is a tray).
pub fn start(app: &AppHandle, switches: Switches) {
    if app.try_state::<Starts>().is_some() {
        let started = app.clone();
        // (Without the thread only an orderly end makes this a good start.)
        let _ = std::thread::Builder::new().name("companions-started".into()).spawn(move || {
            good_after(starts::GOOD_AFTER, |answer| started.run_on_main_thread(answer), || started_well(&started));
        });
    }
    if let Some(version) = updates(app).and_then(|updates| updates.waiting()) {
        // What a repair had to leave.
        tray::show_update(app, Shown::Waits(version));
    }
    if let Some(problem) = switches.problem {
        report(app, json!({ "kind": "update", "event": "off", "problem": problem }));
        return;
    }
    if !switches.redirected && !app.state::<Identity>().updates_itself() {
        log(app, json!({ "kind": "update", "event": "off", "why": "this copy doesn't update itself", "identity": app.state::<Identity>().describe() }));
        return;
    }
    let quiet = switches.quiet;
    let settings = app.state::<Settings>();
    if let Some(updates) = updates(app) {
        updates.begin(|| by_itself(&settings));
    }
    log(app, json!({
        "kind": "update", "event": "on", "version": app.package_info().version.to_string(), "quiet_ms": quiet.as_millis(), "by_itself": by_itself(&settings),
    }));
    let app = app.clone();
    let spawned = std::thread::Builder::new().name("companions-updater".into()).spawn(move || watch(&app, quiet));
    if let Err(e) = spawned {
        crate::complain(std::io::stderr(), format_args!("the updater could not start: {e}"));
    }
}

/// The tray's "Install update". Not on the UI thread, which it waits for.
pub fn install_from_tray(app: &AppHandle) {
    if let Some(updates) = updates(app) {
        updates.install_from_tray();
    }
}

/// The app is about to quit: finds out whether the update that waits, if one does, is still offered.
/// Takes ASK_AT_QUIT at most, and only the first time.
pub fn ask_for_quit(app: &AppHandle) {
    if updates(app).is_none_or(|updates| updates.waiting().is_none()) {
        return;
    }
    let asking = app.clone();
    let _ = crate::within(Instant::now() + ASK_AT_QUIT, move || {
        if let Some(updates) = updates(&asking) {
            updates.ask_for_quit();
        }
    });
}

/// The app ends now: installs the update that waits, if `ask_for_quit` found that it may. On Windows
/// that ends the app here. On the UI thread.
pub fn install_at_quit(app: &AppHandle) {
    if let Some(updates) = updates(app) {
        updates.install_at_quit();
    }
}

/// The updater's thread: looks, waits for the quiet moment, and goes on looking meanwhile (`updater/turns.rs`).
fn watch(app: &AppHandle, quiet: Duration) {
    sweep(app);
    let Some(updates) = updates(app) else { return };
    let mut last: Option<overlay::Moment> = None;
    loop {
        if updates.waiting().is_none() {
            last = None;
        }
        let time = updates.turn(|| {
            let settings_open = app.get_webview_window(panel::LABEL).is_some();
            is_quiet(&moment(app, &mut last), settings_open, quiet)
        });
        updates.rest(time);
    }
}

/// What is going on now. The log shows why an update waits whenever that changes.
fn moment(app: &AppHandle, last: &mut Option<overlay::Moment>) -> overlay::Moment {
    let moment = app.state::<Overlays>().moment();
    if last.is_none_or(|l| (l.full_screen, l.paused, l.locked, l.asleep) != (moment.full_screen, moment.paused, moment.locked, moment.asleep)) {
        log(app, json!({ "kind": "update", "event": "waiting", "moment": moment }));
    }
    *last = Some(moment);
    moment
}

/// Removes what earlier updates left in the temporary folder. On macOS only one that was cut off leaves something
/// (`macos/updating.rs`; beside an app on another volume the next update removes it).
fn sweep(app: &AppHandle) {
    let folder = std::env::temp_dir();
    #[cfg(target_os = "macos")]
    let removed = crate::macos::updating::sweep(&folder, SystemTime::now());
    #[cfg(not(target_os = "macos"))]
    let removed = sweep_installers(&folder, &app.package_info().name);
    if !removed.is_empty() {
        log(app, json!({ "kind": "update", "event": "swept", "folders": removed }));
    }
}

/// On Windows the plugin leaves every installer it started in a folder of its own in the
/// temporary folder (`Companions-<version>-updater-<random>`, about 2.4 MB): the installer must
/// outlive the app. The app that runs afterwards removes them; one whose installer still runs is
/// locked and stays until the next start.
#[cfg(not(target_os = "macos"))]
fn sweep_installers(folder: &Path, app: &str) -> Vec<String> {
    let Ok(entries) = std::fs::read_dir(folder) else { return Vec::new() };
    let mut removed = Vec::new();
    for entry in entries.flatten() {
        let folder = entry.file_name();
        let Some(folder) = folder.to_str().filter(|f| is_leftover(f, app)) else { continue };
        if entry.file_type().is_ok_and(|t| t.is_dir()) && std::fs::remove_dir_all(entry.path()).is_ok() {
            removed.push(folder.to_string());
        }
    }
    removed
}

/// `<app>-<version>-updater-<random>`, the plugin's name for its installer folders.
#[cfg_attr(target_os = "macos", allow(dead_code))]
fn is_leftover(folder: &str, app: &str) -> bool {
    let Some((version, random)) = folder.strip_prefix(app).and_then(|f| f.strip_prefix('-')).and_then(|f| f.split_once("-updater-")) else {
        return false;
    };
    let version_like = version.starts_with(|c: char| c.is_ascii_digit())
        && version.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '+'));
    version_like && !random.is_empty() && random.chars().all(|c| c.is_ascii_alphanumeric())
}

/// The download's signature didn't check out.
fn refused(e: &Error) -> bool {
    matches!(
        e,
        Error::Minisign(_) | Error::Base64(_) | Error::SignatureUtf8(_) | Error::SignedVersionMismatch { .. } | Error::MissingSignedVersion
    )
}

fn log(app: &AppHandle, entry: Value) {
    app.state::<Overlays>().logger()(entry);
}

/// A problem: also on stderr, like the app's other problems.
fn report(app: &AppHandle, entry: Value) {
    crate::complain(std::io::stderr(), &entry);
    log(app, entry);
}

#[cfg(test)]
mod tests {
    use super::*;

    use crate::overlay::Moment;

    fn moment(idle_s: u64) -> Moment {
        Moment { idle_ms: idle_s * 1000, ..Moment::default() }
    }

    #[test]
    fn feed_reply_distinguishes_incompatible_releases() {
        let offer = Offer { version: "2.0.0".into(), signature: "signed".into() };
        assert!(matches!(feed_reply(Ok(Some((offer.clone(), (), false)))), Feed::Offers(_, ())));
        assert!(matches!(feed_reply(Ok(Some((offer, (), true)))), Feed::Incompatible(Incompatible::System)));
        for error in [
            Error::TargetNotFound("target".into()),
            Error::TargetsNotFound(vec!["target".into(), "fallback".into()]),
        ] {
            assert!(matches!(feed_reply::<()>(Err(error)), Feed::Incompatible(Incompatible::Computer)));
        }
        assert!(matches!(feed_reply::<()>(Ok(None)), Feed::Nothing));
        assert!(matches!(feed_reply::<()>(Err(Error::Network("offline".into()))), Feed::Unknown));
    }

    #[test]
    fn a_start_is_good_only_when_the_app_answers_after_its_time() {
        for (answers, good) in [(true, true), (false, false)] {
            let (mut asked, mut was) = (false, false);
            good_after(Duration::ZERO, |answer| {
                asked = true;
                if answers {
                    answer();
                }
                Ok(())
            }, || was = true);
            assert_eq!((asked, was), (true, good));
        }
    }

    #[test]
    fn a_main_thread_that_hangs_never_answers() {
        assert!(main_thread_answers(|answer| {
            answer();
            Ok(())
        }));
        assert!(!main_thread_answers(|answer| {
            drop(answer);
            Ok(())
        }), "the app ended before it came to it");
        // What it is asked waits as long as the thread hangs, and so does whoever asks.
        let (hangs, thread) = mpsc::channel();
        let (said, says) = mpsc::channel();
        std::thread::spawn(move || {
            let _ = said.send(main_thread_answers(|answer| {
                let _ = hangs.send(answer);
                Ok(())
            }));
        });
        let answer = thread.recv().unwrap();
        assert!(says.recv_timeout(Duration::from_millis(100)).is_err(), "it still hangs");
        answer();
        assert_eq!(says.recv_timeout(Duration::from_secs(10)), Ok(true));
    }

    #[test]
    fn a_start_that_needs_a_repair_asks_nobody_while_the_switch_is_off() {
        let folder = crate::starts::tests::Folder::new("switched-off");
        let (file, off) = (folder.0.join(settings::FILE), format!(r#"{{"version":1,"values":{{"{}":"false"}}}}"#, turns::SWITCH));
        folder.crash();
        std::fs::write(&file, off.replace("false", "true")).unwrap();
        assert!(!repairs(&Starts::begin(&folder.0), &folder.0), "one bad start needs none");
        let starts = Starts::begin(&folder.0);
        assert!(repairs(&starts, &folder.0));
        std::fs::write(&file, &off).unwrap();
        assert!(!repairs(&starts, &folder.0));
        // A file the settings can't use either.
        for text in [off.replace("}}", ""), off.replace(":1,", ":2,")] {
            std::fs::write(&file, &text).unwrap();
            assert!(repairs(&starts, &folder.0), "{text}");
        }
        std::fs::remove_file(&file).unwrap();
        assert!(repairs(&starts, &folder.0));
    }

    #[test]
    fn a_start_that_needs_a_repair_reads_the_switch_as_the_settings_do() {
        let folder = crate::starts::tests::Folder::new("same-reader");
        folder.crash();
        folder.crash();
        let starts = Starts::begin(&folder.0);
        let key = turns::SWITCH;
        for (text, on) in [
            (format!(r#"{{"version":1,"values":{{"{key}":"false"}},"more":{{"{key}":"true"}}}}"#), false),
            (format!(r#"{{"version":1,"values":{{"{key}":"true"}},"more":{{"{key}":"false"}}}}"#), true),
            (format!(r#"{{"more":{{"{key}":"true"}},"version":1,"values":{{"{key}":"false"}}}}"#), false),
            (format!(r#"{{"more":{{"{key}":"false"}},"version":1,"values":{{"{key}":"true"}}}}"#), true),
            (format!(r#"{{"version":1,"values":{{"{}":"false"}}}}"#, key.replace('.', "\\u002e")), false),
        ] {
            std::fs::write(folder.0.join(settings::FILE), &text).unwrap();
            assert_eq!(repairs(&starts, &folder.0), on, "before the settings are open: {text}");
            let settings = Settings::open(&folder.0, settings::Timing::default(), std::sync::Arc::new(|_| {})).settings;
            assert_eq!(by_itself(&settings), on, "the settings: {text}");
            settings.close();
        }
    }

    #[test]
    fn quiet_only_while_nobody_is_there() {
        let quiet = Duration::from_secs(300);
        assert!(is_quiet(&moment(300), false, quiet));
        assert!(is_quiet(&moment(3600), false, quiet));
        assert!(!is_quiet(&moment(299), false, quiet), "not idle long enough");
        assert!(!is_quiet(&Moment { full_screen: true, ..moment(3600) }, false, quiet), "something is full screen");
        assert!(is_quiet(&Moment { full_screen: true, over_full_screen: true, ..moment(3600) }, false, quiet), "the companions stay over it");
        assert!(is_quiet(&Moment { over_full_screen: true, ..moment(3600) }, false, quiet));
        assert!(!is_quiet(&Moment { full_screen: true, over_full_screen: true, ..moment(10) }, false, quiet), "still only while nobody is there");
        assert!(!is_quiet(&Moment { paused: true, ..moment(3600) }, false, quiet), "the user paused them");
        assert!(!is_quiet(&Moment { locked: true, ..moment(3600) }, false, quiet), "locked");
        assert!(!is_quiet(&Moment { asleep: true, ..moment(3600) }, false, quiet), "going to sleep");
        assert!(is_quiet(&moment(0), false, Duration::ZERO), "a zero quiet time (tests) installs at once");
        assert!(!is_quiet(&moment(3600), true, quiet), "the settings are open, maybe with a name half typed");
        assert!(!is_quiet(&moment(0), true, Duration::ZERO));
    }

    #[test]
    fn no_update_installs_on_its_own_while_everyone_is_hidden() {
        // As the tray and the settings window do it (`tray::set_hidden`). The app would start again, and everyone be back.
        let overlays = Overlays::new(overlay::Config::from_env());
        for hidden in [false, true, false] {
            overlays.set_paused(hidden, || ());
            assert_eq!(is_quiet(&Moment { idle_ms: 3_600_000, ..overlays.moment() }, false, QUIET), !hidden);
        }
    }

    #[test]
    fn plain_http_only_on_this_computer() {
        let t = |s: &str| transport(&Url::parse(s).unwrap());
        assert_eq!(t("https://example.com/latest.json"), Ok(false));
        assert_eq!(t("https://127.0.0.1:8443/latest.json"), Ok(false));
        assert_eq!(t("http://127.0.0.1:8765/latest.json"), Ok(true));
        assert_eq!(t("http://127.0.0.2/latest.json"), Ok(true));
        assert_eq!(t("http://localhost:8765/latest.json"), Ok(true));
        assert_eq!(t("http://LocalHost/latest.json"), Ok(true));
        assert_eq!(t("http://[::1]:8765/latest.json"), Ok(true));
        assert!(t("http://192.0.2.2/latest.json").is_err());
        assert!(t("http://example.com/latest.json").is_err());
        assert!(t("http://localhost.example.com/latest.json").is_err());
        assert!(t("file:///C:/latest.json").is_err());
        assert!(t("ftp://127.0.0.1/latest.json").is_err());
    }

    #[test]
    fn only_the_plugins_installer_folders_are_swept() {
        assert!(is_leftover("Companions-0.1.1-updater-Z7zRf3", "Companions"));
        assert!(is_leftover("Companions-1.2.0-rc.1-updater-a1B2c3", "Companions"));
        assert!(!is_leftover("Companions-0.1.1-updater-", "Companions"), "no random part");
        assert!(!is_leftover("Companions-updater-Z7zRf3", "Companions"), "no version");
        assert!(!is_leftover("Companions-x-updater-Z7zRf3", "Companions"), "not a version");
        assert!(!is_leftover("Companions-0.1.1-installer.exe", "Companions"));
        assert!(!is_leftover("Companions", "Companions"));
        assert!(!is_leftover("CompanionsX-0.1.1-updater-Z7zRf3", "Companions"), "another app");
        assert!(!is_leftover("Other-0.1.1-updater-Z7zRf3", "Companions"), "another app");
        assert!(!is_leftover("Companions-0.1.1-updater-../x", "Companions"));
    }

    fn config() -> tauri::Config {
        serde_json::from_value(json!({
            "identifier": "test.companions",
            "plugins": { "updater": { "pubkey": "KEY", "endpoints": ["https://github.com/x/y/releases/latest/download/latest.json"] } }
        }))
        .unwrap()
    }

    #[test]
    fn the_switch_replaces_the_endpoint_and_keeps_the_key() {
        let mut c = config();
        redirect(&mut c, "http://127.0.0.1:8765/latest.json").unwrap();
        let updater = &c.plugins.0["updater"];
        assert_eq!(updater["endpoints"], json!(["http://127.0.0.1:8765/latest.json"]));
        assert_eq!(updater["dangerousInsecureTransportProtocol"], json!(true));
        assert_eq!(updater["pubkey"], json!("KEY"));

        let mut c = config();
        redirect(&mut c, "https://example.com/latest.json").unwrap();
        assert_eq!(c.plugins.0["updater"]["endpoints"], json!(["https://example.com/latest.json"]));
        assert!(c.plugins.0["updater"].get("dangerousInsecureTransportProtocol").is_none(), "https needs no flag");

        let mut c = config();
        assert!(redirect(&mut c, "http://example.com/latest.json").is_err());
        assert!(redirect(&mut c, "not a url").is_err());
        assert_eq!(c.plugins.0["updater"], config().plugins.0["updater"], "a refused address changes nothing");
    }

    #[test]
    fn the_shipped_configuration_is_signed_and_points_at_the_releases() {
        let conf: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let updater = &conf["plugins"]["updater"];
        assert_eq!(
            updater["endpoints"],
            json!(["https://github.com/carlsenares-dev/companions/releases/latest/download/latest.json"])
        );
        assert!(updater["pubkey"].as_str().is_some_and(|k| !k.is_empty()));
        assert!(updater.get("dangerousInsecureTransportProtocol").is_none());
        assert_eq!(updater["requireSignedVersion"], json!(true));
        assert_eq!(updater["windows"]["installMode"], json!("passive"));
        assert_eq!(conf["bundle"]["windows"]["allowDowngrades"], json!(false));
        assert_eq!(conf["bundle"]["createUpdaterArtifacts"], json!(true));
    }
}
