"use client";

import { useRef, useState, useTransition } from "react";
import { createCustomerAppointment, setCustomerAppointmentStatus } from "@/data/customer-appointment-actions";
import { APPOINTMENT_LABELS, APPOINTMENT_STATUS } from "@/lib/customer-dossier";
import type { CustomerAppointment } from "@/lib/types";

export function AddCustomerAppointment({ contactId, today }: { contactId: string; today: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const details = useRef<HTMLDetailsElement>(null);

  return (
    <>
      <details ref={details} className="rounded-xl border border-line p-3">
        <summary className="font-medium text-accent">Afspraak vastleggen</summary>
        <form className="mt-3 grid gap-3 text-sm sm:grid-cols-2" onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          setError(null);
          setFeedback("");
          start(async () => {
            const result = await createCustomerAppointment({
              contactId, title: data.get("title"), date: data.get("date"), time: data.get("time"), note: data.get("note"),
            });
            if (result.error) { setError(result.error); return; }
            form.reset();
            if (details.current) details.current.open = false;
            setFeedback("Afspraak opgeslagen.");
          });
        }}>
          <label className="sm:col-span-2">Onderwerp<input name="title" required minLength={2} maxLength={120} className="input mt-1" /></label>
          <label>Datum<input name="date" type="date" required defaultValue={today} className="input mt-1" /></label>
          <label>Tijd <span className="text-muted">(Suriname, optioneel)</span><input name="time" type="time" className="input mt-1" /></label>
          <label className="sm:col-span-2">Notitie <span className="text-muted">(optioneel)</span><textarea name="note" rows={2} maxLength={500} className="input mt-1" /></label>
          <button className="btn-primary justify-self-start" disabled={pending}>{pending ? "Bezig met opslaan…" : "Afspraak opslaan"}</button>
          {error && <p role="alert" className="text-danger sm:col-span-2">{error}</p>}
        </form>
      </details>
      {feedback && <p role="status" className="text-sm text-ok">{feedback}</p>}
    </>
  );
}

export function AppointmentStatus({ appointment }: { appointment: CustomerAppointment }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return <div className="space-y-1">
    <select aria-label={`Status van ${appointment.title}`} value={appointment.status} disabled={pending} className="input h-9 py-1"
      onChange={event => {
        const status = event.currentTarget.value;
        setError(null);
        start(async () => {
          const result = await setCustomerAppointmentStatus({ contactId: appointment.contact_id, appointmentId: appointment.id, status });
          setError(result.error);
        });
      }}>
      {APPOINTMENT_STATUS.map(value => <option key={value} value={value}>{APPOINTMENT_LABELS[value]}</option>)}
    </select>
    {error && <p role="alert" className="text-xs text-danger">{error}</p>}
  </div>;
}
