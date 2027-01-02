"""Who is allowed to change what.

Four jobs, each with an account of its own (`users`, migration 0049), and
since 12 Dec 2026 a fifth account that is all of them at once:

  operator  reads everything, fills in the style panel — the name, the
            season, the collections, the warehouse, the sizes, the photo,
            the linked seasons — arranges the Matrix sheets, and keeps the
            release plan. ONLY operator, all three: 9 and 10 Dec 2026.
            None of the SKU code: its three typed parts are the other two
            accounts'.
  editor    reads everything and fills the editor's sections in. This is
            the person entering the figures.
  checker   everything editor may do, and confirming what was entered. A
            confirmed field goes grey and stops asking to be looked at.
            And, since 12 Dec 2026, ADDING a style from the front door
            (STYLE_ADDERS) — the one thing about the style itself that is
            not the operator's alone.
  guest     reads, and nothing else. No password.
  superadmin  everything the other three may do, in one account. Asked for
            on 12 Dec 2026: "super admin that has access to all. so it's
            like the role before we apply to this role thing." It is not a
            job of its own — it is in every list below, and that is all it
            is. See SUPERADMIN.

The two halves of the style screen belong to different jobs and the split is
symmetrical: `strip_sections` takes the sections out of an operator's save,
`strip_panel` takes the panel out of an editor's or a checker's. It was NOT
symmetrical until 9 Dec 2026 — editor and checker could rename a style, move
its season, retick its warehouse and delete it outright, which is the one
thing the panel is for.

A password is compared on the server and never sent to the browser. What the
browser holds is a token saying who it is, what job they have and when it
expires, signed with the app password and the database's together (_sign) —
so a token cannot be forged without knowing both, and changing either
invalidates every token in circulation.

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
# All three jobs in one account, since 12 Dec 2026: what the one shared
# password was before migration 0049 split it, with a name on it now.
#
# It has no rule of its own anywhere in this file. It is a member of EVERY
# list below and nothing asks "is this the superadmin" — so a new job gets
# this account by being given a list like the others, and a list that
# leaves it out is the one place it is refused. Adding a list and
# forgetting this name is the mistake to look for; frontend/test/
# sheet.test.mjs fails on it.
#
# One thing it does not do, because nothing does: make or change accounts.
# That is still scripts/seed_users.py, on the machine.
SUPERADMIN = "superadmin"

# Every role a person can sign in as. Kept in step with the users_role_known
# check (migration 0049, widened by 0052) and with ROLES in users.py.
ROLES = (OPERATOR, EDITOR, CHECKER, GUEST, SUPERADMIN)

# May change anything outside the editor's sections.
WRITERS = (OPERATOR, EDITOR, CHECKER, SUPERADMIN)
# May change what is INSIDE them. Operator is deliberately not here: the
# sections are the entering-and-checking job, and operator is neither.
SECTION_WRITERS = (EDITOR, CHECKER, SUPERADMIN)
# May confirm a field somebody else entered.
CONFIRMERS = (CHECKER, SUPERADMIN)
# May change the style PANEL — what the garment is, as opposed to the
# figures it is costed on. Operator alone, since 9 Dec 2026: the panel is
# the operator's job the way the sections are the editor's, and before this
# it was the half nobody owned.
PANEL_WRITERS = (OPERATOR, SUPERADMIN)
# May arrange the MATRIX — the sheets themselves. The cards' order, the
# pens and highlighters, the colourway bands, the notes in the legend, the
# availability columns. Asked for on 10 Dec 2026: "Operator job is to work
# on in the Matrices", and an editor may look at the sheets and change
# nothing on them.
#
# Its own list rather than PANEL_WRITERS reused. The two are the same
# today and they are two decisions: the style card is one job, arranging
# the book is another, and "editors may rearrange the Matrix" has to be
# one line to change rather than a question about what else moves with it.
MATRIX_WRITERS = (OPERATOR, SUPERADMIN)
# May change the RELEASE PLAN — the dates, the notes, the board and the
# photographs on it. Asked for on 10 Dec 2026, the same breath as the
# Matrix. Everybody reads it: when a garment goes out is something the
# whole team works against.
#
# Its own list again, for the same reason as the one above: three jobs
# that happen to belong to one account today, and three lines to change
# rather than one that moves all of them.
PLAN_WRITERS = (OPERATOR, SUPERADMIN)
# May ADD A STYLE to the database from the front door — the "Add a new
# style to IM (Database)" button on the home bar. Asked for on 12 Dec 2026:
# "only Checker and superadmin can click that for now."
#
# BESIDE the panel's list, not instead of it. The operator still makes a
# style by adding a card on the Matrix, and that is the same route; so
# making one is refused only to an account in NEITHER list
# (require_style_maker). Everything else about the style itself — renaming
# it, moving its season, its photograph, deleting it — stays the panel's.
#
# Its own list because of "for now": who may add from the front door is
# one line to change, and it moves nothing else when it does.
STYLE_ADDERS = (CHECKER, SUPERADMIN)
# May FILL IN PROTOTAP: make a prototype, change it, and mark it Final. The
# accounts that fill the sections in, since 26 Dec 2026 ("the prototap dani
# still cant enter data"). Its own list, so the data entry account gets this
# without the front door's blank style or a season copied whole.
PROTO_WRITERS = (EDITOR, CHECKER, SUPERADMIN)
# May TYPE INTO THE IM SHEET — a cell of the season's sheet, stored as it is
# typed (im_sheet_edit.py). Asked for on 14 Dec 2026: "i expect they can
# input data from here but only by the Super admin role that is able to do
# that."
#
# One account, and a list all the same. The sheet reaches every section of
# every style in a season from one screen, past the split between the panel
# and the sections that the style page keeps — which is why it is the
# account that is already both halves, and nobody else. Everybody still
# READS the sheet.
SHEET_WRITERS = (SUPERADMIN,)
# May CHANGE THE PARAMETERS — a season's exchange rate, labour rate and the
# other constants its formulas use (parameters.py). One figure there moves
# the cost of every style in the season, so it starts with the one account
# that is already every job. Everybody else reads them.
PARAMETER_WRITERS = (SUPERADMIN,)
# Not a role a person can have: a standing token issued to another system,
# which may read and may not write. There is no password behind it and no
# expiry on it, so it is kept in the environment rather than signed — see
# settings.read_tokens.
READER = "reader"

# The methods that change something. A guest may do none of them.
WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _sign(payload: str) -> str:
    """A signature only this server can make.

    Not with the app password alone. People choose that one, and anybody can
    have a signed token to try guesses against: "Continue as guest" gives one
    away. The database's password is never typed in or sent anywhere.
    """
    key = f"{settings.app_password}\0{settings.postgres_password}"
    return hmac.new(key.encode(), payload.encode(), hashlib.sha256).hexdigest()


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


# How long a download link lasts. It has to outlive the click, not the
# download: once the file has started it finishes whatever the clock says.
TICKET_SECONDS = 300


def ticket(name: str) -> str:
    """Proof that somebody signed in asked for this one file, to put in its address.

    For a browser saving a file, which cannot send a token. Signed over the
    file's name, so it opens that file and nothing else.
    """
    expires = int(time.time()) + TICKET_SECONDS
    return f"{expires}.{_sign(f'download:{name}:{expires}')}"


def ticket_ok(name: str, given: str) -> bool:
    """Whether this ticket was issued for this file and has not run out."""
    expires, _, signature = (given or "").partition(".")
    if not (expires.isascii() and expires.isdigit()):
        return False
    if not hmac.compare_digest(signature.encode("utf-8", "replace"),
                               _sign(f"download:{name}:{expires}").encode()):
        return False
    return int(expires) >= time.time()


def sealed(use: str, text: str) -> str:
    """`text` with a signature, good for TICKET_SECONDS and for this one use.

    `text` is URL-safe base64, so it has no dot to be split at. What is signed
    has no colon, which a session and a download's ticket always do: none of
    the three can pass for another.
    """
    expires = int(time.time()) + TICKET_SECONDS
    return f"{text}.{expires}.{_sign(f'{use}.{text}.{expires}')}"


def unsealed(use: str, given: str) -> str | None:
    """The text sealed() was given, or None if it is not ours, not for this use, or old."""
    text, _, rest = (given or "").partition(".")
    expires, _, signature = rest.partition(".")
    if not (expires.isascii() and expires.isdigit()):
        return None
    if not hmac.compare_digest(signature.encode("utf-8", "replace"),
                               _sign(f"{use}.{text}.{expires}").encode()):
        return None
    return text if int(expires) >= time.time() else None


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


def time_test(token: str | None) -> bool:
    """Is this the time test's token (settings.time_test_token)?"""
    ours = settings.time_test_token.strip()
    return bool(ours and token) and hmac.compare_digest(
        token.encode("utf-8", "replace"), ours.encode())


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
    guest. Operator, editor, checker and superadmin all pass.
    """
    who = _who(authorization)
    if who["role"] not in WRITERS:
        raise HTTPException(403, "Guests can look, but not change anything")
    return who["role"]


def require_writer(authorization: str | None = Header(default=None)) -> dict:
    """require_operator, for a route that signs what it keeps with a name."""
    who = _who(authorization)
    require_operator(authorization)
    return who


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


def require_matrix_writer(
        authorization: str | None = Header(default=None)) -> dict:
    """For the Matrix sheets: the order, the pens, the bands, the notes.

    Reading them is everybody's — the sheets are how the team sees the
    season, and an editor filling in a style's figures needs to find it on
    the sheet first. Changing them is the operator's job.
    """
    who = _who(authorization)
    if who["role"] not in MATRIX_WRITERS:
        raise HTTPException(
            403, "Arranging the Matrix — the order, the pens, the bands and"
                 " the notes — is the operator account's. Yours fills in the"
                 " sections.")
    return who


def require_plan_writer(
        authorization: str | None = Header(default=None)) -> dict:
    """For the release plan: the dates, the notes, the board, the photos.

    Reading it is everybody's — when a garment goes out is what the rest
    of the work is timed against.
    """
    who = _who(authorization)
    if who["role"] not in PLAN_WRITERS:
        raise HTTPException(
            403, "The release plan — its dates, notes and board — is the"
                 " operator account's. Yours fills in the sections.")
    return who


def require_panel_writer(
        authorization: str | None = Header(default=None)) -> dict:
    """For the things that ARE the style, rather than figures about it.

    Deleting one, its photograph and the seasons it is linked to. A save
    is not here: a save carries both halves, and the panel half is dropped
    from it by `strip_panel` so an editor's section work still lands.
    These have no section half to let through.

    MAKING one was here until 12 Dec 2026 and has a gate of its own now
    (require_style_maker), because a second account may do that and none
    of the rest.

    The message says which account does it rather than only saying no.
    """
    who = _who(authorization)
    if who["role"] not in PANEL_WRITERS:
        raise HTTPException(
            403, "The style itself — its name, season, warehouse, photo and"
                 " whether it exists — is the operator account's. Yours fills"
                 " in the sections.")
    return who


def require_style_maker(
        authorization: str | None = Header(default=None)) -> dict:
    """For making a style, which two jobs do from two places.

    The operator adds a card on the Matrix (PANEL_WRITERS); the checking
    account adds one from the front door (STYLE_ADDERS, 12 Dec 2026). Both
    arrive at the same route, so the route asks whether the account is in
    EITHER list. The data entry account is in neither and is refused
    outright, as before — emptying its payload instead would make a style
    with no name.
    """
    who = _who(authorization)
    if who["role"] not in PANEL_WRITERS and who["role"] not in STYLE_ADDERS:
        raise HTTPException(
            403, "A new style is added by the checking account from the"
                 " front door, or by the operator account on the Matrix."
                 " Yours fills in the sections.")
    return who


def require_proto_writer(
        authorization: str | None = Header(default=None)) -> dict:
    """For ProtoTap (PROTO_WRITERS).

    Not require_style_maker. A prototype is a name AND its yarn,
    gauge, minutes and weights, and the operator account fills none of
    those in (SECTION_FIELDS), so it could save only half of the form.
    """
    who = _who(authorization)
    if who["role"] not in PROTO_WRITERS:
        raise HTTPException(
            403, "Only the data entry, checker and superadmin accounts fill in"
                 " ProtoTap.")
    return who


def require_sheet_writer(
        authorization: str | None = Header(default=None)) -> dict:
    """For typing into the IM Sheet. Reading it is everybody's."""
    who = _who(authorization)
    if who["role"] not in SHEET_WRITERS:
        raise HTTPException(
            403, "IM is typed into by the superadmin account."
                 " Yours reads it, and enters the same figures on the"
                 " style's own page.")
    return who


def require_parameter_writer(
        authorization: str | None = Header(default=None)) -> dict:
    """For changing a season's constants. Reading them is everybody's."""
    who = _who(authorization)
    if who["role"] not in PARAMETER_WRITERS:
        raise HTTPException(
            403, "The parameters are changed by the superadmin account."
                 " Yours reads them.")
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
    # Index Matrix. Not construction, nor tension under Yarn: they are the
    # same on every style and no save writes them (repo.FIXED, 14 Dec 2026).
    "measurements", "gauge", "matrix_construction", "ply",
    "yarn_type", "print_placement", "based_body", "bottom_type", "bottom_rib",
    "similar_style_past", "distressed", "sleeve_category", "sleeve_length",
    "length_category", "other_tags",
    # Yarn
    "color_sequence", "composition_care", "details",
    "logo_label", "material", "total_ends",
    # Operations
    "operations", "knit_minutes_dev",
    "knit_left_sleeve_min", "knit_right_sleeve_min",
    "knit_front_min", "knit_back_min", "knit_collar_min",
    # Packaging: nothing. How it is packed and the box are not typed (repo.FIXED
    # and repo.BOX, 14 Dec 2026), and pieces per box ride inside `sizes`.
    # Shipping: the note alone. The rest is set automatically and no save
    # writes it (repo.HANG_TAGS, repo.FIXED and repo.duty_for).
    "notes",
    # Costing
    "admin_pct", "finishing_home_price_idr", "xs_weight_factor", "sizes",
    # Pricing
    "retail_price", "sample_price", "sy_sale_price", "wholesale_price",
    # Two parts of the SKU strip. They sit on the style panel and are NOT
    # panel work: asked for on 9 Dec 2026. The code is the book's own
    # numbering rather than what the garment is, so it follows the figures
    # and not the card it is drawn on.
    #
    # `gauge_code` is the single character inside the code (styles.gauge).
    # It is NOT `gauge`, two lines up, which is the Index Matrix's GG
    # machine (styles.gauge_detail) — two different columns, both in this
    # list, both the data entry account's.
    #
    # Content is also CONFIRMED, by the checking account. The gauge is not:
    # it was not asked for, and a confirmation nobody asked for is a second
    # thing to keep in step for nothing.
    "content_code", "gauge_code",
})

# The checking account's alone — not the operator's, not the editor's.
# Asked for on 9 Dec 2026. The style number is the last part of the code
# that identifies the garment, and it is the one figure the person who
# checks the book is trusted with on their own.
#
# Kept OUT of SECTION_FIELDS on purpose: these are not section work, and
# putting them there would hand them to the editor as well.
CHECKER_FIELDS = frozenset({"style_number"})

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
# So nothing is taken out HERE. Since 10 Dec 2026 the yarn lines are held
# one step further in: write_style is told `keep_yarns` for an account that
# does not fill the BOM section in, and puts every colour's stored lines
# back whatever the payload carried.
#
# The same day the operator was given part of the BOM section: "operator can
# edit colorway name but can't input/add yarn line. Operator can also Add
# new color way and do link here." So naming a colour, adding one and
# linking it to a past one are the operator's as well as the two section
# accounts'. Still held by the screen alone: REMOVING a colour (the Matrix
# card has its own route for that, which is the operator's) and the two
# warehouse boxes on a colour.
SECTION_COLORWAY_FIELDS = frozenset()

# The data entry account fills in every section, as it did before 10 Dec 2026.
# From then until 26 Dec 2026 it only read Packaging, Shipping, Costing,
# Pricing and Salesforce Sync, and a list here took those five's fields out
# of its save. "set editor account to have access to all data entry except
# for matrices": arranging the Matrix sheets is still MATRIX_WRITERS'.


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

    Nothing on a COLOURWAY is taken out here, for the reasons above
    SECTION_COLORWAY_FIELDS. Naming one and adding one are the operator's
    too since 10 Dec 2026; the yarn lines are kept by write_style
    (`keep_yarns`); removing one and its two warehouse boxes are stopped by
    the screen and not yet by the server.

    An editor's payload is passed through whole, as a checker's is.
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


# Everything a save carries that the SECTIONS do not own is the panel: the
# name, the season, the two collections, the warehouse flags, the X/L grade,
# the photo, the three typed parts of the SKU and the status. Named by what
# is left over rather than listed again, so a column added to the panel
# tomorrow is covered without anybody remembering this file.
#
# `colorways` is the exception, and it is kept. The BOM section is the
# editor's and lives inside that list — colour names, yarn lines, a
# colour's own channel — so dropping it would take the editor's own work
# with it. The known gap this leaves is the same one SECTION_COLORWAY_FIELDS
# already describes from the other side: the screen stops an editor touching
# a colour's warehouse, and the server does not.
PANEL_KEEPS = frozenset({"colorways"})


def strip_panel(payload: dict, role: str) -> dict:
    """The payload with the style's own fields taken out, for a role that
    may not write them.

    The mirror of `strip_sections`, and taken out the same way rather than
    refused: `write_style` reads an absent key as "leave this as it was", so
    an editor saving the Index Matrix still saves it, and the name and the
    season come back exactly as they were.

    Both are applied to every save. An operator loses the sections, an
    editor and a checker lose the panel, and nobody loses both — a role
    that is in neither list cannot reach here, because the middleware has
    already refused a guest. A superadmin is in both lists and loses
    neither: that save goes through whole, as every save did before 0049.
    """
    if role in PANEL_WRITERS:
        return payload
    # CHECKER_FIELDS passes here for everybody and is taken away again by
    # strip_checker_only, which is the one place that decides who owns it.
    # Two rules in one comprehension is how a field ends up belonging to
    # nobody.
    return {k: v for k, v in payload.items()
            if k in SECTION_FIELDS or k in PANEL_KEEPS or k in CHECKER_FIELDS}


def strip_checker_only(payload: dict, role: str) -> dict:
    """The payload with the checker's own fields taken out, for everyone else.

    The third strip, and the narrowest. It runs after the other two and
    takes back what they let through, so a field here belongs to the
    checking account whatever else a role may write — including an
    operator, who owns the rest of the panel it sits on.
    """
    if role in CONFIRMERS:
        return payload
    return {k: v for k, v in payload.items() if k not in CHECKER_FIELDS}
