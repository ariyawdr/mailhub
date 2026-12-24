/// Pure-Rust 32×32 RGBA system tray icon renderer with dynamic unread count badge.
/// Zero OS graphics dependencies so it builds and tests cleanly on any host.

pub const TRAY_ICON_SIZE: u32 = 32;

const GLYPH_WIDTH: usize = 3;
const GLYPH_HEIGHT: usize = 5;

fn digit_glyph(ch: char) -> Option<[u8; GLYPH_HEIGHT]> {
    match ch {
        '0' => Some([0b111, 0b101, 0b101, 0b101, 0b111]),
        '1' => Some([0b010, 0b110, 0b010, 0b010, 0b111]),
        '2' => Some([0b111, 0b001, 0b111, 0b100, 0b111]),
        '3' => Some([0b111, 0b001, 0b111, 0b001, 0b111]),
        '4' => Some([0b101, 0b101, 0b111, 0b001, 0b001]),
        '5' => Some([0b111, 0b100, 0b111, 0b001, 0b111]),
        '6' => Some([0b111, 0b100, 0b111, 0b101, 0b111]),
        '7' => Some([0b111, 0b001, 0b001, 0b010, 0b010]),
        '8' => Some([0b111, 0b101, 0b111, 0b101, 0b111]),
        '9' => Some([0b111, 0b101, 0b111, 0b001, 0b111]),
        '+' => Some([0b000, 0b010, 0b111, 0b010, 0b000]),
        _ => None,
    }
}

fn set_pixel(buf: &mut [u8], size: u32, x: i32, y: i32, rgba: [u8; 4]) {
    if x < 0 || y < 0 || x >= size as i32 || y >= size as i32 {
        return;
    }
    let idx = ((y as u32 * size + x as u32) * 4) as usize;
    let src_a = rgba[3] as f32 / 255.0;
    let dst_a = buf[idx + 3] as f32 / 255.0;
    let out_a = src_a + dst_a * (1.0 - src_a);
    if out_a <= 0.0 {
        return;
    }
    for c in 0..3 {
        let out_c = (rgba[c] as f32 * src_a + buf[idx + c] as f32 * dst_a * (1.0 - src_a)) / out_a;
        buf[idx + c] = out_c.round().clamp(0.0, 255.0) as u8;
    }
    buf[idx + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
}

fn fill_rounded_rect(
    buf: &mut [u8],
    size: u32,
    x0: i32,
    y0: i32,
    x1: i32,
    y1: i32,
    radius: i32,
    rgba: [u8; 4],
) {
    let r = radius as f32;
    for y in y0..=y1 {
        for x in x0..=x1 {
            let cx = if x < x0 + radius {
                (x0 + radius - x) as f32
            } else if x > x1 - radius {
                (x - (x1 - radius)) as f32
            } else {
                0.0
            };
            let cy = if y < y0 + radius {
                (y0 + radius - y) as f32
            } else if y > y1 - radius {
                (y - (y1 - radius)) as f32
            } else {
                0.0
            };
            if cx * cx + cy * cy <= r * r + 0.5 {
                set_pixel(buf, size, x, y, rgba);
            }
        }
    }
}

fn draw_line(buf: &mut [u8], size: u32, x0: i32, y0: i32, x1: i32, y1: i32, thickness: i32, rgba: [u8; 4]) {
    let steps = (x1 - x0).abs().max((y1 - y0).abs()).max(1);
    for i in 0..=steps {
        let t = i as f32 / steps as f32;
        let px = (x0 as f32 + (x1 - x0) as f32 * t).round() as i32;
        let py = (y0 as f32 + (y1 - y0) as f32 * t).round() as i32;
        for dy in -thickness..=thickness {
            for dx in -thickness..=thickness {
                if dx * dx + dy * dy <= thickness * thickness + 1 {
                    set_pixel(buf, size, px + dx, py + dy, rgba);
                }
            }
        }
    }
}

/// Renders a 32×32 RGBA buffer representing the Gmail Pulse tray icon with an
/// unread counter pill badge (e.g. `1`, `9`, `99`, `99+`) and connection status tint.
pub fn render_tray_icon_rgba(unread_count: u32, connected: bool) -> Vec<u8> {
    let size = TRAY_ICON_SIZE;
    let mut buf = vec![0u8; (size * size * 4) as usize];

    let bg = if connected {
        [37, 99, 235, 255] // Cobalt Blue
    } else {
        [100, 116, 139, 255] // Slate when offline
    };
    let flap = if connected {
        [29, 78, 216, 255]
    } else {
        [71, 85, 105, 255]
    };

    // Base rounded squircle
    fill_rounded_rect(&mut buf, size, 2, 2, 29, 29, 6, bg);
    // White envelope body
    fill_rounded_rect(&mut buf, size, 6, 10, 25, 23, 2, [255, 255, 255, 250]);
    // Envelope V-flap
    draw_line(&mut buf, size, 8, 12, 16, 17, 1, flap);
    draw_line(&mut buf, size, 16, 17, 23, 12, 1, flap);

    if unread_count > 0 {
        let label = if unread_count > 99 {
            "99+".to_string()
        } else {
            unread_count.to_string()
        };

        let chars: Vec<char> = label.chars().collect();
        let text_w = (chars.len() * (GLYPH_WIDTH + 1)).saturating_sub(1) as i32;
        let badge_w = (text_w + 6).max(12);
        let badge_h = 11;
        let x1 = 31;
        let x0 = (x1 - badge_w).max(0);
        let y0 = 0;
        let y1 = y0 + badge_h;

        // Subtle outer border for contrast against light/dark Windows taskbars
        fill_rounded_rect(&mut buf, size, x0.saturating_sub(1), y0, x1, y1 + 1, 5, [15, 23, 42, 180]);
        fill_rounded_rect(&mut buf, size, x0, y0, x1, y1, 5, [220, 38, 38, 255]); // Crisp red unread pill

        let start_x = x0 + (badge_w - text_w) / 2 + 1;
        let start_y = y0 + (badge_h - GLYPH_HEIGHT as i32) / 2 + 1;

        for (idx, ch) in chars.iter().enumerate() {
            if let Some(rows) = digit_glyph(*ch) {
                let gx = start_x + (idx * (GLYPH_WIDTH + 1)) as i32;
                for (ry, row_bits) in rows.iter().enumerate() {
                    for rx in 0..GLYPH_WIDTH {
                        if (row_bits >> (GLYPH_WIDTH - 1 - rx)) & 1 == 1 {
                            set_pixel(&mut buf, size, gx + rx as i32, start_y + ry as i32, [255, 255, 255, 255]);
                        }
                    }
                }
            }
        }
    } else if connected {
        // Live green dot when connected with zero unread
        fill_rounded_rect(&mut buf, size, 23, 2, 29, 8, 3, [16, 185, 129, 255]);
    }

    buf
}
