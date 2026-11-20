#!/usr/bin/env python3
"""Render public/og-image.png (1200x630), the Open Graph / Twitter card image.

Reproducible: run `python scripts/generate-og-image.py` after changing brand
tokens. Drawn at 2x and downsampled so the rounded corners and type edges stay
crisp.
"""

from __future__ import annotations

import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1200, 630
S = 2  # supersampling factor
BG = (9, 9, 11)
ACCENT = (230, 52, 98)
ACCENT_DARK = (201, 42, 82)
TEXT = (250, 250, 250)
MUTED = (161, 161, 170)
FAINT = (122, 122, 133)

FONT_CANDIDATES_BOLD = [
    r"C:/Windows/Fonts/segoeuib.ttf",
    r"C:/Windows/Fonts/arialbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
FONT_CANDIDATES_REGULAR = [
    r"C:/Windows/Fonts/segoeui.ttf",
    r"C:/Windows/Fonts/arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]


def font(size: int, bold: bool) -> ImageFont.FreeTypeFont:
    for path in FONT_CANDIDATES_BOLD if bold else FONT_CANDIDATES_REGULAR:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    raise SystemExit("No usable TrueType font found")


def build() -> Image.Image:
    canvas = Image.new("RGB", (W * S, H * S), BG)

    # Vertical sheen: slightly lighter at the top so the card does not read flat.
    sheen = Image.new("L", (1, H * S))
    for y in range(H * S):
        sheen.putpixel((0, y), int(26 * (1 - y / (H * S)) ** 2))
    sheen = sheen.resize((W * S, H * S))
    canvas = Image.composite(Image.new("RGB", canvas.size, (24, 24, 28)), canvas, sheen)

    # Accent glow behind the brand mark.
    glow = Image.new("RGB", canvas.size, BG)
    gdraw = ImageDraw.Draw(glow)
    gdraw.ellipse(
        (-260 * S, -320 * S, 620 * S, 460 * S),
        fill=(80, 14, 34),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(120 * S))
    canvas = Image.blend(canvas, glow, 0.55)

    draw = ImageDraw.Draw(canvas)

    # Brand mark: accent rounded square + play triangle.
    mark_x, mark_y, mark = 96 * S, 92 * S, 92 * S
    draw.rounded_rectangle(
        (mark_x, mark_y, mark_x + mark, mark_y + mark),
        radius=24 * S,
        fill=ACCENT,
    )
    tri_cx, tri_cy, tri = mark_x + mark / 2, mark_y + mark / 2, 20 * S
    draw.polygon(
        [
            (tri_cx - tri * 0.62, tri_cy - tri),
            (tri_cx - tri * 0.62, tri_cy + tri),
            (tri_cx + tri * 0.95, tri_cy),
        ],
        fill=TEXT,
    )

    # Wordmark beside the mark.
    word = font(88 * S, bold=True)
    draw.text(
        (mark_x + mark + 34 * S, mark_y + mark / 2),
        "Let’s Stream",
        font=word,
        fill=TEXT,
        anchor="lm",
    )

    # Tagline.
    tagline = font(38 * S, bold=False)
    draw.text(
        (mark_x + 4 * S, 300 * S),
        "Movies, TV shows & live sports",
        font=tagline,
        fill=MUTED,
        anchor="lm",
    )

    # Feature pills, drawn from measured widths so they never overlap.
    title_font = font(24 * S, bold=False)
    x = mark_x + 4 * S
    for label in ("HD streaming", "Watchlist & history", "Live sports"):
        tw = draw.textlength(label, font=title_font)
        pad_x, pad_y = 22 * S, 14 * S
        pill = (x, 372 * S, x + tw + pad_x * 2, 372 * S + 24 * S + pad_y * 2)
        draw.rounded_rectangle(pill, radius=999, outline=(39, 39, 42), width=2 * S)
        draw.text(
            (x + pad_x, pill[1] + (pill[3] - pill[1]) / 2),
            label,
            font=title_font,
            fill=MUTED,
            anchor="lm",
        )
        x = pill[2] + 18 * S

    # Right-side play watermark: keeps the composition from being left-heavy
    # without competing with the wordmark.
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)
    cx, cy, radius = 985 * S, 325 * S, 205 * S
    odraw.ellipse(
        (cx - radius, cy - radius, cx + radius, cy + radius),
        outline=(230, 52, 98, 55),
        width=5 * S,
    )
    odraw.polygon(
        [
            (cx - radius * 0.26, cy - radius * 0.42),
            (cx - radius * 0.26, cy + radius * 0.42),
            (cx + radius * 0.44, cy),
        ],
        fill=(255, 255, 255, 26),
    )
    canvas = Image.alpha_composite(canvas.convert("RGBA"), overlay)

    draw = ImageDraw.Draw(canvas)

    # Footer: domain + accent rule.
    domain = font(26 * S, bold=False)
    draw.text(
        (mark_x + 4 * S, 546 * S),
        "letsstream.chintan992.dev",
        font=domain,
        fill=FAINT,
        anchor="lm",
    )
    draw.rectangle((mark_x, 496 * S, mark_x + 64 * S, 500 * S), fill=ACCENT_DARK)

    return canvas.resize((W, H), Image.LANCZOS)


def main() -> None:
    out = Path(__file__).resolve().parent.parent / "public" / "og-image.png"
    build().save(out, optimize=True)
    print(f"wrote {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
