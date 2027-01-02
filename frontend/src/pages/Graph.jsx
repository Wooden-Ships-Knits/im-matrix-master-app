import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { api } from '../api.js';
import BandRight from '../components/BandRight.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import Wordmark from '../components/Wordmark.jsx';
import { KINDS, LOOK, linkedTo, mostLinked, pictureOf, search } from '../graphview.js';
import GraphPicture, { Shape, linksOf } from '../sections/GraphPicture.jsx';
import { useSeason } from '../season.js';

/**
 * The graph: the map Claude finds its way with, drawn (31 Dec 2026: "can i
 * see where is graph stored and the visualization of it").
 *
 * It is made from the app's own tables when somebody asks
 * (backend/app/assistant/graph.py) and stored nowhere, so there is nothing to
 * edit here and nothing to keep in step. One season at a time: all of them at
 * once are 5,600 things, and a picture of that is a ball of wool.
 */
const FEW = 12;
const number = (n) => n.toLocaleString('en-US');

function Things({ picture, list, onPick, counts }) {
  return (
    <ul className="gr-list">
      {list.map((i) => (
        <li key={i}>
          <button type="button" onClick={() => onPick(i)}>
            <Shape kind={picture.things[i].kind} />
            <span>{picture.things[i].name}</span>
            {counts && <em>{picture.near[i].length}</em>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A list of which the rest is one press away. */
function Some({ list, ...rest }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <Things list={all ? list : list.slice(0, FEW)} {...rest} />
      {!all && list.length > FEW && (
        <button type="button" className="ask-link" onClick={() => setAll(true)}>
          Show all {list.length}
        </button>
      )}
    </>
  );
}

/** One thing and what it is linked to: what Claude reads when it looks here. */
function Thing({ picture, i, onPick }) {
  const head = useRef(null);
  const { id, kind, name } = picture.things[i];
  // The button that was pressed is gone, perhaps far down a long list: the
  // name comes into sight, and a keyboard goes on from there.
  useEffect(() => {
    head.current.focus({ preventScroll: true });
    head.current.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <>
      <div className="gr-head">
        <h2 ref={head} tabIndex={-1}>{name}</h2>
        <button type="button" className="icon-btn" title="Close" aria-label="Close"
          onClick={() => onPick(null)}><X size={18} /></button>
      </div>
      <p className="gr-kind"><Shape kind={kind} /> <span>{LOOK[kind].word} · {linksOf(picture.near[i].length)}</span></p>
      {kind === 'style' && <Link to={`/edit/${id.split(':')[1]}`}>Open the style</Link>}
      {linkedTo(picture, i).map((group) => (
        <section key={group.kind}>
          <h3>
            {group.list.length === 1 ? LOOK[group.kind].word
              : <>{LOOK[group.kind].label || LOOK[group.kind].word} <em>{group.list.length}</em></>}
          </h3>
          <Some picture={picture} list={group.list} onPick={onPick} />
        </section>
      ))}
    </>
  );
}

export default function Graph() {
  const season = useSeason();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(null);
  const [hidden, setHidden] = useState([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!season) return undefined;
    let live = true;
    setData(null); setError(''); setPicked(null); setQuery('');
    api.assistantGraph(season)
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setError(e.message || 'Could not load the graph'); });
    return () => { live = false; };
  }, [season]);

  const picture = useMemo(() => (data ? pictureOf(data) : null), [data]);
  const found = useMemo(() => (picture ? search(picture, query) : []), [picture, query]);
  const count = (kind) => picture.things.filter((t) => t.kind === kind).length;
  const pick = (i) => { setPicked(i); setQuery(''); };
  const toggle = (kind) => setHidden((now) => (
    now.includes(kind) ? now.filter((k) => k !== kind) : [...now, kind]));

  return (
    <>
      <header className="band mx-bar">
        <div className="band-row">
          <Wordmark />
          <div className="mx-sheets"><span className="card-title tab on">Graph</span></div>
          <SeasonTag /><BandRight />
        </div>
      </header>
      <main className="page ims-page gr-page">
        {!season && (
          <p className="result-count mx-waiting">
            No season chosen. Pick one on the <Link to="/">main menu</Link>.
          </p>
        )}
        {error && <section className="card card-pad"><p className="costing-missing">{error}</p></section>}
        {season && !data && !error && <div className="spinner" aria-label="Loading" />}
        {data && !data.things.length && (
          <p className="result-count mx-waiting">There is nothing in {season} yet.</p>
        )}
        {picture && !!data.things.length && (
          <>
            <div className="ims-toolbar">
              <input className="input ims-find" type="search" value={query}
                placeholder="Find a style, a colour, a yarn" aria-label="Find a style, a colour, a yarn"
                onChange={(e) => setQuery(e.target.value)} />
              <div className="gr-legend" role="group" aria-label="What is drawn">
                {KINDS.filter((k) => k.color).map(({ key, label }) => (
                  <button key={key} type="button" title="Show or hide" aria-pressed={!hidden.includes(key)}
                    onClick={() => toggle(key)}>
                    <Shape kind={key} /> <span>{label}</span> <em>{count(key)}</em>
                  </button>
                ))}
              </div>
            </div>
            <div className="gr-body">
              <GraphPicture picture={picture} hidden={hidden} picked={picked} onPick={pick}
                label={`${season}: ${number(data.things.length)} things and ${number(data.links.length)} links. The lists beside it say the same in words.`} />
              <aside className="card gr-side" aria-label="What is linked to what">
                {query.trim() ? (
                  <section>
                    <h3>Found <em>{found.length}</em></h3>
                    {!found.length && <p>Nothing in {season} has that name.</p>}
                    <Some key={query} picture={picture} list={found} onPick={pick} />
                  </section>
                ) : picked !== null ? (
                  <Thing key={picked} picture={picture} i={picked} onPick={pick} />
                ) : (
                  <>
                    <h2>How everything is linked</h2>
                    <p>
                      Every shape is one thing in {season}. A line means two of them belong together,
                      like a style and its yarn. The more links, the bigger. Press one to see its links.
                    </p>
                    <h3>What it is for</h3>
                    <p>
                      It is the map Claude uses: where to look, and what belongs to what. The figures come from
                      the app&apos;s tables.
                    </p>
                    <h3>Where it is stored</h3>
                    <p>
                      In no file. The server makes it from the app&apos;s data and keeps it in memory, at most
                      15 seconds behind. All seasons
                      together: {number(data.whole.things)} things, {number(data.whole.links)} links.
                    </p>
                    <h3>Most linked in {season}</h3>
                    <Things picture={picture} list={mostLinked(picture, 10)} onPick={pick} counts />
                  </>
                )}
              </aside>
            </div>
          </>
        )}
      </main>
    </>
  );
}
