"""Cropping a photo (app/crops.py). Pictures made here, no database."""
import io

import pytest
from PIL import Image

from app import crops


def photo(size=(400, 200)):
    """Left half red, right half blue."""
    img = Image.new("RGB", size, (255, 0, 0))
    img.paste((0, 0, 255), (size[0] // 2, 0, size[0], size[1]))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def opened(data):
    return Image.open(io.BytesIO(data)).convert("RGB")


def near(a, b):
    return all(abs(x - y) < 12 for x, y in zip(a, b))


def test_a_part_of_the_photo():
    out = opened(crops.cut(photo(), {"x": 0.5, "y": 0, "w": 0.5, "h": 1}))
    assert out.size == (200, 200)
    assert near(out.getpixel((100, 100)), (0, 0, 255))


def test_past_the_edge_is_white():
    out = opened(crops.cut(photo(), {"x": -0.5, "y": -0.5, "w": 2, "h": 2}))
    assert out.size == (800, 400)
    assert near(out.getpixel((20, 20)), (255, 255, 255))
    assert near(out.getpixel((300, 200)), (255, 0, 0))
    assert near(out.getpixel((500, 200)), (0, 0, 255))


def test_never_longer_than_an_upload():
    assert max(opened(crops.cut(photo((2400, 1200)), {"x": 0, "y": 0, "w": 1, "h": 1})).size) == 1200


@pytest.mark.parametrize("box", [None, {}, {"x": 0, "y": 0, "w": 0, "h": 1}, {"x": 2, "y": 0, "w": 1, "h": 1},
                                 {"x": 0, "y": 0, "w": float("nan"), "h": 1}, {"x": 0, "y": 0, "w": 99, "h": 1}])
def test_a_box_that_is_no_crop(box):
    with pytest.raises(ValueError):
        crops.read_box(box)
