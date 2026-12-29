import {vi,it,expect,afterEach,beforeEach} from "vitest";
import {createHmac} from "node:crypto";
import {salon} from "@/data/salons";

const state=vi.hoisted(()=>({workspaceId:"w",type:"booking",user:"operator",project:"p",deal:"d",contact:"client"}));
vi.mock("@/data",()=>({getRepo:async()=>({workspaceId:state.workspaceId,list:async(name:string)=>name==="projects"?[{id:state.project,type:state.type,deal_id:state.deal}]:name==="deals"?[{id:"d",contact_id:state.contact}]:[]})}));
vi.mock("@/lib/supabase/server",()=>({createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:{id:state.user}}})}})}));
const example={ok:true,stage:"staging",tenant:"demo-salon",name:"Voorbeeld",plan:"team",calendars:3,active:2,income:true,reminders:false,accepting:true,version:3,month:"2027-01",confirmed:2,completed:1,cancelled:1,noshow:0,occupancy:11};
const change={input:{version:3,extra:1,plan:"basis",reminders:true,accepting:false},pricingVersion:"/",project:"p",tenant:"demo-salon"};
const mock=vi.fn(async (_url:string,_options:RequestInit)=>{void _url;void _options;return Response.json(example)});
beforeEach(()=>{
 Object.assign(state,{workspaceId:"w",type:"booking",user:"operator",project:"p",deal:"d",contact:"client"});
 vi.stubGlobal("fetch",mock);
 for(const [key,value] of Object.entries({COCKPIT_DEMO:"0",VERCEL_ENV:"preview",SALON_TENANT:"demo-salon",SALON_PROJECT:"p",SALON_WORKSPACE:"w",SALON_OPERATOR_ID:"operator",SALON_BRIDGE_SECRET:"t".repeat(44),SALON_STAGE:"staging",SALON_ORIGIN:"https://example.invalid"}))vi.stubEnv(key,value);
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();mock.mockClear()});
it("controleert gebruiker, werkruimte, gekoppeld project, deal en contact vóór het verzoek",async()=>{
 for(const [key,value] of Object.entries({workspaceId:"wrong",type:"webshop",user:"unknown",project:"wrong",deal:"missing",contact:""})){
 const k=key as keyof typeof state,last=state[k];state[k]=value;
 expect(await salon(change)).toBeNull();state[k]=last;
 }
 expect(mock).not.toHaveBeenCalled();
});
it("scheidt demo, staging en productie en controleert doel en prijsversie",async()=>{
 expect(await salon({...change,tenant:"other"})).toBeNull();
 await expect(salon({...change,pricingVersion:"old"})).rejects.toThrow("conflict");
 vi.stubEnv("COCKPIT_DEMO","1");expect(await salon()).toBeNull();
 vi.stubEnv("COCKPIT_DEMO","0");vi.stubEnv("VERCEL_ENV","production");expect(await salon()).toBeNull();
 vi.stubEnv("VERCEL_ENV","preview");vi.stubEnv("SALON_STAGE","production");expect(await salon()).toBeNull();
 expect(mock).not.toHaveBeenCalled();
});
it("ondertekent de serverwaarden, lekt geen contactgegevens en weigert ongeldige respons",async()=>{
 const added=await salon(change);
 expect(added?.snapshot.name).toEqual("Voorbeeld");
 const [url,init]=mock.mock.calls[0];
 expect(url).toBe("https://example.invalid/api/cockpit");
 const raw=String(init.body);
 expect(JSON.parse(raw)).toMatchObject({tenant:"demo-salon",workspace:"w",project:"p",action:"update",income:false,reminders:true,calendars:2});
 expect(raw).not.toContain("client");
 expect(new Headers(init.headers).get("x-salon-signature")).toBe(createHmac("sha256","t".repeat(44)).update(raw).digest("hex"));
 mock.mockResolvedValueOnce(Response.json({...example,tenant:"foreign"}));
 await expect(salon()).rejects.toThrow();
 mock.mockResolvedValueOnce(Response.json({},{status:409}));
 await expect(salon(change)).rejects.toThrow("conflict");
});