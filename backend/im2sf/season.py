"""Load a season settings file (seasons/<SEASON>.json).

Everything that changes between seasons lives in that file: sheet name,
collections and their subgroups, pricebook names and IM column names. The code only knows the keys below.
"""
import json
import os
from dataclasses import dataclass, field
from pathlib import Path

from .templates import SHOPIFY_STATUSES, WHOLESALE_STATUSES

SEASONS_DIR = Path(__file__).resolve().parent.parent / "seasons"


def seasons_dir():
    """Where the season files are: IM2SF_SEASONS_DIR, else backend/seasons next to this package."""
    return Path(os.environ["IM2SF_SEASONS_DIR"]) if os.environ.get("IM2SF_SEASONS_DIR") else SEASONS_DIR

REQUIRED_KEYS = [
    "season", "sheet", "collections", "stop_marker",
    "pricebooks", "bom_hang_tag", "columns",
]

# Logical IM columns the build reads. Each must be listed under "columns".
REQUIRED_COLUMNS = [
    "cat", "season", "content", "gauge", "style", "number", "description",
    "finishing", "color", "whs_mark", "price", "construction", "care_label",
    "packing_volume", "actual_weight", "item_weight", "unit_cost",
    "duty_category", "tariff", "distribution_wt", "bom_qty", "bom_ends",
    "bom_color", "lt_machine", "lt_cp", "lt_link", "lt_qclk", "lt_fin",
    "lt_qcfin", "lt_sew", "lt_st", "lt_qcpre", "lt_emb", "lt_qcfinal",
]


STATUSES = tuple(dict.fromkeys(WHOLESALE_STATUSES + SHOPIFY_STATUSES))
KINDS = ("product", "swatch")
STATUS_SOURCES = ("whs", "whs+label")
LAYOUTS = ("per_size", "per_colour")


class SeasonError(Exception):
    pass


def title_case(collection):
    """IM collection label as Salesforce pricebook names write it: "GAME DAY" → "Game Day"."""
    return " ".join(word.capitalize() for word in collection.split())


@dataclass
class Season:
    season: str
    sheet: str
    family_prefix: str
    collections: dict
    stop_marker: str
    pricebooks: dict
    bom_hang_tag: str
    columns: dict
    path: Path
    # Families of products already in Salesforce (e.g. photoshoot uploads under "F27")
    # that the upload takes over when the IM has the same SKU: a released style keeps
    # the record (and barcode) it already has. Products not in the IM are left alone.
    adopt_families: list = field(default_factory=list)
    # "product" (the season's products) or "swatch" (fabric swatches from their own IM: SKU SWATCH…, one per
    # style + colour, priced like products, DESCRIPTION SWATCH). "wip": the build and review work, the upload is refused.
    kind: str = "product"
    wip: bool = False
    # Where the warehouse status (DESCRIPTION) comes from: "whs" = only the per-colour WHS column (F27, PPIC
    # 16 Nov 2026); "whs+label" = that column, else the label of the status row (F26 and earlier IMs).
    status_source: str = "whs+label"
    # Family per subgroup, where a collection is split (F27: ESSENTIALS -> ESSENTIALS COTTON / ESSENTIALS GRASSY);
    # {collection: {subgroup: family name}}, the family prefix is put in front. Others: the collection name.
    families: dict = field(default_factory=dict)
    # How the sheet lists products: "per_size" = the IM ("STYLE - SIZE" rows closed by status rows);
    # "per_colour" = the swatch IM (sheet SWATCH, 16 Nov 2026): DESCRIPTION is the style alone, one row per
    # colour, no sizes and no status rows (the status comes from the WHS column).
    layout: str = "per_size"
    # Rows 52 × 53 of the IM process columns, for sheets that show the process values without those rows
    # (the swatch IM copies the F27 values): minutes = value × 60 / lt_scale.
    lt_scale: float = None
    # LINK minutes by gauge as the S27 flow did (F27, user 17 Nov 2026): gauge 1/2/3/8/9 -> LT_LK1, 4/5/7 -> LT_LK2,
    # other gauges no LINK column. False = every LINK in LT_LK1, as the F26 template.
    link_by_gauge: bool = False
    # BOM slots sent in Step 4: 11 = the F26 template; F27 sends BOM1–40 (user 19 Nov 2026; was BOM1–18 like the
    # S27 flow, 17 Nov), so long yarn lists in the IM are no longer cut.
    bom_slots: int = 11


def load_season(name_or_path):
    path = Path(name_or_path)
    if path.suffix != ".json":
        path = seasons_dir() / f"{name_or_path}.json"
    if not path.exists():
        raise SeasonError(f"File pengaturan season tidak ditemukan: {path}")

    data = json.loads(path.read_text(encoding="utf-8"))
    missing = [key for key in REQUIRED_KEYS if key not in data]
    if missing:
        raise SeasonError(f"{path.name}: key wajib tidak ada: {', '.join(missing)}")

    missing_columns = [key for key in REQUIRED_COLUMNS if key not in data["columns"]]
    if missing_columns:
        raise SeasonError(f"{path.name}: kolom wajib tidak ada di 'columns': {', '.join(missing_columns)}")

    pricebooks = data["pricebooks"]
    if "standard_id" not in pricebooks:
        raise SeasonError(f"{path.name}: 'pricebooks.standard_id' tidak ada")
    # Names follow the earlier seasons ("F26 Wholesale", "F26 - Game Day") unless written out.
    # An explicit empty "collections" map means Step 3 fills only Wholesale.
    pricebooks.setdefault("wholesale", f"{data['season']} Wholesale")
    pricebooks.setdefault("collections", {c: f"{data['season']} - {title_case(c)}" for c in data["collections"]})
    no_pricebook = [c for c in data["collections"] if c not in pricebooks["collections"]]
    if pricebooks["collections"] and no_pricebook:
        raise SeasonError(f"{path.name}: collection tanpa pricebook: {', '.join(no_pricebook)}")
    # "priced_statuses": statuses whose products get prices; left out = every status (F26).
    unknown = [s for s in pricebooks.get("priced_statuses") or [] if s not in STATUSES]
    if unknown:
        raise SeasonError(f"{path.name}: 'pricebooks.priced_statuses' tidak dikenal: {', '.join(unknown)} "
                          f"(pilih {' / '.join(STATUSES)})")

    kind = data.get("kind", "product")
    if kind not in KINDS:
        raise SeasonError(f"{path.name}: 'kind' harus salah satu dari: {', '.join(KINDS)}")
    status_source = data.get("status_source", "whs+label")
    if status_source not in STATUS_SOURCES:
        raise SeasonError(f"{path.name}: 'status_source' harus salah satu dari: {', '.join(STATUS_SOURCES)}")
    layout = data.get("layout", "per_size")
    if layout not in LAYOUTS:
        raise SeasonError(f"{path.name}: 'layout' harus salah satu dari: {', '.join(LAYOUTS)}")
    lt_scale = data.get("lt_scale")
    if lt_scale is not None and (not isinstance(lt_scale, (int, float)) or lt_scale <= 0):
        raise SeasonError(f"{path.name}: 'lt_scale' harus angka lebih dari 0")
    bom_slots = data.get("bom_slots", 11)
    if not isinstance(bom_slots, int) or not 11 <= bom_slots <= 40:
        raise SeasonError(f"{path.name}: 'bom_slots' harus angka 11–40 (Salesforce punya BOM1–BOM40)")
    families = data.get("families", {})
    for collection, by_subgroup in families.items():
        unknown = [g for g in by_subgroup if g not in data["collections"].get(collection, [])]
        if collection not in data["collections"] or unknown:
            raise SeasonError(f"{path.name}: 'families' menyebut collection/subgroup yang tidak ada: "
                              f"{collection} {', '.join(unknown)}".strip())

    # Family = "<season> - <COLLECTION>", as the old flow built it from the sheet name.
    return Season(**{key: data[key] for key in REQUIRED_KEYS}, path=path,
                  family_prefix=data.get("family_prefix", f"{data['season']} - "),
                  adopt_families=data.get("adopt_families", []), kind=kind, wip=bool(data.get("wip", False)),
                  status_source=status_source, families=families, layout=layout, lt_scale=lt_scale,
                  link_by_gauge=bool(data.get("link_by_gauge", False)), bom_slots=bom_slots)
