/**
 * The Master List's rows and its file, apart from the page that draws them:
 * every style of a season with its length and width at S/M, A to Z.
 */
import { compare } from './attrs.js';
import { roundFixed } from './format.js';

const blank = (v) => v === '' || v == null;

export const lacks = (r) => blank(r.length_sm) || blank(r.width_sm);

export const listRows = (rows, { query = '', onlyMissing = false } = {}) => {
  const q = query.trim().toLowerCase();
  return rows
    .filter((r) => (!onlyMissing || lacks(r))
      && (!q || `${r.name} ${r.style_code || ''} ${r.collection || ''}`.toLowerCase().includes(q)))
    .sort((a, b) => compare(a.name, b.name));
};

/** 51.50 as 51.5, and nothing at all for an empty one. */
export const cm = (v) => (blank(v) ? '' : String(Number(roundFixed(v, 2))));

export const HEADS = ['STYLE', 'COLLECTION', 'STYLE CODE', 'LENGTH S/M (CM)', 'WIDTH S/M (CM)'];
export const fileRows = (rows) => rows.map((r) => [
  r.name, r.collection || '', r.style_code || '', cm(r.length_sm), cm(r.width_sm)]);
