import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, ContentSkeleton, Empty } from "@/components/ui";
import { getProfile } from "@/lib/auth";
import { KINDS, OPEN_STATUSES, isKind, type RequestStatus } from "@/lib/pqrs";
import { createClient } from "@/lib/supabase/server";
import { loadRequests } from "../../pqrs/load-requests";
import { RequestCard } from "../../pqrs/request-card";

export const metadata: Metadata = { title: "PQRS" };

const STATES: { key: string; label: string; statuses?: RequestStatus[]; overdue?: boolean }[] = [
  { key: "pendientes", label: "Pendientes", statuses: OPEN_STATUSES },
  { key: "vencidas", label: "Vencidas", overdue: true },
  { key: "resueltas", label: "Resueltas", statuses: ["resuelta", "cerrada"] },
  { key: "todas", label: "Todas" },
];

export default function AdminPqrsPage({ searchParams }: PageProps<"/admin/pqrs">) {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <AdminPqrsContent searchParams={searchParams} />
    </Suspense>
  );
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function AdminPqrsContent({ searchParams }: { searchParams: PageProps<"/admin/pqrs">["searchParams"] }) {
  const params = await searchParams;
  const state = STATES.find((s) => s.key === first(params.estado)) ?? STATES[0];
  const tipo = first(params.tipo);
  const kind = isKind(tipo) ? tipo : undefined;

  const profile = await getProfile();
  const supabase = await createClient();
  const requests = await loadRequests(supabase, {
    statuses: state.statuses,
    kind,
    overdueBefore: state.overdue ? new Date().toISOString() : undefined,
    withAuthors: true,
    limit: 100,
  });

  const href = (estado: string, tipoKey?: string) => {
    const q = new URLSearchParams();
    if (estado !== "pendientes") q.set("estado", estado);
    if (tipoKey) q.set("tipo", tipoKey);
    return q.size ? `/admin/pqrs?${q}` : "/admin/pqrs";
  };
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
      active ? "border-primary bg-primary text-on-primary" : "border-line bg-surface text-muted hover:border-muted/50 hover:text-ink"
    }`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div role="group" aria-label="Estado" className="flex flex-wrap gap-1.5">
          {STATES.map((s) => (
            <Link key={s.key} href={href(s.key, kind)} aria-current={state.key === s.key ? "true" : undefined} className={chip(state.key === s.key)}>
              {s.label}
            </Link>
          ))}
        </div>
        <div role="group" aria-label="Tipo" className="flex flex-wrap gap-1.5">
          <Link href={href(state.key)} aria-current={!kind ? "true" : undefined} className={chip(!kind)}>
            Todos
          </Link>
          {KINDS.map((k) => (
            <Link key={k.value} href={href(state.key, k.value)} aria-current={kind === k.value ? "true" : undefined} className={chip(kind === k.value)}>
              {k.label}
            </Link>
          ))}
        </div>
      </div>

      {requests.length === 0 ? (
        <Card>
          <Empty>No hay solicitudes con este filtro.</Empty>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <RequestCard key={r.id} request={r} admin adminId={profile.id} />
          ))}
        </div>
      )}
    </div>
  );
}
