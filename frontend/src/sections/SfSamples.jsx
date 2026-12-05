import { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import {
  JOB_RUNNING, attemptLabel, batchTitle, batchTone, count, defaultGroups, dryRunTable, englishMessage,
  groupName, groupTotals, sampleStatus, uploadBlocked, when,
} from '../sfupload.js';
import { JobLine } from './SfBatchCard.jsx';
import { Pill } from './SfParts.jsx';

/**
 * The Reps samples tab's card (spec §3, Release 2): the season's sample list
 * in use and Upload sample list (.json), then the newest batch's reps
 * samples — the "<COLLECTION> SAMPLE" groups, each with its status — the ones
 * held by their main product's blocking finding, and Upload samples, which
 * only asks: the section opens SfSampleDialog and sends.
 *
 * A new sample list is a job like Upload IM: it is stored, then the newest
 * batch is made again with it. There is no list until one is uploaded.
 */
export default function SfSampleCard({
  season, batch, job, mine, reloadKey, uploadsEnabled, busy, onUploadList, onUpload, onOpenNewest,
}) {
  const showToast = useToast();
  const input = useRef(null);
  const [list, setList] = useState(undefined);      // undefined: loading; null: no list yet
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    let live = true;
    api.sfSampleList(season)
      .then((r) => { if (live) setList(r.list); })
      .catch((err) => { if (live) { setList(null); showToast(englishMessage(err.message), 'error'); } });
    return () => { live = false; };
  }, [season, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true;
    setPreview(null);
    setPreviewError('');
    if (batch?.has_samples) {
      api.sfSamplePreview(season, batch.id)
        .then((r) => { if (live) setPreview(r); })
        .catch((err) => { if (live) setPreviewError(englishMessage(err.message)); });
    }
    return () => { live = false; };
  }, [season, batch?.id, batch?.has_samples, reloadKey]);

  const busyTitle = busy ? JOB_RUNNING : undefined;
  const blocked = uploadBlocked({ batch, uploadsEnabled, busy, part: 'sample' });
  const record = batch?.sample;
  const last = (batch?.attempts || []).filter((a) => a.part === 'sample').slice(-1)[0];
  const dry = dryRunTable(batch?.dry_run_steps_sample);
  const groups = preview?.collections || [];
  const heldList = preview?.held_list || [];

  return (
    <section className="card card-pad sfu-card">
      <div className="sfu-card-head">
        <h3 className="sfu-card-title">Reps samples</h3>
        {batch && <Pill tone={batchTone(record?.status)}>{sampleStatus(record?.status)}</Pill>}
        {batch && (
          <span className={`sfu-target ${batch.target}`}
            title="Where this batch was dry-run, and where its upload would go">
            {batch.target === 'production' ? 'Production' : 'Sandbox'}
          </span>
        )}
      </div>

      {list && (
        <p className="sfu-list-info">
          Sample list <strong>{list.name}</strong> · {count(list.colours)} colours · {count(list.styles)} styles
          {list.at && <span className="muted"> · uploaded {when(list.at)}{list.by ? ` by ${list.by}` : ''}</span>}
        </p>
      )}
      {list === null && (
        <p className="sfu-note">
          No sample list yet. Upload the JSON made from the season's MATRIX MASTER: its colours above
          the black line are the reps samples. Until then no batch has any.
        </p>
      )}

      {batch === null && (
        <p className="muted">No batch yet: upload the IM on the Products tab. Every batch made after the sample list uses it.</p>
      )}
      {batch && (
        <>
          <dl className="sfu-facts">
            <div><dt>Batch</dt><dd>{batchTitle(batch.id)}</dd></div>
            <div><dt>Samples</dt><dd>{count(batch.has_samples ? preview?.total : 0)}</dd></div>
            <div><dt>Held</dt><dd>{count(preview ? preview.held : record?.held)}</dd></div>
            <div><dt>Edits</dt><dd>{count(batch.edits_sample)}</dd></div>
          </dl>
          {!batch.is_latest && (
            <p className="sfu-note">
              This batch is outdated: only the newest batch can be uploaded.{' '}
              <button type="button" className="sfu-link" onClick={onOpenNewest}>Open the newest batch</button>
            </p>
          )}
          {batch.error && <p className="sfu-error">{englishMessage(batch.error)}</p>}
          {previewError && <p className="sfu-error">{previewError}</p>}

          {dry.some((r) => r.insert || r.update || r.same || r.skipped) && (
            <table className="sfu-dry">
              <caption>Dry-run of the reps samples (read only)</caption>
              <thead>
                <tr><th scope="col">Object</th><th scope="col">New</th><th scope="col">Changed</th>
                  <th scope="col">Same</th><th scope="col">Skipped</th></tr>
              </thead>
              <tbody>
                {dry.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{r.object}</th>
                    <td>{count(r.insert)}</td><td>{count(r.update)}</td>
                    <td>{count(r.same)}</td><td>{count(r.skipped)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {groups.length > 0 && (
            <table className="sfu-dry sfu-groups">
              <caption>Status per group</caption>
              <thead>
                <tr><th scope="col">Group</th><th scope="col">Samples</th><th scope="col">New</th>
                  <th scope="col">Changed</th><th scope="col">Status</th></tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.collection}>
                    <th scope="row">{groupName(g.collection)}</th>
                    <td>{count(g.total)}</td><td>{count(g.insert)}</td><td>{count(g.update)}</td>
                    <td>
                      {g.held
                        ? <Pill tone="bad">Held · {count(g.held)}</Pill>
                        : <Pill tone={batchTone(g.status)}>{sampleStatus(g.status)}</Pill>}
                      {g.finished_at && <span className="muted"> {when(g.finished_at)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {heldList.length > 0 && (
            <details className="sfu-note">
              <summary>{count(heldList.length)} samples held: their main product has a blocking finding</summary>
              <p className="muted">
                A held sample cannot go, nor can its group. Fix the product in the IM, then Process
                again on the Products tab; the other groups can go meanwhile.
              </p>
              <ul>
                {heldList.map((h) => (
                  <li key={`${h.COLLECTION}|${h.NAME}`}>
                    <code>{h.NAME}</code> {groupName(h.COLLECTION)} · <code>{h.KESALAHAN}</code>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {last && (
            <p className={`sfu-attempt${last.error || last.failed ? ' bad' : ''}`}>
              Last sample upload ({attemptLabel(last)}): {when(last.finished_at || last.started_at) || 'not finished'}
              {last.failed != null && ` · ${count(last.failed)} failed`}
              {last.error && ` · ${englishMessage(last.error)}`}
            </p>
          )}
        </>
      )}

      <div className="sfu-actions">
        <input ref={input} type="file" accept=".json,application/json" hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';   // the same file again is a new pick
            if (file) onUploadList(file);
          }} />
        <button type="button" className="btn btn-save" disabled={busy} title={busyTitle}
          onClick={() => input.current?.click()}>
          <Upload size={17} /> Upload sample list (.json)
        </button>
        {batch && (
          <button type="button" className="btn btn-danger" disabled={!!blocked}
            title={blocked || undefined} onClick={onUpload}>
            Upload samples
          </button>
        )}
      </div>
      <JobLine job={job} mine={mine} batch={batch} />
    </section>
  );
}

/**
 * The confirm dialog of Upload samples: a tick box per sample group (a held
 * group cannot be ticked), what the ticked groups send, and that an upload
 * cannot be undone. It sends nothing itself: `onConfirm(groups)` does.
 * Not ConfirmDialog, whose message sits in a <p> that cannot hold a list.
 */
export function SfSampleDialog({ season, batch, onCancel, onConfirm }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState([]);

  useEffect(() => {
    let live = true;
    api.sfSamplePreview(season, batch.id)
      .then((r) => { if (live) { setPreview(r); setChosen(defaultGroups(r.collections)); } })
      .catch((err) => { if (live) setError(englishMessage(err.message)); });
    return () => { live = false; };
  }, [season, batch.id]);

  const groups = preview?.collections || [];
  const totals = groupTotals(groups, chosen);
  const target = batch.target === 'production' ? 'Production' : 'Sandbox';
  const title = `Upload reps samples to Salesforce ${target}?`;
  const toggle = (group) => setChosen((was) => (was.includes(group)
    ? was.filter((g) => g !== group) : [...was, group]));

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="dialog sfu-pick-dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        {!preview && !error && <div className="spinner" aria-label="Loading" />}
        {error && <p className="sfu-error">{error}</p>}
        {groups.length > 0 && (
          <ul className="sfu-picks">
            {groups.map((g) => (
              <li key={g.collection}>
                <label>
                  <input type="checkbox" disabled={g.held > 0} checked={chosen.includes(g.collection)}
                    onChange={() => toggle(g.collection)} />
                  <strong>{groupName(g.collection)}</strong>
                  <span className="muted">
                    {count(g.total)} samples · {count(g.insert)} new, {count(g.update)} changed ·{' '}
                    {g.held ? `held: ${count(g.held)} with a blocking finding` : sampleStatus(g.status)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="sfu-line">
          {count(totals.samples)} samples in {count(totals.groups)} groups: {count(totals.insert)} new,{' '}
          {count(totals.update)} changed. Only reps samples go; the main products and their status do not change.
        </p>
        <p className="sfu-line sfu-undo">An upload cannot be undone: the old Salesforce values survive only in the upload log.</p>
        <div className="dialog-actions">
          <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn-danger" disabled={!totals.groups}
            onClick={() => onConfirm(chosen)}>
            Yes, upload {count(totals.samples)} samples
          </button>
        </div>
      </div>
    </div>
  );
}
