import { ChevronLeft, ChevronRight } from 'lucide-react';
import { count } from '../sfupload.js';

/**
 * Small pieces the Salesforce upload's screens share. Pages of a server-paged
 * list: what is on screen out of how many, and the way to the next page.
 */
export function Pager({ page, size, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  return (
    <div className="sfu-pager">
      <button type="button" className="icon-btn" aria-label="Previous page"
        disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft size={18} />
      </button>
      <span>{count(from)}–{count(to)} of {count(total)}</span>
      <button type="button" className="icon-btn" aria-label="Next page"
        disabled={page >= pages} onClick={() => onPage(page + 1)}>
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

/** A status word in its pill. `tone` is from sfupload.js (batchTone, uploadTone). */
export function Pill({ tone, children, title }) {
  return <span className={`sfu-pill${tone ? ` ${tone}` : ''}`} title={title}>{children}</span>;
}
