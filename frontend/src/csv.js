/**
 * Writing a CSV in the browser, for the sheet view's own Export.
 *
 * The server writes one too (`/api/styles/export.csv`, one row per style ×
 * size × colourway) and that is still what the card list downloads. The
 * sheet view cannot use it: the funnels on its headings narrow the rows by
 * what the cells SAY — ranges, dashes, formatted money — and a server that
 * had to reproduce that reading would be a second copy of it, wrong the
 * first time a column changed how it draws.
 *
 * So the sheet exports itself: the columns you left on screen, the rows the
 * funnels left in them, in the order you sorted them, with the text you can
 * see. What you are looking at is what lands in the file.
 *
 * Python's csv module is what the server uses, so these follow it: comma
 * separated, CRLF ended, quoted only where a field needs it.
 */

/** One field, quoted only when it has to be. */
export const csvField = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  // A quote inside a quoted field is doubled. The order matters: escape the
  // quotes first, then wrap, or the wrapper gets escaped too.
  return /["\r\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * A whole file: one header row, then the rows.
 *
 * Every row ends in CRLF, the last one included — that is what Python's
 * writer does, and a file that ends without a line break is a file some
 * readers hand back one row short.
 */
export const csvOf = (headers, rows) => [headers, ...rows]
  .map((r) => r.map(csvField).join(','))
  .join('\r\n') + '\r\n';

/**
 * Hand it to the browser as a download.
 *
 * A blob and a link that is clicked once: there is no request to make, and
 * routing it through the server to be handed straight back would be a round
 * trip for a file that is already here.
 */
export const download = (name, text) => {
  // A Blob is handed over as it is: the IM Sheet's .xlsx (xlsx.js) is one.
  const blob = text instanceof Blob ? text : new Blob([text], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Not immediately: Safari has not started reading the blob when click()
  // returns, and a revoked URL there downloads an empty file.
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
