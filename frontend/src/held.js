/**
 * Yellow as well, but filled: ProtoTap brought the value in as a temporary
 * one and nobody has replaced it. It goes white when it is changed, or when
 * the prototype is Final. The class for a box holding `value`, or ''.
 */
export const heldIn = (temporary) => (key, value) => (
  temporary[key] != null && value != null && value !== ''
    && (temporary[key] === value || Number(temporary[key]) === Number(value))
    ? 'is-temporary' : '');
