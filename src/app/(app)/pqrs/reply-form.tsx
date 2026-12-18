"use client";

import { useRef } from "react";
import { ActionForm } from "@/components/action-form";
import { inputCls } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { replyRequest } from "./actions";

/** Respuesta en una solicitud. La administración puede marcarla como nota interna. */
export function RequestReplyForm({ requestId, resolved, admin }: { requestId: string; resolved: boolean; admin: boolean }) {
  const formRef = useRef<HTMLDivElement>(null);

  // Se envuelve la acción para vaciar el campo al tener éxito (ActionForm conserva los campos cuando hay error).
  async function action(prev: ActionState, formData: FormData) {
    const result = await replyRequest(prev, formData);
    if (result?.ok) formRef.current?.querySelector("textarea")?.form?.reset();
    return result;
  }

  return (
    <div ref={formRef}>
      <ActionForm action={action} submitLabel={!admin && resolved ? "Responder y reabrir" : "Responder"} pendingLabel="Enviando…">
        <input type="hidden" name="request_id" value={requestId} />
        <textarea
          name="body"
          rows={3}
          required
          maxLength={4000}
          aria-label="Tu mensaje"
          placeholder={!admin && resolved ? "Si sigue el problema, cuéntanos y se reabrirá" : "Escribe tu mensaje…"}
          className={inputCls}
        />
        {admin && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="internal" className="size-4 accent-[var(--primary)]" />
            Nota interna (solo la ve la administración)
          </label>
        )}
      </ActionForm>
    </div>
  );
}
