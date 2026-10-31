// OHM dates: YYYY, YYYY-MM or YYYY-MM-DD with 4-digit years. BCE years are negative, e.g. -0500.
const DATE_RE = /^(-?\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

export function parseDate(value) {
  if (typeof value !== "string") return null;
  const match = DATE_RE.exec(value.trim());
  if (!match) return null;

  const year = parseInt(match[1], 10);
  const month = match[2] ? parseInt(match[2], 10) : null;
  const day = match[3] ? parseInt(match[3], 10) : null;

  if (month !== null && (month < 1 || month > 12)) return null;
  if (day !== null) {
    // Day 0 of next month is the last day of this month
    const lastDay = new Date(Date.UTC(2000, month, 0)).getUTCDate();
    const maxDay = month === 2 && !isLeapYear(year) ? 28 : lastDay;
    if (day < 1 || day > maxDay) return null;
  }

  return { year, month, day };
}

export function isValidDate(value) {
  return parseDate(value) !== null;
}

// Compare two date strings. Invalid or missing dates sort last.
export function compareDates(a, b) {
  const pa = parseDate(a);
  const pb = parseDate(b);
  if (!pa && !pb) return 0;
  if (!pa) return 1;
  if (!pb) return -1;
  return (pa.year - pb.year) ||
    ((pa.month ?? 1) - (pb.month ?? 1)) ||
    ((pa.day ?? 1) - (pb.day ?? 1));
}

// Expand a partial date to YYYY-MM-DD, e.g. "1871" -> "1871-01-01".
// The OHM time slider only accepts full dates.
export function toFullDate(value) {
  const date = parseDate(value);
  if (!date) return null;
  const sign = date.year < 0 ? "-" : "";
  const year = String(Math.abs(date.year)).padStart(4, "0");
  const month = String(date.month ?? 1).padStart(2, "0");
  const day = String(date.day ?? 1).padStart(2, "0");
  return `${sign}${year}-${month}-${day}`;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}
