import { useEffect, useState } from 'react';
import { api } from '../api.js';

/**
 * Shown across the top of every page when the backend says it is a dev one.
 *
 * The development and production sites are identical to look at, and only one
 * of them holds the data people rely on — so the difference has to be visible
 * rather than remembered.
 *
 * It renders nothing in production. A banner that is usually there is a
 * banner nobody reads.
 */
export default function DevBanner() {
  const [info, setInfo] = useState(null);

  useEffect(() => {
    // A failure here must never blank the page it sits above: no banner is
    // the right answer when we cannot tell which environment this is.
    api.health()
      .then((h) => { if (h?.dev) setInfo(h); })
      .catch(() => {});
  }, []);

  if (!info) return null;

  return (
    <div className="dev-banner" role="status"
      title={'Not the live site \u2014 this database can be reset'
        + ' without notice'}>
      {/* "DEVELOPMENT · Not the live site" until 4 Dec 2026. The second
          half was a sub-line saying what the first half already said, so
          it is the title now and the band is one phrase.

          The database name and the reset warning came off the band on
          26 Nov 2026, while the app was being walked through with the
          team. Both are true, but read over someone's shoulder they
          sound like a warning about the work being shown rather than
          about the environment. They are in the title with the rest:
          {' '}— this database is {info.db_name || 'local'} and
          anything here can be reset without notice. */}
      <strong>UNDER DEVELOPMENT</strong>
    </div>
  );
}
