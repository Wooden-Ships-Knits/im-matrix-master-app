"""Style photos.

Stored under a generated name in the uploads volume — never the client's own
filename, and the content type is checked rather than the extension trusted
(backend.md §8).

Resized on the way in. A phone photo arrives at 3-5MB and the places that
show it are a 160px Matrix card, a 320px design sheet and a ~500px editor
pane — serving the original is 20-40x the bytes anybody can see, and the
Matrix layout shows three hundred of them per season. 1200px on the long
side keeps the editor pane sharp on a retina screen; JPEG because the
sources are photographs of knitwear, where its artefacts are invisible and
its size is a fifth of PNG's. The one case that is NOT re-encoded is a JPEG
already small enough: re-saving a JPEG costs quality for nothing.
"""
import io
import secrets

from fastapi import APIRouter, Body, Depends, File, HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from .. import auth, changes, crops, photos, repo
from ..settings import settings

router = APIRouter(prefix="/api/styles", tags=["styles"])

ALLOWED = {"image/jpeg", "image/png", "image/webp"}

# The long side of what is stored. The biggest place a photo is shown is the
# editor pane at ~500 CSS px, so 1200 is 2.4x that — sharp on retina, tiny
# on disk.
DISPLAY_PX = 1200
JPEG_QUALITY = 82


def shrink(data: bytes) -> tuple[bytes, str]:
    """The bytes to store and the extension they should carry.

    Raises ValueError for anything Pillow cannot read — which also catches a
    file whose content-type header lied.
    """
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("That file is not a readable image") from exc

    # Decide passthrough BEFORE exif_transpose: it returns a copy, and a
    # copy's .format is None, so testing afterwards re-encoded every small
    # JPEG for nothing (caught by the shrink checks).
    upright = img.getexif().get(274, 1) in (None, 1)
    small_jpeg = (img.format == "JPEG" and upright
                  and max(img.size) <= DISPLAY_PX
                  and len(data) <= 300 * 1024)
    if small_jpeg:
        return data, ".jpg"

    # Phones record orientation in EXIF rather than rotating pixels; apply it
    # now or the stored copy lies on its side in any viewer that ignores EXIF.
    img = ImageOps.exif_transpose(img)

    if max(img.size) > DISPLAY_PX:
        img.thumbnail((DISPLAY_PX, DISPLAY_PX), Image.LANCZOS)

    # Photographs with transparency do not exist in this workflow; white
    # matches the card and sheet backgrounds the photos sit on.
    if img.mode in ("RGBA", "LA", "P"):
        background = Image.new("RGB", img.size, (255, 255, 255))
        rgba = img.convert("RGBA")
        background.paste(rgba, mask=rgba.split()[-1])
        img = background
    elif img.mode != "RGB":
        img = img.convert("RGB")

    out = io.BytesIO()
    img.save(out, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
    return out.getvalue(), ".jpg"


async def _store(style_id: int, image: UploadFile) -> str:
    """Check, shrink and write one upload. Returns the path to serve it at.

    Shared by the style photo and the per-colourway photo so the two cannot
    drift: same allowed types, same size limit, same resize, same uploads
    volume, same immutable random name.
    """
    if (image.content_type or "") not in ALLOWED:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG or WebP images")

    data = await image.read()
    limit = settings.max_upload_mb * 1024 * 1024
    if len(data) > limit:
        raise HTTPException(
            status_code=413,
            detail=f"Image is larger than {settings.max_upload_mb} MB",
        )

    try:
        stored, ext = shrink(data)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    # Wherever this machine keeps photos — the uploads volume, or the
    # bucket when one is configured (app/photos.py). The path handed
    # back is the same either way.
    name = f"{style_id}-{secrets.token_hex(6)}{ext}"
    photos.put(name, stored,
               "image/jpeg" if ext == ".jpg" else "application/octet-stream")
    return f"/uploads/{name}"


@router.post("/{style_id}/image")
async def upload_image(style_id: int, image: UploadFile = File(...),
                       who: dict = Depends(auth.require_panel_writer)):
    """The garment's photograph. Panel work: it is on the style card."""
    if not repo.load_style(style_id):
        raise HTTPException(status_code=404, detail="Style not found")
    repo.refuse_if_locked(style_id)
    path = await _store(style_id, image)
    with changes.recorded(style_id, who["username"], "Photo"):
        repo.set_photo(style_id, path)
    return {"image_path": path}


@router.post("/{style_id}/colorway-image")
async def upload_colorway_image(style_id: int, color: str,
                                image: UploadFile = File(...),
                                who: dict = Depends(auth.require_panel_writer)):
    """A photo of one COLOUR of a garment, for the SY-AV sheet.

    The colour is named rather than numbered because save_style deletes and
    re-inserts the colourway rows on every save: an id the client held would
    be gone by the time it uploaded, while the name is the same name it was
    shown.

    It arrives as a QUERY parameter, not a path segment. Colourway names
    contain slashes — "KHAKI/BREAKER WHITE" is an ordinary one — and a %2F
    inside a path is normalised or rejected by proxies and servers before
    any route sees it.

    Checked before the file is written, the same way round as the style
    photo above — a 404 after writing would leave a file in the uploads
    volume that nothing ever points at.
    """
    style = repo.load_style(style_id)
    if not style:
        raise HTTPException(status_code=404, detail="Style not found")
    wanted = (color or "").strip()
    if not any(cw.get("name") == wanted for cw in style.get("colorways") or []):
        raise HTTPException(
            status_code=404,
            detail=f"{color!r} is not a colourway of this style")
    repo.refuse_if_locked(style_id)

    path = await _store(style_id, image)
    repo.set_colorway_photo(style_id, wanted, path)
    return {"image_path": path}


@router.get("/{style_id}/photo-crop")
def read_crop(style_id: int, photo: str):
    """`{original, box}` of one photo, for the crop to open where it was."""
    return repo.photo_crop(photo)


@router.post("/{style_id}/photo-crop")
def crop_photo(style_id: int, payload: dict = Body(...),
               who: dict = Depends(auth.require_panel_writer)):
    """`{photo, color, box}`: show this part of the photo.

    `photo` is the one on the screen, and a crop is refused when somebody
    has put another in its place. `color` names the colour whose own photo
    it is, or is empty for the style's. No `box` puts the whole photo back.

    Always cut from the original, never from an earlier crop, so adjusting
    one twice loses nothing.
    """
    photo = str(payload.get("photo") or "")
    colour = str(payload.get("color") or "").strip() or None
    repo.refuse_if_locked(style_id)
    if not photo.startswith("/uploads/") or repo.photo_of(style_id, colour) != photo:
        raise HTTPException(409, "That photo has changed. Reload the page and try again")
    original = repo.photo_crop(photo)["original"]
    path = original
    if payload.get("box") is not None:
        try:
            box = crops.read_box(payload["box"])
            data = photos.get(original.removeprefix("/uploads/"))
            if data is None:
                raise HTTPException(404, "The file of that photo is missing")
            name = f"{style_id}-{secrets.token_hex(6)}.jpg"
            photos.put(name, crops.cut(data, box), "image/jpeg")
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        path = f"/uploads/{name}"
        repo.add_photo_crop(path, original, box, who["username"])
    if colour:
        repo.set_colorway_photo(style_id, colour, path)
    else:
        with changes.recorded(style_id, who["username"], "Photo"):
            repo.set_photo(style_id, path)
    return {"image_path": path}
