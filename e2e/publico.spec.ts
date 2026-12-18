import { expect, test } from "@playwright/test";

test.describe("páginas públicas (sin cuenta)", () => {
  test("el login se muestra con sus campos", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Bienvenido" })).toBeVisible();
    await expect(page.getByLabel("Correo")).toBeVisible();
    await expect(page.getByLabel("Contraseña")).toBeVisible();
    await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
  });

  test("la política de privacidad es pública", async ({ page }) => {
    const res = await page.goto("/privacidad");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: /tratamiento de datos personales/i })).toBeVisible();
    expect(page.url()).toContain("/privacidad");
  });

  test("la página sin conexión se muestra", async ({ page }) => {
    const res = await page.goto("/offline");
    expect(res?.status()).toBe(200);
    await expect(page.getByText(/sin conexión/i).first()).toBeVisible();
  });

  for (const path of ["/", "/paqueteria", "/reservas", "/asambleas", "/pqrs", "/admin", "/admin/pqrs", "/mis-datos"]) {
    test(`${path} sin sesión redirige al login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
      await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
    });
  }

  test("un correo o clave vacíos no dejan ingresar", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Ingresar" }).click();
    // La validación del navegador detiene el envío: seguimos en el login.
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByLabel("Correo")).toBeFocused();
  });
});

test.describe("API pública", () => {
  test("/api/health responde con el estado (200 o 503)", async ({ request }) => {
    const res = await request.get("/api/health");
    expect([200, 503]).toContain(res.status());
    const body = await res.json();
    expect(typeof body.ok).toBe("boolean");
    expect(res.headers()["cache-control"]).toContain("no-store");
  });

  test("el cron de recordatorios exige el secreto", async ({ request }) => {
    expect((await request.get("/api/push/reminders")).status()).toBe(401);
    expect((await request.get("/api/push/reminders", { headers: { authorization: "Bearer incorrecto" } })).status()).toBe(401);
  });

  test("las descargas privadas exigen sesión", async ({ request }) => {
    const res = await request.get("/api/mis-datos", { maxRedirects: 0 });
    expect([302, 303, 307, 308, 401]).toContain(res.status());
    const acta = await request.get("/api/asambleas/00000000-0000-0000-0000-000000000000/acta", { maxRedirects: 0 });
    expect([302, 303, 307, 308, 401, 403, 404]).toContain(acta.status());
  });
});
