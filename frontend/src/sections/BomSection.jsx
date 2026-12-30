import { useState } from 'react';
import { Link2, ShieldCheck, Unlink, X } from 'lucide-react';
import { ask, Field, NumberInput, Combo, CheckBox, ViewButton } from '../components/ui.jsx';
import { channelOf, channelParts, effectiveChannel,
         styleAllows } from '../channel.js';
import { SY_STOPPED_LABEL, stoppedForSy } from '../systop.js';
import { bomKey, bomSignature, bomState } from '../wants.js';
import Blueprint, { PARTS, PART_LABEL } from './Blueprint.jsx';

const emptyLine = () => ({ yarn: '', percent: '', ends: '', note: '' });
// A new colour starts with no channel recorded rather than with both
// ticked: "nobody has said" is the truth about a colour just typed in,
// and BOTH is an answer that nobody gave.
// `was` is the name a colour is STORED under (StyleEditor, toForm). A
// colour added here has none yet, and says so with null rather than by
// leaving the key out: the server reads a missing key as a client that
// does not know the rule at all.
const emptyColorway = () => ({
  name: '', was: null, sub_to: '', sub_reason: '', whs_channel: '', bom: [emptyLine()],
});

/**
 * Colorways and their yarn lines. The BOM is the same for every size,
 * so it is edited once per colorway.
 *
 * Two jobs meet in this section since 10 Dec 2026. The colour LIST — a
 * colour's name, a new colour, a link to a past one — is the operator's
 * as well as the section accounts'. The yarn lines under a colour are the
 * section accounts' alone. `yarnsShut` is an account of the first kind:
 * everything about the yarn is drawn and shut, and so are the two things
 * on a colour that were not asked for — taking a stored colour off, and
 * its warehouse boxes.
 */
export default function BomSection({ form, update, meta,
  cwPast = null, cwLink = null,
  marks = null, session = null, onConfirm = null,
  yarnsShut = false }) {
  const colorways = form.colorways;
  // Two ways of reading one list. The BOM tab is every yarn of a colourway;
  // the Blueprint tab is every yarn of one PART of a colourway, picked off
  // the drawing. Neither holds anything of its own — the lines are the same
  // lines, and `component` is the only thing that differs between them.
  const [tab, setTab] = useState('bom');
  const [part, setPart] = useState('body');
  const [which, setWhich] = useState(0);
  // Which colourway's "link a past colour" picker is open, by index.
  const [picking, setPicking] = useState(null);

  const setColorways = (next) => update({ colorways: next });

  // A new colour is drawn with one empty yarn line, ready to type in — but
  // not for an account that cannot type in it, where it would be four dead
  // boxes on a card that otherwise reads like the ones above it.
  const addColorway = () => setColorways([...colorways,
    yarnsShut ? { ...emptyColorway(), bom: [] } : emptyColorway()]);

  const setColorway = (i, patch) =>
    setColorways(colorways.map((cw, x) => (x === i ? { ...cw, ...patch } : cw)));

  const removeColorway = (i) =>
    setColorways(colorways.filter((_, x) => x !== i));

  const renameColorway = (i, name) =>
    setColorways(colorways.map((cw, x) => (x === i ? { ...cw, name } : cw)));

  const addLine = (i) =>
    setColorways(colorways.map((cw, x) =>
      x === i ? { ...cw, bom: [...cw.bom, emptyLine()] } : cw));

  const setLine = (i, j, patch) =>
    setColorways(colorways.map((cw, x) =>
      x === i
        ? { ...cw, bom: cw.bom.map((ln, y) => (y === j ? { ...ln, ...patch } : ln)) }
        : cw));

  const removeLine = (i, j) =>
    setColorways(colorways.map((cw, x) =>
      x === i ? { ...cw, bom: cw.bom.filter((_, y) => y !== j) } : cw));

  // Which colourway the blueprint is showing. Clamped rather than trusted:
  // a colourway can be removed on the other tab while this index is held.
  const cwIndex = Math.min(which, Math.max(colorways.length - 1, 0));
  const cw = colorways[cwIndex];

  // How many lines each part has, for the drawing and the part list. A line
  // with no part is for the whole garment and is counted under none of them.
  const counts = {};
  for (const ln of cw?.bom || []) {
    if (ln.component) counts[ln.component] = (counts[ln.component] || 0) + 1;
  }
  const unplaced = (cw?.bom || []).filter((ln) => !ln.component && ln.yarn).length;

  // The indices of this part's lines in the colourway's own bom array, so
  // editing one here edits the same line the BOM tab shows.
  const rows = (cw?.bom || [])
    .map((ln, j) => ({ ln, j }))
    .filter(({ ln }) => ln.component === part);

  const addPartLine = () =>
    setColorways(colorways.map((c, x) =>
      x === cwIndex ? { ...c, bom: [...c.bom, { ...emptyLine(), component: part }] } : c));

  if (tab === 'blueprint') {
    return (
      <div>
        <Tabs tab={tab} setTab={setTab} />

        {colorways.length === 0 ? (
          <p className="muted">
            No colorways yet — a yarn belongs to a colour, so add one on the
            BOM tab before placing yarns on the drawing.
          </p>
        ) : (
          <>
            {colorways.length > 1 && (
              <div className="bp-colours" role="tablist" aria-label="Colourway">
                {colorways.map((c, i) => (
                  <ViewButton key={i} role="tab" aria-selected={cwIndex === i}
                    className={`bp-pick bp-colour${cwIndex === i ? ' on' : ''}`}
                    onClick={() => setWhich(i)}>
                    {c.name || `Colorway ${i + 1}`}
                  </ViewButton>
                ))}
              </div>
            )}

            <div className="bp-wrap">
              <Blueprint selected={part} counts={counts} onSelect={setPart} />

              <div className="bp-side">
                {/* The same choice as the drawing, in words. The drawing says
                    where a part is; this says what it is called and whether
                    anything has been put in it. */}
                <ul className="bp-list">
                  {PARTS.map((pt) => (
                    <li key={pt.id}>
                      <ViewButton
                        className={`bp-pick${part === pt.id ? ' on' : ''}`}
                        onClick={() => setPart(pt.id)}>
                        <span className="bp-pick-name">{pt.label}</span>
                        <span className={`bp-pick-n${counts[pt.id] ? '' : ' none'}`}>
                          {counts[pt.id] || '—'}
                        </span>
                      </ViewButton>
                    </li>
                  ))}
                </ul>

                {unplaced > 0 && (
                  <p className="bp-unplaced">
                    {unplaced} yarn{unplaced === 1 ? '' : 's'} on this colourway
                    {unplaced === 1 ? ' is' : ' are'} for the whole garment,
                    not a part. They stay on the BOM tab.
                  </p>
                )}
              </div>
            </div>

            <div className="bom-label">
              {PART_LABEL[part]} — {cw?.name || `Colorway ${cwIndex + 1}`}
            </div>

            {rows.length === 0 && (
              <p className="muted bp-empty">
                No yarn on the {PART_LABEL[part].toLowerCase()} yet.
              </p>
            )}

            {/* The drawing and the part list above are for reading, so
                they stay open to everybody. From here down it is yarn. */}
            <fieldset className="sec-body cw-yarns" disabled={yarnsShut}>
            {rows.length > 0 && (
              <div className="bom-row no-part bom-head" aria-hidden="true">
                <span>Yarn</span><span>Percentage</span><span>Ends</span><span />
              </div>
            )}

            {rows.map(({ ln, j }) => (
              <div key={j} className="bom-row no-part">
                <Combo value={ln.yarn} onChange={(v) => setLine(cwIndex, j, { yarn: v })}
                  options={meta?.yarns || []} placeholder="Pick a yarn or type a new one" />
                <NumberInput value={ln.percent} min="0" max="100" decimals={1}
                  aria-label="Percentage"
                  onChange={(v) => setLine(cwIndex, j, { percent: v })} placeholder="%" />
                <NumberInput value={ln.ends} min="0" aria-label="Ends"
                  onChange={(v) => setLine(cwIndex, j, { ends: v })} placeholder="Ends" />
                <button type="button" className="icon-btn danger"
                  title="Remove yarn line" aria-label="Remove yarn line"
                  onClick={() => removeLine(cwIndex, j)}>
                  <X size={18} />
                </button>
              </div>
            ))}

            <button type="button" className="btn-chip" onClick={addPartLine}>
              + yarn on the {PART_LABEL[part].toLowerCase()}
            </button>
            </fieldset>
          </>
        )}
      </div>
    );
  }

  return (
    <div>
      <Tabs tab={tab} setTab={setTab} />
      {colorways.length === 0 && (
        <p className="muted" style={{ marginTop: 0 }}>
          No colorways yet — add the first colour combination for this style.
        </p>
      )}

      {colorways.map((cw, i) => {
        // What this colour sells on, which may be the style's answer rather
        // than its own: a colour of a one-channel garment has nowhere else
        // to go. See effectiveChannel.
        const sell = channelParts(
          effectiveChannel(cw.whs_channel, channelOf(form.sell_sy, form.sell_000)));
        // The pen on the Matrix card, where blue is "discontinued for SY"
        // and red is "held for SY". Either one means this colour is not to
        // be sold there, so its SY box is drawn off and shut.
        //
        // DRAWN off, not written off: `sell` above is still the stored
        // channel and is what the boxes do their arithmetic on, so
        // releasing the hold brings the colour back exactly as it was. It
        // is also how the server reads it — SY-AV drops the colour on the
        // mark, and leaves whs_channel alone.
        const stopped = stoppedForSy(cw.mark) ? cw.mark : '';
        // Which colour of an earlier season this colour is, newest first.
        // Keyed by the name as stored, so a colour renamed in the box above
        // and not yet saved reads as new until the save lands — which is
        // what it is to every other screen until then.
        const ran = cwPast?.links?.[(cw.name || '').trim().toUpperCase()] || [];
        // The yarn lines are entered and then checked, like a figure on
        // the Yarn section — asked for on 10 Dec 2026. One state for the
        // colour's whole list (wants.js, bomState), which is also what
        // lights the section's button, so the two cannot disagree.
        //
        //   none entered   yellow for whoever fills sections in
        //   entered        white for the data entry account, yellow for
        //                  the checking one
        //   confirmed      grey for everybody
        const yarns = bomState(cw, session, marks);
        const yarnsIn = bomSignature(cw.bom);
        const yarnsKey = bomKey(cw);
        const yarnsMark = yarns === 'confirmed'
          ? marks.find((m) => m.section === 'bom' && m.field === yarnsKey) : null;
        const turn = yarns !== 'wanted' ? ''
          : (yarnsIn ? ' bom-wants-check' : ' bom-wants-yarn');
        return (
        <div key={i}
          className={`cw-block${turn}${yarns === 'confirmed' ? ' bom-checked' : ''}`}>
          <div className="cw-head">
            {/* Numbered from one. The first said "Colorways", plural, as
                if it headed the lot of them rather than naming the first,
                and the cards below it then started at 2. */}
            {/* A colour with no name cannot be matched to anything — the
                Matrix, the photo routes and save_style all key on it — so
                an empty one is a gap rather than a blank. */}
            <Field label={`Colorway ${i + 1}`}
              wanted={ask(cw.name, 'Every screen matches this colour by its'
                + ' name, so a colour without one is a colour nothing can'
                + ' find')}>
              {/* Upper-cased on the way in: the colourway name is the
                  key the Matrix, the photo routes and save_style all
                  match a colour on. */}
              <Combo value={cw.name}
                onChange={(v) => renameColorway(i, v.toUpperCase())}
                options={meta?.colorNames || []}
                placeholder="e.g. BREAKER WHITE/MYKONOS" />
            </Field>
            {/* Not asked for with the name and the add (10 Dec 2026), so
                a stored colour is not the operator's to take off here: its
                yarn lines would go with it. A colour added in this sitting
                has nothing stored — `was` is null — and whoever added it
                can take it back. */}
            <button type="button" className="btn-remove"
              disabled={yarnsShut && cw.was != null}
              title={yarnsShut && cw.was != null
                ? 'Taking a saved colour off takes its yarn lines with it,'
                  + ' so it is done by the data entry and checking accounts'
                : undefined}
              onClick={() => removeColorway(i)}>
              Remove
            </button>

            {/* Which colour of an earlier season this is — the same question
                Linked seasons answers for the garment, asked one level down.

                Matched on the name by default, because that is right nearly
                always: BLACK this season is last season's BLACK. The rest of
                the time it is silently wrong — a colour renamed with no
                rename recorded, or two colours that share a name and not a
                yarn — and until now there was no way to say so. Unlink
                breaks one; Link a past colour joins one the names missed.

                The server holds only what was said by hand (colorway_links),
                never the matches themselves, so a colour nobody has ruled on
                is still answered by its name — the Matrix's rule, so the
                sheet and the editor cannot disagree about what is new. */}
            {(ran.length > 0 || (cwPast?.candidates?.length > 0 && cw.name)) && (
              <div className="cw-links">
                {ran.map((r) => (
                  <div className="cw-link-row" key={`${r.style_id}|${r.colorway}`}>
                    <span className="acc-season">{r.season}</span>
                    <span className="cw-link-name"
                      title={`${r.colorway} on ${r.style_name} (${r.season})`}>
                      {r.colorway}
                    </span>
                    {/* Said by hand, not by the names. Marked, because the
                        two are not equally sure and the reader should know
                        which one they are looking at. */}
                    {r.source === 'manual' && (
                      <span className="cw-link-hand" title="Linked by hand">
                        <Link2 size={11} />
                      </span>
                    )}
                    <button type="button" className="cw-link-off"
                      aria-label={`Unlink ${r.colorway} (${r.season})`}
                      title={r.source === 'manual'
                        ? `Undo this link — ${r.season} goes back to being`
                          + ' matched on the name'
                        : `Not the same colour as ${r.season}'s ${r.colorway}`}
                      onClick={() => cwLink?.(cw.name, r.style_id, r.colorway,
                        r.source === 'manual' ? null : false)}>
                      <Unlink size={13} />
                    </button>
                  </div>
                ))}

                {/* A select, not a search box: the only colours that can be
                    linked are the ones on the seasons already linked above,
                    and there are never many. */}
                {picking === i ? (
                  <select className="input cw-link-pick" autoFocus
                    aria-label="Link a past colour"
                    defaultValue=""
                    onBlur={() => setPicking(null)}
                    onChange={(e) => {
                      const pick = (cwPast?.candidates || [])
                        .find((c) => `${c.style_id}|${c.colorway}` === e.target.value);
                      setPicking(null);
                      if (pick) cwLink?.(cw.name, pick.style_id, pick.colorway, true);
                    }}>
                    <option value="" disabled>Which colour is it?</option>
                    {(cwPast?.candidates || []).map((c) => (
                      <option key={`${c.style_id}|${c.colorway}`}
                        value={`${c.style_id}|${c.colorway}`}>
                        {c.season} · {c.colorway}
                      </option>
                    ))}
                  </select>
                ) : (cwPast?.candidates?.length > 0 && cw.name) && (
                  <button type="button" className="cw-link-add"
                    onClick={() => setPicking(i)}
                    title={'Say this colour ran before under another name,'
                      + ' on a season linked above'}>
                    <Link2 size={13} /> Link a past colour
                  </button>
                )}
              </div>
            )}

            <span className="cw-gap" aria-hidden="true" />

            {/* The colour the garment is shown in — the one above the thin
                black rule on the Matrix card. Said here because the editor
                draws the colours as a flat list with no rules in it, so
                nothing else on this screen tells you which one it is.

                A label, not a control: the band is set by dragging the row
                on the card, and there is one place to do that. Faded for
                the same reason — it is here to be found when looked for,
                not to compete with the name beside it. */}
            {cw.zone === 'sample' && (
              <span className="cw-rep"
                title={'The colour this garment is shown in — above the'
                  + ' black rule on the Matrix card. Drag the row there to'
                  + ' change it.'}>
                Rep Sample
              </span>
            )}


            {/* This colour's own channel. A garment sold on both can still
                have one colour that only ever goes to wholesale, which is
                what the pink pens on the Matrix card mean — and until now
                that fact had nowhere to live.

                A box the STYLE does not sell through is shut, not just
                faded: a colour cannot go somewhere the garment does not.
                Its stored value still shows, so a style whose channel was
                narrowed afterwards reads as the contradiction it is rather
                than quietly losing what it said. */}
            <div className="cw-chan">
              {/* Said in words as well as in the shut box, and in the pen's
                  own colour, so the lock beside it is explained where it
                  happens rather than on a hover somebody has to find.

                  Inside this group rather than out on the head row with
                  Rep Sample: out there it took the room the Warehouse
                  boxes stand in and wrapped them onto a line of their own,
                  on the one kind of row that most wants reading in one
                  glance. The pen is set on the Matrix card — this is a
                  note, not a second place to set it. */}
              {stopped && (
                <span className={`cw-pen is-${stopped}`}
                  title={'Marked on the Matrix card, which takes this colour'
                    + ' off SY — the SY-AV sheet drops it too. Change the pen'
                    + ' there to put it back.'}>
                  {SY_STOPPED_LABEL[stopped]}
                </span>
              )}
              <span className="cw-chan-label">Warehouse</span>
              {[['sy', 'SY', sell.sy], ['whs', '000', sell.whs]]
                .map(([key, text, on]) => {
                  const allowed = styleAllows(key, form.sell_sy, form.sell_000);
                  // Both boxes are fixed on a one-channel style, not just
                  // the barred one: the garment sells on exactly one
                  // channel, so there is no exception a colour could be.
                  // Leaving the ticked one clickable would offer a choice
                  // that springs straight back.
                  const settled = allowed && !!sell.sy !== !!sell.whs
                    && !!form.sell_sy !== !!form.sell_000;
                  // The pen only ever speaks about SY. A colour held or
                  // discontinued there still sells on 000, which is the
                  // whole reason the two are separate boxes.
                  const penShut = key === 'sy' && !!stopped;
                  return (
                    <CheckBox
                      key={key}
                      label={text}
                      tone={key}
                      checked={on && !penShut}
                      disabled={!allowed || settled || penShut || yarnsShut}
                      title={penShut
                        ? `${SY_STOPPED_LABEL[stopped]} on the Matrix card,`
                          + ' so it is not sold there. Change the pen to put'
                          + ' it back.'
                        : (allowed
                          ? (settled
                            ? `This style sells through ${text} only, so every`
                              + ' colour of it does'
                            // Shut for no reason the box itself can show,
                            // so the reason is said: the account names
                            // colours and was not given these (10 Dec 2026).
                            : (yarnsShut
                              ? 'Set by the data entry and checking accounts'
                              : undefined))
                          : `This style does not sell through ${text}`)}
                      onChange={(v) => setColorway(i, {
                        whs_channel: key === 'sy'
                          ? channelOf(v, sell.whs) : channelOf(sell.sy, v),
                      })}
                    />
                  );
                })}
            </div>
          </div>

          {/* Everything under the colour's own line: its yarn, and the
              reason it was substituted. Neither was asked for with the
              name (10 Dec 2026), and they are shut as one so a control
              added here later is shut too. */}
          <fieldset className="sec-body cw-yarns" disabled={yarnsShut}>
          <div className="bom-label">
            Yarns / BOM (same for every size)
            {/* The Yarn section's two marks, on the list's own heading.
                Only a checker is handed onConfirm, and only on a saved
                style; a colour with no name has nothing to file it
                under. What is confirmed is the list as it reads now. */}
            {onConfirm && yarnsIn && yarnsKey ? (
              <button type="button" className="mark-go"
                title={yarns === 'confirmed'
                  ? `Confirmed by ${yarnsMark.confirmed_by}. Press to take that off.`
                  : 'Confirm these yarn lines are right'}
                onClick={() => onConfirm(yarnsKey,
                  yarns === 'confirmed' ? null : yarnsIn, true, 'bom')}>
                <ShieldCheck size={12} aria-hidden="true" />
                {yarns === 'confirmed' ? 'Confirmed' : 'Confirm'}
              </button>
            ) : (yarns === 'confirmed' ? (
              <span className="mark-done" title={`Confirmed by ${yarnsMark.confirmed_by}`}>
                <ShieldCheck size={12} aria-hidden="true" /> Checked
              </span>
            ) : null)}
          </div>

          <div className="bom-row bom-head" aria-hidden="true">
            <span>Yarn</span>
            <span>Percentage</span>
            <span>Ends</span>
            <span>Part</span>
            <span />
          </div>

          {cw.bom.map((ln, j) => (
            <div key={j} className="bom-row">
              <Combo value={ln.yarn} onChange={(v) => setLine(i, j, { yarn: v })}
                options={meta?.yarns || []} placeholder="Pick a yarn or type a new one" />
              <NumberInput value={ln.percent} min="0" max="100" decimals={1}
                aria-label="Percentage"
                onChange={(v) => setLine(i, j, { percent: v })} placeholder="%" />
              <NumberInput value={ln.ends} min="0" aria-label="Ends"
                onChange={(v) => setLine(i, j, { ends: v })} placeholder="Ends" />
              {/* Set from the drawing on the other tab, and readable here, so
                  the two cannot say different things about one line. */}
              <select className="input bom-part" value={ln.component || ''}
                aria-label="Part of the garment"
                onChange={(e) => setLine(i, j, { component: e.target.value || null })}>
                <option value="">Whole garment</option>
                {PARTS.map((pt) => (
                  <option key={pt.id} value={pt.id}>{pt.label}</option>
                ))}
              </select>
              <button type="button" className="icon-btn danger" title="Remove yarn line"
                aria-label="Remove yarn line" onClick={() => removeLine(i, j)}>
                <X size={18} />
              </button>
            </div>
          ))}

          {/* No line at all is no box to paint, so the yellow goes on
              the button that makes one. With a line drawn, the empty
              yarn box carries it instead (styles.css). */}
          <button type="button"
            className={`btn-chip${yarns === 'wanted' && cw.bom.length === 0 ? ' is-wanted' : ''}`}
            title={yarns === 'wanted' && cw.bom.length === 0
              ? 'This colour has no yarn line yet' : undefined}
            onClick={() => addLine(i)}>
            + yarn line
          </button>

          {/* Substitution. Keep this colourway and point it at the one that
              replaced it — editing the tag in place is how the history is
              lost today (identity.md §6). */}
          <div className="sub-row">
            {/* <Field label="Sub to">
              <select className="input" value={cw.sub_to || ''}
                onChange={(e) => setColorway(i, { sub_to: e.target.value })}>
                <option value="">Not substituted</option>
                {colorways
                  .filter((o, x) => x !== i && o.name)
                  .map((o) => (
                    <option key={o.name} value={o.name}>{o.name}</option>
                  ))}
              </select>
            </Field> */}
            {/* Only drawn on a colour that WAS substituted, so there is
                always something to say here. */}
            {cw.sub_to && (
              <Field label="Reason"
                wanted={ask(cw.sub_reason, 'This colour was substituted, and'
                  + ' the sales history keeps the reason')}>
                <input className="input" value={cw.sub_reason || ''}
                  placeholder="e.g. yarn volume short"
                  onChange={(e) => setColorway(i, { sub_reason: e.target.value })} />
              </Field>
            )}
          </div>
          {cw.sub_to && (
            <p className="sub-note">
              {cw.name || 'This colour'} → {cw.sub_to} · kept for sales history
            </p>
          )}
          </fieldset>
        </div>
        );
      })}

      <button type="button" className="btn-chip" onClick={addColorway}>
        + Add color
      </button>
    </div>
  );
}

/** The two ways of reading one colourway's yarns. */
function Tabs({ tab, setTab }) {
  return (
    <div className="rep-tabs bom-tabs" role="tablist" aria-label="How to read the BOM">
      {[['bom', 'BOM'], ['blueprint', 'Blueprint']].map(([id, label]) => (
        <ViewButton key={id} role="tab" aria-selected={tab === id}
          className={`card-title tab${tab === id ? ' on' : ''}`}
          onClick={() => setTab(id)}>
          {label}
        </ViewButton>
      ))}
    </div>
  );
}
