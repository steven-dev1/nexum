import { describe, expect, it } from "vitest";
import { describeAction, describeChanges, formatValue, isAuditTable, searchTerm } from "../src/lib/audit";

describe("formatValue", () => {
  it("traduce vacíos, booleanos, estados y fechas", () => {
    expect(formatValue(null)).toBe("—");
    expect(formatValue("")).toBe("—");
    expect(formatValue(true)).toBe("sí");
    expect(formatValue("porteria")).toBe("portería");
    expect(formatValue(20)).toBe("20");
    expect(formatValue("2026-12-14T15:00:00+00:00")).toMatch(/2026|dic/i);
  });
});

describe("describeChanges", () => {
  it("muestra de → a en updates", () => {
    const text = describeChanges({
      action: "update",
      changes: { role: { de: "residente", a: "porteria" }, unit_id: { de: "14 203", a: null } },
    });
    expect(text).toBe("rol: residente → portería · unidad: 14 203 → —");
  });

  it("muestra los valores en inserts y deletes", () => {
    expect(describeChanges({ action: "insert", changes: { name: "Piscina", capacity: 20 } })).toBe(
      "nombre: Piscina · capacidad: 20",
    );
    expect(describeChanges({ action: "delete", changes: null })).toBe("");
  });
});

describe("describeAction", () => {
  it("arma la frase con persona, verbo y elemento", () => {
    expect(describeAction({ actor_name: "Ana", action: "update", table_name: "units", label: "14 203" })).toBe(
      "Ana modificó la unidad «14 203»",
    );
    expect(describeAction({ actor_name: null, action: "update", table_name: "polls", label: "¿Aprueba?" })).toBe(
      "El sistema modificó la votación «¿Aprueba?»",
    );
  });
});

describe("filtros", () => {
  it("limpia el término de búsqueda", () => {
    expect(searchTerm("a,b(c)%d*")).toBe("a b c d");
    expect(searchTerm("x".repeat(100))).toHaveLength(60);
  });
  it("reconoce las tablas auditadas", () => {
    expect(isAuditTable("units")).toBe(true);
    expect(isAuditTable("audit_log")).toBe(false);
  });
});
