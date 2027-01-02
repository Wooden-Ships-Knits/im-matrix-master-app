import { Combo, NumberInput } from '../components/ui.jsx';
import { offPcs, offRatio, regradePcs, regradeSizes } from '../grading.js';
import { dutyOf } from '../customs.js';
import { knitSummed } from '../ops.js';
import { usd, idr, num, pct, band, BAND_LABEL, marginAt, basisText } from '../costing.js';

/**
 * Costing input: the handful of figures a style's cost is built from, in
 * one card beside the section tiles.
 *
 * Only S/M is typed. The IM MASTER grades every other size off it — weight
 * ×0.92 or ×0.90 / ×1.1 / ×1.21, pieces per box +2 / −2 / −4 — and so does
 * this (grading.js). Knitting minutes, box, admin % and duty are the same for
 * every size (99–100% of the IM's rows), so they are typed once.
 *
 * Nothing here is a second copy. Every box edits the same field of the same
 * form the other sections edit (Yarn, Operations, Packaging, Shipping,
 * Pricing), and the editor's Save keeps it. An empty box shows what the
 * costing uses meanwhile — the estimate, greyed, with where it came from —
 * and "Use" makes that the real value. While the form has unsaved changes
 * the figures under it are a preview: the server runs the save and rolls it
 * back (costing.preview), so they are exactly what Save would leave.
 */

const SIZES = ['X/S', 'S/M', 'M/L', 'X/L'];
const blank = (v) => v === '' || v == null;

function Use({ value, onUse, what }) {
  if (blank(value)) return null;
  return (
    <button type="button" className="ci-use" onClick={onUse}
      title={`Type in the ${what} the costing is using now`}>
      Use
    </button>
  );
}

function Line({ label, hint, children, note }) {
  return (
    <div className="ci-line">
      <div className="ci-label">
        {label}
        {hint && <span className="ci-hint">{hint}</span>}
      </div>
      <div className="ci-box">{children}</div>
      {note && <div className="ci-note">{note}</div>}
    </div>
  );
}

/** "est. · same style: S27 … · right within 10%: 92%" — what an empty box is standing on. */
function EstNote({ e }) {
  if (!e) return null;
  return (
    <span className="ci-est" title={basisText(e)}>
      <span className="est-mark">est.</span> {basisText(e)}
      {e.confidence != null ? ` · ${pct(e.confidence, 0)} right within 10%` : ''}
    </span>
  );
}

export default function CostingInput({ form, update, meta, chain, live, dirty, onSection }) {
  if (chain === undefined) return <p className="muted" style={{ margin: 0 }}>Loading the costing…</p>;
  if (chain === null) {
    return <p className="muted" style={{ margin: 0 }}>Save the style first; its costing starts then.</p>;
  }

  const rows = chain.rows || [];
  const estimates = chain.estimates || [];
  const season = chain.season || {};
  const est = (field, size = null) => estimates.find((e) => e.field === field
    && (size ? e.size === size : !e.size));
  // X/S is S/M x 0.90 or x 0.92, per style. Once the style has weights its
  // own factor holds; before that, the one its estimate graded with (the same
  // product's, or what its yarn uses that half of the year), unless one is
  // picked here first. The default 0.92 alone says nothing: it is wrong for
  // COTTON and CHUNKY COTTON in Spring.
  const preOf = (z) => (rows.find((r) => r.size === z && r.variant === 'FAF') || rows.find((r) => r.size === z))?.pre_wt;
  const estFactor = preOf('X/S') && preOf('S/M')
    ? [0.9, 0.92].find((f) => Math.abs(preOf('X/S') / preOf('S/M') - f) < 0.003) ?? null : null;
  const hasWeights = form.sizes.some((x) => !blank(x.pre_wt_kg) || !blank(x.weight_kg));
  const factorFromEst = !hasWeights && !form.xs_factor_picked && estFactor != null;
  const factor = factorFromEst ? estFactor : Number(form.xs_weight_factor) || 0.92;
  const basis = chain.style?.knit_minutes_basis || season.knit_minutes_basis || 'DEV';
  const knitKey = basis === 'PROD' ? 'knit_minutes_prod' : 'knit_minutes_dev';
  // The sum of the panels under Operations, once one is entered.
  const knitSum = knitKey === 'knit_minutes_dev' && knitSummed(form);
  // Typed here, it is also what an emptied panel gives back (ops.js).
  const setKnit = (v) => update({ [knitKey]: v,
    ...(knitKey === 'knit_minutes_dev' ? { knit_minutes_typed: v } : {}) });

  // A style with no sizes yet gets the sizes its costing already shows
  // (from the estimate), or the usual four, the moment S/M is typed.
  const seeded = () => {
    let sizes = form.sizes;
    if (!sizes.length) {
      const shown = [...new Set(rows.map((r) => r.size))].filter((z) => SIZES.includes(z));
      sizes = (shown.length ? shown : SIZES)
        .map((size) => ({ size, weight_kg: '', pcs_per_box: '', pre_wt_kg: '' }));
    }
    if (!sizes.some((x) => x.size === 'S/M')) {
      sizes = [...sizes, { size: 'S/M', weight_kg: '', pcs_per_box: '', pre_wt_kg: '' }]
        .sort((a, b) => SIZES.indexOf(a.size) - SIZES.indexOf(b.size));
    }
    return sizes;
  };
  const sm = form.sizes.find((x) => x.size === 'S/M') || {};
  const other = (key, d) => form.sizes.filter((x) => x.size !== 'S/M' && !blank(x[key]))
    .map((x) => `${x.size} ${num(x[key], d)}`).join(' · ');

  // ---- weight (pre-component: what the yarn is costed on)
  const smWeight = sm.pre_wt_kg;
  const setWeight = (v) => update({ sizes: regradeSizes(seeded(), v, factor, 'pre_wt_kg'),
    xs_weight_factor: factor });
  const weightEst = est('pre_component_wt_kg', 'S/M');
  const weightHint = blank(smWeight) ? (weightEst?.value ?? (blank(sm.weight_kg) ? null : sm.weight_kg)) : null;
  const setFactor = (f) => {
    let sizes = form.sizes;
    if (!blank(sm.pre_wt_kg)) sizes = regradeSizes(sizes, sm.pre_wt_kg, f, 'pre_wt_kg');
    if (!blank(sm.weight_kg)) sizes = regradeSizes(sizes, sm.weight_kg, f, 'weight_kg');
    update({ xs_weight_factor: f, xs_factor_picked: true, sizes });
  };

  // ---- pieces per box
  const smPcs = sm.pcs_per_box;
  const setPcs = (v) => update({ sizes: regradePcs(seeded(), v) });
  const pcsEst = est('pcs_per_box', 'S/M');

  // ---- box
  const boxKeys = [['box_length_cm', 'L'], ['box_depth_cm', 'D'], ['box_height_cm', 'H']];
  const boxEst = boxKeys.map(([k]) => est(k));
  const boxBlank = boxKeys.every(([k]) => blank(form[k]));

  // ---- operations: summarised; edited on the Operations screen
  const ref = rows.find((r) => r.size === 'M/L' && r.variant === 'FAF')
    || rows.find((r) => r.variant === 'FAF') || rows[0] || {};
  const opsEstimated = (ref.estimated || []).includes('operations');
  const opsEst = estimates.filter((e) => e.field.startsWith('op:'));
  const opsChanged = (form.operations || []).filter((o) => !blank(o.minutes)
    && (o.applies_by_default ? Number(o.minutes) !== Number(o.default_minutes) : Number(o.minutes) > 0))
    .map((o) => `${o.applies_by_default ? '' : '+'}${o.code} ${num(o.minutes)}`);
  const useOps = () => {
    const m = Object.fromEntries(opsEst.map((e) => [e.field.slice(3), Number(e.value)]));
    update({
      operations: (form.operations || []).map((o) => ({
        ...o, minutes: o.code in m ? m[o.code] : (o.applies_by_default ? 0 : ''),
      })),
    });
  };

  // ---- the rest: one figure per style
  const material = est('material_id');
  const knit = est('knit_minutes');
  const admin = est('admin_pct');
  const takehome = est('finishing_home_price_idr');
  const duty = est('duty_category');
  const dutyCode = dutyOf(form);
  const soldFah = rows.some((r) => r.variant === 'FAH');

  // ---- what it comes to, at M/L, on the finishing each channel sells
  const at = (key) => rows.find((r) => r.size === 'M/L' && r[key] === true)
    || rows.find((r) => r.size === 'M/L' && r.variant === 'FAF') || rows.find((r) => r.size === 'M/L');
  const r000 = at('chosen_000');
  const rSy = at('chosen_sy');
  // A price not typed yet is the estimate the costing already uses.
  const whls = blank(form.wholesale_price) ? r000?.whls : form.wholesale_price;
  const retail = blank(form.retail_price) ? rSy?.retail : form.retail_price;
  const whlsEst = blank(form.wholesale_price) && whls != null;
  const retailEst = blank(form.retail_price) && retail != null;
  const mW = form.sell_000 ? marginAt(r000?.landed_usd, whls) : null;
  const mR = form.sell_sy ? marginAt(rSy?.sy1_usd, retail) : null;
  const tone = (m, lo, hi) => (band(m, lo, hi) ? ` m-${band(m, lo, hi)}` : '');
  const missing = [...new Set(rows.filter((r) => r.size === 'M/L').flatMap((r) => r.missing || []))];

  return (
    <div className="ci">
      <div className="ci-head">
        <h2 className="card-title">Costing input</h2>
        <span className={`ci-state${live ? ' live' : ''}`}>
          {live ? 'Preview — not saved' : dirty ? 'Working…' : 'Saved'}
        </span>
      </div>
      <p className="ci-intro">
        Type S/M only — the other sizes follow, as the IM grades them. An empty
        box is costed on the estimate under it.
      </p>

      <Line label="Weight S/M" hint="kg, pre-component"
        note={blank(smWeight) ? (weightEst ? <EstNote e={weightEst} />
          : !blank(sm.weight_kg) ? <span className="ci-est">the finished weight on the Matrix is {num(sm.weight_kg, 4)}</span> : null)
          : (
            <span className={offRatio(form.sizes, factor, 'pre_wt_kg') ? 'ci-warn' : ''}>
              {other('pre_wt_kg', 4) || '—'}
              {offRatio(form.sizes, factor, 'pre_wt_kg') ? ' · not on the ratios (typed by hand)' : ''}
            </span>
          )}>
        <NumberInput value={smWeight ?? ''} min="0" placeholder={weightHint != null ? num(weightHint, 4) : 'e.g. 0.366'}
          onChange={setWeight} />
        <select className={`input ci-factor${factorFromEst ? ' est' : ''}`} value={factor === 0.92 ? '0.92' : '0.9'}
          onChange={(e) => setFactor(Number(e.target.value))}
          title={`X/S as a share of S/M${factorFromEst ? ', as the estimate grades it' : ''}. On the IM, Fall styles mostly use 0.92; in Spring, COTTON and CHUNKY COTTON mostly 0.90, other yarns 0.92.`}>
          <option value="0.9">X/S ×0.90</option>
          <option value="0.92">X/S ×0.92</option>
        </select>
        {blank(smWeight) && <Use value={weightHint} onUse={() => setWeight(weightHint)} what="weight" />}
      </Line>

      <Line label="Material" hint={ref.material_price_idr != null ? `${idr(ref.material_price_idr)} IDR / kg` : 'yarn price'}
        note={blank(form.material) ? <EstNote e={material} /> : null}>
        <Combo value={form.material} onChange={(v) => update({ material: v })}
          options={meta?.materials || []} placeholder={material?.basis?.material || 'e.g. COTTON ACRYLIC'} />
        {blank(form.material) && (
          <Use value={material?.basis?.material} what="material"
            onUse={() => update({ material: material.basis.material })} />
        )}
      </Line>

      <Line label="Knitting minutes" hint={basis === 'PROD' ? 'PROD line, this season' : 'DEV'}
        note={blank(form[knitKey]) ? <EstNote e={knit} /> : null}>
        {knitSum ? (
          <>
            <input className="input" readOnly tabIndex={-1} value={form[knitKey] ?? ''}
              aria-label="Knitting minutes" title="Worked out from the panels, not typed" />
            <button type="button" className="ci-link" onClick={() => onSection('operations')}>Change</button>
          </>
        ) : (
          <NumberInput value={form[knitKey] ?? ''} min="0" placeholder={knit ? num(knit.value) : 'e.g. 72.25'}
            onChange={setKnit} />
        )}
        {blank(form[knitKey]) && <Use value={knit?.value} what="minutes" onUse={() => setKnit(knit.value)} />}
      </Line>

      <Line label="Operations" hint="minutes"
        note={opsEstimated ? <EstNote e={opsEst[0]} /> : null}>
        <div className="ci-ops" title={opsEstimated
          ? opsEst.map((e) => `${e.field.slice(3)} ${num(e.value)}`).join(', ') : opsChanged.join(', ') || undefined}>
          <b>{num(ref.op_min)}</b>
          <span className="muted">
            {opsEstimated
              ? ` — ${opsEst.map((e) => `${e.field.slice(3)} ${num(e.value)}`).join(' · ')}`
              : opsChanged.length ? ` — standard, with ${opsChanged.join(' · ')}` : ' — the standard set'}
          </span>
        </div>
        {opsEstimated && opsEst.length > 0 && <Use value={opsEst.length} onUse={useOps} what="operations" />}
        <button type="button" className="ci-link" onClick={() => onSection('operations')}>Change</button>
      </Line>

      <Line label="Pcs / box S/M" hint="other sizes +2 / −2 / −4"
        note={blank(smPcs) ? <EstNote e={pcsEst} />
          : <span className={offPcs(form.sizes) ? 'ci-warn' : ''}>
              {other('pcs_per_box', 0) || '—'}{offPcs(form.sizes) ? ' · packed by hand, not on the steps' : ''}
            </span>}>
        <NumberInput value={smPcs ?? ''} min="1" placeholder={pcsEst ? num(pcsEst.value, 0) : 'e.g. 23'}
          onChange={setPcs} />
        {blank(smPcs) && <Use value={pcsEst?.value} what="pieces per box" onUse={() => setPcs(pcsEst.value)} />}
      </Line>

      <Line label="Box" hint="cm, L × D × H" note={boxBlank ? <EstNote e={boxEst[0]} /> : null}>
        <div className="ci-box3">
          {/* Read, not typed: a style is given its box when it is made
              (fixed.js, BOX). */}
          {boxKeys.map(([k, l], i) => (
            <input key={k} className="input" readOnly tabIndex={-1} value={form[k] ?? ''}
              aria-label={`Box ${l}`} title="The box is set automatically and is not typed in"
              placeholder={boxEst[i] ? num(boxEst[i].value, 1) : l} />
          ))}
        </div>
      </Line>

      <Line label="Admin %" hint="× the season's admin base" note={blank(form.admin_pct) ? <EstNote e={admin} /> : null}>
        <NumberInput value={form.admin_pct ?? ''} min="0" placeholder={admin ? num(admin.value) : 'e.g. 1.45'}
          onChange={(v) => update({ admin_pct: v })} />
        {blank(form.admin_pct) && <Use value={admin?.value} what="admin %" onUse={() => update({ admin_pct: admin.value })} />}
      </Line>

      {soldFah && (
        <Line label="Take-home" hint="IDR per piece, finished at home (FAH)"
          note={blank(form.finishing_home_price_idr) ? <EstNote e={takehome} /> : null}>
          <NumberInput value={form.finishing_home_price_idr ?? ''} min="0"
            placeholder={takehome ? idr(takehome.value) : 'e.g. 6000'}
            onChange={(v) => update({ finishing_home_price_idr: v })} />
          {blank(form.finishing_home_price_idr) && (
            <Use value={takehome?.value} what="take-home price"
              onUse={() => update({ finishing_home_price_idr: takehome.value })} />
          )}
        </Line>
      )}

      {/* Read, not typed: it follows the content code or the yarn
          (customs.js), so using the material above settles it too. */}
      <Line label="Duty" hint="category, from the content or the yarn"
        note={dutyCode ? null : <EstNote e={duty} />}>
        <div className="ci-ops"><b>{dutyCode || (duty ? num(duty.value, 0) : '—')}</b></div>
      </Line>

      <div className="ci-result">
        {missing.length > 0 && <p className="costing-missing" style={{ margin: '0 0 8px' }}>Cannot cost M/L yet: missing {missing.join(', ')}.</p>}
        <div className="ci-figs">
          <div>
            <span className="ci-k">Landed M/L{r000 ? ` · ${r000.variant}` : ''}</span>
            <b>{usd(r000?.landed_usd)}</b>
            {form.sell_000 && (
              <span className={`ci-m${tone(mW, season.min_whls_margin, season.max_whls_margin)}`}
                title={band(mW, season.min_whls_margin, season.max_whls_margin)
                  ? BAND_LABEL[band(mW, season.min_whls_margin, season.max_whls_margin)] : undefined}>
                {whls == null ? 'no WHLS price yet'
                  : <>WHLS {usd(whls)}{whlsEst && <sup className="est-mark">est.</sup>} → {pct(mW)}</>}
              </span>
            )}
          </div>
          <div>
            <span className="ci-k">SY landed M/L{rSy ? ` · ${rSy.variant}` : ''}</span>
            <b>{usd(rSy?.sy1_usd)}</b>
            {form.sell_sy && (
              <span className={`ci-m${tone(mR, season.min_retail_margin, season.max_retail_margin)}`}
                title={band(mR, season.min_retail_margin, season.max_retail_margin)
                  ? BAND_LABEL[band(mR, season.min_retail_margin, season.max_retail_margin)] : undefined}>
                {retail == null ? 'no retail price yet'
                  : <>retail {usd(retail, 0)}{retailEst && <sup className="est-mark">est.</sup>} → {pct(mR)}</>}
              </span>
            )}
          </div>
        </div>
        <p className="ci-foot">
          {season.target_whls_margin != null
            ? `Targets: WHLS ${pct(season.target_whls_margin)}, retail ${pct(season.target_retail_margin)}. ` : ''}
          {live ? 'Save to keep it.' : ''}
        </p>
      </div>
    </div>
  );
}
