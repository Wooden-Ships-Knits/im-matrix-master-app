"""The app's data as a graph: things, and how they are linked.

Built from the tables, so there is nothing to keep in step and nothing to
type in: a garment is linked to the styles it ran as, a style to its colours,
a colour to its yarns, a yarn back to every style knitted with it. One copy is
read and held for a few seconds, because one question asks for it many times.
"""
from __future__ import annotations

import difflib
import re
import threading
import time
from collections import defaultdict, deque

from psycopg.rows import dict_row

from .. import repo
from ..db import pool

KEEP_SECONDS = 15
FEW, MANY = 12, 100

STYLES = """
SELECT s.id, s.style_name AS name, se.code AS season,
       concat(se.cat_code, se.season_number, cc.code, s.gauge, se.style_letter,
              s.style_number) AS code,
       s.product_id, p.display_name AS garment, c.name AS collection,
       s.collection_part AS smaller_collection, s.collection_sy, s.style_name_sy AS sy_name,
       s.whs_channel AS warehouse, s.based_body AS base_body, s.yarn_type AS yarn,
       m.name AS material, s.gauge_detail AS gauge, s.matrix_construction AS construction,
       s.total_ends AS ends, s.ply, s.print_placement, s.sleeve_category, s.sleeve_length,
       replace(s.other_tags, E'\\n', ', ') AS other_tags,
       s.length_category, s.bottom_type, s.distressed, s.colorway_tag AS tag,
       s.whls_line_price_usd AS wholesale_price, s.whls_retail_price_usd AS retail_price,
       s.sy_retail_price_usd AS sy_price, s.final_sale_price_usd AS sy_sale_price,
       s.final_sample_price_usd AS sample_price,
       s.similar_style_past AS similar_styles, s.notes, s.photo_url IS NOT NULL AS has_photo,
       s.needs_photo, s.locked_at IS NOT NULL AS locked,
       s.repeat_pending AS repeat_waiting, s.updated_at::date::text AS updated,
       (SELECT count(*) FROM style_colorways w WHERE w.style_id = s.id) AS colours,
       -- Which, and not how many: "what repeats from F26" is one filter then.
       (SELECT string_agg(r.code, ', ' ORDER BY r.year_yy, r.season_type DESC)
          FROM seasons r WHERE r.id IN (SELECT o.season_id FROM styles o
                                         WHERE o.product_id = s.product_id)) AS seasons_run,
       -- As its card says it, NEW or EXACT REPEAT: running again later is not a repeat.
       NOT EXISTS (SELECT 1 FROM styles o JOIN seasons e ON e.id = o.season_id
                    WHERE o.product_id = s.product_id
                      AND e.season_number < se.season_number) AS new
  FROM styles s
  LEFT JOIN seasons se ON se.id = s.season_id
  LEFT JOIN products p ON p.id = s.product_id
  LEFT JOIN collections c ON c.id = s.collection_id
  LEFT JOIN content_codes cc ON cc.id = s.content_code_id
  LEFT JOIN materials m ON m.id = s.material_id
 ORDER BY se.season_number DESC NULLS LAST, s.style_name, s.id
"""
COLOURS = """
SELECT w.id AS colour_id, w.style_id, w.ws_tag_color AS colour, w.whs_channel AS warehouse,
       w.zone = 'sample' AS rep_sample, w.mark AS pen,
       w.photo_url IS NOT NULL AS has_photo, w.needs_photo, w.shoot
  FROM style_colorways w ORDER BY w.style_id, w.sort_order, w.id
"""
YARNS = """
SELECT y.colorway_id AS colour_id, y.slot AS line, btrim(n.name) AS yarn, y.percent, y.ends
  FROM colorway_yarns y JOIN yarn_colors n ON n.id = y.yarn_color_id
 ORDER BY y.colorway_id, y.slot
"""
SIZES = """
SELECT z.style_id, c.code AS size, z.finished_wt_kg AS weight_kg,
       z.pre_component_wt_kg AS pre_weight_kg, z.pcs_per_box
  FROM style_sizes z JOIN sizes c ON c.id = z.size_id ORDER BY z.style_id, c.sort_order
"""
MEASURES = """
SELECT m.style_id, m.point, c.code AS size, m.value_cm AS cm
  FROM style_measurements m JOIN sizes c ON c.id = m.size_id
 ORDER BY m.style_id, m.point, c.sort_order
"""
SALES = """
SELECT a.style_id, a.colorway_id AS colour_id, w.ws_tag_color AS colour, a.source_color,
       CASE a.channel WHEN 'WHS_000' THEN '000' ELSE a.channel END AS channel,
       a.quantity AS pieces, a.period_start::text AS sold_from, a.period_end::text AS sold_to
  FROM style_sales a LEFT JOIN style_colorways w ON w.id = a.colorway_id
 WHERE a.style_id IS NOT NULL ORDER BY a.style_id, a.id
"""


def plain(value):
    """A value as JSON has it: a whole number without its decimals."""
    if value is None or isinstance(value, (bool, int, str, dict)):
        return value
    try:
        number = float(value)
    except (TypeError, ValueError):
        return str(value)
    return int(number) if number == int(number) else round(number, 4)


def key(text) -> str:
    return " ".join(str(text or "").split()).upper()


class Graph:
    """Every table of rows, and the nodes and links made from them."""

    def __init__(self, rows: dict[str, list[dict]]):
        self.rows = rows
        self.nodes: dict[str, dict] = {}
        self.links: dict[str, dict[str, dict[str, str]]] = defaultdict(
            lambda: defaultdict(dict))
        self._build()

    # ---- building ----
    def _node(self, kind: str, name, node_id: str | None = None, **facts) -> str | None:
        name = " ".join(str(name or "").split())
        if not name:
            return None
        node_id = node_id or f"{kind}:{name.upper()}"
        self.nodes.setdefault(node_id, {"id": node_id, "kind": kind, "name": name, **facts})
        return node_id

    def _link(self, a: str | None, there: str, b: str | None, back: str, note: str = "") -> None:
        """`a` is linked to `b` as `there`, and `b` to `a` as `back`."""
        if a and b and a != b:
            self.links[a][there].setdefault(b, note)
            self.links[b][back].setdefault(a, note)

    def _build(self) -> None:
        by_name, latest = {}, {}
        for s in self.rows["styles"]:
            me = self._node("style", s["name"] or f"style {s['id']}", f"style:{s['id']}",
                            season=s["season"])
            s_key = key(s["name"])
            by_name.setdefault((s["season"], s_key), me)
            latest.setdefault(s_key, me)
            season = self._node("season", s["season"])
            self._link(me, "season", season, "styles")
            if s["product_id"]:
                garment = self._node("garment", s["garment"] or s["name"],
                                     f"garment:{s['product_id']}")
                self._link(me, "garment", garment, "ran as", s["season"] or "")
            for kind, field in (("collection", "collection"),
                                ("smaller collection", "smaller_collection"),
                                ("SY collection", "collection_sy")):
                # A smaller collection holds more than one name, comma between.
                for name in str(s[field] or "").split(","):
                    if name.strip() and s["season"]:
                        there = self._node(kind, f"{s['season']} {name.strip()}")
                        self._link(me, kind, there, "styles")
                        self._link(there, "season", season, f"{kind}s")
            for kind, field in (("base body", "base_body"), ("yarn type", "yarn"),
                                ("material", "material"), ("construction", "construction"),
                                ("gauge", "gauge")):
                self._link(me, kind, self._node(kind, s[field]), "styles")

        names = {s["id"]: s for s in self.rows["styles"]}
        yarns = defaultdict(list)
        for y in self.rows["yarn_lines"]:
            yarns[y["colour_id"]].append(y["yarn"])
        for w in self.rows["colours"]:
            style = f"style:{w['style_id']}"
            if style not in self.nodes:
                continue
            colour = self._node("colour", w["colour"])
            self._link(style, "colours", colour, "styles", w["warehouse"] or "")
            for name in yarns[w["colour_id"]]:
                yarn = self._node("yarn", name)
                self._link(style, "yarns", yarn, "styles")
                self._link(colour, "knitted with", yarn, "colours")

        for s in self.rows["styles"]:
            for line in str(s["similar_styles"] or "").split("\n"):
                said = key(repo.similar_said(line.strip()))
                found = re.match(r"^([SF]\d\d) (.+)$", said)
                other = (by_name.get((found[1], found[2])) if found else None) or latest.get(said)
                self._link(f"style:{s['id']}", "similar to", other, "named as similar by")
        self.names = names

    # ---- reading ----
    def search(self, text: str, kind: str | None = None, season: str | None = None,
               limit: int = 20) -> dict:
        """Things whose name has every word of `text`, the closest first."""
        want = key(text)
        words = want.split()
        season = key(season) or None
        pool_ = [n for n in self.nodes.values()
                 if (not kind or n["kind"] == kind)
                 and (not season or n.get("season") == season
                      or n["name"].upper().startswith(season + " "))]
        code = want.replace(" ", "").replace("-", "")
        coded = {f"style:{s['id']}" for s in self.rows["styles"]
                 if len(code) >= 5 and key(s["code"]) == code}
        hits = []
        for n in pool_:
            name = n["name"].upper()
            if n["id"] in coded or all(w in name for w in words):
                rank = 0 if name == want or n["id"] in coded else 1 if name.startswith(want) else 2
                hits.append((rank, n["kind"] != "style", len(name), n))
        hits.sort(key=lambda h: h[:3])
        out = {"found": len(hits), "things": [self.brief(h[3]["id"]) for h in hits[:limit]]}
        if not hits:
            near = difflib.get_close_matches(want, {n["name"].upper() for n in pool_}, 6, 0.6)
            out["nothing_matched_but_these_are_close"] = near
        return out

    def brief(self, node_id: str, note: str = "") -> dict:
        n = self.nodes[node_id]
        out = {k: n[k] for k in ("id", "kind", "name", "season") if n.get(k)}
        if note:
            out["note"] = note
        return out

    def find(self, node_id: str) -> str:
        """The node a caller means: its id in any case, or a bare style number."""
        said = str(node_id or "").strip()
        if said.isdigit():
            said = f"style:{said}"
        if said in self.nodes:
            return said
        kind, _, name = said.partition(":")
        for k in {n["kind"] for n in self.nodes.values()}:
            if k.lower() == kind.strip().lower() and f"{k}:{key(name)}" in self.nodes:
                return f"{k}:{key(name)}"
        raise LookupError(f"There is no {said!r}. Use find to get the id of a thing.")

    def look(self, node_id: str, relation: str | None = None, start: int = 0) -> dict:
        """One thing: what is known of it, and what it is linked to."""
        me = self.find(node_id)
        links = self.links.get(me, {})
        out = self.brief(me)
        if relation:
            if relation not in links:
                raise LookupError(f"{me} has no {relation!r}. It has: {', '.join(links) or 'none'}")
            every = list(links[relation].items())
            part = every[start:start + MANY]
            out["links"] = {relation: {"count": len(every), "from": start,
                                       "things": [self.brief(i, n) for i, n in part]}}
            return out
        if me.startswith("style:"):
            row = self.names[int(me.split(":")[1])]
            out["facts"] = {k: v for k, v in row.items() if v not in (None, "", False)}
        out["links"] = {
            name: {"count": len(there),
                   "things": [self.brief(i, n) for i, n in list(there.items())[:FEW]]}
            for name, there in links.items()}
        return out

    def part(self, season: str) -> dict:
        """One season's things and links, for the page that draws them (pages/Graph.jsx).

        Made from that season's rows, because a colour and a yarn both used in
        S27 may only have met in F26. The season is left out, everything is
        linked to it, and so is the garment, which is one style in one season.
        """
        styles = [s for s in self.rows["styles"] if s["season"] == season]
        ids = {s["id"] for s in styles}
        colours = [c for c in self.rows["colours"] if c["style_id"] in ids]
        ids = {c["colour_id"] for c in colours}
        part = Graph({"styles": styles, "colours": colours,
                      "yarn_lines": [y for y in self.rows["yarn_lines"] if y["colour_id"] in ids]})
        things = [n for n in part.nodes.values() if n["kind"] not in ("season", "garment")]
        at = {n["id"]: i for i, n in enumerate(things)}
        return {"season": season,
                "things": [{k: n[k] for k in ("id", "kind", "name")} for n in things],
                "links": sorted({(at[a], at[b]) for a, b in part.pairs() if a in at and b in at}),
                "whole": {"things": len(self.nodes), "links": len(self.pairs())}}

    def pairs(self) -> set[tuple[str, str]]:
        """Every link once, and not once from each side."""
        return {(a, b) if a < b else (b, a)
                for a, links in self.links.items() for there in links.values() for b in there}

    # Things nearly everything touches say nothing about how two others are
    # related, so a path does not go through them.
    HUBS = {"season", "yarn type", "material", "construction", "gauge"}

    def connect(self, a: str, b: str) -> dict:
        """The shortest way from one thing to another."""
        a, b = self.find(a), self.find(b)
        came: dict[str, tuple | None] = {a: None}
        queue = deque([a])
        while queue and b not in came:
            at = queue.popleft()
            if at != a and self.nodes[at]["kind"] in self.HUBS:
                continue
            for name, there in self.links.get(at, {}).items():
                for other in there:
                    if other not in came:
                        came[other] = (at, name)
                        queue.append(other)
        if b not in came:
            return {"linked": False}
        steps, at = [], b
        while came[at]:
            before, name = came[at]
            steps.append({"from": self.brief(before), "link": name, "to": self.brief(at)})
            at = before
        return {"linked": True, "steps": steps[::-1]}


def read() -> dict[str, list[dict]]:
    out = {}
    with pool.connection() as conn:
        with conn.transaction(), conn.cursor(row_factory=dict_row) as cur:
            # One moment for all of them, so a colour cannot be read without
            # the style it was added to in between.
            cur.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            for name, sql in (("styles", STYLES), ("colours", COLOURS), ("yarn_lines", YARNS),
                              ("sizes", SIZES), ("measurements", MEASURES), ("sales", SALES)):
                cur.execute(sql)
                out[name] = [{k: plain(v) for k, v in r.items()} for r in cur.fetchall()]
            # The Shoot Matrix's plan as a person reads it, not its keys.
            for w in out["colours"]:
                w["shoot"] = repo.shoot_said(w["shoot"])
    return out


_held: tuple[float, Graph] | None = None
_reading = threading.Lock()


def current() -> Graph:
    global _held
    with _reading:
        if _held is None or time.monotonic() - _held[0] > KEEP_SECONDS:
            _held = (time.monotonic(), Graph(read()))
        return _held[1]


def forget() -> None:
    """After a save: the next question reads the tables again."""
    global _held
    with _reading:
        _held = None
