import { test, expect, abrir } from "../support/fixtures";
import type { Locator, Page } from "@playwright/test";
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
// next/image solo acepta los dominios de next.config.ts: con otro la página truena.
const IMAGEN = [{ file_name: "qa.jpg", file_url: "https://f001.backblazeb2.com/file/qa/qa.jpg" }];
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

/** Elige `valor` en el select (react-select) del campo `etiqueta` de `modal`. */
async function elegir(page: Page, modal: Locator, etiqueta: string, valor: string) {
  const campo = modal.locator("div").filter({ has: page.getByText(etiqueta, { exact: true }) }).last();
  await campo.getByRole("combobox").fill(valor);
  await page.keyboard.press("Enter");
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

  // TF-059
  test("agregar un vehículo conserva los que ya tenía el pase", { tag: "@bug-1706" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    // Lecturas con typo en el nombre: el candado las bloquearía.
    back.simular("pase_de_acceso_use_api.py:catalago_vehiculo", { success: true, response: { data: [] } });
    back.simular("pase_de_acceso_use_api.py:catalago_estados", { success: true, response: { data: [] } });
    await abrirCompletarPase(page, back);

    await page.getByRole("dialog", { name: "Completar Pase" }).getByRole("button", { name: "Agregar" }).first().click();
    const vehiculo = page.getByRole("dialog", { name: "Nuevo Vehiculo" });
    await elegir(page, vehiculo, "* Tipo de vehículo", "Autobús");
    await elegir(page, vehiculo, "Marca", "AYATS");
    await elegir(page, vehiculo, "Modelo", "Bravo");
    await elegir(page, vehiculo, "Color", "Blanco");
    await vehiculo.getByLabel("Placas").fill("QA-456");
    await vehiculo.getByRole("button", { name: "Agregar", exact: true }).click();
    await page.getByRole("button", { name: "Actualizar pase" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(ACTUALIZAR);
    // update_pass reemplaza el grupo completo: si solo va el nuevo, se borra QA-123.
    expect(body.access_pass.grupo_vehiculos.map((v: any) => v.placas).sort()).toEqual(["QA-123", "QA-456"]);
  });

  // TF-060
  test("si el back rechaza la actualización muestra su mensaje", { tag: "@bug-1707" }, async ({ page, back }) => {
    const mensaje = "El telefono debe contener exactamente 10 digitos, sin letras ni simbolos.";
    // Así contesta el runner cuando el script lanza LKFException.
    back.simular(ACTUALIZAR, { success: false, response: {}, error: { exception: { msg: [mensaje] } } });
    await abrirCompletarPase(page, back);

    await page.getByPlaceholder("Nombre completo").fill("Visitante QA Corregido");
    await page.getByRole("button", { name: "Actualizar pase" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy el hook lee response.data.status_code de una respuesta vacía y el aviso
    // muestra el error de JavaScript en lugar del mensaje del back.
    await expect(page.getByText(mensaje)).toBeVisible();
  });
});
