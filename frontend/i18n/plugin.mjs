/**
 * Marks the words people read, at build time, so they can be said in
 * Bahasa Indonesia (25 Dec 2026).
 *
 * The screens are written in English and stay that way: nobody wraps a
 * string by hand. This Babel plugin (vite.config.js) finds the text a
 * screen shows and sends it through src/i18n/index.js, which looks it up in
 * src/i18n/id.js. A text that is not in the dictionary is shown in English,
 * so a new screen works before anybody has translated it.
 *
 *   npm run i18n        lists what has no translation yet
 *
 * What the dictionary does not hold is never changed, and that is the
 * safety: a word that is data (a collection, a colour, an IM heading) is
 * simply left out of it.
 *
 * Text becomes a key with {0}, {1}… where a value goes:
 *   <p>{n} styles in <b>{s}</b></p>   →   "{0} styles in {1}"
 *   `Could not open ${name}`          →   "Could not open {0}"
 */

// Files whose words are not screen text: the workbook's own headings, which
// the IM Sheet reads back from Excel, the file writers, and the Spec & Pola
// drawing, which is already written in the factory's words. The home page's
// cards too: the order somebody drags them into is kept by their names.
const SKIP_FILES = /\/src\/(i18n\/|spec\/|boards\.js|imsheet\.js|xlsx\.js|csv\.js|main\.jsx)/;

// Attributes that are never read by a person.
const SHOWN_ATTRS = new Set(['title', 'placeholder', 'aria-label', 'label',
  'hint', 'message', 'confirmLabel', 'cancelLabel', 'altLabel', 'alt', 'empty',
  'note', 'text', 'sub', 'wanted', 'aria-description', 'aria-valuetext',
  'aria-roledescription', 'heading', 'desc', 'word', 'what', 'why', 'noun',
  'emptyLabel', 'allLabel', 'caption', 'summary', 'help', 'tip', 'lead', 'busyLabel']);

// Object properties that are read by a person even as one short word.
const SHOWN_PROPS = new Set(['label', 'title', 'hint', 'desc', 'says',
  'heading', 'short', 'text', 'word', 'message', 'note', 'help', 'sub', 'why',
  'd', 't', 'confirmLabel', 'cancelLabel', 'placeholder', 'blurb', 'empty']);

// Properties and calls that carry names for the program.
const CODE_PROPS = new Set(['key', 'className', 'value', 'id', 'type', 'params',
  'token', 'path', 'to', 'href', 'page', 'find', 'field', 'method', 'headers',
  'Authorization', 'boxShadow', 'margin', 'gridColumn', 'gridRow', 'k', 'input', 'measurements', 'transform', 'gridTemplateColumns', 'style']);
const CODE_CALLS = new Set(['request', 'filter', 'includes', 'get', 'has',
  'closest', 'querySelector', 'querySelectorAll', 'addEventListener',
  'removeEventListener', 'getItem', 'setItem', 'removeItem', 'startsWith',
  'endsWith', 'indexOf', 'split', 'join', 'replace', 'replaceAll', 'match',
  'test', 'navigate', 'import', 'lazy', 'matchMedia', 'setAttribute',
  'getAttribute', 'removeAttribute', 'setProperty', 'getPropertyValue',
  'createElement', 'Event', 'CustomEvent', 'RegExp', 'toLocaleString',
  'toLocaleDateString', 'toLocaleTimeString', 'localeCompare', 'delete',
  'getContext', 'createElementNS', 'setData', 'getData', 'open', 'execCommand']);
const SHOWN_CALLS = new Set(['showToast', 'toast', 'setError', 'ask', 'Error',
  'line', 'setNote', 'setMessage', 'setProblem', 'status', 'record', 'onToast',
  'confirm', 'alert']);
// One word on its own in a list or a default is usually a name for the
// program, so it is left alone. These are not: somebody reads them.
const SHOWN_WORDS = new Set(['All', 'Buttons', 'Cancel', 'Clear', 'Colour',
  'Columns', 'Contains', 'Estimated', 'Everything', 'Guest', 'Icon', 'Inputs',
  'Legend', 'Mark', 'Material', 'Redone', 'Saving…', 'Sell', 'Split', 'Undone',
  'Unmark', 'Unsorted', 'Zipper',
  'Green', 'Yellow', 'Grey', 'Red', 'Blue', 'Pink', 'Black',
  'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Jan', 'Feb', 'Mar', 'Apr',
  'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
const COMPARE = new Set(['===', '!==', '==', '!=', 'in', 'instanceof', '<', '>']);

const DRAWING = /^M[\d.]+[ ,][\d.]+[a-z]/i;   // an SVG path
const words = (s) => /\p{L}{2}/u.test(s.replace(/\{\d+\}/g, '')) && !DRAWING.test(s);

export const keyOf = (s) => s.replace(/\s+/g, ' ').trim();

export default function i18nPlugin({ types: t }, options = {}) {
  const report = options.report || null;   // (key, where, kind) for the lister

  const isText = (n) => t.isStringLiteral(n) || t.isTemplateLiteral(n)
    || (t.isBinaryExpression(n, { operator: '+' }) && holdsString(n));
  const holdsString = (n) => t.isStringLiteral(n) || t.isTemplateLiteral(n)
    || (t.isBinaryExpression(n, { operator: '+' })
        && (holdsString(n.left) || holdsString(n.right)));

  /** A string, a template or an 'a' + b chain, as text and values in turn. */
  const pieces = (n) => {
    if (t.isStringLiteral(n)) return [n.value];
    if (t.isTemplateLiteral(n)) {
      const out = [];
      n.quasis.forEach((q, i) => {
        out.push(q.value.cooked);
        if (i < n.expressions.length) out.push(...inside(n.expressions[i]));
      });
      return out;
    }
    // 'a' + b + c is text from the first string on; a + b before it is a sum
    // and has to stay one.
    if (holdsString(n.left)) return [...pieces(n.left), ...inside(n.right)];
    return [n.left, ...inside(n.right)];
  };
  const inside = (n) => (t.isStringLiteral(n) || t.isTemplateLiteral(n) ? pieces(n) : [n]);

  /** Text and values as a key and its values. */
  const message = (list) => {
    let key = ''; const args = [];
    for (const p of list) {
      if (typeof p === 'string') key += p;
      else { key += `{${args.length}}`; args.push(p); }
    }
    return { key, args };
  };

  const jsxClean = (value) => {
    const lines = value.split(/\r\n|\n|\r/);
    let last = 0;
    lines.forEach((l, i) => { if (/[^ \t]/.test(l)) last = i; });
    let out = '';
    lines.forEach((l, i) => {
      let s = l.replace(/\t/g, ' ');
      if (i !== 0) s = s.replace(/^ +/, '');
      if (i !== lines.length - 1) s = s.replace(/ +$/, '');
      if (s) { if (i !== last) s += ' '; out += s; }
    });
    return out;
  };

  const calleeName = (n) => (t.isIdentifier(n.callee) ? n.callee.name
    : t.isImport?.(n.callee) ? 'import'
    : t.isMemberExpression(n.callee) && t.isIdentifier(n.callee.property) ? n.callee.property.name : '');
  const nameOf = (k) => (t.isIdentifier(k) || t.isJSXIdentifier(k) ? k.name
    : t.isStringLiteral(k) ? k.value : '');

  /**
   * Where a string stands: 'shown' (a person reads it), 'maybe' (a sentence
   * somewhere in the code, wrapped only if it has a space in it) or null.
   */
  const standing = (path) => {
    let p = path; let kind = 'maybe';
    while (p.parentPath) {
      const up = p.parentPath; const n = up.node;
      if (up.isImportDeclaration() || up.isExportNamedDeclaration() || up.isExportAllDeclaration()
        || up.isDirective() || up.isTaggedTemplateExpression()) return null;
      if (up.isBinaryExpression() && COMPARE.has(n.operator)) return null;
      if (up.isSwitchCase() && p.key === 'test') return null;
      if (up.isMemberExpression() && p.key === 'property') return null;
      if (up.isConditionalExpression() && p.key === 'test') return null;
      if (up.isUnaryExpression() || up.isAssignmentPattern()) return kind;
      if (up.isJSXAttribute()) return SHOWN_ATTRS.has(nameOf(n.name)) ? 'shown' : null;
      if (up.isJSXExpressionContainer() && up.parentPath.isJSXElement()) return 'shown';
      if (up.isJSXExpressionContainer() && up.parentPath.isJSXFragment()) return 'shown';
      if (up.isObjectProperty()) {
        if (p.key === 'key') return null;
        const k = nameOf(n.key);
        if (CODE_PROPS.has(k)) return null;
        return SHOWN_PROPS.has(k) ? 'shown' : 'maybe';
      }
      if (up.isCallExpression() || up.isNewExpression()) {
        if (p.key === 'callee') { p = up; continue; }
        const c = calleeName(n);
        if (CODE_CALLS.has(c)) return null;
        return SHOWN_CALLS.has(c) ? 'shown' : 'maybe';
      }
      if (up.isFunction() || up.isStatement()) return kind;
      p = up;
    }
    return kind;
  };

  const worth = (key, kind) => {
    const k = keyOf(key);
    if (!words(k)) return false;
    return kind === 'shown' || /\s/.test(k) || SHOWN_WORDS.has(k);
  };

  return {
    name: 'dev-dashboard-i18n',
    visitor: {
      Program: {
        enter(program, state) {
          const file = (state.filename || state.file.opts.filename || '').replace(/\\/g, '/');
          if (!/\/src\//.test(file) || SKIP_FILES.test(file)) return;
          const uses = new Map();
          const helper = (name) => {
            if (!uses.has(name)) uses.set(name, program.scope.generateUidIdentifier(name));
            return t.cloneNode(uses.get(name));
          };
          const made = new WeakSet();
          const call = (name, key, args) => {
            const c = t.callExpression(helper(name), [t.stringLiteral(key), ...args]);
            made.add(c); made.add(c.arguments[0]);
            return c;
          };
          const say = (key, kind, node) => report?.(keyOf(key), file, kind, node.loc?.start.line);

          program.traverse({
            // On the way out, so what sits inside a value is done already.
            'JSXElement|JSXFragment': {
              exit(path) {
                const kids = path.node.children;
                const has = kids.some((c) => t.isJSXText(c) && words(jsxClean(c.value)));
                // <b translate="no">Done</b>: a button of the computer's own, say.
                const asIs = path.node.openingElement?.attributes.some((a) => (
                  t.isJSXAttribute(a) && nameOf(a.name) === 'translate' && a.value?.value === 'no'));
                if (!has || asIs) return;
                const list = [];
                for (const c of kids) {
                  if (t.isJSXText(c)) list.push(jsxClean(c.value));
                  else if (t.isJSXExpressionContainer(c)) {
                    if (t.isJSXEmptyExpression(c.expression)) continue;
                    if (t.isStringLiteral(c.expression)) list.push(c.expression.value);
                    else list.push(c.expression);
                  } else if (t.isJSXSpreadChild(c)) return;
                  else list.push(c);
                }
                const { key, args } = message(list);
                say(key, 'jsx', path.node);
                path.node.children = [t.jsxExpressionContainer(call(args.length ? 'tx' : 't', key, args))];
              },
            },
            'StringLiteral|TemplateLiteral|BinaryExpression': {
              enter(path) {
                const n = path.node;
                if (made.has(n) || !isText(n)) return;
                if (path.parentPath.isJSXAttribute()) {
                  if (!SHOWN_ATTRS.has(nameOf(path.parent.name))) return;
                }
                // Part of a longer 'a' + b, which is done as one.
                if (path.parentPath.isBinaryExpression({ operator: '+' })) {
                  if (isText(path.parent)) return;
                }
                const kind = path.parentPath.isJSXAttribute() ? 'shown' : standing(path);
                if (!kind) return;
                const { key, args } = message(pieces(n));
                if (!worth(key, kind)) return;
                say(key, kind, n);
                const c = call('t', key, args);
                c.loc = n.loc;
                if (path.parentPath.isJSXAttribute()) path.replaceWith(t.jsxExpressionContainer(c));
                else path.replaceWith(c);
              },
            },
            // A date is written the way the language writes one. sv-SE is not
            // a language here, it is how the code spells 2026-12-25.
            CallExpression(path) {
              const n = path.node; const name = calleeName(n);
              if (name === 'toLocaleDateString' && !made.has(n)
                && !(t.isStringLiteral(n.arguments[0], { value: 'sv-SE' }))) {
                made.add(n);
                n.arguments[0] = t.callExpression(helper('locale'), n.arguments[0] ? [n.arguments[0]] : []);
              }
              // memo() would keep the old language on screen.
              if (name === 'memo' && !made.has(n)) {
                made.add(n);
                n.arguments[0] = t.callExpression(helper('live'), [n.arguments[0]]);
              }
              // So would a useMemo that has words in it.
              if (name === 'useMemo' && !made.has(n) && t.isArrayExpression(n.arguments[1])) {
                made.add(n);
                path.setData('memo', true);
              }
            },
          });

          program.traverse({
            CallExpression(path) {
              if (!path.getData('memo')) return;
              let found = false;
              path.get('arguments.0').traverse({
                CallExpression(q) { if (made.has(q.node)) { found = true; q.stop(); } },
              });
              if (found) path.node.arguments[1].elements.push(t.callExpression(helper('langNow'), []));
            },
          });

          /**
           * A constant at the top of a file is read once, before anybody has
           * chosen a language. As a property or a list entry it becomes a
           * getter, so it is looked up each time it is drawn.
           */
          const spoken = (n) => made.has(n)
            || (t.isConditionalExpression(n) && (spoken(n.consequent) || spoken(n.alternate)))
            || (t.isLogicalExpression(n) && (spoken(n.left) || spoken(n.right)));
          program.traverse({
            Function(path) { path.skip(); },
            ObjectProperty: {
              exit(path) {
                const { node } = path;
                if (!spoken(node.value)) return;
                path.replaceWith(t.objectMethod('get', node.key, [],
                  t.blockStatement([t.returnStatement(node.value)]), node.computed));
                path.skip();
              },
            },
            ArrayExpression: {
              exit(path) {
                const { node } = path;
                if (made.has(node)) return;
                const at = [];
                node.elements.forEach((e, i) => { if (e && spoken(e)) at.push(i); });
                if (!at.length) return;
                made.add(node);
                for (const i of at) node.elements[i] = t.arrowFunctionExpression([], node.elements[i]);
                path.replaceWith(t.callExpression(helper('list'), [node, ...at.map((i) => t.numericLiteral(i))]));
                path.skip();
              },
            },
          });
          // And a plain `const WHY = 'text'` is asked again wherever it is used.
          program.scope.crawl();
          for (const decl of program.get('body')) {
            const list = decl.isVariableDeclaration() ? decl.get('declarations')
              : decl.isExportNamedDeclaration() && decl.get('declaration').isVariableDeclaration()
                ? decl.get('declaration.declarations') : [];
            for (const d of list) {
              if (!t.isIdentifier(d.node.id) || !d.node.init || !spoken(d.node.init)) continue;
              for (const ref of program.scope.getBinding(d.node.id.name)?.referencePaths || []) {
                if (ref.isJSXIdentifier() || ref.parentPath.isExportSpecifier()
                  || ref.isExportNamedDeclaration()) continue;
                if (ref.parentPath.isObjectProperty({ shorthand: true })) ref.parent.shorthand = false;
                ref.replaceWith(t.cloneNode(d.node.init, true));
              }
            }
          }

          if (uses.size) {
            const NAMES = { t: 't', tx: 'tx', locale: 'locale', live: 'live', langNow: 'readLang', list: 'list' };
            const root = file.slice(file.indexOf('/src/') + 5);
            const up = '../'.repeat(root.split('/').length - 1) || './';
            program.unshiftContainer('body', t.importDeclaration(
              [...uses].map(([k, id]) => t.importSpecifier(id, t.identifier(NAMES[k]))),
              t.stringLiteral(`${up}i18n/index.js`)));
          }
        },
      },
    },
  };
}
