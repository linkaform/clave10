import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";

/**
 * bitacoras · vehículos: la pestaña Vehículos de Entradas & Salidas. Usa las
 * respuestas guardadas de la bitácora, con un vehículo agregado al primer
 * visitante (el segundo no trae vehículo y no debe salir en esta pestaña).
 * Todas las escrituras se simulan.
 */
const LISTA = "script_turnos.py:list_bitacora2";
const UNO = "Visitante QA Uno";
const DOS = "Visitante QA Dos";
// Como lo regresa format_vehiculos del back.
const VEHICULO = {
  tipo: "Autobús",
  marca_vehiculo: "AYATS",
  modelo_vehiculo: "Bravo",
  placas: "QA-123",
  color: "Blanco",
  nombre_estado: "Nuevo León",
  foto_vehiculo: [],
};

/** Tarjeta de la vista de fotos: el div más chico con el nombre y su casilla. */
function tarjeta(page: Page, nombre: string) {
  return page
    .locator("div")
    .filter({ has: page.getByText(nombre, { exact: true }) })
    .filter({ has: page.getByRole("checkbox") })
    .last();
}

test.describe("bitacoras · vehículos", () => {
  test.beforeEach(async ({ page, back }) => {
    back.simularDesde(
      "bitacoras",
      ["script_turnos__list_bitacora2", "get_stats__get_stats", "filters__in_and_out"],
      {
        script_turnos__list_bitacora2: (data) => {
          // Con desglose el back regresa una fila por vehículo con su item_index.
          Object.assign(data.records[0], { vehiculos: [VEHICULO], item_index: 0 });
        },
      },
    );
    await abrir(page, "bitacoras");
    await expect(page.getByText(UNO, { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("tab", { name: "Vehículos" }).click();
  });

  // TF-047
  test("la pestaña Vehículos pide una fila por vehículo y solo muestra visitas con vehículo", async ({ page, back }) => {
    await expect.poll(() => back.llamadas(LISTA).some((body) => body.desglose === "vehiculos"), { timeout: 5_000 }).toBe(true);
    await expect(tarjeta(page, UNO)).toBeVisible();
    await expect(page.getByText(DOS, { exact: true })).toBeHidden();
  });

  // TF-048 · bug 2610-1483 corregido
  test("la columna Tipo muestra el tipo de vehículo", async ({ page }) => {
    // Vista de tabla: el botón con el ícono de hoja (no tiene nombre).
    await page.locator("button:has(svg.lucide-sheet)").click();

    const fila = page.getByRole("row").filter({ hasText: "QA-123" });
    await expect(fila).toBeVisible();
    // El tipo solo aparece en la columna Tipo; hoy esa columna pinta el modelo.
    await expect(fila).toContainText(VEHICULO.tipo);
  });

  // TF-049 · bug 2610-1483 corregido
  test("registrar salida desde Vehículos manda el id del registro", async ({ page, back }) => {
    const DO_OUT = "script_turnos.py:do_out";
    back.simular(DO_OUT, { success: true, response: { data: { status_code: 202, json: {} } } });

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Registrar salida").click();
    await page.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(DO_OUT).length, { timeout: 5_000 }).toBe(1);
    const [body] = back.llamadas(DO_OUT);
    // La fila del vehículo se arma con el id "<registro>-v-<n>", que no existe en el back.
    expect(body.record_id).toBe("000000000000000000000001");
  });

  // TF-050
  test("imprimir pase desde Vehículos pide el PDF del pase", async ({ page, back }) => {
    const PDF = "pase_de_acceso_use_api.py:get_pdf";
    // Sin download_url: el front avisa y no abre la impresión.
    back.simular(PDF, { success: true, response: { data: { status_code: 200, json: {} } } });

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Imprimir pase").click();

    await expect.poll(() => back.llamadas(PDF).length, { timeout: 5_000 }).toBe(1);
    const [body] = back.llamadas(PDF);
    expect(body.qr_code).toBe("0000000000000000000000a1");
  });

  // TF-160
  test("recargar después de elegir la pestaña Vehículos sigue en Vehículos", { tag: "@bug-1779" }, async ({ page }) => {
    await expect(tarjeta(page, UNO)).toBeVisible();
    await page.reload();

    // El clic en la pestaña no queda en la URL (?tab=vehiculos).
    await expect(page.getByRole("tab", { name: "Vehículos" })).toHaveAttribute("aria-selected", "true", { timeout: 20_000 });
    await expect(page.getByText(DOS, { exact: true })).toBeHidden();
  });

  // TF-161 · bug 2610-1483 corregido
  test("regresar gafete desde Vehículos manda el id del registro", async ({ page, back }) => {
    const GAFETE = "script_turnos.py:assing_gafete";
    back.simular(GAFETE, { success: true, response: { data: { status_code: 202, json: {} } } });

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Regresar gafete").click();
    await page.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(GAFETE).length, { timeout: 5_000 }).toBe(1);
    const [body] = back.llamadas(GAFETE);
    // La fila del vehículo se arma con el id "<registro>-v-<n>", que no existe en el back.
    expect(body.id_bitacora).toBe("000000000000000000000001");
  });

  // TF-251
  test("dar salida a los seleccionados saca la visita de ese vehículo", async ({ page, back }) => {
    const DO_OUT = "script_turnos.py:do_out";
    back.simular(DO_OUT, { success: true, response: { data: { status_code: 202, json: {} } } });

    await tarjeta(page, UNO).getByRole("checkbox").click();
    await page.getByRole("button", { name: "Dar salida" }).click();
    await page.getByRole("button", { name: "Confirmar Salida" }).click();

    await expect.poll(() => back.llamadas(DO_OUT).length, { timeout: 10_000 }).toBe(1);
    // El id real del registro, no el armado por fila (<registro>-v-<n> / -e-<n>).
    expect(back.llamadas(DO_OUT)[0].record_id).toBe("000000000000000000000001");
  });
});
