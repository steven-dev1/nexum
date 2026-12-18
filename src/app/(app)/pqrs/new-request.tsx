"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Modal } from "@/components/modal";
import { PhotoCapture } from "@/components/photo-capture";
import { Select } from "@/components/select";
import { Field, btnPrimary, inputCls } from "@/components/ui";
import { BODY_MAX, KINDS, LOCATION_MAX, SUBJECT_MAX, categoriesFor, type RequestKind } from "@/lib/pqrs";
import { createRequest } from "./actions";

function Fields({ kinds }: { kinds: RequestKind[] }) {
  const options = KINDS.filter((k) => kinds.includes(k.value));
  const [kind, setKind] = useState<RequestKind>(options[0]?.value ?? "mantenimiento");
  const maintenance = kind === "mantenimiento";

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Tipo"
          name="kind"
          required
          value={kind}
          onChange={(v) => setKind(v as RequestKind)}
          options={options.map((k) => ({ value: k.value, label: k.label, hint: k.hint }))}
        />
        {/* `key` reinicia la categoría al cambiar de tipo (las listas son distintas). */}
        <Select
          key={kind}
          label="Categoría"
          name="category"
          required
          defaultValue=""
          placeholder="Elige una categoría…"
          options={categoriesFor(kind).map((c) => ({ value: c.value, label: c.label }))}
        />
      </div>
      <Field label="Asunto">
        <input
          name="subject"
          required
          minLength={3}
          maxLength={SUBJECT_MAX}
          placeholder={maintenance ? "Bombillo dañado en el pasillo del piso 3" : "Ruido después de las 10 p. m."}
          className={inputCls}
          autoFocus
        />
      </Field>
      <Field label={maintenance ? "Lugar" : "Lugar (opcional)"} hint="Torre, piso, zona común…">
        <input name="location" required={maintenance} maxLength={LOCATION_MAX} className={inputCls} />
      </Field>
      <Field
        label="Descripción"
        hint={maintenance ? "Qué se dañó y desde cuándo." : "Cuéntanos qué pasó con el mayor detalle posible. Las PQRS se responden en 15 días hábiles."}
      >
        <textarea name="description" required minLength={5} maxLength={BODY_MAX} rows={5} className={inputCls} />
      </Field>
      <PhotoCapture name="photo" label="Foto (opcional)" />
    </>
  );
}

/** Botón «Nueva solicitud» (PQRS o reporte de mantenimiento). `kinds` son los tipos que puede radicar este rol. */
export function NewRequest({ kinds }: { kinds: RequestKind[] }) {
  return (
    <Modal
      title="Nueva solicitud"
      description="Se radica con un número y te avisamos cuando respondan."
      icon="megaphone"
      trigger="Nueva solicitud"
      triggerClassName={btnPrimary}
      plus
      size="lg"
    >
      <ActionForm action={createRequest} submitLabel="Radicar" pendingLabel="Radicando…" variant="accent">
        <Fields kinds={kinds} />
      </ActionForm>
    </Modal>
  );
}
