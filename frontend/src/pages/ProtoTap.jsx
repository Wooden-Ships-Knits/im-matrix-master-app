import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Plus, Timer, X } from 'lucide-react';
import { TIME_TEST } from '../boards.js';
import { api } from '../api.js';
import { readSeason, seasonName, useSeason, writeSeason } from '../season.js';
import { canAddStyle, readSession } from '../session.js';
import {
  blankForm, blankYarn, changes, missing, problems, tapMachine, toForm, usedGrams,
} from '../prototap.js';
import Wordmark from '../components/Wordmark.jsx';
import BandRight from '../components/BandRight.jsx';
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
 * No minutes here (24 Dec): a prototype is not a time test. They are typed
 * in the style editor: the steps under Operations, the knitting with the
 * costing. The server still takes `knit` and `operations`, and a save from
 * this screen never touches them.
 *
 * Panel + BS is not asked either: nothing in the app reads it. Nor is the
 * similar style: it changes while the style is developed and is reviewed at
 * the end, so it is typed in the style editor, under Index Matrix.
 *
 * The screen shows names and values and explains nothing ("clean and
 * simple interfaces without clutter"). Keep the explanations here.
 */

const NOT_YOURS = 'Only the checker and superadmin accounts fill in ProtoTap';
const round = (n) => Math.round(n * 100) / 100;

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
  const mayAdd = canAddStyle(readSession());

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
  const used = usedGrams(y);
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
      <Field label="Before (g)">
        <NumberInput min="0" value={y.before_g} className={cls('before_g')}
          aria-label={`Yarn ${i + 1} before, grams`} onChange={set('before_g')} />
      </Field>
      <Field label="After (g)">
        <NumberInput min="0" value={y.after_g} className={cls('after_g')}
          aria-label={`Yarn ${i + 1} after, grams`} onChange={set('after_g')} />
      </Field>
      <div className="pt-used"><span>Used</span><b>{used === null ? '–' : `${round(used)} g`}</b></div>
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
  const mayAdd = canAddStyle(readSession());
  const [meta, setMeta] = useState(null);
  const [opts, setOpts] = useState(null);
  const [saved, setSaved] = useState(null);           // the prototype as stored
  const [base, setBase] = useState(() => blankForm(id ? '' : readSeason()));
  const [form, setForm] = useState(base);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(null);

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

  // A new prototype's season is an answer already given on the front door,
  // so it does not count as something typed here.
  const changed = useMemo(() => changes(form, base), [form, base]);
  const dirty = Object.keys(changed).length > 0;
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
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
  const cm = (key, label) => (
    <Field label={`${label} (cm)`}>
      <NumberInput min="0" value={form[key]} aria-label={`${label}, cm`}
        className={bad.has(key) ? 'is-refused' : ''} onChange={(v) => set({ [key]: v })} />
    </Field>
  );
  const collections = meta.collections_by_season?.[form.season] || [];
  const ready = open && !busy && lacking.size === 0 && bad.size === 0 && (dirty || !id);

  const input = async () => {
    setBusy(true);
    try {
      if (id) {
        take(await api.saveProto(id, changed));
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
    <main className="page pt-page">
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
        {/* The minutes are timed in the Time Test app (25 Dec 2026). A new
            tab, so nothing typed here is left behind; no data passes. */}
        <a className="btn-ghost pt-timetest" href={TIME_TEST} target="_blank" rel="noopener noreferrer">
          <Timer size={16} aria-hidden="true" /> Time Test
          <ExternalLink size={13} aria-hidden="true" />
        </a>
      </section>

      <fieldset className="pt-form" disabled={!open || busy}>
        <section className="card card-pad">
          <h2 className="card-title">ProtoTap</h2>
          <div className="pt-grid">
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
                onChange={(e) => set({ season: e.target.value, collection: '' })}>
                <option value="" />
                {meta.seasons.map((s) => <option key={s.code} value={s.code}>{seasonName(s.code)}</option>)}
              </select>
            </Field>
            <Field label="Collection" className={need('collection')}>
              {/* Picked, never typed, except in a season that has none yet:
                  its first has to come from somewhere. */}
              <Combo value={form.collection} options={collections} title="Collection"
                allowNew={collections.length === 0}
                onChange={(v) => set({ collection: v.toUpperCase() })} />
            </Field>
            <Field label="Test color">
              <Combo value={form.test_color} options={meta.colorNames || []} title="Test color"
                onChange={(v) => set({ test_color: v.toUpperCase() })} />
            </Field>
          </div>
        </section>

        <section className="card card-pad">
          <h2 className="card-title">Body</h2>
          <div className="pt-grid">
            <Field label="Base body">
              <Combo value={form.based_body} options={meta.options?.based_body || []}
                title="Base body" onChange={(v) => set({ based_body: v })} />
            </Field>
            <Field label="Sleeve category">
              <Combo value={form.sleeve_category} options={meta.options?.sleeve_category || []}
                title="Sleeve category" onChange={(v) => set({ sleeve_category: v })} />
            </Field>
            {cm('lebar_cm', 'Lebar')}
            {cm('tinggi_cm', 'Tinggi')}
            <Field label="Finished weight (g)">
              <NumberInput min="0" value={form.finished_g} aria-label="Finished, grams"
                className={bad.has('finished_g') ? 'is-refused' : ''}
                onChange={(v) => set({ finished_g: v })} />
            </Field>
          </div>
        </section>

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
          <h2 className="card-title">Yarn</h2>
          {form.yarns.map((y, i) => (
            <YarnLine key={i} y={y} i={i} yarns={meta.yarns || []} maxPly={opts.max_ply} bad={bad}
              onChange={(next) => setYarn(i, next)}
              onRemove={() => set({ yarns: form.yarns.filter((_, n) => n !== i) })} />
          ))}
          <button type="button" className="btn-chip" disabled={form.yarns.length >= opts.max_yarns}
            onClick={() => set({ yarns: [...form.yarns, blankYarn()] })}>
            <Plus size={16} aria-hidden="true" /> Yarn
          </button>
        </section>
      </fieldset>

      {/* Held at the foot of the screen: the form is longer than a tablet. */}
      <section className="card pt-foot">
        {id && (
          <CheckBox label="Final" checked={!!saved.final} onChange={setFinal}
            title={dirty ? 'Input first' : undefined}
            disabled={!mayAdd || busy || dirty || saved.locked} />
        )}
        <button type="button" className="btn btn-save" disabled={!ready}
          title={mayAdd ? undefined : NOT_YOURS} onClick={input}>
          {busy ? 'Saving…' : 'Input'}
        </button>
      </section>

      <ConfirmDialog open={!!leaving} danger title="Leave without Input?"
        message="What you changed here is not in the IM yet."
        confirmLabel="Leave" cancelLabel="Stay"
        onConfirm={() => navigate(leaving)} onCancel={() => setLeaving(null)} />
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
