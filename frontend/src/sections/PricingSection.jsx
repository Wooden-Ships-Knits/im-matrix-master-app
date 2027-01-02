import { ask, Field, PriceInput } from '../components/ui.jsx';
import { usd, pct, band, BAND_LABEL, marginAt } from '../costing.js';

/**
 * Selling prices, and the margin each one gives.
 *
 * Pricing is the last step: the cost is built in the sections before it
 * (Matrix, BOM, Yarn, Operations, Packaging, Shipping) and shown in Costing.
 * Here the prices are typed, and beside them the margin they give against
 * the landed cost, held up against the band the season's IM MASTER headers
 * state ("48% (46.5% - 53%)"). The margins move as a price is typed — the
 * landed cost is the saved one, so change an input elsewhere, save, and
 * the cost here follows.
 */
export default function PricingSection({ form, update, chain }) {
  const field = (k) => (v) => update({ [k]: v });

  // Each price belongs to a channel: the wholesale line price to 000, retail
  // and sale to SY. A style that is not sold on a channel has no price there,
  // so those boxes lock. Locked rather than hidden or cleared — the figures
  // are real, and they come straight back if the style goes on sale there
  // again.
  const sellsWholesale = !!form.sell_000;
  const sellsSy = !!form.sell_sy;
  const syHint = 'Not sold on SY — tick it to set this price';

  const rows = chain?.rows || [];
  const season = chain?.season || {};
  const ref = (v) => rows.find((r) => r.variant === v && r.size === 'M/L')
    || rows.find((r) => r.variant === v);
  // The finishing each channel's margin is decided by; both when not said.
  const variants = [...new Set(rows.map((r) => r.variant))];
  const decides = (r, ch) => (ch === '000' ? r.chosen_000 : r.chosen_sy) !== false;
  const targets = (lo, t, hi) => (t == null ? 'no target in the sheet'
    : `${pct(t, 1)}${lo != null || hi != null ? ` (${pct(lo, 1)} – ${pct(hi, 1)})` : ''}`);
  const tone = (m, lo, hi) => {
    const b = band(m, lo, hi);
    return b ? ` m-${b}` : '';
  };

  // Suggestions at M/L, each on the finishing its channel sells with.
  const onChannel = (key) => ref(rows.find((r) => r[key] === true)?.variant
    || (variants.includes('FAF') ? 'FAF' : variants[0])) || {};
  const ml000 = onChannel('chosen_000');
  const mlSy = onChannel('chosen_sy');
  const suggestions = rows.length > 0 && (ml000.landed_usd != null || mlSy.sy1_usd != null);
  const greyed = rows.some((r) => !decides(r, '000') && !decides(r, 'SY'));

  return (
    <>
      <div className="form-grid">
        {/* Yellow means it is your turn — see `ask` in
            components/ui.jsx. Asked only where the style sells: a price
            for a channel the garment does not go to is not missing, and
            the box is shut anyway, which keeps its grey. */}
        <Field label="Wholesale (WHLS)"
          hint={sellsWholesale
            ? 'The 000 margin is landed cost against this'
            : 'Not sold on 000 — tick it to set a wholesale price'}
          wanted={sellsWholesale && ask(form.wholesale_price,
            'This style sells on 000, and the 000 margin is landed cost'
            + ' against this price')}>
          <PriceInput value={form.wholesale_price} disabled={!sellsWholesale}
            onChange={field('wholesale_price')} />
        </Field>
        <Field label="Retail"
          hint={sellsSy ? 'The SY margin is SY landed cost against this' : syHint}
          wanted={sellsSy && ask(form.retail_price,
            'This style sells on SY, and the SY margin is SY landed cost'
            + ' against this price')}>
          <PriceInput value={form.retail_price} disabled={!sellsSy}
            onChange={field('retail_price')} />
        </Field>
        {/* Not asked. A garment with no sale price is one that is not on
            sale, which is an answer rather than a gap. */}
        <Field label="Sale Price" hint={sellsSy ? undefined : syHint}>
          <PriceInput value={form.sy_sale_price} disabled={!sellsSy}
            onChange={field('sy_sale_price')} />
        </Field>
        <Field label="Sample price"
          wanted={ask(form.sample_price, 'What a sample of this garment'
            + ' costs — the rep run is priced off it')}>
          <PriceInput value={form.sample_price} onChange={field('sample_price')} />
        </Field>
      </div>

      <div className="calc-block">
        <div className="calc-head">
          Margin <span className="calc-tag">against the {chain?.style?.season || 'season'} band</span>
        </div>

        {chain === undefined ? (
          <p className="muted" style={{ margin: 0 }}>Loading…</p>
        ) : rows.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Save the style to see its margin. A style with no sizes and nothing
            like it to estimate from has no cost yet.
          </p>
        ) : (
          <>
            {chain?.preview && (
              <p className="preview-note">
                Preview of the changes not saved yet — the landed costs are what Save would leave.
              </p>
            )}
            <p className="calc-note" style={{ marginTop: 0, marginBottom: 10 }}>
              WHLS target {targets(season.min_whls_margin, season.target_whls_margin, season.max_whls_margin)}
              {' · '}retail target {targets(season.min_retail_margin, season.target_retail_margin,
                season.max_retail_margin)}
              {season.retail_markup ? ` · retail = WHLS × ${Number(season.retail_markup)}` : ''}
            </p>
            <div className="calc-scroll">
              <table className="calc-table">
                <thead>
                  <tr>
                    <th>Size</th>
                    <th>Finishing</th>
                    <th className="n">Landed</th>
                    <th className="n">WHLS margin</th>
                    <th className="n">SY landed</th>
                    <th className="n">Retail margin</th>
                    <th className="n">2 pcs</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const mw = sellsWholesale ? marginAt(r.landed_usd, form.wholesale_price) : null;
                    const m1 = sellsSy ? marginAt(r.sy1_usd, form.retail_price) : null;
                    const m2 = sellsSy ? marginAt(r.sy2_usd, form.retail_price) : null;
                    const est = (r.estimated || []).filter((e) => e !== 'whls' && e !== 'retail');
                    return (
                      <tr key={`${r.variant}-${r.size}`}
                        className={decides(r, '000') || decides(r, 'SY') ? '' : 'dim'}>
                        <td>{r.size}</td>
                        <td>
                          {r.variant}
                          {r.chosen_000 && <span className="chan-tag">000</span>}
                          {r.chosen_sy && <span className="chan-tag">SY</span>}
                        </td>
                        <td className="n">
                          {usd(r.landed_usd)}
                          {est.length > 0 && <sup className="est-mark" title={`Uses estimated ${est.join(', ')}`}>est.</sup>}
                        </td>
                        <td className={`n${decides(r, '000')
                          ? tone(mw, season.min_whls_margin, season.max_whls_margin) : ''}`}
                          title={band(mw, season.min_whls_margin, season.max_whls_margin)
                            ? BAND_LABEL[band(mw, season.min_whls_margin, season.max_whls_margin)] : undefined}>
                          {pct(mw)}
                        </td>
                        <td className="n">{usd(r.sy1_usd)}</td>
                        <td className={`n${decides(r, 'SY')
                          ? tone(m1, season.min_retail_margin, season.max_retail_margin) : ''}`}
                          title={band(m1, season.min_retail_margin, season.max_retail_margin)
                            ? BAND_LABEL[band(m1, season.min_retail_margin, season.max_retail_margin)] : undefined}>
                          {pct(m1)}
                        </td>
                        <td className="n muted">{pct(m2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {suggestions && (
              <p className="calc-note">
                At M/L: the WHLS target needs {usd(ml000.whls_at_target)} ({ml000.variant})
                {ml000.retail_at_markup != null && season.retail_markup
                  ? `; retail at the sheet's ×${Number(season.retail_markup)} markup would be `
                    + `${usd(ml000.retail_at_markup, 0)}` : ''}
                {mlSy.retail_at_target != null
                  ? `; the retail target needs ${usd(mlSy.retail_at_target, 0)} (${mlSy.variant})` : ''}.
                {greyed ? ' Greyed rows are a finishing no channel sells this style with.' : ''}
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
