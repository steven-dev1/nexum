import { describe, expect, it } from "vitest";
import { quorumLabel, quorumStatus } from "../src/lib/quorum";

const base = { total: 40, requiredPct: 50 };

describe("quorumStatus", () => {
  it("necesita MÁS de la mitad: 20 de 40 no alcanza, 21 sí", () => {
    expect(quorumStatus({ ...base, present: 20, byProxy: 0 }).reached).toBe(false);
    expect(quorumStatus({ ...base, present: 21, byProxy: 0 }).reached).toBe(true);
  });

  it("suma presentes y poderes", () => {
    const s = quorumStatus({ ...base, present: 15, byProxy: 6 });
    expect(s.represented).toBe(21);
    expect(s.reached).toBe(true);
    expect(s.pct).toBe(52.5);
    expect(s.missing).toBe(0);
  });

  it("calcula cuántas unidades faltan", () => {
    const s = quorumStatus({ ...base, present: 18, byProxy: 1 });
    expect(s.needed).toBe(21);
    expect(s.missing).toBe(2);
    expect(quorumLabel(s)).toBe("Faltan 2 unidades para el quórum");
    expect(quorumLabel(quorumStatus({ ...base, present: 20, byProxy: 0 }))).toBe("Falta 1 unidad para el quórum");
    expect(quorumLabel(quorumStatus({ ...base, present: 30, byProxy: 0 }))).toBe("Hay quórum");
  });

  it("respeta otros porcentajes (más del 70 %)", () => {
    expect(quorumStatus({ total: 10, requiredPct: 70, present: 7, byProxy: 0 }).reached).toBe(false);
    expect(quorumStatus({ total: 10, requiredPct: 70, present: 8, byProxy: 0 }).reached).toBe(true);
  });

  it("sin unidades nunca hay quórum", () => {
    const s = quorumStatus({ total: 0, requiredPct: 50, present: 0, byProxy: 0 });
    expect(s.reached).toBe(false);
    expect(s.pct).toBe(0);
  });
});
