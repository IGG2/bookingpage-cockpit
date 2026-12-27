import { expect, test } from "vitest";
import { loadCustomerDossier } from "@/data/customer-dossier";
import { seedCustomerDossier } from "@/data/demo-seed";
import { MemoryRepo } from "@/data/memory-repo";
import { bookingQuoteNote, DEFAULT_BOOKING_QUOTE } from "@/lib/booking-quotes";
import { AppointmentInput, externalCustomerUrl, sortCustomerAppointments } from "@/lib/customer-dossier";

test("dossier hergebruikt zes gegevensbronnen zonder dubbele of verkeerd gekoppelde gegevens", async () => {
  const repo = new MemoryRepo();
  await seedCustomerDossier(repo);
  const [customer, other] = await repo.list("contacts");
  const [deal] = await repo.list("deals");
  const [project] = await repo.list("projects");
  const foreignDeal = await repo.insert("deals", { contact_id: other.id });
  const foreignProject = await repo.insert("projects", { deal_id: foreignDeal.id, name: "Ander project" });
  await repo.insert("notes", { contact_id: customer.id, body: bookingQuoteNote(foreignDeal.id, DEFAULT_BOOKING_QUOTE, "Verkeerd gekoppeld") });
  await repo.insert("touchpoints", { contact_id: customer.id, deal_id: foreignDeal.id, channel: "mail", direction: "in", note: "Andere deal" });
  await repo.insert("payments", { project_id: project.id, deal_id: foreignDeal.id, amount_cents: 999, currency: "USD" });
  await repo.insert("tasks", { project_id: foreignProject.id, title: "Onverwante opdracht" });
  await repo.insert("customer_appointments", { contact_id: other.id, title: "Ander gesprek", scheduled_on: "2027-01-05" });
  const projectOnly = await repo.insert("payments", {
    project_id: project.id, amount_cents: 1234, currency: "USD", date: "2027-01-05", type: "aanbetaling", status: "ontvangen",
  });
  const dealOnly = await repo.insert("payments", {
    deal_id: deal.id, amount_cents: 4321, currency: "SRD", date: "2027-01-06", type: "eindbetaling", status: "verwacht",
  });
  const dossier = await loadCustomerDossier(repo, customer.id);
  expect(dossier).toMatchObject({
    contact: { id: customer.id },
    deals: [{ id: deal.id }],
    drafts: [{ dealId: deal.id, selection: DEFAULT_BOOKING_QUOTE }],
    projects: [{ id: project.id }],
    tasks: [{ project_id: project.id, title: "Controleer de proefboeking" }],
    touchpoints: [{ channel: "whatsapp", direction: "in", note: "Bedankt, ik wil de demo bekijken." }],
    calendar: { available: true, appointments: [{ contact_id: customer.id, title: "Demo bespreken" }] },
  });
  expect(dossier?.payments).toHaveLength(3);
  expect(dossier?.payments.map(row => row.id)).toEqual(expect.arrayContaining([projectOnly.id, dealOnly.id]));
  expect(await loadCustomerDossier(repo, crypto.randomUUID())).toBeNull();
  expect(await repo.setCustomerAppointmentStatus(other.id, dossier!.calendar.appointments[0].id, "afgerond")).toBe(false);
});

test("afspraken valideren een Surinaamse lokale datum en tijd, en vooraan staan geplande afspraken", async () => {
  const contactId = crypto.randomUUID();
  const input = { contactId, title: "Demogesprek", note: "", date: "2027-01-04", time: "09:30" };
  expect(AppointmentInput.safeParse(input).success).toBe(true);
  expect(AppointmentInput.safeParse({ ...input, date: "2027-02-30" }).success).toBe(false);
  expect(AppointmentInput.safeParse({ ...input, time: "24:00" }).success).toBe(false);
  expect(AppointmentInput.safeParse({ ...input, time: "" }).success).toBe(true);
  const repo = new MemoryRepo();
  await repo.insertFixture("contacts", { name: "Fictieve klant" }, contactId);
  const previous = await repo.insert("customer_appointments", { contact_id: contactId, title: "Oud", scheduled_on: "2027-01-01" });
  const soon = await repo.insert("customer_appointments", { contact_id: contactId, title: "Eerst", scheduled_on: "2027-01-04" });
  const cancelled = await repo.insert("customer_appointments", { contact_id: contactId, title: "Vervallen", scheduled_on: "2027-01-05", status: "geannuleerd" });
  expect(sortCustomerAppointments([previous, cancelled, soon], "2027-01-04").map(a => a.id)).toEqual([soon.id, cancelled.id, previous.id]);
  expect(externalCustomerUrl("javascript:alert(1)")).toBeNull();
  expect(externalCustomerUrl("https://user:pass@example.com")).toBeNull();
});
