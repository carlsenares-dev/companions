//! Whether this computer's system is new enough for an update. One that needs a newer macOS would take the place of an
//! app that works, and then not open. On Windows its installer refuses, but only once the app has closed for it.
//!
//! The feed says what a release needs (`minimum_system` in latest.json, written by scripts/latest-json.mjs), so one that
//! can't run here isn't even downloaded. On macOS the bundle that came is asked too, before anything is moved
//! (`macos/updating.rs`): that one is signed, and it is what macOS goes by.

use serde_json::Value;

/// A version of macOS (13.0 is [13, 0, 0]) or of Windows (10 with its build number: [10, 0, 16299]).
type System = [u32; 3];

/// What the feed says this update needs, if this computer has an older system. A feed that doesn't say it, or in a way
/// nobody can read, holds nothing back: that would keep every copy from every update, and what comes is still checked
/// by the bundle (macOS) or by the installer (Windows).
pub fn newer_system(feed: &Value) -> Option<&str> {
    let needed = feed["minimum_system"][std::env::consts::OS].as_str()?;
    (!has(parse(needed)?)).then_some(needed)
}

/// Whether this computer has this system or a newer one. If the system doesn't tell its version, nothing is held back.
pub fn has(needed: System) -> bool {
    this_system().is_none_or(|here| here >= needed)
}

/// One to three numbers with points between them.
pub fn parse(version: &str) -> Option<System> {
    if version.split('.').count() < 3 {
        return None;
    }
    let mut numbers = [0; 3];
    for (i, number) in version.split('.').enumerate() {
        *numbers.get_mut(i)? = number.parse().ok()?;
    }
    Some(numbers)
}

#[cfg(target_os = "macos")]
fn this_system() -> Option<System> {
    let version = objc2_foundation::NSProcessInfo::processInfo().operatingSystemVersion();
    let number = |number: isize| u32::try_from(number).ok();
    Some([number(version.majorVersion)?, number(version.minorVersion)?, number(version.patchVersion)?])
}

#[cfg(windows)]
fn this_system() -> Option<System> {
    use ::windows::Wdk::System::SystemServices::RtlGetVersion;
    use ::windows::Win32::System::SystemInformation::OSVERSIONINFOW;

    let mut version = OSVERSIONINFOW { dwOSVersionInfoSize: std::mem::size_of::<OSVERSIONINFOW>() as u32, ..Default::default() };
    // SAFETY: the structure says how big it is and outlives the call. (Unlike GetVersionEx it tells the real version
    // whatever the program's manifest names.)
    let read = unsafe { RtlGetVersion(&mut version) };
    read.is_ok().then_some([version.dwMajorVersion, version.dwMinorVersion, version.dwBuildNumber])
}

/// Other systems (none is built yet).
#[cfg(not(any(windows, target_os = "macos")))]
fn this_system() -> Option<System> {
    None
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn versions_are_compared_by_their_numbers() {
        assert_eq!(parse("13.0"), Some([13, 0, 0]));
        assert_eq!(parse("10.0.16299"), Some([10, 0, 16299]));
        assert_eq!(parse("26"), Some([26, 0, 0]));
        assert!(parse("9.10") > parse("9.9") && parse("13.0.1") > parse("13.0") && parse("13") == parse("13.0.0"));
        for text in ["", ".", "13.", "13.x", "13.0.0.0", "-1", " 13.0", "macOS 13", "99999999999"] {
            assert_eq!(parse(text), None, "{text:?}");
        }
    }

    #[test]
    fn what_our_own_bundle_needs_can_be_read() {
        // (Or every update would be refused on every Mac.)
        let conf: Value = serde_json::from_str(include_str!("../../tauri.macos.conf.json")).unwrap();
        assert!(conf["bundle"]["macOS"]["minimumSystemVersion"].as_str().and_then(parse).is_some());
    }

    #[test]
    fn only_a_release_for_a_newer_system_is_held_back() {
        let os = std::env::consts::OS;
        let needs = |minimum: Value| json!({ "version": "2.0.0", "minimum_system": minimum });
        let held_back = needs(json!({ os: "99.0" }));
        assert_eq!(newer_system(&held_back), Some("99.0"));
        for feed in [
            needs(json!({ os: "1.0" })),
            // Another system's, none, and what can't be read.
            needs(json!({ "another": "99.0" })),
            json!({ "version": "2.0.0" }),
            needs(Value::Null),
            needs(json!("99.0")),
            needs(json!({ os: 99 })),
            needs(json!({ os: "the newest" })),
        ] {
            assert_eq!(newer_system(&feed), None, "{feed}");
        }
    }

    #[cfg(any(windows, target_os = "macos"))]
    #[test]
    fn it_knows_the_system_it_runs_on() {
        let here = this_system().unwrap();
        // (What the app itself needs, or it wouldn't run here. Windows tells a program it doesn't know 6.2.)
        assert!(here >= if cfg!(windows) { [10, 0, 16299] } else { [13, 0, 0] }, "{here:?}");
        assert!(has(here) && has([here[0], here[1], 0]));
        assert!(!has([here[0], here[1], here[2] + 1]) && !has([here[0] + 1, 0, 0]));
        #[cfg(target_os = "macos")]
        {
            let said = std::process::Command::new("/usr/bin/sw_vers").arg("-productVersion").output().unwrap();
            assert_eq!(parse(String::from_utf8(said.stdout).unwrap().trim()), Some(here));
        }
    }
}
