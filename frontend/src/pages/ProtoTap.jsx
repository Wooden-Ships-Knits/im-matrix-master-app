import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Plus, Timer, X } from 'lucide-react';
import { TIME_RECORDING } from '../boards.js';
import { api } from '../api.js';
import { readSeason, seasonName, useSeason, writeSeason } from '../season.js';
import { canEditProto, readSession } from '../session.js';
import {
  baseBodies, blankForm, blankYarn, changes, missing, problems, tapMachine, toForm,
} from '../prototap.js';
import { YARN_CODE, YARN_LABEL } from '../yarn.js';
import Wordmark from '../components/Wordmark.jsx';
import { useLeaveGuard } from '../leaveGuard.js';
import BandRight from '../components/BandRight.jsx';
import SimilarBoxes from '../sections/SimilarBoxes.jsx';
import SuggestSimilar from '../sections/SuggestSimilar.jsx';
import {
  CheckBox, Combo, ConfirmDialog, Field, NumberInput, useToast,
} from '../components/ui.jsx';

/**
 * ProtoTap: a new sweater, entered while it is still being developed.
 *
 * From the 20 Dec 2026 meeting and Paola's reviews of 18 and 19 Dec
 * (backend/app/prototap.py says which field is from which). Input saves the prototype as a style, so it is on the
 * Matrix and in the IM Sheet from then on, its temporary name in yellow
 * until it has a final one. It can be opened again and added to for as
 * long as it is not Final.
 *
 * No minutes are typed here (24 Dec): a prototype is not a time test. They
 * are typed in the style editor: the steps under Operations, the knitting
 * with the costing. The server still takes `knit` and `operations`, and a
 * save from this screen never touches them.
 *
 * No time and no weight either, since 30 Dec 2026 ("remove this. we dont
 * need this"): the card that showed what the tablet recorded came on 28 Dec.
 * The tablet still sends both, and Pieces per Box in the style editor has
 * the weight. The server still takes a finished weight and a Panel + BS, and
 * a save from here never touches one already stored. A yarn is not weighed before
 * and after either (off on 26 Dec): its share is typed in the BOM, and one
 * already there stays with its yarn.
 *
 * The similar styles are asked again since 29 Dec 2026, several of them now:
 * a repeat, a neckline variant, a swapped base body. They stay yellow until
 * a checking account approves them in the style editor, under Index Matrix.
 * Suggest, beside them, finds the closest past styles from what is on the
 * form (30 Dec 2026); picking one is never asked for.
 *
 * One screen, no scrolling (26 Dec 2026: "so everything is compacted in one
 * screen. it doesnt have to be in row like this"), with Final and Input in the
 * bar at the top. Filled in down the left and then down the right, in the
 * order given on 29 Dec 2026: name, grassy/cotton/mercer, collection, test
 * color, BOM; then gauge and body. The yarn and the gauge come
 * before the base body because they decide which are offered. The season
 * comes already answered, so it sits by the name; the collections offered
 * depend on it. The BOM is last on the left, the only card that grows.
 *
 * A collection the season does not have yet is named here too, with the +
 * beside the box or by typing it (31 Dec 2026). Nothing is made until Input:
 * the server adds it with the style, so none is left standing empty.
 *
 * The screen shows names and values and explains nothing ("clean and
 * simple interfaces without clutter"). Keep the explanations here.
 */

const NOT_YOURS = 'Only the data entry, checker and superadmin accounts fill in ProtoTap';

function Band() {
  return (
    <header className="band mx-bar">
      <div className="band-row">
        <Wordmark />
        <div className="mx-sheets">
          <span className="card-title tab on">ProtoTap</span>
        </div>
        <BandRight />
      </div>
    </header>
  );
}

/* ------------------------------- the list ------------------------------- */

function ProtoTapList() {
  const navigate = useNavigate();
  const season = useSeason();
  const [seasons, setSeasons] = useState([]);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const mayAdd = canEditProto(readSession());

  useEffect(() => {
    api.meta().then((m) => setSeasons(m.seasons.map((s) => s.code))).catch(() => {});
  }, []);
  useEffect(() => {
    let gone = false;
    setRows(null); setError('');
    api.prototypes(season)
      .then((r) => { if (!gone) setRows(r); })
      .catch((e) => { if (!gone) setError(e.message || 'Could not load ProtoTap'); });
    return () => { gone = true; };
  }, [season]);

  return (
    <main className="page">
      <section className="card card-pad pt-bar">
        <select className="input pt-season" value={season} aria-label="Season"
          onChange={(e) => writeSeason(e.target.value)}>
          <option value="">Every season</option>
          {seasons.map((c) => <option key={c} value={c}>{seasonName(c)}</option>)}
        </select>
        <button type="button" className="btn btn-save pt-new" disabled={!mayAdd}
          title={mayAdd ? undefined : NOT_YOURS}
          onClick={() => navigate('/prototap/new')}>
          <Plus size={18} aria-hidden="true" /> New ProtoTap
        </button>
      </section>
      {error && <section className="card card-pad"><p className="costing-missing">{error}</p></section>}
      {!error && !rows && <p className="muted">Loading…</p>}
      {rows?.length === 0 && (
        <section className="card card-pad"><p className="muted">No ProtoTap yet</p></section>
      )}
      {rows?.length > 0 && (
        <ul className="card pt-list">
          {rows.map((r) => (
            <li key={r.id}>
              <Link to={`/prototap/${r.id}`} className="pt-row">
                <span className="pt-row-name">
                  <span className={r.name_temporary ? 'is-temporary-name' : undefined}>{r.name}</span>
                </span>
                <span className="pt-row-meta">{r.season} · {r.collection}</span>
                {r.final && <span className="pt-final-tag">Final</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

/* ------------------------------- the form ------------------------------- */

function YarnLine({ y, i, yarns, maxPly, bad, onChange, onRemove }) {
  const set = (k) => (v) => onChange({ ...y, [k]: v });
  const cls = (k) => (bad.has(`yarn.${i}.${k}`) ? 'is-refused' : '');
  return (
    <div className="pt-yarn">
      <Field label="Yarn" className={cls('yarn')}>
        <Combo value={y.yarn} options={yarns} title={`Yarn ${i + 1}`}
          onChange={(v) => set('yarn')(v.toUpperCase())} />
      </Field>
      <Field label="Ply">
        <select className="input" value={y.ply} aria-label={`Ply of yarn ${i + 1}`}
          onChange={(e) => set('ply')(e.target.value)}>
          <option value="" />
          {/* A ply typed on another screen that is not on this list. */}
          {y.ply !== '' && !(Number.isInteger(Number(y.ply)) && y.ply >= 1 && y.ply <= maxPly)
            && <option value={y.ply}>{y.ply}</option>}
          {Array.from({ length: maxPly }, (_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}
        </select>
      </Field>
      <button type="button" className="icon-btn pt-remove" onClick={onRemove}
        aria-label={`Remove yarn ${i + 1}`} title="Remove">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

function ProtoTapForm({ id }) {
  const navigate = useNavigate();
  const toast = useToast();
  const mayAdd = canEditProto(readSession());
  const [meta, setMeta] = useState(null);
  const [opts, setOpts] = useState(null);
  const [bodies, setBodies] = useState([]);           // the season's, of any yarn and gauge
  const [saved, setSaved] = useState(null);           // the prototype as stored
  const [base, setBase] = useState(() => blankForm(id ? '' : readSeason()));
  const [form, setForm] = useState(base);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(null);
  // While a new collection is being named: the one to go back to. Else null.
  const [collectionWas, setCollectionWas] = useState(null);

  const take = (p) => {
    const f = toForm(p.form);
    setSaved(p); setBase(f); setForm(f);
  };

  useEffect(() => {
    let gone = false;
    Promise.all([api.meta(), api.prototapOptions(), id ? api.prototype(id) : null])
      .then(([m, o, p]) => {
        if (gone) return;
        setMeta(m); setOpts(o);
        if (p) take(p);
        else if (!m.seasons.some((s) => s.code === base.season)) {
          // The season remembered here is not one the IM has.
          setBase(blankForm()); setForm((f) => ({ ...f, season: '' }));
        }
      })
      .catch((e) => { if (!gone) setError(e.message || 'Could not load this ProtoTap'); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    let gone = false;
    setBodies([]);
    if (form.season) {
      // Without the list a base body can still be typed.
      api.baseBodiesFor(form.season).then((r) => { if (!gone) setBodies(r); }).catch(() => {});
    }
    return () => { gone = true; };
  }, [form.season]);

  // A new prototype's season is an answer already given on the front door,
  // so it does not count as something typed here.
  const changed = useMemo(() => changes(form, base), [form, base]);
  const dirty = Object.keys(changed).length > 0;
  const leave = useLeaveGuard(dirty, setLeaving);
  const go = (to) => { if (dirty) setLeaving(to); else navigate(to); };

  if (error || !opts || !meta) {
    return (
      <main className="page">
        {error
          ? <section className="card card-pad"><p className="costing-missing">{error}</p></section>
          : <p className="muted">Loading…</p>}
      </main>
    );
  }

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setYarn = (i, y) => setForm((f) => ({ ...f, yarns: f.yarns.map((x, n) => (n === i ? y : x)) }));

  const open = mayAdd && !saved?.final && !saved?.locked;
  const lacking = missing(form);
  const bad = problems(form);
  const need = (k) => (open && lacking.has(k) ? 'is-refused' : '');
  // A prototype is always S/M, so the size is not asked and not shown.
  const figure = (key, label, unit) => (
    <Field label={`${label} (${unit})`}>
      <NumberInput min="0" value={form[key]} aria-label={`${label}, ${unit}`}
        className={bad.has(key) ? 'is-refused' : ''} onChange={(v) => set({ [key]: v })} />
    </Field>
  );
  const collections = meta.collections_by_season?.[form.season] || [];
  const naming = collectionWas !== null;
  // Grassy, cotton, mercer, poodle. A code typed on another screen that is
  // none of the four, a blend, has a button of its own rather than none lit.
  const kinds = Object.entries(YARN_CODE).map(([k, code]) => [code, YARN_LABEL[k]]);
  if (base.yarn_type && !kinds.some(([code]) => code === base.yarn_type)) {
    kinds.push([base.yarn_type, base.yarn_type]);
  }
  const ready = open && !busy && lacking.size === 0 && bad.size === 0 && (dirty || !id);

  const input = async () => {
    setBusy(true);
    try {
      if (id) {
        take(await api.saveProto(id, changed));
        setCollectionWas(null);
        toast('Input into the IM', 'success');
      } else {
        const made = await api.createProto({ ...changed, season: form.season });
        toast(`${made.name} is in the IM`, 'success');
        navigate(`/prototap/${made.id}`, { replace: true });
      }
    } catch (e) {
      toast(e.message || 'That did not save', 'error');
    } finally {
      setBusy(false);
    }
  };

  const setFinal = async (final) => {
    setBusy(true);
    try {
      take(await api.finalProto(id, final));
    } catch (e) {
      toast(e.message || 'That did not save', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page pt-page pt-entry">
      <section className="card card-pad pt-bar">
        <button type="button" className="btn-ghost pt-back" onClick={() => go('/prototap')}>
          <ArrowLeft size={18} aria-hidden="true" /> ProtoTap list
        </button>
        <h1 className="pt-title">
          {saved
            ? <span className={saved.name_temporary ? 'is-temporary-name' : undefined}>{saved.name}</span>
            : 'New ProtoTap'}
        </h1>
        {id && (
          <button type="button" className="btn-ghost" onClick={() => go(`/edit/${id}`)}>Open style</button>
        )}
        {/* The minutes are timed in the Time Test app (25 Dec 2026). Called
            Time Recording here: a first sample is recorded, not tested. A new
            tab, so nothing typed here is left behind; no data passes. */}
        <a className="btn-ghost pt-timetest" href={TIME_RECORDING} target="_blank" rel="noopener noreferrer">
          <Timer size={16} aria-hidden="true" /> Time Recording
          <ExternalLink size={13} aria-hidden="true" />
        </a>
        <div className="pt-actions">
          {id && (
            <CheckBox label="Final" checked={!!saved.final} onChange={setFinal}
              title={dirty ? 'Input first' : undefined}
              disabled={!mayAdd || busy || dirty || saved.locked} />
          )}
          <button type="button" className="btn btn-save" disabled={!ready}
            title={mayAdd ? undefined : NOT_YOURS} onClick={input}>
            {busy ? 'Saving…' : 'Input'}
          </button>
        </div>
      </section>

      <fieldset className="pt-form" disabled={!open || busy}>
        <div className="pt-col">
        <section className="card card-pad">
          <h2 className="card-title">ProtoTap</h2>
          <div className="pt-grid is-what">
            <Field label="Temporary name" className={need('temporary_name')}>
              <input className="input" value={form.temporary_name} autoFocus={!id}
                aria-label="Temporary name"
                onChange={(e) => set({ temporary_name: e.target.value.toUpperCase() })} />
            </Field>
            {id && (
              <Field label="Final name">
                <input className="input" value={form.final_name} aria-label="Final name"
                  onChange={(e) => set({ final_name: e.target.value.toUpperCase() })} />
              </Field>
            )}
            <Field label="Season" className={need('season')}>
              {/* Changed in the style editor once it is saved: the style's
                  code and collection hang off it. */}
              <select className="input" value={form.season} disabled={!!id} aria-label="Season"
                onChange={(e) => { set({ season: e.target.value, collection: '' }); setCollectionWas(null); }}>
                <option value="" />
                {meta.seasons.map((s) => <option key={s.code} value={s.code}>{seasonName(s.code)}</option>)}
              </select>
            </Field>
            <Field label="Yarn" className="pt-kind">
              <div className="pt-machines" role="group" aria-label="Yarn">
                {kinds.map(([code, label]) => (
                  <button type="button" key={code} aria-pressed={form.yarn_type === code}
                    className={`pt-machine${form.yarn_type === code ? ' on' : ''}`}
                    onClick={() => set({ yarn_type: form.yarn_type === code ? '' : code })}>
                    {label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Collection" className={need('collection')}>
              <div className="pt-coll">
                {naming ? (
                  <input className="input" value={form.collection} autoFocus
                    placeholder="New collection name" aria-label="New collection name"
                    onChange={(e) => set({ collection: e.target.value.toUpperCase() })} />
                ) : (
                  <Combo value={form.collection} options={collections} title="Collection"
                    allowNew={false} offerNew
                    onChange={(v) => set({ collection: v.toUpperCase() })} />
                )}
                {naming ? (
                  <button type="button" className="icon-btn"
                    title="Choose existing" aria-label="Choose existing"
                    onClick={() => { set({ collection: collectionWas }); setCollectionWas(null); }}>
                    <X size={18} aria-hidden="true" />
                  </button>
                ) : (
                  <button type="button" className="icon-btn" disabled={!form.season}
                    title={`Add a collection to ${form.season}`}
                    aria-label={`Add a collection to ${form.season}`}
                    onClick={() => { setCollectionWas(form.collection); set({ collection: '' }); }}>
                    <Plus size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
            </Field>
            <Field label="Test color">
              <Combo value={form.test_color} options={meta.colorNames || []} title="Test color"
                enterAdds
                onChange={(v) => set({ test_color: v.toUpperCase() })} />
            </Field>
          </div>
        </section>

        <section className="card card-pad">
          <div className="pt-head">
            <h2 className="card-title">BOM</h2>
            <button type="button" className="btn-chip" disabled={form.yarns.length >= opts.max_yarns}
              onClick={() => set({ yarns: [...form.yarns, blankYarn()] })}>
              <Plus size={16} aria-hidden="true" /> Yarn
            </button>
          </div>
          {form.yarns.map((y, i) => (
            <YarnLine key={i} y={y} i={i} yarns={meta.yarns || []} maxPly={opts.max_ply} bad={bad}
              onChange={(next) => setYarn(i, next)}
              onRemove={() => set({ yarns: form.yarns.filter((_, n) => n !== i) })} />
          ))}
        </section>
        </div>

        <div className="pt-col">
        <section className="card card-pad">
          <h2 className="card-title">Gauge</h2>
          <div className="pt-machines" role="group" aria-label="Gauge">
            {opts.machines.map((m) => (
              <button type="button" key={m} aria-pressed={form.gauge.includes(m)}
                className={`pt-machine${form.gauge.includes(m) ? ' on' : ''}`}
                onClick={() => set({ gauge: tapMachine(form.gauge, m, opts.machines) })}>
                {m}
              </button>
            ))}
          </div>
        </section>

        <section className="card card-pad">
          <h2 className="card-title">Body</h2>
          <div className="pt-grid is-body">
            <Field label="Base body">
              <Combo value={form.based_body} options={baseBodies(bodies, form)}
                title="Base body" onChange={(v) => set({ based_body: v.toUpperCase() })} />
            </Field>
            {/* 31 Dec 2026: "base body and similar style together and then the
                other ones down". Those two are what goes to the IM. */}
            <Field label="Similar styles" className={`pt-similar${
              saved?.similar_pending && !('similar_style_past' in changed) ? ' is-temporary' : ''}`}
              aside={<SuggestSimilar form={form} disabled={bad.size > 0}
                onChange={(v) => set({ similar_style_past: v })} />}>
              <SimilarBoxes value={form.similar_style_past} season={form.season}
                onChange={(v) => set({ similar_style_past: v })} />
            </Field>
            <Field label="Armhole">
              <Combo value={form.sleeve_category} options={meta.options?.sleeve_category || []}
                title="Armhole" onChange={(v) => set({ sleeve_category: v })} />
            </Field>
            {figure('lebar_cm', 'Lebar', 'cm')}
            {figure('tinggi_cm', 'Tinggi', 'cm')}
          </div>
        </section>
        </div>
      </fieldset>

      <ConfirmDialog open={!!leaving} danger title="Leave without Input?"
        message="What you changed here is not in the IM yet."
        confirmLabel="Leave" cancelLabel="Stay"
        onConfirm={() => { const to = leaving; setLeaving(null); leave(to); }}
        onCancel={() => setLeaving(null)} />
    </main>
  );
}

/**
 * `list` is the prototypes; without it, one of them or a new one. The form
 * is keyed on the prototype, so one never opens holding another's boxes.
 */
export default function ProtoTap({ list = false }) {
  const { id } = useParams();
  return (
    <>
      <Band />
      {list ? <ProtoTapList /> : <ProtoTapForm key={id || 'new'} id={id} />}
    </>
  );
}
