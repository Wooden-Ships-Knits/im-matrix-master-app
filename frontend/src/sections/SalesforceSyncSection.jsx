import { useMemo, useState } from 'react';
import { CloudUpload, TriangleAlert } from 'lucide-react';
import { CheckBox } from '../components/ui.jsx';
import { sampleCode, skuOf, variantsOf } from '../sku.js';

/**
 * What would go to Salesforce, and nothing else — yet.
 *
 * The screen first, the connection after: this lists the variants of the
 * style on screen so the team can say which ones belong in the shop, and
 * argue about the list, before anything is wired to an account that can
 * write to it. Nothing here sends anything anywhere, and the page says so
 * rather than leaving somebody to find out by pressing.
 *
 * A VARIANT is a colour in a size — the thing a shop sells, and what
 * Salesforce calls a product variant. A style with five colours in one
 * size is five of them.
 */
export default function SalesforceSyncSection({ form, meta }) {
  const seasons = meta?.seasons || [];
  const style = skuOf(form, seasons);
  const rows = useMemo(
    () => variantsOf(form, { seasons, sizeOrder: meta?.sizes || [] }),
    [form, seasons, meta],
  );

  // Which ones are picked. Everything, until somebody says otherwise: the
  // list exists to be sent, and starting it empty would make the first
  // useful action "tick forty boxes".
  const [left, setLeft] = useState(() => new Set());
  const picked = (code) => !left.has(code);
  const toggle = (code) => setLeft((was) => {
    const next = new Set(was);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });
  // And which of them go AS the rep's sample. Its own switch, not a
  // second face of the tick, and it starts empty: nothing is a sample
  // until somebody says so. The same model as the Salesforce Sync board,
  // because it is the same question asked of one style instead of a
  // season.
  const [asSamples, setAsSamples] = useState(() => new Set());
  const asSample = (code) => asSamples.has(code);
  const toggleSample = (code) => setAsSamples((was) => {
    const next = new Set(was);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });

  const count = rows.filter((r) => picked(r.code)).length;

  // 'rep' lights every rep sample; anything else puts every mark out. Only
  // Sample passes 'rep': lighting a mark is saying "this is the rep run",
  // and All and None are not saying that.
  const setMarks = (how) => setAsSamples(
    () => new Set(how === 'rep' ? rows.filter((r) => r.rep).map((r) => r.code) : []));

  const all = () => { setLeft(new Set()); setMarks('out'); };
  const none = () => { setLeft(new Set(rows.map((r) => r.code))); setMarks('out'); };
  // The rep run of this garment: its sample colours and nothing else.
  const sampleOnly = () => {
    setLeft(new Set(rows.filter((r) => !r.rep).map((r) => r.code)));
    setMarks('rep');
  };

  return (
    <div className="sf">
      <p className="sf-note">
        <TriangleAlert size={15} aria-hidden="true" />
        <span>
          <strong>Nothing is sent anywhere yet.</strong> This is the list that
          would go: every colour of this style in every size it is graded to.
          The connection to Salesforce is not built. When it is built, a rep
          sample goes with <strong>-S</strong> on the end of its SKU.
        </span>
      </p>

      {!style && (
        <p className="card-sub">
          This style has no code yet, so its variants have nothing to be
          called. Fill the SKU in on the style card first.
        </p>
      )}

      {rows.length === 0 ? (
        <p className="card-sub">
          A variant is a colour in a size. This style has
          {form.colorways?.length ? '' : ' no colourways'}
          {!form.colorways?.length && !form.sizes?.length ? ' and' : ''}
          {form.sizes?.length ? '' : ' no sizes ticked'}
          , so there is nothing to send. Add them in BOM and on the style card.
        </p>
      ) : (
        <>
          <div className="sf-bar">
            <span className="result-count">
              {count} of {rows.length} variant{rows.length === 1 ? '' : 's'} picked
            </span>
            <button type="button" className="colf-link" onClick={all}>All</button>
            <button type="button" className="colf-link" onClick={none}>None</button>
            <button type="button" className="colf-link" onClick={sampleOnly}
              title="Pick only the colours shown above the thin black line on
 the Matrix Master card — the rep run — and light their marks">
              Sample
            </button>
            {/* Disabled, and the title says why rather than leaving it to
                read as a button that is broken. */}
            <button type="button" className="btn btn-save sf-go" disabled
              title="Not connected to Salesforce yet — this is the list, not the link">
              <CloudUpload size={16} aria-hidden="true" /> Send to Salesforce
            </button>
          </div>

          <table className="sf-table">
            <thead>
              <tr>
                <th className="sf-tick" aria-label="Send" />
                <th>Colour</th>
                <th>Size</th>
                <th>Variant code</th>
                <th>In Salesforce</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} className={picked(r.code) ? undefined : 'is-left-out'}>
                  <td className="sf-tick">
                    <CheckBox label="" checked={picked(r.code)}
                      onChange={() => toggle(r.code)} />
                  </td>
                  <td>
                    {r.colour}
                    {/* The sample the rep carries. A switch of its own,
                        beside the tick and not a second face of it: whether
                        a variant goes at all and whether it goes as the
                        sample are two questions. */}
                    {r.rep && (
                      <button type="button"
                        className={`sf-rep${asSample(r.code) ? ' is-on' : ''}`}
                        aria-pressed={asSample(r.code)}
                        title={`The sample the rep carries — the band above the
 thin black line on the Matrix Master card. Sent as one, its SKU carries -S on
 the end. Press to ${asSample(r.code)
                          ? 'send it as an ordinary colour instead'
                          : 'send it as the sample'}.`}
                        onClick={() => toggleSample(r.code)}>
                        Rep Sample
                      </button>
                    )}
                  </td>
                  <td>{r.size}</td>
                  {/* The code that would go. Marked as the sample, it
                      carries -S on the end — so what is on the screen is
                      what Salesforce would be told, rather than something
                      a reader has to add in their head. The plain code is
                      still what the row is keyed by. */}
                  <td className="sf-code">
                    {asSample(r.code) ? sampleCode(r.code) : r.code}
                  </td>
                  {/* One answer for every row until there is something to
                      ask: an empty column with a heading over it would read
                      as a fault rather than as "not connected". */}
                  <td className="sf-state">Not sent</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
