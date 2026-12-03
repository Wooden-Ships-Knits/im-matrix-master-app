import { useEffect, useMemo, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { api } from '../api.js';
import { Combo, useToast } from '../components/ui.jsx';

/**
 * Upload a photo from the Release Plan: pick the style by typing its name,
 * pick what the photo is of — the style itself, or one of its colours — and
 * choose the file.
 *
 * The same two routes the SY-AV sheet and the style editor use
 * (routers/uploads.py), so the photo is the style's or the colour's own
 * from then on, everywhere in PDM, and shows on the release plan at once —
 * no Sync needed, because the page reads those photos as it draws.
 */
const MAIN = '__main__';

// "MARINA CREW MERCER" twice in one season is two styles; the label has to
// tell them apart, so a repeated name carries its id.
export const styleLabels = (styles = []) => {
  const seen = {};
  styles.forEach((s) => { seen[s.name] = (seen[s.name] || 0) + 1; });
  return styles.map((s) => ({
    id: s.id,
    label: seen[s.name] > 1 ? `${s.name} · #${s.id}` : s.name,
  }));
};

export default function ReleasePhotoUpload({ season, onUploaded, onClose }) {
  const toast = useToast();
  const [styles, setStyles] = useState([]);
  const [label, setLabel] = useState('');
  const [style, setStyle] = useState(null);       // the style picked, with its colourways
  const [target, setTarget] = useState(MAIN);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  // Bumped after an upload: a new key is a new, empty file input.
  const [fileKey, setFileKey] = useState(0);

  useEffect(() => {
    let live = true;
    api.listStyles({ season })
      .then((rows) => { if (live) setStyles(rows || []); })
      .catch(() => { if (live) setStyles([]); });
    return () => { live = false; };
  }, [season]);

  const labels = useMemo(
    () => styleLabels([...styles].sort((a, b) => a.name.localeCompare(b.name))),
    [styles]);
  const idOf = useMemo(() => Object.fromEntries(labels.map((l) => [l.label, l.id])), [labels]);

  const pickStyle = (picked) => {
    setLabel(picked);
    setStyle(null);
    setTarget(MAIN);
    const id = idOf[picked];
    if (!id) return;
    api.getStyle(id).then((s) => setStyle({ id, colorways: s?.colorways || [] }))
      .catch((err) => toast?.(err.message || 'Could not load that style', 'error'));
  };

  useEffect(() => {
    if (!file) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const upload = async () => {
    if (!style || !file) return;
    setBusy(true);
    try {
      if (target === MAIN) await api.uploadImage(style.id, file);
      else await api.uploadColorwayImage(style.id, target, file);
      toast?.(`Photo saved for ${label}${target === MAIN ? '' : ` — ${target}`}`);
      setFile(null);
      setFileKey((k) => k + 1);
      onUploaded?.();
    } catch (err) {
      toast?.(err.message || 'Upload failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card card-pad rp-upload" aria-label="Upload a photo">
      <header className="rp-upload-head">
        <h3>Upload a photo</h3>
        <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Close">
          <X size={15} />
        </button>
      </header>
      <div className="rp-upload-grid">
        <label className="rp-upload-field">
          <span>Style</span>
          <Combo value={label} onChange={setLabel} onSelect={pickStyle} allowNew={false}
            options={labels.map((l) => l.label)}
            placeholder={styles.length ? `Type to search ${styles.length} styles in ${season}` : 'Loading styles…'} />
        </label>
        <label className="rp-upload-field">
          <span>Photo of</span>
          <select className="input" value={target} disabled={!style}
            onChange={(e) => setTarget(e.target.value)}>
            <option value={MAIN}>The style (main photo)</option>
            {(style?.colorways || []).map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}{c.whs_channel ? ` · ${c.whs_channel}` : ''}{c.photo_url ? ' · has a photo' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="rp-upload-field">
          <span>File</span>
          <input key={fileKey} className="input" type="file" accept="image/jpeg,image/png,image/webp"
            disabled={!style} onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        <div className="rp-upload-go">
          {preview && <img src={preview} alt="" className="rp-upload-preview" />}
          <button type="button" className="btn btn-save" disabled={!style || !file || busy}
            onClick={upload}>
            <Upload size={15} /> {busy ? 'Uploading…' : 'Upload'}
          </button>
        </div>
      </div>
      <p className="rp-upload-note">
        JPEG, PNG or WebP. A colour&rsquo;s photo replaces the one it had, and shows on every
        release that colour is in, straight away.
      </p>
    </section>
  );
}
