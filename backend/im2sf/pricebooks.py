"""Season pricebooks (Pricebook2) that Step 2 and Step 3 prices point at.

A price (PricebookEntry) can only be written into a pricebook that already
exists, so this runs before any upload. The season file names the pricebooks;
they are looked up in Salesforce by name (no local pricebook list), and the
missing ones are created only when ``apply`` is set. Names that match more than
one pricebook are reported, never guessed.
"""
from dataclasses import dataclass, field

from .hold import check_uploads_enabled

FOUND, INACTIVE, MISSING, CREATED, DUPLICATE, FAILED = (
    "ada", "ada, tidak aktif", "belum ada", "dibuat", "dobel", "gagal dibuat")
# Statuses that keep the upload from running.
BLOCKING = {INACTIVE, MISSING, DUPLICATE, FAILED}


@dataclass
class PricebookCheck:
    rows: list = field(default_factory=list)  # {"pricebook", "status", "id", "note"}

    @property
    def ids(self):
        """{season name: Salesforce Id} for the pricebooks the upload can use."""
        return {r["pricebook"]: r["id"] for r in self.rows if r["status"] in (FOUND, CREATED)}

    @property
    def ok(self):
        return not any(r["status"] in BLOCKING for r in self.rows)

    def add(self, pricebook, status, sf_id="", note=""):
        self.rows.append({"pricebook": pricebook, "status": status, "id": sf_id, "note": note})


def season_pricebooks(season):
    """Names of the pricebooks this season writes prices into, besides the standard one."""
    return [season.pricebooks["wholesale"], *season.pricebooks["collections"].values()]


def soql_quote(value):
    return "'" + value.replace("\\", "\\\\").replace("'", "\\'") + "'"


def ensure_pricebooks(sf, season, apply=False):
    if apply:
        check_uploads_enabled()   # creating a pricebook is a write
    names = season_pricebooks(season)
    records = sf.query_all(
        "SELECT Id, Name, IsActive, IsStandard FROM Pricebook2 "
        f"WHERE IsStandard = true OR Name IN ({', '.join(soql_quote(n) for n in names)})")["records"]
    check = PricebookCheck()

    standard = [r for r in records if r["IsStandard"]]
    standard_id = season.pricebooks["standard_id"]
    if standard and standard[0]["Id"] == standard_id:
        check.add("Standard Price Book", FOUND, standard_id)
    else:
        org_id = standard[0]["Id"] if standard else "tidak ada"
        check.add("Standard Price Book", MISSING, "",
                  f"standard_id di {season.path.name} ({standard_id}) beda dengan org ({org_id})")

    # SOQL compares names without case, so "F27 wholesale" counts as the same pricebook.
    by_name = {}
    for r in records:
        if not r["IsStandard"]:
            by_name.setdefault(r["Name"].lower(), []).append(r)
    for name in names:
        matches = by_name.get(name.lower(), [])
        if len(matches) > 1:
            check.add(name, DUPLICATE, "", "Id: " + ", ".join(m["Id"] for m in matches))
        elif matches:
            m = matches[0]
            note = f"nama di Salesforce: {m['Name']}" if m["Name"] != name else ""
            check.add(name, FOUND if m["IsActive"] else INACTIVE, m["Id"], note)
        elif not apply:
            check.add(name, MISSING)
        else:
            try:
                res = sf.Pricebook2.create({"Name": name, "IsActive": True})
            except Exception as exc:   # simple_salesforce raises on HTTP errors; the others may already be created
                check.add(name, FAILED, "", repr(exc))
                continue
            if res.get("success"):
                check.add(name, CREATED, res["id"])
            else:
                check.add(name, FAILED, "", str(res.get("errors")))
    return check
