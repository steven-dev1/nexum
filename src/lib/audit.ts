/**
 * Bitácora de auditoría: textos legibles para las filas de `audit_log` (probado en `tests/audit.test.ts`).
 */
import { fmtDateTime } from "@/lib/format";

export type AuditAction = "insert" | "update" | "delete";

export type AuditRow = {
  id: number;
  at: string;
  actor_name: string | null;
  actor_role: string | null;
  action: AuditAction;
  table_name: string;
  label: string | null;
  changes: Record<string, unknown> | null;
};

/** Cada tabla auditada, en singular y con su artículo, para frases como «Ana modificó la unidad …». */
export const TABLES: { key: string; label: string; noun: string }[] = [
  { key: "profiles", label: "Usuarios", noun: "al usuario" },
  { key: "units", label: "Unidades", noun: "la unidad" },
  { key: "invitations", label: "Invitaciones", noun: "la invitación" },
  { key: "amenities", label: "Zonas comunes", noun: "la zona común" },
  { key: "announcements", label: "Comunicados", noun: "el comunicado" },
  { key: "assemblies", label: "Asambleas", noun: "la asamblea" },
  { key: "polls", label: "Votaciones", noun: "la votación" },
  { key: "assembly_proxies", label: "Poderes", noun: "el poder" },
  { key: "directory_entries", label: "Directorio", noun: "el contacto" },
  { key: "vehicles", label: "Vehículos", noun: "el vehículo" },
  { key: "pqrs_requests", label: "PQRS", noun: "la solicitud" },
  { key: "support_tickets", label: "Solicitudes de ayuda", noun: "la solicitud" },
];

export const tableLabel = (key: string) => TABLES.find((t) => t.key === key)?.label ?? key;
export const isAuditTable = (key: string) => TABLES.some((t) => t.key === key);

const COLUMN: Record<string, string> = {
  role: "rol",
  unit_id: "unidad",
  tower: "torre",
  number: "número",
  floor: "piso",
  label: "etiqueta",
  expires_at: "vence",
  max_uses: "usos máximos",
  revoked_at: "revocada",
  name: "nombre",
  capacity: "capacidad",
  deposit_cop: "depósito",
  open_time: "abre",
  close_time: "cierra",
  max_hours: "horas máximas",
  active: "activa",
  title: "título",
  audience: "audiencia",
  pinned: "fijado",
  draft: "borrador",
  published_at: "publicado",
  kind: "tipo",
  scheduled_at: "fecha",
  location: "lugar",
  status: "estado",
  question: "pregunta",
  mode: "modo",
  closes_at: "cierre",
  category: "categoría",
  phone: "teléfono",
  schedule: "horario",
  plate: "placa",
};

const VALUE: Record<string, string> = {
  residente: "residente",
  porteria: "portería",
  admin: "administración",
  abierta: "abierta",
  en_curso: "en curso",
  resuelta: "resuelta",
  programada: "programada",
  finalizada: "finalizada",
  cancelada: "cancelada",
  cerrada: "cerrada",
  secreta: "secreta",
  nominal: "nominal",
  ordinaria: "ordinaria",
  extraordinaria: "extraordinaria",
};

const ISO = /^\d{4}-\d{2}-\d{2}T/;

/** Valor de una columna en texto para personas: sí/no, fechas en hora de Colombia, estados con tildes. */
export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "sí" : "no";
  if (typeof value === "string") {
    if (ISO.test(value)) return fmtDateTime(value);
    return VALUE[value] ?? value;
  }
  return String(value);
}

const isChange = (v: unknown): v is { de: unknown; a: unknown } =>
  typeof v === "object" && v !== null && "de" in v && "a" in v;

/** «rol: residente → portería · unidad: 14 203 → —» (update) o «nombre: Piscina · capacidad: 20» (insert/delete). */
export function describeChanges(row: Pick<AuditRow, "action" | "changes">): string {
  const entries = Object.entries(row.changes ?? {});
  return entries
    .map(([col, v]) => {
      const name = COLUMN[col] ?? col;
      return isChange(v) ? `${name}: ${formatValue(v.de)} → ${formatValue(v.a)}` : `${name}: ${formatValue(v)}`;
    })
    .join(" · ");
}

const VERB: Record<AuditAction, string> = { insert: "creó", update: "modificó", delete: "eliminó" };

/** Frase corta: «Ana Pérez modificó la unidad Torre 1 101». */
export function describeAction(row: Pick<AuditRow, "actor_name" | "action" | "table_name" | "label">): string {
  const noun = TABLES.find((t) => t.key === row.table_name)?.noun ?? `el registro de ${row.table_name}`;
  const who = row.actor_name || "El sistema";
  const label = row.label ? ` «${row.label}»` : "";
  // «al usuario» necesita la preposición «a»; para el resto es «la/el …».
  return `${who} ${VERB[row.action]} ${noun}${label}`;
}

/** Quita lo que rompería un filtro `.or()` de PostgREST (comas, paréntesis, comodines) del texto de búsqueda. */
export const searchTerm = (input: string) =>
  input
    .replace(/[,()%*\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
