import { afterEach,expect,test,vi } from "vitest";
/** Test-only approved state. Production source remains false. All I/O replaced before route invocation. */
vi.mock("@/lib/booking-pitch",async original=>({...await original<typeof import("@/lib/booking-pitch")>(),OUTREACH_ACTIVATION_APPROVED:true}));
const fake=vi.hoisted(()=>({rpc:vi.fn(),worker:vi.fn(),config:{
  workspace:"synthetic",key:"b".repeat(64),number:"123456789",token:"mock-token",appSecret:"mock-secret",verifyToken:"mock-verify",version:"v24.0",language:"nl",booking:"mock_pitch",warm:"mock_warm",cold:"mock_cold",
}}));
vi.mock("@/integrations/whatsapp",async original=>({
  ...await original<typeof import("@/integrations/whatsapp")>(),
  agentConfig:()=>fake.config,workerRpc:()=>fake.rpc,
}));
import { GET } from "@/app/api/whatsapp/run/route";
afterEach(()=>{vi.unstubAllGlobals();vi.resetAllMocks();});
test("synthetic worker runs claim, consent recheck, pitch, followup, skip and uncertain outcome; never real network",async()=>{
  const entries=[
    {id:"pitch",segment:"cold",purpose:"booking_pitch"},
    {id:"followup",segment:"warm",purpose:"followup"},
    {id:"revoked",segment:"cold",purpose:"booking_pitch"},
    {id:"unknown",segment:"cold",purpose:"followup"},
  ];
  const recipient={phone:"+15550100000",company:"Synthetic",industry:"Barbershop"};
  fake.rpc.mockImplementation(async (fn:string,args:Record<string,unknown>)=>{
    if(fn==="outreach_claim_bookings")return entries;
    if(fn==="outreach_pitch_recipient"||fn==="outreach_recipient")return args.p_id==="revoked"?[]:[recipient];
    if(fn==="outreach_finish")return null;
    throw new Error("Unexpected mocked RPC");
  });
  const fetchMock=vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({messages:[{id:"synthetic-pitch"}]}))
    .mockResolvedValueOnce(Response.json({messages:[{id:"synthetic-followup"}]}))
    .mockRejectedValueOnce(new Error("synthetic timeout"));
  vi.stubGlobal("fetch",fetchMock);
  const response=await GET(new Request("http://localhost/api/whatsapp/run",{headers:{authorization:`Bearer ${fake.config.key}`}}));
  expect(await response.json()).toEqual({ok:true,processed:4,accepted:2,pitched:1});
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(fake.rpc).toHaveBeenCalledWith("outreach_finish",{p_id:"pitch",p_status:"accepted",p_provider:"synthetic-pitch"});
  expect(fake.rpc).toHaveBeenCalledWith("outreach_finish",{p_id:"followup",p_status:"accepted",p_provider:"synthetic-followup"});
  expect(fake.rpc).toHaveBeenCalledWith("outreach_finish",{p_id:"revoked",p_status:"skipped",p_provider:null});
  expect(fake.rpc).toHaveBeenCalledWith("outreach_finish",{p_id:"unknown",p_status:"unknown",p_provider:null});
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).template.name).toBe("mock_pitch");
  expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body)).template.name).toBe("mock_warm");
});
