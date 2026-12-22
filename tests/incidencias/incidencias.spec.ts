import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * incidencias: /dashboard/incidencias?tab=incidencia. La lista, el catálogo de
 * tipos y las áreas salen de respuestas guardadas: incidencia INC-QA-1 con dos
 * seguimientos (guardados en orden inverso a su fecha). La caseta es "Caseta
 * QA" de "Planta QA" (booth-storage). Los filtros (incidencias y fallas) se
 * simulan porque el candado los bloquea por nombre. Todas las escrituras se
 * simulan. incidencias_sdk.py no convierte los errores de Sanic en 400: el
 * runner responde success:true con { error } en lugar de data.
 */
const RUTA = "incidencias";
const UBICACION = "Planta QA";
const CASETA = "Caseta QA";
const CREAR = "incidencias_sdk.py:nueva_incidencia";
const LISTA = "incidencias_sdk.py:get_incidences";
const CREADA = { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000d2" } } } };
/** Así llega un error de Sanic (p. ej. LinkaForm sin responder) por incidencias_sdk.py. */
const ERROR_SANIC = { success: true, response: { error: "Linkaform no respondio a tiempo" } };

/** Simula las lecturas, fija la caseta y abre la ruta (con o sin ?action). */
async function abrirIncidencias(page: Page, back: Back, ruta = `${RUTA}?tab=incidencia`, cambios: Record<string, (data: any) => void> = {}) {
  back.simularDesde(RUTA, [
    "incidencias_sdk__get_incidences",
    "incidencias_sdk__get_incidence_permissions",
    "incidencias_sdk__catalogo_incidencias_plano",
    "pase_de_acceso__catalogos_pase_area",
    "filters__incidencias",
    "filters__fallas",
    "fallas__get_search_fields",
  ], cambios);
  await page.addInitScript(
    ({ area, location }) => {
      localStorage.setItem("booth-storage", JSON.stringify({ state: { area, location, extra_locations: [] }, version: 0 }));
      localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: [location] }, version: 0 }));
    },
    { area: CASETA, location: UBICACION },
  );
  await abrir(page, ruta);
}

/** Abre Nueva incidencia y elige el tipo, el área y la descripción. */
async function llenarAlta(page: Page, back: Back, tipo: string, cambios: Record<string, (data: any) => void> = {}) {
  await abrirIncidencias(page, back, `${RUTA}?tab=incidencia&action=nueva_incidencia`, cambios);
  const modal = page.getByRole("dialog", { name: "Nueva incidencia" });
  await modal.getByPlaceholder("Busca el tipo de incidencia").click();
  await modal.getByRole("button", { name: new RegExp(`^${tipo}`) }).first().click();
  await modal.getByRole("combobox").filter({ hasText: /Selecciona el .rea/ }).click();
  await page.getByRole("option", { name: CASETA, exact: true }).click();
  await modal.getByPlaceholder("Describe qué ocurrió, cómo lo detectaste y el estado actual.").fill("Persona rondando la caseta QA");
  return modal;
}

test.describe("incidencias", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-138
  test("crear incidencia manda el tipo, el área, la gravedad y la descripción", async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("button", { name: "Leve", exact: true }).click();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_incidence).toMatchObject({
      ubicacion_incidencia: UBICACION,
      area_incidencia: CASETA,
      incidencia: "Persona sospechosa",
      categoria: "Seguridad",
      sub_categoria: "Intrusión",
      prioridad_incidencia: "Leve",
      comentario_incidencia: "Persona rondando la caseta QA",
    });
  });

  // TF-139
  test("si sanic falla al crear no avisa que se creó", { tag: "@bug-1757" }, async ({ page, back }) => {
    back.simular(CREAR, ERROR_SANIC);
    const modal = await llenarAlta(page, back, "Persona sospechosa");
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Se revisa en cuanto sale el aviso (los avisos se borran solos a los segundos).
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy solo revisa success y data.status_code: con { error } dice que se creó y cierra.
    expect(await page.getByText("Incidencia creada correctamente.").count()).toBe(0);
  });

  // TF-140
  test("borrar un seguimiento en el modal borra el que se eligió", { tag: "@bug-1758" }, async ({ page, back }) => {
    await abrirIncidencias(page, back);

    await page.getByRole("button", { name: "Editar" }).first().click();
    const modal = page.getByRole("dialog", { name: "Editar INC-QA-1" });
    await modal.getByRole("tab", { name: /Seguimiento/ }).click();
    // La tabla va por fecha: primero el de la mañana (guardado en segundo lugar).
    const fila = modal.getByRole("row").filter({ hasText: "Revisión QA de la mañana" });
    await fila.getByTitle("Borrar").click();

    // Hoy borra por el índice de la lista sin ordenar: se va el de la tarde.
    await expect(modal.getByText("Revisión QA de la mañana")).toHaveCount(0);
    await expect(modal.getByText("Revisión QA de la tarde")).toBeVisible();
  });

  // TF-141
  test("el total de depósitos suma las cantidades", { tag: "@bug-1759" }, async ({ page, back }) => {
    const modal = await llenarAlta(page, back, "Depósitos y retiros de valores");

    for (const [origen, cantidad] of [["Caja QA 1", "100"], ["Caja QA 2", "200"]]) {
      // El "Agregar" de depósitos es un div (los de personas y acciones son botones).
      await modal.locator("div.cursor-pointer").filter({ hasText: /^Agregar\s*$/ }).click();
      const deposito = page.getByRole("dialog", { name: "Depositos" });
      await deposito.getByRole("combobox").click();
      await page.getByRole("option", { name: "Efectivo", exact: true }).click();
      await deposito.getByPlaceholder("Origen...").fill(origen);
      await deposito.getByPlaceholder("Cantidad...").fill(cantidad);
      await deposito.getByRole("button", { name: "Agregar", exact: true }).click();
      await expect(deposito).toBeHidden();
    }

    // Hoy la cantidad es texto y se concatena: "0100200" → $100,200.00.
    await expect(modal.getByText("$300.00")).toBeVisible();
  });

  // TF-142
  test("si la lista no carga avisa el error", { tag: "@bug-1760" }, async ({ page, back }) => {
    await abrirIncidencias(page, back);
    // Después de cargar las guardadas: la lista responde con el error de Sanic.
    back.simular(LISTA, ERROR_SANIC);
    await page.reload();

    // Hoy la lista queda vacía ("No hay registros disponibles") sin ningún aviso.
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 45_000 });
    await expect(page.locator("[data-sonner-toast]").first()).toContainText(/no respondi/);
  });

  // TF-220
  test("persona extraviada manda si la información coincide con los videos", { tag: "@bug-1893" }, async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back, "Persona extraviada", {
      incidencias_sdk__catalogo_incidencias_plano: (data) => {
        data.push({ incidente: "Persona extraviada", categoria: "Seguridad", sub_categoria: "Personas" });
      },
    });
    await modal.getByRole("button", { name: "Leve", exact: true }).click();
    const videos = modal.locator("div").filter({ has: page.getByText("La información coincide con los videos?") }).last();
    await videos.getByRole("button", { name: "Sí", exact: true }).click();
    await modal.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy la línea que la manda está comentada: el back la guarda si llega, pero nunca llega.
    expect(back.llamadas(CREAR)[0].data_incidence).toMatchObject({ incidencia: "Persona extraviada", info_coincide_con_videos: "sí" });
  });

  // TF-221
  test("si el back rechaza eliminar la incidencia no dice que se eliminó", { tag: "@bug-1894" }, async ({ page, back }) => {
    // check_status_code del back regresa el código como texto cuando LinkaForm no borra.
    back.simular("incidencias_sdk.py:delete_incidence", { success: true, response: { data: { status_code: "400" } } });
    await abrirIncidencias(page, back);

    await page.getByRole("button", { name: "Eliminar" }).first().click({ timeout: 45_000 });
    await page.getByRole("dialog", { name: "Eliminar incidencia" }).getByRole("button", { name: "Eliminar", exact: true }).click();

    await expect.poll(() => back.llamadas("incidencias_sdk.py:delete_incidence").length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas("incidencias_sdk.py:delete_incidence")[0]).toMatchObject({ folio: ["INC-QA-1"] });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el hook compara status_code === 400 (número): con "400" lo da por eliminado.
    expect(await page.getByText("Incidencia eliminada correctamente.").count()).toBe(0);
  });
});
