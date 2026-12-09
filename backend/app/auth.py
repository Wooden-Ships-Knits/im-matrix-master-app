"""Who is allowed to change what.

Four jobs, each with an account of its own (`users`, migration 0049):

  operator  reads everything and fills in the style panel — the name, the
            season, the warehouse, the colours. NOT the data inside the
            editor's sections.
  editor    everything operator may do, and the sections too. This is the
            person entering the figures.
  checker   everything editor may do, and confirming what was entered. A
            confirmed field goes grey and stops asking to be looked at.
  guest     reads, and nothing else. No password.

A password is compared on the server and never sent to the browser. What the
browser holds is a token saying who it is, what job they have and when it
expires, signed with the app password — so a token cannot be forged without
knowing that, and changing it invalidates every token in circulation.

Until migration 0049 there were no accounts: one shared password made you
"operator" and anything else made you a guest. Nothing could say WHO did a
thing, which is why `done_by` on the checklist is typed in by hand. A
confirmation that cannot name the person who gave it is worth very little,
so the accounts had to come first.

This module holds the rules. users.py holds the accounts and the hashing, and
knows nothing about what a role may do.
"""
import hashlib
import hmac
import time
from base64 import urlsafe_b64decode, urlsafe_b64encode

from fastapi import Header, HTTPException

from .settings import settings

OPERATOR = "operator"
EDITOR = "editor"
CHECKER = "checker"
GUEST = "guest"

# Every role a person can sign in as. Kept in step with the users_role_known
# check in migration 0049 and with ROLES in users.py.
ROLES = (OPERATOR, EDITOR, CHECKER, GUEST)

# May change anything outside the editor's sections.
WRITERS = (OPERATOR, EDITOR, CHECKER)
# May change what is INSIDE them. Operator is deliberately not here: the
# sections are the entering-and-checking job, and operator is neither.
SECTION_WRITERS = (EDITOR, CHECKER)
# May confirm a field somebody else entered.
CONFIRMERS = (CHECKER,)
# Not a role a person can have: a standing token issued to another system,
# which may read and may not write. There is no password behind it and no
# expiry on it, so it is kept in the environment rather than signed — see
# settings.read_tokens.
READER = "reader"

# The methods that change something. A guest may do none of them.
WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _sign(payload: str) -> str:
    return hmac.new(settings.app_password.encode(), payload.encode(),
                    hashlib.sha256).hexdigest()


def issue(role: str, username: str = "") -> dict:
    """A token for this person, good until it expires.

    The name rides inside the signature rather than beside it, so it cannot
    be swapped for somebody else's without breaking the token. A guest has
    no account and so no name.
    """
    expires = int(time.time()) + settings.session_hours * 3600
    payload = f"{username}:{role}:{expires}"
    token = urlsafe_b64encode(f"{payload}:{_sign(payload)}".encode()).decode()
    return {"role": role, "username": username,
            "token": token, "expires": expires}


def whoami(token: str | None) -> dict | None:
    """Who a token says its holder is, or None if it is missing, bad or old.

    Compared with compare_digest rather than ==, so a wrong signature takes
    the same time to reject however much of it was right.

    Split from the right, because a username could hold a colon — the
    account names in use cannot, but a parser that trusts that is a parser
    that can be fed one.
    """
    if not token:
        return None
    try:
        raw = urlsafe_b64decode(token.encode()).decode()
        username, role, expires, signature = raw.rsplit(":", 3)
    except Exception:
        return None
    if not hmac.compare_digest(
            signature, _sign(f"{username}:{role}:{expires}")):
        return None
    try:
        if int(expires) < time.time():
            return None
    except ValueError:
        return None
    if role not in ROLES:
        return None
    return {"username": username, "role": role}


def read(token: str | None) -> str | None:
    """The role a token carries, for callers that need nothing else."""
    who = whoami(token)
    return who["role"] if who else None


def reader(token: str | None) -> str | None:
    """The label of the standing read-only token sent, or None.

    Every entry is compared rather than the label being looked up: a lookup
    answers in a time that says whether that label exists, and the label is
    the half of the token somebody is likely to guess.

    Compared as bytes because compare_digest refuses a str with anything
    outside ASCII in it — and a token arrives from the network, so what is
    in it is not ours to assume.
    """
    if not token:
        return None
    sent = token.encode("utf-8", "replace")
    for entry in settings.read_token_entries:
        if hmac.compare_digest(sent, entry.encode()):
            return entry.split(":", 1)[0] or READER
    return None


def _who(authorization: str | None) -> dict:
    """The signed-in person, or a 401. One place to say "sign in"."""
    who = whoami((authorization or "").removeprefix("Bearer ").strip() or None)
    if who is None:
        raise HTTPException(401, "Sign in to make changes")
    return who


def require_operator(authorization: str | None = Header(default=None)) -> str:
    """A dependency for routes that change something outside the sections.

    Still named for the role it started as, because every route that depends
    on it means the same thing it always did: somebody signed in, not a
    guest. Operator, editor and checker all pass.
    """
    who = _who(authorization)
    if who["role"] not in WRITERS:
        raise HTTPException(403, "Guests can look, but not change anything")
    return who["role"]


def require_section_writer(
        authorization: str | None = Header(default=None)) -> dict:
    """For the data inside the editor's sections.

    Operator is refused here and nowhere else: filling the sections in is
    the entering-and-checking job, and operator is neither. The message
    says which account does it rather than only saying no.
    """
    who = _who(authorization)
    if who["role"] not in SECTION_WRITERS:
        raise HTTPException(
            403, "This part is filled in by the data entry and checking"
                 " accounts. Yours can change everything else.")
    return who


def require_checker(authorization: str | None = Header(default=None)) -> dict:
    """For confirming a field somebody else entered."""
    who = _who(authorization)
    if who["role"] not in CONFIRMERS:
        raise HTTPException(403, "Only a checking account confirms a figure")
    return who


# --------------------------------------------------------------- the sections
#
# What the eight sections of the style editor own, by the key it arrives under
# in a save. Everything NOT listed here is the style panel — the name, the
# season, the collections, the warehouse, the X/L grade — which operator fills
# in like anybody else.
#
# Gathered by reading what each section writes rather than by guessing from
# the column names: several of these are flat columns on `styles` and nothing
# about the name says which screen enters them.
SECTION_FIELDS = frozenset({
    # Index Matrix
    "measurements", "gauge", "construction", "matrix_construction", "ply",
    "yarn_type", "print_placement", "based_body", "bottom_type", "bottom_rib",
    "similar_style_past", "distressed", "sleeve_category", "sleeve_length",
    "length_category",
    # Yarn
    "color_sequence", "composition_care", "details", "knit_minutes_dev",
    "logo_label", "material", "tension", "total_ends",
    # Operations
    "operations",
    # Packaging
    "bagging_method", "box_depth_cm", "box_height_cm", "box_labeling",
    "box_length_cm", "packing_in_box", "packing_method", "polybag_sticker",
    # Shipping
    "duty_category", "hang_tag", "hs_code", "notes", "ship_via",
    "special_instructions",
    # Costing
    "admin_pct", "finishing_home_price_idr", "xs_weight_factor", "sizes",
    # Pricing
    "retail_price", "sample_price", "sy_sale_price", "wholesale_price",
})

# Nothing inside a colourway is taken out, and the colourway list is not
# either. Two reasons, and both of them are about not destroying anything:
#
#   * the warehouse boxes on the style panel cascade a channel into every
#     colour (channel.js cascadeChannel), so an operator's save has to carry
#     the colours it has just changed;
#   * a colourway row is deleted and written again on every save, and its
#     BOM lines hang off that row. Dropping `bom` from the payload would not
#     leave the yarn lines alone, it would delete them.
#
# So the BOM section is held by the screen alone for now. Carrying the prior
# lines forward by colourway name — the way photo_url and the band already
# are in write_style's `kept` — is what would close it.
SECTION_COLORWAY_FIELDS = frozenset()


def strip_sections(payload: dict, role: str) -> dict:
    """The payload with the sections' own fields taken out, for a role that
    may not write them.

    Taken out rather than refused. `write_style` already reads an absent key
    as "leave this as it was" — that is how a client that predates a column
    is kept from blanking it — so dropping the keys lands exactly there, and
    an operator renaming a style still saves the rename.

    The screen disables these boxes for operator, so nothing should reach
    here to drop. This is the half that does not depend on the screen being
    right.

    Known gap: everything on a COLOURWAY — adding one, renaming one,
    removing one, and its BOM lines — is BOM-section work and is not stopped
    here, for the reasons above SECTION_COLORWAY_FIELDS. The screen stops it;
    the server does not yet.
    """
    if role in SECTION_WRITERS:
        return payload
    out = {k: v for k, v in payload.items() if k not in SECTION_FIELDS}
    if isinstance(out.get("colorways"), list):
        out["colorways"] = [
            {k: v for k, v in cw.items() if k not in SECTION_COLORWAY_FIELDS}
            if isinstance(cw, dict) else cw
            for cw in out["colorways"]
        ]
    return out
