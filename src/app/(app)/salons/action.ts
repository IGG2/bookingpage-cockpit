"use server";
import {salon} from "@/data/salons";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
export async function configure(form:FormData){
 let result="geweigerd";
 try{
 const res=await salon({input:{plan:form.get("plan"),extra:form.get("extra"),reminders:form.has("reminders"),accepting:form.has("accepting"),version:form.get("version")},
 pricingVersion:String(form.get("pricing")),project:String(form.get("project")),tenant:String(form.get("tenant"))});
 if(res)result="bewaard";
 }catch(e){if(e instanceof Error&&e.message==="conflict")result="conflict"}
 revalidatePath("/salons");
 redirect("/salons?resultaat="+result);
}