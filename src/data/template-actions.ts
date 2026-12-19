"use server";
import { revalidatePath } from "next/cache";
import { getRepo } from "./index";
import { applyTemplate, TemplateApplyError, type ApplyTemplateInput } from "./template-service";

export async function applyTemplateAction(input: ApplyTemplateInput) {
  try {
    const result = await applyTemplate(await getRepo(), input);
    try {
      revalidatePath("/", "layout");
      return { ...result, refreshWarning: false };
    } catch {
      // The write has committed; a refresh error must never be reported as a failed write.
      console.warn("Template tasks saved; cache refresh failed");
      return { ...result, refreshWarning: true };
    }
  } catch (e) {
    return { ok: false as const, error: e instanceof TemplateApplyError ? e.message : "Opdrachten toevoegen is niet gelukt. Probeer opnieuw; bestaande opdrachten worden niet overschreven." };
  }
}
