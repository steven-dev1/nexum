import type { Profile } from "@/lib/auth";
import { quorumStatus, type QuorumStatus } from "@/lib/quorum";
import type { createClient } from "@/lib/supabase/server";
import { naturalCompare, unitFullLabel } from "@/lib/units";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type UnitOption = { id: string; label: string };

export type AttendanceView = {
  status: QuorumStatus;
  total: number;
  present: number;
  byProxy: number;
  requiredPct: number;
  /** Solo personal: quién está presente. */
  attendees: { unitId: string; unit: string; name: string; mode: string }[];
  /** Solo personal: poderes activos. */
  proxies: { id: string; grantorId: string; grantor: string; holder: string }[];
  /** Para quien mira: su unidad está presente, o representada por esta persona/unidad. */
  mine: { present: boolean; representedBy: string | null; holds: UnitOption[] };
};

/** Unidades del conjunto, ordenadas, con su nombre (para los selectores y para nombrar poderes). */
export async function loadUnits(supabase: Supabase): Promise<UnitOption[]> {
  const { data } = await supabase.from("units").select("id, tower, number").limit(2000);
  return (data ?? [])
    .map((u) => ({ id: u.id, label: unitFullLabel(u) }))
    .sort((a, b) => naturalCompare(a.label, b.label));
}

/** Quórum, asistencia y poderes de varias asambleas. El detalle de personas solo se carga para el personal. */
export async function loadAttendance(
  supabase: Supabase,
  assemblyIds: string[],
  profile: Profile,
  staff: boolean,
  units: UnitOption[],
) {
  const byAssembly = new Map<string, AttendanceView>();
  if (assemblyIds.length === 0) return byAssembly;
  const label = new Map(units.map((u) => [u.id, u.label]));

  const [quorums, attendanceRes, proxiesRes] = await Promise.all([
    Promise.all(assemblyIds.map((id) => supabase.rpc("assembly_quorum", { p_assembly: id }))),
    // La RLS limita lo que cada quien ve: el personal todo, un residente solo lo de su unidad.
    supabase.from("assembly_attendance").select("assembly_id, unit_id, attendee_name, mode").in("assembly_id", assemblyIds),
    supabase
      .from("assembly_proxies")
      .select("id, assembly_id, grantor_unit_id, holder_unit_id, holder_name")
      .in("assembly_id", assemblyIds)
      .is("revoked_at", null),
  ]);

  const attendance = attendanceRes.data ?? [];
  const proxies = proxiesRes.data ?? [];

  assemblyIds.forEach((id, i) => {
    const q = quorums[i].data?.[0];
    if (!q) return;
    const mineAtt = attendance.some((a) => a.assembly_id === id && a.unit_id === profile.unitId);
    const given = proxies.find((p) => p.assembly_id === id && p.grantor_unit_id === profile.unitId);
    byAssembly.set(id, {
      status: quorumStatus({ total: q.total, present: q.present, byProxy: q.by_proxy, requiredPct: q.required_pct }),
      total: q.total,
      present: q.present,
      byProxy: q.by_proxy,
      requiredPct: q.required_pct,
      attendees: staff
        ? attendance
            .filter((a) => a.assembly_id === id)
            .map((a) => ({ unitId: a.unit_id, unit: label.get(a.unit_id) ?? "—", name: a.attendee_name, mode: a.mode }))
            .sort((a, b) => naturalCompare(a.unit, b.unit))
        : [],
      proxies: staff
        ? proxies
            .filter((p) => p.assembly_id === id)
            .map((p) => ({
              id: p.id,
              grantorId: p.grantor_unit_id,
              grantor: label.get(p.grantor_unit_id) ?? "—",
              holder: p.holder_unit_id ? (label.get(p.holder_unit_id) ?? "—") : (p.holder_name ?? "—"),
            }))
            .sort((a, b) => naturalCompare(a.grantor, b.grantor))
        : [],
      mine: {
        present: mineAtt,
        representedBy: given ? (given.holder_unit_id ? (label.get(given.holder_unit_id) ?? null) : given.holder_name) : null,
        holds: proxies
          .filter((p) => p.assembly_id === id && p.holder_unit_id && p.holder_unit_id === profile.unitId)
          .map((p) => ({ id: p.grantor_unit_id, label: label.get(p.grantor_unit_id) ?? "—" })),
      },
    });
  });
  return byAssembly;
}
