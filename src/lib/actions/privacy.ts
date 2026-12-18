"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/action-state";
import { getAccountProfile, getProfile } from "@/lib/auth";
import { PRIVACY_VERSION } from "@/lib/privacy";
import { createClient } from "@/lib/supabase/server";

/** Registra que la persona con sesión aceptó la política vigente (pantalla /consentimiento). */
export async function acceptPrivacy(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getAccountProfile();
  if (formData.get("accept") !== "on") return { error: "Marca la casilla para continuar." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_privacy", { p_version: PRIVACY_VERSION });
  if (error || data !== "ok") return { error: "No se pudo guardar tu aceptación. Intenta de nuevo." };

  revalidatePath("/", "layout");
  redirect("/");
}

/**
 * Solicita la supresión de la cuenta: crea una solicitud de ayuda para la administración, que es quien
 * la atiende (hay datos que la ley obliga a conservar, así que no se borra de forma automática).
 */
export async function requestDeletion(): Promise<ActionState> {
  const profile = await getProfile();
  const supabase = await createClient();

  const { data: ticket, error } = await supabase
    .from("support_tickets")
    .insert({
      kind: "ayuda",
      target: "administracion",
      subject: "Solicitud de supresión de mis datos personales",
      context: { page: "/mis-datos", role: profile.role },
    })
    .select("id")
    .single();
  if (error || !ticket) return { error: "No se pudo enviar la solicitud. Intenta de nuevo." };

  const { error: messageError } = await supabase.from("support_messages").insert({
    ticket_id: ticket.id,
    body: "Ejerzo mi derecho a la supresión de mis datos personales y solicito la eliminación de mi cuenta (Ley 1581 de 2012).",
  });
  if (messageError) return { error: "La solicitud se creó, pero no se pudo guardar el mensaje. Escríbela de nuevo en «Mis solicitudes»." };

  revalidatePath("/ayuda");
  revalidatePath("/admin/soporte");
  return { ok: "Solicitud enviada a la administración. La verás en «Mis solicitudes» del Centro de ayuda." };
}
