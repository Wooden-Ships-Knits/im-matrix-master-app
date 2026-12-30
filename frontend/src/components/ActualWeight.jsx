/**
 * What the tablets weighed (backend/app/time_test.py), on the line of the
 * box that holds the weight the style is costed on: the Actual of its time
 * test, or on ProtoTap what was recorded of its first sample. It goes into
 * that box when somebody presses Use, never by itself: a weight changes the
 * price.
 */
export default function ActualWeight({ recorded, value, unit, now, onUse }) {
  return (
    <span className="wt-actual">
      {recorded ? <span>Recorded {value} {unit}</span> : <span>Actual {value} {unit}</span>}
      {Number(now) !== Number(value) && (
        <button type="button" className="ci-use" onClick={onUse}>Use</button>
      )}
    </span>
  );
}
