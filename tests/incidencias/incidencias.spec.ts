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
const CAMPOS = "incidencias_sdk.py:get_search_fields";
const CREADA = { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000d2" } } } };
/** Así llega un error de Sanic (p. ej. LinkaForm sin responder) por incidencias_sdk.py. */
const ERROR_SANIC = { success: true, response: { error: "Linkaform no respondio a tiempo" } };
/** Campos del buscador como los arma Sanic (incidencias_search_fields). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "tipo_incidencia", label: "Incidente", type: "text" },
      { key: "categoria", label: "Categoría", type: "text" },
      { key: "estatus_incidencia", label: "Estatus", type: "enum", options: [{ value: "abierto", label: "Abierto" }, { value: "cerrado", label: "Cerrado" }] },
      { key: "prioridad_incidencia", label: "Gravedad", type: "enum", options: [{ value: "leve", label: "Leve" }, { value: "moderada", label: "Moderada" }, { value: "critica", label: "Crítica" }] },
      { key: "reportado_por", label: "Reportado por", type: "text" },
      { key: "area", label: "Lugar del incidente", type: "text" },
      { key: "comentario_incidencia", label: "Descripción", type: "text" },
    ],
  },
};

/** Panel de filtros como lo arma filters.py (get_filters_incidencias), con opciones de prueba. */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "estatus_incidencia", label: "Estatus", type: "multiple", options: [{ label: "Abierto", value: "abierto" }, { label: "Cerrado", value: "cerrado" }] },
  { defaultDisplayOpen: true, key: "prioridad_incidencia", label: "Gravedad", type: "multiple", options: [{ label: "Leve", value: "leve" }, { label: "Moderada", value: "moderada" }, { label: "Crítica", value: "critica" }] },
  { defaultDisplayOpen: true, key: "tipo_incidencia", label: "Incidente", type: "multiselect", options: [{ label: "Persona sospechosa", value: "Persona sospechosa" }, { label: "Robo", value: "Robo" }] },
  { defaultDisplayOpen: false, key: "area", label: "Lugar del incidente", type: "multiselect", options: [{ label: CASETA, value: CASETA }] },
];
const conPanel = { filters__incidencias: (data: any[]) => data.push(...FILTROS_PANEL) };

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

/** Abre el detalle de INC-QA-1: el botón Ver solo está en la vista de tabla. */
async function verIncidencia(page: Page) {
  await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
  await page.locator("[data-ver-incidencia]").first().click({ timeout: 10_000 });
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

  // TF-277
  test("abiertas, cerradas y todos piden las incidencias con su estatus", async ({ page, back }) => {
    test.setTimeout(150_000);
    await abrirIncidencias(page, back, `${RUTA}?tab=incidencia&status=abierto`);
    await expect.poll(() => back.llamadas(LISTA).some((b) => b.estatus === "abierto"), { timeout: 45_000 }).toBe(true);

    await abrir(page, `${RUTA}?tab=incidencia&status=cerrado`);
    await expect.poll(() => back.llamadas(LISTA).some((b) => b.estatus === "cerrado"), { timeout: 45_000 }).toBe(true);

    const antes = back.llamadas(LISTA).length;
    await abrir(page, `${RUTA}?tab=incidencia`);
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(antes);
    expect(back.llamadas(LISTA).at(-1).estatus).toBe("");
  });

  // TF-278
  test("cerrar incidencia la manda con estatus cerrado", async ({ page, back }) => {
    const EDITAR = "incidencias_sdk.py:update_incidence";
    back.simular(EDITAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Cerrar incidencia" }).click();
    await page.getByRole("dialog", { name: "Cerrar incidencia" }).getByRole("button", { name: "Cerrar incidencia" }).click();

    await expect.poll(() => back.llamadas(EDITAR).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(EDITAR)[0];
    expect(body.folio).toBe("INC-QA-1");
    expect(body.data_incidence_update.estatus).toBe("cerrado");
  });

  // TF-279
  test("cancelar al cerrar la incidencia no manda nada", async ({ page, back }) => {
    const EDITAR = "incidencias_sdk.py:update_incidence";
    back.simular(EDITAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    await page.getByRole("button", { name: "Cerrar incidencia" }).click();
    const confirmacion = page.getByRole("dialog", { name: "Cerrar incidencia" });
    await confirmacion.getByRole("button", { name: "Cancelar" }).click();

    await expect(confirmacion).toBeHidden({ timeout: 10_000 });
    await page.waitForTimeout(1_000);
    expect(back.llamadas(EDITAR)).toHaveLength(0);
  });

  // TF-280
  test("imprimir comprobante descarga el pdf de la incidencia", async ({ page, back }) => {
    const PDF = "https://f001.backblazeb2.com/file/qa/incidencia-qa.pdf";
    back.simular("incidencias.py:get_pdf_incidencia", { success: true, response: { data: { status_code: 200, json: { download_url: PDF } } } });
    await page.route(PDF, (route) =>
      route.fulfill({ contentType: "application/pdf", headers: { "Access-Control-Allow-Origin": "*" }, body: "%PDF-1.4 QA" }),
    );
    await abrirIncidencias(page, back);

    await verIncidencia(page);
    const descarga = page.waitForEvent("download");
    // También hay uno en la fila de la tabla: se usa el del detalle.
    await page.getByRole("dialog", { name: /Incidencia INC-QA-1/ }).getByRole("button", { name: "Imprimir comprobante" }).click();

    await expect.poll(() => back.llamadas("incidencias.py:get_pdf_incidencia").length, { timeout: 10_000 }).toBe(1);
    expect((await descarga).suggestedFilename()).toBe("Seguimiento_de_Incidente-INC-QA-1.pdf");
    await expect(page.getByText("¡PDF descargado correctamente!")).toBeVisible({ timeout: 10_000 });
  });

  // TF-304
  test("siguiente página pide las incidencias que siguen", async ({ page, back }) => {
    await abrirIncidencias(page, back, undefined, {
      incidencias_sdk__get_incidences: (data) => Object.assign(data, { total_records: 30, total_pages: 2, actual_page: 1 }),
    });

    await page.getByRole("button", { name: "Siguiente", exact: true }).click({ timeout: 45_000 });

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.skip, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(LISTA).at(-1)).toMatchObject({ limit: 25 });
  });

  // TF-305
  test("el buscador aplica lo escrito como filtro de folio", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirIncidencias(page, back);
    await page.getByPlaceholder("Buscar por folio, incidente, lugar...").fill("INC-QA", { timeout: 45_000 });
    // La primera sugerencia es Folio; Enter aplica la activa.
    await expect(page.locator("span").filter({ hasText: /^Buscar INC-QA en\s*Folio$/ })).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Enter");

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "folio", values: ["INC-QA"], exact: false });
  });

  // TF-306
  test("las sugerencias del buscador muestran cuántas incidencias darían", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("incidencias_sdk.py:get_search_counts", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "folio" ? 7 : 0)) },
    }));
    await abrirIncidencias(page, back);
    await page.getByPlaceholder("Buscar por folio, incidente, lugar...").fill("INC-QA", { timeout: 45_000 });

    const sugerencia = (campo: string) =>
      page.locator("div.cursor-pointer").filter({ has: page.locator("span").filter({ hasText: new RegExp(`^Buscar INC-QA en\\s*${campo}$`) }) });
    await expect(sugerencia("Folio")).toContainText("7 registros", { timeout: 10_000 });
    await expect(sugerencia("Incidente")).toContainText("Sin resultados");
  });

  // TF-307
  test("el filtro Gravedad Crítica pide solo las críticas", async ({ page, back }) => {
    await abrirIncidencias(page, back, undefined, conPanel);
    await page.locator("aside").getByRole("button", { name: "Crítica", exact: true }).click({ timeout: 45_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "prioridad_incidencia", values: ["critica"], exact: true });
  });

  // TF-308
  test("el filtro Incidente pide solo ese tipo de incidente", async ({ page, back }) => {
    await abrirIncidencias(page, back, undefined, conPanel);
    // react-select: el input tapa el placeholder, el clic va al control.
    await page.locator("aside div[class*='-control']").filter({ hasText: "Buscar incidente..." }).click({ timeout: 45_000 });
    await page.getByRole("option", { name: "Persona sospechosa", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "tipo_incidencia", values: ["Persona sospechosa"], exact: true });
  });
});
