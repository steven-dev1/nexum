import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { btnGhost } from "@/components/ui";
import { signOut } from "@/lib/actions/auth";
import { acceptPrivacy } from "@/lib/actions/privacy";
import { getAccountProfile } from "@/lib/auth";
import { PRIVACY_VERSION } from "@/lib/privacy";

export const metadata: Metadata = { title: "Política de datos" };

export default function ConsentPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="w-full max-w-md">
        <Brand className="mb-8 justify-center" />
        <Suspense fallback={<div className="h-80 animate-pulse rounded-xl border border-line bg-surface" aria-hidden />}>
          <ConsentContent />
        </Suspense>
        <div aria-hidden className="mx-auto mt-6 h-1 w-16 rounded-full bg-accent" />
      </div>
    </main>
  );
}

/** Pide aceptar la política vigente a quien aún no la ha aceptado (cuentas anteriores o política nueva). */
async function ConsentContent() {
  const profile = await getAccountProfile();
  if (profile.privacyOk) redirect("/");

  return (
    <div className="rounded-xl border border-line bg-surface p-6 shadow-sm">
      <h1 className="text-xl font-bold text-ink">Tu información está protegida</h1>
      <p className="mb-4 mt-1 text-sm text-muted">
        Hola, {profile.fullName}. Para seguir usando Nexum necesitamos tu autorización para tratar tus datos personales,
        como lo exige la Ley 1581 de 2012.
      </p>

      <ul className="mb-4 list-disc space-y-1.5 rounded-lg bg-surface-2 py-3 pl-8 pr-3 text-sm text-ink">
        <li>Usamos tus datos solo para la convivencia y los servicios del conjunto.</li>
        <li>Solo los ve el personal que los necesita; no los vendemos.</li>
        <li>Puedes descargarlos, corregirlos o pedir su supresión en «Mis datos».</li>
      </ul>

      <ActionForm action={acceptPrivacy} submitLabel="Aceptar y continuar" pendingLabel="Guardando…" variant="accent">
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
          <input type="checkbox" name="accept" required className="mt-0.5 size-4 accent-[var(--primary)]" />
          <span>
            He leído y acepto la{" "}
            <Link
              href="/privacidad"
              target="_blank"
              className="font-semibold text-primary-ink underline underline-offset-2"
            >
              política de tratamiento de datos
            </Link>{" "}
            (versión {PRIVACY_VERSION}).
          </span>
        </label>
      </ActionForm>

      <form action={signOut} className="mt-4">
        <button type="submit" className={`${btnGhost} w-full`}>
          No acepto, cerrar sesión
        </button>
      </form>
    </div>
  );
}
