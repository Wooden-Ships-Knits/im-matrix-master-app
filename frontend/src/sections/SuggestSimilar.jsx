import { useState } from 'react';
import { Check, Lightbulb } from 'lucide-react';
import { api } from '../api.js';
import { SIMILAR_MAX, addSimilar, hasSimilar, similarNames } from '../similarlist.js';
import { num } from '../prototap.js';
import { ConfirmDialog, useToast } from '../components/ui.jsx';

// What a suggestion shares with the form (backend/app/suggest.py, WEIGHT).
const SHARED = {
  base_body: 'Base body', yarn: 'Yarn', gauge: 'Gauge', sleeve: 'Sleeve category', size: 'Size',
};
const labelOf = (m) => `${m.season} ${m.name}`;

/**
 * The Suggest button of ProtoTap's similar styles, and what it finds: the
 * past styles closest to what is on the form, saved or not (30 Dec 2026).
 * None has to be picked. What is picked joins the list the search box fills,
 * and is yellow until it is approved, like any other.
 */
export default function SuggestSimilar({ form, onChange, disabled }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(null);
  const [picked, setPicked] = useState([]);
  const value = form.similar_style_past;

  const look = async () => {
    setBusy(true);
    try {
      const rows = await api.suggestSimilar({
        season: form.season,
        name: form.final_name || form.temporary_name,
        based_body: form.based_body,
        yarn_type: form.yarn_type,
        sleeve_category: form.sleeve_category,
        gauge: form.gauge,
        lebar_cm: num(form.lebar_cm),
        tinggi_cm: num(form.tinggi_cm),
      });
      setPicked([]); setFound(rows);
    } catch (e) {
      toast(e.message || 'Could not load the suggestions', 'error');
    } finally {
      setBusy(false);
    }
  };
  const toggle = (label) => setPicked((was) => (
    was.includes(label) ? was.filter((x) => x !== label) : [...was, label]));
  const done = () => {
    if (picked.length) onChange(picked.reduce(addSimilar, value));
    setFound(null);
  };
  const full = similarNames(value).length + picked.length >= SIMILAR_MAX;

  return (
    <>
      <button type="button" className="btn-chip sim-suggest" disabled={disabled || busy || !form.season}
        onClick={look}>
        <Lightbulb size={14} aria-hidden="true" /> {busy ? 'Looking…' : 'Suggest'}
      </button>
      <ConfirmDialog open={!!found} wide title="Suggested similar styles"
        message={found?.length
          ? 'The past styles closest to what you entered. Tick any you want, or none.'
          : 'No past style is close enough yet. Fill in the base body, or the yarn, gauge and sleeve, and try again.'}
        confirmLabel="Done" cancelLabel="Cancel" onConfirm={done} onCancel={() => setFound(null)}>
        {found?.length > 0 && (
          <ul className="sims-list">
            {found.map((m) => {
              const label = labelOf(m);
              const there = hasSimilar(value, label);
              const on = there || picked.includes(label);
              return (
                <li key={m.id}>
                  <button type="button" role="checkbox" aria-checked={on} aria-label={label}
                    className={`sims-row sim-option${on ? ' hl' : ''}`}
                    disabled={there || (full && !on)} onClick={() => toggle(label)}>
                    <span className="sim-option-box" aria-hidden="true">{on && <Check size={13} strokeWidth={3} />}</span>
                    <span className="sim-photo">
                      {m.image_path
                        ? <img src={m.image_path} alt="" loading="lazy" decoding="async" />
                        : <span aria-hidden="true">No photo</span>}
                    </span>
                    <span className="sims-main">
                      <span className="sims-name">{label}</span>
                      <span className="sim-chips">
                        {m.on.map((k) => (
                          <span key={k} className={`sim-chip is-${k}`}>
                            {k === 'icons' ? `Icon: ${m.shared_icons.join(', ')}` : SHARED[k]}
                          </span>
                        ))}
                        {there && <span className="sim-tag is-current">In the list</span>}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </ConfirmDialog>
    </>
  );
}
