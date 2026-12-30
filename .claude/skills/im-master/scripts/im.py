#!/usr/bin/env python3
"""Read and update the IM Master app from a terminal. Python 3.9+, no packages.

Needs three environment variables; never write their values in a file here:

    IM_URL       where the app answers, e.g. http://127.0.0.1:8180
    IM_USER      this agent's own account
    IM_PASSWORD  its password

Reading:
    im.py whoami
    im.py find "heart crew" [--season S27]
    im.py show 947 [field ...]
    im.py history 947

Changing. Each prints "was -> now" and stores NOTHING until --apply is added:
    im.py set 947 based_body="Got Boos Crew" gauge="3B + 3GG"
    im.py size 947 S/M weight_kg=0.25 pcs_per_box=30
    im.py measure 947 "Lebar / Width" S/M 54
    im.py minutes 947 LINK=26 STEAM=5
    im.py colour 947 "BLACK/BREAKER WHITE" whs_channel="SY ONLY"
    im.py colour-add 947 "PURE SNOW" whs_channel=BOTH
    im.py yarn 947 "PURE SNOW" 1 yarn="YCA BREAKER WHITE - 658" percent=100 ends=1

An empty value (field=) clears the field. Exit code 0 means it worked, 1 that
it was refused; the reason is printed.

There is no command to delete, move, lock, rename or re-season a style, on
purpose: a person does those in the app.
"""
import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

LOCAL = ("127.0.0.1", "localhost", "::1")
# Sent whole or not at all: each has a command of its own that keeps the rest.
LISTS = {"sizes": "size", "measurements": "measure", "operations": "minutes",
         "colorways": "colour, colour-add or yarn"}
# What a style IS. A person changes these in the app.
PERSON = {"name", "season", "status", "style_number", "matrix_parked"}
# A new spelling here creates a new entry for everybody, so it must exist.
KNOWN = {"collection": "collections_by_season", "content_code": "contentCodes",
         "material": "materials"}
LEFT_OUT = {"YR", "SALE"}
CHANNELS = ("BOTH", "000 ONLY", "SY ONLY")


class Refused(Exception):
    """Something to tell the person, rather than a traceback."""


class App:
    def __init__(self):
        missing = [v for v in ("IM_URL", "IM_USER", "IM_PASSWORD") if not os.environ.get(v)]
        if missing:
            raise Refused("Not set: " + ", ".join(missing))
        self.url = os.environ["IM_URL"].rstrip("/")
        at = urllib.parse.urlsplit(self.url)
        if at.scheme != "https" and at.hostname not in LOCAL:
            raise Refused("IM_URL must be https, or this machine: the password travels on it")
        self.token = None
        me = self.call("POST", "/api/auth/login", {
            "username": os.environ["IM_USER"], "password": os.environ["IM_PASSWORD"]})
        self.token, self.role, self.name = me["token"], me["role"], me["username"]

    def call(self, method, path, body=None):
        req = urllib.request.Request(
            self.url + path, method=method,
            data=None if body is None else json.dumps(body).encode())
        req.add_header("Content-Type", "application/json")
        if self.token:
            req.add_header("Authorization", "Bearer " + self.token)
        try:
            with urllib.request.urlopen(req, timeout=60) as answer:
                return json.load(answer)
        except urllib.error.HTTPError as exc:
            try:
                said = json.load(exc)
                said = said.get("detail") or said.get("error") or said
            except ValueError:
                said = exc.reason
            if exc.code == 423:
                said = f"{said} - this style is LOCKED. Stop and ask a person."
            raise Refused(f"{exc.code}: {said}") from None
        except (urllib.error.URLError, TimeoutError) as exc:
            raise Refused(f"The app does not answer at {self.url}: {exc}") from None

    def style(self, style_id):
        return self.call("GET", f"/api/styles/{style_id}")


def pairs(items):
    out = {}
    for item in items:
        key, eq, value = item.partition("=")
        if not eq or not key.strip():
            raise Refused(f"{item!r}: write it as field=value")
        out[key.strip()] = value.strip() or None
    return out


def same(a, b):
    """Is the stored value already the one asked for? 26 and 26.0 are."""
    a, b = ("" if v is None else str(v).strip() for v in (a, b))
    if a.lower() == b.lower():
        return True
    try:
        return float(a) == float(b)
    except ValueError:
        return False


def channel(value):
    if value is None:
        return None
    if value.upper() not in CHANNELS:
        raise Refused(f"{value!r} is not a warehouse: {', '.join(CHANNELS)}")
    return value.upper()


def show_rows(rows):
    for r in rows:
        print(f"  {r['field']}: {r['was'] or '(empty)'} -> {r['now'] or '(empty)'}")


def store(app, style, payload, apply):
    """Preview, print, and only with `apply` save and read back."""
    path = f"/api/styles/{style['id']}"
    head = f"{style['name']} ({style['season']}, id {style['id']})"
    if style.get("locked_at"):
        raise Refused(f"{head} is LOCKED. Stop and ask a person.")
    rows = app.call("POST", path + "/changes/preview", payload)
    if not rows:
        print(f"{head}: nothing would change")
        return
    print(head)
    show_rows(rows)
    if not apply:
        print("NOT SAVED. Check every line, then run it again with --apply.")
        return
    app.call("PUT", path, payload)
    left = app.call("POST", path + "/changes/preview", payload)
    if left:
        show_rows(left)
        raise Refused("Saved, but the lines above did not stay. Tell a person.")
    print(f"SAVED as {app.name}.")


def check_known(app, style, fields):
    meta = None
    for key, where in KNOWN.items():
        if not fields.get(key):
            continue
        meta = meta or app.call("GET", "/api/meta")
        have = meta[where]
        if key == "collection":
            have = have.get(style["season"], [])
        real = {str(h).upper(): h for h in have}
        if key == "collection":
            for gone in LEFT_OUT:
                real.pop(gone, None)
        if fields[key].upper() not in real:
            raise Refused(f"{key} {fields[key]!r} is not in the app. It has: "
                          + ", ".join(sorted(real)) + ". A person adds a new one.")
        fields[key] = real[fields[key].upper()]


def cmd_whoami(app, _):
    print(f"{app.name}, role {app.role}, at {app.url}")


def cmd_find(app, a):
    got = app.call("GET", "/api/styles/lookup?" + urllib.parse.urlencode(
        {"q": a.text, "limit": 200}))
    n = 0
    for garment in got:
        for run in garment["runs"]:
            if a.season and run["season"] != a.season.upper():
                continue
            n += 1
            print(f"{run['style_id']:>6}  {run['season']}  {run['name']}"
                  f"  ({run['colorways']} colours)")
    print(f"{n} found")
    if len(got) >= 200:
        print("There may be more: use a longer name.")


def cmd_show(app, a):
    style = app.style(a.id)
    if a.fields:
        unknown = [f for f in a.fields if f not in style]
        if unknown:
            raise Refused("No such field: " + ", ".join(unknown))
        style = {k: style[k] for k in ("id", "name", "season", *a.fields)}
    print(json.dumps(style, indent=1, ensure_ascii=False))


def cmd_history(app, a):
    for h in app.call("GET", f"/api/styles/{a.id}/changes")[:20]:
        print(f"{h['at'][:16]}  {h['by'] or '?'}  {h['place']}")
        show_rows(h["changes"])


def cmd_set(app, a):
    fields = pairs(a.fields)
    style = app.style(a.id)
    for key in fields:
        if key in LISTS:
            raise Refused(f"{key} is a list: use {LISTS[key]}")
        if key in PERSON:
            raise Refused(f"{key} is changed by a person, in the app")
        if key not in style:
            raise Refused(f"No such field: {key}. `show {a.id}` lists them.")
    if "whs_channel" in fields:
        # The tick boxes decide the channel when they are sent; it follows them.
        ch = channel(fields.pop("whs_channel")) or "BOTH"
        fields["sell_sy"], fields["sell_000"] = ch != "000 ONLY", ch != "SY ONLY"
    check_known(app, style, fields)
    # A field this account may not write is dropped by the server without a
    # word, so each one is asked about alone before any of them is saved.
    path = f"/api/styles/{a.id}/changes/preview"
    if not style.get("locked_at"):
        for key, value in fields.items():
            if not same(style[key], value) and not app.call("POST", path, {key: value}):
                said = "whs_channel" if key.startswith("sell_") else key
                raise Refused(f"{said} would not be stored: the {app.role} role may not"
                              " write it, or the app sets it by itself. Nothing was saved.")
    store(app, style, fields, a.apply)


def row_of(rows, key, wanted, what):
    for row in rows:
        if str(row[key]).upper() == wanted.upper():
            return row
    raise Refused(f"No {what} {wanted!r}. It has: "
                  + ", ".join(str(r[key]) for r in rows))


def only(fields, allowed):
    odd = set(fields) - set(allowed)
    if odd:
        raise Refused(f"{', '.join(sorted(odd))}: only {', '.join(allowed)} here")


def cmd_size(app, a):
    fields = pairs(a.fields)
    only(fields, ("weight_kg", "pre_wt_kg", "pcs_per_box"))
    style = app.style(a.id)
    row_of(style["sizes"], "size", a.size, "size").update(fields)
    store(app, style, {"sizes": style["sizes"]}, a.apply)


def cmd_measure(app, a):
    style = app.style(a.id)
    row_of(style["sizes"], "size", a.size, "size")
    for m in style["measurements"]:
        if (m["pom"].lower(), m["size"].upper()) == (a.point.lower(), a.size.upper()):
            m["value_cm"] = a.cm
            break
    else:
        style["measurements"].append(
            {"pom": a.point, "size": a.size.upper(), "value_cm": a.cm})
    store(app, style, {"measurements": style["measurements"]}, a.apply)


def cmd_minutes(app, a):
    fields = pairs(a.fields)
    style = app.style(a.id)
    for code, value in fields.items():
        row_of(style["operations"], "code", code, "operation")["override"] = value
    # `override` is the style's own figure; without one it uses the standard.
    store(app, style, {"operations": [
        {"code": o["code"], "minutes": o["override"]}
        for o in style["operations"] if o["override"] is not None]}, a.apply)


def cmd_colour(app, a):
    fields = pairs(a.fields)
    only(fields, ("whs_channel",))
    style = app.style(a.id)
    row_of(style["colorways"], "name", a.colour, "colour")["whs_channel"] = channel(
        fields.get("whs_channel"))
    store(app, style, {"colorways": style["colorways"]}, a.apply)


def cmd_colour_add(app, a):
    fields = pairs(a.fields)
    only(fields, ("whs_channel",))
    name = re.sub(r"\s+", " ", a.colour).strip().upper()
    if re.search(r"\s\d+$", name):
        raise Refused(f"{name!r} ends in a number. That is a substitute, not a colour:"
                      " use the name without it.")
    style = app.style(a.id)
    if any(c["name"].upper() == name for c in style["colorways"]):
        raise Refused(f"{name} is already on this style")
    new = {"name": name, "bom": []}
    if fields.get("whs_channel"):
        new["whs_channel"] = channel(fields["whs_channel"])
    store(app, style, {"colorways": style["colorways"] + [new]}, a.apply)


def cmd_yarn(app, a):
    fields = pairs(a.fields)
    only(fields, ("yarn", "percent", "ends"))
    style = app.style(a.id)
    colour = row_of(style["colorways"], "name", a.colour, "colour")
    bom = colour["bom"]
    if not 1 <= a.line <= len(bom) + 1:
        raise Refused(f"{colour['name']} has {len(bom)} yarn lines;"
                      f" the next one is {len(bom) + 1}")
    if a.line > len(bom):
        if not fields.get("yarn"):
            raise Refused("A new line needs yarn=NAME")
        bom.append({"yarn": None, "percent": None, "ends": None, "component": None})
    if "yarn" in fields:
        if not fields["yarn"]:
            raise Refused("Taking a yarn line away is done by a person, in the app")
        have = {y.upper(): y for y in yarn_names(app)}
        if fields["yarn"].upper() not in have:
            raise Refused(f"Yarn {fields['yarn']!r} is not in the app. A person adds a new one.")
        fields["yarn"] = have[fields["yarn"].upper()]
    bom[a.line - 1].update(fields)
    if app.role == "operator":
        raise Refused("The operator role may not write yarn lines")
    store(app, style, {"colorways": style["colorways"]}, a.apply)


def yarn_names(app):
    return [y if isinstance(y, str) else y.get("name") or ""
            for y in app.call("GET", "/api/meta")["yarns"]]


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    def add(name, run, *args, change=False):
        p = sub.add_parser(name)
        for arg, kw in args:
            p.add_argument(arg, **kw)
        if change:
            p.add_argument("--apply", action="store_true", help="save it")
        p.set_defaults(run=run)

    style = ("id", {"type": int})
    fields = ("fields", {"nargs": "+", "metavar": "field=value"})
    size, colour = ("size", {}), ("colour", {})
    add("whoami", cmd_whoami)
    add("find", cmd_find, ("text", {}), ("--season", {}))
    add("show", cmd_show, style, ("fields", {"nargs": "*"}))
    add("history", cmd_history, style)
    add("set", cmd_set, style, fields, change=True)
    add("size", cmd_size, style, size, fields, change=True)
    add("measure", cmd_measure, style, ("point", {}), size,
        ("cm", {"type": float}), change=True)
    add("minutes", cmd_minutes, style, fields, change=True)
    add("colour", cmd_colour, style, colour, fields, change=True)
    add("colour-add", cmd_colour_add, style, colour,
        ("fields", {"nargs": "*", "metavar": "whs_channel=..."}), change=True)
    add("yarn", cmd_yarn, style, colour, ("line", {"type": int}), fields, change=True)
    a = ap.parse_args()
    try:
        a.run(App(), a)
    except Refused as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
