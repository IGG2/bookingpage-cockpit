"use client";
import { useState, useTransition } from "react";
import { createPaymentAction, createSubscriptionAction, markPaymentReceivedAction, setFxRateAction, setSubscriptionStatusAction } from "@/data/actions";
import { parseAmount } from "@/lib/money";
import { CURRENCIES, type Currency, type PaymentStatus, type PaymentType, type SubscriptionStatus } from "@/lib/types";

const toCents = parseAmount;

function Modal({ title, onClose, onSubmit, children, pending }: { title: string; onClose: () => void; onSubmit: (fd: FormData) => void; children: React.ReactNode; pending: boolean }) {
  return (
    <div className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[3px] grid items-end md:place-items-center p-0 md:p-6" onClick={onClose}>
      <form action={onSubmit} onClick={(e) => e.stopPropagation()} className="card rounded-b-none rounded-t-[22px] md:rounded-[22px] shadow-[0_20px_60px_rgb(0_0_0/0.18)] w-full md:max-w-md space-y-3">
        <h2 className="font-semibold">{title}</h2>
        {children}
        <div className="flex gap-2 justify-end">
          <button type="button" className="btn-ghost" onClick={onClose}>Annuleren</button>
          <button className="btn-primary" disabled={pending}>Opslaan</button>
        </div>
      </form>
    </div>
  );
}

const MoneyFields = () => (
  <div className="grid grid-cols-3 gap-2">
    <label className="block text-sm col-span-2">Bedrag<input name="amount" required inputMode="decimal" className="input mt-1" /></label>
    <label className="block text-sm">Valuta<select name="currency" aria-label="Valuta" className="input mt-1">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
  </div>
);

export function AddPayment({ today, projects }: { today: string; projects: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const submit = (fd: FormData) => start(async () => {
    const s = (k: string) => String(fd.get(k) ?? "");
    await createPaymentAction({ amount_cents: toCents(s("amount")), currency: s("currency") as Currency, type: s("type") as PaymentType,
      status: s("status") as PaymentStatus, date: s("date"), project_id: s("project_id") || null });
    setOpen(false);
  });
  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>Betaling toevoegen</button>
      {open && (
        <Modal title="Betaling" onClose={() => setOpen(false)} onSubmit={submit} pending={pending}>
          <MoneyFields />
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">Soort<select name="type" aria-label="Soort" className="input mt-1"><option value="aanbetaling">Aanbetaling</option><option value="eindbetaling">Eindbetaling</option><option value="maandelijks">Maandelijks</option></select></label>
            <label className="block text-sm">Status<select name="status" aria-label="Status" className="input mt-1"><option value="verwacht">Verwacht</option><option value="ontvangen">Ontvangen</option></select></label>
          </div>
          <label className="block text-sm">Datum<input name="date" type="date" required defaultValue={today} className="input mt-1" /></label>
          <label className="block text-sm">Project<select name="project_id" className="input mt-1"><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </Modal>
      )}
    </>
  );
}

export function AddSubscription({ today, projects }: { today: string; projects: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const submit = (fd: FormData) => start(async () => {
    const s = (k: string) => String(fd.get(k) ?? "");
    await createSubscriptionAction({ plan: s("plan"), amount_cents: toCents(s("amount")), currency: s("currency") as Currency, start_date: s("start_date"), project_id: s("project_id") || null });
    setOpen(false);
  });
  return (
    <>
      <button className="btn-ghost" onClick={() => setOpen(true)}>Abonnement toevoegen</button>
      {open && (
        <Modal title="Abonnement (per maand)" onClose={() => setOpen(false)} onSubmit={submit} pending={pending}>
          <label className="block text-sm">Plan<input name="plan" required defaultValue="Hosting + onderhoud" className="input mt-1" /></label>
          <MoneyFields />
          <label className="block text-sm">Startdatum<input name="start_date" type="date" required defaultValue={today} className="input mt-1" /></label>
          <label className="block text-sm">Project<select name="project_id" className="input mt-1"><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </Modal>
      )}
    </>
  );
}

export function SubStatusButtons({ id, plan, status }: { id: string; plan: string; status: SubscriptionStatus }) {
  const [, start] = useTransition();
  const set = (s: SubscriptionStatus) => start(() => setSubscriptionStatusAction(id, s));
  if (status === "gestopt") return <span className="pill">Gestopt</span>;
  return (
    <div className="flex gap-1">
      {status === "actief"
        ? <button className="btn-ghost py-0.5!" aria-label={`Pauzeer ${plan}`} onClick={() => set("gepauzeerd")}>Pauzeer</button>
        : <button className="btn-ghost py-0.5!" aria-label={`Hervat ${plan}`} onClick={() => set("actief")}>Hervat</button>}
      <button className="btn-ghost py-0.5!" aria-label={`Stop ${plan}`} onClick={() => set("gestopt")}>Stop</button>
    </div>
  );
}

export function MarkReceived({ id }: { id: string }) {
  const [, start] = useTransition();
  return <button className="btn-ghost py-0.5!" onClick={() => start(() => markPaymentReceivedAction(id))}>Ontvangen</button>;
}

export function FxRateForm({ today, current }: { today: string; current: number | null }) {
  const [pending, start] = useTransition();
  return (
    <form className="flex flex-wrap items-end gap-2" action={(fd) => start(() => setFxRateAction({ date: today, usd_to_srd: Number(String(fd.get("rate")).replace(",", ".")) }))}>
      <label className="text-sm min-w-[7rem] flex-1">Koers USD → SRD<input name="rate" required inputMode="decimal" defaultValue={current ?? ""} className="input mt-1" /></label>
      <button className="btn-primary" disabled={pending}>Koers opslaan</button>
    </form>
  );
}
