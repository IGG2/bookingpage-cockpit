/** Booking Core v0.1.0. Pure domain functions, no provider, database or UI dependencies. */
export const BOOKING_CORE_VERSION = "0.1.0";
export type BookingCurrency = "SRD" | "USD" | "JMD" | "EUR";
export const BOOKING_TIMEZONES = ["America/Paramaribo", "America/Jamaica"] as const;
export type Interval = { readonly start: number; readonly end: number };
export type BookingStatus = "confirmed" | "completed" | "cancelled" | "noshow";
export type BookingService = {
  readonly id: string; readonly duration: number; readonly buffer: number;
  readonly priceCents: number; readonly currency: BookingCurrency;
};
export type CalendarDay = {
  readonly businessId: string; readonly resourceId: string; readonly date: string;
  readonly timezone: string; readonly step: number;
  readonly windows: readonly Interval[]; readonly blocked: readonly Interval[];
};
export type BookingRequest = {
  readonly requestKey: string; readonly resourceId: string; readonly date: string;
  readonly serviceId: string; readonly start: number;
};
export type Booking = {
  readonly id: string; readonly businessId: string; readonly request: BookingRequest;
  readonly timezone: string; readonly end: number; readonly busyUntil: number;
  readonly priceCents: number; readonly currency: BookingCurrency; readonly status: BookingStatus;
};

const isInteger = (v: number, min: number, max: number) => Number.isSafeInteger(v) && v >= min && v <= max;
const isId = (v: string) => typeof v === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
export function validBusinessDate(date: string): boolean {
  if (typeof date !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}
function validateTimezone(zone: string) {
  if (!BOOKING_TIMEZONES.some(t => t === zone)) throw new Error("Ongeldige of nog niet ondersteunde tijdzone");
  try { new Intl.DateTimeFormat("en", { timeZone: zone }).format(0); }
  catch { throw new Error("Ongeldige tijdzone"); }
}
export function businessDate(now: Date, timezone: string): string {
  validateTimezone(timezone);
  if (!Number.isFinite(now.getTime())) throw new Error("Ongeldige datum");
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const value = (type: string) => parts.find(p => p.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}
export function validateService(service: BookingService) {
  if (!isId(service.id) || !isInteger(service.duration, 1, 1440) || !isInteger(service.buffer, 0, 1439)
    || service.duration + service.buffer > 1440 || !isInteger(service.priceCents, 0, 100_000_000)
    || !["SRD", "USD", "JMD", "EUR"].includes(service.currency)) throw new Error("Ongeldige dienst");
}
function validateInterval(i: Interval) {
  if (!isInteger(i.start, 0, 1439) || !isInteger(i.end, 1, 1440) || i.end <= i.start) throw new Error("Ongeldig tijdsinterval");
}
function overlap(a: Interval, b: Interval) {
  return a.start < b.end && b.start < a.end;
}
function validateCalendar(day: CalendarDay) {
  if (!isId(day.businessId) || !isId(day.resourceId) || !validBusinessDate(day.date) || !isInteger(day.step, 1, 1440)) throw new Error("Ongeldige agenda");
  validateTimezone(day.timezone);
  for (const range of [...day.windows, ...day.blocked]) validateInterval(range);
  const sorted = [...day.windows].sort((a, b) => a.start - b.start);
  if (sorted.some((v, i) => i > 0 && overlap(v, sorted[i-1]))) throw new Error("Overlappende openingstijden");
}
function validateRequest(request: BookingRequest) {
  if (![request.requestKey, request.resourceId, request.serviceId].every(isId) || !validBusinessDate(request.date)
    || !isInteger(request.start, 0, 1439)) throw new Error("Ongeldige afspraak");
}
function validateBookings(businessId: string, bookings: readonly Booking[]) {
  const ids = new Set<string>(), keys = new Set<string>();
  for (const b of bookings) {
    // Fail closed on unscoped input, do not disclose records or silently mix tenants.
    if (b.businessId !== businessId) throw new Error("Ongeldige werkruimte");
    validateRequest(b.request);
    validateTimezone(b.timezone);
    validateInterval({ start: b.request.start, end: b.end });
    if (!isId(b.id) || ids.has(b.id) || keys.has(b.request.requestKey)
      || !isInteger(b.busyUntil, b.end, 1440) || !isInteger(b.priceCents, 0, 100_000_000)
      || !["SRD", "USD", "JMD", "EUR"].includes(b.currency) || !["confirmed", "completed", "cancelled", "noshow"].includes(b.status))
      throw new Error("Ongeldige afspraakgegevens");
    ids.add(b.id); keys.add(b.request.requestKey);
  }
}
export function calculateAvailableStarts(windows: readonly Interval[], occupied: readonly Interval[], duration: number, buffer: number, step: number): number[] {
  if (!isInteger(duration, 1, 1440) || !isInteger(buffer, 0, 1439) || duration + buffer > 1440 || !isInteger(step, 1, 1440)) throw new Error("Ongeldige duur");
  const starts = new Set<number>();
  for (const range of [...windows, ...occupied]) validateInterval(range);
  for (const window of windows) {
    for (let start = window.start; start + duration + buffer <= window.end; start += step) {
      if (!occupied.some(i => overlap(i, { start, end: start + duration + buffer }))) starts.add(start);
    }
  }
  return [...starts].sort((a, b) => a - b);
}
/** Caller must load a scoped snapshot from trusted storage. Booking times use local business minutes; no client UTC conversion. */
export function bookingAvailability(day: CalendarDay, service: BookingService, bookings: readonly Booking[]): number[] {
  validateCalendar(day); validateService(service); validateBookings(day.businessId, bookings);
  const occupied = bookings.filter(b => b.request.resourceId === day.resourceId && b.request.date === day.date && (b.status === "confirmed" || b.status === "completed")).map(b => {
    if (b.timezone !== day.timezone) throw new Error("Tijdzone van afspraak wijkt af");
    return { start: b.request.start, end: b.busyUntil };
  });
  return calculateAvailableStarts(day.windows, [...day.blocked, ...occupied], service.duration, service.buffer, day.step);
}
function sameRequest(a: BookingRequest, b: BookingRequest) {
  return a.requestKey === b.requestKey && a.resourceId === b.resourceId && a.date === b.date && a.serviceId === b.serviceId && a.start === b.start;
}
/**
 * A pure decision against one snapshot. Concurrent persistence MUST atomically recheck
 * availability and enforce uniqueness of business/request key and resource/date/range.
 * businessId and service/agenda are supplied by an authorized server adapter, never by a browser write.
 */
export function createBooking(day: CalendarDay, service: BookingService, bookings: readonly Booking[], input: BookingRequest, id: string): { booking: Booking; repeated: boolean } {
  validateCalendar(day); validateService(service); validateBookings(day.businessId, bookings); validateRequest(input);
  if (input.resourceId !== day.resourceId || input.date !== day.date || input.serviceId !== service.id) throw new Error("Afspraak past niet bij agenda of dienst");
  const existing = bookings.find(b => b.request.requestKey === input.requestKey);
  if (existing) {
    if (!sameRequest(existing.request, input)) throw new Error("Afspraaksleutel is al gebruikt");
    return { booking: existing, repeated: true };
  }
  if (!isId(id) || bookings.some(b => b.id === id)) throw new Error("Ongeldige afspraak-ID");
  if (!bookingAvailability(day, service, bookings).includes(input.start)) throw new Error("Slot niet beschikbaar");
  return { repeated: false, booking: {
    id, businessId: day.businessId, request: { ...input }, timezone: day.timezone,
    end: input.start + service.duration, busyUntil: input.start + service.duration + service.buffer,
    priceCents: service.priceCents, currency: service.currency, status: "confirmed",
  } };
}
/** Status updates require an authorized server adapter and atomic conditional persistence. */
export function updateBookingStatus(businessId: string, bookings: readonly Booking[], id: string, next: Exclude<BookingStatus, "confirmed">): Booking {
  if (!isId(businessId) || !isId(id) || !["cancelled", "completed", "noshow"].includes(next)) throw new Error("Ongeldige afspraakstatus");
  validateBookings(businessId, bookings);
  const booking = bookings.find(b => b.id === id);
  if (!booking) throw new Error("Afspraak niet gevonden");
  if (booking.status === next) return booking;
  if (booking.status !== "confirmed") throw new Error("Afspraakstatus is definitief");
  return { ...booking, status: next };
}
