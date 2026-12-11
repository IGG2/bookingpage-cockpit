import type { APIRequestContext } from "@playwright/test";

export const reset = (request: APIRequestContext, seed: "empty" | "demo") => request.post(`/api/demo/reset?seed=${seed}`);
