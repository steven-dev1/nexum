import { ActionForm } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { Badge, Field, btnGhost, btnSm, inputCls } from "@/components/ui";
import { quorumLabel } from "@/lib/quorum";
import { registerAttendance, registerProxy, removeAttendance, revokeProxy } from "./attendance-actions";
import type { AttendanceView, UnitOption } from "./load-attendance";

function UnitSelect({ name, label, units, required = true }: { name: string; label: string; units: UnitOption[]; required?: boolean }) {
  return (
    <Field label={label}>
      <select name={name} required={required} defaultValue="" className={inputCls}>
        <option value="" disabled={required}>
          {required ? "Elige una unidad…" : "— Otra persona (escribe su nombre) —"}
        </option>
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            {u.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Barra de quórum con la marca del porcentaje exigido. */
function QuorumBar({ view }: { view: AttendanceView }) {
  const { status } = view;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-ink">
          {status.represented} de {view.total} unidades · {status.pct}%
        </p>
        <Badge tone={status.reached ? "success" : "accent"}>{quorumLabel(status)}</Badge>
      </div>
      <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-line" role="img" aria-label={`Quórum ${status.pct}%`}>
        <div
          className={`h-full rounded-full ${status.reached ? "bg-success" : "bg-primary/70"}`}
          style={{ width: `${Math.min(100, status.pct)}%` }}
        />
        <span aria-hidden className="absolute inset-y-0 w-0.5 bg-ink/60" style={{ left: `${view.requiredPct}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">
        {view.present} presentes{view.byProxy > 0 ? ` + ${view.byProxy} por poder` : ""} · se necesita más del{" "}
        {view.requiredPct}% de las unidades.
      </p>
    </div>
  );
}

/**
 * Quórum, asistencia y poderes de una asamblea. Todos ven la barra y el estado de su unidad; el personal registra
 * asistencia y poderes.
 */
export function AttendancePanel({
  assemblyId,
  view,
  staff,
  units,
}: {
  assemblyId: string;
  view: AttendanceView;
  staff: boolean;
  units: UnitOption[];
}) {
  const present = new Set(view.attendees.map((a) => a.unitId));
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="mb-2 text-sm font-semibold text-ink">Asistencia y quórum</p>
      <QuorumBar view={view} />

      {!staff && (view.mine.present || view.mine.representedBy || view.mine.holds.length > 0) && (
        <ul className="mt-2 space-y-0.5 text-sm text-muted">
          {view.mine.present && <li>Tu unidad está registrada como presente.</li>}
          {view.mine.representedBy && <li>Tu unidad está representada por {view.mine.representedBy}.</li>}
          {view.mine.holds.length > 0 && (
            <li>Tienes poder de: {view.mine.holds.map((u) => u.label).join(", ")}. Puedes votar por ellas abajo.</li>
          )}
        </ul>
      )}

      {staff && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <Modal
              title="Registrar asistencia"
              description="Una fila por unidad presente. Si ya estaba, se corrige."
              icon="users"
              trigger="Registrar asistencia"
              triggerClassName={`${btnGhost} ${btnSm}`}
            >
              <ActionForm action={registerAttendance} submitLabel="Guardar" pendingLabel="Guardando…">
                <input type="hidden" name="assembly_id" value={assemblyId} />
                <UnitSelect name="unit_id" label="Unidad" units={units} />
                <Field label="Quién asiste">
                  <input name="attendee_name" required minLength={2} maxLength={120} className={inputCls} />
                </Field>
                <Field label="Modalidad">
                  <select name="mode" defaultValue="presencial" className={inputCls}>
                    <option value="presencial">Presencial</option>
                    <option value="virtual">Virtual</option>
                  </select>
                </Field>
              </ActionForm>
            </Modal>
            <Modal
              title="Registrar poder"
              description="Una unidad delega su voto en otra unidad o en una persona."
              icon="users"
              trigger="Registrar poder"
              triggerClassName={`${btnGhost} ${btnSm}`}
            >
              <ActionForm action={registerProxy} submitLabel="Guardar poder" pendingLabel="Guardando…">
                <input type="hidden" name="assembly_id" value={assemblyId} />
                <UnitSelect name="grantor_unit_id" label="Unidad que da el poder" units={units} />
                <UnitSelect name="holder_unit_id" label="Unidad apoderada" units={units} required={false} />
                <Field label="…o nombre de la persona apoderada" hint="Solo si no es de una unidad del conjunto.">
                  <input name="holder_name" maxLength={120} className={inputCls} />
                </Field>
              </ActionForm>
            </Modal>
          </div>

          {view.attendees.length > 0 && (
            <details className="mt-3 rounded-lg border border-line bg-surface-2 p-2.5">
              <summary className="cursor-pointer text-sm font-semibold text-ink">
                Presentes ({view.attendees.length})
              </summary>
              <ul className="mt-2 space-y-1.5 text-sm">
                {view.attendees.map((a) => (
                  <li key={a.unitId} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-ink">
                      {a.unit} · <span className="text-muted">{a.name}{a.mode === "virtual" ? " (virtual)" : ""}</span>
                    </span>
                    <form action={removeAttendance}>
                      <input type="hidden" name="assembly_id" value={assemblyId} />
                      <input type="hidden" name="unit_id" value={a.unitId} />
                      <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                        Quitar
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {view.proxies.length > 0 && (
            <details className="mt-2 rounded-lg border border-line bg-surface-2 p-2.5">
              <summary className="cursor-pointer text-sm font-semibold text-ink">Poderes ({view.proxies.length})</summary>
              <ul className="mt-2 space-y-1.5 text-sm">
                {view.proxies.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-ink">
                      {p.grantor} → <span className="text-muted">{p.holder}</span>
                      {present.has(p.grantorId) && <span className="text-xs text-muted"> (ya presente)</span>}
                    </span>
                    <form action={revokeProxy}>
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                        Revocar
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
