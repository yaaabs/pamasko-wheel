"""Render localized Play listing compositions from real UI captures and copy."""

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
PINE = (24, 70, 56)
GOLD = (232, 199, 127)
CREAM = (244, 233, 212)
PAPER = (255, 252, 246)
RED = (156, 61, 69)
WIDTH, HEIGHT = 1080, 1920


def font(path: Path, size: int):
    return ImageFont.truetype(str(path), size)


def fit_font(text, file_path, start_size, max_width):
    size = start_size
    while size > 34:
        candidate = font(file_path, size)
        box = candidate.getbbox(text)
        if box[2] - box[0] <= max_width:
            return candidate
        size -= 2
    return font(file_path, size)


def feature_graphic(locale, illustration, mark_path, out_dir, title_font, body_font):
    background = Image.new("RGB", (1024, 500), (12, 55, 43))
    art = Image.open(illustration).convert("RGB")
    art.thumbnail((817, 500), Image.Resampling.LANCZOS)
    background.paste(art, (1024 - art.width, 0))
    draw = ImageDraw.Draw(background)
    mark = Image.open(mark_path).convert("RGBA")
    mark = mark.crop(mark.getchannel('A').point(lambda value: 255 if value > 200 else 0).getbbox())
    mark.thumbnail((54, 62), Image.Resampling.LANCZOS)
    background.paste(mark, (48, 40), mark)
    draw = ImageDraw.Draw(background)
    title = "Pamasko Wheel"
    tagline = "Pamasko, with a twist." if locale == "en-US" else "Pamasko, may twist."
    draw.text((118, 45), title, font=fit_font(title, title_font, 44, 435), fill=PAPER, stroke_width=0)
    draw.rounded_rectangle((52, 123, 450, 128), radius=2, fill=GOLD)
    draw.text((52, 155), tagline, font=fit_font(tagline, body_font, 34, 440), fill=CREAM)
    draw.text((52, 218), "Set the gifts. Give it a spin." if locale == "en-US" else "Set ang gifts. Spin na.", font=font(body_font, 23), fill=GOLD)
    draw.text((52, 266), "Ready for Christmas. Even offline." if locale == "en-US" else "Ready sa Pasko. Kahit offline.", font=font(body_font, 23), fill=CREAM)
    background.save(out_dir / "feature-graphic.jpg", format="JPEG", quality=94, subsampling=0, optimize=True)


def wrap_lines(text, draw, face, max_width):
    words = text.split()
    lines, current = [], ""
    for word in words:
        trial = f"{current} {word}".strip()
        if current and draw.textbbox((0, 0), trial, font=face)[2] > max_width:
            lines.append(current)
            current = word
        else:
            current = trial
    if current:
        lines.append(current)
    return lines


def render_screenshot(locale, item, source_dir, out_dir, title_path, body_path, regular_path):
    canvas = Image.new("RGB", (WIDTH, HEIGHT), CREAM)
    draw = ImageDraw.Draw(canvas)
    title_face = fit_font(item["headline"], title_path, 72, 960)
    caption_face = font(body_path, 34)
    micro_face = font(regular_path, 25)

    mark = Image.open(ROOT / "design/pamasko-mark-transparent.png").convert("RGBA")
    mark = mark.crop(mark.getchannel('A').point(lambda value: 255 if value > 200 else 0).getbbox())
    mark.thumbnail((40, 48), Image.Resampling.LANCZOS)
    canvas.paste(mark, (61, 66), mark)
    draw.text((119, 67), "PAMASKO WHEEL", font=font(body_path, 31), fill=PINE)

    lines = wrap_lines(item["headline"], draw, title_face, 950)
    y = 152
    for line in lines:
        draw.text((WIDTH // 2, y), line, anchor="ma", font=title_face, fill=PINE)
        y += 76
    caption_lines = wrap_lines(item["caption"], draw, caption_face, 940)
    y += 8
    for line in caption_lines:
        draw.text((WIDTH // 2, y), line, anchor="ma", font=caption_face, fill=RED)
        y += 48

    source = Image.open(source_dir / item["capture"]).convert("RGB")
    max_w, max_h = 568, 1220
    factor = min(max_w / source.width, max_h / source.height)
    size = (round(source.width * factor), round(source.height * factor))
    screen = source.resize(size, Image.Resampling.LANCZOS)
    frame_w, frame_h = size[0] + 28, size[1] + 28
    left = (WIDTH - frame_w) // 2
    top = max(500, y + 40)
    if top + frame_h > 1845:
        top = 1845 - frame_h
    shadow = Image.new("RGBA", (frame_w + 80, frame_h + 80), (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow)
    shadow_draw.rounded_rectangle((36, 36, frame_w + 36, frame_h + 36), radius=38, fill=(24, 70, 56, 72))
    canvas.paste(shadow, (left - 28, top - 18), shadow)
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((left, top, left + frame_w, top + frame_h), radius=30, fill=PAPER, outline=GOLD, width=4)
    canvas.paste(screen, (left + 14, top + 14))

    draw = ImageDraw.Draw(canvas)
    footer = "Core play works offline" if locale == "en-US" else "Gagana offline ang pangunahing laro"
    draw.text((WIDTH // 2, 1873), footer, anchor="mm", font=micro_face, fill=PINE)
    canvas.save(out_dir / (Path(item["capture"]).stem + ".png"), format="PNG", optimize=True)


def main():
    root = Path(__file__).resolve().parents[1]
    data = json.loads((root / "screenshots.json").read_text(encoding="utf-8"))
    display = root / "design" / "fonts" / "PamaskoDisplay.ttf"
    body = regular = display
    illustration = root / "design" / "feature-illustration-source.png"
    icon = Image.open(root / "design" / "pamasko-android-icon-source.png").convert("RGBA")
    mark = root / "design" / "pamasko-mark-transparent.png"
    for locale, items in data.items():
        out_dir = root / "exports" / locale
        out_dir.mkdir(parents=True, exist_ok=True)
        icon.resize((512, 512), Image.Resampling.LANCZOS).save(out_dir / "app-icon.png", format="PNG", optimize=True)
        feature_graphic(locale, illustration, mark, out_dir, display, body)
        screenshot_dir = root / "source-captures" / locale
        out_screens = out_dir / "screenshots"
        out_screens.mkdir(parents=True, exist_ok=True)
        for item in items:
            render_screenshot(locale, item, screenshot_dir, out_screens, display, body, regular)
    print("Rendered 2 localized feature graphics, 2 icons, and 16 screenshot compositions.")


if __name__ == "__main__":
    main()
