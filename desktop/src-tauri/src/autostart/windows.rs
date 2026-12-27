//! Only the current user's entry, and only the command this copy writes.
//! The previous launcher left a space after the closing quote.

use ::windows::core::HSTRING;
use ::windows::Win32::Foundation::{ERROR_FILE_NOT_FOUND, WIN32_ERROR};
use ::windows::Win32::System::Registry::{
    RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_BINARY, REG_SZ,
    REG_ROUTINE_FLAGS, REG_VALUE_TYPE, RRF_NOEXPAND, RRF_RT_REG_BINARY, RRF_RT_REG_SZ,
};

const CURRENT: &str = r"Software\Microsoft\Windows\CurrentVersion";
const ENABLED: [u8; 12] = [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

pub(super) struct Launcher {
    name: String,
    command: String,
    run: HSTRING,
    approved: HSTRING,
}

fn result(code: WIN32_ERROR) -> Result<(), String> {
    code.ok().map_err(|e| e.to_string())
}

impl Launcher {
    pub fn new(name: &str, path: &str) -> Self {
        Self::under(CURRENT, name, path)
    }

    fn under(base: &str, name: &str, path: &str) -> Self {
        Self {
            name: name.into(),
            command: format!("\"{path}\""),
            run: HSTRING::from(format!(r"{base}\Run")),
            approved: HSTRING::from(format!(r"{base}\Explorer\StartupApproved\Run")),
        }
    }

    pub fn get_app_name(&self) -> &str {
        &self.name
    }

    pub fn get_app_path(&self) -> &str {
        &self.command
    }

    fn read(&self, key: &HSTRING, kind: REG_ROUTINE_FLAGS, buffer: &mut [u8]) -> Result<Option<usize>, String> {
        let mut size = buffer.len() as u32;
        // SAFETY: the two strings live through the call and size is the writable byte count.
        let code = unsafe {
            RegGetValueW(HKEY_CURRENT_USER, key, &HSTRING::from(&self.name), kind | RRF_NOEXPAND,
                None, Some(buffer.as_mut_ptr().cast()), Some(&mut size))
        };
        if code == ERROR_FILE_NOT_FOUND {
            return Ok(None);
        }
        result(code)?;
        Ok(Some(size as usize))
    }

    fn write(&self, key: &HSTRING, kind: REG_VALUE_TYPE, bytes: &[u8]) -> Result<(), String> {
        // SAFETY: the strings and the given number of bytes live through the call.
        result(unsafe {
            RegSetKeyValueW(HKEY_CURRENT_USER, key, &HSTRING::from(&self.name), kind.0,
                Some(bytes.as_ptr().cast()), bytes.len() as u32)
        })
    }

    /// Missing is the only case where a different command can be written.
    /// An unreadable value, another type, extra arguments or another path all block the switch.
    fn ours(&self) -> Result<bool, String> {
        // Room for the legacy space and the terminator. Anything longer is a conflict.
        let mut bytes = vec![0; (self.command.encode_utf16().count() + 2) * 2];
        let Some(n) = self.read(&self.run, RRF_RT_REG_SZ, &mut bytes)? else { return Ok(false) };
        let units = bytes[..n].chunks_exact(2).map(|pair| u16::from_le_bytes([pair[0], pair[1]])).collect::<Vec<_>>();
        let value = String::from_utf16(&units).map_err(|e| e.to_string())?;
        if n % 2 != 0 || value.strip_suffix('\0').map(|s| s.trim_end_matches(' ')) != Some(self.command.as_str()) {
            return Err("The startup entry belongs to a different command".into());
        }
        Ok(true)
    }

    pub fn is_enabled(&self) -> Result<bool, String> {
        if !self.ours()? {
            return Ok(false);
        }
        let mut approved = [0; 12];
        match self.read(&self.approved, RRF_RT_REG_BINARY, &mut approved)? {
            None => Ok(true),
            Some(12) => Ok(matches!(approved[0], 2 | 6) && approved[4..] == [0; 8]),
            _ => Err("Unreadable startup approval".into()),
        }
    }

    pub fn enable(&self) -> Result<(), String> {
        if !self.ours()? {
            let bytes = self.command.encode_utf16().chain([0]).flat_map(u16::to_le_bytes).collect::<Vec<_>>();
            self.write(&self.run, REG_SZ, &bytes)?;
        }
        // Only an explicit enable overrides Task Manager, and only for our own Run value.
        if !self.is_enabled()? && self.ours()? {
            self.write(&self.approved, REG_BINARY, &ENABLED)?;
        }
        Ok(())
    }

    pub fn disable(&self) -> Result<(), String> {
        if self.ours()? {
            // SAFETY: both strings live through the call.
            result(unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, &self.run, &HSTRING::from(&self.name)) })?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ::windows::Win32::System::Registry::RegDeleteTreeW;

    #[test]
    fn only_the_current_copys_command_can_be_switched() {
        // Private test keys, separate from the user's startup programs.
        let root = format!(r"Software\Companions-test-{}-{}", std::process::id(),
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos());
        let entry = |base: &str, path: &str| Launcher::under(base, "Companions", path);
        let path = r"C:\Test folder\companions.exe";
        let user = entry(&format!(r"{root}\User"), path);
        let machine = entry(&format!(r"{root}\Machine"), path);
        machine.enable().unwrap();
        assert!(!user.is_enabled().unwrap());
        user.disable().unwrap();
        assert!(machine.is_enabled().unwrap());

        let other = entry(&format!(r"{root}\User"), r"C:\Other\companions.exe");
        other.enable().unwrap();
        let disabled = [3, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0];
        other.write(&other.approved, REG_BINARY, &disabled).unwrap();
        assert!(user.is_enabled().is_err());
        assert!(user.enable().is_err());
        assert!(user.disable().is_err());
        assert!(other.ours().unwrap());
        assert!(!other.is_enabled().unwrap());
        other.disable().unwrap();

        let legacy = format!("\"{path}\" \0").encode_utf16().flat_map(u16::to_le_bytes).collect::<Vec<_>>();
        user.write(&user.run, REG_SZ, &legacy).unwrap();
        assert!(!user.is_enabled().unwrap());
        user.enable().unwrap();
        assert!(user.is_enabled().unwrap());
        user.disable().unwrap();
        assert!(!user.ours().unwrap());
        assert!(machine.is_enabled().unwrap());
        user.write(&user.run, REG_BINARY, &ENABLED).unwrap();
        assert!(user.enable().is_err());
        assert!(user.disable().is_err());
        // SAFETY: the key name is a live string for the private test tree.
        result(unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(root)) }).unwrap();
    }
}
