import { useEffect, useMemo, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { api } from '../api.js';
import { Combo, useToast } from '../components/ui.jsx';

/**
 * Upload a photo for the release plan and tag it with the styles in it.
 *
 * One photo can show several styles — a model in two sweaters, a flat lay of
 * three — so styles are a list: at least one, as many as the photo shows,
 * each found by typing its name and each with the colour it is in on the
 * photo, if that matters. The photo goes to the season's release-plan folder
 * in the bucket (routers/release_plan.py) and becomes the card photo of
 * every style tagged; it does not replace anyone's product photo.
 */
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
  // The styles in the photo: [{ id, label, colorways, colour }]
  const [tags, setTags] = useState([]);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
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
  const taken = new Set(tags.map((t) => t.id));
  const options = labels.filter((l) => !taken.has(l.id)).map((l) => l.label);

  const addStyle = (label) => {
    const id = idOf[label];
    if (!id || taken.has(id)) return;
    setTags((ts) => [...ts, { id, label, colorways: [], colour: '' }]);
    api.getStyle(id)
      .then((s) => setTags((ts) => ts.map((t) => (t.id === id ? { ...t, colorways: s?.colorways || [] } : t))))
      .catch(() => {});
  };
  const setColour = (id, colour) => setTags((ts) => ts.map((t) => (t.id === id ? { ...t, colour } : t)));
  const remove = (id) => setTags((ts) => ts.filter((t) => t.id !== id));

  useEffect(() => {
    if (!file) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const ready = tags.length > 0 && file && !busy;

  const upload = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      await api.uploadReleasePhoto(season,
        tags.map((t) => ({ style_id: t.id, colour: t.colour || null })), file);
      toast?.(`Photo saved for ${tags.length} style${tags.length === 1 ? '' : 's'}`);
      setFile(null);
      setFileKey((k) => k + 1);
      setTags([]);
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
        <div className="rp-upload-field">
          <span>Styles in the photo <b className="rp-req">required</b></span>
          <Combo value="" onChange={() => {}} onSelect={addStyle} allowNew={false} options={options}
            placeholder={styles.length ? `Type to add a style — ${styles.length} in ${season}` : 'Loading styles…'} />
          {tags.length === 0 ? (
            <p className="rp-upload-empty">Add at least one style. Add more if the photo shows more.</p>
          ) : (
            <ul className="rp-tags">
              {tags.map((t) => (
                <li key={t.id} className="rp-tag">
                  <span className="rp-tag-name">{t.label}</span>
                  <select className="input" value={t.colour} aria-label={`Colour of ${t.label}`}
                    onChange={(e) => setColour(t.id, e.target.value)}>
                    <option value="">Any colour</option>
                    {t.colorways.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}{c.whs_channel ? ` · ${c.whs_channel}` : ''}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="rp-tag-x" aria-label={`Remove ${t.label}`}
                    onClick={() => remove(t.id)}><X size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rp-upload-field">
          <span>File <b className="rp-req">required</b></span>
          <input key={fileKey} className="input" type="file" accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <div className="rp-upload-go">
            {preview && <img src={preview} alt="" className="rp-upload-preview" />}
            <button type="button" className="btn btn-save" disabled={!ready} onClick={upload}
              title={tags.length ? undefined : 'Add at least one style first'}>
              <Upload size={15} /> {busy ? 'Uploading…' : `Upload${tags.length > 1 ? ` for ${tags.length} styles` : ''}`}
            </button>
          </div>
        </div>
      </div>
      <p className="rp-upload-note">
        JPEG, PNG or WebP. The photo is kept in the season&rsquo;s release-plan folder and becomes the
        card photo of every style above; a colour chosen for a style makes it that colour&rsquo;s photo
        too. Product photos are not replaced.
      </p>
    </section>
  );
}
