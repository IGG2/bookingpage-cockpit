/** Fictieve, geïsoleerde scenario's; geen calls naar database of betaal-/berichtproviders. */
export type Slot = { start: number; end: number };
export const DEMO_BOOKINGS: readonly Slot[] = [{ start: 600, end: 630 }];
export const DEMO_SERVICES = [
  { id: "short", name: "Basisbehandeling", duration: 30, cents: 12500 },
  { id: "long", name: "Uitgebreide behandeling", duration: 60, cents: 22500 },
] as const;
export function availableSlots(duration: number, reserved: readonly Slot[]) {
  if (!Number.isSafeInteger(duration) || duration < 30 || duration > 180 || duration % 30 !== 0) throw new Error("Ongeldige duur");
  if (reserved.some(s => !Number.isSafeInteger(s.start) || !Number.isSafeInteger(s.end) || s.start < 540 || s.end > 780 || s.start >= s.end)) throw new Error("Ongeldige reservering");
  const slots: number[] = [];
  for (let start = 540; start + duration <= 780; start += 30) {
    if (reserved.every(s => start + duration <= s.start || start >= s.end)) slots.push(start);
  }
  return slots;
}
export const formatSlot = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export function reserveDemoSlot(start: number, duration: number, reserved: readonly Slot[]) {
  if (!availableSlots(duration, reserved).includes(start)) throw new Error("Slot niet beschikbaar");
  return [...reserved, { start, end: start + duration }];
}

export type DemoProduct = { id: string; name: string; cents: number; stock: number };
export const DEMO_PRODUCTS: readonly DemoProduct[] = [
  { id: "pouch", name: "Accessoire", cents: 15000, stock: 4 },
  { id: "care", name: "Verzorgingsproduct", cents: 22500, stock: 2 },
  { id: "gift", name: "Cadeaupakket", cents: 35000, stock: 3 },
];
export type Cart = Record<string, number>;
export function demoCart(products: readonly DemoProduct[], cart: Cart, method: "pickup" | "delivery") {
  if (method !== "pickup" && method !== "delivery") throw new Error("Ongeldige leverwijze");
  let subtotal = 0, count = 0;
  for (const [id, qty] of Object.entries(cart)) {
    const product = products.find(p => p.id === id);
    if (!product || !Number.isSafeInteger(qty) || qty < 0 || qty > product.stock) throw new Error("Onvoldoende voorraad of ongeldig artikel");
    subtotal += product.cents * qty; count += qty;
  }
  const delivery = method === "delivery" && count ? 5000 : 0;
  return { subtotal, delivery, count, total: subtotal + delivery };
}
export function simulateDemoOrder(products: readonly DemoProduct[], cart: Cart, method: "pickup" | "delivery", accepted: boolean) {
  const order = demoCart(products, cart, method);
  if (!accepted || order.count === 0) throw new Error("Winkelmand en akkoord vereist");
  return { order: { ...order, status: "pending_payment" as const }, products: products.map(p => ({ ...p, stock: p.stock - (Object.hasOwn(cart, p.id) ? cart[p.id] : 0) })) };
}
export function quoteDemo(rooms: number, bathrooms: number, extra: boolean) {
  if (![rooms, bathrooms].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 10) || rooms + bathrooms < 1 || typeof extra !== "boolean") throw new Error("Ongeldige intake");
  return { cents: 10000 + rooms * 5000 + bathrooms * 7500 + (extra ? 7500 : 0), status: "indicatie" as const };
}
