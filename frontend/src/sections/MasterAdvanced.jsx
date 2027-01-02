import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, CalendarClock, Check, Circle, CircleCheck, CircleDashed, CircleOff, CircleX,
  Clock, Minus, Ruler, X,
} from 'lucide-react';
import { Panel } from '../components/ui.jsx';
import {
  bandsOf, countsOf, groupItems, itemOf, monthOf, monthsOf, passes, say, textOf,
} from '../masterdata.js';

/**
 * Master Data as styles rather than rows: how many colours stand where, when
 * they come out, and for each colour what is done and what is late.
 *
 * Everything on it narrows the list below: a tile, a month. A colour opens
 * all its columns, in the sheet's own sections.
 */
const TILES = [
  { key: 'live', label: 'On the site', Icon: CircleCheck },
  { key: 'planned', label: 'Coming', Icon: CalendarClock },
  { key: 'undated', label: 'No release date', Icon: CircleDashed },
  { key: 'late', label: 'Late work', Icon: AlertTriangle },
  { key: 'missing', label: 'No length or width', Icon: Ruler },
  { key: 'off', label: 'Not on the site', Icon: CircleOff },
  { key: 'cancelled', label: 'Cancelled', Icon: CircleX },
];
const STAGE = Object.fromEntries(TILES.map((x) => [x.key, x]));

const JOB_NAMES = { video: { label: 'Video' }, cc: { label: 'Colour correct' },
  fp: { label: 'Full price' }, sale: { label: 'Sale' } };
const STATES = {
  done: { label: 'Done', Icon: Check }, late: { label: 'Late', Icon: AlertTriangle },
  going: { label: 'Going', Icon: Clock }, todo: { label: 'To do', Icon: Circle },
  none: { label: 'Not needed', Icon: Minus },
};

const GROUPS = [{ key: 'style', label: 'By style' }, { key: 'release', label: 'By release date' }];
const s = (n) => (n === 1 ? '' : 's');

// Drawn a page at a time: a season is four hundred cards with photos.
const PAGE = 40;

function Stage({ item }) {
  if (!item.stage) return null;
  const { label, Icon } = STAGE[item.stage];
  return (
    <span className={`md-stage is-${item.stage}`}>
      <Icon size={13} aria-hidden="true" /> {label}
      {/* The sheet's own word: "fixed inv", "sale sample". */}
      {item.stage === 'live' && item.status && <em>{item.status}</em>}
    </span>
  );
}

function Job({ job }) {
  const { label, Icon } = STATES[job.state];
  const target = say(job.target);
  const actual = say(job.actual);
  const tip = [JOB_NAMES[job.key].label, label, job.pic, target && `Target ${target}`,
    actual && `Actual ${actual}`].filter(Boolean).join(' · ');
  // Who has it: only while somebody still has to do it.
  const who = (job.state === 'late' || job.state === 'going') && job.pic ? job.pic : '';
  return (
    <span className={`md-job is-${job.state}`} title={tip}>
      <Icon size={13} aria-hidden="true" /> {label}{who && <em>{who}</em>}
    </span>
  );
}

function Thumb({ src, name }) {
  return src
    ? <img className="md-thumb" src={src} alt={name} loading="lazy" decoding="async" />
    : <span className="md-thumb is-empty" role="img" aria-label="No photo" />;
}

function Card({ group, by, jobs, staged, onOpen }) {
  const [first] = group.items;
  const cover = group.items.find((i) => i.row.photo && !i.row.style_photo) || group.items.find((i) => i.row.photo);
  const linked = group.items.find((i) => i.row.style_id);
  const prices = (key) => [...new Set(group.items.map((i) => i[key]).filter(Boolean))].slice(0, 3).join(', ');
  const isStyle = by === 'style';
  const [full, sale] = [prices('fullPrice'), prices('salePrice')];
  return (
    <section className={`card md-card${isStyle ? '' : ' is-day'}`}>
      {isStyle && (
        <div className="md-cover">
          {cover ? <img src={cover.row.photo} alt={first.name} loading="lazy" decoding="async" />
            : <span className="md-nophoto">No photo</span>}
        </div>
      )}
      <div className="md-body">
        <header className="md-head">
          <h3>{isStyle
            ? (linked ? <Link to={`/edit/${linked.row.style_id}`}>{first.name}</Link> : first.name)
            : (group.key ? say(group.key) : 'No release date')}</h3>
          {isStyle ? (
            <p className="md-facts">
              {[...new Set([first.code, first.collection, first.yarn])].filter(Boolean).map((x) => <span key={x}>{x}</span>)}
              {full && <span>Full price <b>{full}</b></span>}
              {sale && <span>Sale <b>{sale}</b></span>}
            </p>
          ) : <p className="md-facts"><span>{group.items.length} colour{s(group.items.length)}</span></p>}
        </header>
        <div className="md-scroll">
          <table className="md-colours">
            <thead>
              <tr>
                <th scope="col">Colour</th>
                {staged && <th scope="col">Status</th>}
                {staged && isStyle && <th scope="col">Release</th>}
                {staged && <th scope="col" className="num">Stock</th>}
                {staged && <th scope="col" className="num">Samples</th>}
                {jobs.map((k) => <th scope="col" key={k}>{JOB_NAMES[k].label}</th>)}
                {!staged && <th scope="col">Length and width</th>}
              </tr>
            </thead>
            <tbody>
              {group.items.map((i) => (
                <tr key={i.row.n} onClick={() => onOpen(i)}>
                  <th scope="row">
                    <span className="md-name">
                      <Thumb src={i.row.style_photo ? null : i.row.photo} name={i.colour} />
                      <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(i); }}>
                        {!isStyle && <small>{i.name}</small>}
                        {i.colour || '—'}
                      </button>
                    </span>
                  </th>
                  {staged && <td><Stage item={i} /></td>}
                  {staged && isStyle && <td className="md-day">{say(i.release) || '—'}</td>}
                  {staged && <td className="num">{i.stock || '—'}</td>}
                  {staged && <td className="num">{i.samples || '—'}</td>}
                  {i.jobs.map((j) => <td key={j.key}><Job job={j} /></td>)}
                  {!staged && (
                    <td>{i.missing
                      ? <span className="md-job is-late"><Ruler size={13} aria-hidden="true" /> Missing</span>
                      : <span className="md-job is-done"><Check size={13} aria-hidden="true" /> Filled in</span>}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/** One colour, every column that says something, in the sheet's sections. */
function Detail({ item, columns, onClose }) {
  const title = `${item.name} · ${item.colour}`;
  const sections = useMemo(() => {
    let at = 0;
    return bandsOf(columns).map((b) => {
      const mine = columns.slice(at, at + b.span).map((c, k) => ({ c, text: textOf(item.row, at + k) }))
        .filter(({ c, text }) => !c.rule && text && !text.startsWith('#'));
      at += b.span;
      return { ...b, mine };
    }).filter((b) => b.mine.length);
  }, [item, columns]);
  return (
    <Panel label={title} onClose={onClose} className="md-detail">
      <button type="button" className="md-shut" aria-label="Close" onClick={onClose}><X size={18} /></button>
      <div className="md-detail-top">
        {item.row.photo && <img src={item.row.photo} alt={title} />}
        <div>
          <h3>{item.name}</h3>
          <p className="md-detail-colour">{item.colour}</p>
          <Stage item={item} />
          {item.row.style_photo && <p className="muted">This colour has no photo of its own. The photo is the style's.</p>}
          {item.row.style_id
            ? <p><Link to={`/edit/${item.row.style_id}`}>Open the style</Link></p>
            : <p className="muted">This style is not in the app.</p>}
        </div>
      </div>
      <div className="md-sections">
        {sections.map((b) => (
          <section key={b.key}>
            {b.label && <h4>{b.label}</h4>}
            <dl>
              {b.mine.map(({ c, text }) => (
                <div key={c.key}><dt>{c.label}</dt><dd>{text}</dd></div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Panel>
  );
}

export default function MasterAdvanced({ columns, rows, fields, today, onScreen }) {
  const [filter, setFilter] = useState('');
  const [month, setMonth] = useState('');
  const [by, setBy] = useState('style');
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState(null);

  const items = useMemo(() => rows.map((r) => itemOf(r, fields, today)), [rows, fields, today]);
  const staged = fields.status !== undefined;
  const counts = useMemo(() => countsOf(items), [items]);
  // The strip counts what the tile left, so the two read together.
  const passed = useMemo(() => items.filter((i) => passes(i, filter)), [items, filter]);
  const months = useMemo(() => monthsOf(passed), [passed]);
  const inMonth = months.some((m) => m.key === month) ? month : '';
  const shown = useMemo(() => (inMonth
    ? passed.filter((i) => i.stage !== 'cancelled' && i.release.startsWith(inMonth)) : passed), [passed, inMonth]);
  const groups = useMemo(() => groupItems(shown, staged ? by : 'style'), [shown, by, staged]);
  const styles = new Set(shown.map((i) => i.name)).size;
  const most = Math.max(1, ...months.map((m) => m.count));
  const jobs = items[0]?.jobs.map((j) => j.key) || [];

  useEffect(() => { onScreen({ columns, rows: shown.map((i) => i.row) }); }, [columns, shown, onScreen]);
  useEffect(() => { setLimit(PAGE); }, [groups]);

  // The next page is drawn when the end of this one is close.
  const end = useRef(null);
  const more = groups.length > limit;
  useEffect(() => {
    if (!more || !end.current) return undefined;
    const eye = new IntersectionObserver((seen) => {
      if (seen.some((e) => e.isIntersecting)) setLimit((n) => n + PAGE);
    }, { rootMargin: '900px' });
    eye.observe(end.current);
    return () => eye.disconnect();
  }, [more, limit]);

  return (
    <div className="md-adv">
      <div className="md-tiles" role="group" aria-label="Show only">
        <button type="button" className="md-tile" aria-pressed={!filter} onClick={() => setFilter('')}>
          <b>{items.length}</b><span>All colours</span>
        </button>
        {TILES.filter(({ key }) => staged || key === 'missing').map(({ key, label, Icon }) => (
          <button key={key} type="button" className={`md-tile is-${key}`} aria-pressed={filter === key}
            onClick={() => setFilter(filter === key ? '' : key)}>
            <b>{counts[key]}</b><span><Icon size={14} aria-hidden="true" /> {label}</span>
          </button>
        ))}
      </div>

      {months.length > 1 && (
        <section className="card md-strip">
          <h3>Colours released each month</h3>
          <div className="md-bars" role="group" aria-label="Colours released each month">
            {months.map((m) => (
              <button key={m.key} type="button" className="md-bar" aria-pressed={inMonth === m.key}
                disabled={!m.count} title={`${monthOf(m.key)}: ${m.count} colour${s(m.count)}`}
                onClick={() => setMonth(inMonth === m.key ? '' : m.key)}>
                <b>{m.count || ''}</b>
                <i style={{ height: `${Math.round((m.count / most) * 72)}px` }} />
                <span>{monthOf(m.key)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="md-by">
        {staged && (
          <div className="seg" role="group" aria-label="Group by">
            {GROUPS.map(({ key, label }) => (
              <button key={key} type="button" className={`seg-btn${by === key ? ' on' : ''}`}
                aria-pressed={by === key} onClick={() => setBy(key)}>{label}</button>
            ))}
          </div>
        )}
        {(filter || inMonth) && (
          <button type="button" className="btn-chip ims-clear" onClick={() => { setFilter(''); setMonth(''); }}>
            <X size={14} /> Show all colours
          </button>
        )}
        <p className="result-count ims-count">
          {shown.length} colour{s(shown.length)} in {styles} style{s(styles)}
        </p>
      </div>

      {groups.slice(0, limit).map((g) => (
        <Card key={g.key || 'none'} group={g} by={staged ? by : 'style'} jobs={jobs} staged={staged} onOpen={setOpen} />
      ))}
      {more && <div ref={end} className="spinner" aria-label="Loading" />}
      {groups.length === 0 && <p className="muted ims-none">Nothing in this season answers to that.</p>}
      {open && <Detail item={open} columns={columns} onClose={() => setOpen(null)} />}
    </div>
  );
}
