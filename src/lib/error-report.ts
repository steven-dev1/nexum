import "server-only";
import { createClient as createSupabase, type SupabaseClient } from "@supabase/supabase-js";
import { errorFields, fingerprintOf, sanitizeText } from "@/lib/errors";
import type { Database } from "@/lib/supabase/database.types";

type Extra = { path?: string | null; role?: string | null; ua?: string | null };

/** Cliente sin sesión: `log_error` admite a `anon`, y así un fallo de login o de la sesión también queda registrado. */
function bareClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createSupabase<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * Guarda un error en `error_log`. Nunca lanza: registrar un error no puede causar otro.
 * Pasa `client` para reportar con la sesión de la persona (así queda su `user_id`).
 */
export async function reportError(
  source: "server" | "client",
  err: unknown,
  extra: Extra = {},
  client?: SupabaseClient<Database>,
) {
  try {
    const supabase = client ?? bareClient();
    if (!supabase) return;
    const fields = errorFields(err);
    // Solo la ruta, sin parámetros (pueden llevar códigos o enlaces de invitación).
    const path = sanitizeText((extra.path ?? "").split("?")[0], 200) || null;
    await supabase.rpc("log_error", {
      p_source: source,
      p_message: fields.message,
      p_stack: fields.stack ?? undefined,
      p_digest: fields.digest ?? undefined,
      p_path: path ?? undefined,
      p_role: extra.role ?? undefined,
      p_ua: sanitizeText(extra.ua ?? "", 300) || undefined,
      p_fingerprint: fingerprintOf(source, fields),
    });
  } catch (e) {
    console.error("[errores] no se pudo registrar", e);
  }
}
