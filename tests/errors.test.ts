import { describe, expect, it } from "vitest";
import { errorFields, fingerprintOf, sanitizeText } from "../src/lib/errors";

describe("sanitizeText", () => {
  it("quita correos, tokens y cadenas largas", () => {
    const out = sanitizeText(
      "falló para ana@correo.com con Bearer abc.def-123 y eyJhbGciOi.eyJzdWIiOi.firma y sb_secret_abcdef y abcdefghijklmnopqrstuvwxyz0123456789",
      500,
    );
    expect(out).not.toContain("ana@correo.com");
    expect(out).not.toContain("abc.def-123");
    expect(out).not.toContain("eyJhbGciOi");
    expect(out).not.toContain("sb_secret_abcdef");
    expect(out).not.toContain("abcdefghijklmnopqrstuvwxyz0123456789");
    expect(out).toContain("[correo]");
  });

  it("recorta y tolera valores que no son texto", () => {
    expect(sanitizeText("ab ".repeat(300), 100)).toHaveLength(100);
    expect(sanitizeText(undefined, 10)).toBe("");
    expect(sanitizeText("a\u0000b", 10)).toBe("a b");
  });
});

describe("errorFields", () => {
  it("lee mensaje, pila y digest", () => {
    const e = Object.assign(new Error("Boom 42"), { digest: "123456" });
    const f = errorFields(e);
    expect(f.message).toBe("Boom 42");
    expect(f.digest).toBe("123456");
    expect(f.stack).toContain("Boom 42");
  });

  it("acepta textos y objetos", () => {
    expect(errorFields("algo").message).toBe("algo");
    expect(errorFields({ a: 1 }).message).toBe('{"a":1}');
    expect(errorFields(null).message).toBe("null");
  });
});

describe("fingerprintOf", () => {
  const frames = (line: number) => `Error: x\n    at handler (/app/src/page.tsx:${line}:9)`;

  it("agrupa el mismo error aunque cambien números e ids", () => {
    const a = fingerprintOf("client", { message: "No existe la unidad 12", stack: frames(10), digest: null });
    const b = fingerprintOf("client", { message: "No existe la unidad 345", stack: frames(88), digest: null });
    expect(a).toBe(b);
  });

  it("separa errores distintos y orígenes distintos", () => {
    const a = fingerprintOf("client", { message: "uno", stack: frames(1), digest: null });
    const b = fingerprintOf("client", { message: "dos", stack: frames(1), digest: null });
    const c = fingerprintOf("server", { message: "uno", stack: frames(1), digest: null });
    expect(new Set([a, b, c]).size).toBe(3);
  });

  it("con digest usa el digest", () => {
    const a = fingerprintOf("server", { message: "uno", stack: null, digest: "999" });
    const b = fingerprintOf("server", { message: "otro texto", stack: null, digest: "999" });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });
});
