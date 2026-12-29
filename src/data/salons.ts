import "server-only";
import {createHmac,randomUUID} from "node:crypto";
import {getRepo} from "@/data";
import {isDemo} from "@/lib/env";
import {createServerSupabase} from "@/lib/supabase/server";
import {readCommerce,currentBook} from "./commerce";
import {entitlement,Snapshot,salonOrigin} from "@/lib/salon";

export async function salon(change?:{input:unknown;pricingVersion:string;project:string;tenant:string}){
 const env=process.env;
 const {SALON_STAGE:stage,SALON_WORKSPACE:workspace,SALON_TENANT:tenant,SALON_PROJECT:project,SALON_BRIDGE_SECRET:key}=env;
 if(!workspace||!project||!tenant||!key||key.length<32||!env.SALON_ORIGIN||!["staging","production"].includes(stage||""))return null;
 if(change&&(change.project!==project||change.tenant!==tenant))return null;
 if((stage==="production")!==(env.VERCEL_ENV==="production"))return null;
 const demo=isDemo();
 if(demo&&(stage!=="staging"||workspace!=="demo"||project!=="pilot"||env.VERCEL))return null;
 const origin=salonOrigin(env.SALON_ORIGIN,demo);
 if(!demo){
 const sb=await createServerSupabase();
 const {data,error}=await sb.auth.getUser();
 if(error||!data.user||data.user.id!==env.SALON_OPERATOR_ID)return null;
 }
 const repo=await getRepo();
 if(repo.workspaceId!==workspace)return null;
 const record=(await repo.list("projects")).find(p=>p.type==="booking"&&p.id===project);
 const deal=record?.deal_id?(await repo.list("deals")).find(d=>d.id===record.deal_id):null;
 if(!demo&&(!record||!deal?.contact_id))return null;
 const current=currentBook(readCommerce(await repo.list("notes")).prices,deal?.contact_id??null);
 if(change&&change.pricingVersion!==current.version)throw Error("conflict");
 const body=JSON.stringify({stage,workspace,project,tenant,at:Date.now(),nonce:randomUUID(),
 ...(change?{action:"update",...entitlement(current.book,change.input)}:{action:"read"})});
 const res=await fetch(origin+"/api/cockpit",{method:"POST",body,cache:"no-store",signal:AbortSignal.timeout(10000),redirect:"error",headers:{
 "Content-Type":"application/json","x-salon-signature":createHmac("sha256",key).update(body).digest("hex"),
 ...(stage==="staging"&&env.SALON_PREVIEW_ACCESS?{"x-vercel-protection-bypass":env.SALON_PREVIEW_ACCESS}:{})
 }});
 if(!res.ok)throw Error(res.status===409?"conflict":"offline");
 const snapshot=Snapshot.parse(await res.json());
 if(snapshot.tenant!==tenant||snapshot.stage!==stage)throw Error("verkeerde omgeving");
 return {snapshot,current,project,origin,contact:deal?.contact_id};
}