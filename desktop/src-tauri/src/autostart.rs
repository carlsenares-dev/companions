//! Starting with the system, off until the user switches it on (the tray's check item and the
//! settings window's switch). The state is the system's own, read back after every change, never
//! a copy in the settings: removing the entry elsewhere (Task Manager's Startup apps) shows here.
//!
//! - Windows: a value named after the app in the current user's Run key
//!   (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`), the quoted path of this exe. Never
//!   the machine-wide key, even when the app runs elevated. The name is the copy's own
//!   (`identity.rs`): "Companions" for the installed copy, another for a development copy.
//! - macOS: the app itself as a login item (`SMAppService.mainApp`, macOS 13 and later), shown
//!   by name and icon in System Settings > General > Login Items, where it can be switched off
//!   too. It registers the running app bundle, so a bare executable (`target/debug/companions`)
//!   can't (the switch stays off and says why in the log). Not a launch agent plist (listed
//!   under "Allow in the Background" instead of as the app, and left behind when the app is
//!   deleted) nor System Events' AppleScript (asks for permission to control System Events).
//!
//! Windows uses the registry directly. The other systems use `auto-launch`.

#[cfg(windows)]
mod windows;
#[cfg(windows)]
use self::windows::Launcher;
#[cfg(not(windows))]
use auto_launch::{AutoLaunch as Launcher, AutoLaunchBuilder};
use serde_json::json;
use tauri::AppHandle;
#[cfg(not(target_os = "macos"))]
use tauri::Manager;

#[cfg(not(target_os = "macos"))]
use crate::identity::Identity;
use crate::texts::{self, Text};

/// What the switch is called on this system, in the tray's menu as in the settings window.
#[cfg(not(target_os = "macos"))]
pub const LABEL: Text = texts::START_WITH_WINDOWS;
#[cfg(target_os = "macos")]
pub const LABEL: Text = texts::OPEN_AT_LOGIN;

pub struct Autostart {
    launcher: Result<Launcher, String>,
}

#[derive(Clone, Copy, Default)]
pub struct Status {
    pub on: bool,
    pub blocked: bool,
}

impl Autostart {
    pub fn new(app: &AppHandle) -> Autostart {
        Autostart { launcher: launcher(app) }
    }

    /// Whether the app starts with the system now.
    pub fn status(&self) -> Status {
        match self.launcher.as_ref().ok().and_then(|l| l.is_enabled().ok()) {
            Some(on) => Status { on, blocked: false },
            None => Status { on: false, blocked: cfg!(windows) },
        }
    }

    /// Switches it on or off; returns whether it is on afterwards.
    pub fn set(&self, on: bool) -> Result<bool, String> {
        let launcher = self.launcher.as_ref().map_err(Clone::clone)?;
        let done = if on { launcher.enable() } else { launcher.disable() };
        done.map_err(|e| e.to_string())?;
        Ok(self.status().on)
    }

    /// For the debug log: where it points.
    pub fn describe(&self) -> serde_json::Value {
        match &self.launcher {
            Ok(l) => json!({ "name": l.get_app_name(), "path": l.get_app_path(), "on": self.status().on }),
            Err(e) => json!({ "error": e }),
        }
    }
}

#[cfg(target_os = "macos")]
fn launcher(app: &AppHandle) -> Result<Launcher, String> {
    use tauri::Manager;
    if crate::macos::app_bundle().is_none() {
        return Err("Open at login needs the app bundle (Companions.app), not a bare executable".into());
    }
    // A release copy that can't update itself runs from the disk image or Gatekeeper's read-only
    // copy (the person said Not Now to moving it): a login item would point at a place that is
    // gone once the image is ejected.
    let identity = app.state::<crate::identity::Identity>();
    if identity.release() && !identity.updates_itself() {
        return Err("Open at login needs the app in Applications, not on the disk image".into());
    }
    AutoLaunchBuilder::new()
        .set_macos_launch_mode(auto_launch::MacOSLaunchMode::SMAppService)
        .build()
        .map_err(|e| e.to_string())
}

#[cfg(windows)]
fn launcher(app: &AppHandle) -> Result<Launcher, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let path = exe.to_str().ok_or("The program path isn't Unicode")?;
    Ok(Launcher::new(app.state::<Identity>().name(), path))
}

#[cfg(not(any(windows, target_os = "macos")))]
fn launcher(app: &AppHandle) -> Result<Launcher, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let mut builder = AutoLaunchBuilder::new();
    builder.set_app_name(app.state::<Identity>().name());
    builder.set_app_path(&exe.display().to_string());
    builder.build().map_err(|e| e.to_string())
}
