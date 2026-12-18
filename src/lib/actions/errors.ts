"use server";

import { reportError } from "@/lib/error-report";
import { createClient } from "@/lib/supabase/server";

/** Errores del navegador: llegan aquí desde las pantallas de error y el vigilante global (`error-reporter.tsx`). */
export async function reportClientError(report: { message?: string; stack?: string; path?: string; ua?: string }) {
  const err = new Error(typeof report.message === "string" ? report.message : "Error del navegador");
  err.stack = typeof report.stack === "string" ? report.stack : undefined;
  const supabase = await createClient();
  await reportError("client", err, { path: report.path, ua: report.ua }, supabase);
}
