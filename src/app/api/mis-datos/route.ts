import { getAccountProfile } from "@/lib/auth";
import { PRIVACY_VERSION } from "@/lib/privacy";
import { createClient } from "@/lib/supabase/server";

const LIMIT = 5000;

/**
 * Copia de los datos personales de quien tiene sesión (derecho de acceso, Ley 1581): `GET /api/mis-datos`.
 * Usa el cliente del usuario, así que la RLS limita todo a lo suyo. No incluye llaves de notificaciones ni
 * datos de otras personas.
 */
export async function GET() {
  const profile = await getAccountProfile();
  const supabase = await createClient();
  const me = profile.id;

  const [account, consents, vehicles, visits, reservations, reads, votes, tickets, subscriptions, packages] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, email, phone, role, unit_id, whatsapp_opt_in, created_at, privacy_version, privacy_accepted_at")
        .eq("id", me)
        .maybeSingle(),
      supabase.from("privacy_consents").select("version, accepted_at").eq("user_id", me).limit(LIMIT),
      supabase
        .from("vehicles")
        .select("plate, kind, brand, color, active, created_at")
        .eq("created_by", me)
        .limit(LIMIT),
      supabase
        .from("visits")
        .select("visitor_name, kind, plate, valid_from, valid_until, status, notes, created_at")
        .eq("created_by", me)
        .limit(LIMIT),
      supabase.from("reservations").select("amenity_id, starts_at, ends_at, status, notes, created_at").eq("user_id", me).limit(LIMIT),
      supabase.from("announcement_reads").select("announcement_id, read_at").eq("user_id", me).limit(LIMIT),
      supabase.from("poll_votes").select("poll_id, option_id, voted_at").eq("voted_by", me).limit(LIMIT),
      supabase
        .from("support_tickets")
        .select("id, kind, target, subject, status, created_at, support_messages(body, from_staff, created_at)")
        .eq("user_id", me)
        .limit(LIMIT),
      supabase.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", me),
      profile.unitId
        ? supabase
            .from("packages")
            .select("recipient_name, carrier, description, status, received_at, delivered_at")
            .eq("unit_id", profile.unitId)
            .limit(LIMIT)
        : Promise.resolve({ data: [] }),
    ]);

  const body = {
    generado: new Date().toISOString(),
    version_politica_vigente: PRIVACY_VERSION,
    cuenta: account.data,
    unidad: profile.unitLabel,
    autorizaciones: consents.data ?? [],
    vehiculos_registrados_por_mi: vehicles.data ?? [],
    visitas_registradas_por_mi: visits.data ?? [],
    reservas: reservations.data ?? [],
    comunicados_leidos: reads.data ?? [],
    votos_emitidos: votes.data ?? [],
    solicitudes_de_ayuda: tickets.data ?? [],
    dispositivos_con_notificaciones: subscriptions.count ?? 0,
    paquetes_de_mi_unidad: packages.data ?? [],
  };

  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="nexum-mis-datos.json"',
      "Cache-Control": "no-store",
    },
  });
}
