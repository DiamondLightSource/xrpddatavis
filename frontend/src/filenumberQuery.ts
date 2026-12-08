/** A parsed file-number search: `match` is null when the query is empty
 * (no filtering) and `valid` is false when any part could not be read. */
export interface FilenumberQuery {
  match: ((filenumber: number | null) => boolean) | null;
  valid: boolean;
}

type Range = [number, number];

const TOKEN = /^(\d+)?\s*(-|–|\.\.)?\s*(\d+)?$/;

/**
 * Parses comma- or space-separated file numbers and ranges:
 * `5`, `3-8`, `3..8`, `10-` (10 and up), `-4` (up to 4), e.g. `1-5, 8, 12-`.
 * An invalid query matches nothing so a typo doesn't silently show every plot.
 */
export function parseFilenumberQuery(text: string): FilenumberQuery {
  const trimmed = text.trim();
  if (!trimmed) return { match: null, valid: true };

  // split on commas, and on whitespace that isn't around a range separator
  const tokens = trimmed
    .replace(/\s*(-|–|\.\.)\s*/g, "$1")
    .split(/[\s,;]+/)
    .filter(Boolean);

  const ranges: Range[] = [];
  for (const token of tokens) {
    const m = TOKEN.exec(token);
    if (!m || (m[1] === undefined && m[3] === undefined)) return { match: () => false, valid: false };
    const [, lo, sep, hi] = m;
    if (!sep) {
      if (hi !== undefined) return { match: () => false, valid: false };
      ranges.push([Number(lo), Number(lo)]);
      continue;
    }
    const from = lo === undefined ? -Infinity : Number(lo);
    const to = hi === undefined ? Infinity : Number(hi);
    ranges.push(from <= to ? [from, to] : [to, from]);
  }

  return {
    valid: true,
    match: (n) => n !== null && ranges.some(([from, to]) => n >= from && n <= to),
  };
}
