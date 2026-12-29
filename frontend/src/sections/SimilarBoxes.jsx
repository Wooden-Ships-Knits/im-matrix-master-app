import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { api } from '../api.js';
import { Combo } from '../components/ui.jsx';
import { SIMILAR_MAX } from '../similarlist.js';

/**
 * The similar styles, a box each: in ProtoTap and in the style editor.
 *
 * `value` is the field as it is stored, one name to a line. While a box is
 * being typed in, an empty line is a box somebody just opened, so the lines
 * are kept as they are here and tidied when they are read (similarlist.js).
 * Suggested from the seasons before `season`; anything else can be typed.
 */
export default function SimilarBoxes({ value, onChange, season, disabled = false }) {
  const [past, setPast] = useState([]);
  useEffect(() => {
    if (!season) { setPast([]); return undefined; }
    let live = true;
    api.pastStyles(season).then((r) => { if (live) setPast(r); })
      .catch(() => { if (live) setPast([]); });
    return () => { live = false; };
  }, [season]);

  const lines = String(value ?? '').split('\n');
  const put = (next) => onChange(next.length ? next.join('\n') : '');
  return (
    <div className="sim-boxes">
      {lines.map((line, i) => (
        <div className="sim-box" key={i}>
          <Combo value={line} options={past} disabled={disabled}
            title={`Similar style ${i + 1}`}
            onChange={(v) => put(lines.map((x, n) => (n === i ? v.replace(/\n/g, ' ') : x)))} />
          {lines.length > 1 && (
            <button type="button" className="icon-btn sim-box-drop" disabled={disabled}
              aria-label={`Remove similar style ${i + 1}`} title="Remove"
              onClick={() => put(lines.filter((_, n) => n !== i))}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
      {lines.length < SIMILAR_MAX && lines[lines.length - 1].trim() !== '' && (
        <button type="button" className="btn-chip ghost sim-box-add" disabled={disabled}
          onClick={() => put([...lines, ''])}>
          <Plus size={14} aria-hidden="true" /> Similar style
        </button>
      )}
    </div>
  );
}
