import { z } from "zod";
import type { CustomerAppointment } from "./types";

export const customerHref = (contactId: string) => `/klanten/${encodeURIComponent(contactId)}`;

export const APPOINTMENT_STATUS = ["gepland", "afgerond", "geannuleerd"] as const;
export const APPOINTMENT_LABELS: Record<CustomerAppointment["status"], string> = {
  gepland: "Gepland", afgerond: "Afgerond", geannuleerd: "Geannuleerd",
};

export const AppointmentInput = z.object({
  contactId: z.uuid(),
  title: z.string().trim().min(2).max(120),
  date: z.iso.date(),
  time: z.union([z.iso.time({ precision: -1 }), z.literal("")]),
  note: z.string().trim().max(500),
});

export const AppointmentStatusInput = z.object({
  contactId: z.uuid(), appointmentId: z.uuid(), status: z.enum(APPOINTMENT_STATUS),
});

export function sortCustomerAppointments(appointments: CustomerAppointment[], today: string) {
  return [...appointments].sort((a, b) => {
    const upcoming = (entry: CustomerAppointment) => entry.status === "gepland" && entry.scheduled_on >= today;
    const aNext = upcoming(a), bNext = upcoming(b);
    if (aNext !== bNext) return aNext ? -1 : 1;
    const order = a.scheduled_on.localeCompare(b.scheduled_on) || (a.scheduled_time ?? "").localeCompare(b.scheduled_time ?? "");
    return aNext ? order : -order;
  });
}

export function externalCustomerUrl(raw: string | null | undefined) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
  } catch { /* Oudere ongeldige links blijven leesbaar via de bron. */ }
  return null;
}
