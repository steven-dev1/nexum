import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, Card, ContentSkeleton, Empty, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { TABLES, describeAction, describeChanges, isAuditTable, searchTerm, type AuditRow } from "@/lib/audit";
import { fmtDateTime } from "@/lib/format";
import { addDays } from "@/lib/export/range";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Bitácora" };

const PAGE = 50;
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function BitacoraPage({ searchParams }: PageProps<"/admin/bitacora">) {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <BitacoraContent searchParams={searchParams} />
    </Suspense>
  );
}

const ACTION_TONE = { insert: "success", update: "primary", delete: "danger" } as const;
const ACTION_LABEL = { insert: "Creó", update: "Modificó", delete: "Eliminó" } as const;

async function BitacoraContent({ searchParams }: { searchParams: PageProps<"/admin/bitacora">["searchParams"] }) {
  const params = await searchParams;
  const table = first(params.tabla);
  const q = searchTerm(first(params.q));
  const from = first(params.desde);
  const to = first(params.hasta);
  const before = Number(first(params.antes));

  const supabase = await createClient();
  let query = supabase
    .from("audit_log")
    .select("id, at, actor_name, actor_role, action, table_name, label, changes")
    .order("id", { ascending: false })
    .limit(PAGE + 1);
  if (isAuditTable(table)) query = query.eq("table_name", table);
  if (q) query = query.or(`actor_name.ilike.%${q}%,label.ilike.%${q}%`);
  if (isDay(from)) query = query.gte("at", new Date(`${from}T00:00:00-05:00`).toISOString());
  if (isDay(to)) query = query.lt("at", new Date(`${addDays(to, 1)}T00:00:00-05:00`).toISOString());
  if (Number.isInteger(before) && before > 0) query = query.lt("id", before);

  const { data } = await query;
  const all = (data ?? []) as unknown as AuditRow[];
  const rows = all.slice(0, PAGE);
  const hasMore = all.length > PAGE;

  const link = (o: { tabla?: string; antes?: string }) => {
    const sp = new URLSearchParams();
    const tb = o.tabla ?? table;
    if (isAuditTable(tb)) sp.set("tabla", tb);
    if (q) sp.set("q", q);
    if (isDay(from)) sp.set("desde", from);
    if (isDay(to)) sp.set("hasta", to);
    if (o.antes) sp.set("antes", o.antes);
    return sp.size ? `/admin/bitacora?${sp}` : "/admin/bitacora";
  };
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
      active ? "border-primary bg-primary text-on-primary" : "border-line bg-surface text-muted hover:border-muted/50 hover:text-ink"
    }`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Quién cambió qué y cuándo en los datos administrativos. Nadie puede editar ni borrar este registro; se
        conserva 2 años.
      </p>

      <div role="group" aria-label="Sección" className="flex flex-wrap gap-1.5">
        <Link href={link({ tabla: "todo" })} aria-current={!isAuditTable(table) ? "true" : undefined} className={chip(!isAuditTable(table))}>
          Todo
        </Link>
        {TABLES.map((t) => (
          <Link key={t.key} href={link({ tabla: t.key })} aria-current={table === t.key ? "true" : undefined} className={chip(table === t.key)}>
            {t.label}
          </Link>
        ))}
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3">
        {isAuditTable(table) && <input type="hidden" name="tabla" value={table} />}
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">Persona o elemento</span>
          <input name="q" defaultValue={q} placeholder="Buscar…" className={`${inputCls} !py-2 sm:w-56`} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">Desde</span>
          <input type="date" name="desde" defaultValue={isDay(from) ? from : ""} className={`${inputCls} !py-2`} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">Hasta</span>
          <input type="date" name="hasta" defaultValue={isDay(to) ? to : ""} className={`${inputCls} !py-2`} />
        </label>
        <button type="submit" className={btnPrimary}>
          Filtrar
        </button>
        <Link href="/admin/bitacora" className={btnGhost}>
          Limpiar
        </Link>
        <Link href="/admin/reportes" className={`${btnGhost} sm:ml-auto`}>
          Exportar…
        </Link>
      </form>

      {rows.length === 0 ? (
        <Card>
          <Empty>No hay movimientos con este filtro.</Empty>
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {rows.map((r) => {
              const detail = describeChanges(r);
              return (
                <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 break-words font-medium text-ink">{describeAction(r)}</p>
                    <Badge tone={ACTION_TONE[r.action]}>{ACTION_LABEL[r.action]}</Badge>
                  </div>
                  {detail && <p className="mt-0.5 break-words text-sm text-muted">{detail}</p>}
                  <p className="mt-0.5 text-xs text-muted">
                    {fmtDateTime(r.at)}
                    {r.actor_role ? ` · ${r.actor_role === "admin" ? "Administración" : r.actor_role === "porteria" ? "Portería" : "Residente"}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {hasMore && (
        <div className="text-center">
          <Link href={link({ antes: String(rows[rows.length - 1].id) })} className={btnGhost}>
            Ver más antiguos
          </Link>
        </div>
      )}
    </div>
  );
}
