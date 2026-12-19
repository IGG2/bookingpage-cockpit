"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types";
import type { TemplateId } from "@/lib/template-catalog";
import { availableSlots, DEMO_BOOKINGS, DEMO_PRODUCTS, DEMO_SERVICES, demoCart, formatSlot, quoteDemo, reserveDemoSlot, simulateDemoOrder, type Cart, type Slot } from "@/lib/template-demo";

const money = (cents: number, currency: Currency) => formatMoney({ cents, currency });

function BookingDemo({ currency }: { currency: Currency }) {
  const [serviceId, setServiceId] = useState<string>(DEMO_SERVICES[0].id);
  const [reserved, setReserved] = useState<Slot[]>([...DEMO_BOOKINGS]);
  const [slot, setSlot] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const service = DEMO_SERVICES.find(s => s.id === serviceId)!;
  const slots = availableSlots(service.duration, reserved);
  return <div className="space-y-3">
    <label className="block text-sm">Dienst<select className="input mt-1" value={serviceId} onChange={e => { setServiceId(e.target.value); setSlot(null); setMessage(""); }}>
      {DEMO_SERVICES.map(s => <option key={s.id} value={s.id}>{s.name} · {s.duration} min · {money(s.cents, currency)}</option>)}
    </select></label>
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Beschikbare tijden (voorbeeldag)</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {slots.map(s => <button key={s} type="button" aria-pressed={slot === s} className={`min-h-11 rounded-xl border px-2 text-sm font-medium ${slot === s ? "border-accent bg-blue-50 text-accent" : "border-line bg-bg"}`} onClick={() => { setSlot(s); setMessage(""); }}>{formatSlot(s)}</button>)}
      </div>
      {!slots.length && <p className="text-sm text-muted">Geen beschikbare tijden. Herstel de demo om opnieuw te proberen.</p>}
      <p className="text-xs text-muted">10:00–10:30 is al bezet in de fictieve agenda.</p>
    </fieldset>
    <button type="button" className="btn-primary w-full" disabled={slot === null} onClick={() => {
      if (slot === null) return;
      setReserved(reserveDemoSlot(slot, service.duration, reserved));
      setMessage(`Voorbeeldafspraak om ${formatSlot(slot)} bevestigd. Het tijdslot is nu bezet.`);
      setSlot(null);
    }}>Simuleer boeking</button>
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    <button type="button" className="text-sm text-accent" onClick={() => { setReserved([...DEMO_BOOKINGS]); setSlot(null); setMessage(""); }}>Herstel demo</button>
  </div>;
}

function ShopDemo({ currency }: { currency: Currency }) {
  const [products, setProducts] = useState([...DEMO_PRODUCTS]);
  const [cart, setCart] = useState<Cart>({});
  const [method, setMethod] = useState<"pickup" | "delivery">("pickup");
  const [accepted, setAccepted] = useState(false);
  const [message, setMessage] = useState("");
  const total = demoCart(products, cart, method);
  return <div className="space-y-3">
    <div className="row-list">
      {products.map(product => {
        const qty = cart[product.id] ?? 0;
        return <div key={product.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0"><p className="font-medium">{product.name}</p><p className="text-sm text-muted">{money(product.cents, currency)} · voorraad {product.stock}</p></div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-ghost min-h-11 min-w-11 px-2" aria-label={`Verwijder ${product.name}`} disabled={qty === 0} onClick={() => { setCart(c => ({ ...c, [product.id]: qty - 1 })); setMessage(""); }}>−</button>
            <span aria-label={`Aantal ${product.name}`} className="w-5 text-center tabular-nums">{qty}</span>
            <button type="button" className="btn-ghost min-h-11 min-w-11 px-2" aria-label={`Voeg ${product.name} toe`} disabled={qty >= product.stock} onClick={() => { setCart(c => ({ ...c, [product.id]: qty + 1 })); setMessage(""); }}>+</button>
          </div>
        </div>;
      })}
    </div>
    <label className="block text-sm">Leverwijze<select className="input mt-1" value={method} onChange={e => setMethod(e.target.value === "delivery" ? "delivery" : "pickup")}><option value="pickup">Ophalen</option><option value="delivery">Bezorgen (voorbeeldtarief)</option></select></label>
    <div className="rounded-xl bg-bg p-3 text-sm space-y-1">
      <p className="flex justify-between">Subtotaal <span>{money(total.subtotal, currency)}</span></p>
      <p className="flex justify-between">Bezorging <span>{money(total.delivery, currency)}</span></p>
      <p className="flex justify-between font-semibold">Totaal <span data-testid="demo-shop-total">{money(total.total, currency)}</span></p>
    </div>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={accepted} onChange={e => setAccepted(e.target.checked)} /> Ik begrijp dat dit een simulatie zonder betaling is.</label>
    <button type="button" className="btn-primary w-full" disabled={!accepted || !total.count} onClick={() => {
      const result = simulateDemoOrder(products, cart, method, accepted);
      setProducts(result.products); setCart({}); setAccepted(false);
      setMessage(`Voorbeeldbestelling van ${money(result.order.total, currency)} geregistreerd: wacht op betaling. Voorraad aangepast in deze preview.`);
    }}>Simuleer bestelling</button>
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    <button type="button" className="text-sm text-accent" onClick={() => { setProducts([...DEMO_PRODUCTS]); setCart({}); setMethod("pickup"); setAccepted(false); setMessage(""); }}>Herstel demo</button>
  </div>;
}

function QuoteDemo({ currency }: { currency: Currency }) {
  const [rooms, setRooms] = useState("2");
  const [baths, setBaths] = useState("1");
  const [extra, setExtra] = useState(false);
  const [result, setResult] = useState<number | null>(null);
  const [error, setError] = useState("");
  function clear() { setResult(null); setError(""); }
  return <form className="space-y-3" onSubmit={e => {
    e.preventDefault();
    try {
      if (!rooms.trim() || !baths.trim()) throw new Error("Verplicht");
      setResult(quoteDemo(Number(rooms), Number(baths), extra).cents); setError("");
    } catch { setResult(null); setError("Vul per veld 0–10 in, met minimaal één ruimte."); }
  }}>
    <div className="grid grid-cols-2 gap-2">
      <label className="text-sm">Kamers<input className="input mt-1" type="number" min={0} max={10} step={1} required value={rooms} onChange={e => { setRooms(e.target.value); clear(); }} /></label>
      <label className="text-sm">Badkamers<input className="input mt-1" type="number" min={0} max={10} step={1} required value={baths} onChange={e => { setBaths(e.target.value); clear(); }} /></label>
    </div>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={extra} onChange={e => { setExtra(e.target.checked); clear(); }} /> Extra materiaal (voorbeeld)</label>
    <button type="submit" className="btn-primary w-full">Bereken indicatie</button>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {result !== null && <div role="status" className="rounded-xl bg-bg p-3"><p className="text-sm text-muted">Indicatie met fictieve prijsregels</p><p className="text-2xl font-semibold">{money(result, currency)}</p><p className="text-xs text-muted">Nog te beoordelen; geen definitieve of verzonden offerte.</p></div>}
  </form>;
}

export function TemplateDemo({ template, currency, name }: { template: TemplateId; currency: Currency; name: string }) {
  return <section className="card min-w-0 space-y-3" aria-labelledby="voorbeeldflow">
    <div>
      <h2 id="voorbeeldflow" className="font-semibold">Interactieve voorbeeldflow</h2>
      <p className="text-sm text-muted">Fictieve prijzen en data. Alleen in dit scherm; geen database, betalingen of berichten.</p>
    </div>
    <div className="rounded-xl bg-navy p-4 text-white">
      <p className="text-xs text-white/70">Voorbeeld van klantweergave</p>
      <p className="mt-1 break-words text-xl font-semibold">{name.trim() || "Voorbeeldbedrijf"}</p>
    </div>
    {template === "booking" ? <BookingDemo key={currency} currency={currency} /> : template === "webshop" ? <ShopDemo key={currency} currency={currency} /> : <QuoteDemo key={currency} currency={currency} />}
  </section>;
}
