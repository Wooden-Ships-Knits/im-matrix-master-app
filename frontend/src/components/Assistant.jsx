import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUp, Check, History, MessageCircle, Plus, Square, Trash2, X } from 'lucide-react';
import { api } from '../api.js';
import { placeOf, withCard, withEvent } from '../assistant.js';
import Markdown from '../markdown.jsx';
import { useSeason } from '../season.js';
import { ConfirmDialog } from './ui.jsx';

/**
 * Ask Claude, from any page (31 Dec 2026).
 *
 * It answers from the app's data (backend/app/assistant). It cannot save: a
 * change comes as a list of "was → now" with a Save button, and the save is
 * the person's, under their own account and in the edit history.
 *
 * Which chat was open is kept for this tab, so refreshing the page to see a
 * saved change does not lose the conversation that made it. The model somebody
 * chose is theirs to set (31 Dec 2026: "i want the user can really custom the
 * model"), so it stays on this computer until they choose another.
 */
const KEPT = 'im-master:assistant';
const MODEL = 'im-master:assistant-model';
const readKept = () => {
  try { return JSON.parse(window.sessionStorage.getItem(KEPT)) || {}; } catch { return {}; }
};
const writeKept = (kept) => {
  try { window.sessionStorage.setItem(KEPT, JSON.stringify(kept)); } catch { /* fine */ }
};
const readModel = () => {
  try { return window.localStorage.getItem(MODEL) || ''; } catch { return ''; }
};

/** A model in the list: its name, and what it costs next to the cheapest. */
const option = ({ id, name, line, newest, times }) => (
  <option key={id} value={id}>
    {!times ? `${name} · new, cost not known yet`
      : times === 1 ? `${name} · lowest cost`
        : newest && line === 'sonnet' ? `${name} · smarter, ${times}× the cost`
          : newest && line === 'opus' ? `${name} · smarter still, ${times}× the cost`
            : newest && line === 'fable' ? `${name} · smartest, ${times}× the cost`
              : `${name} · ${times}× the cost`}
  </option>
);

function Step({ step }) {
  const about = step?.about || '';
  if (!step) return <>Thinking…</>;
  if (step.tool === 'find') return <>Searching for {about}</>;
  if (step.tool === 'connect') return <>Finding how they are related</>;
  if (step.tool === 'table') return <>Going through the data</>;
  if (step.tool === 'propose_edits') return <>Preparing the changes</>;
  return <>Reading {about.replace(/^[^:]*:/, '')}</>;
}

function Card({ card, onAnswer }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const count = card.rows.reduce((n, r) => n + r.changes.length, 0);
  const answer = async (what) => {
    setBusy(true); setProblem('');
    try {
      const next = await what(card.id);
      if (next.again) setProblem('Somebody changed this in between. Read the new list, then save.');
      onAnswer(next);
    } catch (err) { setProblem(err.message); }
    setBusy(false);
  };
  return (
    <section className={`ask-card is-${card.status}`} aria-label="Changes to save">
      {card.rows.map((r) => (
        <div className="ask-style" key={r.style_id}>
          <a href={`#/edit/${r.style_id}`}>{r.name}</a> <span>{r.season}</span>
          <dl>
            {r.changes.map((c) => (
              <div key={c.field}>
                <dt>{c.field}</dt>
                <dd>
                  <del>{c.was || <i>(empty)</i>}</del> <span aria-hidden="true">→</span>{' '}
                  <ins>{c.now || <i>(empty)</i>}</ins>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      {problem && <p className="ask-problem" role="alert">{problem}</p>}
      {card.status === 'waiting' && (
        <div className="ask-do">
          <button type="button" className="btn btn-save" disabled={busy}
            onClick={() => answer(api.saveCard)}>
            {count === 1 ? 'Save 1 change' : `Save ${count} changes`}
          </button>
          <button type="button" className="btn btn-ghost" disabled={busy}
            onClick={() => answer(api.declineCard)}>
            No
          </button>
        </div>
      )}
      {card.status === 'declined' && <p className="ask-done">Not saved</p>}
      {card.status === 'saved' && (
        <p className="ask-done is-saved">
          <Check size={16} aria-hidden="true" /> Saved
          <button type="button" className="ask-link" onClick={() => window.location.reload()}>
            Refresh this page to see it
          </button>
        </p>
      )}
    </section>
  );
}

export default function Assistant() {
  const { pathname } = useLocation();
  const season = useSeason();
  const [kept] = useState(readKept);
  const [open, setOpen] = useState(!!kept.open);
  const [ready, setReady] = useState(null);
  const [chats, setChats] = useState([]);
  const [listing, setListing] = useState(false);
  const [chat, setChat] = useState(kept.chat || null);
  const [offer, setOffer] = useState({ start: '', models: [] });   // Claude's own list
  const [model, setModel] = useState(readModel);
  const [turns, setTurns] = useState([]);
  const [text, setText] = useState('');
  const [working, setWorking] = useState(null);   // the AbortController of an answer
  const [problem, setProblem] = useState('');
  const [removing, setRemoving] = useState(null);
  const box = useRef(null);
  const foot = useRef(null);
  const button = useRef(null);

  useEffect(() => { writeKept({ open, chat }); }, [open, chat]);

  // One that Claude no longer has is not on the list: back to the first.
  const chosen = offer.models.some((m) => m.id === model) ? model : offer.start;
  const choose = (id) => {
    setModel(id);
    try { window.localStorage.setItem(MODEL, id); } catch { /* this page only */ }
  };

  const load = async (id) => {
    setListing(false); setProblem('');
    try {
      const got = await api.assistantChat(id);
      setChat(got.id); setTurns(got.turns);
    } catch { setChat(null); setTurns([]); }
  };
  const list = () => api.assistant().then((got) => { setReady(got.ready); setChats(got.chats); })
    .catch((err) => setProblem(err.message));

  useEffect(() => {
    if (!open) return;
    list();
    api.assistantModels().then(setOffer).catch(() => { /* it starts on the cheapest */ });
    if (chat && !turns.length && !working) load(chat);
    box.current?.focus();
    // Once each time it opens; the rest of the time it already has them.
  }, [open]);

  // The end of the answer stays in sight while it is being written.
  useEffect(() => { foot.current?.scrollIntoView({ block: 'end' }); }, [turns, problem]);

  // The box is as tall as what is typed in it, up to a point.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 160)}px`;
  }, [text, open]);

  const ask = async (said) => {
    const question = said.trim();
    if (!question || working) return;
    const stop = new AbortController();
    const before = turns;
    setWorking(stop); setProblem(''); setText('');
    setTurns([...before, { who: 'me', parts: [{ text: question }] },
      { who: 'claude', parts: [], step: null }]);
    let ended = false;
    // Nothing of a question that was not answered is kept, here or on the
    // server, and its words go back in the box to be sent again.
    const failed = (why) => {
      ended = true;
      setTurns(before); setText(question); setProblem(why);
    };
    try {
      const asked = { chat, model: chosen || null, text: question, place: placeOf(pathname, season) };
      await api.askAssistant(asked, (event) => {
        if (event.type === 'chat') setChat(event.id);
        else if (event.type === 'error') failed(event.message);
        else if (event.type === 'done') ended = true;
        else setTurns((now) => withEvent(now, event));
      }, stop.signal);
      if (!ended) failed('The connection was cut. Try again.');
    } catch (err) {
      if (!ended) failed(stop.signal.aborted ? '' : err.message);
    }
    setWorking(null);
    box.current?.focus();
  };

  const startNew = () => {
    setChat(null); setTurns([]); setProblem(''); setListing(false);
    box.current?.focus();
  };
  const close = () => { setOpen(false); setTimeout(() => button.current?.focus(), 0); };
  const remove = async () => {
    try {
      await api.deleteAssistantChat(removing.id);
      setChats((all) => all.filter((c) => c.id !== removing.id));
      if (removing.id === chat) { setChat(null); setTurns([]); }
    } catch (err) { setProblem(err.message); }
    setRemoving(null);
  };

  if (!open) {
    return (
      <button type="button" className="ask-open" ref={button} onClick={() => setOpen(true)}>
        <MessageCircle size={20} aria-hidden="true" /> Ask
      </button>
    );
  }

  const examples = [
    { label: 'Which styles have no base body yet?' },
    { label: 'Which yarns are used in the most styles?' },
    { label: 'Which styles repeat from last season?' },
  ];
  return (
    <aside className="ask" aria-label="Ask Claude"
      onKeyDown={(e) => { if (e.key === 'Escape' && !removing) { e.stopPropagation(); close(); } }}>
      <header className="ask-head">
        <h2>Ask Claude</h2>
        <button type="button" className="icon-btn" title="New chat" aria-label="New chat"
          disabled={!!working} onClick={startNew}><Plus size={18} /></button>
        <button type="button" className="icon-btn" title="Earlier chats" aria-label="Earlier chats"
          aria-pressed={listing} disabled={!!working}
          onClick={() => { if (!listing) list(); setListing(!listing); }}><History size={18} /></button>
        <button type="button" className="icon-btn" title="Close" aria-label="Close"
          onClick={close}><X size={18} /></button>
      </header>

      {listing ? (
        <div className="ask-body">
          {!chats.length && <p className="ask-quiet">No chats yet</p>}
          <ul className="ask-chats">
            {chats.map((c) => (
              <li key={c.id} className={c.id === chat ? 'is-on' : undefined}>
                <button type="button" onClick={() => load(c.id)}>{c.title}</button>
                <button type="button" className="icon-btn danger" title="Delete this chat"
                  aria-label={`Delete ${c.title}`} onClick={() => setRemoving(c)}>
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="ask-body">
          {ready === false && (
            <p className="ask-problem">
              The assistant is not set up yet: it needs a Claude API key.
            </p>
          )}
          {!turns.length && ready && (
            <div className="ask-start">
              <p>Ask about any style, colour, yarn or season. You can also ask for a change:
                you will see it first, and nothing is saved until you press Save.</p>
              {examples.map((x) => (
                <button type="button" key={x.label} onClick={() => ask(x.label)}>{x.label}</button>
              ))}
              {/* It closes: the lists of that page are under this panel. */}
              <Link className="ask-link" to="/graph" onClick={close}>See the map Claude uses</Link>
            </div>
          )}
          {turns.map((turn, i) => (
            <div key={i} className={`ask-turn is-${turn.who}`}
              aria-live={i === turns.length - 1 && !working ? 'polite' : undefined}>
              {turn.parts.map((p, n) => (p.card
                ? <Card key={p.card.id} card={p.card}
                    onAnswer={(c) => setTurns((now) => withCard(now, c))} />
                : turn.who === 'me' ? <p key={n}>{p.text}</p>
                  : <Markdown key={n} text={p.text} />))}
              {working && i === turns.length - 1 && (turn.step || !turn.parts.length) && (
                <p className="ask-step"><Step step={turn.step} /></p>
              )}
            </div>
          ))}
          {problem && <p className="ask-problem" role="alert">{problem}</p>}
          <div ref={foot} />
        </div>
      )}

      <form className="ask-form" onSubmit={(e) => { e.preventDefault(); setListing(false); ask(text); }}>
        <textarea ref={box} className="input" rows={1} value={text} maxLength={8000}
          aria-label="Your question" placeholder="Ask, or say what to change"
          disabled={ready === false} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault(); setListing(false); ask(text);
            }
          }} />
        {/* Two buttons and not one that changes: a Stop that became Send in
            the middle of its own click would send the question again. */}
        {working ? (
          <button key="stop" type="button" className="btn btn-dark ask-send" title="Stop" aria-label="Stop"
            onClick={() => working.abort()}><Square size={16} /></button>
        ) : (
          <button key="send" type="submit" className="btn btn-save ask-send" title="Send" aria-label="Send"
            disabled={!text.trim() || ready === false}><ArrowUp size={18} /></button>
        )}
        <label className="ask-model">
          <span>Model</span>
          <select className="input" value={chosen} disabled={!offer.models.length}
            onChange={(e) => choose(e.target.value)}>
            <optgroup label="Newest">{offer.models.filter((m) => m.newest).map(option)}</optgroup>
            <optgroup label="Older versions">
              {offer.models.filter((m) => !m.newest).map(option)}
            </optgroup>
          </select>
        </label>
      </form>
      <ConfirmDialog open={!!removing} title="Delete this chat?" danger
        message="The conversation is deleted. Changes that were saved stay saved."
        confirmLabel="Delete" onConfirm={remove} onCancel={() => setRemoving(null)} />
    </aside>
  );
}
