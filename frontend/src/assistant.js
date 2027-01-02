/**
 * The chat with the assistant, without its screen: what an event of an
 * answer does to the conversation, which page the person is on, and the
 * answer's text cut into paragraphs, lists and tables (markdown.jsx draws them).
 */

/** Lines of JSON out of pieces that end anywhere. Gives what is whole. */
export const lineReader = () => {
  let rest = '';
  return (piece) => {
    const lines = (rest + piece).split('\n');
    rest = lines.pop();
    return lines.filter((l) => l.trim()).map((l) => JSON.parse(l));
  };
};

/** The turns after one event: `text`, `step` and `card` belong to Claude's. */
export const withEvent = (turns, event) => {
  const last = turns[turns.length - 1];
  if (last?.who !== 'claude') return turns;
  const parts = [...last.parts];
  const end = parts[parts.length - 1];
  let step = null;
  if (event.type === 'text') {
    if (end?.text != null && !last.step) parts[parts.length - 1] = { text: end.text + event.text };
    else parts.push({ text: event.text });
  } else if (event.type === 'card') parts.push({ card: event.card });
  else if (event.type === 'step') step = { tool: event.tool, about: event.about };
  else return turns;
  return [...turns.slice(0, -1), { ...last, parts, step }];
};

/** The turns with one card answered. */
export const withCard = (turns, card) => turns.map((t) => (
  t.parts.some((p) => p.card?.id === card.id)
    ? { ...t, parts: t.parts.map((p) => (p.card?.id === card.id ? { card } : p)) } : t));

/** What the app tells Claude about where the question was asked. */
export const placeOf = (pathname, season) => {
  const style = /^\/edit\/(\d+)/.exec(pathname);
  return { page: pathname, season: season || null, style_id: style ? Number(style[1]) : null };
};

/** The app's own address in a link, or null: "#/edit/947". */
export const ownLink = (href) => (/^#\/[\w\-/?=&%.]*$/.test(href) ? href : null);

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '')
  .split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
const isRule = (line) => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line || '');
const item = (line) => /^(\s*)([-*•]|\d+[.)])\s+(.*)$/.exec(line);

/** The text cut into blocks: {type, …}. Kept apart so it can be tested. */
export const blocksOf = (text) => {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    if (/^\s*```/.test(line)) {
      const code = [];
      for (i += 1; i < lines.length && !/^\s*```/.test(lines[i]); i += 1) code.push(lines[i]);
      i += 1;
      out.push({ type: 'code', text: code.join('\n') });
    } else if (line.includes('|') && isRule(lines[i + 1])) {
      const head = cells(line);
      const rows = [];
      for (i += 2; i < lines.length && lines[i].includes('|'); i += 1) rows.push(cells(lines[i]));
      out.push({ type: 'table', head, rows });
    } else if (/^#{1,6}\s/.test(line)) {
      out.push({ type: 'heading', text: line.replace(/^#+\s+/, '') });
      i += 1;
    } else if (item(line)) {
      const list = { type: 'list', ordered: /^\s*\d/.test(line), items: [] };
      if (list.ordered) list.start = Number(/\d+/.exec(line)[0]);
      for (; i < lines.length && lines[i].trim(); i += 1) {
        const m = item(lines[i]);
        if (m) list.items.push({ text: m[3], deep: m[1].length > 1 });
        else list.items[list.items.length - 1].text += ` ${lines[i].trim()}`;
      }
      out.push(list);
    } else {
      const said = [];
      for (; i < lines.length && lines[i].trim() && !item(lines[i])
        && !/^(#{1,6}\s|\s*```)/.test(lines[i])
        && !(lines[i].includes('|') && isRule(lines[i + 1])); i += 1) said.push(lines[i].trim());
      out.push({ type: 'text', text: said.join('\n') });
    }
  }
  return out;
};
