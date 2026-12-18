import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, Card, ContentSkeleton, Empty, btnGhost, btnSm } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { setErrorResolved } from "./actions";

export const metadata: Metadata = { title: "Errores" };

export default function ErroresPage({ searchParams }: PageProps<"/admin/errores">) {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <ErroresContent searchParams={searchParams} />
    </Suspense>
  );
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function ErroresContent({ searchParams }: { searchParams: PageProps<"/admin/errores">["searchParams"] }) {
  const params = await searchParams;
  const all = first(params.estado) === "todos";

  const supabase = await createClient();
  let query = supabase
    .from("error_log")
    .select("id, source, message, stack, path, role, ua, count, first_seen_at, last_seen_at, resolved_at")
    .order("last_seen_at", { ascending: false })
    .limit(100);
  if (!all) query = query.is("resolved_at", null);
  const { data } = await query;
  const rows = data ?? [];

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
      active ? "border-primary bg-primary text-on-primary" : "border-line bg-surface text-muted hover:border-muted/50 hover:text-ink"
    }`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Fallos de la aplicación, agrupados: cada error aparece una vez con su contador. Si un error resuelto vuelve a
        ocurrir, se reabre solo. Se borran a los 60 días.
      </p>
      <div role="group" aria-label="Estado" className="flex gap-1.5">
        <Link href="/admin/errores" aria-current={!all ? "true" : undefined} className={chip(!all)}>
          Sin resolver
        </Link>
        <Link href="/admin/errores?estado=todos" aria-current={all ? "true" : undefined} className={chip(all)}>
          Todos
        </Link>
      </div>

      {rows.length === 0 ? (
        <Card>
          <Empty>{all ? "Aún no hay errores registrados." : "No hay errores sin resolver. 🎉"}</Empty>
        </Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((e) => (
            <li key={e.id}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone={e.source === "server" ? "danger" : "accent"}>
                        {e.source === "server" ? "Servidor" : "Navegador"}
                      </Badge>
                      <Badge tone="neutral">{e.count} {e.count === 1 ? "vez" : "veces"}</Badge>
                      {e.resolved_at && <Badge tone="success">Resuelto</Badge>}
                    </div>
                    <p className="break-words font-semibold text-ink">{e.message}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Última vez {fmtDateTime(e.last_seen_at)}
                      {e.path ? ` · ${e.path}` : ""}
                      {e.role ? ` · ${e.role}` : ""}
                    </p>
                  </div>
                  <form action={setErrorResolved}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="resolved" value={e.resolved_at ? "0" : "1"} />
                    <button type="submit" className={`${btnGhost} ${btnSm}`}>
                      {e.resolved_at ? "Reabrir" : "Marcar resuelto"}
                    </button>
                  </form>
                </div>
                {(e.stack || e.ua) && (
                  <details className="mt-3 text-xs text-muted">
                    <summary className="cursor-pointer font-medium text-ink">Detalle técnico</summary>
                    {e.ua && <p className="mt-2 break-words">Dispositivo: {e.ua}</p>}
                    {e.stack && (
                      <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-2 p-3 font-mono text-[11px]">
                        {e.stack}
                      </pre>
                    )}
                  </details>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
