import { describe, expect, it } from "vitest";
import { allowedKinds, categoriesFor, dueInfo, dueLabel, validateRequest } from "../src/lib/pqrs";

const ok = { kind: "queja", category: "convivencia", subject: "Ruido", description: "Hay ruido en la noche", location: "" };

describe("validateRequest", () => {
  it("acepta una solicitud completa", () => {
    expect(validateRequest(ok)).toBeNull();
  });

  it("rechaza tipo, categoría, asunto y descripción inválidos", () => {
    expect(validateRequest({ ...ok, kind: "otra" })).toMatch(/tipo/);
    // «ascensor» es de mantenimiento, no de PQRS.
    expect(validateRequest({ ...ok, category: "ascensor" })).toMatch(/categoría/);
    expect(validateRequest({ ...ok, subject: "ab" })).toMatch(/asunto/);
    expect(validateRequest({ ...ok, description: "uno" })).toMatch(/detalle/);
    expect(validateRequest({ ...ok, subject: "x".repeat(141) })).toMatch(/140/);
    expect(validateRequest({ ...ok, description: "x".repeat(4001) })).toMatch(/4000/);
    expect(validateRequest({ ...ok, location: "x".repeat(121) })).toMatch(/120/);
  });

  it("las categorías dependen del tipo", () => {
    expect(categoriesFor("mantenimiento").some((c) => c.value === "ascensor")).toBe(true);
    expect(categoriesFor("queja").some((c) => c.value === "ascensor")).toBe(false);
    expect(validateRequest({ ...ok, kind: "mantenimiento", category: "ascensor" })).toBeNull();
  });
});

describe("allowedKinds", () => {
  it("la portería solo reporta mantenimiento", () => {
    expect(allowedKinds("porteria")).toEqual(["mantenimiento"]);
    expect(allowedKinds("residente")).toHaveLength(5);
    expect(allowedKinds("admin")).toHaveLength(5);
  });
});

describe("dueInfo", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  const at = (days: number) => new Date(now.getTime() + days * 24 * 3600_000).toISOString();

  it("sin plazo o ya atendida", () => {
    expect(dueInfo(null, "radicada", now)).toEqual({ state: "none" });
    expect(dueInfo(at(-5), "resuelta", now)).toEqual({ state: "done" });
    expect(dueInfo(at(-5), "cerrada", now)).toEqual({ state: "done" });
  });

  it("ok, por vencer y vencida", () => {
    expect(dueInfo(at(10), "radicada", now)).toEqual({ state: "ok", days: 10 });
    expect(dueInfo(at(3), "en_curso", now)).toEqual({ state: "soon", days: 3 });
    expect(dueInfo(at(-2), "radicada", now)).toEqual({ state: "overdue", days: 2 });
  });

  it("etiquetas", () => {
    expect(dueLabel({ state: "ok", days: 10 })).toBe("Vence en 10 días");
    expect(dueLabel({ state: "soon", days: 1 })).toBe("Vence mañana");
    expect(dueLabel({ state: "overdue", days: 1 })).toBe("Vencida hace 1 día");
    expect(dueLabel({ state: "overdue", days: 4 })).toBe("Vencida hace 4 días");
    expect(dueLabel({ state: "none" })).toBe("");
  });
});
