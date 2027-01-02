# The API

**Generated** from the running app's OpenAPI schema — `notebooks/run.sh api_list.py`. 72 endpoints.

Live and always current, on whichever machine is running it:

| | |
|---|---|
| Swagger UI | `http://127.0.0.1:8085/docs` |
| ReDoc | `http://127.0.0.1:8085/redoc` |
| The schema | `http://127.0.0.1:8085/openapi.json` |

On the VM the backend is published on loopback only, so those
are reachable over an SSH tunnel and not from the web:

```sh
ssh -N -L 8180:127.0.0.1:8180 reports-vm   # then /docs on :8180
```

**Every endpoint below needs a bearer token**, reads included.
Four exceptions, and only four: `/api/auth/*`, because there would
be no way to sign in; `GET /api/health`, which the dev banner reads
before anybody has; `GET /api/downloads/file/*`, which a browser
saves by itself, so its address carries a signed ticket instead; and
`POST /api/computers/check`, where Photo Station's server asks who said
yes to a computer, and shows that computer's ticket and verifier
(main.py, OPEN_PATHS / OPEN_EXACT).

Four kinds of token, all sent as `Authorization: Bearer <token>`:

| | |
|---|---|
| operator | `POST /api/auth/login` with the team password. Reads and writes. Expires in `SESSION_HOURS`. |
| guest | `POST /api/auth/guest`, no password. Reads; every write is 403. Expires the same way. |
| read-only | an entry in `READ_TOKENS`, for another system that syncs. Reads; every write is 403. Never expires — revoked by removing the entry and restarting. |
| time test | `TIME_TEST_TOKEN`. Writes Actual minutes and weights through `/api/time-test`, and opens nothing else, reads included. No other token opens that path. |

Without one, a read is `401 {"error": "Sign in to read this"}`.

## auth

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `POST` | `/api/auth/guest` | Guest | — |
| `POST` | `/api/auth/login` | Login | body |
| `GET` | `/api/auth/me` | Me | authorization |

## meta

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `GET` | `/api/meta` | Get Meta | — |
| `POST` | `/api/meta/{kind}` | Add Meta | body |

## styles

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `GET` | `/api/styles` | List Styles | season, q, color, size, limit |
| `POST` | `/api/styles` | Create Style | body |
| `GET` | `/api/styles/export.csv` | Export Csv | season, q, color, size |
| `GET` | `/api/styles/lookup` | Lookup | q, limit |
| `GET` | `/api/styles/matrix` | Matrix | season, collection, q, start_date, end_date, include_parked, channel, with_unset |
| `DELETE` | `/api/styles/{style_id}` | Delete Style | — |
| `GET` | `/api/styles/{style_id}` | Get Style | — |
| `PUT` | `/api/styles/{style_id}` | Update Style | body |
| `POST` | `/api/styles/{style_id}/colorway-image` | Upload Colorway Image | color, body |
| `GET` | `/api/styles/{style_id}/costing` | Get Costing | — |
| `POST` | `/api/styles/{style_id}/image` | Upload Image | body |
| `POST` | `/api/styles/{style_id}/import` | Import Style | body |
| `POST` | `/api/styles/{style_id}/link` | Link | body |
| `GET` | `/api/styles/{style_id}/names` | Name History | — |
| `GET` | `/api/styles/{style_id}/related` | Related | — |
| `POST` | `/api/styles/{style_id}/unlink` | Unlink | — |

## time-test

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `PUT` | `/api/time-test/styles/{style_id}/actuals` | Put Actuals | body |

`{"panels": {"penel_depan": 16.5}, "operations": {"LINK": 28.25, "SOSOK": null}, "weights": {"S/M": 0.25}}`:
minutes for one garment, and what it weighed finished, in kg by size. The
weight stands beside the one the style is costed on and does not touch it. A
key left out stays as it is, null takes the figure away. Answers `{"id", "changed", "unknown"}`; `unknown` lists operation codes
this app does not have. A locked style is 423.

## matrix

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `GET` | `/api/matrix` | Rows | season, collection, q, include_parked |
| `GET` | `/api/matrix/channels` | Channels | — |
| `GET` | `/api/matrix/colorway-highlights` | Colorway Highlights | — |
| `GET` | `/api/matrix/colorway-marks` | Colorway Marks | — |
| `GET` | `/api/matrix/colorway-tags` | Colorway Tags | — |
| `GET` | `/api/matrix/colorway-zones` | Colorway Zones | — |
| `GET` | `/api/matrix/design` | Design | season, collection, style_id |
| `PUT` | `/api/matrix/design/{style_id}/marks` | Design Marks | body |
| `GET` | `/api/matrix/fields` | Fields | — |
| `GET` | `/api/matrix/highlights` | Highlights | — |
| `GET` | `/api/matrix/mark-notes` | Read Mark Notes | season |
| `PUT` | `/api/matrix/mark-notes` | Write Mark Note | body |
| `GET` | `/api/matrix/marks` | Marks | — |
| `POST` | `/api/matrix/order` | Order | body |
| `GET` | `/api/matrix/ring-marks` | Ring Marks | — |
| `GET` | `/api/matrix/yarn-codes` | Yarn Codes | — |
| `PATCH` | `/api/matrix/{style_id}` | Update | body |
| `DELETE` | `/api/matrix/{style_id}/colorway` | Remove Colorway | color |
| `PATCH` | `/api/matrix/{style_id}/colorway` | Colorway | body |
| `POST` | `/api/matrix/{style_id}/colorway` | Add Colorway | body |
| `POST` | `/api/matrix/{style_id}/colorways/arrange` | Arrange Colorways | body |

## colors

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `GET` | `/api/colors` | Table | — |
| `GET` | `/api/colors/changes` | Changes | — |
| `GET` | `/api/colors/changes.csv` | Changes Csv | — |
| `GET` | `/api/colors/changes/history` | Changes History | limit |
| `GET` | `/api/colors/csat` | Csat Pages | — |
| `DELETE` | `/api/colors/csat/{name}` | Delete Csat | — |
| `GET` | `/api/colors/csat/{name}` | Csat Page | — |
| `PUT` | `/api/colors/csat/{name}` | Save Csat | body |
| `POST` | `/api/colors/palettes` | Create Palette | body |
| `POST` | `/api/colors/proposals` | Save Proposal | body |
| `DELETE` | `/api/colors/proposals/{proposal_id}` | Withdraw Proposal | who |
| `GET` | `/api/colors/review` | Review | status |
| `POST` | `/api/colors/review/{item_id}` | Answer | body |
| `POST` | `/api/colors/subs` | Save Sub | body |
| `DELETE` | `/api/colors/subs/{sub_id}` | Withdraw Sub | who |
| `PATCH` | `/api/colors/{color_id}` | Update | body |
| `GET` | `/api/colors/{color_id}/candidates` | Candidates | — |
| `GET` | `/api/colors/{color_id}/colorways` | Colorways | — |
| `GET` | `/api/colors/{color_id}/styles` | Styles | — |

## checklist

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `GET` | `/api/checklist` | Rows | style_id, season, collection, q |
| `GET` | `/api/checklist/steps` | Steps | — |
| `POST` | `/api/checklist/{style_id}` | Set Step | body |

## sales

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `POST` | `/api/sales/fetch` | Fetch | body |
| `POST` | `/api/sales/import` | Import Sales | body |
| `GET` | `/api/sales/periods` | Periods | season |
| `GET` | `/api/sales/unmatched` | Unmatched | season |

## reports

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `GET` | `/api/reports` | List Reports | status |
| `POST` | `/api/reports` | Create Report | body |
| `DELETE` | `/api/reports/{report_id}` | Delete Report | — |
| `PUT` | `/api/reports/{report_id}` | Update Report | body |
| `POST` | `/api/reports/{report_id}/status` | Set Status | body |

## computers

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `POST` | `/api/computers/check` | Check | body |
| `POST` | `/api/computers/connect` | Connect | body |

## downloads

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `GET` | `/api/downloads/file/{name}` | File | ticket |
| `GET` | `/api/downloads/photo-station` | Photo Station | — |
| `GET` | `/api/downloads/photo-station/{platform}/link` | Link | — |

## other

| | Endpoint | What it does | Takes |
|---|---|---|---|
| `GET` | `/api/health` | Health | — |
| `GET` | `/uploads/{name}` |  Photo | — |
