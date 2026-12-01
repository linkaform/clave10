import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * accesos · completar pase: el modal "Completar Pase" de Nuevo Acceso, que
 * aparece con un pase en proceso. El turno y el pase salen de las respuestas
 * guardadas de tests/accesos (pase de "Visitante QA Pase" con el vehículo
 * QA-123), aquí en proceso, con correo, foto e identificación. La
 * actualización del pase (update_pass) se simula.
 */
const ACTUALIZAR = "pase_de_acceso_use_api.py:update_pass";
const QR = "0000000000000000000000c1";
const VISITANTE = "Visitante QA Pase";
const PASE = "script_turnos__search_access_pass";
const IMAGEN = [{ file_name: "qa.jpg", file_url: "https://ejemplo.com/qa.jpg" }];
const OK = { success: true, response: { data: { status_code: 202, json: {} } } };

/** Abre Nuevo Acceso, escanea el pase en proceso y abre Completar Pase. */
async function abrirCompletarPase(page: Page, back: Back) {
  back.simularDesde("accesos", ["script_turnos__load_shift", "get_stats__get_stats", PASE], {
    [PASE]: (data) =>
      Object.assign(data, { estatus: "proceso", email: "visitante.qa@ejemplo.com", foto: IMAGEN, identificacion: IMAGEN }),
  });
  await abrir(page, "accesos");
  // Mientras llegan las lecturas reales la página se queda en el spinner.
  const escanear = page.getByPlaceholder("Escanear Pase");
  await expect(escanear).toBeVisible({ timeout: 45_000 });
  await escanear.fill(QR);
  await expect(page.getByText(VISITANTE).first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Completar Pase" }).click();
}

test.describe("accesos · completar pase", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-058
  test("actualizar pase manda el nombre y el correo corregidos", async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await abrirCompletarPase(page, back);

    await page.getByPlaceholder("Nombre completo").fill("Visitante QA Corregido");
    await page.getByPlaceholder("correo@ejemplo.com").fill("corregido.qa@ejemplo.com");
    await page.getByRole("button", { name: "Actualizar pase" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(ACTUALIZAR);
    expect(body.folio).toBe(QR);
    expect(body.access_pass).toMatchObject({ nombre: "Visitante QA Corregido", email: "corregido.qa@ejemplo.com" });
  });
});
