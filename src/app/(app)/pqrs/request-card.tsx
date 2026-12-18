import { Badge, btnGhost, btnSm } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import {
  OPEN_STATUSES,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  STATUS_LABEL,
  STATUS_TONE,
  categoryLabel,
  dueInfo,
  dueLabel,
  kindLabel,
  type RequestPriority,
  type RequestStatus,
} from "@/lib/pqrs";
import { setRequestPriority, setRequestStatus, toggleAssignToMe } from "./actions";
import { RequestReplyForm } from "./reply-form";

export type RequestView = {
  id: string;
  number: string;
  kind: string;
  category: string;
  location: string | null;
  subject: string;
  description: string;
  status: RequestStatus;
  priority: RequestPriority;
  due_at: string | null;
  created_at: string;
  updated_at: string;
  assignedTo: string | null;
  assignedName: string | null;
  photoUrl?: string;
  /** Quién la radicó y su unidad (solo se muestra a la administración). */
  author?: string;
  authorUnit?: string | null;
  messages: { id: string; body: string; from_staff: boolean; internal: boolean; created_at: string }[];
};

const STATUS_ORDER: RequestStatus[] = ["radicada", "en_revision", "en_curso", "resuelta", "cerrada"];

/** Una solicitud con su descripción, hilo de mensajes y respuesta (y la gestión, para la administración). */
export function RequestCard({ request: r, admin, adminId }: { request: RequestView; admin: boolean; adminId?: string }) {
  const due = dueInfo(r.due_at, r.status);
  const dueText = dueLabel(due);
  const assignedToMe = !!adminId && r.assignedTo === adminId;

  return (
    <details className="group rounded-xl border border-line bg-surface open:shadow-sm">
      <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-2 p-4">
        <div className="min-w-0">
          <p className="break-words font-semibold text-ink">{r.subject}</p>
          <p className="mt-0.5 text-xs text-muted">
            {r.number} · {kindLabel(r.kind)}
            {admin && r.author ? ` · ${r.author}${r.authorUnit ? ` (${r.authorUnit})` : ""}` : ""} · {fmtDateTime(r.updated_at)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {dueText && due.state !== "done" && (
            <Badge tone={due.state === "overdue" ? "danger" : due.state === "soon" ? "accent" : "neutral"}>{dueText}</Badge>
          )}
          {admin && r.priority !== "normal" && <Badge tone={PRIORITY_TONE[r.priority]}>Prioridad {PRIORITY_LABEL[r.priority].toLowerCase()}</Badge>}
          <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
        </div>
      </summary>

      <div className="space-y-4 border-t border-line p-4">
        <div className="rounded-lg bg-surface-2 p-3 text-sm">
          <p className="whitespace-pre-line break-words text-ink">{r.description}</p>
          <p className="mt-2 text-xs text-muted">
            {categoryLabel(r.kind, r.category)}
            {r.location ? ` · ${r.location}` : ""} · Radicada {fmtDateTime(r.created_at)}
            {r.assignedName ? ` · Asignada a ${r.assignedName}` : ""}
          </p>
        </div>

        {r.photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- URL firmada y temporal de Supabase Storage
          <img src={r.photoUrl} alt="Foto adjunta" className="max-h-72 rounded-xl border border-line object-contain" />
        )}

        {r.messages.length > 0 && (
          <ul className="space-y-3">
            {r.messages.map((m) => (
              <li key={m.id} className={`flex ${m.from_staff ? "justify-start" : "justify-end"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${
                    m.internal
                      ? "border border-dashed border-accent bg-accent-soft text-ink"
                      : m.from_staff
                        ? "bg-primary-soft text-primary-ink"
                        : "bg-surface-2 text-ink"
                  }`}
                >
                  <p className="whitespace-pre-line break-words">{m.body}</p>
                  <p className="mt-1 text-[11px] text-muted">
                    {m.internal ? "Nota interna · " : ""}
                    {m.from_staff ? "Administración" : admin ? (r.author ?? "Usuario") : "Tú"} · {fmtDateTime(m.created_at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}

        {admin && (
          <div className="flex flex-wrap gap-2">
            {STATUS_ORDER.filter((s) => s !== r.status).map((s) => (
              <form key={s} action={setRequestStatus}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={s} />
                <button type="submit" className={`${btnGhost} ${btnSm}`}>
                  Marcar «{STATUS_LABEL[s]}»
                </button>
              </form>
            ))}
            {(["baja", "normal", "alta"] as const)
              .filter((p) => p !== r.priority)
              .map((p) => (
                <form key={p} action={setRequestPriority}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="priority" value={p} />
                  <button type="submit" className={`${btnGhost} ${btnSm}`}>
                    Prioridad {PRIORITY_LABEL[p].toLowerCase()}
                  </button>
                </form>
              ))}
            <form action={toggleAssignToMe}>
              <input type="hidden" name="id" value={r.id} />
              <button type="submit" className={`${btnGhost} ${btnSm}`}>
                {assignedToMe ? "Quitar asignación" : "Asignarme"}
              </button>
            </form>
          </div>
        )}

        {(admin || OPEN_STATUSES.includes(r.status) || r.status === "resuelta") && (
          <RequestReplyForm requestId={r.id} resolved={r.status === "resuelta"} admin={admin} />
        )}
      </div>
    </details>
  );
}
