import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, ContentSkeleton, Empty, PageHeader } from "@/components/ui";
import { getProfile } from "@/lib/auth";
import { allowedKinds } from "@/lib/pqrs";
import { createClient } from "@/lib/supabase/server";
import { NewRequest } from "./new-request";
import { loadRequests } from "./load-requests";
import { RequestCard } from "./request-card";

export const metadata: Metadata = { title: "PQRS y mantenimiento" };

export default function PqrsPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <PqrsContent />
    </Suspense>
  );
}

async function PqrsContent() {
  const profile = await getProfile();
  const supabase = await createClient();
  // Solo las propias: la administración ve las de todos en «Administración → PQRS».
  const mine = await loadRequests(supabase, { userId: profile.id });
  const kinds = allowedKinds(profile.role);
  const staff = profile.role === "porteria";

  return (
    <>
      <PageHeader
        title={staff ? "Reportes de mantenimiento" : "PQRS y mantenimiento"}
        description={
          staff
            ? "Reporta daños o arreglos pendientes en el conjunto y sigue su estado."
            : "Peticiones, quejas, reclamos, sugerencias y reportes de mantenimiento. Cada una recibe un número y respuesta en 15 días hábiles."
        }
        action={<NewRequest kinds={kinds} />}
      />
      {mine.length === 0 ? (
        <Card>
          <Empty>Aún no has radicado solicitudes. Usa «Nueva solicitud» para empezar.</Empty>
        </Card>
      ) : (
        <div className="space-y-3">
          {mine.map((r) => (
            <RequestCard key={r.id} request={r} admin={false} />
          ))}
        </div>
      )}
    </>
  );
}
