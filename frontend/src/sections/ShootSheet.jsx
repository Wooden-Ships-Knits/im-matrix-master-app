import { useState } from 'react';
import { Check, ImagePlus, Shirt, Star } from 'lucide-react';
import { Panel } from '../components/ui.jsx';
import { CHANNEL_MARK, RepeatDots, byZone, penOf } from './SheetCard.jsx';
import { colorwayPhoto } from '../photo.js';
import { isTbd } from '../tbd.js';
import { plyBadge, yarnBadge } from '../yarn.js';
import { seasonName } from '../season.js';
import {
  SHOOT_KINDS, SHOOT_MARKS, SHOOT_MODELS, SHOOT_NOTE_LONGEST, SHOOT_TURNS, isPlanned, planOf,
  samePlan, shootAsked, shootKept, tidyPlan, toggleMark, toggleModel, toggleTurn,
} from '../shoot.js';

/**
 * The Shoot Matrix, laid out as the workbook has it (2 Jan 2027: "let's bring
 * back shoot matrix"): a style to a column under the Matrix Master's number,
 * and a picture for every colour with how it is to be photographed drawn on
 * it. A circle round a picture is a shoot, pink for quick and blue for
 * regular; the letters are who wears it.
 */
const today = () => new Date().toLocaleDateString('en-GB',
  { day: '2-digit', month: 'long', year: 'numeric' }).replace(/ /g, ' - ');
const firstOf = (style, colour) => colour === style.colorways?.[0];
export const shotOf = (style, colour) => colorwayPhoto(
  style.colorway_photos?.[colour], firstOf(style, colour), style.image_path);
// One flag per picture, and the first colour's picture is the style's own.
export const needsShot = (style, colour) => !!(firstOf(style, colour)
  ? style.needs_photo : style.colorway_needs_photo?.[colour]);

function Who({ m }) {
  return (
    <>
      <span className={`sh-who${m.later ? ' is-later' : ''}`}>{m.who}{m.quick && 'Q'}</span>
      {m.again && <span className="sh-who is-again">{m.who}</span>}
    </>
  );
}

/** The marks over a picture. None of them is pressed: the picture is. */
function Marks({ plan, need }) {
  const has = (k) => (plan.marks || []).includes(k);
  return (
    <>
      {need && <span className="sy-wanted">NEED NEW PHOTO</span>}
      {(plan.models || plan.marks) && (
        <span className="sh-marks" translate="no">
          {(plan.models || []).map((m) => <Who key={m.who} m={m} />)}
          {has('cc') && <span className="sh-who is-cc">CC</span>}
          {has('ai') && <span className="sh-ai">AI</span>}
          {has('have') && <Check className="sh-have" size={34} strokeWidth={4} aria-label="Already have image" />}
        </span>
      )}
      {plan.note && (
        <span className={`sh-note${/^TBD\b/.test(plan.note) ? ' is-tbd' : ''}`} translate="no"
          title={plan.note}>{plan.note}</span>
      )}
      {plan.kind && <span className={`sh-ring is-${plan.kind}`} />}
      {(has('best') || has('video')) && (
        <span className="sh-stars">
          {has('best') && <Star className="sh-best" size={17} aria-label="Best for CC" />}
          {has('video') && <Star className="sh-video" size={17} aria-label="Video only" />}
        </span>
      )}
    </>
  );
}

function Shot({ style, colour, plan, need }) {
  const src = shotOf(style, colour);
  return (
    <>
      <span className="sh-pic">
        {src ? <img src={src} alt={`${style.name} in ${colour}`} loading="lazy" decoding="async" />
          : <span className="sy-empty"><Shirt size={28} strokeWidth={1.3} /></span>}
      </span>
      <Marks plan={plan} need={need} />
    </>
  );
}

// Set from here and not as a named page: given one, Chrome ends the page
// under the first row of pictures.
const PAPER = '@page{margin:8mm}';

const KEY = [
  [<span className="sh-dot is-quick" />, 'Quick shoot'],
  [<span className="sh-dot is-regular" />, 'Regular shoot'],
  ...SHOOT_MODELS.map((m) => [<b className="sh-who">{m.key}</b>, m.label]),
  [<b className="sh-who">Q</b>, 'Quick shot'],
  [<b className="sh-who is-later">M</b>, 'Planning for another season'],
  [<b className="sh-who is-again">M</b>, 'To reshoot'],
  [<b className="sh-who is-cc">CC</b>, 'Color correct'],
  [<b className="sh-ai">AI</b>, 'Plan for AI'],
  [<Check className="sh-have" size={18} strokeWidth={4} />, 'Already have image'],
  [<Star className="sh-best" size={16} />, 'Best for CC'],
  [<Star className="sh-video" size={16} />, 'Video only'],
  [<span className="sheet-next-dot sy on" />, 'Repeat in SY'],
  [<span className="sheet-next-dot whs on" />, 'Repeat in 000'],
  [<span className="sheet-next-dot" />, 'No repeat in SY / 000'],
  [<span className="sheet-next-dot whs on ring-orange" />, 'Ran in the two previous seasons'],
  [<b className="pen-green">Aa</b>, 'New color'],
  [<b>Aa</b>, 'Repeat color'],
  [<b className="pen-magenta">Aa</b>, '000 new color'],
  [<b className="pen-lightpink">Aa</b>, '000 repeat color'],
];

/** What the marks mean. Once on screen, and at the head of every page printed. */
function ShootKey() {
  return (
    <ul className="sh-key" aria-label="What the marks mean">
      {KEY.map(([mark, said]) => <li key={said}><i aria-hidden="true">{mark}</i><span>{said}</span></li>)}
    </ul>
  );
}

export default function ShootSheet({ groups, season, asked, peek, onOpen, onPlan }) {
  const blocks = groups.map((g) => ({
    ...g,
    styles: g.items.map((r) => {
      const bands = byZone(r);
      // The card's own order: the reps' colours, then the rest.
      return { r, colours: [...bands.sample, ...bands.main, ...bands.extra].filter((c) => shootKept(
        { plan: planOf(r, c), need: needsShot(r, c), photo: shotOf(r, c) }, asked)) };
    }).filter((x) => x.colours.length),
  })).filter((g) => g.styles.length);
  if (!blocks.length) {
    return groups.length > 0 && (
      <section className="card card-pad"><p className="card-sub">
        {shootAsked(asked) ? 'No color answers the filter.' : 'No colors here yet.'}
      </p></section>
    );
  }
  const sheets = blocks.map((g) => {
    const plans = g.styles.flatMap((x) => x.colours.map((c) => planOf(x.r, c)));
    const count = (kind) => plans.filter((p) => p.kind === kind).length;
    return (
      <section className="card mx-sheet sh-block" key={g.name}>
        <div className="mx-layout-head">
          <h3 className="card-title">
            <span className="sh-paper">{seasonName(season)} {'\u2013'} </span>{g.name}
            <span className="sh-paper"> {'\u2013'} Shoot Matrix</span>
          </h3>
          <span className="result-count">
            {plans.length} color{plans.length === 1 ? '' : 's'}
            {' · '}{count('quick')} quick shoot
            {' · '}{count('regular')} regular shoot
            {' · '}{plans.filter((p) => !isPlanned(p)).length} with nothing planned
          </span>
          <span className="sh-paper result-count">Printed {today()}</span>
        </div>
        <ShootKey />
        <div className="sh-grid">
          {g.styles.map(({ r, colours }) => {
            const badges = [yarnBadge(r.name, r.yarn_type, r.name_temporary),
              plyBadge(r.name, r.name_temporary, r.ply)];
            return (
              <div className={`sh-style${r.locked ? ' is-locked' : ''}`} key={r.id} data-style-id={r.id}>
                {/* The Master's number, in the Master's own cell: filled pink
                    for 000 only, red for SY only, gray when locked. */}
                <div className={`sheet-index idx-${CHANNEL_MARK[r.whs_channel] || 'none'}`}
                  title={r.name}>{g.numbers[r.id]}</div>
                <RepeatDots s={r} />
                {colours.map((c, at) => {
                  const plan = planOf(r, c);
                  const src = shotOf(r, c);
                  const pen = penOf(r, c);
                  const shot = <Shot style={r} colour={c} plan={plan} need={needsShot(r, c)} />;
                  return (
                    <figure className="sh-cell" key={c}>
                      {onPlan ? (
                        <button type="button" className="sh-shot" onClick={() => onPlan(r, c)}
                          aria-label={`Mark ${r.name} in ${c}`}>{shot}</button>
                      ) : (
                        <div className={`sh-shot${src ? ' can-see' : ''}`}
                          onClick={src ? () => peek.show({ src, label: `${r.name} · ${c}`, style: r,
                            colour: r.colorway_photos?.[c] ? c : null }) : undefined}>{shot}</div>
                      )}
                      {at === 0 && (
                        <>
                          <span className="sh-badges">
                            {badges[0] && <span className="sy-badge yarn">{badges[0]}</span>}
                            {badges[1] && (
                              <span className={`sy-badge ${badges[1] === 'CHUNKY' ? 'chunky' : 'ply'}`}>{badges[1]}</span>
                            )}
                          </span>
                          <button type="button" className="sh-name" title={`Open ${r.name}`}
                            onClick={() => onOpen(r)}>{r.name}</button>
                        </>
                      )}
                      <figcaption className={`sh-color${isTbd(c) ? ' tbd' : ''}${pen ? ` pen-${pen}` : ''}`}>
                        {c}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>
    );
  });
  return <><style>{PAPER}</style>{sheets}</>;
}

function Pick({ on, onPick, title, children }) {
  return (
    <button type="button" className={`tag-pick${on ? ' on' : ''}`} aria-pressed={on} title={title} onClick={onPick}>
      {on && <Check size={13} strokeWidth={3} aria-hidden="true" />}{children}
    </button>
  );
}

/** One picture's marks, drawn on it as they are picked, saved together. */
export function ShootPanel({ style, colour, onSave, onPhoto, onSee, onClose }) {
  const was = planOf(style, colour);
  const wasNeed = needsShot(style, colour);
  const [plan, setPlan] = useState({ note: '', ...was });
  const [need, setNeed] = useState(wasNeed);
  const src = shotOf(style, colour);
  const changed = need !== wasNeed || !samePlan(plan, was);
  return (
    <Panel label={`Shoot marks of ${style.name} in ${colour}`} onClose={onClose} className="sh-panel">
      <div className="sh-panel-pic">
        <div className="sh-shot"><Shot style={style} colour={colour} plan={tidyPlan(plan)} need={need} /></div>
        {src && <button type="button" className="btn-ghost" onClick={onSee}>See the photo</button>}
        <button type="button" className="btn-ghost" onClick={onPhoto}>
          <ImagePlus size={15} aria-hidden="true" /> {style.colorway_photos?.[colour] ? 'Replace' : 'Add photo'}
        </button>
      </div>
      <div className="sh-panel-say">
        <h3 translate="no">{style.name}</h3>
        <p className="sh-panel-color" translate="no">{colour}</p>
        <h4>Shoot</h4>
        <div className="sh-picks" role="group" aria-label="Shoot">
          {SHOOT_KINDS.map((k) => (
            <Pick key={k.key} on={plan.kind === k.key}
              onPick={() => setPlan({ ...plan, kind: plan.kind === k.key ? null : k.key })}>{k.label}</Pick>
          ))}
        </div>
        <h4>Model</h4>
        <div className="sh-picks" role="group" aria-label="Model">
          {SHOOT_MODELS.map((m) => (
            <Pick key={m.key} on={(plan.models || []).some((x) => x.who === m.key)}
              onPick={() => setPlan(toggleModel(plan, m.key))}>{m.label}</Pick>
          ))}
        </div>
        {(plan.models || []).map((m) => {
          const name = SHOOT_MODELS.find((x) => x.key === m.who)?.label || m.who;
          return (
            <div className="sh-picks sh-turns" role="group" aria-label={name} key={m.who}>
              <b translate="no">{name}</b>
              {SHOOT_TURNS.map((t) => (
                <Pick key={t.key} on={!!m[t.key]} onPick={() => setPlan(toggleTurn(plan, m.who, t.key))}>{t.label}</Pick>
              ))}
            </div>
          );
        })}
        <h4>Marks</h4>
        <div className="sh-picks" role="group" aria-label="Marks">
          {SHOOT_MARKS.map((m) => (
            <Pick key={m.key} title={m.title} on={(plan.marks || []).includes(m.key)}
              onPick={() => setPlan(toggleMark(plan, m.key))}>{m.label}</Pick>
          ))}
          <Pick on={need} onPick={() => setNeed(!need)}>Need new photo</Pick>
        </div>
        <h4>Note</h4>
        <input className="input" value={plan.note} maxLength={SHOOT_NOTE_LONGEST} aria-label="Note"
          placeholder="e.g. CC FROM MINK"
          onChange={(e) => setPlan({ ...plan, note: e.target.value.toUpperCase() })}
          onKeyDown={(e) => { if (e.key === 'Enter' && changed) onSave(tidyPlan(plan), need); }} />
        <div className="dialog-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-save" disabled={!changed}
            onClick={() => onSave(tidyPlan(plan), need)}>Save</button>
        </div>
      </div>
    </Panel>
  );
}
