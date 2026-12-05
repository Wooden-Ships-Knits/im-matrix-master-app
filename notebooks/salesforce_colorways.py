"""Colourways, their channel and the style's, from Salesforce.

Runs INSIDE the backend container, which holds both the database and
the Salesforce credentials:

    docker compose -f docker-compose.yml -f docker-compose.dev.yml \\
      exec -T backend python /app/source/notebooks/salesforce_colorways.py S26 F26 S27 F27

Add --dry to see what it would do and write nothing.

----------------------------------------------------------------------
WHERE EACH FACT COMES FROM

Salesforce holds one Product2 per style, colour and size, named
"STYLE-COLOUR-SIZE" with the code in SKU__c:

    K59C3W002-FRIGID GRAY-S/M              a garment to sell
    K59Y2W903-PURE SNOW/CANDY CORN-S/M-S   the SAMPLE of one

- **the colour** is the second-from-last segment of the SKU, or the
  third-from-last when the sample "-S" is on the end. Anchored from the
  right because a style may contain a hyphen ("ZIP-V COTTON") while a
  colour and a size never do — a two-colour name uses "/" and a size is
  "S/M".
- **sold on SY** is `Shopify__c = 'Y'` on any of that colour's products.
- **sold on 000** is a price-book entry in "<SEASON> Wholesale" — the
  one book that is the wholesale channel, as against the per-collection
  books that are the line sheets.
- **a sample colour** is one whose products are ALL "-S". A colour that
  has both a sample and a garment is a colour being sold, which happens
  to have been knitted up.

Which gives each colourway a channel (BOTH / 000 ONLY / SY ONLY) and a
band on the Matrix card: the sample band above the black rule, SY-only
colours below the red rule, the rest between the two. The style's own
channel is the roll-up — sold on 000 if any of its colours is, on SY if
any of its colours is.

**It replaces, it does not add.** Every colourway of the season's
styles goes first, so the script can be run again whenever Salesforce
moves. Anything hand-set on a colourway here — a pen, a highlight, a
photo — goes with it.
----------------------------------------------------------------------
"""
import sys
from collections import defaultdict

sys.path.insert(0, '/app')

from app import repo                                    # noqa: E402
from app.db import pool, transaction                    # noqa: E402
from app.sales.text import tidy                         # noqa: E402
from app.settings import settings                       # noqa: E402
from simple_salesforce import Salesforce                 # noqa: E402

DOMAIN = 'wooden-ships.my'


def parse_sku(sku: str) -> tuple[str, bool, bool]:
    """A SKU -> (colour, is_sample, is_swatch).

    Four shapes live in this field, and all but the swatch are read
    from the RIGHT, because a style may contain a hyphen while a colour
    and a size never do:

        K57C2W700-MYKONOS/BREAKER WHITE-S/M        a garment
        K59Y2W903-PURE SNOW/CANDY CORN-S/M-S       its sample
        K57Y4W663-NITSCHKE-66-B-KALE GREEN/GOLD-M/L
                                                   a personalised jersey:
                                                   name and number in the
                                                   middle, colour still
                                                   second from last
        SWATCH59C2JW001-BLACK/CHOCOLATE ALE MARL   a hanging swatch — the
                                                   colour exists, nothing
                                                   sellable in it yet

    A bare "S" on the end is the sample marker and never a size: the
    sizes are S/M, M/L, X/L and X/S.
    """
    parts = [p.strip() for p in str(sku or '').split('-')]
    if parts and parts[0].upper().startswith('SWATCH'):
        colour = tidy(parts[-1]).upper() if len(parts) >= 2 else ''
        return colour, False, True
    sample = len(parts) >= 4 and parts[-1].upper() == 'S'
    if sample:
        parts = parts[:-1]
    if len(parts) < 3:
        return '', sample, False
    return tidy(parts[-2]).upper(), sample, False


def from_salesforce(sf, season: str) -> dict:
    """{style: {colour: {'sy':bool, 'whs':bool, 'sample':bool}}}."""
    products = sf.query_all(
        "SELECT Id, Name, SKU__c, Style__c, Shopify__c, IsActive"
        f" FROM Product2 WHERE Family LIKE '{season}%'")['records']

    # The wholesale book is the 000 channel. The per-collection books
    # ("F27 Sweaters - Luxe") are line sheets, not a channel.
    sold_whs = {r['Product2Id'] for r in sf.query_all(
        "SELECT Product2Id FROM PricebookEntry"
        f" WHERE Pricebook2.Name = '{season} Wholesale'")['records']}

    out: dict[str, dict[str, dict]] = defaultdict(lambda: defaultdict(
        lambda: {'sy': False, 'whs': False, 'sample': False, 'swatch': False}))
    for p in products:
        style = tidy(p.get('Style__c')).upper()
        colour, sample, swatch = parse_sku(p.get('SKU__c') or p.get('Name'))
        if not style or not colour:
            continue
        at = out[style][colour]
        at['sample'] = at['sample'] or sample
        at['swatch'] = at['swatch'] or swatch
        # The channel is read off everything EXCEPT the sample. F27's
        # samples carry Shopify__c = 'Y' while the garments beside them
        # carry nothing — the season is not on the store yet — so
        # counting the sample would put the range on sale early.
        #
        # A swatch does count: it is how a colour is sold into the
        # wholesale book before there is a garment to ship, and on F27
        # it is the only product most colours have.
        if sample:
            continue
        at['sy'] = at['sy'] or p.get('Shopify__c') == 'Y'
        at['whs'] = at['whs'] or p['Id'] in sold_whs
    return {s: dict(cs) for s, cs in out.items()}


def channel_of(fact: dict) -> str | None:
    """BOTH, 000 ONLY, SY ONLY — or nothing known at all."""
    if fact['whs'] and fact['sy']:
        return 'BOTH'
    if fact['whs']:
        return '000 ONLY'
    if fact['sy']:
        return 'SY ONLY'
    return None


def zone_of(fact: dict) -> str:
    """Which band of the card the colour sits in.

    The sample band above the black rule is the colour the SAMPLE was
    knitted in — the "-S" SKU — whether or not it is also sold. That is
    what the workbook puts there: F27's PEBBLE STITCH RAGLAN has
    KHAKI/ALMOND BUTTER in the top band and a "…-S/M-S" SKU for exactly
    that colour.

    Below the red rule is SY and nowhere else; the rest sit between the
    two rules.
    """
    if fact['sample']:
        return 'sample'
    if fact['sy'] and not fact['whs']:
        return 'extra'
    return 'main'


def load(season: str, dry: bool) -> dict:
    sf = Salesforce(username=settings.salesforce_username,
                    password=settings.salesforce_password,
                    security_token=settings.salesforce_security_token,
                    domain=DOMAIN)
    found = from_salesforce(sf, season)

    # Our styles for that season, by name. A season with two styles of
    # one name is reported rather than guessed at.
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT s.id, upper(btrim(s.style_name)) FROM styles s"
                " JOIN seasons se ON se.id = s.season_id WHERE se.code = %s"
                " ORDER BY s.id", (season,))
            rows = cur.fetchall()
    ours: dict[str, list[int]] = defaultdict(list)
    for style_id, name in rows:
        ours[name].append(style_id)

    done = {'styles': 0, 'colorways': 0, 'samples': 0, 'both': 0,
            'whs': 0, 'sy': 0, 'unknown': 0,
            'no_style': sorted(set(found) - set(ours)),
            'no_colour': [], 'twice': []}

    if not dry:
        # Replaced, not added to: the unique key on (style, colour)
        # would refuse a second run, and a sync that cannot be run
        # twice is a sync nobody dares run.
        with transaction() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM style_colorways cw USING styles s, seasons se"
                    " WHERE cw.style_id = s.id AND s.season_id = se.id"
                    "   AND se.code = %s", (season,))

    for name, style_ids in sorted(ours.items()):
        colours = found.get(name)
        if not colours:
            done['no_colour'].append(name)
            continue
        if len(style_ids) > 1:
            done['twice'].append(name)
        style_id = style_ids[0]
        done['styles'] += 1

        # Sample band first, then the sold colours, alphabetically
        # inside each band — the hand order the workbook had is not in
        # Salesforce, and the team drags them where they want them.
        order = {'sample': 0, 'main': 1, 'extra': 2}
        listed = sorted(colours.items(),
                        key=lambda kv: (order[zone_of(kv[1])], kv[0]))

        style_whs = any(f['whs'] for f in colours.values())
        style_sy = any(f['sy'] for f in colours.values())

        for colour, fact in listed:
            zone = zone_of(fact)
            channel = channel_of(fact)
            done['colorways'] += 1
            done['samples'] += zone == 'sample'
            done[{'BOTH': 'both', '000 ONLY': 'whs', 'SY ONLY': 'sy'}
                 .get(channel, 'unknown')] += 1
            if dry:
                continue
            repo.add_colorway(style_id, colour, zone)
            if channel:
                with transaction() as conn:
                    with conn.cursor() as cur:
                        cur.execute(
                            "UPDATE style_colorways SET whs_channel = %s"
                            " WHERE style_id = %s AND ws_tag_color = %s",
                            (channel, style_id, colour))

        # The style's own channel, which the sheet colours its number
        # cell by and the sales report reads. update_matrix_fields also
        # sets the sell_sy / sell_000 flags from it.
        rollup = channel_of({'whs': style_whs, 'sy': style_sy})
        if rollup and not dry:
            repo.update_matrix_fields(style_id, {'whs_channel': rollup})

    return done


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry = '--dry' in sys.argv
    pool.open()
    for season in args:
        season = season.upper()
        done = load(season, dry)
        print(f"{season}{' (dry run)' if dry else ''}:"
              f" {done['styles']} styles, {done['colorways']} colourways"
              f" — {done['both']} on both, {done['whs']} on 000 only,"
              f" {done['sy']} on SY only, {done['unknown']} with no channel"
              f"; {done['samples']} sample colours")
        if done['no_colour']:
            print(f"   {len(done['no_colour'])} styles Salesforce has no"
                  f" products for yet, e.g. {done['no_colour'][:3]}")
        if done['no_style']:
            print(f"   {len(done['no_style'])} Salesforce styles this season"
                  f" does not have, e.g. {done['no_style'][:3]}")
        if done['twice']:
            print(f"   ! two styles share a name, colours went to the first:"
                  f" {done['twice']}")


if __name__ == '__main__':
    main()
