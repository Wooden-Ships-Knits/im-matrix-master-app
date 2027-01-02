import { useState } from 'react';
import { Check } from 'lucide-react';
import { Panel } from '../components/ui.jsx';
import { TAGS_MAX, TAG_LONGEST, tagList, tagsOffered, toggleTag } from '../othertags.js';

/**
 * The tags under Other: press one to put it on the style or take it off,
 * or type one that is not there yet. In the style editor, and on a Matrix
 * card in the panel below.
 *
 * `offered` is the tags of every style, so a word is picked rather than
 * spelled again. `typed` is the box's text, held by the caller: the panel
 * saves a word that was typed and never added.
 */
export default function OtherTags({ value, onChange, offered = [], typed, onTyped }) {
  const on = tagList(value);
  const full = on.length >= TAGS_MAX;
  const words = tagList(typed);
  const shown = tagsOffered([...offered, value])
    .filter((t) => on.includes(t) || !words.length || words.some((w) => t.includes(w)));
  const fresh = words.filter((w) => !on.includes(w));
  const add = () => {
    if (!fresh.length) return;
    onChange(tagList([...on, ...fresh].join('\n')).slice(0, TAGS_MAX).join('\n'));
    onTyped('');
  };
  return (
    <div className="tags">
      <div className="tags-type">
        <input className="input" value={typed} disabled={full}
          maxLength={TAG_LONGEST} aria-label="Type a tag"
          placeholder={full ? 'The list is full' : 'Type a tag, or pick below'}
          onChange={(e) => onTyped(e.target.value.toUpperCase())}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" className="btn-ghost" disabled={!fresh.length || full} onClick={add}>Add</button>
      </div>
      <div className="tags-all" role="group" aria-label="Tags">
        {shown.map((t) => {
          const is = on.includes(t);
          return (
            <button type="button" key={t} aria-pressed={is} disabled={full && !is}
              className={`tag-pick${is ? ' on' : ''}`} onClick={() => onChange(toggleTag(value, t))}>
              {is && <Check size={13} strokeWidth={3} aria-hidden="true" />}{t}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The same for one card of the Matrix, saved with the button. */
export function OtherTagsPanel({ style, offered, onSave, onClose }) {
  const [value, setValue] = useState(tagList(style.other_tags).join('\n'));
  const [typed, setTyped] = useState('');
  const save = () => {
    const next = tagList(`${value}\n${typed}`).slice(0, TAGS_MAX).join('\n');
    onClose();
    onSave(next);
  };
  return (
    <Panel label={`Other tags of ${style.name}`} onClose={onClose}>
      <h3>{style.name}</h3>
      <p className="tags-why">What the name does not say, like FAIR ISLE or FLAG. The Other filter finds the style by it.</p>
      <OtherTags value={value} onChange={setValue} offered={offered}
        typed={typed} onTyped={setTyped} />
      <div className="dialog-actions">
        <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-save" onClick={save}>Save</button>
      </div>
    </Panel>
  );
}
