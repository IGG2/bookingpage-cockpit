/** Periode met inclusieve start- en einddatum. */
export type Period = { start: Date; end: Date };

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const inPeriod = (day: string, p: Period) => day >= isoDay(p.start) && day <= isoDay(p.end);

/** Aantal kalendermaanden van de maand van `fromDay` t/m de maand van `toDay` (0 als from > to). */
export function monthsInclusive(fromDay: string, toDay: string): number {
  const [fy, fm] = fromDay.split("-").map(Number);
  const [ty, tm] = toDay.split("-").map(Number);
  return Math.max(0, (ty - fy) * 12 + (tm - fm) + 1);
}
