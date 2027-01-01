//! Whether a microphone or a camera is in use anywhere on the computer, as a call has it (`in_call`). Only whether: nothing here opens
//! either of them, hears or sees anything, or asks which app it is. Nobody is asked for a permission for it (the system looks up quietly
//! whether there is one for the microphone, as for every program that has to do with sound).
//!
//! The microphone: since macOS 14 the system says of every program that uses sound whether it records. And of each device whether it runs, which
//! means the same for one that only records. Before macOS 14 one that also plays has to count like that, too, so sound on such a headset is
//! taken for a recording. The camera: of each whether it runs.

use std::ffi::c_void;

/// An object of Core Audio or Core Media I/O. Both have the same shape and the same names for what is asked here.
type Object = u32;
const SYSTEM: Object = 1;

#[repr(C)]
struct Address {
    selector: u32,
    scope: u32,
    element: u32,
}

const DEVICES: u32 = code(b"dev#");
const PROGRAMS: u32 = code(b"prs#");
const RECORDS: u32 = code(b"piri");
const RUNS_SOMEWHERE: u32 = code(b"gone");
const STREAMS: u32 = code(b"stm#");
const EVERYWHERE: u32 = code(b"glob");
const INPUT: u32 = code(b"inpt");
const OUTPUT: u32 = code(b"outp");
/// There is no such object (any more).
const GONE: i32 = code(b"!obj") as i32;
/// It doesn't know what is asked.
const UNKNOWN: i32 = code(b"who?") as i32;

const fn code(name: &[u8; 4]) -> u32 {
    u32::from_be_bytes(*name)
}

#[link(name = "CoreAudio", kind = "framework")]
extern "C" {
    fn AudioObjectGetPropertyDataSize(object: Object, address: *const Address, about: u32, qualifier: *const c_void, size: *mut u32) -> i32;
    fn AudioObjectGetPropertyData(object: Object, address: *const Address, about: u32, qualifier: *const c_void, size: *mut u32, data: *mut c_void) -> i32;
}

#[link(name = "CoreMediaIO", kind = "framework")]
extern "C" {
    fn CMIOObjectGetPropertyDataSize(object: Object, address: *const Address, about: u32, qualifier: *const c_void, size: *mut u32) -> i32;
    fn CMIOObjectGetPropertyData(object: Object, address: *const Address, about: u32, qualifier: *const c_void, size: u32, used: *mut u32, data: *mut c_void) -> i32;
}

#[derive(Clone, Copy)]
enum Kind {
    Sound,
    Pictures,
}

impl Kind {
    /// How many bytes that is.
    fn size(self, object: Object, address: &Address) -> Result<u32, i32> {
        let mut size = 0;
        // SAFETY: both only read the address and write one number.
        let status = unsafe {
            match self {
                Kind::Sound => AudioObjectGetPropertyDataSize(object, address, 0, std::ptr::null(), &mut size),
                Kind::Pictures => CMIOObjectGetPropertyDataSize(object, address, 0, std::ptr::null(), &mut size),
            }
        };
        if status == 0 { Ok(size) } else { Err(status) }
    }

    /// The numbers it consists of, at most as many as `into` has room for: how many there were.
    fn read(self, object: Object, address: &Address, into: &mut [u32]) -> Result<usize, i32> {
        let room = std::mem::size_of_val(into) as u32;
        let mut used = room;
        // SAFETY: `into` has room for `room` bytes, and neither writes more than that.
        let status = unsafe {
            match self {
                Kind::Sound => AudioObjectGetPropertyData(object, address, 0, std::ptr::null(), &mut used, into.as_mut_ptr().cast()),
                Kind::Pictures => CMIOObjectGetPropertyData(object, address, 0, std::ptr::null(), room, &mut used, into.as_mut_ptr().cast()),
            }
        };
        if status == 0 { Ok((used.min(room) / 4) as usize) } else { Err(status) }
    }

    fn list(self, selector: u32) -> Result<Vec<Object>, i32> {
        let address = Address { selector, scope: EVERYWHERE, element: 0 };
        // (Some may come between the two.)
        let mut all = vec![0; self.size(SYSTEM, &address)? as usize / 4 + 8];
        let there = self.read(SYSTEM, &address, &mut all)?;
        all.truncate(there);
        Ok(all)
    }

    fn is(self, object: Object, selector: u32) -> Result<bool, i32> {
        let mut answer = [0];
        let there = self.read(object, &Address { selector, scope: EVERYWHERE, element: 0 }, &mut answer)?;
        if there == 1 { Ok(answer[0] != 0) } else { Err(UNKNOWN) }
    }
}

/// Whether it is so of any of them. One that went away meanwhile doesn't count; one that can't be read is no "no".
fn any(of: Vec<Object>, is: impl Fn(Object) -> Result<bool, i32>) -> Result<bool, i32> {
    let mut failed = None;
    for object in of {
        match is(object) {
            Ok(true) => return Ok(true),
            Ok(false) | Err(GONE) => {}
            Err(status) => failed = Some(status),
        }
    }
    failed.map_or(Ok(false), Err)
}

fn records() -> Result<bool, i32> {
    let program = match Kind::Sound.list(PROGRAMS) {
        Ok(programs) => Some(any(programs, |program| Kind::Sound.is(program, RECORDS))?),
        Err(UNKNOWN) => None,
        Err(status) => return Err(status),
    };
    if program == Some(true) {
        return Ok(true);
    }
    any(Kind::Sound.list(DEVICES)?, |device| {
        let has = |scope| Kind::Sound.size(device, &Address { selector: STREAMS, scope, element: 0 }).map(|size| size > 0);
        Ok(has(INPUT)? && (program.is_none() || !has(OUTPUT)?) && Kind::Sound.is(device, RUNS_SOMEWHERE)?)
    })
}

fn films() -> Result<bool, i32> {
    any(Kind::Pictures.list(DEVICES)?, |camera| Kind::Pictures.is(camera, RUNS_SOMEWHERE))
}

/// Whether a microphone or a camera is in use. None: the system doesn't say.
pub fn in_call() -> Option<bool> {
    super::super::either(records().ok(), || films().ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_that_went_away_is_no_answer_and_one_that_cannot_be_read_is_no_no() {
        let of = |answers: &[Result<bool, i32>]| any((0..answers.len() as u32).collect(), |i| answers[i as usize]);
        assert_eq!(of(&[]), Ok(false));
        assert_eq!(of(&[Ok(false), Err(GONE), Ok(false)]), Ok(false));
        assert_eq!(of(&[Ok(false), Err(GONE), Ok(true)]), Ok(true));
        assert_eq!(of(&[Err(UNKNOWN), Ok(false)]), Err(UNKNOWN));
        assert_eq!(of(&[Err(UNKNOWN), Ok(true)]), Ok(true));
    }

    /// The system knows these names. (Whether one is in use depends on the computer. A quick answer: nothing asked a person anything.)
    #[test]
    fn the_system_answers_at_once() {
        let since = std::time::Instant::now();
        let (programs, sound, cameras) = (Kind::Sound.list(PROGRAMS), Kind::Sound.list(DEVICES), Kind::Pictures.list(DEVICES));
        println!("programs {:?}, sound devices {:?}, cameras {:?}", programs.as_ref().map(Vec::len), sound.as_ref().map(Vec::len), cameras.as_ref().map(Vec::len));
        assert!(sound.is_ok() && cameras.is_ok(), "{sound:?} {cameras:?}");
        assert!(programs.is_ok() || programs == Err(UNKNOWN), "{programs:?}");
        assert!(in_call().is_some(), "records {:?}, films {:?}", records(), films());
        println!("in {:?}", since.elapsed());
        assert!(since.elapsed() < std::time::Duration::from_secs(5));
    }

    /// The system may look up quietly whether there is a permission (`preflight=yes`), but nobody is asked for one: it would write that down.
    #[test]
    #[ignore = "reads the system's log; for a Mac at GitHub"]
    fn live_no_permission_is_asked_for() {
        for _ in 0..3 {
            println!("in a call: {:?}", in_call());
            std::thread::sleep(std::time::Duration::from_millis(500));
        }
        std::thread::sleep(std::time::Duration::from_secs(5));
        let log = std::process::Command::new("/usr/bin/log")
            .args(["show", "--last", "2m", "--style", "compact", "--info", "--debug", "--predicate", "subsystem == \"com.apple.TCC\""]).output().unwrap();
        let log = String::from_utf8_lossy(&log.stdout);
        let asked: Vec<&str> = log.lines().filter(|line| line.contains("kTCCServiceMicrophone") || line.contains("kTCCServiceCamera")).collect();
        println!("{} lines about permissions, {} of them about these two:", log.lines().count(), asked.len());
        asked.iter().for_each(|line| println!("  {line}"));
        let mine = asked.iter().any(|line| line.contains(&format!("pid:{},", std::process::id())));
        println!("this process, {}, is among them: {mine}", std::process::id());
        assert!(mine, "the log doesn't have this look at all, so it says nothing");
        assert!(asked.iter().any(|line| line.contains("preflight=yes")) && !asked.iter().any(|line| line.contains("preflight=no")));
    }

    type Heard = extern "C" fn(Object, *const c_void, *const c_void, *const c_void, *mut c_void, *const c_void, *mut c_void) -> i32;
    #[link(name = "CoreAudio", kind = "framework")]
    extern "C" {
        fn AudioDeviceCreateIOProcID(device: Object, heard: Heard, with: *mut c_void, id: *mut *mut c_void) -> i32;
        fn AudioDeviceDestroyIOProcID(device: Object, id: *mut c_void) -> i32;
        fn AudioDeviceStart(device: Object, id: *mut c_void) -> i32;
        fn AudioDeviceStop(device: Object, id: *mut c_void) -> i32;
    }
    extern "C" fn drops_it(_: Object, _: *const c_void, _: *const c_void, _: *const c_void, _: *mut c_void, _: *const c_void, _: *mut c_void) -> i32 {
        0
    }

    /// A real recording, which is thrown away. (On a person's Mac this would ask for the microphone.)
    #[test]
    #[ignore = "records; for a Mac at GitHub"]
    fn live_a_recording_counts_until_it_stops() {
        let inputs = Address { selector: STREAMS, scope: INPUT, element: 0 };
        let devices = Kind::Sound.list(DEVICES).unwrap();
        let device = *devices.iter().find(|&&device| Kind::Sound.size(device, &inputs).is_ok_and(|size| size > 0)).expect("a device that records");
        println!("{} sound devices; before: {:?}", devices.len(), records());
        assert_eq!(records(), Ok(false));
        let mut id = std::ptr::null_mut();
        // SAFETY: `drops_it` touches nothing, and the device is let go of again.
        unsafe {
            assert_eq!(AudioDeviceCreateIOProcID(device, drops_it, std::ptr::null_mut(), &mut id), 0);
            assert_eq!(AudioDeviceStart(device, id), 0);
        }
        std::thread::sleep(std::time::Duration::from_secs(1));
        let program = any(Kind::Sound.list(PROGRAMS).unwrap(), |program| Kind::Sound.is(program, RECORDS));
        println!("while it records: {:?}, by the programs {program:?}, by the device {:?}", records(), Kind::Sound.is(device, RUNS_SOMEWHERE));
        let during = (records(), in_call());
        // SAFETY: as above.
        unsafe {
            AudioDeviceStop(device, id);
            AudioDeviceDestroyIOProcID(device, id);
        }
        std::thread::sleep(std::time::Duration::from_secs(1));
        println!("after: {:?}", records());
        assert_eq!((during, records()), ((Ok(true), Some(true)), Ok(false)));
    }
}
