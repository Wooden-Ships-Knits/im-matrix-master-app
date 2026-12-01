import { Link } from 'react-router-dom';
import { useSeason, seasonName } from '../season.js';

/**
 * Which season this screen is showing, at the right of the band.
 *
 * The pages used to ask — a Season picker at the top of the Matrix, the
 * checklist and the design sheets, three answers to one question. They are
 * all pointed at the season chosen on the front door now, which means the
 * screens no longer say which one that is. This says it.
 *
 * A link, not a label: the season is changed at the front door, and a page
 * that states the season without offering a way to change it sends people
 * hunting for the picker that used to be there.
 */
export default function SeasonTag() {
  const season = useSeason();
  return (
    <Link to="/" className={`band-season${season ? '' : ' is-empty'}`}
      title={season
        ? `Showing ${seasonName(season)} — change it on the main menu`
        : 'Choose a season on the main menu'}>
      <span className="band-season-code">
        {season ? seasonName(season) : 'No season'}
      </span>
      <span className="band-season-note">Change</span>
    </Link>
  );
}
