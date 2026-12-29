import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { serverText } from '../i18n/index.js';
import { canEditParameters, readSession } from '../session.js';
import { useSeason, seasonName } from '../season.js';
import { idr } from '../costing.js';
import { changedOf, minutesIdr, shown, stored } from '../parameters.js';
import { ConfirmDialog, Field, NumberInput, useToast } from '../components/ui.jsx';
import Wordmark from '../components/Wordmark.jsx';
import { useLeaveGuard } from '../leaveGuard.js';
import SeasonTag from '../components/SeasonTag.jsx';
import BandRight from '../components/BandRight.jsx';

/**
 * Parameter: the constants a season is costed with.
 *
 * Asked for on 14 Dec 2026: "in the MiSC. let's add a widget button called
 * Parameter. that bring us to the settings. this settings is setting a
 * parameter that change the constant that affect the formula."
 *
 * They are the figures above the header row of the IM MASTER, one set for
 * the season on the bar. The list, its wording and its rules are the
 * server's (backend/app/parameters.py); this page draws it. Everybody reads
 * it; the superadmin account changes it.
 *
 * Nothing is stored until Save, and Save says what is about to change: one
 * figure here moves the cost of every style in the season.
 */
const commas = (v, dp = 2) => Number(v).toLocaleString('en-US', { maximumFractionDigits: dp });

export default function Parameter() {
  const season = useSeason();
  const showToast = useToast();
  const mayEdit = useMemo(() => canEditParameters(readSession()), []);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  // What has been typed and not saved, by season: looking at another
  // season and coming back does not lose it.
  const [drafts, setDrafts] = useState({});
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seasons, setSeasons] = useState([]);

  useEffect(() => {
    if (!season) return undefined;
    let live = true;
    setData(null); setError('');
    api.parameters(season)
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [season]);

  useEffect(() => {
    if (!mayEdit) return;
    api.meta().then((m) => setSeasons((m?.seasons || []).map((s) => s.code))).catch(() => {});
  }, [mayEdit]);

  const draft = drafts[season] || {};
  const setDraft = (next) => setDrafts((was) => ({ ...was, [season]: next }));
  const fields = useMemo(() => (data?.groups || []).flatMap((g) => g.fields), [data]);
  const values = data?.values || {};
  const changed = changedOf(fields, values, draft);
  const says = (f) => (f.key in draft ? draft[f.key] : shown(f, values[f.key]));

  // Leaving would lose what was typed without a word.
  const dirty = Object.values(drafts).some((d) => Object.keys(d).length > 0);
  const [leaving, setLeaving] = useState(null);
  const leave = useLeaveGuard(dirty, setLeaving);

  const type = (f, v) => {
    const next = { ...draft, [f.key]: v };
    // Typed back to what is stored is not a change.
    if (changedOf([f], values, next).length === 0 && v !== '') delete next[f.key];
    setDraft(next);
  };

  const save = async () => {
    setSaving(true);
    try {
      const fresh = await api.saveParameters(season, {
        changes: Object.fromEntries(changed.map((f) => [f.key, stored(f, draft[f.key])])),
        was: Object.fromEntries(changed.map((f) => [f.key, values[f.key] ?? null])),
      });
      setData(fresh);
      setDraft({});
      showToast(`Saved. ${seasonName(season)} is costed with the new figures.`, 'success');
    } catch (e) {
      showToast(e.message || 'That did not save.', 'error');
    } finally {
      setSaving(false); setAsking(false);
    }
  };

  // Only into the empty boxes, and only into the boxes: nothing is stored
  // until it has been looked at and saved.
  const empty = fields.filter((f) => says(f) === '');
  const fillFrom = async (code) => {
    try {
      const other = await api.parameters(code);
      const next = { ...draft };
      let n = 0;
      empty.forEach((f) => {
        if (other.values[f.key] == null) return;
        next[f.key] = shown(f, other.values[f.key]); n += 1;
      });
      setDraft(next);
      showToast(n ? `${n} empty ${n === 1 ? 'box' : 'boxes'} filled from ${seasonName(code)}. Not saved yet.`
        : `${seasonName(code)} has nothing for the empty boxes.`, n ? 'success' : 'error');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  // The formula the page is mostly opened for, worked on what is in the
  // boxes rather than on what is stored, so it moves as they are typed in.
  const at = (key) => {
    const f = fields.find((x) => x.key === key);
    return f ? Number(stored(f, says(f))) || null : null;
  };
  const rate = at('labour_rate_idr_per_hour');
  const times = at('labour_multiplier');
  const fx = at('exchange_rate_idr_usd');
  const perHour = rate && times ? rate * times : null;

  return (
    <>
      <header className="band mx-bar">
        <div className="band-row">
          <Wordmark />
          <div className="mx-sheets">
            <span className="card-title tab on">Parameter</span>
          </div>
          <SeasonTag />
          <BandRight />
        </div>
      </header>
      <main className="page">
        {!season && (
          <section className="card card-pad">
            <p className="muted">Choose a season on the <Link to="/">main menu</Link>.</p>
          </section>
        )}
        {season && error && <section className="card card-pad"><p className="costing-missing">{error}</p></section>}
        {season && !error && !data && <p className="muted">Loading {seasonName(season)}…</p>}

        {data && (
          <>
            <section className="card card-pad pm-head">
              <div className="pm-intro">
                <h2 className="card-title">{seasonName(data.season)}</h2>
                <p className="pm-sub">
                  The constants this season’s formulas use. Changing one changes the cost of
                  {' '}{data.styles === 1 ? 'its 1 style' : `all its ${commas(data.styles)} styles`}; other seasons keep their own.
                  {!mayEdit && ' Only the superadmin account can change them.'}
                </p>
              </div>
              {perHour && (
                <div className="pm-formula" aria-live="polite">
                  <span className="pm-formula-k">An operation costs minutes ÷ 60 × labour rate × multiplier</span>
                  <span>1 minute = <b>{commas(minutesIdr(1, perHour))} IDR</b>
                    {fx ? ` = $${(minutesIdr(1, perHour) / fx).toFixed(4)}` : ''}</span>
                  <span>26 minutes of LINK = <b>{idr(minutesIdr(26, perHour))} IDR</b>
                    {fx ? ` = $${(minutesIdr(26, perHour) / fx).toFixed(2)}` : ''}</span>
                </div>
              )}
              {mayEdit && empty.length > 0 && (
                <label className="pm-fill">
                  <span>{empty.length} empty {empty.length === 1 ? 'box' : 'boxes'}. Fill from</span>
                  <select className="input" value="" onChange={(e) => e.target.value && fillFrom(e.target.value)}>
                    <option value="">a season…</option>
                    {seasons.filter((c) => c !== season).map((c) => (
                      <option key={c} value={c}>{seasonName(c)}</option>
                    ))}
                  </select>
                </label>
              )}
            </section>

            {data.groups.map((g) => (
              <section className="card card-pad pm-group" key={g.key}>
                <h3 className="group-label">{serverText(g.title)}</h3>
                <div className="form-grid">
                  {g.fields.map((f) => (
                    <Field key={f.key} label={`${serverText(f.label)} (${serverText(f.unit)})`} hint={serverText(f.hint) || undefined}>
                      <NumberInput value={says(f)} readOnly={!mayEdit} tabIndex={mayEdit ? undefined : -1}
                        aria-label={`${serverText(f.label)}, ${serverText(f.unit)}`} data-k={f.key}
                        className={[changed.includes(f) && 'pm-changed', mayEdit && says(f) === '' && 'is-wanted'].filter(Boolean).join(' ')}
                        onChange={(v) => type(f, v)} />
                    </Field>
                  ))}
                </div>
              </section>
            ))}

            {mayEdit && changed.length > 0 && (
              <div className="pm-bar" role="status">
                <span>{changed.length} {changed.length === 1 ? 'change' : 'changes'} not saved</span>
                <button type="button" className="btn btn-ghost" onClick={() => setDraft({})}>Discard</button>
                <button type="button" className="btn btn-save" onClick={() => setAsking(true)}>Save</button>
              </div>
            )}
          </>
        )}
      </main>
      <ConfirmDialog open={asking} title={`Change ${season ? seasonName(season) : ''}?`}
        message={`${changed.map((f) => `${serverText(f.label)}: ${shown(f, values[f.key]) || serverText('empty')} → ${
          says(f) || serverText('empty')}${f.pct ? ' %' : ''}`).join('; ')}. This changes the cost of ${
          data?.styles === 1 ? '1 style' : `${commas(data?.styles || 0)} styles`}.`}
        confirmLabel={saving ? 'Saving…' : 'Yes, save'} busy={saving}
        onConfirm={save}
        onCancel={() => setAsking(false)} />
      <ConfirmDialog open={!!leaving} danger title="Leave without saving?"
        message="Everything you changed since the last save will be lost."
        confirmLabel="Leave" cancelLabel="Stay"
        onConfirm={() => { const to = leaving; setLeaving(null); leave(to); }}
        onCancel={() => setLeaving(null)} />
    </>
  );
}
