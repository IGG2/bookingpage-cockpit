import { afterEach, expect, test, vi } from "vitest";
import { getLatestDeployment } from "@/integrations/vercel";

afterEach(() => vi.restoreAllMocks());
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test("succes-mapping", async () => {
  const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(json({ deployments: [{ state: "READY", url: "salon-abc.vercel.app", created: 1765360800000 }] }));
  expect(await getLatestDeployment("prj_1", "t")).toEqual({ ok: true, state: "READY", url: "https://salon-abc.vercel.app", createdAt: new Date(1765360800000).toISOString() });
  expect(String(f.mock.calls[0][0])).toBe("https://api.vercel.com/v6/deployments?projectId=prj_1&limit=1");
});
test("geen deployments → niet_gevonden", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(json({ deployments: [] }));
  expect(await getLatestDeployment("prj_1", "t")).toEqual({ ok: false, reason: "niet_gevonden" });
});
test("404 → niet_gevonden", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(json({}, 404));
  expect(await getLatestDeployment("prj_x", "t")).toEqual({ ok: false, reason: "niet_gevonden" });
});
test("geen token → geen_token zonder fetch", async () => {
  const f = vi.spyOn(globalThis, "fetch");
  expect(await getLatestDeployment("prj_1", undefined)).toEqual({ ok: false, reason: "geen_token" });
  expect(f).not.toHaveBeenCalled();
});
test("netwerkfout → fout", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
  expect(await getLatestDeployment("prj_1", "t")).toEqual({ ok: false, reason: "fout" });
});
