import { POLICY_SECTIONS, PRIVACY_UPDATED, PRIVACY_VERSION } from "@/lib/privacy";

/** Texto completo de la política de tratamiento de datos (página pública y pantalla de consentimiento). */
export function PolicyContent() {
  return (
    <div className="space-y-5 text-sm leading-relaxed text-muted">
      <p className="text-xs">
        Versión {PRIVACY_VERSION} · Actualizada en {PRIVACY_UPDATED}
      </p>
      {POLICY_SECTIONS.map((section) => (
        <section key={section.title}>
          <h2 className="mb-1.5 text-base font-bold text-ink">{section.title}</h2>
          {section.paragraphs?.map((p) => (
            <p key={p} className="mb-2">
              {p}
            </p>
          ))}
          {section.items && (
            <ul className="list-disc space-y-1 pl-5">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
