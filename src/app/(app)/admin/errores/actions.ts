"use server";

import { revalidatePath } from "next/cache";
import { getProfile, isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Marca un error como resuelto (o lo reabre). Si vuelve a ocurrir, se reabre solo. */
export async function setErrorResolved(formData: FormData) {
  const profile = await getProfile();
  if (!isAdmin(profile)) return;
  const id = String(formData.get("id") ?? "");
  const resolved = formData.get("resolved") === "1";
  if (!id) return;

  const supabase = await createClient();
  await supabase
    .from("error_log")
    .update({ resolved_at: resolved ? new Date().toISOString() : null })
    .eq("id", id);
  revalidatePath("/admin/errores");
  revalidatePath("/admin");
}
