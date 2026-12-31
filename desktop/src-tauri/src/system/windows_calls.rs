//! Whether a microphone or a camera is in use on this computer, as a call has it (`in_call`). Only whether: nothing here opens either of
//! them, or remembers which app it is.
//!
//! Windows keeps a list for its own privacy page (Settings, Privacy & security, Microphone): of each app when it last began to use the one or
//! the other, and when it stopped. While an app uses it, the second time is 0. Microsoft doesn't describe this list; that is how it behaves. An app that broke
//! off can leave such a 0 behind: then it counts as in use until that app uses it again.

use ::windows::core::{HSTRING, PWSTR};
use ::windows::Win32::Foundation::{ERROR_FILE_NOT_FOUND, ERROR_NO_MORE_ITEMS, ERROR_SUCCESS, WIN32_ERROR};
use ::windows::Win32::System::Registry::{
    RegCloseKey, RegEnumKeyExW, RegGetValueW, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, KEY_ENUMERATE_SUB_KEYS, KEY_QUERY_VALUE, RRF_RT_REG_QWORD,
};

const LISTS: &str = r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore";
/// Ordinary programs are in a folder of their own, beside the apps from the store.
const PROGRAMS: &str = "NonPackaged";
/// No list has as many: whatever that is, it's no answer.
const MOST: u32 = 5000;

struct Key(HKEY);

impl Drop for Key {
    fn drop(&mut self) {
        // SAFETY: opened below, and closed once.
        let _ = unsafe { RegCloseKey(self.0) };
    }
}

impl Key {
    fn open(under: HKEY, name: &str) -> Result<Key, WIN32_ERROR> {
        let mut key = HKEY::default();
        // SAFETY: the name lives through the call, `key` is written on success only.
        let code = unsafe { RegOpenKeyExW(under, &HSTRING::from(name), None, KEY_ENUMERATE_SUB_KEYS | KEY_QUERY_VALUE, &mut key) };
        if code == ERROR_SUCCESS { Ok(Key(key)) } else { Err(code) }
    }

    /// The names of the keys in it. None: they can't be read.
    fn names(&self) -> Option<Vec<String>> {
        let mut all = Vec::new();
        for i in 0..MOST {
            let mut name = [0u16; 256]; // (a key's name has at most 255)
            let mut long = name.len() as u32;
            // SAFETY: the buffer and its length are live locals.
            let code = unsafe { RegEnumKeyExW(self.0, i, Some(PWSTR(name.as_mut_ptr())), &mut long, None, None, None, None) };
            if code == ERROR_NO_MORE_ITEMS {
                return Some(all);
            }
            if code != ERROR_SUCCESS {
                return None;
            }
            all.push(String::from_utf16_lossy(&name[..long as usize]));
        }
        None
    }

    /// One of an app's times. None: it has none.
    fn time(&self, app: &str, name: &str) -> Result<Option<u64>, WIN32_ERROR> {
        let (mut value, mut size) = (0u64, 8u32);
        // SAFETY: the names live through the call, and there is room for the eight bytes that type has.
        let code = unsafe {
            RegGetValueW(self.0, &HSTRING::from(app), &HSTRING::from(name), RRF_RT_REG_QWORD, None, Some((&mut value as *mut u64).cast()), Some(&mut size))
        };
        match code {
            ERROR_SUCCESS => Ok(Some(value)),
            ERROR_FILE_NOT_FOUND => Ok(None),
            _ => Err(code),
        }
    }

    /// Whether one of the apps in this list uses it now. (One that never began has never used it.) None: of one that can't be told, and no other does.
    fn in_use(&self) -> Option<bool> {
        let mut sure = true;
        for app in self.names()? {
            match (self.time(&app, "LastUsedTimeStart"), self.time(&app, "LastUsedTimeStop")) {
                (Ok(None | Some(0)), _) => {}
                (Ok(Some(_)), Ok(None | Some(0))) => return Some(true),
                (Ok(Some(_)), Ok(Some(_))) => {}
                (Err(_), _) | (_, Err(_)) => sure = false,
            }
        }
        sure.then_some(false)
    }
}

/// One of the two lists. None: there is none, or it can't be read.
fn used(lists: &str, what: &str) -> Option<bool> {
    let list = Key::open(HKEY_CURRENT_USER, &format!(r"{lists}\{what}")).ok()?;
    super::either(list.in_use(), || match Key::open(list.0, PROGRAMS) {
        Ok(programs) => programs.in_use(),
        Err(code) => (code == ERROR_FILE_NOT_FOUND).then_some(false),
    })
}

fn in_call_by(lists: &str) -> Option<bool> {
    super::either(used(lists, "microphone"), || used(lists, "webcam"))
}

/// Whether a microphone or a camera is in use. None: the system doesn't say.
pub fn in_call() -> Option<bool> {
    in_call_by(LISTS)
}

#[cfg(test)]
mod tests {
    use super::*;
    use ::windows::Win32::System::Registry::{RegDeleteTreeW, RegSetKeyValueW, REG_DWORD, REG_QWORD};

    /// A list of its own, gone with it.
    struct Made(String);

    impl Drop for Made {
        fn drop(&mut self) {
            let _ = unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(&self.0)) };
        }
    }

    impl Made {
        fn app(&self, path: &str, began: u64, stopped: u64) {
            for (name, time) in [("LastUsedTimeStart", began), ("LastUsedTimeStop", stopped)] {
                let key = HSTRING::from(format!(r"{}\{path}", self.0));
                let code = unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, &key, &HSTRING::from(name), REG_QWORD.0, Some((&time as *const u64).cast()), 8) };
                assert_eq!(code, ERROR_SUCCESS);
            }
        }
        fn says(&self) -> Option<bool> {
            in_call_by(&self.0)
        }
    }

    #[test]
    fn an_app_that_began_and_did_not_stop_uses_it() {
        let made = Made(format!(r"Software\CompanionsTest-calls-{}", std::process::id()));
        assert_eq!(made.says(), None, "no list at all");
        made.app(r"microphone\an.app_1", 100, 200);
        assert_eq!(made.says(), None, "none for the camera");
        made.app(r"webcam\an.app_1", 100, 200);
        assert_eq!(made.says(), Some(false));
        for path in [r"microphone\an.app_1", r"microphone\NonPackaged\C:#Programs#call.exe", r"webcam\another.app_2", r"webcam\NonPackaged\C:#Programs#call.exe"] {
            made.app(path, 300, 0);
            assert_eq!(made.says(), Some(true), "{path}");
            made.app(path, 300, 400);
            assert_eq!(made.says(), Some(false), "{path}");
        }
        made.app(r"webcam\never.used_3", 0, 0);
        assert_eq!(made.says(), Some(false));
        // One that is in use says enough, also without the other list.
        assert!(unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(format!(r"{}\webcam", made.0))) } == ERROR_SUCCESS);
        made.app(r"microphone\an.app_1", 500, 0);
        assert_eq!(made.says(), Some(true));
    }

    #[test]
    fn a_time_that_cannot_be_read_is_no_no() {
        let made = Made(format!(r"Software\CompanionsTest-calls-unread-{}", std::process::id()));
        for list in ["microphone", "webcam"] {
            made.app(&format!(r"{list}\NonPackaged\C:#Programs#call.exe"), 100, 200);
        }
        assert_eq!(made.says(), Some(false));
        // (Another type stands for whatever else keeps it from being read.)
        let key = HSTRING::from(format!(r"{}\microphone\NonPackaged\C:#Programs#call.exe", made.0));
        let code = unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, &key, &HSTRING::from("LastUsedTimeStop"), REG_DWORD.0, Some((&5u32 as *const u32).cast()), 4) };
        assert_eq!(code, ERROR_SUCCESS);
        assert_eq!(made.says(), None);
        made.app(r"webcam\an.app_1", 300, 0);
        assert_eq!(made.says(), Some(true), "another one says enough");
    }

    /// (What it says depends on the computer.)
    #[test]
    fn the_real_list_can_be_read_or_is_not_there() {
        println!("in a call: {:?}", in_call());
    }
}
