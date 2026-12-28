"use server";

import { revalidatePath } from "next/cache";
import { AppointmentInput, AppointmentStatusInput, customerHref } from "@/lib/customer-dossier";
import { getRepo } from "./index";

export async function createCustomerAppointment(input: unknown) {
  const result = AppointmentInput.safeParse(input);
  if (!result.success) return { error: "Controleer de titel, datum en tijd." };
  const { contactId, title, date, time, note } = result.data;
  try {
    const repo = await getRepo();
    const [contact] = await repo.list("contacts", { column: "id", values: [contactId] });
    if (!contact) return { error: "Dit klantdossier is niet beschikbaar." };
    await repo.insert("customer_appointments", {
      contact_id: contact.id, title, scheduled_on: date, scheduled_time: time || null, note: note || null,
    });
    revalidatePath(customerHref(contactId));
    return { error: null };
  } catch {
    return { error: "De afspraak kon niet worden opgeslagen. Probeer het opnieuw." };
  }
}

export async function setCustomerAppointmentStatus(input: unknown) {
  const result = AppointmentStatusInput.safeParse(input);
  if (!result.success) return { error: "Kies een geldige status." };
  const { contactId, appointmentId, status } = result.data;
  try {
    const saved = await (await getRepo()).setCustomerAppointmentStatus(contactId, appointmentId, status);
    if (!saved) return { error: "Deze afspraak hoort niet bij dit klantdossier." };
    revalidatePath(customerHref(contactId));
    return { error: null };
  } catch {
    return { error: "De afspraak kon niet worden bijgewerkt. Probeer het opnieuw." };
  }
}
