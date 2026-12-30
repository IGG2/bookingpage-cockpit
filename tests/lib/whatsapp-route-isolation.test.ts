import { afterEach,beforeEach,expect,test,vi } from "vitest";
import { createHmac } from "node:crypto";

const mocks=vi.hoisted(()=>({
  agentConfig:vi.fn(), providerConfigured:vi.fn(), rpc:vi.fn(), workerRpc:vi.fn(), sendFollowup:vi.fn(),
}));
vi.mock("@/integrations/whatsapp",async original=>{
  const actual=await original<typeof import("@/integrations/whatsapp")>();
  return {...actual,agentConfig:mocks.agentConfig,providerConfigured:mocks.providerConfigured,workerRpc:mocks.workerRpc,sendFollowup:mocks.sendFollowup};
});
import { GET as run } from "@/app/api/whatsapp/run/route";
import { GET as verify,POST as webhook } from "@/app/api/whatsapp/webhook/route";

const config={workspace:"synthetic",key:"a".repeat(64),number:"123456789",token:"mock",appSecret:"mock-secret",verifyToken:"mock-verify",version:"v24.0",language:"nl",booking:"mock_pitch"};
const request=(token?:string)=> new Request("http://localhost/api/whatsapp/run",{headers:token?{authorization:`Bearer ${token}`}:{}});
const signed=(raw:string,signature="sha256="+createHmac("sha256",config.appSecret).update(raw).digest("hex"))=>new Request("http://localhost/api/whatsapp/webhook",{method:"POST",body:raw,headers:{"x-hub-signature-256":signature}});
beforeEach(()=>{
  vi.resetAllMocks();
  mocks.agentConfig.mockReturnValue(config);
  mocks.providerConfigured.mockReturnValue(true);
  mocks.workerRpc.mockReturnValue(mocks.rpc);
  mocks.rpc.mockResolvedValue(null);
  // A fail-fast fake only. No real HTTP transport can execute in these tests.
  vi.stubGlobal("fetch",vi.fn(()=>{throw new Error("Network prohibited in synthetic test");}));
});
afterEach(()=>vi.unstubAllGlobals());

test("missing/incorrect authorization never claims work; configured provider is still hard-blocked",async()=>{
  for(const key of [undefined,"wrong"])expect((await run(request(key))).status).toBe(401);
  const response=await run(request(config.key));
  expect(await response.json()).toEqual({ok:true,status:"activation_blocked"});
  expect(mocks.workerRpc).not.toHaveBeenCalled();
  expect(mocks.sendFollowup).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
test("missing official provider returns waiting state without queue claims",async()=>{
  mocks.providerConfigured.mockReturnValue(false);
  expect(await (await run(request(config.key))).json()).toEqual({ok:true,status:"waiting_for_whatsapp"});
  expect(mocks.workerRpc).not.toHaveBeenCalled();
  expect(mocks.sendFollowup).not.toHaveBeenCalled();
});
test("webhook challenge requires the expected token",()=>{
  expect(verify(new Request("http://localhost/?hub.mode=subscribe&hub.verify_token=wrong")).status).toBe(403);
  expect(verify(new Request("http://localhost/?hub.mode=subscribe&hub.verify_token=mock-verify&hub.challenge=synthetic")).status).toBe(200);
});
test("signed incoming opt-out and delivery status map to worker RPC; wrong number ignored",async()=>{
  const item=(number:string)=>({field:"messages",value:{metadata:{phone_number_id:number},messages:[{id:"synthetic-incoming",from:"15550100000",timestamp:"1800000000",text:{body:"STOP"}}],statuses:[{id:"synthetic-delivery",status:"delivered"}]}});
  const raw=JSON.stringify({object:"whatsapp_business_account",entry:[{changes:[item("wrong"),item(config.number)]}]});
  expect((await webhook(signed(raw,"invalid"))).status).toBe(403);
  expect(mocks.rpc).not.toHaveBeenCalled();
  expect((await webhook(signed(raw))).status).toBe(200);
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
  expect(mocks.rpc).toHaveBeenNthCalledWith(1,"outreach_webhook",expect.objectContaining({p_event:"synthetic-incoming",p_status:"incoming",p_stop:true}));
  expect(mocks.rpc).toHaveBeenNthCalledWith(2,"outreach_webhook",expect.objectContaining({p_event:"synthetic-delivery",p_status:"delivered",p_stop:false}));
  expect(mocks.sendFollowup).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
test("webhook database failure returns retryable 500 without sending",async()=>{
  mocks.rpc.mockRejectedValue(new Error("synthetic DB failure"));
  const raw=JSON.stringify({object:"whatsapp_business_account",entry:[{changes:[{field:"messages",value:{metadata:{phone_number_id:config.number},statuses:[{id:"synthetic-status",status:"read"}]}}]}]});
  expect((await webhook(signed(raw))).status).toBe(500);
  expect(mocks.sendFollowup).not.toHaveBeenCalled();
});
