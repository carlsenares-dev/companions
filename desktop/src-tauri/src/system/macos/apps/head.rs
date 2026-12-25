//! How wide a picture is for its height, from the first bytes of its file: PNG and JPEG, and nothing else of them. These are
//! files that anybody may have made, read without a click in an app that may control the computer, so none of the
//! system's readers of pictures sees them: this one only compares and adds numbers, never goes past the bytes it was given,
//! and gives up after `STEPS` parts. What it can't tell for sure it doesn't tell.

/// So many bytes of a file are looked at, at most: a camera's JPEG has a small picture and a color table before its size.
pub(super) const MOST: usize = 256 * 1024;
/// So many are enough for nearly every file.
pub(super) const FIRST: usize = 16 * 1024;
/// So many parts (a PNG's chunks, a JPEG's segments, the entries of its EXIF) are gone through.
const STEPS: usize = 200;

/// What the bytes tell.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum Head {
    /// So wide for its height, as it is shown (turned as its EXIF says).
    Told(f64),
    /// Not yet: more of the file may.
    More,
    /// It isn't told here.
    Nothing,
}

pub(super) fn head(bytes: &[u8]) -> Head {
    let told = if bytes.starts_with(PNG) {
        png(bytes)
    } else if bytes.starts_with(&[0xff, 0xd8]) {
        jpeg(bytes)
    } else if PNG.starts_with(bytes) || bytes == [0xff] {
        Err(Head::More)
    } else {
        Err(Head::Nothing)
    };
    match told {
        // (Turned by a quarter: 5 to 8.)
        Ok((width, height, turned)) if width > 0 && height > 0 => {
            let (width, height) = if (5..=8).contains(&turned) { (height, width) } else { (width, height) };
            Head::Told(f64::from(width) / f64::from(height))
        }
        Ok(_) => Head::Nothing,
        Err(why) => why,
    }
}

const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";

/// `most` bytes from `at` on; as far as they are there.
fn part(bytes: &[u8], at: usize, most: usize) -> Result<&[u8], Head> {
    let end = at.checked_add(most).ok_or(Head::Nothing)?;
    bytes.get(at..end).ok_or(Head::More)
}

fn u16_at(bytes: &[u8], at: usize) -> Result<u16, Head> {
    part(bytes, at, 2).map(|b| u16::from_be_bytes([b[0], b[1]]))
}

fn u32_at(bytes: &[u8], at: usize) -> Result<u32, Head> {
    part(bytes, at, 4).map(|b| u32::from_be_bytes([b[0], b[1], b[2], b[3]]))
}

/// Width, height and orientation. The size is in the first chunk; the orientation comes before the picture itself, so that
/// has to be reached.
fn png(bytes: &[u8]) -> Result<(u32, u32, u16), Head> {
    if u32_at(bytes, 8)? != 13 || part(bytes, 12, 4)? != b"IHDR" {
        return Err(Head::Nothing);
    }
    let (width, height) = (u32_at(bytes, 16)?, u32_at(bytes, 20)?);
    let mut at = PNG.len();
    for _ in 0..STEPS {
        let length = u32_at(bytes, at)? as usize;
        match part(bytes, at + 4, 4)? {
            b"eXIf" => return Ok((width, height, orientation(part(bytes, at + 8, length)?))),
            b"IDAT" | b"IEND" => return Ok((width, height, 1)),
            _ => {}
        }
        // Its length, its name, what is in it, its checksum.
        at = at.checked_add(12).and_then(|at| at.checked_add(length)).ok_or(Head::Nothing)?;
    }
    Err(Head::Nothing)
}

/// The same of a JPEG: its EXIF comes before the frame, which has the size.
fn jpeg(bytes: &[u8]) -> Result<(u32, u32, u16), Head> {
    let (mut at, mut turned) = (2, None);
    for _ in 0..STEPS {
        let marker = part(bytes, at, 2)?;
        match marker[1] {
            _ if marker[0] != 0xff => return Err(Head::Nothing),
            // One more to fill up.
            0xff => {
                at += 1;
                continue;
            }
            // Without a length, or the picture itself before any frame.
            0x00 | 0x01 | 0xd0..=0xda => return Err(Head::Nothing),
            _ => {}
        }
        let length = u16_at(bytes, at + 2)? as usize;
        if length < 2 {
            return Err(Head::Nothing);
        }
        match marker[1] {
            // The frames (C4, C8 and CC are something else): precision, height, width.
            0xc0..=0xcf if ![0xc4, 0xc8, 0xcc].contains(&marker[1]) => {
                let frame = part(bytes, at + 5, 4)?;
                let (height, width) = (u16_at(frame, 0)?, u16_at(frame, 2)?);
                return Ok((width.into(), height.into(), turned.unwrap_or(1)));
            }
            0xe1 if turned.is_none() => {
                if let Some(exif) = part(bytes, at + 4, length - 2)?.strip_prefix(b"Exif\0\0") {
                    turned = Some(orientation(exif));
                }
            }
            _ => {}
        }
        at += 2 + length;
    }
    Err(Head::Nothing)
}

/// The orientation in an EXIF: 1 to 8, 1 (upright) where it says none or something else.
fn orientation(exif: &[u8]) -> u16 {
    let turned = || {
        let little = match exif.get(..4)? {
            b"II*\0" => true,
            b"MM\0*" => false,
            _ => return None,
        };
        let short = |at: usize| {
            let b = exif.get(at..at.checked_add(2)?)?.try_into().ok()?;
            Some(if little { u16::from_le_bytes(b) } else { u16::from_be_bytes(b) })
        };
        let long = |at: usize| {
            let b = exif.get(at..at.checked_add(4)?)?.try_into().ok()?;
            Some(if little { u32::from_le_bytes(b) } else { u32::from_be_bytes(b) })
        };
        let from = long(4)? as usize;
        let entries = (short(from)? as usize).min(STEPS);
        (0..entries).find_map(|k| {
            let at = from.checked_add(2 + 12 * k)?;
            // (The entry of that name: one short number.)
            (short(at)? == 0x0112 && short(at.checked_add(2)?)? == 3).then(|| short(at + 8)).flatten()
        })
    };
    turned().filter(|t| (1..=8).contains(t)).unwrap_or(1)
}

#[cfg(test)]
mod tests {
    use super::super::pictures_drawn::{exif, png as made, turned};
    use super::*;

    /// A JPEG as far as its frame, with these segments before that.
    fn jpeg(width: u16, height: u16, before: &[(u8, &[u8])]) -> Vec<u8> {
        let mut out = vec![0xff, 0xd8];
        let mut segment = |marker: u8, data: &[u8]| {
            out.extend([0xff, marker]);
            out.extend((data.len() as u16 + 2).to_be_bytes());
            out.extend(data);
        };
        for (marker, data) in before {
            segment(*marker, data);
        }
        segment(0xc0, &[&[8][..], &height.to_be_bytes(), &width.to_be_bytes(), &[3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]].concat());
        segment(0xda, &[3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0]);
        out.extend([0x55; 40]);
        out
    }

    #[test]
    fn the_size_of_a_png_and_a_jpeg() {
        assert_eq!(head(&made(300, 200, None)), Head::Told(1.5));
        assert_eq!(head(&made(200, 400, None)), Head::Told(0.5));
        assert_eq!(head(&jpeg(4000, 1000, &[(0xe0, b"JFIF\0")])), Head::Told(4.0));
        // A later kind of frame, a table before it, and a marker filled up.
        let mut other = jpeg(30, 60, &[(0xc4, &[0; 30])]);
        let frame = other.windows(2).position(|w| w == [0xff, 0xc0]).unwrap();
        other[frame + 1] = 0xc2;
        other.insert(frame, 0xff);
        assert_eq!(head(&other), Head::Told(0.5));
    }

    #[test]
    fn turned_by_a_quarter_width_and_height_change_places() {
        for (turn, aspect) in [(1, 1.5), (2, 1.5), (3, 1.5), (4, 1.5), (5, 1.0 / 1.5), (6, 1.0 / 1.5), (7, 1.0 / 1.5), (8, 1.0 / 1.5)] {
            assert_eq!(head(&made(300, 200, Some(turn))), Head::Told(aspect), "a PNG turned {turn}");
            assert_eq!(head(&turned(&jpeg(300, 200, &[(0xe0, b"JFIF\0")]), turn)), Head::Told(aspect), "a JPEG turned {turn}");
        }
        // The other order of bytes, after another entry; the first EXIF counts, and what isn't one doesn't.
        let little = b"Exif\0\0II*\0\x08\0\0\0\x02\0\x0f\x01\x02\0\x01\0\0\0\0\0\0\0\x12\x01\x03\0\x01\0\0\0\x08\0\0\0\0\0\0\0";
        let other = [&b"Exif\0\0"[..], &exif(1)].concat();
        assert_eq!(head(&jpeg(300, 200, &[(0xe1, b"http://ns.adobe.com/xap/1.0/\0"), (0xe1, little), (0xe1, &other)])), Head::Told(1.0 / 1.5));
        // No such orientation.
        for wrong in [0, 9, 600] {
            assert_eq!(head(&made(300, 200, Some(wrong))), Head::Told(1.5));
        }
    }

    #[test]
    fn a_file_that_is_cut_off_says_so_wherever_it_ends() {
        let camera = turned(&jpeg(300, 200, &[(0xe2, &[7; 3000])]), 6);
        for (whole, told) in [(made(300, 200, Some(6)), 1.0 / 1.5), (made(300, 200, None), 1.5), (camera, 1.0 / 1.5)] {
            let enough = (0..=whole.len()).find(|&n| head(&whole[..n]) != Head::More).unwrap();
            assert!(enough > 20 && enough < whole.len());
            for n in enough..=whole.len() {
                assert_eq!(head(&whole[..n]), Head::Told(told), "{n} of {} bytes", whole.len());
            }
        }
    }

    #[test]
    fn files_that_lie_tell_nothing_and_harm_nothing() {
        let png = |change: &dyn Fn(&mut Vec<u8>)| {
            let mut bytes = made(300, 200, Some(6));
            change(&mut bytes);
            head(&bytes)
        };
        assert_eq!(png(&|b| b[16..20].fill(0)), Head::Nothing, "no width");
        assert_eq!(png(&|b| b[20..24].fill(0)), Head::Nothing, "no height");
        assert_eq!(png(&|b| b[12..16].copy_from_slice(b"IDAT")), Head::Nothing, "it doesn't begin with its size");
        // A chunk as long as can be: after the end of any file.
        assert_eq!(png(&|b| b[33..37].fill(0xff)), Head::More);
        assert!(matches!(png(&|b| b[16..24].fill(0xff)), Head::Told(a) if a == 1.0), "as large as can be is only a number");
        // More empty chunks than anybody goes through, and more segments.
        let mut chunks = made(3, 2, None)[..33].to_vec();
        (0..STEPS + 5).for_each(|_| chunks.extend(b"\0\0\0\0teXt\0\0\0\0"));
        assert_eq!(head(&chunks), Head::Nothing);
        let many: Vec<(u8, &[u8])> = vec![(0xe5, &[]); STEPS + 5];
        assert_eq!(head(&jpeg(3, 2, &many)), Head::Nothing);
        let filled = [&[0xff, 0xd8][..], &[0xff; 5000]].concat();
        assert_eq!(head(&filled), Head::Nothing);
        // A length of 0 or 1 would go nowhere; the picture without a frame before it; no marker where one should be.
        for bytes in [&b"\xff\xd8\xff\xe0\0\0\0\0\0\0"[..], b"\xff\xd8\xff\xe0\0\x01\0\0\0\0", b"\xff\xd8\xff\xda\0\x08\0\0\0\0", b"\xff\xd8\x12\x34\0\x08\0\0"] {
            assert_eq!(head(bytes), Head::Nothing, "{bytes:?}");
        }
        assert_eq!(head(&jpeg(0, 200, &[])), Head::Nothing);
        assert_eq!(head(&jpeg(300, 0, &[])), Head::Nothing, "its height comes at the end of the picture");
        // An EXIF that points out of itself, or names more entries than it has, is none.
        for at in [4, 8] {
            let mut lying = exif(6);
            lying[at..at + 2].fill(0xff);
            if at == 8 {
                lying.truncate(12);
            }
            assert_eq!(orientation(&lying), 1);
        }
        assert_eq!(orientation(b""), 1);
        // Nothing else is looked into, whatever it calls itself.
        for other in [&b"GIF89a\x10\0\x10\0"[..], b"II*\0\x08\0\0\0", b"\0\0\0\x18ftypheic", b"%PDF-1.7", b"BM", b"hello"] {
            assert_eq!(head(other), Head::Nothing);
        }
        assert_eq!((head(b""), head(b"\x89PN"), head(b"\xff")), (Head::More, Head::More, Head::More));
    }

    #[test]
    fn any_bytes_at_all_come_to_an_end() {
        // Made-up numbers in the place of a file's own, the same ones each time.
        let mut n = 1u32;
        let mut next = || {
            n = n.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (n >> 24) as u8
        };
        for whole in [made(300, 200, Some(6)), turned(&jpeg(300, 200, &[(0xe0, b"JFIF\0")]), 6)] {
            for _ in 0..20_000 {
                let mut bytes = whole[..whole.len().min(200)].to_vec();
                for _ in 0..1 + next() % 6 {
                    let at = 2 + next() as usize % (bytes.len() - 2);
                    bytes[at] = next();
                }
                if let Head::Told(aspect) = head(&bytes) {
                    assert!(aspect.is_finite() && aspect > 0.0);
                }
            }
        }
    }
}
