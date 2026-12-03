"""Reps sample list: which S/M products get a sample product.

The list is the JSON made from the season's MATRIX MASTER (e.g. "raw (2).json"): per style its
sheet ("ESSENTIALS COTTON") and colour groups; the colours above the black line are the reps
samples (PPIC, 16 Nov 2026). It replaces the IM's REPS COLOR column.

A colour is matched to an S/M product of the same style in the collection the sheet starts with,
by its yarns (COLOR1, COLOR2, ... of the IM BOM), in order: exactly, else on the part both list
(the IM reads only the first BOM slots), else by the colour name against WS TAG COLOR. Buttons (XB…)
and stamps (STAMP-…) are left out on both sides: the IM BOM has them between the yarns, the list
names a button only sometimes. A yarn the list writes without its code ("BJ RED GINGER") matches
the IM yarn of that name ("BJ RED GINGER - 933").
"""
import json
import re
from pathlib import Path

from .validation import PERINGATAN

SAMPLE_GROUP = "color_above_black_line"
SAMPLE_LIST = "daftar_sample.json"      # the season's current list, next to the batches
SAMPLE_LIST_META = "daftar_sample.meta.json"
TRIM_PREFIXES = ("XB", "STAMP")          # BOM entries that are buttons (XBP …) or stamps, not yarns
EMBRO_NOTE = re.compile(r"\s*-\s*EMBRO\b.*$")


class SampleListError(ValueError):
    pass


def norm(value):
    if value is None or (isinstance(value, float) and value != value):
        return ""
    return " ".join(str(value).split()).upper()


def load_sample_list(path):
    """[{"sheet", "style", "colorway", "yarns"}] for every colour above the black line.
    Raises SampleListError when the file is not such a list."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise SampleListError(f"Daftar sample tidak bisa dibaca: {exc}") from None
    styles = data.get("styles") if isinstance(data, dict) else None
    if not isinstance(styles, list):
        raise SampleListError("Daftar sample tidak berisi 'styles' (format F27 MATRIX MASTER)")
    entries = []
    for n, item in enumerate(styles, 1):
        if not isinstance(item, dict) or not item.get("style") or not isinstance(item.get(SAMPLE_GROUP), list):
            raise SampleListError(f"Style ke-{n} di daftar sample tidak lengkap (perlu style, sheet, {SAMPLE_GROUP})")
        for colour in item[SAMPLE_GROUP]:
            if not isinstance(colour, dict):
                raise SampleListError(f"Warna di style '{item['style']}' tidak berformat colorway/yarns")
            yarns = colour.get("yarns") or []
            entries.append({"sheet": norm(item.get("sheet")), "style": norm(item["style"]),
                            "colorway": norm(colour.get("colorway")), "yarns": without_trims(list_yarn(y) for y in yarns)})
    return entries


def list_yarn(value):
    """A yarn as the list writes it, reduced to the IM's COLOR name: the list of 19 Nov 2026 adds the embro
    note the IM keeps in ENDS ("YST RED GINGER - 719 - EMBRO JELUJUR 2PLY") and can carry stray quotes."""
    return EMBRO_NOTE.sub("", norm(value).strip('"').strip())


def without_trims(values):
    return [v for v in values if v and not v.startswith(TRIM_PREFIXES)]


def yarns_of(record):
    return without_trims(norm(record.get(f"bom_color_{n}")) for n in range(1, 100) if f"bom_color_{n}" in record)


def same_yarn(listed, im):
    return listed == im or (" - " not in listed and im.split(" - ")[0] == listed)


def same_start(listed, im):
    return all(same_yarn(a, b) for a, b in zip(listed, im))


def collection_of(sheet, collections):
    """The season collection the sheet name starts with (the longest, so GAME DAY beats GAME)."""
    found = [c for c in collections if sheet == norm(c) or sheet.startswith(norm(c) + " ")]
    return max(found, key=len) if found else None


def find_matches(entry, candidates):
    want = entry["yarns"]
    if want:
        exact = [r for r in candidates if len(have := yarns_of(r)) == len(want) and same_start(want, have)]
        if exact:
            return exact
        prefix = [r for r in candidates if (have := yarns_of(r)) and same_start(want, have)]
        if prefix:
            return prefix
    return [r for r in candidates if norm(r["color"]) == entry["colorway"]]


def mark_samples(records, entries, collections, issues):
    """Set record["reps"] on the S/M records the list names; findings for colours it cannot place.
    ``entries`` None: no list at all, so no samples."""
    for record in records:
        record["reps"] = False
    if entries is None:
        issues.add(PERINGATAN, "DAFTAR_SAMPLE_BELUM_ADA",
                   "Belum ada daftar sample; tidak ada produk sample (upload daftar sample di dashboard)")
        return
    by_style = {}
    for record in records:
        if record["size"] == "S/M" and record["collection"]:
            by_style.setdefault((record["collection"], norm(record["style"])), []).append(record)
    for entry in entries:
        label = f"{entry['style']} – {entry['colorway']}"
        collection = collection_of(entry["sheet"], collections)
        if collection is None:
            issues.add(PERINGATAN, "SAMPLE_TIDAK_KETEMU",
                       f"Daftar sample: sheet '{entry['sheet']}' bukan collection season ({label})")
            continue
        candidates = by_style.get((collection, entry["style"]), [])
        if not candidates:
            issues.add(PERINGATAN, "SAMPLE_TIDAK_KETEMU",
                       f"Daftar sample: style tidak ada (S/M) di collection {collection} di IM ({label})",
                       collection=collection)
            continue
        found = find_matches(entry, candidates)
        if not found:
            issues.add(PERINGATAN, "SAMPLE_TIDAK_KETEMU",
                       f"Daftar sample: warna tidak ditemukan di IM ({label}); warna IM: "
                       + ", ".join(sorted({r['color'] for r in candidates})), collection=collection)
        elif len({r["name"] for r in found}) > 1:
            issues.add(PERINGATAN, "SAMPLE_GANDA",
                       f"Daftar sample: warna cocok ke beberapa produk ({', '.join(sorted({r['name'] for r in found}))}); "
                       f"tidak dijadikan sample ({label})", collection=collection)
        else:
            for record in found:
                record["reps"] = True
