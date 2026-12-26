//! Where the file lies whose address Finder tells for an icon on the desktop. The address says the numbers of its disk and of the
//! file, and no name (`file:///.file/id=6571367.3130877`, seen on macOS 26): where that is only the disk knows. So the disk is
//! asked, but only the one the desktop folder is on: any other one may not answer, and nothing on it is of use here. An
//! address with the path in it is taken as it is.

use std::path::{Path, PathBuf};

use objc2_core_foundation::{CFString, CFURL};
use objc2_foundation::{NSString, NSURL};

/// The numbers of the disk and the file, where the address has them.
fn numbers(address: &str) -> Option<(&str, &str)> {
    address.strip_prefix("file:///.file/id=")?.split_once('.')
}

/// Whether the address alone tells that this is no file on the disk with that number: a folder, a package or a disk (they
/// end in "/"), one on another disk, or nothing on a disk at all.
fn elsewhere(address: &str, disk: Option<&str>) -> bool {
    !address.starts_with("file://") || address.ends_with('/') || numbers(address).is_some_and(|(of, _)| Some(of) != disk)
}

/// The path of the file with this address. `disk`: the number of the desktop folder's (`disk_of`).
pub(super) fn path(address: &str, disk: Option<&str>) -> Option<PathBuf> {
    if elsewhere(address, disk) {
        return None;
    }
    CFURL::from_string(None, &CFString::from_str(address), None)?.to_file_path()
}

/// The number that addresses have for the disk this folder is on.
pub(super) fn disk_of(folder: &Path) -> Option<String> {
    let address = by_number(folder)?;
    numbers(&address).map(|(disk, _)| disk.to_string())
}

/// The address of what is there, as Finder tells it.
pub(super) fn by_number(path: &Path) -> Option<String> {
    let address = NSURL::fileURLWithPath(&NSString::from_str(path.to_str()?)).fileReferenceURL()?.absoluteString()?;
    Some(address.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_is_found_by_its_numbers() {
        let folder = std::env::temp_dir().join(format!("companions-address-{}", std::process::id()));
        std::fs::create_dir_all(folder.join("inside")).unwrap();
        let folder = folder.canonicalize().unwrap();
        let file = folder.join("a b.png");
        std::fs::write(&file, b"words").unwrap();
        let (disk, address) = (disk_of(&folder).unwrap(), by_number(&file).unwrap());
        assert!(numbers(&address).is_some() && !address.contains("png"), "{address}");
        assert_eq!(path(&address, Some(&disk)), Some(file.clone()));
        // The same file by another name.
        std::fs::rename(&file, folder.join("c.png")).unwrap();
        assert_eq!(path(&address, Some(&disk)), Some(folder.join("c.png")));
        assert_eq!(path(&by_number(&folder.join("inside")).unwrap(), Some(&disk)), None, "a folder");
        std::fs::remove_dir_all(&folder).unwrap();
        assert_eq!(path(&address, Some(&disk)), None, "it is gone");
    }

    #[test]
    fn no_other_disk_is_asked_for_a_file() {
        let here = Some("6571367");
        for no in ["file:///.file/id=7594310.2/", "file:///.file/id=7594310.25", "file:///.file/id=6571367.25/", "file:///Volumes/disk/", "https://example.com/a.png", "a.png", ""] {
            assert!(elsewhere(no, here), "{no}");
        }
        assert!(elsewhere("file:///.file/id=6571367.25", None), "nobody knows on which disk the desktop is");
        assert!(!elsewhere("file:///.file/id=6571367.25", here) && !elsewhere("file:///Users/me/a.png", None));
        assert_eq!(path("file:///Users/me/Desktop/a%20b.png", None), Some(PathBuf::from("/Users/me/Desktop/a b.png")));
    }
}
