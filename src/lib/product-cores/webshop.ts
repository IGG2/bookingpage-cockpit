/** Webshop Core v0.1.0. Pure domain decisions; transactional persistence belongs to a trusted server adapter. */
export const WEBSHOP_CORE_VERSION = "0.1.0";
export type ShopCurrency = "SRD" | "USD" | "JMD" | "EUR";
export type InventoryItem = { readonly businessId: string; readonly sku: string; readonly priceCents: number; readonly stock: number; readonly published: boolean };
export type ShopConfig = { readonly businessId: string; readonly currency: ShopCurrency; readonly zones: readonly { id: string; feeCents: number }[] };
export type CartLine = { readonly sku: string; readonly qty: number };
export type Checkout = { readonly requestKey: string; readonly method: "pickup" | "delivery"; readonly zoneId?: string; readonly lines: readonly CartLine[]; readonly advancePaymentAccepted: boolean };
export type PricedLine = CartLine & { readonly unitCents: number };
export type Totals = { readonly lines: readonly PricedLine[]; readonly currency: ShopCurrency; readonly subtotalCents: number; readonly feeCents: number; readonly totalCents: number };
export type OrderStatus = "pending_payment" | "preparing" | "ready" | "completed" | "cancelled";
export type PaymentStatus = "unpaid" | "proof_received" | "paid" | "rejected";
export type Order = {
  readonly businessId: string; readonly id: string; readonly request: Checkout; readonly totals: Totals;
  readonly status: OrderStatus; readonly payment: PaymentStatus; readonly refundRequired: boolean; readonly cancelReason?: string;
};
export type StockChange = { readonly sku: string; readonly before: number; readonly after: number };
const validId = (x: string) => typeof x === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(x);
const int = (x: number, min: number, max: number) => Number.isSafeInteger(x) && x >= min && x <= max;

function validateInventory(businessId: string, inventory: readonly InventoryItem[]) {
  if (!validId(businessId)) throw new Error("Ongeldige werkruimte");
  const items = new Map<string, InventoryItem>();
  for (const item of inventory) {
    if (item.businessId !== businessId) throw new Error("Ongeldige werkruimte");
    if (!validId(item.sku) || items.has(item.sku) || !int(item.priceCents, 0, 100_000_000) || !int(item.stock, 0, 1_000_000) || typeof item.published !== "boolean")
      throw new Error("Ongeldige voorraadgegevens");
    items.set(item.sku, item);
  }
  return items;
}
function validateConfig(config: ShopConfig) {
  const zones = new Map<string, number>();
  if (!validId(config.businessId) || !["SRD", "USD", "JMD", "EUR"].includes(config.currency)) throw new Error("Ongeldige winkelconfiguratie");
  for (const zone of config.zones) {
    if (!validId(zone.id) || zones.has(zone.id) || !int(zone.feeCents, 0, 100_000_000)) throw new Error("Ongeldige bezorgzone");
    zones.set(zone.id, zone.feeCents);
  }
  return zones;
}
function normalize(request: Checkout): Checkout {
  if (!validId(request.requestKey) || !["pickup", "delivery"].includes(request.method) || request.advancePaymentAccepted !== true
    || (request.method === "pickup" && request.zoneId !== undefined)
    || (request.method === "delivery" && (request.zoneId === undefined || !validId(request.zoneId)))
    || !Array.isArray(request.lines) || request.lines.length < 1 || request.lines.length > 100)
    throw new Error("Ongeldige bestelling");
  const quantities = new Map<string, number>();
  for (const line of request.lines) {
    if (!validId(line.sku) || !int(line.qty, 1, 1000)) throw new Error("Ongeldige hoeveelheid");
    const qty = (quantities.get(line.sku) ?? 0) + line.qty;
    if (qty > 1000) throw new Error("Ongeldige hoeveelheid");
    quantities.set(line.sku, qty);
  }
  const lines = Array.from(quantities, ([sku, qty]) => ({ sku, qty })).sort((a, b) => a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0);
  return { requestKey: request.requestKey, method: request.method, ...(request.zoneId !== undefined ? { zoneId: request.zoneId } : {}), lines, advancePaymentAccepted: true };
}
function validateOrders(businessId: string, orders: readonly Order[]) {
  const ids = new Set<string>(), keys = new Set<string>();
  for (const order of orders) {
    if (order.businessId !== businessId) throw new Error("Ongeldige werkruimte");
    const request = normalize(order.request);
    if (!validId(order.id) || ids.has(order.id) || keys.has(request.requestKey)
      || !["pending_payment", "preparing", "ready", "completed", "cancelled"].includes(order.status) || !["unpaid", "proof_received", "paid", "rejected"].includes(order.payment)
      || order.totals.lines.length !== request.lines.length || order.totals.lines.some((l, i) => l.sku !== request.lines[i].sku || l.qty !== request.lines[i].qty || !int(l.unitCents, 0, 100_000_000))
      || !["SRD", "USD", "JMD", "EUR"].includes(order.totals.currency)
      || !int(order.totals.feeCents, 0, 100_000_000) || order.totals.subtotalCents !== order.totals.lines.reduce((s, l) => s + l.qty * l.unitCents, 0)
      || order.totals.totalCents !== order.totals.subtotalCents + order.totals.feeCents
      || (order.request.method === "pickup" && order.totals.feeCents !== 0)
      || (["preparing", "ready", "completed"].includes(order.status) && order.payment !== "paid")
      || order.refundRequired !== (order.status === "cancelled" && order.payment === "paid"))
      throw new Error("Ongeldige bestelgegevens");
    ids.add(order.id); keys.add(request.requestKey);
  }
}
function price(config: ShopConfig, items: Map<string, InventoryItem>, zones: Map<string, number>, request: Checkout): Totals {
  const lines = request.lines.map(line => {
    const item = items.get(line.sku);
    if (!item || !item.published || line.qty > item.stock) throw new Error("Artikel niet beschikbaar of onvoldoende voorraad");
    return { sku: line.sku, qty: line.qty, unitCents: item.priceCents };
  });
  const feeCents = request.method === "pickup" ? 0 : zones.get(request.zoneId!);
  if (feeCents === undefined) throw new Error("Onbekende bezorgzone");
  const subtotalCents = lines.reduce((sum, line) => sum + line.qty * line.unitCents, 0);
  const totalCents = subtotalCents + feeCents;
  if (!Number.isSafeInteger(totalCents)) throw new Error("Ongeldig totaalbedrag");
  return { lines, currency: config.currency, subtotalCents, feeCents, totalCents };
}
export function priceCheckout(config: ShopConfig, inventory: readonly InventoryItem[], request: Checkout): Totals {
  return price(config, validateInventory(config.businessId, inventory), validateConfig(config), normalize(request));
}
/**
 * Requires a scoped, trusted snapshot including any existing request key. Atomically
 * reserve stock/create order in the adapter: these pure functions cannot prevent concurrent overselling.
 */
export function createOrder(config: ShopConfig, inventory: readonly InventoryItem[], orders: readonly Order[], input: Checkout, id: string): { readonly order: Order; readonly stockChanges: readonly StockChange[]; readonly repeated: boolean } {
  const items = validateInventory(config.businessId, inventory), zones = validateConfig(config);
  validateOrders(config.businessId, orders);
  const request = normalize(input);
  const existing = orders.find(o => o.request.requestKey === request.requestKey);
  if (existing) {
    if (JSON.stringify(normalize(existing.request)) !== JSON.stringify(request)) throw new Error("Bestelsleutel is al gebruikt");
    return { order: existing, stockChanges: [], repeated: true };
  }
  if (!validId(id) || orders.some(o => o.id === id)) throw new Error("Ongeldige bestelling-ID");
  const totals = price(config, items, zones, request);
  return { repeated: false, order: { businessId: config.businessId, id, request, totals, status: "pending_payment", payment: "unpaid", refundRequired: false },
    stockChanges: totals.lines.map(l => ({ sku: l.sku, before: items.get(l.sku)!.stock, after: items.get(l.sku)!.stock - l.qty })) };
}
function selectOrder(businessId: string, orders: readonly Order[], id: string): Order {
  if (!validId(businessId) || !validId(id)) throw new Error("Ongeldige bestelling");
  validateOrders(businessId, orders);
  const order = orders.find(o => o.id === id);
  if (!order) throw new Error("Bestelling niet gevonden");
  return order;
}
/** Authorized owner action; proof alone is not payment. No real verification or provider call. */
export function updatePayment(businessId: string, orders: readonly Order[], id: string, next: PaymentStatus, bankChecked: boolean): Order {
  const order = selectOrder(businessId, orders, id);
  if (!["unpaid", "proof_received", "paid", "rejected"].includes(next)) throw new Error("Ongeldige betaalstatus");
  if (order.payment === next) return order;
  if (order.status !== "pending_payment" || order.payment === "paid") throw new Error("Betaalstatus is definitief");
  if (next === "paid" && bankChecked !== true) throw new Error("Handmatige bankcontrole vereist");
  return { ...order, payment: next };
}
/** Release only once on cancellation; stock changes are conditional transactional writes, not direct mutations. */
export function transitionOrder(businessId: string, inventory: readonly InventoryItem[], orders: readonly Order[], id: string, next: OrderStatus, cancelReason?: string): { readonly order: Order; readonly stockChanges: readonly StockChange[] } {
  const items = validateInventory(businessId, inventory), order = selectOrder(businessId, orders, id);
  if (!["pending_payment", "preparing", "ready", "completed", "cancelled"].includes(next)) throw new Error("Ongeldige orderstatus");
  if (next === order.status) return { order, stockChanges: [] };
  const allowed: Record<OrderStatus, readonly OrderStatus[]> = { pending_payment: ["preparing", "cancelled"], preparing: ["ready", "cancelled"], ready: ["completed", "cancelled"], completed: [], cancelled: [] };
  if (!allowed[order.status].includes(next)) throw new Error("Ongeldige statusovergang");
  if (next !== "cancelled") {
    if (order.payment !== "paid") throw new Error("Vooruitbetaling niet bevestigd");
    return { order: { ...order, status: next }, stockChanges: [] };
  }
  if (typeof cancelReason !== "string" || !cancelReason.trim() || cancelReason.length > 500) throw new Error("Annuleringsreden vereist");
  const stockChanges = order.totals.lines.map(l => {
    const item = items.get(l.sku);
    if (!item || !int(item.stock + l.qty, 0, 1_000_000)) throw new Error("Voorraadherstel niet mogelijk");
    return { sku: l.sku, before: item.stock, after: item.stock + l.qty };
  });
  return { order: { ...order, status: "cancelled", refundRequired: order.payment === "paid", cancelReason: cancelReason.trim() }, stockChanges };
}
