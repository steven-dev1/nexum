/**
 * Registro de errores: funciones puras (probadas en `tests/errors.test.ts`).
 * Aquí se limpia el texto del error y se calcula su "huella" para agrupar repeticiones.
 */

export type ErrorFields = { message: string; stack: string | null; digest: string | null };

const MAX_MESSAGE = 500;
const MAX_STACK = 4000;

/**
 * Quita lo que no debe guardarse: correos, tokens/JWT, cadenas largas de letras y números (llaves, ids de
 * sesión) y caracteres de control. Recorta al tamaño dado.
 */
export function sanitizeText(input: unknown, max: number): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[correo]")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]+/gi, "$1 [token]")
    .replace(/\bsb_(secret|publishable)_[\w-]+/g, "[llave]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[id]")
    .slice(0, max);
}

/** Extrae mensaje, pila y `digest` de cualquier cosa que se haya lanzado. */
export function errorFields(err: unknown): ErrorFields {
  const digest =
    typeof err === "object" && err !== null && "digest" in err && (err as { digest?: unknown }).digest
      ? sanitizeText(String((err as { digest: unknown }).digest), 80)
      : null;
  if (err instanceof Error) {
    return {
      message: sanitizeText(err.message || err.name, MAX_MESSAGE) || "Error sin mensaje",
      stack: sanitizeText(err.stack ?? "", MAX_STACK) || null,
      digest,
    };
  }
  return { message: sanitizeText(typeof err === "string" ? err : safeJson(err), MAX_MESSAGE) || "Error sin mensaje", stack: null, digest };
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** Hash FNV-1a de 32 bits, doble pasada, en hexadecimal (determinista y sin dependencias). */
function hash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ text.charCodeAt(text.length - 1 - i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/** Normaliza el mensaje para que dos ocurrencias del mismo fallo den la misma huella (sin números ni ids). */
const normalize = (message: string) => message.replace(/\d+/g, "#").replace(/\s+/g, " ").trim().toLowerCase();

/** Primera línea de la pila que apunta a código (sin números de línea, que cambian al recompilar). */
const firstFrame = (stack: string | null) =>
  (stack ?? "")
    .split("\n")
    .find((line) => /\bat\b/.test(line))
    ?.replace(/[:\d]+\)?$/g, "")
    .replace(/\d+/g, "#")
    .trim() ?? "";

/**
 * Huella del error. Con `digest` (errores del servidor en producción) basta el digest, que ya identifica al error
 * original; sin él se usa el mensaje normalizado y el primer punto de la pila.
 */
export function fingerprintOf(source: "server" | "client", fields: ErrorFields): string {
  if (fields.digest) return hash(`${source}|digest|${fields.digest}`);
  return hash(`${source}|${normalize(fields.message)}|${firstFrame(fields.stack)}`);
}
