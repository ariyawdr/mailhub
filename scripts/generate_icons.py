#!/usr/bin/env python3
"""Generate crisp RGBA PNG and Windows .ico assets for Gmail Pulse."""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
EXT_ICONS = ROOT / "browser-extension" / "public" / "icons"
TAURI_ICONS = ROOT / "desktop-app" / "src-tauri" / "icons"


def render_master(size: int = 512) -> Image.Image:
    """Render a crisp 512x512 master icon using supersampling."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    pad = int(size * 0.06)
    box = [pad, pad, size - pad, size - pad]
    radius = int(size * 0.22)

    # Diagonal blue gradient clipped to rounded squircle mask
    mask = Image.new("L", (size, size), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle(box, radius=radius, fill=255)

    grad = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    g_px = grad.load()
    # Clean cobalt-to-slate-blue gradient (Windows 11 Fluent inspired)
    top_rgb = (37, 99, 235)     # #2563EB
    bot_rgb = (29, 78, 216)     # #1D4ED8
    accent_rgb = (14, 165, 233) # #0EA5E9 subtle corner glow
    denom = max(1, (size - 1) * 2)
    for y in range(size):
        for x in range(size):
            t = (x + y) / denom
            r = int(top_rgb[0] * (1 - t) + bot_rgb[0] * t)
            g = int(top_rgb[1] * (1 - t) + bot_rgb[1] * t)
            b = int(top_rgb[2] * (1 - t) + bot_rgb[2] * t)
            # Subtle top-right sky reflection
            dx = (x - size * 0.78) / (size * 0.55)
            dy = (y - size * 0.18) / (size * 0.55)
            dist = (dx * dx + dy * dy) ** 0.5
            glow = max(0.0, 1.0 - dist) ** 2 * 0.35
            r = min(255, int(r * (1 - glow) + accent_rgb[0] * glow))
            g = min(255, int(g * (1 - glow) + accent_rgb[1] * glow))
            b = min(255, int(b * (1 - glow) + accent_rgb[2] * glow))
            g_px[x, y] = (r, g, b, 255)

    img.paste(grad, (0, 0), mask)

    # Subtle inner edge sheen
    draw.rounded_rectangle(
        [pad + 2, pad + 2, size - pad - 2, size - pad - 2],
        radius=radius - 2,
        outline=(255, 255, 255, 58),
        width=max(2, size // 128),
    )

    # Crisp white envelope body
    env_l = int(size * 0.21)
    env_r = int(size * 0.79)
    env_t = int(size * 0.30)
    env_b = int(size * 0.70)
    env_rad = int(size * 0.055)
    stroke = max(14, int(size * 0.055))

    draw.rounded_rectangle(
        [env_l, env_t, env_r, env_b],
        radius=env_rad,
        fill=(255, 255, 255, 245),
    )

    # Envelope flap cut-out / V-stroke + pulse blip
    flap_color = (29, 78, 216, 255)
    mid_x = size // 2
    flap_y = int(size * 0.525)
    draw.line(
        [(env_l + stroke // 2, env_t + stroke // 2), (mid_x, flap_y), (env_r - stroke // 2, env_t + stroke // 2)],
        fill=flap_color,
        width=int(stroke * 0.92),
        joint="curve",
    )

    # Pulse heartbeat dot on top-right corner of the envelope
    dot_cx = int(size * 0.76)
    dot_cy = int(size * 0.26)
    dot_r = int(size * 0.085)
    draw.ellipse(
        [dot_cx - dot_r - 8, dot_cy - dot_r - 8, dot_cx + dot_r + 8, dot_cy + dot_r + 8],
        fill=(29, 78, 216, 255),
    )
    draw.ellipse(
        [dot_cx - dot_r, dot_cy - dot_r, dot_cx + dot_r, dot_cy + dot_r],
        fill=(16, 185, 129, 255), # Emerald live pulse indicator
    )
    # Specular highlight on pulse dot
    hl_r = int(dot_r * 0.32)
    draw.ellipse(
        [dot_cx - dot_r // 3 - hl_r, dot_cy - dot_r // 3 - hl_r, dot_cx - dot_r // 3 + hl_r, dot_cy - dot_r // 3 + hl_r],
        fill=(255, 255, 255, 180),
    )

    return img


def main() -> None:
    EXT_ICONS.mkdir(parents=True, exist_ok=True)
    TAURI_ICONS.mkdir(parents=True, exist_ok=True)

    master = render_master(512)

    # Browser extension icons (exact pixel sizes required by MV3)
    for size in (16, 32, 48, 128):
        out = EXT_ICONS / f"icon-{size}.png"
        resized = master.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(out, format="PNG")
        print(f"Wrote {out} ({size}x{size})")

    # Tauri PNG icons
    tauri_sizes = {
        "32x32.png": 32,
        "128x128.png": 128,
        "128x128@2x.png": 256,
        "icon.png": 512,
    }
    for name, size in tauri_sizes.items():
        out = TAURI_ICONS / name
        resized = master.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(out, format="PNG")
        print(f"Wrote {out} ({size}x{size})")

    # Multi-resolution Windows .ico file
    ico_out = TAURI_ICONS / "icon.ico"
    ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    master.save(ico_out, format="ICO", sizes=ico_sizes)
    print(f"Wrote {ico_out} (multi-size Windows ICO)")


if __name__ == "__main__":
    main()
