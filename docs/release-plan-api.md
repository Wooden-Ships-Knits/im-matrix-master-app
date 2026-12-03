# PDM → Blast Planner: the release plan API

**Status: built on `feat/release-plan` (2026-12-03), not yet deployed.** It follows the conventions of the Blast
Planner's own proposal for the Marketing Calendar (`marketing-calendar.md`), so the two read alike.

**Swagger:** [`release-plan-openapi.yaml`](release-plan-openapi.yaml) (OpenAPI 3.1, open it in
https://editor.swagger.io or any OpenAPI tool), and live at `/docs#/v1` on PDM's backend. Both are
generated from the code; regenerate the file with
`docker compose exec -T backend python -m scripts.release_plan_openapi > docs/release-plan-openapi.yaml`.

The Blast Planner backend reads which styles go out on which release date, with their colours and photos. Server to
server: the token never reaches a browser. The Blast Planner never writes to PDM.

## Request

```
GET https://<PDM>/api/v1/release-plan?from=2027-01-01&to=2027-06-30
Authorization: Bearer blast-planner:<secret>
Accept: application/json
```

| Parameter | Required | Meaning |
|---|---|---|
| `from`, `to` | yes | Dates, inclusive, at most 400 days apart. Returns every release whose `date`–`end_date` overlaps the range |

- Every season in the range is included, in one response, without paging.
- Releases without a date yet (a "TBD" tab with no day in its title) are left out.

## Response: 200

```json
{
  "generated_at": "2026-12-03T02:15:00Z",
  "synced_at": "2026-12-03T01:50:12Z",
  "date_time_zone": "America/New_York",
  "releases": [
    {
      "id": "S27:cal-4675",
      "season": "S27",
      "name": "V DAY RELEASE / REPEATS AMERICANA RELEASE",
      "calendar_id": "4675",
      "tabs": ["JAN 9-VAL&AM REPEAT", "TBD JAN 9-VAL NEW", "JAN 9&10-TBD"],
      "date": "2027-01-09",
      "end_date": null,
      "tentative": false,
      "cancelled": false,
      "styles": [
        {
          "style_id": 4812,
          "name": "AMERICAN DREAM CREW CHUNKY COTTON",
          "collection": "AMERICANA",
          "slot": 1,
          "tab": "JAN 9-VAL&AM REPEAT",
          "photo_url": "https://<PDM>/uploads/s27/american-dream-crew_navy.jpg",
          "colors": [
            { "name": "NAVY", "photo_url": "https://<PDM>/uploads/s27/american-dream-crew_navy.jpg" },
            { "name": "BREAKER WHITE", "photo_url": null }
          ]
        }
      ]
    }
  ]
}
```

(Ids and photo names are made up.)

### Envelope

| Field | Type | Meaning |
|---|---|---|
| `generated_at` | string, UTC timestamp | When the response was made |
| `synced_at` | string, UTC timestamp, or null | The oldest last-sync among the seasons in the response. PDM copies the plan from the Marketing Calendar and the team's sheet every 5 minutes by itself (`RELEASE_PLAN_SYNC_MINUTES`) and whenever someone presses Sync, so this says how fresh it is. Null when `releases` is empty |
| `date_time_zone` | string | Always `America/New_York`, the zone of the dates |
| `releases` | array | Ordered by `date`. Empty when nothing is planned |

### Release

| Field | Type | Meaning |
|---|---|---|
| `id` | string | `<season>:cal-<calendar id>` for a Marketing Calendar release; `<season>:tab-<sheet tab id>` for a sheet tab the calendar has no release for |
| `season` | string | `S27`, `F27` … |
| `name` | string | The Marketing Calendar's name for the release (or the tab's title, for a tab the calendar does not have) |
| `calendar_id` | string or null | The Marketing Calendar item's `id`: join on this. Null for a tab the calendar does not have |
| `tabs` | array of strings | The release-plan sheet's tabs whose styles are in this release. Empty when the sheet has no tab for the date yet |
| `date`, `end_date` | `YYYY-MM-DD`; `end_date` may be null | The day(s) of the release, from the calendar |
| `tentative` | boolean | From the calendar (or "TBD" in the title, for a tab the calendar does not have) |
| `cancelled` | boolean | From the calendar |
| `styles` | array | In the order of the team's INDEX |

### Style

| Field | Type | Meaning |
|---|---|---|
| `style_id` | number | PDM's style id |
| `name` | string | The style name |
| `collection` | string or null | PDM's collection |
| `slot` | 1 or 2 | Which release this is for the style: its first, or its second |
| `tab` | string | The sheet tab that put the style in this release |
| `photo_url` | string or null | The style's photo |
| `release_photo` | string or null | The newest photo uploaded on PDM's release plan and tagged with this style. One photo can be tagged with several styles (a model in two sweaters), so the same link can appear on several styles |
| `colors` | array of `{name, photo_url}` | The style's colours **on SY**, as PDM's SY-AV sheet shows them (the release plan names styles, not colours). May be empty: the style is not on SY. A colour's `photo_url` is its own photo (PDM's, or the one in PDM's photo store named for the style and colour); or the style's main photo when that photo's file name says it is this colour; otherwise null — never another colour's picture |

## Photos

- `photo_url` values are absolute links to PDM's `/uploads/…`, and **need no token**, so a browser can show them in
  `<img src>`.
- When PDM keeps photos in Cloud Storage, the link answers with a redirect to a signed URL that lasts an hour. Store
  and use PDM's link, never the URL it redirects to.

## Auth

- A standing read-only token, sent as `Authorization: Bearer blast-planner:<secret>`. The whole entry, label
  included, is the token.
- It does not expire. It is revoked by removing it from PDM's `READ_TOKENS` and restarting PDM's backend.
- **It can read every `GET` under PDM's `/api/`, not only this endpoint.** Writing is refused.
- HTTPS only. Keep it in the Blast Planner's `backend/.env`, never in a URL or a log.

## Errors

JSON, never an HTML page and never a redirect:

```json
{ "error": { "code": "unauthorized", "message": "A valid token is required." } }
```

| Status | `code` | When |
|---|---|---|
| 401 | `unauthorized` | Token missing, wrong or revoked |
| 403 | `forbidden` | A write was attempted with the read-only token |
| 404 | `not_found` | Unknown path under `/api/v1/` |
| 422 | `invalid_range` | `from` or `to` missing or not a date, `to` before `from`, or more than 400 days |
| 5xx, timeout | – | Keep the last plan and try again later |

**Nothing planned is not an error:** 200 with `"releases": []`.
