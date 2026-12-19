import "server-only";
import { createBooking, updateBookingStatus, type Booking, type BookingRequest, type BookingService, type CalendarDay, type BookingStatus } from "../booking";
import { createOrder, transitionOrder, type Checkout, type InventoryItem, type Order, type OrderStatus, type ShopConfig } from "../webshop";
import { createEstimate, approveQuote, type Intake, type Quote, type QuoteConfig } from "../quotation";

/** A dedicated trusted database connection. No client, route, Supabase REST or live credentials. */
export interface PilotTransaction {
  exec(sql: string): Promise<unknown>;
  query<R>(sql: string, params?: unknown[]): Promise<{ rows: R[] }>;
}
export interface PilotDatabase {
  transaction<T>(work: (tx: PilotTransaction) => Promise<T>): Promise<T>;
}
/** Both values must come from server-verified session/tenant resolution, never a raw request. */
export type PilotActor = { userId: string; businessId: string };
type Role = "owner" | "admin" | "staff" | "viewer";
export type BookingState = { businessId: string; calendars: CalendarDay[]; services: BookingService[]; bookings: Booking[] };
export type ShopState = { businessId: string; config: ShopConfig; inventory: InventoryItem[]; orders: Order[] };
export type QuoteState = { businessId: string; config: QuoteConfig; quotes: Quote[] };
type States = { booking: BookingState; webshop: ShopState; quotation: QuoteState };
type Domain = keyof States;
type Action = "booking.create" | "booking.status" | "webshop.create" | "webshop.status" | "quotation.create" | "quotation.approve";
const uuid = (value: string) => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
const operators: readonly Role[] = ["owner", "admin", "staff"];
const managers: readonly Role[] = ["owner", "admin"];

/** All command functions load configuration and current state under a row lock.
 * The version check and audit insert share the same transaction, including stock changes.
 * Membership changes must use the same aggregate-lock ordering before this pilot becomes live.
 */
async function mutate<D extends Domain, T>(db: PilotDatabase, actor: PilotActor, domain: D, action: Action,
  roles: readonly Role[], decide: (state: States[D]) => { result: T; changed: boolean }): Promise<T> {
  if (!uuid(actor.userId) || !uuid(actor.businessId)) throw new Error("Ongeldige identiteit");
  const { userId, businessId } = actor;
  return db.transaction(async tx => {
    await tx.exec("set local role platform_pilot_writer");
    await tx.query("select set_config('platform_pilot.actor_id',$1,true), set_config('platform_pilot.business_id',$2,true)", [userId,businessId]);
    const locked = await tx.query<{ state: States[D]; version: number }>(
      "select state,version from platform_pilot.aggregates where business_id=$1 and domain=$2 for update", [businessId,domain]);
    const membership = await tx.query<{ role: Role }>("select role from platform_pilot.memberships where business_id=$1 and user_id=$2 and active", [businessId,userId]);
    if (!membership.rows[0] || !roles.includes(membership.rows[0].role) || !locked.rows[0]) throw new Error("Geen toegang");
    const { state, version } = locked.rows[0];
    if (state.businessId !== businessId) throw new Error("Ongeldige werkruimte");
    const { result, changed } = decide(state);
    if (changed) {
      const updated = await tx.query<{ version: number }>(
        "update platform_pilot.aggregates set state=$1::jsonb,version=version+1 where business_id=$2 and domain=$3 and version=$4 returning version",
        [JSON.stringify(state),businessId,domain,version]);
      if (updated.rows.length !== 1) throw new Error("Versieconflict");
      await tx.query("insert into platform_pilot.events(business_id,domain,version,actor_id,action) values ($1,$2,$3,$4,$5)",
        [businessId,domain,updated.rows[0].version,userId,action]);
    }
    return result;
  });
}
export function reserveBooking(db: PilotDatabase, actor: PilotActor, request: BookingRequest, id: string) {
  return mutate(db,actor,"booking","booking.create",operators,state => {
    const calendar = state.calendars.find(d => d.resourceId === request.resourceId && d.date === request.date);
    const service = state.services.find(s => s.id === request.serviceId);
    if (!calendar || calendar.businessId !== actor.businessId || !service) throw new Error("Agenda of dienst niet gevonden");
    const result = createBooking(calendar,service,state.bookings,request,id);
    if (!result.repeated) state.bookings.push(result.booking);
    return {result,changed: !result.repeated};
  });
}
export function setBookingStatus(db: PilotDatabase, actor: PilotActor, id: string, status: Exclude<BookingStatus,"confirmed">) {
  return mutate(db,actor,"booking","booking.status",operators,state => {
    const result = updateBookingStatus(actor.businessId,state.bookings,id,status);
    const before = state.bookings.find(b => b.id === id);
    state.bookings = state.bookings.map(b => b.id === id ? result : b);
    return {result,changed: before !== result};
  });
}
export function reserveOrder(db: PilotDatabase, actor: PilotActor, request: Checkout, id: string) {
  return mutate(db,actor,"webshop","webshop.create",operators,state => {
    if (state.config.businessId !== actor.businessId) throw new Error("Ongeldige werkruimte");
    const result = createOrder(state.config,state.inventory,state.orders,request,id);
    if (!result.repeated) {
      state.orders.push(result.order);
      state.inventory = state.inventory.map(item => ({...item, stock: result.stockChanges.find(c => c.sku === item.sku)?.after ?? item.stock}));
    }
    return {result,changed: !result.repeated};
  });
}
export function setOrderStatus(db: PilotDatabase, actor: PilotActor, id: string, status: OrderStatus, reason?: string) {
  return mutate(db,actor,"webshop","webshop.status",operators,state => {
    const result = transitionOrder(actor.businessId,state.inventory,state.orders,id,status,reason);
    const before = state.orders.find(o => o.id === id);
    state.orders = state.orders.map(o => o.id === id ? result.order : o);
    state.inventory = state.inventory.map(item => ({...item, stock: result.stockChanges.find(c => c.sku === item.sku)?.after ?? item.stock}));
    return {result,changed: before !== result.order || result.stockChanges.length > 0};
  });
}
export function storeQuote(db: PilotDatabase, actor: PilotActor, request: Intake, id: string) {
  return mutate(db,actor,"quotation","quotation.create",operators,state => {
    if (state.config.businessId !== actor.businessId) throw new Error("Ongeldige werkruimte");
    const result = createEstimate(state.config,state.quotes,request,id);
    if (!result.repeated) state.quotes.push(result.quote);
    return {result,changed: !result.repeated};
  });
}
/** today must be derived from server business clock, not a client field. */
export function reviewQuote(db: PilotDatabase, actor: PilotActor, id: string, cents: number, validUntil: string, today: string, reason?: string) {
  return mutate(db,actor,"quotation","quotation.approve",managers,state => {
    const result = approveQuote(actor.businessId,state.quotes,id,cents,validUntil,today,reason);
    const before = state.quotes.find(q => q.id === id);
    state.quotes = state.quotes.map(q => q.id === id ? result : q);
    return {result,changed: before !== result};
  });
}
