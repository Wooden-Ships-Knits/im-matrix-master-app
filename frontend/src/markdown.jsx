/**
 * What Claude writes, as elements: paragraphs, headings, lists, tables, bold,
 * and code. Never as HTML, so nothing in an answer can become a part of the
 * page, and a link opens a page of this app or it is not a link.
 */
import { Fragment } from 'react';
import { blocksOf, ownLink } from './assistant.js';

const INLINE = /(\*\*[^*]+?\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

const inline = (text) => text.split(INLINE).map((bit, i) => {
  if (i % 2 === 0) return bit;
  if (bit.startsWith('**')) return <b key={i}>{inline(bit.slice(2, -2))}</b>;
  if (bit.startsWith('`')) return <code key={i}>{bit.slice(1, -1)}</code>;
  const [, words, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(bit);
  const own = ownLink(href);
  return own ? <a key={i} href={own}>{words}</a> : <Fragment key={i}>{words}</Fragment>;
});

export default function Markdown({ text }) {
  return blocksOf(text).map((b, i) => {
    if (b.type === 'code') return <pre key={i}>{b.text}</pre>;
    if (b.type === 'heading') return <h4 key={i}>{inline(b.text)}</h4>;
    if (b.type === 'table') {
      return (
        <div className="ask-table" key={i} tabIndex={0} role="group">
          <table>
            <thead><tr>{b.head.map((c, n) => <th key={n}>{inline(c)}</th>)}</tr></thead>
            <tbody>
              {b.rows.map((r, n) => (
                <tr key={n}>{b.head.map((_, c) => <td key={c}>{inline(r[c] || '')}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (b.type === 'list') {
      const List = b.ordered ? 'ol' : 'ul';
      return (
        <List key={i} start={b.start}>
          {b.items.map((it, n) => (
            <li key={n} className={it.deep ? 'is-deep' : undefined}>{inline(it.text)}</li>
          ))}
        </List>
      );
    }
    return <p key={i}>{inline(b.text)}</p>;
  });
}
