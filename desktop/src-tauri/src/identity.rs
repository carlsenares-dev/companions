//! Which copy of the app this is, decided once at start (`decide`, before the app is built) and
//! kept as app state.
//!
//! A *release copy* is the app as everyone knows it: its identifier, its settings, its name.
//! Any other copy, a *development copy* built from the source, runs beside it with an identity
//! of its own and never touches the release copy:
//!
//! - its own identifier, the real one plus `.dev`. Tauri derives three things from it: the
//!   single-instance lock (launching the development copy again opens its own settings window,
//!   never the release copy's), the config folder with `settings.json`
//!   (`COMPANIONS_DEBUG_CONFIG` still overrides it) and the WebView2 profile
//!   (`%LOCALAPPDATA%\<identifier>\EBWebView` on Windows; WKWebView's data on macOS follows the
//!   bundle, but the pages keep nothing there);
//! - its own name, which is the Start with Windows value (`autostart.rs`), the tray icon's
//!   tooltip and the settings window's title: "Companions (development copy)". (On macOS a
//!   login item is the app bundle itself, shown with the bundle's name.)
//!
//! Which is which:
//!
//! - A copy built with an identifier that ends in `.dev` (`tests/live/build.json`) is a development
//!   copy everywhere, on both systems.
//! - Windows: the copy the installer put in place (its exe sits next to `uninstall.exe`) is the
//!   release copy. A copy of that folder keeps its identity but only the registered one updates itself.
//! - macOS: a development copy is a bare executable (`target/debug/companions`), a bundle in the
//!   build output (`bundle/macos/`, or anywhere under a `target` folder), or a bundle with another
//!   identifier in its Info.plist. Any other bundle is a release copy, wherever it is: one started
//!   from the disk image or Downloads asks once to move itself into Applications
//!   (`macos/moving.rs`), and if the person says no it still runs as the app. It updates itself
//!   only where it can be replaced: not on a read-only volume (the disk image) and not
//!   translocated (Gatekeeper's read-only copy of a quarantined app).
//!
//! Only a copy that updates itself does (`updater.rs`), so a development build never replaces
//! itself with a release.

/// What the identifier of a development copy ends with.
pub const DEV_SUFFIX: &str = ".dev";
/// What its name ends with.
const DEV_NAME: &str = " (development copy)";

/// What kind of copy runs (`decide` turns it into an identity).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Kind {
    release: bool,
    updates: bool,
}

const DEVELOPMENT: Kind = Kind { release: false, updates: false };

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Identity {
    release: bool,
    updates: bool,
    identifier: String,
    name: String,
}

impl Identity {
    /// The app as everyone knows it (its identifier, settings and name), not a development copy.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    pub fn release(&self) -> bool {
        self.release
    }

    /// It updates itself.
    pub fn updates_itself(&self) -> bool {
        self.updates
    }

    /// The name people see: the tray tooltip, the settings window's title and the Start with
    /// Windows value.
    pub fn name(&self) -> &str {
        &self.name
    }

    /// For the debug log.
    pub fn describe(&self) -> serde_json::Value {
        serde_json::json!({ "release": self.release, "updates": self.updates, "identifier": self.identifier, "name": self.name })
    }
}

/// Decides which copy this is and gives a development copy its own identifier in `config`. Call
/// once, before the app is built: the single-instance lock, the path resolver and the webviews
/// read the identifier from there.
pub fn decide(config: &mut tauri::Config) -> Identity {
    #[cfg(windows)]
    let which = |_: &str| current_windows_copy(config.product_name.as_deref().unwrap_or("Companions"));
    let copy = kind_of(&config.identifier, which);
    decide_as(copy, config)
}

/// A copy built with a development identifier (the live test's: `desktop/tests/live/build.json`) is a
/// development copy wherever it is started from; any other goes by where it is (`which`).
fn kind_of(identifier: &str, which: impl FnOnce(&str) -> Kind) -> Kind {
    if identifier.ends_with(DEV_SUFFIX) {
        DEVELOPMENT
    } else {
        which(identifier)
    }
}

fn decide_as(copy: Kind, config: &mut tauri::Config) -> Identity {
    let product = config.product_name.clone().unwrap_or_else(|| "Companions".into());
    if copy.release {
        return Identity { release: true, updates: copy.updates, identifier: config.identifier.clone(), name: product };
    }
    if !config.identifier.ends_with(DEV_SUFFIX) {
        config.identifier.push_str(DEV_SUFFIX);
    }
    Identity { release: false, updates: false, identifier: config.identifier.clone(), name: format!("{product}{DEV_NAME}") }
}

#[cfg(windows)]
fn current_windows_copy(product: &str) -> Kind {
    let Ok(exe) = std::env::current_exe() else { return DEVELOPMENT };
    windows_copy(&exe, registered_folder(product).as_deref())
}

#[cfg(any(windows, test))]
fn windows_copy(exe: &std::path::Path, registered: Option<&std::path::Path>) -> Kind {
    let Some(folder) = exe.parent().filter(|dir| dir.join("uninstall.exe").is_file()) else { return DEVELOPMENT };
    let updates = exe.file_name().and_then(|name| name.to_str()).is_some_and(|name| name.eq_ignore_ascii_case("companions.exe"))
        && registered.is_some_and(|dir| dir.is_absolute() && is_same_folder(dir, folder));
    Kind { release: true, updates }
}

/// Where the installer writes down the folder it put the app into, under the current user's
/// `Software` (Tauri's template: publisher and product name), and reads where an update goes.
#[cfg(any(windows, test))]
fn registration(product: &str) -> String {
    format!(r"Software\Ares Empire\{product}")
}

/// Whether an update would go where this copy is. On Windows the installer goes by the registry, so a
/// copy of the installed folder elsewhere would replace the installed app and not itself.
#[cfg(windows)]
pub fn is_registered(product: &str) -> bool {
    current_windows_copy(product).updates
}
/// (macOS: the update takes the place of the bundle that runs.)
#[cfg(not(windows))]
pub fn is_registered(_product: &str) -> bool {
    true
}

#[cfg(windows)]
fn registered_folder(product: &str) -> Option<std::path::PathBuf> {
    use std::os::windows::ffi::OsStringExt;

    use ::windows::core::{HSTRING, PCWSTR};
    use ::windows::Win32::Foundation::ERROR_SUCCESS;
    use ::windows::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_SZ};

    let mut text = [0u16; 1024];
    let mut bytes = std::mem::size_of_val(&text) as u32;
    // SAFETY: the strings end with a zero and outlive the call, and the buffer is as big as said. (It
    // always writes a zero at the end.)
    let read = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            &HSTRING::from(registration(product)),
            PCWSTR::null(),
            RRF_RT_REG_SZ,
            None,
            Some(text.as_mut_ptr().cast()),
            Some(&mut bytes),
        )
    };
    let end = text.iter().position(|c| *c == 0)?;
    (read == ERROR_SUCCESS && end > 0).then(|| std::ffi::OsString::from_wide(&text[..end]).into())
}

/// The same folder, however it is written.
#[cfg_attr(not(windows), allow(dead_code))]
fn is_same_folder(one: &std::path::Path, other: &std::path::Path) -> bool {
    std::fs::canonicalize(one).is_ok_and(|one| std::fs::canonicalize(other).is_ok_and(|other| one == other))
}

/// macOS: see the top of this file.
#[cfg(target_os = "macos")]
fn which(identifier: &str) -> Kind {
    let Some(place) = crate::macos::Place::now() else { return DEVELOPMENT };
    let release = release_bundle(place.real(), crate::macos::bundle_identifier().as_deref(), identifier);
    Kind { release, updates: release && place.replaceable() }
}

/// A bundle that isn't the build output and says it is `identifier`.
#[cfg(target_os = "macos")]
fn release_bundle(bundle: &std::path::Path, bundle_id: Option<&str>, identifier: &str) -> bool {
    !crate::macos::is_build_output(bundle) && bundle_id == Some(identifier)
}

/// Other systems (none is built yet): a release build is the release copy.
#[cfg(not(any(windows, target_os = "macos")))]
fn which(_identifier: &str) -> Kind {
    if cfg!(debug_assertions) {
        DEVELOPMENT
    } else {
        Kind { release: true, updates: true }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> tauri::Config {
        serde_json::from_value(serde_json::json!({ "identifier": "io.github.ares-empire.companions", "productName": "Companions" })).unwrap()
    }

    #[test]
    fn a_build_with_a_development_identifier_is_never_the_release() {
        let installed = |_: &str| Kind { release: true, updates: true };
        assert_eq!(kind_of("io.github.ares-empire.companions.live-test.dev", installed), DEVELOPMENT);
        assert_eq!(kind_of("io.github.ares-empire.companions", installed), installed(""));
        assert_eq!(kind_of("io.github.ares-empire.companions", |_| DEVELOPMENT), DEVELOPMENT);
    }

    #[test]
    fn a_release_copy_keeps_its_identity() {
        let mut c = config();
        let identity = decide_as(Kind { release: true, updates: true }, &mut c);
        assert_eq!(c.identifier, "io.github.ares-empire.companions", "the config is unchanged");
        assert!(identity.release() && identity.updates_itself());
        assert_eq!(identity.name(), "Companions");
        // One that can't replace itself (on a disk image) is still the app, without updates.
        let mut c = config();
        let identity = decide_as(Kind { release: true, updates: false }, &mut c);
        assert_eq!(c.identifier, "io.github.ares-empire.companions");
        assert!(identity.release() && !identity.updates_itself());
        assert_eq!(identity.name(), "Companions");
    }

    #[test]
    fn a_development_copy_has_its_own() {
        let mut c = config();
        let identity = decide_as(DEVELOPMENT, &mut c);
        assert_eq!(c.identifier, "io.github.ares-empire.companions.dev");
        assert!(!identity.release() && !identity.updates_itself());
        assert_eq!(identity.name(), "Companions (development copy)");
        assert_eq!(identity.describe()["identifier"], "io.github.ares-empire.companions.dev");
        // Deciding twice changes nothing more.
        assert_eq!(decide_as(DEVELOPMENT, &mut c), identity);
        assert_eq!(c.identifier, "io.github.ares-empire.companions.dev");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn on_macos_any_bundle_with_the_release_identifier_outside_the_build_output_is_the_app() {
        use std::path::Path;
        let id = "io.github.ares-empire.companions";
        let check = |bundle: &str, bundle_id: Option<&str>| release_bundle(Path::new(bundle), bundle_id, id);
        assert!(check("/Applications/Companions.app", Some(id)));
        assert!(check("/Users/me/Applications/Companions.app", Some(id)));
        assert!(check("/Volumes/Companions/Companions.app", Some(id)), "on its disk image");
        assert!(check("/Users/me/Downloads/Companions.app", Some(id)), "in Downloads");
        assert!(!check("/Users/me/companions/desktop/src-tauri/target/debug/bundle/macos/Companions.app", Some(id)), "the build output");
        assert!(!check("/Applications/Companions.app", Some("com.example.other")), "another app's identifier");
        assert!(!check("/Applications/Companions.app", None));
    }

    #[test]
    fn a_copy_of_version_one_cannot_update_the_registered_version_three() {
        let root = std::env::temp_dir().join(format!("companions-registration-{}", std::process::id()));
        let old = root.join("v1");
        let installed = root.join("v3");
        for folder in [&old, &installed] {
            std::fs::create_dir_all(folder).unwrap();
            std::fs::write(folder.join("uninstall.exe"), []).unwrap();
        }
        let exe = old.join("companions.exe");
        assert!(windows_copy(&exe, Some(&old)).updates);
        assert!(!windows_copy(&exe, Some(&installed)).updates);
        assert!(!windows_copy(&exe, None).updates);
        assert!(!windows_copy(&old.join("backup.exe"), Some(&old)).updates);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_folder_is_the_same_however_it_is_written_and_one_that_isnt_there_is_none() {
        let temp = std::env::temp_dir();
        assert!(is_same_folder(&temp, &temp.join(".")));
        assert!(!is_same_folder(&temp, temp.parent().unwrap()));
        let gone = temp.join("companions-no-such-folder");
        assert!(!is_same_folder(&gone, &gone));
    }

    #[test]
    fn the_shipped_configuration_is_the_release_identity() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(conf["identifier"], "io.github.ares-empire.companions", "installed copies keep their settings folder");
        assert_eq!(conf["productName"], "Companions", "and their Start with Windows value");
        let registered = format!(r"Software\{}\{}", conf["bundle"]["publisher"].as_str().unwrap(), conf["productName"].as_str().unwrap());
        assert_eq!(registration("Companions"), registered, "where the installer writes its folder");
        assert_ne!(registration("CompanionsTrial"), registered);
    }
}
