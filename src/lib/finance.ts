import type { Period } from "./period";
import { localDay } from "./today";

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

/** Kalendermaanden rond 'nu' (Surinaamse tijd): `back` terug, huidige, `fwd` vooruit. */
export function monthPeriods(now: Date, back: number, fwd: number): { label: string; current: boolean; period: Period }[] {
  const [y, m] = localDay(now).split("-").map(Number);
  const out = [];
  for (let i = -back; i <= fwd; i++) {
    const start = new Date(Date.UTC(y, m - 1 + i, 1));
    const end = new Date(Date.UTC(y, m + i, 0));
    out.push({ label: `${MONTHS[start.getUTCMonth()]} ${start.getUTCFullYear()}`, current: i === 0, period: { start, end } });
  }
  return out;
}
