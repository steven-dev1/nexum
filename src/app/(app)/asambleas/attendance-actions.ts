"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { getProfile, isStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function refresh() {
  revalidatePath("/asambleas");
}

/** Registra (o corrige) la asistencia de una unidad. La hacen administración y portería. */
export async function registerAttendance(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await getProfile();
  if (!isStaff(profile)) return { error: "Solo la administración o la portería registran asistencia." };

  const assemblyId = text(formData, "assembly_id");
  const unitId = text(formData, "unit_id");
  const name = text(formData, "attendee_name");
  const mode = text(formData, "mode") === "virtual" ? "virtual" : "presencial";
  if (!assemblyId) return { error: "Asamblea inválida." };
  if (!unitId) return { error: "Elige la unidad." };
  if (name.length < 2 || name.length > 120) return { error: "Escribe el nombre de quien asiste (2 a 120 caracteres)." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("assembly_attendance")
    .upsert(
      { assembly_id: assemblyId, unit_id: unitId, attendee_name: name, mode, checked_in_at: new Date().toISOString() },
      { onConflict: "assembly_id,unit_id" },
    );
  if (error) return { error: "No se pudo registrar la asistencia." };

  refresh();
  return { ok: "Asistencia registrada." };
}

export async function removeAttendance(formData: FormData) {
  const profile = await getProfile();
  if (!isStaff(profile)) return;
  const assemblyId = text(formData, "assembly_id");
  const unitId = text(formData, "unit_id");
  if (!assemblyId || !unitId) return;

  const supabase = await createClient();
  await supabase.from("assembly_attendance").delete().eq("assembly_id", assemblyId).eq("unit_id", unitId);
  refresh();
}

/** Registra el poder de una unidad: a otra unidad (que vota por ella) o a una persona externa. */
export async function registerProxy(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await getProfile();
  if (!isStaff(profile)) return { error: "Solo la administración o la portería registran poderes." };

  const assemblyId = text(formData, "assembly_id");
  const grantor = text(formData, "grantor_unit_id");
  const holderUnit = text(formData, "holder_unit_id");
  const holderName = text(formData, "holder_name");
  if (!assemblyId) return { error: "Asamblea inválida." };
  if (!grantor) return { error: "Elige la unidad que da el poder." };
  if (!holderUnit && holderName.length < 2) return { error: "Elige la unidad apoderada o escribe el nombre de la persona." };
  if (holderUnit && holderName) return { error: "Elige una unidad o escribe un nombre, no ambos." };
  if (holderName.length > 120) return { error: "El nombre admite hasta 120 caracteres." };
  if (holderUnit === grantor) return { error: "Una unidad no puede darse poder a sí misma." };

  const supabase = await createClient();
  const { error } = await supabase.from("assembly_proxies").insert({
    assembly_id: assemblyId,
    grantor_unit_id: grantor,
    holder_unit_id: holderUnit || null,
    holder_name: holderUnit ? null : holderName,
  });
  if (error) {
    // Índice único: ya hay un poder activo de esa unidad en esta asamblea.
    return { error: error.code === "23505" ? "Esa unidad ya tiene un poder activo; revócalo antes de registrar otro." : "No se pudo registrar el poder." };
  }

  refresh();
  return { ok: "Poder registrado." };
}

export async function revokeProxy(formData: FormData) {
  const profile = await getProfile();
  if (!isStaff(profile)) return;
  const id = text(formData, "id");
  if (!id) return;

  const supabase = await createClient();
  await supabase.from("assembly_proxies").update({ revoked_at: new Date().toISOString() }).eq("id", id).is("revoked_at", null);
  refresh();
}
