import { useEffect, useState } from 'react';
import { ViewButton } from '../components/ui.jsx';
import {
  usd, idr, kg, num, pct, ESTIMATED, fieldLabel, basisText, recipeText, chosenText,
} from '../costing.js';

/**
 * Costing, read only: how this style's landed cost is built, size by size,
 * the way its season's IM MASTER builds it (migration 0039).
 *
 * Nothing is typed here. The inputs are typed in the sections before this
 * one, the rates come from the season's workbook, and a gap the sheet never
 * filled is estimated from the patterns the costed styles follow
 * (estimate_costing.py) — every such figure carries an "est." mark that says
 * where it came from. Excel's own landed figure for the same size sits under
 * the app's, so the two can be held side by side.
 */

const has = (rows, key) => rows.some((r) => r[key] != null && Number(r[key]) !== 0);

function Est({ row, input, children }) {
  const on = (row.estimated || []).includes(input);
  return (
    <>
      {children}
      {on && <sup className="est-mark" title={`Estimated ${ESTIMATED[input] || input}`}>est.</sup>}
    </>
  );
}

export default function CostingSection({ chain }) {
  const rows = chain?.rows || [];
  const variants = [...new Set(rows.map((r) => r.variant))];
  // Open on the finishing a channel sells with, FAF when nobody has said.
  const preferred = rows.find((r) => r.chosen_000 || r.chosen_sy)?.variant || variants[0] || 'FAF';
  const [variant, setVariant] = useState(preferred);
  useEffect(() => { setVariant(preferred); }, [chain?.style?.id, preferred]);

  if (chain === undefined) return <p className="muted">Loading the costing…</p>;
  if (chain === null) return <p className="muted">Save the style to see its costing.</p>;

  const { estimates = [], excel = [], review = [], season = {} } = chain;
  const shown = rows.filter((r) => r.variant === variant);
  const missing = [...new Set(shown.flatMap((r) => r.missing || []))];
  const source = season.rates_source || {};
  const read = source.read_at ? new Date(source.read_at).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric' }) : null;

  if (!rows.length) {
    return (
      <p className="muted">
        No costing yet: the style has no sizes, and nothing like it to
        estimate from. Add its sizes and weights on the Matrix.
      </p>
    );
  }

  const xl = (size) => excel.find((e) => e.size === size && e.variant === variant)
    || excel.find((e) => e.size === size && e.variant == null);

  // [label, cell(row), {input, strong, idr}] — one line of the table
  const line = (label, cell, opts = {}) => ({ label, cell, ...opts });
  const groups = [
    ['Inputs', [
      line('Weight (distribution, kg)', (r) => kg(r.dist_wt), { input: 'pre_wt' }),
      line('Finished weight (kg)', (r) => kg(r.fin_wt), { input: 'fin_wt' }),
      line('Material', (r) => (r.material_name
        ? <span title={`${idr(r.material_price_idr)} IDR / kg`}>{r.material_name}</span> : '—'),
      { input: 'material' }),
      line('Knitting minutes', (r) => num(r.knit_min), { input: 'knit_min' }),
      line('Operation minutes', (r) => num(r.op_min), { input: 'operations' }),
      line('Pcs per box', (r) => num(r.pcs_per_box, 1), { input: 'pcs' }),
      line('Box (cm)', (r) => (r.box_l ? `${num(r.box_l, 1)} × ${num(r.box_d, 1)} × ${num(r.box_h, 1)}` : '—'),
        { input: 'box' }),
    ]],
    ['Cost (IDR)', [
      line('Raw material', (r) => idr(r.raw_idr)),
      line('Knitting', (r) => idr(r.knit_idr)),
      line('Operations', (r) => idr(r.ops_idr)),
      line('Total cost (USD)', (r) => usd(r.total_usd, 4), { strong: true }),
      ...(variant === 'FAH' ? [line('Take-home finishing', (r) => idr(r.takehome_idr), { input: 'takehome' })] : []),
      ...(has(shown, 'embro_idr') ? [line('Embroidery', (r) => idr(r.embro_idr))] : []),
      ...(has(shown, 'vendor_extra_idr') ? [line('Other vendor charges', (r) => idr(r.vendor_extra_idr))] : []),
      line('Vendor price', (r) => idr(r.vendor_idr), { strong: true }),
      line('Admin', (r) => idr(r.admin_idr), { input: 'admin_pct' }),
      line('Labels + tags', (r) => idr(r.labels_idr)),
      line('Box + plastic', (r) => idr(r.extra_idr)),
    ]],
    ['Landed (USD)', [
      line('Receiving', (r) => usd(r.recvsell_usd, 4)),
      ...(has(shown, 'extra_usd') ? [line('Box + plastic', (r) => usd(r.extra_usd, 4))] : []),
      ...(has(shown, 'pack_usd') ? [line('Packaging', (r) => usd(r.pack_usd, 4))] : []),
      line('Duty to USA', (r) => usd(r.duty_usd, 4), { input: 'duty_category' }),
      ...(has(shown, 'customs_usd') ? [line('Customs', (r) => usd(r.customs_usd, 4))] : []),
      line('DHL freight (volumetric)', (r) => usd(r.frt_usd, 4)),
      ...(has(shown, 'outf_usd') ? [line('Outgoing freight', (r) => usd(r.outf_usd, 4))] : []),
      ...(has(shown, 'offset_usd') ? [line('Offset', (r) => usd(r.offset_usd != null ? -r.offset_usd : null, 2))] : []),
      line('Landed', (r) => usd(r.landed_usd), { strong: true }),
      line('Excel landed', (r) => {
        const e = xl(r.size);
        if (!e || e.landed_min == null) return <span className="muted">—</span>;
        const lo = Number(e.landed_min); const hi = Number(e.landed_max);
        const same = r.landed_usd != null && Math.abs(Number(r.landed_usd) - lo) <= 0.01 && hi - lo <= 0.01;
        return (
          <span className={same ? 'xl-same' : 'xl-diff'}
            title={`IM row ${e.first_row}${e.rows > 1 ? ` and ${e.rows - 1} more` : ''}`
              + `${e.causes?.length ? ` — ${e.causes.join('; ')}` : ''}`}>
            {hi - lo > 0.01 ? `${usd(lo)}–${usd(hi)}` : usd(lo)}{same ? ' ✓' : ''}
          </span>
        );
      }),
      line('SY landed, 1 pc', (r) => usd(r.sy1_usd), { strong: true }),
      line('SY landed, 2 pcs', (r) => usd(r.sy2_usd)),
    ]],
  ];

  // Estimates, one line per field: the sizes of a size field together.
  const estLines = [];
  const byField = new Map();
  estimates.forEach((e) => {
    const key = e.field.startsWith('op:') ? 'operations' : e.field;
    if (!byField.has(key)) byField.set(key, []);
    byField.get(key).push(e);
  });
  byField.forEach((list, key) => {
    const first = list[0];
    const value = key === 'operations'
      ? list.map((e) => `${e.field.slice(3)} ${num(e.value)}`).join(', ')
      : list.some((e) => e.size)
        ? list.map((e) => `${e.size} ${num(e.value, 4)}`).join(', ')
        : key === 'material_id'
          ? first.basis?.material || num(first.value, 0)
          : num(first.value, 4);
    estLines.push({ key, label: key === 'operations' ? 'Operations (minutes)' : fieldLabel(key),
      value, why: basisText(first), trust: first.confidence });
  });

  return (
    <div className="costing">
      {chain.preview && (
        <p className="preview-note">
          Preview of the changes not saved yet — the figures are what Save would leave.
        </p>
      )}
      <div className="costing-head">
        <div>
          <div className="costing-recipe">
            <b>{chain.style.season} landed</b> = {recipeText(season.cost_recipe, 'landed') || '—'}
          </div>
          <div className="costing-recipe">
            <b>SY landed</b> = {recipeText(season.cost_recipe, 'sy1') || '—'}
          </div>
          <div className="calc-note" style={{ marginTop: 4 }}>
            Rates from {source.file || 'the season'}{read ? `, read ${read}` : ''} ·
            FX {num(season.fx, 0)} · labour {idr(Number(season.labour_rate_idr_per_hour || 0)
              * Number(season.labour_multiplier || 1))} IDR/h · DHL {usd(season.dhl_usd_per_kg)}/kg ·
            minutes on {season.knit_minutes_basis || 'DEV'}
          </div>
        </div>
        {variants.length > 1 && (
          <div className="seg" role="tablist" aria-label="Finishing">
            {variants.map((v) => {
              const r = rows.find((x) => x.variant === v);
              const said = chosenText(r || {});
              return (
                <ViewButton key={v} role="tab" aria-selected={variant === v}
                  className={`seg-btn${variant === v ? ' on' : ''}`} onClick={() => setVariant(v)}
                  title={v === 'FAH' ? 'Finished at home: no FINISHING operation, the take-home price instead'
                    : 'Finished at the factory: every operation'}>
                  {v}{said ? <span className="seg-note"> · {said.replace(/^sold \w+ /, '')}</span> : null}
                </ViewButton>
              );
            })}
          </div>
        )}
      </div>

      {missing.length > 0 && (
        <p className="costing-missing">
          Cannot cost {shown.filter((r) => r.landed_usd == null).map((r) => r.size).join(', ') || 'every size'} yet:
          {' '}missing {missing.join(', ')}.
        </p>
      )}

      <div className="calc-scroll">
        <table className="calc-table costing-table">
          <thead>
            <tr>
              <th />
              {shown.map((r) => <th key={r.size} className="n">{r.size}</th>)}
            </tr>
          </thead>
          {groups.map(([title, lines]) => (
            <tbody key={title}>
              <tr className="costing-group"><td colSpan={shown.length + 1}>{title}</td></tr>
              {lines.map((l) => (
                <tr key={l.label} className={l.strong ? 'strong' : ''}>
                  <td>{l.label}</td>
                  {shown.map((r) => (
                    <td key={r.size} className="n">
                      {l.input ? <Est row={r} input={l.input}>{l.cell(r)}</Est> : l.cell(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      {estLines.length > 0 && (
        <div className="calc-block">
          <div className="calc-head">
            Estimated <span className="calc-tag">not in the IM — from patterns</span>
          </div>
          <table className="calc-table">
            <thead>
              <tr><th>What</th><th>Value</th><th>From</th><th className="n">Right within 10%</th></tr>
            </thead>
            <tbody>
              {estLines.map((e) => (
                <tr key={e.key}>
                  <td>{e.label}</td>
                  <td>{e.value}</td>
                  <td className="muted">{e.why}</td>
                  <td className="n">{e.trust == null ? '—' : pct(e.trust, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="calc-note">
            An estimate stands in only where the real value is missing. Type the real
            one in its section and it takes over. &ldquo;Right within 10%&rdquo; is how often
            the method lands within 10% when it is tried on styles whose value is known.
          </p>
        </div>
      )}

      {review.length > 0 && (
        <div className="calc-block">
          <div className="calc-head">
            To check <span className="calc-tag">from the IM MASTER</span>
          </div>
          <ul className="costing-review">
            {review.map((i) => (
              <li key={`${i.rule}-${i.raw_value}`} className={`sev-${i.severity}`}>
                <b>{i.title}</b>
                {i.detail?.rows?.length ? (
                  <span className="muted">
                    {' '}— IM row{i.detail.rows.length > 1 ? 's' : ''}
                    {' '}{i.detail.rows.slice(0, 4).map((x) => x.row).join(', ')}
                    {i.detail.row_count > 4 ? ` and ${i.detail.row_count - 4} more` : ''}
                    {i.detail.rows[0]?.raw ? `: ${String(i.detail.rows[0].raw).slice(0, 90)}` : ''}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
