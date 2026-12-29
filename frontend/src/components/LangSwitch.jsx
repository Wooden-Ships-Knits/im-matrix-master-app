import { LANGS, useLang, writeLang } from '../i18n/index.js';
import { useToast } from './ui.jsx';

/* Each language by its own name, whichever one is on. */
const NAMES = { en: 'English', id: 'Bahasa Indonesia' };

/**
 * EN / ID, in the corner of every screen's bar (25 Dec 2026).
 *
 * Built like the view switch beside it, and for its reason: two named halves
 * with the one in force filled in, not one button that says where it would go.
 */
export default function LangSwitch() {
  const lang = useLang();
  const toast = useToast();
  const pick = (to) => writeLang(to)
    .catch(() => toast('Could not load Bahasa Indonesia', 'error'));
  return (
    <div className="view-switch is-compact lang-switch" role="radiogroup"
      aria-label="Language">
      {LANGS.map((code) => (
        <button key={code} type="button" role="radio" lang={code}
          aria-checked={lang === code}
          aria-label={NAMES[code]} title={NAMES[code]}
          className={`view-switch-btn${lang === code ? ' on' : ''}`}
          onClick={() => pick(code)}>
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
