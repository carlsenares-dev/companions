//! Icons as the pages take them: square, four bytes a pixel (red, green, blue, opacity), row by row from the top, the
//! colors not multiplied with the opacity. Pure.

/// Premultiplied RGBA (what CoreGraphics draws, what the Windows shell gives) to straight RGBA (what the page's ImageData
/// is).
pub(super) fn unpremultiply(pixels: &mut [u8]) {
    for p in pixels.chunks_exact_mut(4) {
        let a = p[3] as u32;
        if a > 0 && a < 255 {
            for c in &mut p[..3] {
                *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
            }
        }
    }
}

/// The Windows shell's pictures are premultiplied; now and then one isn't, and that shows: a color is stronger than its
/// opacity allows. (A little stronger is one that was made smaller: it isn't rounded exactly.)
#[cfg(any(windows, test))]
pub(super) fn straight(mut pixels: Vec<u8>) -> Vec<u8> {
    const ROUNDED: u8 = 2;
    if pixels.chunks_exact(4).all(|p| p[..3].iter().all(|color| *color <= p[3].saturating_add(ROUNDED))) {
        unpremultiply(&mut pixels);
    }
    pixels
}

/// A picture of `width` x `height` in the middle of a square with sides of `size`. None when it doesn't fit.
#[cfg(any(windows, test))]
pub(super) fn centered(pixels: Vec<u8>, width: usize, height: usize, size: usize) -> Option<Vec<u8>> {
    if width == 0 || height == 0 || width > size || height > size || pixels.len() != width * height * 4 {
        return None;
    }
    if (width, height) == (size, size) {
        return Some(pixels);
    }
    let (left, top) = ((size - width) / 2, (size - height) / 2);
    let mut square = vec![0; size * size * 4];
    for (y, row) in pixels.chunks_exact(width * 4).enumerate() {
        let at = ((top + y) * size + left) * 4;
        square[at..at + row.len()].copy_from_slice(row);
    }
    Some(square)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pixels_come_out_straight() {
        // Opaque, half covered red, nothing.
        let mut px = [10, 20, 30, 255, 128, 0, 0, 128, 0, 0, 0, 0];
        unpremultiply(&mut px);
        assert_eq!(px, [10, 20, 30, 255, 255, 0, 0, 128, 0, 0, 0, 0]);
    }

    #[test]
    fn only_a_premultiplied_picture_is_turned_back() {
        assert_eq!(straight(vec![128, 0, 0, 128, 0, 64, 0, 255]), [255, 0, 0, 128, 0, 64, 0, 255]);
        assert_eq!(straight(vec![255, 0, 0, 128, 0, 64, 0, 255]), [255, 0, 0, 128, 0, 64, 0, 255], "red stronger than half");
        assert_eq!(straight(vec![129, 0, 0, 128, 64, 0, 0, 128]), [255, 0, 0, 128, 128, 0, 0, 128], "one that was rounded up");
    }

    #[test]
    fn a_smaller_picture_is_in_the_middle_of_its_square() {
        let red = [255, 0, 0, 255];
        // Two pixels side by side, in a square of 4.
        let square = centered([red, red].concat(), 2, 1, 4).unwrap();
        let drawn: Vec<usize> = square.chunks_exact(4).enumerate().filter(|(_, p)| *p == red).map(|(i, _)| i).collect();
        assert_eq!((square.len(), drawn), (4 * 4 * 4, vec![5, 6]));
        assert_eq!(centered(red.to_vec(), 1, 1, 1), Some(red.to_vec()));
        assert_eq!(centered([red, red].concat(), 2, 1, 1), None, "larger than its square");
        assert_eq!(centered(Vec::new(), 0, 0, 16), None);
        assert_eq!(centered(red.to_vec(), 2, 1, 4), None, "fewer pixels than it says");
    }
}
