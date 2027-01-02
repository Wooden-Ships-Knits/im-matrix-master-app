/**
 * English or Bahasa Indonesia (25 Dec 2026).
 *
 * Nobody calls t() by hand. The screens are written in English, and the
 * build marks the words a person reads (frontend/i18n/plugin.mjs) and sends
 * them here. A text that is not in id.js is shown in English.
 *
 * Kept in this browser, like the view and the season: it is the reader's
 * choice, not a fact about the data. What is saved or exported is written in
 * English whatever the screen says — see inEnglish().
 *
 * Switching does not reload the page: the style editor may be holding work
 * that is not saved.
 */
import { Fragment, createElement, useSyncExternalStore } from 'react';

const KEY = 'im-master:language';
export const LANGS = ['en', 'id'];

export const pickLang = (kept) => (LANGS.includes(kept) ? kept : 'en');

const stored = () => {
  try { return pickLang(window.localStorage.getItem(KEY)); }
  catch { return 'en'; }
};

let lang = 'en';
let words = null;      // id.js, once it has been fetched
let names = {};        // SERVER alone: what a value inside a message may be
let patterns = [];     // the server's messages that have a value in them
const watchers = new Set();

export const readLang = () => lang;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The server's sentence with its values taken out, as something to match. */
export const patternOf = (english) => {
  const order = [];
  const source = english.split(/(\{\d+\})/).map((part) => {
    const hole = /^\{(\d+)\}$/.exec(part);
    if (!hole) return escape(part);
    order.push(Number(hole[1]));
    return '([\\s\\S]+?)';
  }).join('');
  return { match: new RegExp(`^${source}$`), order };
};

const load = async () => {
  if (words) return;
  const m = await import('./id.js');
  words = { ...m.SERVER, ...m.default };
  names = m.SERVER;
  patterns = Object.entries(m.SERVER)
    .filter(([k]) => /\{\d+\}/.test(k))
    // The longest first, so "{0} is not a machine on the list" is not
    // taken for something shorter.
    .sort((a, b) => b[0].length - a[0].length)
    .map(([k, to]) => ({ ...patternOf(k), to }));
};

const wear = (next) => {
  lang = next;
  document.documentElement.setAttribute('lang', next);
  for (const fn of watchers) fn();
};

/**
 * Before the first paint (main.jsx). If the dictionary cannot be fetched the
 * app opens in English rather than not at all.
 */
export const startLang = async () => {
  if (stored() !== 'id') return;
  try { await load(); wear('id'); } catch { /* English */ }
};

export const writeLang = async (next) => {
  const to = pickLang(next);
  if (to === 'id') await load();
  try { window.localStorage.setItem(KEY, to); }
  catch { /* not remembered, still in force for this page */ }
  wear(to);
};

const subscribe = (fn) => { watchers.add(fn); return () => watchers.delete(fn); };
export const useLang = () => useSyncExternalStore(subscribe, readLang, () => 'en');

/** The words for a key, with the spaces around it left where they were. */
const said = (key) => {
  if (lang === 'en' || !words) return key;
  const k = key.replace(/\s+/g, ' ').trim();
  if (!Object.prototype.hasOwnProperty.call(words, k)) return key;
  return `${/^\s*/.exec(key)[0]}${words[k]}${/\s*$/.exec(key)[0]}`;
};

// "Labour rate cannot be below 0" names a parameter, and it is said the way
// the page says it.
const named = (value) => (Object.prototype.hasOwnProperty.call(names, value)
  ? names[value] : value);

const HOLE = /\{(\d+)\}/;

/** A string. Values are written the way a template literal writes them. */
export const t = (key, ...values) => {
  const text = said(key);
  if (!values.length) return text;
  return text.split(HOLE).map((p, i) => (i % 2 ? String(values[p]) : p)).join('');
};

/** The same for what sits between two tags, where a value may be an element. */
export const tx = (key, ...values) => {
  const parts = said(key).split(HOLE)
    .map((p, i) => (i % 2 ? values[p] : p))
    .filter((p) => p !== '');
  // One string where it can be: an <option> takes nothing else.
  if (parts.every((p) => p == null || typeof p !== 'object')) {
    return parts.filter((p) => p != null && typeof p !== 'boolean').join('');
  }
  return createElement(Fragment, null, ...parts);
};

/**
 * Words that come with the data rather than from a screen: the server's
 * messages, and the names of its parameters and checklist steps.
 */
export const serverText = (message) => {
  if (lang === 'en' || typeof message !== 'string') return message;
  const whole = said(message);
  if (whole !== message) return whole;
  for (const { match, order, to } of patterns) {
    const m = match.exec(message);
    if (m) return to.replace(/\{(\d+)\}/g, (_, n) => named(m[order.indexOf(Number(n)) + 1]));
  }
  return message;
};

/** Anything saved or exported: a report's title, a CSV's headings. */
export const inEnglish = (make) => {
  const was = lang;
  lang = 'en';
  try { return make(); } finally { lang = was; }
};

/** How dates are written: the caller's own way, or Indonesia's. */
export const locale = (english) => (lang === 'id' ? 'id-ID' : english);

/** A top-of-file list whose entries are read when they are drawn. */
export const list = (items, ...at) => {
  for (const i of at) {
    Object.defineProperty(items, i, { get: items[i], enumerable: true, configurable: true });
  }
  return items;
};

/** Around what memo() holds still, so it hears the language change too. */
export const live = (Inner) => {
  const Live = (props) => { useLang(); return createElement(Inner, props); };
  Live.displayName = Inner.displayName || Inner.name;
  return Live;
};
