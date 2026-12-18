import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas de extremo a extremo. Corren contra la app compilada (`npm run build` antes), en el puerto 3100.
 *   npm run e2e                      → casos públicos (no necesitan cuentas)
 *   E2E_ADMIN_EMAIL=… E2E_ADMIN_PASSWORD=… E2E_RESIDENT_EMAIL=… E2E_RESIDENT_PASSWORD=… npm run e2e
 *                                    → además, los casos con sesión (cuentas de PRUEBA, nunca reales)
 * En Windows sin descargar Chromium: `E2E_CHANNEL=msedge npm run e2e` usa el Edge instalado.
 */
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: process.env.E2E_CHANNEL || undefined },
    },
    {
      name: "movil",
      use: { ...devices["Pixel 7"], channel: process.env.E2E_CHANNEL || undefined },
      testMatch: /publico\.spec\.ts/,
    },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://ci.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ci",
      CRON_SECRET: "e2e-secreto-de-prueba",
    },
  },
});
