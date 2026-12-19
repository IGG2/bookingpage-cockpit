import { expect, test } from "vitest";
import { bookingAvailability, businessDate, calculateAvailableStarts, createBooking, updateBookingStatus, validBusinessDate, type CalendarDay, type BookingService, type BookingRequest } from "@/lib/product-cores/booking";

const day: CalendarDay = { businessId: "test-business", resourceId: "staff-1", date: "2027-01-12", timezone: "America/Paramaribo", step: 15, windows: [{ start: 540, end: 720 }, { start: 780, end: 900 }], blocked: [{ start: 630, end: 645 }] };
const service: BookingService = { id: "example-service", duration: 30, buffer: 15, priceCents: 12500, currency: "SRD" };
const request: BookingRequest = { resourceId: day.resourceId, date: day.date, serviceId: service.id, start: 540, requestKey: "req-1" };
const reserve = () => createBooking(day, service, [], request, "test-id").booking;

test("openingstijden, pauzes, blokkades en buffer inclusief sluiten", () => {
  const starts = bookingAvailability(day, service, []);
  expect(starts).toEqual([540,555,570,585,645,660,675,780,795,810,825,840,855]);
  expect(bookingAvailability({ ...day, windows: [] }, service, [])).toEqual([]);
  expect(calculateAvailableStarts([{ start: 0, end: 60 }], [{ start: 30, end: 45 }], 30, 0, 15)).toEqual([0]);
});
test("beschikbaarheid per resource en datum; prijs/duur vastgelegd uit vertrouwde dienst", () => {
  const booking = reserve();
  expect(booking).toMatchObject({ priceCents: 12500, currency: "SRD", end: 570, busyUntil: 585, status: "confirmed" });
  expect(bookingAvailability(day, service, [booking])).not.toContain(555);
  expect(bookingAvailability(day, service, [booking])).toContain(585);
  expect(bookingAvailability({ ...day, resourceId: "staff-2" }, service, [booking])).toContain(540);
  expect(bookingAvailability({ ...day, date: "2027-01-13" }, service, [booking])).toContain(540);
  expect(() => createBooking(day, service, [booking], { ...request, requestKey: "req-2", start: 555 }, "new-id")).toThrow("Slot niet beschikbaar");
});
test("herhaalde aanvraag is idempotent en herprijst niet; gewijzigde aanvraag met zelfde sleutel geblokkeerd", () => {
  const booking = reserve();
  expect(createBooking(day, { ...service, priceCents: 20000 }, [booking], request, "unused-id")).toEqual({ booking, repeated: true });
  expect(() => createBooking(day, service, [booking], { ...request, start: 660 }, "new-id")).toThrow("Afspraaksleutel");
});
test("annulering geeft precies het juiste slot vrij, herhaling wijzigt niets", () => {
  const a = reserve();
  const b = createBooking(day, service, [a], { ...request, start: 585, requestKey: "req-2" }, "test-2").booking;
  const cancelled = updateBookingStatus(day.businessId, [a,b], a.id, "cancelled");
  expect(a.status).toBe("confirmed");
  expect(bookingAvailability(day, service, [cancelled,b])).toContain(540);
  expect(bookingAvailability(day, service, [cancelled,b])).not.toContain(585);
  expect(updateBookingStatus(day.businessId, [cancelled,b], a.id, "cancelled")).toEqual(cancelled);
  expect(() => updateBookingStatus(day.businessId, [cancelled,b], a.id, "completed")).toThrow("definitief");
  expect(bookingAvailability(day, service, [updateBookingStatus(day.businessId, [a], a.id, "completed")])).not.toContain(540);
  expect(bookingAvailability(day, service, [updateBookingStatus(day.businessId, [a], a.id, "noshow")])).toContain(540);
});
test("vreemde tenant faalt gesloten zonder uitlekken, conflicterende of corrupte IDs geweigerd", () => {
  const booking = reserve();
  const foreign = { ...booking, businessId: "other-tenant" };
  expect(() => bookingAvailability(day, service, [foreign])).toThrow("Ongeldige werkruimte");
  expect(() => updateBookingStatus(day.businessId, [foreign], booking.id, "cancelled")).toThrow("Ongeldige werkruimte");
  expect(() => createBooking(day, service, [foreign], request, "id")).toThrow("Ongeldige werkruimte");
  expect(() => bookingAvailability(day, service, [booking, booking])).toThrow("Ongeldige afspraakgegevens");
  expect(() => updateBookingStatus(day.businessId, [], "missing", "cancelled")).toThrow("Afspraak niet gevonden");
});
test("business dates, verschillende tijdzones, geldbedragen en invalide agenda", () => {
  expect(validBusinessDate("2028-02-29")).toBe(true);
  expect(validBusinessDate("2027-02-29")).toBe(false);
  expect(validBusinessDate("2027-2-01")).toBe(false);
  expect(businessDate(new Date("2027-01-12T03:30:00Z"), "America/Paramaribo")).toBe("2027-01-12");
  expect(businessDate(new Date("2027-01-12T03:30:00Z"), "America/Jamaica")).toBe("2027-01-11");
  expect(() => bookingAvailability({ ...day, timezone: "bad" }, service, [])).toThrow("tijdzone");
  expect(() => bookingAvailability({ ...day, windows: [{ start: 540, end: 630 }, { start: 600, end: 700 }] }, service, [])).toThrow("Overlappende");
  expect(() => bookingAvailability(day, { ...service, priceCents: 1.5 }, [])).toThrow("Ongeldige dienst");
  expect(() => bookingAvailability(day, { ...service, buffer: -1 }, [])).toThrow("Ongeldige dienst");
  expect(() => createBooking(day, service, [], { ...request, date: "2027-01-13" }, "id")).toThrow("past niet");
  expect(() => createBooking(day, service, [], { ...request, start: 541 }, "id")).toThrow("Slot niet beschikbaar");
});
