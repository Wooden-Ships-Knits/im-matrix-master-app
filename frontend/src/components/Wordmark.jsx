import { Link } from 'react-router-dom';

/**
 * The app's name, in one place.
 *
 * It was written out in seven files, so renaming it meant finding all seven —
 * which is how the title in index.html ends up disagreeing with the header.
 *
 * Renamed on 22 Dec 2026 from "PDM" (Product Data Management) to "DEV
 * DASHBOARD". The new name says what it is in full, so there is no longer an
 * abbreviation to expand beside it: APP_NAME_FULL is empty, and the places
 * that drew the expansion draw nothing while it is.
 */
export const APP_NAME = 'DEV DASHBOARD';
export const APP_NAME_FULL = '';

/**
 * PT In Fashion's mark beside the name, on every header (25 Dec 2026: "the
 * logo of PT In Fashion also appear around here not only the favicon"). The
 * same file the browser tab shows, with its empty margin cropped off by the
 * viewBox after the #. Its letter is near black, so it stands on
 * a white tile of its own (.logo-tile) and not straight on the dark band.
 */
export default function Wordmark({ to = '/', centred = false }) {
  const inner = (
    <>
      <img className="logo-tile" src="/icon.svg#svgView(viewBox(58,52,408,408))" alt="PT In Fashion" />
      <span className="logo-mark">{APP_NAME}</span>
      {APP_NAME_FULL && <span className="logo-expand">{APP_NAME_FULL}</span>}
    </>
  );
  const className = `logo${centred ? ' logo-center' : ''}`;

  // On the home page the name is not a link to the page you are already on.
  if (!to) return <div className={className}>{inner}</div>;
  return <Link to={to} className={className}>{inner}</Link>;
}
