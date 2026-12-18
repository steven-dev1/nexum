"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/actions/errors";

const sent = new Set<string>();
const MAX_PER_PAGE_LOAD = 5;

/**
 * Envía un error del navegador al registro (Admin → Errores). Evita repetidos y ráfagas.
 * Los errores con `digest` ya los registró el servidor con su mensaje real, así que no se duplican.
 */
export function sendClientError(error: unknown) {
  if (typeof window === "undefined") return;
  const err = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Error del navegador");
  if ((error as { digest?: string } | null)?.digest) return;
  // Sin conexión los fallos de red son esperables: no son errores de la app.
  if (!navigator.onLine) return;

  const key = `${err.message}|${(err.stack ?? "").split("\n")[1] ?? ""}`;
  if (sent.has(key) || sent.size >= MAX_PER_PAGE_LOAD) return;
  sent.add(key);

  reportClientError({
    message: err.message,
    stack: err.stack,
    path: window.location.pathname,
    ua: navigator.userAgent,
  }).catch(() => {});
}

const NOISE = /ResizeObserver loop|Script error|Non-Error promise rejection|Load failed|Failed to fetch|NetworkError/i;

/** Vigilante global: errores no capturados en el navegador (los de eventos no pasan por las pantallas de error). */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      if (NOISE.test(event.message)) return;
      // Código de extensiones u otros orígenes: no es de la app.
      if (event.filename && !event.filename.startsWith(window.location.origin)) return;
      sendClientError(event.error ?? event.message);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const message = reason instanceof Error ? reason.message : String(reason);
      if (NOISE.test(message)) return;
      sendClientError(reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
