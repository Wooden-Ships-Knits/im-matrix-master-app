import { useMemo, useState } from 'react';
import { ChevronDown, Shirt } from 'lucide-react';
import { compare } from '../attrs.js';
import { ALL_PARTS, IMPORT_PARTS, partsLabel, togglePart } from '../importParts.js';

/**
 * A past season's styles with a tick box each, and what each one brings.
 *
 * Two dialogs draw this: the import of many styles into a season that
 * exists (ImportMany, 15 Dec 2026) and a new season made as a copy of a
 * past one (NewSeason, the same day: "when creating a new seasons add
 * choice to copy information from the past seasons"). One list, so the two
 * cannot come to tick, show or send different things.
 *
 * `picked` is {id: null | parts}: null brings the shared parts, a list is
 * that style's own (importParts.importItems). A style whose garment the
 * target season has already (`already`) is shown and cannot be ticked —
 * copied again, it would be on the sheet twice.
 */
export function StyleList({
  rows, failed, source, season, query, picked, setPicked, shared, busy,
}) {
  const [open, setOpen] = useState(null);

  const groups = useMemo(() => {
    const q = query.trim().toUpperCase();
    const out = new Map();
    for (const r of rows || []) {
      if (q && !r.name.toUpperCase().includes(q)
          && !(r.collection || '').toUpperCase().includes(q)) continue;
      const key = r.collection || 'No collection';
      if (!out.has(key)) out.set(key, []);
      out.get(key).push(r);
    }
    // A to Z on screen. `rows` keeps the Matrix's order, because the copies
    // are made in it and the new season's sheet follows that.
    for (const list of out.values()) list.sort((a, b) => compare(a.name, b.name));
    return [...out];
  }, [rows, query]);

  const isOn = (id) => Object.prototype.hasOwnProperty.call(picked, id);
  const flip = (id) => setPicked((was) => {
    const next = { ...was };
    if (isOn(id)) delete next[id]; else next[id] = null;
    return next;
  });
  const setOwn = (id, parts) => setPicked((was) => ({ ...was, [id]: parts }));
  // The styles that can be picked, all on — or all off when every one of
  // them is on already. For one collection, or for every one on screen.
  const pickAll = (list) => {
    const free = list.filter((r) => !r.already);
    const allOn = free.every((r) => isOn(r.id));
    setPicked((was) => {
      const next = { ...was };
      free.forEach((r) => { if (allOn) delete next[r.id]; else if (!(r.id in next)) next[r.id] = null; });
      return next;
    });
  };
  const shown = groups.flatMap(([, list]) => list);
  const shownFree = shown.filter((r) => !r.already);
  const shownAllOn = shownFree.length > 0 && shownFree.every((r) => isOn(r.id));

  return (
    <div className="im-list" aria-busy={rows === null}>
      {rows === null && !failed && <p className="import-hint">Loading {source}…</p>}
      {failed && <p className="import-error" role="alert">{failed}</p>}
      {rows && !failed && rows.length === 0 && (
        <p className="import-hint">{source} has no styles.</p>
      )}
      {rows && rows.length > 0 && groups.length === 0 && (
        <p className="import-hint">Nothing in {source} matches that.</p>
      )}
      {shownFree.length > 1 && (
        <div className="im-all">
          <button type="button" className="import-parts-all" disabled={busy}
            onClick={() => pickAll(shown)}>
            {shownAllOn ? `Untick all ${shownFree.length}` : `Tick all ${shownFree.length}`}
          </button>
        </div>
      )}
      {groups.map(([name, list]) => {
        const free = list.filter((r) => !r.already);
        const allOn = free.length > 0 && free.every((r) => isOn(r.id));
        return (
          <section key={name} className="im-group">
            <header className="im-group-head">
              <strong>{name}</strong>
              <span>{list.length}</span>
              {free.length > 0 && (
                <button type="button" className="import-parts-all" disabled={busy}
                  onClick={() => pickAll(list)}>
                  {allOn ? 'Untick all' : `Tick all ${free.length}`}
                </button>
              )}
            </header>
            <ul>
              {list.map((r) => {
                const on = isOn(r.id);
                const parts = picked[r.id] ?? shared;
                return (
                  <li key={r.id} className={`im-row${on ? ' on' : ''}${r.already ? ' had' : ''}`}>
                    <label className="im-pick">
                      <input type="checkbox" checked={on}
                        disabled={Boolean(r.already) || busy}
                        onChange={() => flip(r.id)} />
                      <span className="import-thumb">
                        {r.image_path
                          ? <img src={r.image_path} alt="" loading="lazy" />
                          : <Shirt size={16} aria-hidden="true" />}
                      </span>
                      <span className="im-name">
                        <strong>{r.name}</strong>
                        <small>
                          {r.already
                            ? `Already in ${season}${r.already !== r.name ? ` as ${r.already}` : ''}`
                            : `${r.colorway_count || 'no'} colour${r.colorway_count === 1 ? '' : 's'}`}
                          {r.status === 'draft' ? ' · draft' : ''}
                        </small>
                      </span>
                    </label>
                    {on && (
                      <button type="button"
                        className={`im-parts-btn${picked[r.id] ? ' own' : ''}`}
                        aria-expanded={open === r.id} disabled={busy}
                        title="What this style brings"
                        onClick={() => setOpen(open === r.id ? null : r.id)}>
                        {partsLabel(parts)}
                        <ChevronDown size={14} aria-hidden="true" />
                      </button>
                    )}
                    {on && open === r.id && (
                      <div className="im-row-parts">
                        {IMPORT_PARTS.map((p) => (
                          <label key={p.key} className="im-chip" title={p.says}>
                            <input type="checkbox" checked={parts.includes(p.key)}
                              onChange={() => setOwn(r.id, togglePart(parts, p.key))} />
                            {p.label}
                          </label>
                        ))}
                        {picked[r.id] && (
                          <button type="button" className="import-parts-all"
                            onClick={() => setOwn(r.id, null)}>
                            Same as the rest
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** The nine parts, for every style ticked that was not given its own. */
export function PartsBoxes({ value, onChange, busy, legend = 'What they bring' }) {
  return (
    <fieldset className="import-parts" disabled={busy}>
      <legend>
        <span>{legend}</span>
        <button type="button" className="import-parts-all"
          onClick={() => onChange(ALL_PARTS)}>All</button>
        <button type="button" className="import-parts-all"
          onClick={() => onChange([])}>None</button>
      </legend>
      {IMPORT_PARTS.map((p) => (
        <label key={p.key} className="import-part">
          <input type="checkbox" checked={value.includes(p.key)}
            onChange={() => onChange(togglePart(value, p.key))} />
          <span>
            <strong>{p.label}</strong>
            <small>{p.says}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
