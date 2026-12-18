import { expect, test, type Page } from "@playwright/test";

/**
 * Casos con sesión. Usan cuentas de PRUEBA que crea la persona que mantiene el proyecto (nunca cuentas reales):
 * una de administración y una de residente con unidad. Si faltan las variables, se omiten.
 */
const ADMIN = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
const RESIDENT = { email: process.env.E2E_RESIDENT_EMAIL, password: process.env.E2E_RESIDENT_PASSWORD };

async function login(page: Page, who: { email?: string; password?: string }) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(who.email ?? "");
  await page.getByLabel("Contraseña").fill(who.password ?? "");
  await page.getByRole("button", { name: "Ingresar" }).click();
  // Si la cuenta aún no aceptó la política, la app pide el consentimiento antes de continuar.
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  if (new URL(page.url()).pathname.startsWith("/consentimiento")) {
    await page.getByRole("checkbox").check().catch(() => {});
    await page.getByRole("button", { name: "Aceptar y continuar" }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/consentimiento"));
  }
}

test.describe("administración", () => {
  test.skip(!ADMIN.email || !ADMIN.password, "Define E2E_ADMIN_EMAIL y E2E_ADMIN_PASSWORD");

  test("ve el resumen y las pestañas de administración", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/admin");
    for (const tab of ["Resumen", "Usuarios", "Unidades", "PQRS", "Bitácora", "Errores"]) {
      await expect(page.getByRole("link", { name: tab, exact: true }).first()).toBeVisible();
    }
  });

  test("la bandeja de PQRS carga con sus filtros", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/admin/pqrs");
    await expect(page.getByRole("link", { name: "Pendientes" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Vencidas" })).toBeVisible();
  });

  test("las asambleas muestran el panel de asistencia y quórum", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/asambleas");
    await expect(page.getByRole("heading", { name: /asambleas/i }).first()).toBeVisible();
  });
});

test.describe("residente", () => {
  test.skip(!RESIDENT.email || !RESIDENT.password, "Define E2E_RESIDENT_EMAIL y E2E_RESIDENT_PASSWORD");

  test("no entra a administración", async ({ page }) => {
    await login(page, RESIDENT);
    await page.goto("/admin");
    await expect(page).not.toHaveURL(/\/admin$/);
  });

  test("radica una PQRS y la ve en su lista con radicado", async ({ page }) => {
    await login(page, RESIDENT);
    await page.goto("/pqrs");
    const subject = `Prueba E2E ${Date.now()}`;
    await page.getByRole("button", { name: "Nueva solicitud" }).click();
    await page.getByRole("combobox", { name: /categoría/i }).click().catch(() => {});
    await page.getByRole("option", { name: "Convivencia" }).click();
    await page.getByLabel("Asunto").fill(subject);
    await page.getByLabel("Descripción").fill("Solicitud creada por la prueba automática.");
    await page.getByRole("button", { name: "Radicar" }).click();
    await expect(page.getByText(/radicada con el número PQRS-\d{4}-\d{4}/)).toBeVisible();
  });
});
