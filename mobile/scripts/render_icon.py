"""Render the AEGIS shield mark for app assets (Pillow only)."""

from pathlib import Path
from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parents[1] / "assets"
N = 1024
S = 4
BACKGROUND = (8, 13, 22)
CYAN = (102, 220, 237)
WHITE = (242, 247, 255)


def mark(size: int, *, background: bool, monochrome: bool = False) -> Image.Image:
    scale = S
    canvas = Image.new("RGBA", (size * scale, size * scale),
                       BACKGROUND + (255,) if background else (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    k = size * scale / 64
    point = lambda x, y: (round(x * k), round(y * k))
    accent = WHITE if monochrome else CYAN
    shield = [point(32, 8), point(52, 16), point(52, 32), point(49, 42),
              point(42, 50), point(32, 57), point(22, 50), point(15, 42),
              point(12, 32), point(12, 16)]
    draw.polygon(shield, fill=BACKGROUND + (255,) if background else (8, 13, 22, 255))
    draw.line(shield + [shield[0]], fill=accent, width=round(1.7 * k), joint="curve")
    draw.line([point(21, 43), point(30, 19), point(34, 19), point(43, 43)],
              fill=WHITE, width=round(3.4 * k), joint="curve")
    draw.line([point(27, 36), point(37, 36)], fill=WHITE, width=round(3.4 * k))
    return canvas.resize((size, size), Image.Resampling.LANCZOS)


if __name__ == "__main__":
    mark(N, background=True).convert("RGB").save(ASSETS / "icon.png")
    mark(N, background=False).save(ASSETS / "splash-icon.png")
    mark(N, background=False).save(ASSETS / "android-icon-foreground.png")
    mark(N, background=False, monochrome=True).save(ASSETS / "android-icon-monochrome.png")
    Image.new("RGB", (N, N), BACKGROUND).save(ASSETS / "android-icon-background.png")
    mark(256, background=True).convert("RGB").save(ASSETS / "favicon.png")
