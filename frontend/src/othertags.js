/**
 * Other: the words a style is looked up by that its name does not say
 * (31 Dec 2026: "show me all cars ... Vintage Voyage doesn't mention car").
 * Several to a style, kept one to a line in styles.other_tags, in capitals
 * (backend/app/repo.py, tag_list).
 */
export const TAGS_MAX = 20;
export const TAG_LONGEST = 40;

/** The ones named in the meeting, offered before anybody has typed any, so
 *  that the same thing is not FLAG on one style and FLAGS on the next. */
export const TAG_STARTERS = ['FAIR ISLE', 'STRIPES', 'FLAG', 'CAR', 'BOAT', 'PUMPKIN',
  'GHOST', 'HEART', 'BEACH'];

/** The tags in it, in order, none of them blank and none twice. */
export const tagList = (value) => [...new Set(String(value ?? '').split(/[\n,]/)
  .map((t) => t.trim().replace(/\s+/g, ' ').toUpperCase()).filter(Boolean))];

/** On one line, as a card and a table have it. */
export const tagText = (value) => tagList(value).join(', ');

/** The field with one more tag, or with one less when it is there. */
export const toggleTag = (value, tag) => {
  const now = tagList(value);
  return (now.includes(tag) ? now.filter((t) => t !== tag)
    : [...now, tag].slice(0, TAGS_MAX)).join('\n');
};

/** Every tag to choose from: the starters and all in use, A to Z. */
export const tagsOffered = (values) => [...new Set([...TAG_STARTERS, ...values.flatMap(tagList)])]
  .sort((a, b) => a.localeCompare(b));
