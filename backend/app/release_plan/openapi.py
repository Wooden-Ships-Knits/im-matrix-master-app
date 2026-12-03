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
TBD, cancelled). **The styles in them come from the season's release-plan
sheet**, whose INDEX puts each style in a tab; a tab joins the calendar release
on its day. PDM copies all of it every few minutes by itself (and whenever
someone presses Sync), so `synced_at` says how fresh the answer is — normally
no older than `RELEASE_PLAN_SYNC_MINUTES` (5).

**Auth:** `Authorization: Bearer blast-planner:<secret>` — a standing read-only
token from PDM's `READ_TOKENS`. It never expires and is revoked on PDM's side.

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
                    "named for the style and colour, or the style's main photo when that "
                    "photo's file name says it is this colour. Null when there is none — "
                    "never another colour's picture.",
        examples=["https://dev-plm-master.pt-infashion.com/uploads/s27/colours/beach-v-cotton_mykonos-breaker-white.jpg"])


class Style(BaseModel):
    style_id: int = Field(description="PDM's style id.", examples=[4812])
    name: str = Field(examples=["AMERICAN DREAM CREW CHUNKY COTTON"])
    collection: str | None = Field(description="PDM's collection.", examples=["AMERICANA"])
    slot: Literal[1, 2] = Field(description="Whether this is the style's first release or its second.")
    tab: str = Field(description="The sheet tab that put the style in this release.",
                     examples=["JAN 9-VAL&AM REPEAT"])
    photo_url: str | None = Field(description="The style's photo.")
    release_photo: str | None = Field(
        description="The newest photo uploaded on PDM's release plan and tagged with this "
                    "style — often a shot of several styles together. Null when there is none.")
    colors: list[Colour] = Field(description="The style's colours on SY. Empty: not on SY.")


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
    tabs: list[str] = Field(description="The sheet tabs whose styles are in it. Empty when the "
                                        "sheet has no tab for the date yet.")
    date: dt.date = Field(description="First day, `YYYY-MM-DD`.")
    end_date: dt.date | None = Field(description="Last day, inclusive. Null for one day.")
    tentative: bool = Field(description="Not confirmed (TBD).")
    cancelled: bool
    styles: list[Style] = Field(description="In the order of the sheet's INDEX.")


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
        "tabs": ["JAN 9-VAL&AM REPEAT", "TBD JAN 9-VAL NEW", "JAN 9&10-TBD"],
        "date": "2027-01-09",
        "end_date": None,
        "tentative": False,
        "cancelled": False,
        "styles": [{
            "style_id": 4812,
            "name": "AMERICAN DREAM CREW CHUNKY COTTON",
            "collection": "AMERICANA",
            "slot": 1,
            "tab": "JAN 9-VAL&AM REPEAT",
            "photo_url": "https://dev-plm-master.pt-infashion.com/uploads/s27/american-dream-crew-chunky-cotton_darkest-indigo-real-red-white.jpg",
            "colors": [
                {"name": "DARKEST INDIGO/REAL RED/WHITE",
                 "photo_url": "https://dev-plm-master.pt-infashion.com/uploads/s27/american-dream-crew-chunky-cotton_darkest-indigo-real-red-white.jpg"},
                {"name": "WHITE/SCARLET MACAW/HUDSON BAY", "photo_url": None},
            ],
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
