/* Only the dedicated GitHub Actions disposable PostgreSQL service. No external DB URL. */
import { Pool } from "pg";
import { afterAll,beforeAll,expect,test } from "vitest";
import { reserveBooking,reserveOrder,storeQuote,reviewQuote } from "@/lib/product-cores/server/shared-data";
if(process.env.GITHUB_ACTIONS!=="true"||process.env.CI!=="true"||!/^\d{2,5}$/.test(process.env.PILOT_PG_PORT??"")) throw new Error("Disposable GitHub CI service required");
const opts={host:"127.0.0.1",port:Number(process.env.PILOT_PG_PORT),user:"postgres",database:"pilot_test",password:"synthetic-pilot-ci-only",max:2,connectionTimeoutMillis:5000};
const admin=new Pool({...opts,application_name:"pilot_adapter_admin"});
const poolA=new Pool({...opts,application_name:"pilot_adapter_A"});
const poolB=new Pool({...opts,application_name:"pilot_adapter_B"});
const businessId="10000000-0000-0000-0000-000000000003", otherBusiness="10000000-0000-0000-0000-000000000004";
const userId="20000000-0000-0000-0000-000000000003", staff="20000000-0000-0000-0000-000000000004";
const actor={businessId,userId}, staffActor={businessId,userId:staff};
const day="2027-01-10";
const bookingRequest={requestKey:"request1",resourceId:"chair",date:day,serviceId:"cut",start:540};
const orderRequest={requestKey:"cart1",method:"pickup",advancePaymentAccepted:true,lines:[{sku:"item",qty:2}]};
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function adapter(pool,afterLock){
  return {async transaction(work){
    const client=await pool.connect();
    try{
      await client.query("begin");
      await client.query("set local statement_timeout='15s'");
      await client.query("set local idle_in_transaction_session_timeout='20s'");
      const result=await work({
        exec:sql=>client.query(sql),
        query:async(sql,params)=>{
          const value=await client.query(sql,params);
          if(afterLock&&/for update/i.test(sql))await afterLock(value);
          return value;
        },
      });
      await client.query("commit");
      return result;
    }catch(error){await client.query("rollback");throw error;}
    finally{client.release();}
  }};
}
async function waitBlocked(){ 
  for(let i=0;i<50;i++){
    const q=await admin.query("select count(*)::int n from pg_stat_activity where application_name='pilot_adapter_B' and wait_event_type='Lock'");
    if(q.rows[0].n===1)return;
    await pause(100);
  }
  throw new Error("Second independent application connection never waited for the lock");
}
async function race(a,b){
  const locked=deferred(),release=deferred();
  const first=a(adapter(poolA,async()=>{locked.resolve();await release.promise;}));
  // Register rejection handlers immediately, even while waiting for contention.
  const firstResult=first.then(value=>({status:"fulfilled",value}),reason=>({status:"rejected",reason}));
  let secondResult;
  try{
    await Promise.race([locked.promise,first.then(()=>{throw new Error("First operation ended without lock");})]);
    const second=b(adapter(poolB));
    secondResult=second.then(value=>({status:"fulfilled",value}),reason=>({status:"rejected",reason}));
    await waitBlocked();
  }finally{
    release.resolve();
    await Promise.allSettled([firstResult,secondResult].filter(Boolean));
  }
  return Promise.all([firstResult,secondResult]);
}
async function snapshot(domain,business=businessId){
  return (await admin.query("select state,version from platform_pilot.aggregates where business_id=$1 and domain=$2",[business,domain])).rows[0];
}
beforeAll(async()=>{
  await admin.query("insert into auth.users values ($1),($2)",[userId,staff]);
  for(const id of [businessId,otherBusiness]){
    await admin.query("insert into platform_pilot.businesses values ($1,'Synthetic adapter test')",[id]);
    const booking={businessId:id,calendars:[{businessId:id,resourceId:"chair",date:day,timezone:"America/Paramaribo",step:15,windows:[{start:480,end:720}],blocked:[]}],services:[{id:"cut",duration:30,buffer:15,priceCents:15000,currency:"SRD"}],bookings:[]};
    const webshop={businessId:id,config:{businessId:id,currency:"SRD",zones:[]},inventory:[{businessId:id,sku:"item",stock:3,priceCents:4000,published:true}],orders:[]};
    const quotation={businessId:id,config:{businessId:id,currency:"SRD",baseCents:1000,rules:[{id:"rooms",unitCents:5000,minimum:1,maximum:10}]},quotes:[]};
    for(const [domain,state] of Object.entries({booking,webshop,quotation}))
      await admin.query("insert into platform_pilot.aggregates(business_id,domain,state) values($1,$2,$3::jsonb)",[id,domain,JSON.stringify(state)]);
  }
  await admin.query("insert into platform_pilot.memberships values ($1,$2,'owner',true),($1,$3,'staff',true)",[businessId,userId,staff]);
});
afterAll(async()=>{await Promise.all([admin.end(),poolA.end(),poolB.end()]);});
test("actual productcore concurrent booking — one reservation and one audit",async()=>{
  const beforeOther=await snapshot("booking",otherBusiness);
  const [winner,loser]=await race(db=>reserveBooking(db,actor,bookingRequest,"booking1"),db=>reserveBooking(db,actor,{...bookingRequest,requestKey:"request2"},"booking2"));
  expect(winner.status).toBe("fulfilled");
  expect(loser).toMatchObject({status:"rejected",reason:{message:"Slot niet beschikbaar"}});
  const state=await snapshot("booking");
  expect(state.version).toBe(1);
  expect(state.state.bookings).toHaveLength(1);
  expect(await snapshot("booking",otherBusiness)).toEqual(beforeOther);
  expect((await admin.query("select count(*)::int n from platform_pilot.events where business_id=$1 and domain='booking'",[businessId])).rows[0].n).toBe(1);
});
test("actual productcore concurrent stock — no oversell; replay does not change version",async()=>{
  const [winner,loser]=await race(db=>reserveOrder(db,actor,orderRequest,"order1"),db=>reserveOrder(db,actor,{...orderRequest,requestKey:"cart2"},"order2"));
  expect(winner.status).toBe("fulfilled");
  expect(loser).toMatchObject({status:"rejected",reason:{message:"Artikel niet beschikbaar of onvoldoende voorraad"}});
  expect((await snapshot("webshop")).state.inventory[0].stock).toBe(1);
  expect((await snapshot("webshop")).version).toBe(1);
  expect((await reserveOrder(adapter(poolB),actor,orderRequest,"ignored")).repeated).toBe(true);
  expect((await snapshot("webshop")).version).toBe(1);
  expect((await admin.query("select count(*)::int n from platform_pilot.events where business_id=$1 and domain='webshop'",[businessId])).rows[0].n).toBe(1);
});
test("real adapter quotation checks manager authorization and atomic audit",async()=>{
  const db=adapter(poolA);
  await storeQuote(db,staffActor,{requestKey:"quote1",quantities:{rooms:2}},"quote1");
  const before=await snapshot("quotation");
  await expect(reviewQuote(adapter(poolB),staffActor,"quote1",11000,day,day)).rejects.toThrow("Geen toegang");
  expect(await snapshot("quotation")).toEqual(before);
  expect(await reviewQuote(db,actor,"quote1",11000,day,day)).toMatchObject({status:"approved",finalCents:11000});
  expect((await snapshot("quotation")).version).toBe(2);
  expect((await admin.query("select action from platform_pilot.events where business_id=$1 and domain='quotation' order by version",[businessId])).rows).toEqual([{action:"quotation.create"},{action:"quotation.approve"}]);
});
test("locking revocation protocol blocks queued staff command after commit",async()=>{
  // Synthetic admin operation: acquire all tenant aggregate locks in stable domain
  // order before changing membership. This is a protocol test, not a live Admin API.
  const before=await snapshot("quotation");
  const client=await admin.connect();
  let pending;
  try{
    await client.query("begin");
    await client.query("set local statement_timeout='15s'");
    await client.query("set local idle_in_transaction_session_timeout='20s'");
    await client.query("select domain from platform_pilot.aggregates where business_id=$1 order by domain for update",[businessId]);
    await client.query("update platform_pilot.memberships set active=false where business_id=$1 and user_id=$2",[businessId,staff]);
    pending=storeQuote(adapter(poolB),staffActor,{requestKey:"queued",quantities:{rooms:2}},"blocked").then(value=>({status:"fulfilled",value}),reason=>({status:"rejected",reason}));
    await waitBlocked();
    await client.query("commit");
  }catch(error){await client.query("rollback");if(pending)await pending;throw error;}
  finally{client.release();}
  expect(await pending).toMatchObject({status:"rejected",reason:{message:"Geen toegang"}});
  expect(await snapshot("quotation")).toEqual(before);
});
