import { expect, test, vi } from "vitest";
import { createHmac } from "node:crypto";
import { sendFollowup, validSignature, type AgentConfig } from "@/integrations/whatsapp";

const config: AgentConfig = {
  workspace:"demo", key:"fictief", number:"1234", token:"fictief", appSecret:"fictief",
  verifyToken:"verify", version:"v24.0", language:"nl", warm:"warm_nl", cold:"cold_nl",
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
