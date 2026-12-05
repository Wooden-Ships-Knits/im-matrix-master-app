"""The Swagger for /api/v1/release-plan.

The response models here are what FastAPI validates the answer against and
what /docs draws, so the document cannot drift from the code. `v1_document`
cuts the app's OpenAPI down to /api/v1 alone — the file the Blast Planner
team is given (docs/release-plan-openapi.yaml, written by
scripts/release_plan_openapi.py).
"""
import datetime as dt
from typing import Literal

from pydantic import BaseModel, Field

DESCRIPTION = """\
Which styles go out on which release date, with their SY colours and photos.

**Releases come from the Marketing Calendar** (its `release` items: date, name,
collections, TBD, cancelled). **The styles in them are planned on PDM's board**,
dragged from the season's SY-AV styles onto a release and one of its
collections. PDM copies the calendar every few minutes by itself (and whenever
someone presses Sync), so `synced_at` says how fresh the releases are — normally
no older than `RELEASE_PLAN_SYNC_MINUTES` (5); the board's changes are live.

**Auth:** `Authorization: Bearer blast-planner:<secret>` — a standing read-only
token from PDM's `READ_TOKENS`. It never expires and is revoked on PDM's side.

**Double photos** (`double_photos`) are the shoot's pictures of two styles or more,
from its Dropbox, copied into PDM's photos as they come in.

**Photos** (`photo_url`) are links to PDM's `/uploads/…` and need no token. In
Cloud Storage mode they answer 307 to a signed URL that lasts an hour: keep
PDM's link, never the one it redirects to.

**Dates** are calendar days in `America/New_York`. The only timestamps,
`generated_at` and `synced_at`, are UTC.
"""


class Colour(BaseModel):
    """One colour of the style that is on SY, as PDM's SY-AV sheet shows it."""
    name: str = Field(examples=["MYKONOS/BREAKER WHITE"])
    photo_url: str | None = Field(
        description="This colour's photo: a release-plan photo tagged with this colour, "
                    "or PDM's own, or the one in PDM's photo store "
                    "named for the style and colour, or — for a repeat style — its photo from "
                    "the shoot of an earlier season it ran in, or the style's main photo when "
                    "that photo's file name says it is this colour. Null when there is none — "
                    "never another colour's picture.",
        examples=["https://dev-plm-master.pt-infashion.com/uploads/s27/colours/beach-v-cotton_mykonos-breaker-white.jpg"])


class DoubleWith(BaseModel):
    """Another style in the same double photo."""
    style_id: int = Field(examples=[4977])
    name: str = Field(examples=["MINI DAISY V COTTON"])
    colours: list[str] = Field(description="Its colours on the photo, as the file name says them; "
                                           "empty when the name does not say.",
                               examples=[["CHERRY PASTILLE"]])


class DoublePhoto(BaseModel):
    """A double photo: two people, two styles or more (or one style in two colours), from
    the shoot's Dropbox, where the file name has a "D" before the frame number."""
    photo_url: str = Field(examples=["https://dev-plm-master.pt-infashion.com/uploads/s27/doubles/"
                                     "kate-striped-v-cotton+mini-daisy-v-cotton-m0117-0123456789.jpg"])
    shoot: str | None = Field(description="The season it was taken. A repeat style's double photos "
                                          "are often from the season it was new.",
                              examples=["S26"])
    colours: list[str] = Field(description="This style's colours on the photo; empty when the file "
                                           "name does not say.",
                               examples=[["CAPRICE PINK"]])
    with_: list[DoubleWith] = Field(alias="with", description="The other styles in the photo. Empty "
                                                              "when it is this style alone, in two "
                                                              "colours, or the other style is not in "
                                                              "PDM.")


class Style(BaseModel):
    style_id: int = Field(description="PDM's style id.", examples=[4812])
    name: str = Field(examples=["AMERICAN DREAM CREW CHUNKY COTTON"])
    collection: str | None = Field(description="PDM's collection.", examples=["AMERICANA"])
    slot: int = Field(description="Which of the style's releases this is, by date: 1 for its "
                                  "first, 2 for its second, …", ge=1)
    release_collection: str = Field(description="The release's collection the style is planned "
                                                "under on PDM's board; empty when none.",
                                    examples=["AMERICANA"])
    photo_url: str | None = Field(description="The style's photo.")
    release_photo: str | None = Field(
        description="The newest photo uploaded on PDM's release plan and tagged with this "
                    "style — often a shot of several styles together. Null when there is none.")
    colors: list[Colour] = Field(description="The style's colours on SY. Empty: not on SY.")
    double_photos: list[DoublePhoto] = Field(
        description="The shoot's double photos with this style in them, by frame. The same "
                    "photo is on every style in it. Empty when there are none (yet).")


class Release(BaseModel):
    id: str = Field(description="`<season>:cal-<calendar id>` for a Marketing Calendar release; "
                                "`<season>:tab-<sheet tab id>` for a sheet tab the calendar "
                                "has no release for.",
                    examples=["S27:cal-4675"])
    season: str = Field(examples=["S27"])
    name: str = Field(description="The calendar's name for it (the tab's title for a tab the "
                                  "calendar does not have).",
                      examples=["V DAY RELEASE / REPEATS AMERICANA RELEASE"])
    calendar_id: str | None = Field(description="The Marketing Calendar item's `id`: join on this. "
                                                "Null for a tab the calendar does not have.",
                                    examples=["4675"])
    collections: list[str] = Field(description="The calendar's collections for this release.",
                                   examples=[["VDAY", "AMERICANA"]])
    date: dt.date = Field(description="First day, `YYYY-MM-DD`.")
    end_date: dt.date | None = Field(description="Last day, inclusive. Null for one day.")
    tentative: bool = Field(description="Not confirmed (TBD).")
    cancelled: bool
    styles: list[Style] = Field(description="As planned on PDM's board: by collection, then in "
                                            "the order placed.")


class ReleasePlan(BaseModel):
    generated_at: dt.datetime = Field(description="When this answer was made, UTC.")
    synced_at: dt.datetime | None = Field(
        description="The oldest last-sync among the seasons in the answer, UTC. Null when "
                    "`releases` is empty.")
    date_time_zone: Literal["America/New_York"]
    releases: list[Release] = Field(description="By date. Empty when nothing is planned — "
                                                "not an error.")


class ErrorDetail(BaseModel):
    code: Literal["unauthorized", "forbidden", "not_found", "invalid_range"]
    message: str


class Error(BaseModel):
    error: ErrorDetail


EXAMPLE = {
    "generated_at": "2026-12-03T05:30:00Z",
    "synced_at": "2026-12-03T05:26:56Z",
    "date_time_zone": "America/New_York",
    "releases": [{
        "id": "S27:cal-4675",
        "season": "S27",
        "name": "V DAY RELEASE / REPEATS AMERICANA RELEASE",
        "calendar_id": "4675",
        "collections": ["VDAY", "AMERICANA"],
        "date": "2027-01-09",
        "end_date": None,
        "tentative": False,
        "cancelled": False,
        "styles": [{
            "style_id": 4812,
            "name": "AMERICAN DREAM CREW CHUNKY COTTON",
            "collection": "AMERICANA",
            "slot": 1,
            "release_collection": "AMERICANA",
            "photo_url": "https://dev-plm-master.pt-infashion.com/uploads/s27/american-dream-crew-chunky-cotton_darkest-indigo-real-red-white.jpg",
            "colors": [
                {"name": "DARKEST INDIGO/REAL RED/WHITE",
                 "photo_url": "https://dev-plm-master.pt-infashion.com/uploads/s27/american-dream-crew-chunky-cotton_darkest-indigo-real-red-white.jpg"},
                {"name": "WHITE/SCARLET MACAW/HUDSON BAY", "photo_url": None},
            ],
            "double_photos": [{
                "photo_url": "https://dev-plm-master.pt-infashion.com/uploads/s27/doubles/american-dream-crew-chunky-cotton+flag-crew-cotton-h0117-0123456789.jpg",
                "shoot": "S26",
                "colours": ["DARKEST INDIGO/REAL RED/WHITE"],
                "with": [{"style_id": 4790, "name": "FLAG CREW COTTON",
                          "colours": ["BREAKER WHITE"]}],
            }],
        }],
    }],
}


def _error(code, message, when):
    return {"model": Error, "description": when,
            "content": {"application/json": {"example": {"error": {"code": code, "message": message}}}}}


RESPONSES = {
    200: {"description": "The plan for the range.",
          "content": {"application/json": {"example": EXAMPLE}}},
    401: _error("unauthorized", "A valid token is required.",
                "Token missing, wrong or revoked."),
    404: _error("not_found", "No such endpoint.", "Unknown path under /api/v1/."),
    422: _error("invalid_range", "Both from and to are required, as YYYY-MM-DD.",
                "`from` or `to` missing or not a date, `to` before `from`, or more than "
                "400 days apart."),
}


def v1_document() -> dict:
    """The app's OpenAPI, cut down to /api/v1 and the schemas it uses."""
    from ..main import app  # noqa: PLC0415 - the app imports this module

    full = app.openapi()
    paths = {p: v for p, v in full["paths"].items() if p.startswith("/api/v1/")}
    schemas = full["components"]["schemas"]
    keep, todo = set(), [paths]
    while todo:
        node = todo.pop()
        if isinstance(node, dict):
            ref = node.get("$ref", "")
            if ref.startswith("#/components/schemas/"):
                name = ref.rsplit("/", 1)[-1]
                if name not in keep:
                    keep.add(name)
                    todo.append(schemas[name])
            todo.extend(node.values())
        elif isinstance(node, list):
            todo.extend(node)
    return {
        "openapi": full["openapi"],
        "info": {"title": "PDM release plan API", "version": "1.0.0",
                 "description": DESCRIPTION},
        "servers": [{"url": "https://dev-plm-master.pt-infashion.com",
                     "description": "The PDM on the VM today; change when production has its own address"}],
        "paths": paths,
        "components": {"schemas": {n: schemas[n] for n in sorted(keep)},
                       "securitySchemes": full["components"]["securitySchemes"]},
    }
