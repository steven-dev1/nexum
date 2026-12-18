/**
 * PQRS y mantenimiento: tipos, etiquetas y validaciones puras (probadas en `tests/pqrs.test.ts`).
 */

export type RequestKind = "peticion" | "queja" | "reclamo" | "sugerencia" | "mantenimiento";
export type RequestStatus = "radicada" | "en_revision" | "en_curso" | "resuelta" | "cerrada";
export type RequestPriority = "baja" | "normal" | "alta";

export const KINDS: { value: RequestKind; label: string; hint: string }[] = [
  { value: "peticion", label: "Petición", hint: "Solicitar información o una gestión" },
  { value: "queja", label: "Queja", hint: "Inconformidad con una persona o un servicio" },
  { value: "reclamo", label: "Reclamo", hint: "Algo que se debía hacer y no se hizo" },
  { value: "sugerencia", label: "Sugerencia", hint: "Una idea para mejorar el conjunto" },
  { value: "mantenimiento", label: "Mantenimiento", hint: "Un daño o arreglo en zonas comunes" },
];

type Option = { value: string; label: string };

export const MAINTENANCE_CATEGORIES: Option[] = [
  { value: "zonas_comunes", label: "Zonas comunes" },
  { value: "ascensor", label: "Ascensores" },
  { value: "iluminacion", label: "Iluminación" },
  { value: "fugas", label: "Fugas y humedad" },
  { value: "seguridad", label: "Seguridad y cerraduras" },
  { value: "aseo", label: "Aseo y jardines" },
  { value: "otro", label: "Otro" },
];

export const PQRS_CATEGORIES: Option[] = [
  { value: "convivencia", label: "Convivencia" },
  { value: "administracion", label: "Administración" },
  { value: "servicios", label: "Servicios del conjunto" },
  { value: "cobros", label: "Cobros y cuotas" },
  { value: "seguridad", label: "Seguridad" },
  { value: "otro", label: "Otro" },
];

export const categoriesFor = (kind: RequestKind) => (kind === "mantenimiento" ? MAINTENANCE_CATEGORIES : PQRS_CATEGORIES);

export const STATUS_LABEL: Record<RequestStatus, string> = {
  radicada: "Radicada",
  en_revision: "En revisión",
  en_curso: "En curso",
  resuelta: "Resuelta",
  cerrada: "Cerrada",
};
export const STATUS_TONE: Record<RequestStatus, "accent" | "primary" | "success" | "neutral"> = {
  radicada: "accent",
  en_revision: "primary",
  en_curso: "primary",
  resuelta: "success",
  cerrada: "neutral",
};
/** Estados en los que la solicitud sigue pendiente. */
export const OPEN_STATUSES: RequestStatus[] = ["radicada", "en_revision", "en_curso"];

export const PRIORITY_LABEL: Record<RequestPriority, string> = { baja: "Baja", normal: "Normal", alta: "Alta" };
export const PRIORITY_TONE: Record<RequestPriority, "neutral" | "primary" | "danger"> = {
  baja: "neutral",
  normal: "primary",
  alta: "danger",
};

export const kindLabel = (k: string) => KINDS.find((x) => x.value === k)?.label ?? "Solicitud";
export const categoryLabel = (kind: string, c: string) =>
  (kind === "mantenimiento" ? MAINTENANCE_CATEGORIES : PQRS_CATEGORIES).find((x) => x.value === c)?.label ?? c;

export const isKind = (v: string): v is RequestKind => KINDS.some((k) => k.value === v);
export const isStatus = (v: string): v is RequestStatus => v in STATUS_LABEL;
export const isPriority = (v: string): v is RequestPriority => v in PRIORITY_LABEL;

/** La portería solo reporta mantenimiento; el resto de roles, cualquier tipo. */
export const allowedKinds = (role: string): RequestKind[] =>
  role === "porteria" ? ["mantenimiento"] : KINDS.map((k) => k.value);

export const SUBJECT_MAX = 140;
export const BODY_MAX = 4000;
export const LOCATION_MAX = 120;

/** Valida una solicitud nueva; devuelve el texto de error o null si está bien. */
export function validateRequest(input: {
  kind: string;
  category: string;
  subject: string;
  description: string;
  location: string;
}): string | null {
  if (!isKind(input.kind)) return "Elige el tipo de solicitud.";
  if (!categoriesFor(input.kind).some((c) => c.value === input.category)) return "Elige la categoría.";
  if (input.subject.trim().length < 3) return "Escribe un asunto (mínimo 3 caracteres).";
  if (input.subject.length > SUBJECT_MAX) return `El asunto admite hasta ${SUBJECT_MAX} caracteres.`;
  if (input.description.trim().length < 5) return "Cuéntanos con un poco más de detalle.";
  if (input.description.length > BODY_MAX) return `La descripción admite hasta ${BODY_MAX} caracteres.`;
  if (input.location.length > LOCATION_MAX) return `El lugar admite hasta ${LOCATION_MAX} caracteres.`;
  return null;
}

export type DueInfo =
  | { state: "none" }
  | { state: "done" }
  | { state: "ok" | "soon" | "overdue"; days: number };

const DAY_MS = 24 * 3600_000;

/**
 * Estado del plazo de respuesta (15 días hábiles para PQRS). `days` son días calendario hasta el vencimiento
 * (positivo) o desde que venció (positivo también, con estado «overdue»).
 */
export function dueInfo(dueAt: string | null, status: string, now: Date = new Date()): DueInfo {
  if (!dueAt) return { state: "none" };
  if (status === "resuelta" || status === "cerrada") return { state: "done" };
  const diff = Date.parse(dueAt) - now.getTime();
  if (diff < 0) return { state: "overdue", days: Math.ceil(-diff / DAY_MS) };
  const days = Math.ceil(diff / DAY_MS);
  return { state: days <= 3 ? "soon" : "ok", days };
}

export function dueLabel(info: DueInfo): string {
  switch (info.state) {
    case "ok":
    case "soon":
      return info.days === 1 ? "Vence mañana" : `Vence en ${info.days} días`;
    case "overdue":
      return info.days === 1 ? "Vencida hace 1 día" : `Vencida hace ${info.days} días`;
    default:
      return "";
  }
}
