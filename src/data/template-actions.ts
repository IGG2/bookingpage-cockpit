"use server";
import { revalidatePath } from "next/cache";
import { getRepo } from "./index";
import { applyTemplate, TemplateApplyError, type ApplyTemplateInput } from "./template-service";

export async function applyTemplateAction(input: ApplyTemplateInput) {
  try {
    const result = await applyTemplate(await getRepo(), input);
    revalidatePath("/", "layout");
    return result;
  } catch (e) {
    return { ok: false as const, error: e instanceof TemplateApplyError ? e.message : "Opdrachten toevoegen is niet gelukt. Probeer opnieuw; bestaande opdrachten worden niet overschreven." };
  }
}
