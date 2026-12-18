"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { ActionState } from "@/lib/action-state";
import { getProfile, isAdmin } from "@/lib/auth";
import {
  STATUS_LABEL,
  allowedKinds,
  isPriority,
  isStatus,
  kindLabel,
  validateRequest,
  type RequestKind,
} from "@/lib/pqrs";
import { pushInBackground, sendPush } from "@/lib/push";
import { notifyUsers } from "@/lib/push-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

const PHOTO_BUCKET = "pqrs-files";
const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const PHOTO_MAX_BYTES = 4 * 1024 * 1024;

function refresh() {
  revalidatePath("/pqrs");
  revalidatePath("/admin/pqrs");
  revalidatePath("/admin");
}

/** Avisa a los administradores (push y WhatsApp si lo activaron). Si falta la clave de servicio, se omite. */
async function notifyAdmins(title: string, body: string, tag: string) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data } = await admin.from("profiles").select("id").eq("role", "admin");
  await notifyUsers(admin, (data ?? []).map((p) => p.id as string), { title, body, url: "/admin/pqrs", tag });
}

/** Radica una solicitud (PQRS o mantenimiento), con foto opcional, y avisa a la administración. */
export async function createRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await getProfile();

  const kind = text(formData, "kind");
  const input = {
    kind,
    category: text(formData, "category"),
    subject: text(formData, "subject"),
    description: text(formData, "description"),
    location: text(formData, "location"),
  };
  const invalid = validateRequest(input);
  if (invalid) return { error: invalid };
  if (!allowedKinds(profile.role).includes(kind as RequestKind)) {
    return { error: "Tu rol solo puede reportar mantenimiento." };
  }

  const photo = formData.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  if (hasPhoto && !PHOTO_TYPES[photo.type]) return { error: "La foto debe ser JPG, PNG o WEBP." };
  if (hasPhoto && photo.size > PHOTO_MAX_BYTES) return { error: "La foto es demasiado grande (máx. 4 MB)." };

  const supabase = await createClient();

  let photoPath: string | null = null;
  if (hasPhoto) {
    const path = `${profile.id}/${crypto.randomUUID()}.${PHOTO_TYPES[photo.type]}`;
    const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, photo, { contentType: photo.type });
    if (!error) photoPath = path;
  }

  const { data: row, error } = await supabase
    .from("pqrs_requests")
    .insert({
      kind: input.kind,
      category: input.category,
      subject: input.subject,
      description: input.description,
      location: input.location || null,
      photo_path: photoPath,
    })
    // `number` lo asigna un trigger de la base: aquí solo se pide de vuelta.
    .select("id, number")
    .single();
  if (error || !row) {
    if (photoPath) await supabase.storage.from(PHOTO_BUCKET).remove([photoPath]);
    return { error: "No se pudo radicar la solicitud. Intenta de nuevo." };
  }

  const who = `${profile.fullName || "Un usuario"}${profile.unitLabel ? ` · ${profile.unitLabel}` : ""}`;
  after(async () => {
    try {
      await notifyAdmins(`Nueva solicitud ${row.number}`, `${kindLabel(kind)} de ${who}: ${input.subject}`, `pqrs-${row.id}`);
    } catch (e) {
      console.error("[pqrs] aviso fallido", e);
    }
  });

  refresh();
  return { ok: `Solicitud radicada con el número ${row.number}. Te avisaremos cuando respondan.` };
}

/** Agrega un mensaje al hilo. La administración puede dejar notas internas (solo ellos las ven). */
export async function replyRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await getProfile();
  const requestId = text(formData, "request_id");
  const body = text(formData, "body");
  if (!requestId) return { error: "Solicitud inválida." };
  if (body.length < 1) return { error: "Escribe tu mensaje." };
  if (body.length > 4000) return { error: "El mensaje admite hasta 4000 caracteres." };

  const supabase = await createClient();
  const { data: request } = await supabase
    .from("pqrs_requests")
    .select("id, user_id, number, subject")
    .eq("id", requestId)
    .maybeSingle();
  if (!request) return { error: "No se encontró la solicitud." };

  // `from_staff` e `internal` los exige la RLS: solo valen para administradores.
  const staff = isAdmin(profile);
  const internal = staff && formData.get("internal") === "on";
  const { error } = await supabase
    .from("pqrs_messages")
    .insert({ request_id: requestId, body, from_staff: staff, internal });
  if (error) return { error: "No se pudo enviar el mensaje." };

  if (staff && !internal && request.user_id !== profile.id) {
    pushInBackground(() =>
      sendPush(supabase, [request.user_id], {
        title: `Respondieron tu solicitud ${request.number}`,
        body: request.subject,
        url: "/pqrs",
        tag: `pqrs-${requestId}`,
      }),
    );
  } else if (!staff) {
    after(() => notifyAdmins(`Nuevo mensaje en ${request.number}`, `${profile.fullName || "Un usuario"}: ${request.subject}`, `pqrs-${requestId}`));
  }

  refresh();
  return { ok: internal ? "Nota interna guardada." : "Mensaje enviado." };
}

/** Administración: cambia el estado y avisa a quien radicó. */
export async function setRequestStatus(formData: FormData) {
  const profile = await getProfile();
  if (!isAdmin(profile)) return;
  const id = text(formData, "id");
  const status = text(formData, "status");
  if (!id || !isStatus(status)) return;

  const supabase = await createClient();
  const { data } = await supabase.from("pqrs_requests").update({ status }).eq("id", id).select("user_id, number, subject");
  const request = data?.[0];
  if (request && request.user_id !== profile.id && status !== "radicada") {
    pushInBackground(() =>
      sendPush(supabase, [request.user_id], {
        title: `Tu solicitud ${request.number}: ${STATUS_LABEL[status].toLowerCase()}`,
        body: request.subject,
        url: "/pqrs",
        tag: `pqrs-${id}`,
      }),
    );
  }
  refresh();
}

export async function setRequestPriority(formData: FormData) {
  const profile = await getProfile();
  if (!isAdmin(profile)) return;
  const id = text(formData, "id");
  const priority = text(formData, "priority");
  if (!id || !isPriority(priority)) return;

  const supabase = await createClient();
  await supabase.from("pqrs_requests").update({ priority }).eq("id", id);
  refresh();
}

/** Administración: se asigna la solicitud (o la libera si ya era suya). */
export async function toggleAssignToMe(formData: FormData) {
  const profile = await getProfile();
  if (!isAdmin(profile)) return;
  const id = text(formData, "id");
  if (!id) return;

  const supabase = await createClient();
  const { data } = await supabase.from("pqrs_requests").select("assigned_to").eq("id", id).maybeSingle();
  if (!data) return;
  await supabase
    .from("pqrs_requests")
    .update({ assigned_to: data.assigned_to === profile.id ? null : profile.id })
    .eq("id", id);
  refresh();
}
