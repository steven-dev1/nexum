import { buildActaPdf, type ActaData } from "@/lib/acta";
import { getProfile, isAdmin } from "@/lib/auth";
import { fileName } from "@/lib/export/files";
import { fmtDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { naturalCompare, unitFullLabel } from "@/lib/units";

const fail = (message: string, status: number) =>
  Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Acta de la asamblea en PDF: `GET /api/asambleas/<id>/acta`. Solo administración (el acta incluye la lista de
 * asistentes). Usa el cliente del usuario, así que la RLS sigue aplicando.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/asambleas/[id]/acta">) {
  const { id } = await ctx.params;
  const profile = await getProfile();
  if (!isAdmin(profile)) return fail("Solo la administración descarga el acta.", 403);

  const supabase = await createClient();
  const { data: assembly } = await supabase
    .from("assemblies")
    .select("id, title, kind, scheduled_at, location, meeting_url, description, chair_name, secretary_name, minutes")
    .eq("id", id)
    .maybeSingle();
  if (!assembly) return fail("No se encontró la asamblea.", 404);

  const [quorumRes, attendanceRes, proxiesRes, unitsRes, pollsRes] = await Promise.all([
    supabase.rpc("assembly_quorum", { p_assembly: id }),
    supabase.from("assembly_attendance").select("unit_id, attendee_name, mode").eq("assembly_id", id),
    supabase
      .from("assembly_proxies")
      .select("grantor_unit_id, holder_unit_id, holder_name")
      .eq("assembly_id", id)
      .is("revoked_at", null),
    supabase.from("units").select("id, tower, number").limit(2000),
    supabase
      .from("polls")
      .select("id, question, description, mode, status, closes_at, created_at, poll_options(id, label, position)")
      .eq("assembly_id", id)
      .order("created_at"),
  ]);

  const q = quorumRes.data?.[0];
  const unitLabel = new Map((unitsRes.data ?? []).map((u) => [u.id, unitFullLabel(u)]));
  const label = (unitId: string | null) => (unitId ? (unitLabel.get(unitId) ?? "-") : "-");

  const polls = pollsRes.data ?? [];
  const pollIds = polls.map((p) => p.id);
  const [votesRes, ...perPoll] = await Promise.all([
    pollIds.length
      ? supabase.from("poll_votes").select("poll_id, unit_id, option_id").in("poll_id", pollIds)
      : Promise.resolve({ data: [] as { poll_id: string; unit_id: string; option_id: string }[] }),
    ...polls.flatMap((p) => [
      supabase.rpc("poll_results", { p_poll: p.id }),
      supabase.rpc("poll_participation", { p_poll: p.id }),
    ]),
  ]);
  const votes = votesRes.data ?? [];

  const data: ActaData = {
    title: assembly.title,
    kind: assembly.kind === "extraordinaria" ? "extraordinaria" : "ordinaria",
    when: fmtDateTime(assembly.scheduled_at),
    location: assembly.location,
    meetingUrl: assembly.meeting_url,
    description: assembly.description,
    chair: assembly.chair_name,
    secretary: assembly.secretary_name,
    minutes: assembly.minutes,
    quorum: {
      total: q?.total ?? 0,
      present: q?.present ?? 0,
      byProxy: q?.by_proxy ?? 0,
      requiredPct: q?.required_pct ?? 50,
    },
    attendees: (attendanceRes.data ?? [])
      .map((a) => ({ unit: label(a.unit_id), name: a.attendee_name, mode: a.mode }))
      .sort((a, b) => naturalCompare(a.unit, b.unit)),
    proxies: (proxiesRes.data ?? [])
      .map((p) => ({ grantor: label(p.grantor_unit_id), holder: p.holder_unit_id ? label(p.holder_unit_id) : (p.holder_name ?? "-") }))
      .sort((a, b) => naturalCompare(a.grantor, b.grantor)),
    polls: polls.map((p, i) => {
      const options = [...(p.poll_options ?? [])].sort((a, b) => a.position - b.position);
      const rows = (perPoll[i * 2].data as { option_id: string; votes: number }[] | null) ?? [];
      const part = (perPoll[i * 2 + 1].data as { voted: number; total: number }[] | null)?.[0];
      const optionLabel = new Map(options.map((o) => [o.id, o.label]));
      const open = p.status === "abierta" && (!p.closes_at || Date.parse(p.closes_at) > new Date().getTime());
      return {
        question: p.question,
        description: p.description,
        mode: p.mode === "nominal" ? "nominal" : "secreta",
        open,
        closesAt: p.closes_at,
        options: options.map((o) => ({ label: o.label, votes: Number(rows.find((r) => r.option_id === o.id)?.votes ?? 0) })),
        voted: Number(part?.voted ?? 0),
        totalUnits: Number(part?.total ?? 0),
        // El voto de cada unidad solo se publica en las votaciones nominales (la RLS ya lo limita así).
        voters:
          p.mode === "nominal"
            ? votes
                .filter((v) => v.poll_id === p.id)
                .map((v) => ({ unit: label(v.unit_id), option: optionLabel.get(v.option_id) ?? "-" }))
                .sort((a, b) => naturalCompare(a.unit, b.unit))
            : [],
      };
    }),
    generatedAt: fmtDateTime(new Date().toISOString()),
  };

  const pdf = buildActaPdf(data);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName(["acta", assembly.title], "pdf")}"`,
      "Cache-Control": "no-store",
    },
  });
}
