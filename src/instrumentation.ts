import type { Instrumentation } from "next";

/**
 * Next.js llama a esta función cuando falla el servidor (render, server actions, rutas de API).
 * El error se guarda en `error_log` (Admin → Errores) además de salir en los registros de Vercel.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME === "edge") return;
  // Redirecciones y «no encontrado» son flujo normal, no fallos.
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : "";
  if (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK") || digest === "NEXT_NOT_FOUND") return;

  const { reportError } = await import("@/lib/error-report");
  const ua = request.headers["user-agent"];
  await reportError("server", err, { path: request.path, ua: Array.isArray(ua) ? ua[0] : ua });
};
