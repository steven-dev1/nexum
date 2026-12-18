import { describe, expect, it } from "vitest";
import { buildActaPdf, type ActaData } from "../src/lib/acta";

const base: ActaData = {
  title: "Asamblea general ordinaria 2027 «Ñandú» — prueba",
  kind: "ordinaria",
  when: "14 dic 2026, 7:00 p. m.",
  location: "Salón social",
  meetingUrl: null,
  description: "1. Verificación del quórum\n2. Informe de administración",
  chair: "Ana Pérez",
  secretary: null,
  minutes: "Se aprobó el presupuesto. ".repeat(80),
  quorum: { total: 40, present: 20, byProxy: 2, requiredPct: 50 },
  attendees: Array.from({ length: 60 }, (_, i) => ({ unit: `Torre 1 · ${100 + i}`, name: `Residente ${i}`, mode: i % 5 ? "presencial" : "virtual" })),
  proxies: [{ grantor: "Torre 2 · 101", holder: "Torre 1 · 101" }],
  polls: [
    {
      question: "¿Aprueba el presupuesto → 2027?",
      description: null,
      mode: "nominal",
      open: false,
      closesAt: null,
      options: [
        { label: "Sí", votes: 15 },
        { label: "No", votes: 5 },
      ],
      voted: 20,
      totalUnits: 40,
      voters: [{ unit: "Torre 1 · 101", option: "Sí" }],
    },
  ],
  generatedAt: "14 dic 2026",
};

describe("buildActaPdf", () => {
  it("genera un PDF válido con varias páginas", () => {
    const pdf = buildActaPdf(base);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2000);
  });

  it("funciona sin asistentes, poderes ni votaciones", () => {
    const pdf = buildActaPdf({ ...base, attendees: [], proxies: [], polls: [], minutes: null, description: null, chair: null });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
