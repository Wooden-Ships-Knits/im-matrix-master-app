import { useCallback, useEffect, useState } from 'react';
import { ShieldOff } from 'lucide-react';
import { api } from '../api.js';
import { ConfirmDialog, useToast } from '../components/ui.jsx';
import { useSeason, writeSeason } from '../season.js';
import {
  JOB_RUNNING, JOB_STATUS, POLL_MS, SECTIONS, UPLOADS_OFF, count, dryRunTable, englishMessage, jobActive,
  jobLabel, saveBlob, savedName, swatchSeason, uploadBlocked,
} from '../sfupload.js';
import SfBatchCard from './SfBatchCard.jsx';
import SfSampleCard, { SfSampleDialog } from './SfSamples.jsx';
import SfFindings from './SfFindings.jsx';
import SfReviewTable from './SfReviewTable.jsx';
import SfProductDetail from './SfProductDetail.jsx';
import SfHistory, { SfEditLog } from './SfHistory.jsx';

/**
 * Browse → Salesforce upload: the IM-to-Salesforce upload of the season
 * (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §7).
 *
 * Operators only — Browse does not show the tab to a guest, and every
 * /api/sf call refuses one. The season is PDM's own: picking one here picks
 * it for the whole app, as Browse's own picker does. A season works here
 * only once it has upload settings (backend/seasons/<SEASON>.json).
 *
 * Three tabs (Release 2, 2026-12-05): Products — the season's main
 * products; Reps samples — the same season's batch, its sample list and the
 * reps samples, uploaded per group; Swatches — the swatch season (F27 has
 * F27-SWATCH when the server has settings for it), its own batches and IM.
 * The swatch season is the server's, not PDM's: it is never written to the
 * app's season.
 *
 * Nothing on this page writes to Salesforce while uploads are switched off
 * (spec §6): every upload button stays off, and the one request that could
 * (POST …/upload) is refused by the server with uploads_off anyway, which
 * the page then shows rather than retries.
 */
export default function SfUpload({ seasons = [] }) {
  const season = useSeason();
  const [me, setMe] = useState(null);
  const [meError, setMeError] = useState('');
  const [section, setSection] = useState('products');

  useEffect(() => {
    api.sfMe().then(setMe).catch((err) => setMeError(err.message));
  }, []);

  const settings = me?.seasons.find((s) => s.season === season);
  const swatch = swatchSeason(me, season);
  const uploadsEnabled = !!me?.uploads_enabled;
  const onUploadsOff = () => setMe((was) => ({ ...was, uploads_enabled: false }));

  return (
    <main className="page page-wide sfu">
      <section className="card card-pad sfu-head">
        <h2 className="card-title">Salesforce upload</h2>
        <label className="sfu-season">
          <span>Season</span>
          {/* The app's season, not a copy: picking one here moves the whole
              app to it, like the picker on the Styles view. */}
          <select className="input" value={season}
            onChange={(e) => { if (e.target.value) writeSeason(e.target.value); }}>
            {!season && <option value="">Choose a season</option>}
            {seasons.map((s) => <option key={s.code} value={s.code}>{s.code}</option>)}
          </select>
        </label>
      </section>

      {me && !uploadsEnabled && (
        <div className="sfu-banner" role="note">
          <ShieldOff size={20} aria-hidden="true" />
          <div>
            <strong>{UPLOADS_OFF}</strong>
            <span>
              Batches can still be built, dry-run against Salesforce (read only), reviewed
              and edited. Upload selected, Upload all and Upload samples stay off until uploads
              are switched on.
            </span>
          </div>
        </div>
      )}

      {meError && <p className="sfu-error">{meError}</p>}
      {!me && !meError && <div className="spinner" aria-label="Loading" />}
      {me && !season && (
        <p className="result-count">No season chosen. Pick the season to upload above.</p>
      )}
      {/* What to upload sits in a sidebar beside the season's work, not in a
          row of tabs above it: three kinds of upload, each with its own
          Review · History · Edit log tabs inside. */}
      <div className={`sfu-layout${me && season ? ' with-side' : ''}`}>
      {me && season && (
        <nav className="sfu-side" role="tablist" aria-label="What to upload" aria-orientation="vertical">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={section === s.id}
              className={`sfu-side-item${section === s.id ? ' on' : ''}`}
              onClick={() => setSection(s.id)}>{s.label}</button>
          ))}
        </nav>
      )}
      <div className="sfu-main">
      {me && season && section !== 'swatches' && !settings && (
        <section className="card card-pad sfu-card">
          <h3 className="sfu-card-title">No upload settings for {season} yet</h3>
          <p className="muted">
            The upload reads each season's settings (pricebooks, families, BOM slots) from
            its own file, and {season} has none.
            {me.seasons.length > 0 && ` Seasons with settings: ${me.seasons.map((s) => s.season).join(', ')}.`}
          </p>
        </section>
      )}
      {section !== 'swatches' && settings?.error && <p className="sfu-error">{settings.error}</p>}
      {/* Keyed on the season: another season starts from nothing — no batch,
          selection or open product carried across. Each tab is its own slot,
          so switching tabs starts from nothing too. */}
      {section === 'products' && settings && !settings.error && (
        <SfSeason key={season} season={season} section="products" uploadsEnabled={uploadsEnabled}
          onUploadsOff={onUploadsOff} />
      )}
      {section === 'samples' && settings && !settings.error && (
        <SfSeason key={season} season={season} section="samples" uploadsEnabled={uploadsEnabled}
          onUploadsOff={onUploadsOff} />
      )}
      {me && season && section === 'swatches' && !swatch && (
        <section className="card card-pad sfu-card">
          <h3 className="sfu-card-title">No swatch settings for {season} yet</h3>
          <p className="muted">
            The swatches of {season} go to Salesforce as a season of their own, {season}-SWATCH,
            from their own IM and settings file, and the server has none for {season}.
          </p>
        </section>
      )}
      {section === 'swatches' && swatch?.error && <p className="sfu-error">{swatch.error}</p>}
      {section === 'swatches' && swatch && !swatch.error && (
        // The swatch season is the server's (F27-SWATCH), never written to
        // the app's season, which stays F27.
        <SfSeason key={swatch.season} season={swatch.season} section="swatches" uploadsEnabled={uploadsEnabled}
          onUploadsOff={onUploadsOff} />
      )}
      </div>
      </div>
    </main>
  );
}

const TABS = [['review', 'Review'], ['history', 'History'], ['editlog', 'Edit log']];

/**
 * One season's upload: its batch on the Review tab, History and the Edit
 * log. `section` 'products' and 'swatches' show the main products (the
 * batch card, Upload selected, Upload all); 'samples' shows the same
 * season's reps samples (the sample card, Upload samples per group).
 */
function SfSeason({ season, section, uploadsEnabled, onUploadsOff }) {
  const showToast = useToast();
  const samples = section === 'samples';
  const rows = samples ? 'sample' : 'main';
  const [tab, setTab] = useState('review');
  const [batchId, setBatchId] = useState(null);       // null: the newest batch
  const [batch, setBatch] = useState(undefined);      // undefined: loading; null: no batch yet
  const [batchError, setBatchError] = useState('');
  const [job, setJob] = useState(null);               // the season's last job seen here
  const [mine, setMine] = useState(false);            // started from this page
  const [reloadKey, setReloadKey] = useState(0);
  const [selection, setSelection] = useState(() => new Set());
  const [focus, setFocus] = useState(null);           // {label, keys}: a finding's products
  const [openKey, setOpenKey] = useState(null);       // the product whose detail is open
  const [ask, setAsk] = useState(null);               // the confirm dialog
  const [sampleAsk, setSampleAsk] = useState(false);  // the Upload samples dialog
  const busy = jobActive(job);
  const reload = () => setReloadKey((k) => k + 1);

  const loadBatch = useCallback(async () => {
    try {
      setBatch(await api.sfBatch(season, batchId));
      setBatchError('');
    } catch (err) {
      setBatch(null);
      // No batch at all is a state of the season, not an error.
      setBatchError(err.status === 404 && !batchId ? '' : englishMessage(err.message));
    }
  }, [season, batchId]);

  useEffect(() => { loadBatch(); }, [loadBatch, reloadKey]);

  // Another batch on screen: nothing ticked, focused or open carries over.
  useEffect(() => {
    setSelection(new Set());
    setFocus(null);
    setOpenKey(null);
  }, [batch?.id]);

  // A job may already be running — started in another tab, or before a reload.
  const findActive = useCallback(() => {
    api.sfJobs(season)
      .then((r) => { if (r.active) { setJob(r.active); setMine(false); } })
      .catch(() => {});
  }, [season]);
  useEffect(findActive, [findActive]);

  // Follow a queued or running job until it ends.
  useEffect(() => {
    if (!busy) return undefined;
    let gone = false;
    const timer = setInterval(async () => {
      let next;
      try { next = await api.sfJob(job.id); } catch { return; }   // a blip: ask again next time
      if (gone) return;
      setJob(next);
      if (!jobActive(next)) ended(next);
    }, POLL_MS);
    return () => { gone = true; clearInterval(timer); };
  }, [busy, job?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function ended(next) {
    const what = jobLabel(next);
    if (next.status === 'done') showToast(`${what}: done`);
    else showToast(`${what}: ${englishMessage(next.error) || JOB_STATUS[next.status]}`, 'error');
    // A new batch is the newest one, and that is the one to look at.
    if (['create', 'rebuild', 'sample_list'].includes(next.kind)) { setBatchId(null); setTab('review'); }
    if (next.kind === 'upload') setSelection(new Set());
    reload();
  }

  async function start(run) {
    try {
      const { job: queued } = await run();
      setJob(queued);
      setMine(true);
    } catch (err) {
      if (err.code === 'job_running') {
        showToast(JOB_RUNNING, 'error');
        findActive();
      } else if (err.code === 'uploads_off') {
        // The server's word is final: show it, never try again.
        onUploadsOff();
        showToast(UPLOADS_OFF, 'error');
      } else {
        showToast(englishMessage(err.message), 'error');
      }
    }
  }

  async function download(id, file) {
    try {
      const blob = file.edits ? await api.sfEditsXlsx(season, id) : await api.sfFile(season, id, file.name);
      saveBlob(blob, savedName(id, file.name));
    } catch (err) {
      showToast(englishMessage(err.message), 'error');
    }
  }

  const askUploadIm = (file) => setAsk({
    title: 'Make a new batch from this IM?',
    message: `${file.name} is checked, built into the Step 1–4 tables and dry-run against `
      + `Salesforce (read only).${batch ? ' Edits in the current batch do not carry over to the new one.' : ''}`,
    label: 'Upload IM',
    run: () => start(() => api.sfUploadIm(season, file)),
  });

  const askSampleList = (file) => setAsk({
    title: 'Use this sample list?',
    message: `${file.name} becomes the season's reps sample list, in place of the one in use. `
      + (batch
        ? 'The newest batch is then made again with it and dry-run against Salesforce (read only). '
          + 'Edits in the current batch do not carry over to the new one.'
        : 'There is no batch yet: the next IM is built with it.'),
    label: 'Upload sample list',
    run: () => start(() => api.sfUploadSampleList(season, file)),
  });

  const askProcessAgain = () => setAsk({
    title: 'Process the IM again?',
    message: 'A new batch is built from the IM of the newest batch and dry-run again (read only). '
      + 'Edits in the current batch do not carry over to the new one.',
    label: 'Process again',
    run: () => start(() => api.sfRebuild(season)),
  });

  async function askUpload(part) {
    // The buttons are already off when this says no; asked again because
    // the dialog is the last step before the request.
    const reason = uploadBlocked({ batch, uploadsEnabled, busy, part, selected: selection.size });
    if (reason) { showToast(reason, 'error'); return; }
    // Upload samples has its own dialog: a tick box per sample group.
    if (part === 'sample') { setSampleAsk(true); return; }
    const target = batch.target === 'production' ? 'Production' : 'Sandbox';
    const undo = 'An upload cannot be undone: the old Salesforce values survive only in the upload log.';
    if (part === 'main') {
      setAsk({
        title: `Upload all to Salesforce ${target}?`,
        danger: true,
        label: 'Yes, upload all',
        message: (
          <>
            {dryRunTable(batch.dry_run_steps).map((r) => (
              <span key={r.id} className="sfu-line">
                {r.object}: {count(r.insert)} new, {count(r.update)} changed
              </span>
            ))}
            {batch.edits_main > 0 && (
              <span className="sfu-line">{count(batch.edits_main)} edits of this batch go with them.</span>
            )}
            {batch.has_samples && (
              <span className="sfu-line">The reps samples do not: they go from the Reps samples tab.</span>
            )}
            <span className="sfu-line sfu-undo">{undo}</span>
          </>
        ),
        run: () => start(() => api.sfUpload(season, batch.id, 'main')),
      });
      return;
    }
    const keys = [...selection];
    let preview;
    try {
      preview = await api.sfSelectedPreview(season, batch.id, keys);
    } catch (err) {
      showToast(englishMessage(err.message), 'error');
      return;
    }
    if (preview.held || preview.unknown) {
      showToast(`${count(preview.held + preview.unknown)} of the selected products cannot go `
        + '(a blocking finding, or not in this batch): untick them first', 'error');
      return;
    }
    setAsk({
      title: `Upload ${count(preview.total)} selected products to Salesforce ${target}?`,
      danger: true,
      label: `Yes, upload ${count(preview.total)}`,
      message: (
        <>
          <span className="sfu-line">
            Products: {count(preview.insert)} new, {count(preview.update)} changed
            {preview.uploaded > 0 && ` (${count(preview.uploaded)} were uploaded before)`}.
          </span>
          <span className="sfu-line">
            Their standard prices, pricebook prices and product details go with them
            {preview.edits > 0 && `, with the edits of ${count(preview.edits)} of them`}.
          </span>
          <span className="sfu-line sfu-undo">{undo}</span>
        </>
      ),
      run: () => start(() => api.sfUpload(season, batch.id, 'selected', keys)),
    });
  }

  async function confirmAsk() {
    const { run } = ask;
    setAsk(null);
    await run();
  }

  return (
    <>
      <div className="sfu-tabs" role="tablist" aria-label="Salesforce upload">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id}
            className={`card-title tab${tab === id ? ' on' : ''}`}
            onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'review' && (
        <>
          {batch === undefined && <div className="spinner" aria-label="Loading" />}
          {batchError && <p className="sfu-error">{batchError}</p>}
          {batch !== undefined && !batchError && samples && (
            <SfSampleCard season={season} batch={batch} job={job} mine={mine} reloadKey={reloadKey}
              uploadsEnabled={uploadsEnabled} busy={busy}
              onUploadList={askSampleList} onUpload={() => askUpload('sample')}
              onOpenNewest={() => setBatchId(null)} />
          )}
          {batch !== undefined && !batchError && !samples && (
            <SfBatchCard batch={batch} job={job} mine={mine}
              imLabel={section === 'swatches' ? 'Upload IM swatch' : 'Upload IM'}
              onUploadIm={askUploadIm} onProcessAgain={askProcessAgain}
              onRetryDryRun={() => start(() => api.sfRetryDryRun(season, batch.id))}
              onDownload={download} onOpenNewest={() => setBatchId(null)} />
          )}
          {batch && (
            <SfFindings season={season} batch={batch} reloadKey={reloadKey}
              focus={focus} onFocus={setFocus} part={rows} />
          )}
          {batch && (
            <SfReviewTable season={season} batch={batch} reloadKey={reloadKey}
              selection={selection} onSelect={setSelection}
              focus={focus} onClearFocus={() => setFocus(null)}
              uploadsEnabled={uploadsEnabled} busy={busy}
              onOpen={setOpenKey} onUpload={askUpload} part={rows} />
          )}
        </>
      )}
      {tab === 'history' && (
        <SfHistory season={season} reloadKey={reloadKey} openId={batch?.id} onDownload={download}
          onOpen={(id) => { setBatchId(id); setTab('review'); }} />
      )}
      {tab === 'editlog' && (
        <SfEditLog season={season} batchId={batch?.id} reloadKey={reloadKey} onDownload={download} />
      )}

      {openKey && batch && (
        <SfProductDetail season={season} batch={batch} productKey={openKey}
          onClose={() => setOpenKey(null)} onChanged={reload} />
      )}

      {sampleAsk && batch && (
        <SfSampleDialog season={season} batch={batch} onCancel={() => setSampleAsk(false)}
          onConfirm={(groups) => { setSampleAsk(false); start(() => api.sfUpload(season, batch.id, 'sample', groups)); }} />
      )}

      <ConfirmDialog
        open={!!ask}
        danger={!!ask?.danger}
        title={ask?.title || ''}
        message={ask?.message || ''}
        confirmLabel={ask?.label}
        onConfirm={confirmAsk}
        onCancel={() => setAsk(null)}
      />
    </>
  );
}
