import { afterEach, expect, test, vi } from "vitest";
import { getRepoStatus } from "@/integrations/github";

afterEach(() => vi.restoreAllMocks());
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test("succes-mapping", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
    String(url).includes("/commits")
      ? json([{ commit: { message: "feat: agenda\n\nbody", author: { date: "2026-12-10T10:00:00Z" } } }])
      : json({ open_issues_count: 3 }));
  expect(await getRepoStatus("acme/salon", "t")).toEqual({ ok: true, lastCommitAt: "2026-12-10T10:00:00Z", lastCommitMsg: "feat: agenda", openIssues: 3 });
});
test("404 → niet_gevonden", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(json({ message: "Not Found" }, 404));
  expect(await getRepoStatus("acme/x", "t")).toEqual({ ok: false, reason: "niet_gevonden" });
});
test("geen token → geen_token zonder fetch", async () => {
  const f = vi.spyOn(globalThis, "fetch");
  expect(await getRepoStatus("acme/x", "")).toEqual({ ok: false, reason: "geen_token" });
  expect(f).not.toHaveBeenCalled();
});
test("netwerkfout → fout, geen throw", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
  expect(await getRepoStatus("acme/x", "t")).toEqual({ ok: false, reason: "fout" });
});
