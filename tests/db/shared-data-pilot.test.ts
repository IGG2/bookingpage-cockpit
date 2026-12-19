import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { reserveBooking, reserveOrder, reviewQuote, setBookingStatus, setOrderStatus, storeQuote, type BookingState, type ShopState, type QuoteState } from "@/lib/product-cores/server/shared-data";
const a = "10000000-0000-0000-0000-000000000001", b = "10000000-0000-0000-0000-000000000002";
const owner = "20000000-0000-0000-0000-000000000001", staff = "20000000-0000-0000-0000-000000000002", viewer = "20000000-0000-0000-0000-000000000003", other = "20000000-0000-0000-0000-000000000004", inactive = "20000000-0000-0000-0000-000000000005";
const actor = {businessId:a,userId:owner}, staffActor = {businessId:a,userId:staff};
const day = "2027-01-10";
const db = new PGlite();
const bookingReq = {requestKey:"request1",resourceId:"chair",date:day,serviceId:"cut",start:540};
const shopReq = {requestKey:"cart1",method:"pickup" as const,advancePaymentAccepted:true,lines:[{sku:"item",qty:2}]};
const intake = {requestKey:"intake1",quantities:{rooms:2}};
async function snapshot(domain: string, tenant = a) {
  return (await db.query<{state: Record<string, unknown>;version:number}>("select state,version from platform_pilot.aggregates where business_id=$1 and domain=$2",[tenant,domain])).rows[0];
}
beforeAll(async () => {
  await db.exec("create schema auth; create table auth.users(id uuid primary key); create role authenticated; create role anon; create role service_role bypassrls;");
  await db.exec(readFileSync("supabase/pilot/0001_shared_data.sql","utf8"));
  for (const user of [owner,staff,viewer,other,inactive]) await db.query("insert into auth.users values ($1)",[user]);
  for (const businessId of [a,b]) {
    await db.query("insert into platform_pilot.businesses values ($1,'Synthetic business')",[businessId]);
    const booking: BookingState = {businessId,calendars:[{businessId,resourceId:"chair",date:day,timezone:"America/Paramaribo",step:15,windows:[{start:480,end:720}],blocked:[]}],services:[{id:"cut",duration:30,buffer:15,priceCents:15000,currency:"SRD"}],bookings:[]};
    const webshop: ShopState = {businessId,config:{businessId,currency:"SRD",zones:[]},inventory:[{businessId,sku:"item",stock:3,priceCents:4000,published:true}],orders:[]};
    const quotation: QuoteState = {businessId,config:{businessId,currency:"SRD",baseCents:1000,rules:[{id:"rooms",unitCents:5000,minimum:1,maximum:10}]},quotes:[]};
    for (const [domain,state] of Object.entries({booking,webshop,quotation})) await db.query("insert into platform_pilot.aggregates(business_id,domain,state) values($1,$2,$3::jsonb)",[businessId,domain,JSON.stringify(state)]);
  }
  for (const [businessId,userId,role] of [[a,owner,"owner"],[a,staff,"staff"],[a,viewer,"viewer"],[b,other,"owner"]]) await db.query("insert into platform_pilot.memberships(business_id,user_id,role) values ($1,$2,$3)",[businessId,userId,role]);
  await db.query("insert into platform_pilot.memberships values ($1,$2,'owner',false)",[a,inactive]);
}, 30_000);
afterAll(async () => db.close());
test("private schema: no browser/service role access, all tables enforce RLS", async () => {
  const r = await db.query<{relrowsecurity:boolean}>("select relrowsecurity from pg_class where relnamespace='platform_pilot'::regnamespace and relkind='r'");
  expect(r.rows).toHaveLength(4);
  expect(r.rows.every(x=>x.relrowsecurity)).toBe(true);
  for (const role of ["authenticated","anon","service_role"]) {
    await db.exec("set role "+role);
    try { await expect(db.query("select * from platform_pilot.aggregates")).rejects.toThrow(/permission denied/); }
    finally { await db.exec("reset role"); }
  }
});
test("cross-tenant and viewer access fail without changing either snapshot", async () => {
  const before = await snapshot("booking",b);
  await expect(reserveBooking(db,{...actor,businessId:b},bookingReq,"forbidden")).rejects.toThrow("Geen toegang");
  await expect(reserveBooking(db,{businessId:a,userId:viewer},bookingReq,"forbidden")).rejects.toThrow("Geen toegang");
  await expect(reserveBooking(db,{businessId:a,userId:inactive},bookingReq,"forbidden")).rejects.toThrow("Geen toegang");
  expect(await snapshot("booking",b)).toEqual(before);
});
test("parallel booking requests serialize; terminal retry stays terminal without version bump", async () => {
  const results = await Promise.allSettled([reserveBooking(db,actor,bookingReq,"booking1"),
    reserveBooking(db,actor,{...bookingReq,requestKey:"duplicate"},"booking2")]);
  expect(results.filter(x=>x.status==="fulfilled")).toHaveLength(1);
  expect(results[1]).toMatchObject({status:"rejected",reason:{message:"Slot niet beschikbaar"}});
  const first = await reserveBooking(db,actor,bookingReq,"unused");
  expect(first.repeated).toBe(true);
  expect(first.booking.priceCents).toBe(15000);
  await setBookingStatus(db,actor,first.booking.id,"cancelled");
  const version = (await snapshot("booking")).version;
  expect(await reserveBooking(db,actor,bookingReq,"unused")).toMatchObject({repeated:true,booking:{status:"cancelled"}});
  expect((await snapshot("booking")).version).toBe(version);
  expect((await reserveBooking(db,{businessId:b,userId:other},bookingReq,"booking1")).repeated).toBe(false);
});
test("atomic stock reservation, replay, and cancellation restore exactly once", async () => {
  const results = await Promise.allSettled([reserveOrder(db,actor,shopReq,"order1"),reserveOrder(db,actor,{...shopReq,requestKey:"cart2"},"order2")]);
  expect(results.filter(x=>x.status==="fulfilled")).toHaveLength(1);
  expect(results[1]).toMatchObject({status:"rejected",reason:{message:"Artikel niet beschikbaar of onvoldoende voorraad"}});
  expect((await snapshot("webshop")).state.inventory).toMatchObject([{stock:1}]);
  expect((await reserveOrder(db,actor,shopReq,"unused"))).toMatchObject({repeated:true,order:{totals:{totalCents:8000}}});
  await setOrderStatus(db,actor,"order1","cancelled","Synthetic cancellation");
  const before = await snapshot("webshop");
  await setOrderStatus(db,actor,"order1","cancelled","Synthetic cancellation");
  expect(await snapshot("webshop")).toEqual(before);
  expect(before.state.inventory).toMatchObject([{stock:3}]);
});
test("staff can record intake; only manager may approve; audit contains no payload", async () => {
  const created = await storeQuote(db,staffActor,intake,"quote1");
  expect(created.quote.estimate.cents).toBe(11000);
  const before = await snapshot("quotation");
  await expect(reviewQuote(db,staffActor,"quote1",11000,day,day)).rejects.toThrow("Geen toegang");
  await expect(reviewQuote(db,actor,"quote1",12000,day,day)).rejects.toThrow("reden");
  expect(await snapshot("quotation")).toEqual(before);
  expect(await reviewQuote(db,actor,"quote1",12000,day,day,"Synthetic")).toMatchObject({status:"approved",finalCents:12000});
  const after = await snapshot("quotation");
  expect(await storeQuote(db,staffActor,intake,"unused")).toMatchObject({repeated:true,quote:{status:"approved"}});
  expect(await snapshot("quotation")).toEqual(after);
  const events = (await db.query("select * from platform_pilot.events where business_id=$1 and domain='quotation' order by version",[a])).rows;
  expect(events).toMatchObject([{version:1,actor_id:staff,action:"quotation.create"},{version:2,actor_id:owner,action:"quotation.approve"}]);
  expect(Object.keys(events[0] as object).sort()).toEqual(["action","actor_id","business_id","domain","recorded_at","version"]);
});
test("writer RLS denies a forged tenant even when role has table privileges", async () => {
  await db.transaction(async tx => {
    await tx.exec("set local role platform_pilot_writer");
    await tx.query("select set_config('platform_pilot.actor_id',$1,true),set_config('platform_pilot.business_id',$2,true)",[owner,b]);
    expect((await tx.query("select state from platform_pilot.aggregates")).rows).toEqual([]);
  });
});

test("failed event insert rolls back the aggregate update", async () => {
  const before = await snapshot("quotation",b);
  await db.query("insert into platform_pilot.events(business_id,domain,version,actor_id,action) values($1,'quotation',1,$2,'quotation.create')",[b,other]);
  try {
    await expect(storeQuote(db,{businessId:b,userId:other},intake,"atomic")).rejects.toThrow(/duplicate key/);
    expect(await snapshot("quotation",b)).toEqual(before);
  } finally {
    await db.query("delete from platform_pilot.events where business_id=$1 and domain='quotation' and version=1",[b]);
  }
});
