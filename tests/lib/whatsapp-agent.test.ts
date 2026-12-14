import { expect, test, vi } from "vitest";
import { createHmac } from "node:crypto";
import { sendFollowup, validSignature, type AgentConfig } from "@/integrations/whatsapp";

const config: AgentConfig = {
  workspace:"demo", key:"fictief", number:"1234", token:"fictief", appSecret:"fictief",
  verifyToken:"verify", version:"v24.0", language:"nl", warm:"warm_nl", cold:"cold_nl", booking:"booking_pitch_nl",
};

test("stuurt de juiste template en geeft de Meta-bevestiging door", async () => {
  const send = vi.fn(async () => Response.json({ messages: [{ id: "wamid.test" }] }));
  await expect(sendFollowup(config, { phone:"+5977651234", company:"Testsalon", segment:"cold" }, send)).resolves.toEqual({status:"accepted",id:"wamid.test"});
  expect(send).toHaveBeenCalledWith("https://graph.facebook.com/v24.0/1234/messages", expect.objectContaining({
    body: expect.stringContaining('"name":"cold_nl"'),
  }));
});

test("onzekere netwerkuitkomst leidt nooit tot een herhaald verzendverzoek", async () => {
  const send = vi.fn(async () => { throw new Error("Time-out"); });
  await expect(sendFollowup(config, { phone:"+5977651234", company:"Testsalon", segment:"warm" }, send)).resolves.toEqual({status:"unknown",id:null});
  expect(send).toHaveBeenCalledTimes(1);
});

test("webhooks accepteren alleen de verwachte handtekening over de oorspronkelijke payload", () => {
  const raw = '{"object":"whatsapp_business_account"}';
  const signature = "sha256=" + createHmac("sha256", config.appSecret!).update(raw).digest("hex");
  expect(validSignature(raw,signature,config.appSecret!)).toBe(true);
  expect(validSignature(raw + " ",signature,config.appSecret!)).toBe(false);
  expect(validSignature(raw,"",config.appSecret!)).toBe(false);
});

test("eerste boekingssysteempitch bevat twee bestaande demo-URL’s voor de branche", async () => {
  const send = vi.fn<typeof fetch>(async () => Response.json({ messages: [{ id: "fake-booking" }] }));
  await sendFollowup(config, {
    phone: "+5977651234", company: "Fictieve barber", segment: "cold", purpose: "booking_pitch", industry: "Barbershop",
  }, send);
  const body = JSON.parse(String(send.mock.calls[0][1]?.body));
  expect(body.template.name).toBe("booking_pitch_nl");
  expect(body.template.components[0].parameters.map((p: {text: string}) => p.text)).toEqual([
    "Fictieve barber", "https://modo-b-barbershop-demo.vercel.app/", "https://el-creations-demo.vercel.app/",
  ]);
});
