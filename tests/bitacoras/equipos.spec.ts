import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";

/**
 * bitacoras · equipos: la pestaña Equipos de Entradas & Salidas. Usa las
 * respuestas guardadas de la bitácora, con un equipo agregado al primer
 * visitante (el segundo no trae equipo y no debe salir en esta pestaña).
 * Todas las escrituras se simulan.
 */
const LISTA = "script_turnos.py:list_bitacora2";
const UNO = "Visitante QA Uno";
const DOS = "Visitante QA Dos";
// Como lo regresa format_equipos del back.
const EQUIPO = {
  tipo_equipo: "Computo",
  nombre_articulo: "Laptop QA",
  marca_articulo: "Dell",
  modelo_articulo: "Latitude",
  numero_serie: "SERIE-QA-1",
  color_articulo: "Negro",
  foto_equipo: [],
};

/** Tarjeta de la vista de fotos: el div más chico con el nombre y su casilla. */
function tarjeta(page: Page, nombre: string) {
  return page
    .locator("div")
    .filter({ has: page.getByText(nombre, { exact: true }) })
    .filter({ has: page.getByRole("checkbox") })
    .last();
}

test.describe("bitacoras · equipos", () => {
  test.beforeEach(async ({ page, back }) => {
    back.simularDesde(
      "bitacoras",
      ["script_turnos__list_bitacora2", "get_stats__get_stats", "filters__in_and_out"],
      {
        script_turnos__list_bitacora2: (data) => {
          // Con desglose el back regresa una fila por equipo con su item_index.
          Object.assign(data.records[0], { equipos: [EQUIPO], item_index: 0 });
        },
      },
    );
    await abrir(page, "bitacoras");
    await expect(page.getByText(UNO, { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("tab", { name: "Equipos" }).click();
  });

  // TF-051
  test("la pestaña Equipos pide una fila por equipo y solo muestra visitas con equipo", async ({ page, back }) => {
    await expect.poll(() => back.llamadas(LISTA).some((body) => body.desglose === "equipos"), { timeout: 5_000 }).toBe(true);
    await expect(tarjeta(page, UNO)).toBeVisible();
    await expect(page.getByText(DOS, { exact: true })).toBeHidden();
  });

  // TF-052
  test("la tabla muestra los datos del equipo", async ({ page }) => {
    // Vista de tabla: el botón con el ícono de hoja (no tiene nombre).
    await page.locator("button:has(svg.lucide-sheet)").click();

    const fila = page.getByRole("row").filter({ hasText: EQUIPO.numero_serie });
    await expect(fila).toBeVisible();
    for (const dato of [EQUIPO.tipo_equipo, EQUIPO.nombre_articulo, EQUIPO.marca_articulo, EQUIPO.modelo_articulo, EQUIPO.color_articulo]) {
      await expect(fila).toContainText(dato);
    }
  });

  // TF-053 · bug 2610-1483 corregido
  test("registrar salida desde Equipos manda el id del registro", async ({ page, back }) => {
    const DO_OUT = "script_turnos.py:do_out";
    back.simular(DO_OUT, { success: true, response: { data: { status_code: 202, json: {} } } });

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Registrar salida").click();
    await page.getByRole("button", { name: "Confirmar" }).click();

    await expect.poll(() => back.llamadas(DO_OUT).length, { timeout: 5_000 }).toBe(1);
    const [body] = back.llamadas(DO_OUT);
    // La fila del equipo se arma con el id "<registro>-e-<n>", que no existe en el back.
    expect(body.record_id).toBe("000000000000000000000001");
  });

  // TF-054
  test("imprimir pase desde Equipos pide el PDF del pase", async ({ page, back }) => {
    const PDF = "pase_de_acceso_use_api.py:get_pdf";
    // Sin download_url: el front avisa y no abre la impresión.
    back.simular(PDF, { success: true, response: { data: { status_code: 200, json: {} } } });

    await tarjeta(page, UNO).hover();
    await tarjeta(page, UNO).getByTitle("Imprimir pase").click();

    await expect.poll(() => back.llamadas(PDF).length, { timeout: 5_000 }).toBe(1);
    const [body] = back.llamadas(PDF);
    expect(body.qr_code).toBe("0000000000000000000000a1");
  });

  // TF-252
  test("dar salida a los seleccionados saca la visita de ese equipo", async ({ page, back }) => {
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
