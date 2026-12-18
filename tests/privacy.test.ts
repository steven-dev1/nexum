import { describe, expect, it } from "vitest";
import { POLICY_SECTIONS, PRIVACY_VERSION, needsConsent } from "../src/lib/privacy";

describe("privacidad", () => {
  it("pide aceptar si nunca aceptó o si aceptó otra versión", () => {
    expect(needsConsent(null)).toBe(true);
    expect(needsConsent(undefined)).toBe(true);
    expect(needsConsent("1999-01")).toBe(true);
    expect(needsConsent(PRIVACY_VERSION)).toBe(false);
  });

  it("la política tiene secciones numeradas y con contenido", () => {
    expect(POLICY_SECTIONS.length).toBeGreaterThanOrEqual(8);
    POLICY_SECTIONS.forEach((s, i) => {
      expect(s.title.startsWith(`${i + 1}.`)).toBe(true);
      expect((s.paragraphs?.length ?? 0) + (s.items?.length ?? 0)).toBeGreaterThan(0);
    });
  });
});
