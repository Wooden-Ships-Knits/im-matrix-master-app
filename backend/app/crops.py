"""Cutting a photo to the part a sheet should show."""
import io
import math

from PIL import Image, ImageOps, UnidentifiedImageError

# As large as an uploaded photo is kept (routers/uploads.py).
LONGEST_PX = 1200
# Cut from a photo that is a JPEG already, so a little above an upload's 82.
QUALITY = 90
# How far a box may be from the photo's own size, either way.
SMALLEST, LARGEST = 0.02, 12


def read_box(box) -> dict:
    """The box as four numbers, or a ValueError."""
    try:
        x, y, w, h = (float(box[k]) for k in ("x", "y", "w", "h"))
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("The crop needs x, y, w and h") from exc
    if not all(math.isfinite(n) for n in (x, y, w, h)):
        raise ValueError("The crop needs x, y, w and h")
    if not (SMALLEST <= w <= LARGEST and SMALLEST <= h <= LARGEST):
        raise ValueError("That crop is too small or too large")
    if x >= 1 or y >= 1 or x + w <= 0 or y + h <= 0:
        raise ValueError("That crop has none of the photo in it")
    return {"x": x, "y": y, "w": w, "h": h}


def cut(data: bytes, box: dict) -> bytes:
    """`box` of this photo as a JPEG. White where it reaches past the photo.

    Never made larger than it is: a tight crop is a small file.
    """
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("That photo cannot be read") from exc
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA", "P"):
        rgba = img.convert("RGBA")
        img = Image.new("RGB", rgba.size, (255, 255, 255))
        img.paste(rgba, mask=rgba.split()[-1])
    elif img.mode != "RGB":
        img = img.convert("RGB")

    wide, high = img.size
    left, top = box["x"] * wide, box["y"] * high
    w, h = box["w"] * wide, box["h"] * high
    by = min(1.0, LONGEST_PX / max(w, h))
    out = Image.new("RGB", (max(1, round(w * by)), max(1, round(h * by))), (255, 255, 255))
    # Only the part of the photo that is in the box, so a box far larger
    # than the photo costs no more memory than the photo.
    x0, y0 = max(0, math.floor(left)), max(0, math.floor(top))
    x1, y1 = min(wide, math.ceil(left + w)), min(high, math.ceil(top + h))
    part = img.crop((x0, y0, x1, y1))
    if by < 1:
        part = part.resize((max(1, round(part.width * by)), max(1, round(part.height * by))),
                           Image.LANCZOS)
    out.paste(part, (round((x0 - left) * by), round((y0 - top) * by)))
    buf = io.BytesIO()
    out.save(buf, "JPEG", quality=QUALITY, optimize=True, progressive=True)
    return buf.getvalue()
