/**
 * Writing an Excel workbook (.xlsx) in the browser, for the IM Sheet's
 * Export. Asked for on 22 Dec 2026: "make the export can be selected to be
 * in .xlsx format".
 *
 * Same promise as csv.js: what is on screen is what lands in the file —
 * these columns, these rows, in this order. What .xlsx adds over CSV:
 *
 *   - a figure is a NUMBER, so Excel can add it up. "$63.00" is 63 shown as
 *     money, "97.93%" is 0.9793 shown as a percentage, "67,268" is 67268
 *     shown grouped. Anything else stays text exactly as printed: a code
 *     like "000" keeps its zeros, "X/S" is not a date.
 *   - the heading row is bold, has a filter, and stays put with the frozen
 *     columns, the way the team freezes panes;
 *   - a highlighted cell keeps its colour (30 Dec 2026: "make the export
 *     follow the highlight color"). Which cells those are is the caller's.
 *
 * No library. An .xlsx is a zip of a few XML files; this writes them and
 * zips them, compressed where the browser can (CompressionStream), stored
 * where it cannot. Import reads it back (backend/app/sheet_file.py), and
 * the numbers it reads are the ones imsheet.js's sameAsNow already accepts
 * as unchanged.
 */

/* ---- one cell -------------------------------------------------------- */
const zeros = (d) => (d > 0 ? `.${'0'.repeat(d)}` : '');
const decimals = (s) => (s.includes('.') ? s.split('.')[1].length : 0);

/**
 * What a printed cell is in a workbook: { n, fmt } for a figure, with the
 * number format that prints it the way the sheet does, or { s } for text.
 * Null for an empty cell.
 */
export const cellOf = (value) => {
  const s = value === null || value === undefined ? '' : String(value);
  if (s.trim() === '') return null;
  let m;
  // A plain figure. Not one with a leading zero (a code), nor one too long
  // for Excel to hold exactly (a barcode, a tariff number).
  if (/^-?\d+(\.\d+)?$/.test(s) && !/^-?0\d/.test(s) && s.replace(/[-.]/g, '').length <= 15) {
    return { n: Number(s), fmt: null };
  }
  // Money: "$63.00", "−$4.25" (the sheet's minus is U+2212), "$1,234.50".
  if ((m = /^(−|-)?\$(\d{1,3}(?:,\d{3})*|\d+)(\.\d+)?$/.exec(s))) {
    const n = Number(`${m[2].replace(/,/g, '')}${m[3] || ''}`);
    return { n: m[1] ? -n : n, fmt: `$#,##0${zeros(decimals(m[3] || ''))}` };
  }
  // A percentage: "97.93%" is 0.9793.
  if ((m = /^(-?\d+(\.\d+)?)%$/.exec(s))) {
    const d = decimals(m[1]);
    return { n: Number((Number(m[1]) / 100).toFixed(d + 2)), fmt: `0${zeros(d)}%` };
  }
  // Grouped thousands: "67,268".
  if ((m = /^(-?\d{1,3}(?:,\d{3})+)(\.\d+)?$/.exec(s))) {
    return { n: Number(`${m[1].replace(/,/g, '')}${m[2] || ''}`), fmt: `#,##0${zeros(decimals(m[2] || ''))}` };
  }
  return { s };
};

/* ---- the XML --------------------------------------------------------- */
// Characters XML cannot hold at all are dropped; the five it can, escaped.
const esc = (s) => String(s)
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 0 -> "A", 25 -> "Z", 26 -> "AA". */
export const colName = (i) => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// A sheet name Excel accepts: 31 characters, none of []:*?/\.
const sheetName = (name) => (String(name || 'Sheet1').replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Sheet1');

/* ---- fitting the columns --------------------------------------------- */
// Asked for on 22 Dec 2026: "i want the export file is neat, like adjusted
// as it needed". Each column is as wide as what is in it — its longest
// value, or its heading's longest word — and no wider. A heading longer
// than that wraps onto two or three lines, as the workbook's own headings
// do, rather than widening a column of four-figure numbers to fit
// "OPERATION MINUTES (COSTED)".
const MIN_W = 6;
const MAX_W = 50;
const PAD = 2;
const len = (v) => (v === null || v === undefined ? 0 : String(v).length);

/** Width per column, in Excel's character units, and how many lines the
 *  tallest heading takes at those widths. */
export const fitColumns = (headers, rows) => {
  const widths = headers.map((h, i) => {
    let longest = 0;
    rows.forEach((r) => { const n = len(r[i]); if (n > longest) longest = n; });
    const word = Math.max(0, ...String(h ?? '').split(/\s+/).map((w) => w.length));
    // A column with nothing in it still shows its heading on two lines.
    const want = Math.max(longest, word, longest ? 0 : Math.ceil(len(h) / 2));
    return Math.min(MAX_W, Math.max(MIN_W, want + PAD));
  });
  const lines = Math.min(4, Math.max(1, ...headers.map((h, i) => {
    // Words wrap whole, so count them onto lines the way Excel will.
    let n = 1; let used = 0;
    String(h ?? '').split(/\s+/).filter(Boolean).forEach((w) => {
      if (used && used + 1 + w.length > widths[i] - 1) { n += 1; used = w.length; } else used += (used ? 1 : 0) + w.length;
    });
    return n;
  })));
  return { widths, lines };
};

/**
 * The workbook's files, as { path: text }.
 *
 * `widths` are in Excel's character units, one per column — left out, each
 * column is fitted to what is in it (fitColumns); `freeze` is how many
 * columns on the left stay put (the heading row always does).
 *
 * A colour is { fill, ink, bold }, the first two as "F5C9C4". `headPaint`
 * holds one per heading, or nothing for the heading's own green; `paint`
 * is asked for each cell, by row and column, and answers one or null.
 */
export const xlsxFiles = (headers, rows, { sheet = 'Sheet1', widths: given = null, freeze = 0,
  headPaint = [], paint = null } = {}) => {
  const fitted = fitColumns(headers, rows);
  const widths = given && given.length ? given : fitted.widths;
  // 15 points a line, and a little air above and below the heading.
  const headHeight = fitted.lines * 15 + 6;
  // Styles: 0 plain, 1 the heading, then one per look met: a number format,
  // a colour, or the two together. Each part is listed once.
  const formats = [];
  const fonts = [
    '<font><sz val="11"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'];
  const solid = (rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
    solid('2E5E46')];
  // The heading: bold white on the sheet's green, wrapped, centred down.
  const headXf = (font, fill) => `<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">`
    + '<alignment vertical="center" wrapText="1"/></xf>';
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>', headXf(1, 2)];
  const placeOf = (list, xml) => {
    const i = list.indexOf(xml);
    return i < 0 ? list.push(xml) - 1 : i;
  };
  const colours = (look) => [
    placeOf(fonts, `<font>${look.bold ? '<b/>' : ''}<sz val="11"/><color rgb="FF${look.ink}"/><name val="Calibri"/></font>`),
    placeOf(fills, solid(look.fill))];
  const styleOf = (fmt, look) => {
    if (!fmt && !look) return 0;
    const num = fmt ? 164 + placeOf(formats, fmt) : 0;
    const [font, fill] = look ? colours(look) : [0, 0];
    return placeOf(xfs, `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0"${
      fmt ? ' applyNumberFormat="1"' : ''}${look ? ' applyFont="1" applyFill="1"' : ''}/>`);
  };
  const headStyle = (look) => (look ? placeOf(xfs, headXf(...colours({ ...look, bold: true }))) : 1);
  const cellXml = (ref, value, look) => {
    const c = cellOf(value);
    const style = styleOf(null, look);
    if (!c) return style ? `<c r="${ref}" s="${style}"/>` : '';
    if ('n' in c) {
      const s = styleOf(c.fmt, look);
      return `<c r="${ref}"${s ? ` s="${s}"` : ''}><v>${c.n}</v></c>`;
    }
    return `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${esc(c.s)}</t></is></c>`;
  };

  const lastCol = colName(Math.max(headers.length, 1) - 1);
  const lastRow = rows.length + 1;
  const data = [`<row r="1" ht="${headHeight}" customHeight="1">${headers.map((h, i) => {
    const ref = `${colName(i)}1`;
    return `<c r="${ref}" t="inlineStr" s="${headStyle(headPaint[i])}"><is><t xml:space="preserve">${esc(h ?? '')}</t></is></c>`;
  }).join('')}</row>`];
  rows.forEach((row, ri) => {
    const r = ri + 2;
    data.push(`<row r="${r}">${row.map((v, i) => cellXml(`${colName(i)}${r}`, v, paint ? paint(ri, i) : null)).join('')}</row>`);
  });

  const top = `${colName(freeze)}2`;
  const pane = freeze > 0
    ? `<pane xSplit="${freeze}" ySplit="1" topLeftCell="${top}" activePane="bottomRight" state="frozen"/>`
    : '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>';
  const cols = widths.length
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(6, Math.min(80, Number(w) || 12)).toFixed(1)}" customWidth="1"/>`).join('')}</cols>`
    : '';
  const name = sheetName(sheet);
  const range = `$A$1:$${lastCol}$${lastRow}`;

  const sheetXml = `${HEAD}<worksheet xmlns="${NS}" xmlns:r="${NS_R}">`
    + `<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>`
    + `<sheetFormatPr defaultRowHeight="15"/>${cols}`
    + `<sheetData>${data.join('')}</sheetData>`
    + `<autoFilter ref="A1:${lastCol}${lastRow}"/>`
    + '</worksheet>';

  const styles = `${HEAD}<styleSheet xmlns="${NS}">`
    + (formats.length
      ? `<numFmts count="${formats.length}">${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('')}</numFmts>`
      : '')
    + `<fonts count="${fonts.length}">${fonts.join('')}</fonts>`
    + `<fills count="${fills.length}">${fills.join('')}</fills>`
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
    + '</styleSheet>';

  return {
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + '</Types>',
    '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      + '</Relationships>',
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${NS}" xmlns:r="${NS_R}">`
      + `<sheets><sheet name="${esc(name)}" sheetId="1" r:id="rId1"/></sheets>`
      + `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${esc(name.replace(/'/g, "''"))}'!${range}</definedName></definedNames>`
      + '</workbook>',
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
      + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
      + '</Relationships>',
    'xl/worksheets/sheet1.xml': sheetXml,
    'xl/styles.xml': styles,
  };
};

/* ---- the zip --------------------------------------------------------- */
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export const crc32 = (bytes) => {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i += 1) c = CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
};

const deflate = async (bytes) => {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch { return null; }
};

/** A zip of { path: text }, as bytes. */
export const zip = async (files) => {
  const enc = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = enc.encode(path);
    const raw = enc.encode(text);
    const packed = await deflate(raw);
    const data = packed || raw;
    const method = packed ? 8 : 0;
    const crc = crc32(raw);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);          // names are UTF-8
    local.setUint16(8, method, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, raw.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, data);

    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(10, method, true);
    dir.setUint16(12, time, true);
    dir.setUint16(14, date, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, data.length, true);
    dir.setUint32(24, raw.length, true);
    dir.setUint16(28, name.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const dirSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  const count = Object.keys(files).length;
  end.setUint16(8, count, true);
  end.setUint16(10, count, true);
  end.setUint32(12, dirSize, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  all.forEach((p) => { out.set(p, at); at += p.length; });
  return out;
};

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** The whole workbook, as a Blob ready to download. */
export const xlsxOf = async (headers, rows, options) => new Blob(
  [await zip(xlsxFiles(headers, rows, options))], { type: XLSX_TYPE });
