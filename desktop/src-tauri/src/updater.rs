//! Updates, quiet and automatic. A minute after start, and then every few hours, the app reads
//! the latest release's `latest.json` (`plugins.updater` in tauri.conf.json). A newer version is
//! downloaded in the background and its signature checked against the public key there: an
//! installer that isn't signed with the release key, or signed for another version, is refused.
//! It installs at a quiet moment: nobody has used the computer for a few minutes, nothing is full
//! screen (unless "Show over full-screen apps" keeps the companions there), the tray's Pause is
//! off and the session isn't locked. Or at Quit, or when the user
//! picks the tray's "Install update" item, which appears once it is ready. On Windows Tauri's
//! installer then runs in passive mode (a progress bar, no questions) and starts the app again
//! (not after Quit). On macOS the plugin puts the new app bundle in place of this one (from
//! memory: nothing is downloaded to a file) and this copy starts the new one (not after Quit).
//! Settings live outside the app's folder and are saved first. Nothing is ever shown when
//! something fails (offline, no release yet, a 404, a bad signature): it
//! goes to the log and the next look comes later.
//!
//! Only a release copy that can replace itself updates itself (`identity.rs`: on Windows its exe
//! sits next to the installer's `uninstall.exe`; on macOS a release bundle that isn't on a
//! read-only volume or translocated), so a development build never replaces itself with a
//! release. The pages have no updater permissions: everything happens here.
//!
//! Test switches (environment variables):
//! - `COMPANIONS_DEBUG_UPDATER=<url>`: read this `latest.json` instead, from any copy. Plain http
//!   only on this computer (127.0.0.1, ::1 or localhost). The signature is checked the same way.
//!   An address that can't be used turns updates off for the run (never the real releases).
//! - `COMPANIONS_DEBUG_QUIET=<seconds>`: how long the computer must be idle (default 5 minutes).

use std::net::IpAddr;
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, Url};
use tauri_plugin_updater::{Error, Update, Updater, UpdaterExt};

use crate::identity::Identity;
use crate::overlay::{Moment, Overlays};
use crate::settings::Settings;
use crate::tray;

/// The first look: a minute after start, so the companions come first.
const FIRST_LOOK: Duration = Duration::from_secs(60);
/// Then every few hours.
const EVERY: Duration = Duration::from_secs(4 * 60 * 60);
/// After a look that failed (offline, nothing published yet, a bad signature): sooner.
const RETRY: Duration = Duration::from_secs(60 * 60);
/// How long nobody must have used the computer before an update installs on its own.
const QUIET: Duration = Duration::from_secs(5 * 60);
/// How often a ready update looks for its quiet moment.
const QUIET_POLL: Duration = Duration::from_secs(10);
/// A look or a download that takes longer has failed.
const TIMEOUT: Duration = Duration::from_secs(10 * 60);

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

/// Whether an update may install now: nobody has used the computer for `quiet`, nothing fills a
/// monitor (unless the companions stay over full-screen apps: then they are on screen anyway,
/// and someone who always works in full screen would otherwise only get updates at Quit), the
/// user hasn't paused the companions, the session isn't locked (the app that starts again
/// wouldn't know) and the computer isn't going to sleep.
pub fn is_quiet(moment: &Moment, quiet: Duration) -> bool {
    let full_screen = moment.full_screen && !moment.over_full_screen;
    u128::from(moment.idle_ms) >= quiet.as_millis() && !full_screen && !moment.paused && !moment.locked && !moment.asleep
}

/// A downloaded update whose signature checked out, waiting for its moment.
struct Ready {
    update: Update,
    bytes: Vec<u8>,
}

/// The updater's state, managed by the app.
pub struct Updates {
    quiet: Duration,
    ready: Mutex<Option<Ready>>,
}

impl Updates {
    fn ready(&self) -> MutexGuard<'_, Option<Ready>> {
        self.ready.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// Why an update is being installed.
#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum When {
    /// Nobody is there: the app starts again afterwards.
    Quiet,
    /// The tray's "Install update": the app starts again afterwards.
    Tray,
    /// Quitting (the tray's Quit; on macOS also Cmd+Q): the app stays closed.
    Quit,
}

/// Starts looking for updates (from the app's setup).
pub fn start(app: &AppHandle, switches: Switches) {
    app.manage(Updates { quiet: switches.quiet, ready: Mutex::new(None) });
    if let Some(problem) = switches.problem {
        report(app, json!({ "kind": "update", "event": "off", "problem": problem }));
        return;
    }
    if !switches.redirected && !app.state::<Identity>().updates_itself() {
        log(app, json!({ "kind": "update", "event": "off", "why": "this copy doesn't update itself", "identity": app.state::<Identity>().describe() }));
        return;
    }
    let quiet_ms = switches.quiet.as_millis();
    log(app, json!({ "kind": "update", "event": "on", "version": app.package_info().version.to_string(), "quiet_ms": quiet_ms }));
    let app = app.clone();
    let spawned = std::thread::Builder::new().name("companions-updater".into()).spawn(move || watch(&app));
    if let Err(e) = spawned {
        eprintln!("companions: the updater could not start: {e}");
    }
}

/// Installs the update that waits, if one does. On Windows a successful start of the installer
/// ends the app here (the plugin saves the settings first and exits). On macOS the new bundle is
/// in place when the plugin returns; unless quitting, the app then asks to restart, which ends it
/// through `RunEvent::Exit` (the settings are saved) and starts the new bundle. Returns when there
/// was nothing to install, or the install couldn't be done; that update is dropped (the next look
/// finds it again).
pub fn install(app: &AppHandle, when: When) {
    let Some(ready) = app.try_state::<Updates>().and_then(|updates| updates.ready().take()) else { return };
    let restart = !matches!(when, When::Quit);
    let version = ready.update.version.clone();
    log(app, json!({ "kind": "update", "event": "install", "version": version, "when": when, "restart": restart }));
    tray::withdraw_update(app);
    if let Err(e) = ready.update.restart_after_install(restart).install(&ready.bytes) {
        report(app, json!({ "kind": "update", "event": "install", "problem": e.to_string() }));
        return;
    }
    // The Windows installer starts the app again itself (and never gets here).
    #[cfg(target_os = "macos")]
    if restart {
        log(app, json!({ "kind": "update", "event": "restart", "version": version }));
        app.request_restart();
    }
}

/// The updater's thread: look, wait for the quiet moment, look again later.
fn watch(app: &AppHandle) {
    sweep(app);
    let mut wait = FIRST_LOOK;
    loop {
        std::thread::sleep(wait);
        wait = match look(app) {
            Look::Newest => EVERY,
            Look::Failed => RETRY,
            Look::Ready => {
                wait_for_quiet(app);
                RETRY
            }
        };
    }
}

enum Look {
    /// This is the newest version.
    Newest,
    /// A newer one is downloaded and verified.
    Ready,
    Failed,
}

fn look(app: &AppHandle) -> Look {
    let updater = match updater(app) {
        Ok(updater) => updater,
        Err(e) => return failed(app, "check", &e),
    };
    let version = app.package_info().version.to_string();
    let update = match tauri::async_runtime::block_on(updater.check()) {
        Ok(Some(update)) => update,
        Ok(None) => {
            log(app, json!({ "kind": "update", "event": "newest", "version": version }));
            return Look::Newest;
        }
        Err(e) => return failed(app, "check", &e),
    };
    log(app, json!({ "kind": "update", "event": "found", "version": update.version, "current": version }));
    // `download` checks the signature before it returns the bytes.
    let bytes = match tauri::async_runtime::block_on(update.download(|_, _| {}, || {})) {
        Ok(bytes) => bytes,
        Err(e) if refused(&e) => return failed(app, "refused", &e),
        Err(e) => return failed(app, "download", &e),
    };
    let new = update.version.clone();
    log(app, json!({ "kind": "update", "event": "ready", "version": new, "bytes": bytes.len() }));
    *app.state::<Updates>().ready() = Some(Ready { update, bytes });
    tray::offer_update(app, &new);
    Look::Ready
}

fn updater(app: &AppHandle) -> Result<Updater, Error> {
    let saver = app.clone();
    app.updater_builder()
        .timeout(TIMEOUT)
        // The plugin exits the app right after starting the installer: save the settings first
        // (only save, so they keep working if the installer can't start).
        .on_before_exit(move || {
            if let Some(settings) = saver.try_state::<Settings>() {
                let _ = settings.flush();
            }
        })
        .build()
}

/// Waits until the ready update is installed (the app ends) or gone (its install failed).
fn wait_for_quiet(app: &AppHandle) {
    let updates = app.state::<Updates>();
    let mut last: Option<Moment> = None;
    while updates.ready().is_some() {
        std::thread::sleep(QUIET_POLL);
        let moment = app.state::<Overlays>().moment();
        if is_quiet(&moment, updates.quiet) {
            install(app, When::Quiet);
            continue;
        }
        // The log shows why it waits whenever that changes.
        if last.is_none_or(|l| (l.full_screen, l.paused, l.locked, l.asleep) != (moment.full_screen, moment.paused, moment.locked, moment.asleep)) {
            log(app, json!({ "kind": "update", "event": "waiting", "moment": moment }));
        }
        last = Some(moment);
    }
}

/// On Windows the plugin leaves every installer it started in a folder of its own in the
/// temporary folder (`Companions-<version>-updater-<random>`, about 2.4 MB): the installer must
/// outlive the app. The app that runs afterwards removes them; one whose installer still runs is
/// locked and stays until the next start. (On macOS there is nothing to sweep: the archive is
/// unpacked from memory and the plugin removes its folders, the old bundle with them.)
fn sweep(app: &AppHandle) {
    let name = &app.package_info().name;
    let Ok(entries) = std::fs::read_dir(std::env::temp_dir()) else { return };
    let mut removed = Vec::new();
    for entry in entries.flatten() {
        let folder = entry.file_name();
        let Some(folder) = folder.to_str().filter(|f| is_leftover(f, name)) else { continue };
        if entry.file_type().is_ok_and(|t| t.is_dir()) && std::fs::remove_dir_all(entry.path()).is_ok() {
            removed.push(folder.to_string());
        }
    }
    if !removed.is_empty() {
        log(app, json!({ "kind": "update", "event": "swept", "folders": removed }));
    }
}

/// `<app>-<version>-updater-<random>`, the plugin's name for its installer folders.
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

fn failed(app: &AppHandle, event: &str, e: &Error) -> Look {
    report(app, json!({ "kind": "update", "event": event, "problem": e.to_string() }));
    Look::Failed
}

fn log(app: &AppHandle, entry: Value) {
    app.state::<Overlays>().logger()(entry);
}

/// A problem: also on stderr, like the app's other problems.
fn report(app: &AppHandle, entry: Value) {
    eprintln!("companions: {entry}");
    log(app, entry);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn moment(idle_s: u64) -> Moment {
        Moment { idle_ms: idle_s * 1000, ..Moment::default() }
    }

    #[test]
    fn quiet_only_while_nobody_is_there() {
        let quiet = Duration::from_secs(300);
        assert!(is_quiet(&moment(300), quiet));
        assert!(is_quiet(&moment(3600), quiet));
        assert!(!is_quiet(&moment(299), quiet), "not idle long enough");
        assert!(!is_quiet(&Moment { full_screen: true, ..moment(3600) }, quiet), "something is full screen");
        assert!(is_quiet(&Moment { full_screen: true, over_full_screen: true, ..moment(3600) }, quiet), "the companions stay over it");
        assert!(is_quiet(&Moment { over_full_screen: true, ..moment(3600) }, quiet));
        assert!(!is_quiet(&Moment { full_screen: true, over_full_screen: true, ..moment(10) }, quiet), "still only while nobody is there");
        assert!(!is_quiet(&Moment { paused: true, ..moment(3600) }, quiet), "the user paused them");
        assert!(!is_quiet(&Moment { locked: true, ..moment(3600) }, quiet), "locked");
        assert!(!is_quiet(&Moment { asleep: true, ..moment(3600) }, quiet), "going to sleep");
        assert!(is_quiet(&moment(0), Duration::ZERO), "a zero quiet time (tests) installs at once");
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
        assert_eq!(conf["bundle"]["createUpdaterArtifacts"], json!(true));
    }
}
