import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { Card, ContentSkeleton, PageHeader, SectionTitle, btnGhost } from "@/components/ui";
import { requestDeletion } from "@/lib/actions/privacy";
import { getProfile } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { PRIVACY_VERSION } from "@/lib/privacy";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mis datos" };

export default function MyDataPage() {
  return (
    <>
      <PageHeader title="Mis datos" description="Tus derechos sobre la información que Nexum guarda de ti." />
      <Suspense fallback={<ContentSkeleton />}>
        <MyDataContent />
      </Suspense>
    </>
  );
}

async function MyDataContent() {
  const profile = await getProfile();
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("privacy_accepted_at")
    .eq("id", profile.id)
    .maybeSingle();

  return (
    <div className="space-y-6">
      <Card>
        <SectionTitle>Autorización</SectionTitle>
        <p className="text-sm text-muted">
          Aceptaste la política de tratamiento de datos (versión {PRIVACY_VERSION})
          {data?.privacy_accepted_at ? ` el ${fmtDateTime(data.privacy_accepted_at)}` : ""}.
        </p>
        <Link href="/privacidad" target="_blank" className={`${btnGhost} mt-3`}>
          Leer la política
        </Link>
      </Card>

      <Card>
        <SectionTitle>Descargar mis datos</SectionTitle>
        <p className="text-sm text-muted">
          Una copia en formato JSON de tu cuenta, vehículos, visitas, reservas, votos y solicitudes. Es tu derecho de
          acceso.
        </p>
        {/* Descarga normal (no es una página): el navegador guarda el archivo. */}
        <a href="/api/mis-datos" download className={`${btnGhost} mt-3`}>
          Descargar copia
        </a>
      </Card>

      <Card>
        <SectionTitle>Eliminar mi cuenta</SectionTitle>
        <p className="mb-3 text-sm text-muted">
          Se envía una solicitud a la administración. Eliminaremos o anonimizaremos tus datos, salvo los que la ley nos
          obligue a conservar (por ejemplo, las actas de asamblea).
        </p>
        <ActionForm action={requestDeletion} submitLabel="Solicitar eliminación" pendingLabel="Enviando…">
          <p className="text-sm text-ink">No se borra nada de inmediato: la administración confirma contigo.</p>
        </ActionForm>
      </Card>
    </div>
  );
}
