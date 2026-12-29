import {it,expect} from "vitest";
import {DEFAULT_BOOK} from "@/lib/pricing";
import {entitlement,salonOrigin,Snapshot} from "@/lib/salon";
const input={version:1,plan:"basis",extra:2,reminders:false,accepting:true};
it("leest rechten uitsluitend uit het actuele prijsboek",()=>{
 expect(entitlement(DEFAULT_BOOK,input)).toMatchObject({calendars:3,income:false});
 expect(entitlement(DEFAULT_BOOK,{...input,plan:"team_plus"})).toMatchObject({calendars:7,reminders:true});
 expect(()=>entitlement(DEFAULT_BOOK,{...input,income:true})).toThrow();
 expect(()=>entitlement(DEFAULT_BOOK,{...input,extra:21})).toThrow();
});
it("scheidt lokale demo en geconfigureerde oorsprong",()=>{
 expect(salonOrigin("http://127.0.0.1:3200",true)).toBe("http://127.0.0.1:3200");
 for(const raw of ["https://example.test","https://test:test@example.test","http://127.0.0.1:3010"])expect(()=>salonOrigin(raw,true)).toThrow();
 expect(()=>salonOrigin("http://localhost:3200",false)).toThrow();
 expect(()=>salonOrigin("https://example.test/path",false)).toThrow();
});
it("weigert extra velden in het rapport",()=>{
 const snapshot={ok:true,tenant:"example",stage:"staging",name:"Salon",plan:"basis",version:1,calendars:1,active:1,income:false,reminders:false,accepting:true,month:"2026-12",confirmed:0,completed:0,cancelled:0,noshow:0,occupancy:0};
 expect(Snapshot.safeParse(snapshot).success).toBe(true);
 expect(Snapshot.safeParse({...snapshot,phone:"private"}).success).toBe(false);
});