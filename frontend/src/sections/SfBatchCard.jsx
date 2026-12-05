import { useRef } from 'react';
import { Download, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import {
  JOB_RUNNING, JOB_STATUS, attemptLabel, batchFiles, batchStatus, batchTitle, batchTone, count, dryRunTable,
  englishMessage, fieldLabel, jobActive, jobLabel, jobProgress, show, when,
} from '../sfupload.js';
import { Pill } from './SfParts.jsx';

/**
 * The batch card: what the batch is, what its dry-run found in Salesforce,
 * and the jobs that make or remake a batch — Upload IM, Process again,
 * Retry dry-run. `batch` null is a season with no batch yet. `imLabel` names
 * the IM button: "Upload IM", or "Upload IM swatch" on the Swatches tab.
 */
export default function SfBatchCard({
  batch, job, mine, onUploadIm, onProcessAgain, onRetryDryRun, onDownload, onOpenNewest, imLabel = 'Upload IM',
}) {
  const input = useRef(null);
  const busy = jobActive(job);
  const busyTitle = busy ? JOB_RUNNING : undefined;

  const uploadIm = (
    <>
      <input ref={input} type="file" accept=".xlsx" hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';   // the same file again is a new pick
          if (file) onUploadIm(file);
        }} />
      <button type="button" className="btn btn-save" disabled={busy} title={busyTitle}
        onClick={() => input.current?.click()}>
        <Upload size={17} /> {imLabel}
      </button>
    </>
  );

  if (batch === null) {
    return (
      <section className="card card-pad sfu-card">
        <h3 className="sfu-card-title">No batch yet</h3>
        <p className="muted">
          Upload the season's IM workbook (.xlsx). It is checked, built into the Step 1–4
          tables and dry-run against Salesforce (read only); the result is the season's first batch.
        </p>
        <div className="sfu-actions">{uploadIm}</div>
        <JobLine job={job} mine={mine} batch={null} />
      </section>
    );
  }

  const dry = dryRunTable(batch.dry_run_steps);
  // The main products' last upload: the reps samples' are on their own tab.
  const last = (batch.attempts || []).filter((a) => a.part !== 'sample').slice(-1)[0];
  const notInIm = batch.not_in_im || [];

  return (
    <section className="card card-pad sfu-card">
      <div className="sfu-card-head">
        <h3 className="sfu-card-title">Batch {batchTitle(batch.id)}</h3>
        <Pill tone={batchTone(batch.status)}>{batchStatus(batch.status)}</Pill>
        <span className={`sfu-target ${batch.target}`}
          title="Where this batch was dry-run, and where its upload would go">
          {batch.target === 'production' ? 'Production' : 'Sandbox'}
        </span>
      </div>

      <dl className="sfu-facts">
        <div><dt>Created</dt><dd>{when(batch.created_at)}{batch.created_by ? ` by ${batch.created_by}` : ''}</dd></div>
        <div><dt>Source</dt><dd>{batch.source === 'im' ? 'IM' : batch.source}{batch.im_name ? ` · ${batch.im_name}` : ''}</dd></div>
        <div><dt>Products</dt><dd>{count(batch.products)}</dd></div>
        <div><dt>Edits</dt><dd>{count(batch.edits)}</dd></div>
      </dl>

      {!batch.is_latest && (
        <p className="sfu-note">
          This batch is outdated: only the newest batch can be edited or uploaded.{' '}
          <button type="button" className="sfu-link" onClick={onOpenNewest}>Open the newest batch</button>
        </p>
      )}
      {batch.error && <p className="sfu-error">{englishMessage(batch.error)}</p>}

      {dry.some((r) => r.insert || r.update || r.same || r.skipped) && (
        <table className="sfu-dry">
          <caption>Dry-run against Salesforce (read only)</caption>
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

      {notInIm.length > 0 && (
        <details className="sfu-note">
          <summary>
            {count(notInIm.length)} edits from batch {batchTitle(notInIm[0].batch)} are not in the IM yet
          </summary>
          <p className="muted">
            An edit lives only in its own batch. Put these values in the IM, or edit them again
            here, or the next upload sends the IM's value.
          </p>
          <ul>
            {notInIm.slice(0, 20).map((m) => (
              <li key={`${m.key}-${m.field}-${m.pricebook || ''}`}>
                <code>{m.key}</code> {fieldLabel(m.field)}{m.pricebook ? ` (${m.pricebook})` : ''}:{' '}
                {show(m.value)} <span className="muted">· the IM has {show(m.im_value_now) || '—'}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {last && (
        <p className={`sfu-attempt${last.error || last.failed ? ' bad' : ''}`}>
          Last upload ({attemptLabel(last)}): {when(last.finished_at || last.started_at) || 'not finished'}
          {last.failed != null && ` · ${count(last.failed)} failed`}
          {last.error && ` · ${englishMessage(last.error)}`}
        </p>
      )}

      <div className="sfu-actions">
        {uploadIm}
        <button type="button" className="btn btn-ghost" disabled={busy} title={busyTitle}
          onClick={onProcessAgain}>
          <RefreshCw size={17} /> Process again
        </button>
        {batch.is_latest && batch.dry_run_failed && (
          <button type="button" className="btn btn-ghost" disabled={busy} title={busyTitle}
            onClick={onRetryDryRun}>
            <RotateCcw size={17} /> Retry dry-run
          </button>
        )}
        <details className="sfu-downloads">
          <summary className="btn btn-ghost"><Download size={17} /> Downloads</summary>
          <div className="sfu-downloads-list">
            {batchFiles(batch).map((f) => (
              <button key={f.name} type="button" className="sfu-link"
                onClick={() => onDownload(batch.id, f)}>{f.label}</button>
            ))}
          </div>
        </details>
      </div>
      <JobLine job={job} mine={mine} batch={batch} />
    </section>
  );
}

export function JobLine({ job, mine, batch }) {
  if (!job) return null;
  if (jobActive(job)) {
    const { text, value } = jobProgress(job);
    return (
      <div className="sfu-job" role="status">
        <div>
          <strong>{jobLabel(job)}</strong> · {text}
          {!mine && <span className="sfu-job-other"> — {JOB_RUNNING}</span>}
        </div>
        {/* No value is the browser's own "working, no measure yet". */}
        <progress className="sfu-progress" max={1} value={value ?? undefined} />
        {job.kind === 'upload' && (
          <p className="sfu-warn">Do not restart PDM while the upload runs.</p>
        )}
      </div>
    );
  }
  if (job.status === 'done') return null;   // the toast said so, and the card shows the result
  // A failed build or dry-run is already the batch's own error, shown above.
  if (batch?.error && job.batch_id === batch.id) return null;
  return (
    <p className="sfu-error">
      {jobLabel(job)} {(JOB_STATUS[job.status] || job.status).toLowerCase()}: {englishMessage(job.error)}
    </p>
  );
}
