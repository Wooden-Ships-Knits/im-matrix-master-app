"""Similar styles suggested for a prototype while it is being entered.

"Add a button to trigger a suggestion. So based on the data, gauge, yarn, base
body etc., it will process the recommendation for similar styles. But the
picking is not mandatory" (30 Dec 2026). What is on the ProtoTap form is
compared as it stands, saved or not, with every style of an earlier season.

Apart from similar.py, which compares two STORED styles on their construction
and trims to find a price: a prototype has neither, and has its yarn, gauge,
sleeve and Lebar x Tinggi. The base body and the motif are read the same way
in both. Nothing is stored here: what is picked goes into the form's list and
waits for its approval like one that was searched for (repo.SIMILAR_PENDING).
"""
from __future__ import annotations

from psycopg.rows import dict_row

from . import prototap, similar
from .db import pool

# What each thing shared counts for. The base body most: two styles on one
# body are cut the same. All the others together come to little more.
WEIGHT = {"base_body": 5, "icons": 2, "yarn": 2, "gauge": 2, "sleeve": 1, "size": 1}
NEAR_CM = 2
MOST = 12

# The code of each kind of yarn: frontend/src/yarn.js, YARN_CODE.
YARN_CODE = {"YST": "grassy", "YCA": "cotton", "YAC": "mercer", "YP": "poodle"}


def yarn_kind(name, code="") -> str:
    """What a style is knitted in, off its name: yarn.js, yarnOf."""
    name, code = str(name or "").upper(), str(code or "").strip().upper()
    if "POODLE" in name or "POODLE" in code or code == "YP":
        return "poodle"
    return "mercer" if "MERCER" in name else "cotton" if "COTTON" in name else "grassy"


def asked(form: dict) -> dict:
    """The form as it is compared. A box left empty is not compared at all."""
    code = str(form.get("yarn_type") or "").strip().upper()
    return {
        "body": similar.body_key(form.get("based_body")),
        "icons": similar.icons_of(form.get("name")),
        "yarn": YARN_CODE.get(code) or ("poodle" if "POODLE" in code else ""),
        "code": code,
        "gauge": set(form.get("gauge") or []),
        "sleeve": _word(form.get("sleeve_category")),
        "size": (form.get("lebar_cm"), form.get("tinggi_cm")),
    }


def _word(v) -> str:
    return "" if similar._blank(v) else " ".join(str(v).split()).upper()


def compare(me: dict, row: dict) -> dict:
    """What a past style shares with the form, the strongest first."""
    icons = [w for w in me["icons"] if w in similar.icons_of(row["name"])]
    kind = yarn_kind(row["name"], row["yarn_type"])
    # A code that is none of the four kinds, a blend, is matched as it is.
    yarn = kind == me["yarn"] if me["yarn"] else (
        me["code"] != "" and me["code"] == str(row["yarn_type"] or "").strip().upper())
    size = all(a is not None and b is not None and abs(float(a) - float(b)) <= NEAR_CM
               for a, b in zip(me["size"], (row["lebar_cm"], row["tinggi_cm"])))
    same = {
        "base_body": bool(me["body"]) and me["body"] == similar.body_key(row["based_body"]),
        "icons": bool(icons),
        "yarn": yarn,
        "gauge": bool(me["gauge"]) and me["gauge"] == set(prototap.machines_of(row["gauge"])),
        "sleeve": bool(me["sleeve"]) and me["sleeve"] == _word(row["sleeve_category"]),
        "size": size,
    }
    on = [k for k in WEIGHT if same[k]]
    return {"on": on, "shared_icons": icons, "score": sum(WEIGHT[k] for k in on)}


def close_enough(on: list[str]) -> bool:
    """One body or one motif is enough. Yarn, gauge, sleeve and size are each
    shared by hundreds of styles, so it takes three of those."""
    return "base_body" in on or "icons" in on or len(on) >= 3


def best(form: dict, rows: list[dict]) -> list[dict]:
    """The closest of `rows`, best first and then newest, and each garment
    once: one that ran in four seasons is offered from the best of them."""
    me, found = asked(form), []
    for row in rows:
        got = compare(me, row)
        if close_enough(got["on"]):
            found.append({**{k: row[k] for k in ("id", "name", "season", "image_path")},
                          "garment": row["product_id"] or f"style {row['id']}",
                          "at": row["season_number"], **got})
    found.sort(key=lambda m: (-m["score"], -m["at"], m["name"]))
    out, seen = [], set()
    for m in found:
        garment = m.pop("garment")
        m.pop("at")
        if garment not in seen:
            seen.add(garment)
            out.append(m)
    return out[:MOST]


def similar_for(form: dict) -> list[dict]:
    """What a prototype of `form["season"]` is most like."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT s.id, s.style_name AS name, s.product_id, se.code AS season,
                   se.season_number, s.photo_url AS image_path, s.based_body,
                   s.gauge_detail AS gauge, s.yarn_type, s.sleeve_category,
                   m.lebar_cm, m.tinggi_cm
              FROM styles s
              JOIN seasons se ON se.id = s.season_id
              LEFT JOIN (SELECT ms.style_id,
                                max(value_cm) FILTER (WHERE point = %s) AS lebar_cm,
                                max(value_cm) FILTER (WHERE point = %s) AS tinggi_cm
                           FROM style_measurements ms JOIN sizes z ON z.id = ms.size_id
                          WHERE z.code = %s GROUP BY 1) m ON m.style_id = s.id
             WHERE s.status = 'active'
               AND se.season_number < (SELECT season_number FROM seasons WHERE code = %s)
        """, (prototap.MEASURES["lebar_cm"][0], prototap.MEASURES["tinggi_cm"][0],
              prototap.SIZE, str(form["season"]).strip().upper()))
        return best(form, cur.fetchall())
