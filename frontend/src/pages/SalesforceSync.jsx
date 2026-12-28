import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CloudUpload, Play, TriangleAlert } from 'lucide-react';
import { api } from '../api.js';
// Which band a colourway sits in on the Matrix Master card. The top one is
// the rep sample — above the thin black rule — and the two under it are
// the channels. One answer, read here and drawn there.
import { zoneOf } from '../sections/SheetCard.jsx';
// A style sells on SY, on 000 or on both, and so does each of its colours
// — the same column and the same three words on each. effectiveChannel is
// what makes a colour of a one-channel garment read correctly while its
// own column is still empty, which is most of the 3,582 of them.
import { effectiveChannel, sellsOn000, sellsOnSy } from '../channel.js';
import { SY_STOPPED_LABEL, stoppedForSy } from '../systop.js';
import { readSeason } from '../season.js';
import { CheckBox } from '../components/ui.jsx';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import BandRight from '../components/BandRight.jsx';

/**
 * Which styles go to Salesforce.
 *
 * The screen before the connection, on purpose. The list is the part worth
 * arguing about — a season is three hundred garments and not all of them
 * belong in the shop — and it can be argued about now, months before an
 * account that may write to Salesforce is wired to anything.
 *
 * The same shape as Browse, because it is the same question asked for a
 * different reason: one row per style, the season it is in and how many
 * colours it has. The editor's Salesforce Sync section is the other half —
 * that one lists the VARIANTS of one style; this one lists the styles.
 *
 * Nothing here writes. Not to Salesforce, and not to the database either:
 * what is ticked lives in this page for this visit, because a choice stored
 * before anybody has agreed what it means is a choice that will be wrong.
 */
export default function SalesforceSync() {
  const navigate = useNavigate();
  const season = readSeason();
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [find, setFind] = useState('');
  // Which styles are NOT going. Held as the exceptions so that a style
  // arriving in the season tomorrow is in the list by default: the question
  // is "which of these do we leave out", not "which forty do we remember".
  const [left, setLeft] = useState(() => new Set());
  // Which style is open. One at a time, like Browse: the list is read down
  // the names, and two open rows push the third off the screen.
  const [openId, setOpenId] = useState(null);
  // And which colours are left out, by "<style id>|<colour>". Exceptions
  // again, for the same reason: a colour added to a style tomorrow is in
  // the list without anybody ticking it.
  const [leftColours, setLeftColours] = useState(() => new Set());
  // Which colours are going AS the rep's sample. Its own switch, not a
  // second face of the tick: whether a colour goes at all and whether it
  // goes as the rep's sample are two questions, and the answers come apart
  // — a colour can be sent without being the sample, and the sample of a
  // garment nobody is sending this season is still the sample.
  //
  // Held the right way round, unlike the ticks: this one starts EMPTY.
  // Nothing is a sample until somebody says so, and the only thing that
  // says so for a whole season at once is the Sample button. All, None,
  // SY-AV and 000-AV move the ticks and leave these alone.
  const [asSamples, setAsSamples] = useState(() => new Set());

  useEffect(() => {
    let live = true;
    setRows(null);
    setFailed(false);
    // The matrix rows rather than the style list: they carry the
    // colourways AND the band each one sits in, which is what a style
    // opens to show. include_parked, because a style waiting in the tray
    // is still a style somebody may want in the shop.
    api.matrix(season ? { season, include_parked: true } : { include_parked: true })
      .then((r) => { if (live) setRows(r); })
      .catch(() => { if (live) { setRows([]); setFailed(true); } });
    return () => { live = false; };
  }, [season]);

  const shown = useMemo(() => {
    const q = find.trim().toLowerCase();
    const kept = q
      ? (rows || []).filter((r) => (r.name || '').toLowerCase().includes(q))
      : (rows || []);
    // By name. The matrix rows arrive in the running order the team
    // arranged, which is the right order on a SHEET and the wrong one on a
    // list you are hunting a garment in — the same reason Browse is
    // alphabetical.
    return [...kept].sort((x, y) => (x.name || '').localeCompare(y.name || ''));
  }, [rows, find]);

  const going = (id) => !left.has(id);
  const colourKey = (id, colour) => `${id}|${colour}`;
  /**
   * The class that colours a channel: red for SY, pink for 000, black for
   * both. Asked for on 9 Dec, and it is the sheet's own reading — a
   * garment going to one channel only is the thing somebody scanning this
   * list is hunting for, and three words in one colour hide it.
   *
   * Nothing said is left black and says so in words. Empty is not BOTH:
   * most of the imported rows are in that state and it is not an answer.
   */
  /**
   * The channel a colour actually sells on.
   *
   * Through effectiveChannel, so a colour of a one-channel garment reads
   * correctly while its own column is still empty — which is the state
   * most of the 3,582 colourways are in. Read here rather than in the row
   * because the SY-AV and 000-AV buttons ask the same question of every
   * colour on screen, and two readings of it would be two answers.
   */
  const channelFor = (s, colour) => effectiveChannel(
    (s.colorway_channels || {})[colour], s.whs_channel);

  /**
   * Whether the pen on the Matrix card has taken this colour off SY.
   *
   * The same question the SY-AV sheet asks of the same mark, so the list
   * and the sheet cannot disagree about what is available: a colour the
   * sheet drops must not be picked by the button named after it.
   */
  const stoppedFor = (s, colour) => stoppedForSy((s.colorway_marks || {})[colour]);

  const channelClass = (channel) => (
    channel === 'SY ONLY' || channel === 'SY' ? 'is-sy'
      : (channel === '000 ONLY' || channel === '000' ? 'is-000' : 'is-both'));
  // A colour goes if its style goes AND it has not been left out itself.
  // The style's tick is the master switch: a garment nobody is sending has
  // no colours to send, whatever its own ticks say.
  const colourGoing = (id, colour) => going(id) && !leftColours.has(colourKey(id, colour));
  // A rep sample by the card: the band it sits in above the thin black
  // rule. That is a fact about the garment and is not editable here.
  const isRep = (s, colour) => zoneOf(s, colour) === 'sample';
  // And whether it is going AS one, which is.
  const asSample = (id, colour) => asSamples.has(colourKey(id, colour));
  const toggleSample = (id, colour) => setAsSamples((was) => {
    const next = new Set(was);
    const k = colourKey(id, colour);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });

  /**
   * What the bar's buttons do to the marks.
   *
   * 'rep' lights every rep sample of what is on screen; anything else puts
   * every mark out. Only Sample passes 'rep': lighting a mark is saying
   * "this is the rep run", and All, None, SY-AV and 000-AV are not saying
   * that — leaving a mark lit from a press before them would be the page
   * claiming somebody had.
   */
  const setMarks = (how) => setAsSamples((was) => {
    const next = new Set(was);
    for (const r of shown) {
      for (const colour of (r.colorways || [])) {
        const k = colourKey(r.id, colour);
        if (how === 'rep' && isRep(r, colour)) next.add(k); else next.delete(k);
      }
    }
    return next;
  });

  const toggleColour = (id, colour) => setLeftColours((was) => {
    const next = new Set(was);
    const k = colourKey(id, colour);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });
  const toggle = (id) => setLeft((was) => {
    const next = new Set(was);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  // On what is SHOWN, not on the season: a search narrows the sheet, and a
  // button that quietly acted on the rest would be the worst kind of tidy.
  // Everything of these styles, colours included. All used to mean the
  // styles alone, which was right while a style was the only thing with a
  // tick: after Sample it would have handed back 223 styles with most of
  // their colours still struck through, which reads as a broken button.
  const all = () => {
    setLeft((was) => {
      const next = new Set(was);
      for (const r of shown) next.delete(r.id);
      return next;
    });
    setLeftColours((was) => {
      const next = new Set(was);
      for (const r of shown) {
        for (const colour of (r.colorways || [])) next.delete(colourKey(r.id, colour));
      }
      return next;
    });
    setMarks('out');
  };
  const none = () => {
    setLeft((was) => {
      const next = new Set(was);
      for (const r of shown) next.add(r.id);
      return next;
    });
    setMarks('out');
  };
  /**
   * Pick exactly the colours a question answers yes to, of everything on
   * screen, and leave the rest out.
   *
   * The three buttons that use it ask three different questions of the
   * same list — the sample run, what sells on SY, what sells on 000 — and
   * the picking is the same work every time: keep what passes, drop what
   * does not, and drop the styles that have nothing left.
   *
   * It picks AND unpicks. A style with no colour that passes is left out
   * altogether, because a ticked style with every colour struck through is
   * a style that is going nowhere while it looks like it is.
   */
  const pickOnly = (keep, marks = 'out') => {
    setLeft((was) => {
      const next = new Set(was);
      for (const r of shown) {
        const any = (r.colorways || []).some((c) => keep(r, c));
        if (any) next.delete(r.id); else next.add(r.id);
      }
      return next;
    });
    setLeftColours((was) => {
      const next = new Set(was);
      for (const r of shown) {
        for (const colour of (r.colorways || [])) {
          const k = colourKey(r.id, colour);
          if (keep(r, colour)) next.delete(k); else next.add(k);
        }
      }
      return next;
    });
    setMarks(marks);
  };

  // The sample run: a handful of colours, one per garment, going out to be
  // carried and shown. The band they sit in on the Matrix Master card
  // already says which they are, and picking them by hand is two hundred
  // clicks.
  // The one button that lights the marks, because it is the one that
  // means "the rep run".
  const sampleOnly = () => pickOnly((r, colour) => isRep(r, colour), 'rep');
  // The two availability sheets, asked of this list. A colour on BOTH
  // passes both, and should: it sells on both.
  // Minus the colours a pen has stopped. Blue and red say the colour is
  // not to be sold on SY at all, and the SY-AV sheet already drops them —
  // picking one here would send Salesforce a variant the sheet says is not
  // available.
  const syOnly = () => pickOnly(
    (r, colour) => sellsOnSy(channelFor(r, colour)) && !stoppedFor(r, colour));
  const whs000Only = () => pickOnly((r, colour) => sellsOn000(channelFor(r, colour)));

  const count = shown.filter((r) => going(r.id)).length;
  // Counted over what is on screen, like everything else here. Only said
  // when there is something to say: "0 colours left out" on every visit is
  // a number nobody reads twice.
  const coloursOut = shown.reduce(
    (n, r) => n + (r.colorways || []).filter(
      (colour) => going(r.id) && !colourGoing(r.id, colour)).length,
    0);

  return (
    <>
      <header className="band">
        <div className="band-row">
          <Wordmark />
          <SeasonTag />
          <BandRight />
        </div>
      </header>

      <main className="page">
        <p className="sf-note">
          <TriangleAlert size={15} aria-hidden="true" />
          <span>
            <strong>Nothing is sent anywhere yet.</strong> This is the list of
            styles that would go to Salesforce. The connection is not built,
            and what is ticked here is not stored. When it is built, a rep
            sample goes with <strong>-S</strong> on the end of its SKU.
          </span>
        </p>

        <div className="sf-bar">
          <h2 className="card-title">Salesforce Sync</h2>
          <input className="input sf-find" type="search" value={find}
            placeholder="Find a style" aria-label="Find a style"
            onChange={(e) => setFind(e.target.value)} />
          <span className="result-count">
            {rows === null ? 'Loading…'
              : `${count} of ${shown.length} style${shown.length === 1 ? '' : 's'} picked`}
            {rows !== null && coloursOut > 0
              && ` · ${coloursOut} colour${coloursOut === 1 ? '' : 's'} left out`}
          </span>
          <button type="button" className="colf-link" onClick={all}>All</button>
          <button type="button" className="colf-link" onClick={none}>None</button>
          <button type="button" className="colf-link" onClick={sampleOnly}
            title="Pick only the rep sample colours — the band above the thin
 black line on the Matrix Master card — and leave everything else out">
            Sample
          </button>
          <button type="button" className="colf-link" onClick={syOnly}
            title="Pick every colour that sells on SY, and leave the rest out">
            SY-AV
          </button>
          <button type="button" className="colf-link" onClick={whs000Only}
            title="Pick every colour that sells on 000, and leave the rest out">
            Rep Color Matrix
          </button>
          <button type="button" className="btn btn-save sf-go" disabled
            title="Not connected to Salesforce yet — this is the list, not the link">
            <CloudUpload size={16} aria-hidden="true" /> Send to Salesforce
          </button>
        </div>

        {rows === null && <div className="spinner" aria-label="Loading" />}
        {failed && (
          <p className="card-sub">The styles could not be loaded — reload the page.</p>
        )}
        {rows !== null && shown.length === 0 && !failed && (
          <p className="card-sub">
            {find.trim() ? 'No style by that name.' : 'No styles in this season yet.'}
          </p>
        )}

        {shown.map((s) => {
          const colours = s.colorways || [];
          const open = openId === s.id;
          return (
            <section key={s.id}
              className={`card acc sf-row${going(s.id) ? '' : ' is-left-out'}`}>
              {/* The tick is beside the head rather than inside it: the
                  head opens the style, and a tick that also opened it
                  would make "leave this one out" cost a second click to
                  undo. */}
              <div className="sf-head">
                <CheckBox label="" checked={going(s.id)} onChange={() => toggle(s.id)} />
                <button type="button" className="acc-head"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : s.id)}>
                  <Play size={16} fill="currentColor"
                    className={`caret ${open ? 'open' : ''}`} />
                  {s.season && <span className="acc-season">{s.season}</span>}
                  {/* Single click opens the colours, double click opens
                      the style — the same pair as a card on the Matrix
                      Master layout, so the hand already knows it. The two
                      clicks of a double click toggle the row open and shut
                      on the way, which is a flicker nobody sees because
                      the page changes underneath it. */}
                  <span className="acc-name"
                    title={`${s.name} — double-click to open it`}
                    onDoubleClick={(ev) => {
                      ev.stopPropagation();
                      navigate(`/edit/${s.id}`);
                    }}>
                    {s.name}
                  </span>
                  <span className="acc-count">
                    ({colours.length} colorway{colours.length === 1 ? '' : 's'})
                  </span>
                  {s.status === 'draft' && <span className="badge-draft">DRAFT</span>}
                  {/* The warehouse, in the gap between the count and the
                      state: it is the first thing asked of a style on this
                      list, because a garment that goes to one channel only
                      is a different decision from one that goes to both. */}
                  <span className={`sf-chan ${channelClass(s.whs_channel)}`}>
                    {s.whs_channel || 'No warehouse'}
                  </span>
                  <span className="sf-state">Not sent</span>
                </button>
              </div>

              {open && (
                colours.length === 0 ? (
                  <p className="sf-none">
                    No colourways yet, so there is nothing of this style to
                    send.
                  </p>
                ) : (
                  <ul className="sf-variants">
                    {colours.map((colour) => (
                      <li key={colour}
                        className={`sf-variant${
                          colourGoing(s.id, colour) ? '' : ' is-left-out'}`}>
                        {/* Off, and not merely unticked, while the style
                            itself is left out: the tick would be a control
                            that changes nothing, which is worse than one
                            that is plainly not available. */}
                        <CheckBox label="" checked={colourGoing(s.id, colour)}
                          disabled={!going(s.id)}
                          title={going(s.id)
                            ? undefined
                            : 'This style is left out, so none of its colours go'}
                          onChange={() => toggleColour(s.id, colour)} />
                        <span className="sf-colour">{colour}</span>
                        {/* The colour's own channel, read through
                            effectiveChannel: a colour of a SY-only garment
                            sells on SY whether or not anybody filled its
                            column in, because there is nowhere else for it
                            to go. */}
                        <span className={`sf-chan ${channelClass(channelFor(s, colour))}`}
                          title={stoppedFor(s, colour)
                            ? `${SY_STOPPED_LABEL[(s.colorway_marks || {})[colour]]}`
                              + ' on the Matrix card, so SY-AV leaves it out'
                            : undefined}>
                          {channelFor(s, colour) || 'No channel'}
                        </span>
                        {/* The band above the thin black rule on the
                            Matrix Master card: the sample the rep carries.
                            A switch of its OWN, beside the tick and not a
                            second face of it — whether a colour goes at
                            all and whether it goes as the sample are two
                            questions, and the answers come apart. */}
                        {/* A button, not a label: it is the one mark on
                            this list that decides something, so it is the
                            thing to press. Pressing it picks or drops that
                            colour, the same as the tick beside it — a
                            bigger target on the row that matters most.

                            Green and white while it is going, outline
                            while it is not, so pressing Sample lights up
                            the whole run at once. */}
                        {isRep(s, colour) && (
                          <button type="button"
                            className={`sf-rep${asSample(s.id, colour) ? ' is-on' : ''}`}
                            aria-pressed={asSample(s.id, colour)}
                            title={`The sample the rep carries — the band above
 the thin black line on the Matrix Master card. Sent as one, its SKU carries
 -S on the end. Press to ${asSample(s.id, colour)
                              ? 'send it as an ordinary colour instead'
                              : 'send it as the sample'}.`}
                            onClick={() => toggleSample(s.id, colour)}>
                            Rep Sample
                          </button>
                        )}
                        <span className="sf-state">Not sent</span>
                      </li>
                    ))}
                  </ul>
                )
              )}
            </section>
          );
        })}
      </main>
    </>
  );
}
