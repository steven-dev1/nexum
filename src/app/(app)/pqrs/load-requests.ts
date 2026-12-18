import type { createClient } from "@/lib/supabase/server";
import { OPEN_STATUSES, type RequestKind, type RequestPriority, type RequestStatus } from "@/lib/pqrs";
import { unitFullLabel } from "@/lib/units";
import type { RequestView } from "./request-card";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type RequestFilter = {
  userId?: string;
  statuses?: RequestStatus[];
  kind?: RequestKind;
  /** Solo las pendientes cuyo plazo ya venció. */
  overdueBefore?: string;
  withAuthors?: boolean;
  limit?: number;
};

/**
 * Solicitudes con su hilo y foto. La RLS decide cuáles se ven: cada persona las suyas, la administración todas
 * (y solo ella ve las notas internas).
 */
export async function loadRequests(supabase: Supabase, opts: RequestFilter = {}): Promise<RequestView[]> {
  let query = supabase
    .from("pqrs_requests")
    .select(
      "id, number, user_id, unit_id, kind, category, location, subject, description, status, priority, assigned_to, due_at, photo_path, created_at, updated_at",
    )
    .order("updated_at", { ascending: false })
    .limit(opts.limit ?? 60);
  if (opts.userId) query = query.eq("user_id", opts.userId);
  if (opts.statuses?.length) query = query.in("status", opts.statuses);
  if (opts.kind) query = query.eq("kind", opts.kind);
  if (opts.overdueBefore) query = query.in("status", OPEN_STATUSES).lt("due_at", opts.overdueBefore);
  const { data } = await query;
  const requests = data ?? [];
  if (requests.length === 0) return [];

  const ids = requests.map((r) => r.id);
  const photoPaths = requests.map((r) => r.photo_path).filter((p): p is string => !!p);
  const personIds = opts.withAuthors
    ? [...new Set([...requests.map((r) => r.user_id), ...requests.map((r) => r.assigned_to).filter((x): x is string => !!x)])]
    : [];

  const [messagesRes, signedRes, peopleRes] = await Promise.all([
    supabase
      .from("pqrs_messages")
      .select("id, request_id, body, from_staff, internal, created_at")
      .in("request_id", ids)
      .order("created_at"),
    photoPaths.length ? supabase.storage.from("pqrs-files").createSignedUrls(photoPaths, 3600) : Promise.resolve({ data: [] }),
    personIds.length
      ? supabase.from("profiles").select("id, full_name, email, units(tower, number)").in("id", personIds)
      : Promise.resolve({ data: [] }),
  ]);

  const byRequest = new Map<string, RequestView["messages"]>();
  for (const m of messagesRes.data ?? []) {
    byRequest.set(m.request_id, [
      ...(byRequest.get(m.request_id) ?? []),
      { id: m.id, body: m.body, from_staff: m.from_staff, internal: m.internal, created_at: m.created_at },
    ]);
  }
  const photoUrls = new Map<string, string>();
  for (const s of signedRes.data ?? []) if (s.path && s.signedUrl) photoUrls.set(s.path, s.signedUrl);
  const people = new Map<string, { name: string; unit: string | null }>();
  for (const p of (peopleRes.data ?? []) as unknown as {
    id: string;
    full_name: string;
    email: string | null;
    units: { tower: string; number: string } | null;
  }[]) {
    people.set(p.id, { name: p.full_name || p.email || "Usuario", unit: p.units ? unitFullLabel(p.units) : null });
  }

  return requests.map((r) => ({
    id: r.id,
    number: r.number,
    kind: r.kind,
    category: r.category,
    location: r.location,
    subject: r.subject,
    description: r.description,
    status: r.status as RequestStatus,
    priority: r.priority as RequestPriority,
    due_at: r.due_at,
    created_at: r.created_at,
    updated_at: r.updated_at,
    assignedName: r.assigned_to ? (people.get(r.assigned_to)?.name ?? null) : null,
    assignedTo: r.assigned_to,
    photoUrl: r.photo_path ? photoUrls.get(r.photo_path) : undefined,
    author: people.get(r.user_id)?.name,
    authorUnit: people.get(r.user_id)?.unit ?? null,
    messages: byRequest.get(r.id) ?? [],
  }));
}
