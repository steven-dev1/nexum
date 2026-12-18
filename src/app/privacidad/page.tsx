import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { PolicyContent } from "@/components/policy-content";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Política de privacidad" };

/** Pública: se puede leer antes de crear la cuenta (la ruta está en PUBLIC_PATHS del proxy). */
export default function PrivacyPage() {
  return (
    <main className="relative mx-auto min-h-screen max-w-2xl px-4 py-10">
      <ThemeToggle className="absolute right-4 top-4" />
      <Brand className="mb-8" />
      <div className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h1 className="mb-1 text-2xl font-bold text-ink">Política de tratamiento de datos personales</h1>
        <p className="mb-5 text-sm text-muted">Cómo cuidamos tu información en Nexum.</p>
        <PolicyContent />
      </div>
      <p className="mt-6 text-center text-sm">
        <Link href="/" className="font-semibold text-primary-ink underline-offset-2 hover:underline">
          Volver a Nexum
        </Link>
      </p>
    </main>
  );
}
