/**
 * Where a repeat most likely goes: the same half of the year, a year later
 * (F26 opens on F27). '' when the app has no such season yet.
 */
export const nextOf = (season, seasons) => {
  const m = /^([SF])(\d{2})$/.exec(season || '');
  const next = m ? `${m[1]}${String(Number(m[2]) + 1).padStart(2, '0')}` : '';
  return seasons.includes(next) ? next : '';
};

/**
 * The styles picked for a bulk edit, by what will happen to them: `go` are
 * repeated, moved or deleted, `already` are in that season as the same
 * garment, and `locked` may not be moved or deleted. A repeat only reads the
 * style, so a locked one is repeated like any other. `there` is the ids the
 * season has, null while that is not known.
 */
export const sorted = (styles, doing, there) => {
  const shut = (r) => doing !== 'repeat' && !!r.locked;
  const has = (r) => doing !== 'delete' && !!there?.has(r.id);
  return {
    locked: styles.filter(shut),
    already: styles.filter((r) => !shut(r) && has(r)),
    go: styles.filter((r) => !shut(r) && !has(r)),
  };
};
