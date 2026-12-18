"use client";

import dynamic from "next/dynamic";

/**
 * Editor de texto enriquecido (Tiptap/ProseMirror, ≈400 KB). Se descarga solo cuando se abre el formulario
 * de un comunicado, en vez de pesar en la carga de la sección para todos.
 */
export const RichEditor = dynamic(() => import("./rich-editor").then((m) => m.RichEditor), {
  ssr: false,
  loading: () => <div className="h-56 animate-pulse rounded-xl border border-line bg-surface-2" aria-label="Cargando el editor" />,
});
