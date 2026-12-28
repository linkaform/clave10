import fs from "node:fs";
import path from "node:path";
import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * areas: /dashboard/areas. El listado, el detalle y los catálogos salen de
 * respuestas guardadas: área "Bodega QA" (activa, disponible) en "Planta QA",
 * que es la única ubicación del usuario y la elegida en el header. Los checks
 * traen uno de Bodega QA y otro de Recepción QA, de la misma ubicación.
 * filters_areas, catalog_direcciones y filters_sdk.py se simulan porque el
 * candado los bloquea por nombre. Todas las escrituras se simulan.
 */
const RUTA = "areas";
const UBICACION = "Planta QA";
const CREAR = "update_area_sdk.py:create_area";
const EDITAR = "update_area_sdk.py:update_full_area";
const ESTADO = "rondines_sdk.py:update_area_estado";
const DETALLE = "rondines_sdk.py:get_area_by_id";
const OK = { success: true, response: { data: { status: "ok", msg: "ok", record_id: "rec-area-qa-1" } } };
const LISTA = "rondines_sdk.py:get_catalog_areas_formatted";
const DISPONIBILIDAD = "rondines_sdk.py:update_area_disponibilidad";
const CREAR_IMPRESION = "update_area_sdk.py:create_impresion_qr";
const PDF = "rondines_sdk.py:get_area_pdf";
const CAMPOS = "rondines_sdk.py:get_search_fields_areas";
/** Campos del buscador como los arma Sanic (areas_search_fields). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "area", label: "Nombre del área", type: "text" },
      { key: "ubicacion", label: "Ubicación", type: "text" },
      { key: "tipo", label: "Tipo de área", type: "enum", options: [{ value: "Bodega", label: "Bodega" }] },
      { key: "estado", label: "Estatus", type: "enum", options: [{ value: "activa", label: "Activa" }, { value: "inactiva", label: "Inactiva" }] },
      { key: "disponibilidad", label: "Disponibilidad", type: "enum", options: [{ value: "disponible", label: "Disponible" }, { value: "ocupada", label: "Ocupada" }] },
      { key: "tipo_identificador", label: "Tag/QR", type: "enum", options: [{ value: "tag", label: "Tag" }, { value: "qr", label: "QR" }] },
    ],
  },
};
const PDF_QA = "https://f001.backblazeb2.com/file/qa/plantilla-qa.pdf";

/**
 * Simula las lecturas de la sección y deja "Planta QA" como ubicación del
 * header. `cambios` modifica las respuestas guardadas (p. ej. el panel de filtros).
 */
async function prepararAreas(page: Page, back: Back, cambios: Record<string, (data: any) => void> = {}) {
  back.simularDesde(RUTA, [
    "rondines_sdk__get_catalog_areas_formatted",
    "rondines_sdk__get_area_by_id",
    "rondines_sdk__filters_areas",
    "rondines_sdk__catalog_direcciones",
    "rondines_sdk__get_all_checks",
    "filters_sdk__areas",
    "fallas_sdk__get_fallas",
    "pase_de_acceso__catalogos_pase_location",
  ], cambios);
  await page.addInitScript((ubicacion) => {
    localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: [ubicacion] }, version: 0 }));
  }, UBICACION);
}

/** Panel de filtros como lo arma Sanic (get_filters_areas). */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "estado", label: "Estatus", type: "multiple", options: [{ label: "Activa", value: "activa" }, { label: "Inactiva", value: "inactiva" }] },
  { defaultDisplayOpen: false, key: "tipo", label: "Tipo de área", type: "multiselect", options: [{ label: "Bodega", value: "Bodega" }] },
  { defaultDisplayOpen: false, key: "disponibilidad", label: "Disponibilidad", type: "multiple", options: [{ label: "Disponible", value: "disponible" }, { label: "Ocupada", value: "ocupada" }] },
  { defaultDisplayOpen: false, key: "tipo_identificador", label: "Tipo", type: "multiple", options: [{ label: "Tag", value: "tag" }, { label: "QR", value: "qr" }] },
];
const conPanel = { filters_sdk__areas: (data: any[]) => data.push(...FILTROS_PANEL) };

/** Sugerencia del buscador cuyo texto es exactamente `texto`. */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer").filter({ has: page.locator("span").filter({ hasText: texto }) });

/**
 * Campo del buscador. Áreas arranca con el filtro Estatus: Activa y con
 * filtros el campo ya no muestra el placeholder: se ubica junto al filtro.
 */
const buscador = (page: Page) =>
  page.locator("button[title='Quitar filtro']").first().locator("xpath=../following-sibling::input");

/** Abre el listado. */
async function abrirAreas(page: Page, back: Back, cambios: Record<string, (data: any) => void> = {}) {
  await prepararAreas(page, back, cambios);
  await abrir(page, RUTA);
  await expect(page.getByRole("button", { name: "Nueva área" })).toBeVisible({ timeout: 45_000 });
}

/** Abre directo el detalle de "Bodega QA" (?id=). El panel es modal y oculta el resto. */
async function abrirDetalle(page: Page, back: Back) {
  await prepararAreas(page, back);
  await abrir(page, `${RUTA}?id=rec-area-qa-1`);
  const panel = page.getByRole("dialog", { name: "Detalle del área" });
  await expect(panel.getByRole("heading", { name: "Bodega QA" })).toBeVisible({ timeout: 45_000 });
  return panel;
}

/** Así contesta el runner cuando el script lanza una excepción (HTTP 400). */
async function fallarCon(page: Page, option: string, mensaje: string) {
  await page.route("**/scripts/run/", async (route) => {
    if (route.request().postDataJSON()?.option !== option) return route.fallback();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: [mensaje] } } }),
    });
  });
}

/** Llena lo obligatorio del alta: nombre y tipo (la ubicación ya viene del header). */
async function llenarAlta(page: Page, nombre: string) {
  await page.getByRole("button", { name: "Nueva área" }).click();
  const modal = page.getByRole("dialog", { name: "Nueva área" });
  await modal.getByPlaceholder("Ej. Bodega Norte").fill(nombre);
  await expect(modal.getByRole("combobox").filter({ hasText: UBICACION })).toBeVisible();
  await modal.getByRole("combobox").filter({ hasText: "Selecciona un tipo" }).click();
  await page.getByRole("option", { name: "Bodega", exact: true }).click();
  return modal;
}

test.describe("areas", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-084
  test("crear área manda nombre, ubicación, tipo, tag, múltiple ubicación y usos", async ({ page, back }) => {
    back.simular(CREAR, OK);
    await abrirAreas(page, back);

    const modal = await llenarAlta(page, "  Andén QA  ");
    await modal.locator("#area-tag-id").fill("TAG-QA-001");
    await modal.locator("#area-multiple-ubicacion").click();
    await modal.locator("#uso-rondines").click();
    await modal.getByRole("button", { name: "Crear área" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0]).toMatchObject({
      nombre: "Andén QA",
      ubicacion: UBICACION,
      tipo_de_area: "bodega",
      area_status: "disponible",
      area_state: "activa",
      qr_area: "TAG-QA-001",
      multiple_ubicacion: "si",
      usos: ["rondines"],
      foto_area: [],
      option: "create_area",
      script_name: "update_area_sdk.py",
    });
    await expect(modal).toBeHidden();
  });

  // TF-085
  test("si el área ya existe muestra el mensaje del back", async ({ page, back }) => {
    await abrirAreas(page, back);
    await fallarCon(page, "create_area", "Ya existe un área con ese nombre en esta ubicación.");

    const modal = await llenarAlta(page, "Bodega QA");
    await modal.getByRole("button", { name: "Crear área" }).click();

    await expect(page.getByText(/Ya existe un .rea con ese nombre/)).toBeVisible({ timeout: 10_000 });
    // Se queda abierto para corregir el nombre.
    await expect(modal).toBeVisible();
  });

  // TF-086
  test("editar el área manda solo lo que cambió", async ({ page, back }) => {
    back.simular(EDITAR, OK);
    const panel = await abrirDetalle(page, back);

    await panel.getByRole("button", { name: "Configuración", exact: true }).click();
    await panel.locator("#editar-nombre-rec-area-qa-1").fill("Bodega QA Norte");
    await panel.locator("#editar-multiple-rec-area-qa-1").click();
    await panel.getByRole("button", { name: "Guardar cambios" }).click();

    await expect.poll(() => back.llamadas(EDITAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(EDITAR)[0]).toEqual({
      record_id: "rec-area-qa-1",
      nombre: "Bodega QA Norte",
      multiple_ubicacion: "si",
      option: "update_full_area",
      script_name: "update_area_sdk.py",
    });
  });

  // TF-087
  test("desactivar desde el detalle actualiza el detalle", { tag: "@bug-1726" }, async ({ page, back }) => {
    back.simular(ESTADO, { success: true, response: { data: { status_code: 202, json: {} } } });
    // Después de desactivar, el back ya regresa el área inactiva.
    back.simular(DETALLE, () => {
      const archivo = path.resolve(process.cwd(), "tests", RUTA, "respuestas", "rondines_sdk__get_area_by_id.json");
      const json = JSON.parse(fs.readFileSync(archivo, "utf8"));
      if (back.llamadas(ESTADO).length) json.response.data.area_state = "inactiva";
      return json;
    });
    const panel = await abrirDetalle(page, back);

    await panel.getByRole("button", { name: "Desactivar", exact: true }).click();

    await expect.poll(() => back.llamadas(ESTADO).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ESTADO)[0]).toMatchObject({ record_id: "rec-area-qa-1", estado: "inactiva" });
    // Hoy solo se refresca el listado: el detalle sigue diciendo "Desactivar".
    await expect(panel.getByRole("button", { name: "Activar", exact: true })).toBeVisible({ timeout: 10_000 });
  });

  // TF-088
  test("checks áreas solo muestra los checks de esa área", { tag: "@bug-1727" }, async ({ page, back }) => {
    const panel = await abrirDetalle(page, back);

    await panel.getByRole("button", { name: "Checks Áreas", exact: true }).click();

    await expect(panel.getByText("Revisión de Bodega QA sin novedad")).toBeVisible({ timeout: 20_000 });
    // Hoy get_all_checks no filtra por área y el front tampoco: sale el check de Recepción QA.
    await expect(panel.getByText("Revisión de Recepción QA sin novedad")).toHaveCount(0);
  });

  // TF-439
  test("la dirección elegida en el alta del área se manda", async ({ page, back }) => {
    back.simular(CREAR, OK);
    await prepararAreas(page, back);
    back.simular("rondines_sdk.py:catalog_direcciones", {
      success: true,
      response: { data: [{ nombre_direccion: "Dirección QA", tipo: "Direccion", ciudad: "Monterrey", estado: "Nuevo León" }] },
    });
    await abrir(page, RUTA);
    await expect(page.getByRole("button", { name: "Nueva área" })).toBeVisible({ timeout: 45_000 });

    const modal = await llenarAlta(page, "Andén QA");
    await modal.getByRole("combobox").filter({ hasText: "Selecciona una dirección" }).click();
    await page.getByRole("option", { name: /Dirección QA/ }).click();
    await modal.getByRole("button", { name: "Crear área" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0]).toMatchObject({ nombre: "Andén QA", direccion: "Dirección QA" });
  });

  // TF-440
  test("la foto del área se manda con su liga en el alta", async ({ page, back }) => {
    const FOTO_QA = "https://f001.backblazeb2.com/file/qa/area-qa.jpg";
    back.simular(CREAR, OK);
    // La subida va directo a cloud_upload, fuera de scripts/run.
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: FOTO_QA, file_name: "area-qa.jpg" }) }),
    );
    await abrirAreas(page, back);

    const modal = await llenarAlta(page, "Andén QA");
    const subida = page.waitForResponse("**/cloud_upload/**");
    await modal.locator('input[type="file"][accept^="image"]:not([capture])').first()
      .setInputFiles({ name: "area-qa.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") });
    await subida;
    await expect(modal.getByRole("button", { name: "Crear área" })).toBeEnabled({ timeout: 10_000 });
    await modal.getByRole("button", { name: "Crear área" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].foto_area).toMatchObject([{ file_url: FOTO_QA }]);
  });

  // TF-441
  test("general del detalle muestra ubicación, tipo, tag y disponibilidad del área", async ({ page, back }) => {
    const panel = await abrirDetalle(page, back);

    expect(back.llamadas(DETALLE)[0]).toMatchObject({ record_id: "rec-area-qa-1" });
    // Bodega QA: Planta QA, bodega, sin tag y disponible (get_area_by_id guardado).
    await expect(panel.getByText(UBICACION, { exact: true }).first()).toBeVisible();
    await expect(panel.getByText("bodega", { exact: true }).first()).toBeVisible();
    await expect(panel.getByText("Sin tag", { exact: true })).toBeVisible();
    await expect(panel.getByText("disponible", { exact: true }).first()).toBeVisible();
  });

  // TF-442
  test("rondines del área pide los rondines con el área y los muestra", async ({ page, back }) => {
    const RONDINES = "rondines_sdk.py:get_rondines_by_area";
    back.simular(RONDINES, {
      success: true,
      response: {
        data: {
          records: [{
            record_id: "rec-rondin-qa-1",
            recorrido_id: "rec-recorrido-qa-1",
            folio: "RON-QA-1",
            nombre_recorrido: "Recorrido nocturno QA",
            ubicacion: UBICACION,
            asignado_a: "Guardia QA",
            estatus_rondin: "realizado",
            fecha_programacion: "2026-12-10 22:00:00",
            fecha_inicio: "2026-12-10 22:05:00",
            fecha_fin: "2026-12-10 22:40:00",
          }],
          total_records: 1,
          total_pages: 1,
          actual_page: 1,
          records_on_page: 1,
        },
      },
    });
    const panel = await abrirDetalle(page, back);

    await panel.getByRole("button", { name: "Rondines", exact: true }).click();
    await expect(panel.getByText("Recorrido nocturno QA")).toBeVisible({ timeout: 20_000 });
    expect(back.llamadas(RONDINES)[0]).toMatchObject({ area_id: "rec-area-qa-1" });
  });

  // TF-443
  test("incidencias del área pide las incidencias con el área y las muestra", async ({ page, back }) => {
    const INCIDENCIAS = "rondines_sdk.py:get_incidencias_by_area";
    back.simular(INCIDENCIAS, {
      success: true,
      response: {
        data: {
          records: [{
            id: "rec-rondin-qa-1",
            folio: "RON-QA-1",
            ref_number: 1,
            ubicacion_incidente: UBICACION,
            area_incidente: "Bodega QA",
            nombre_del_recorrido: "Recorrido nocturno QA",
            fecha_hora_incidente: "2026-12-10 22:20:00",
            categoria: "Seguridad",
            subcategoria: "Intrusión",
            incidente: "Puerta forzada QA",
            accion_tomada: "Se cerró la puerta",
            comentarios: "",
            evidencias: [],
            documentos: [],
            link: "",
          }],
          total_records: 1,
          total_pages: 1,
          actual_page: 1,
          records_on_page: 1,
        },
      },
    });
    const panel = await abrirDetalle(page, back);

    await panel.getByRole("button", { name: "Incidencias", exact: true }).click();
    await expect(panel.getByText("Puerta forzada QA")).toBeVisible({ timeout: 20_000 });
    expect(back.llamadas(INCIDENCIAS)[0]).toMatchObject({ area_id: "rec-area-qa-1" });
  });

  // TF-109
  test("pasar de todas a disponibles sin recargar filtra por disponibilidad", { tag: "@bug-1742" }, async ({ page, back }) => {
    await abrirAreas(page, back);
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 10_000 }).toBeGreaterThan(0);

    // Navegación del menú dentro de la app (sin recargar la página).
    await page.evaluate(() => {
      const router = (window as any).next?.router;
      if (router) router.push("/dashboard/areas?status=disponible");
      else window.history.pushState(null, "", "/dashboard/areas?status=disponible");
    });
    await expect(page.getByRole("heading", { name: "Áreas disponibles" })).toBeVisible({ timeout: 10_000 });

    // Hoy los filtros iniciales se aplican solo al montar: cambia el título pero no el filtro.
    await expect
      .poll(() => (back.llamadas(LISTA).at(-1)?.facets ?? []).some((f: any) => f.key === "disponibilidad"), { timeout: 10_000 })
      .toBe(true);
  });

  // TF-110
  test("cambiar la disponibilidad desde el detalle manda el área y la disponibilidad", async ({ page, back }) => {
    back.simular(DISPONIBILIDAD, { success: true, response: { data: { status_code: 202, json: {} } } });
    const panel = await abrirDetalle(page, back);
    // Las opciones del menú salen de filters_sdk.py (areas).
    back.simular("filters_sdk.py:areas", {
      success: true,
      response: { data: [{ key: "disponibilidad", label: "Disponibilidad", type: "multiple", options: [{ label: "Disponible", value: "disponible" }, { label: "Ocupada", value: "ocupada" }] }] },
    });

    await panel.getByTitle("Cambiar disponibilidad").last().click();
    await page.getByRole("menuitem", { name: "Ocupada" }).click();

    await expect.poll(() => back.llamadas(DISPONIBILIDAD).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(DISPONIBILIDAD)[0]).toMatchObject({ record_id: "rec-area-qa-1", disponibilidad: "ocupada" });
  });

  // TF-111
  test("imprimir plantilla qr crea la impresión y pide su pdf", async ({ page, back }) => {
    back.simular(CREAR_IMPRESION, { success: true, response: { data: { status: "ok", record_id: "imp-qa-1" } } });
    back.simular("update_area_sdk.py:get_plantillas_impresion_qr", { success: true, response: { data: [] } });
    back.simular(PDF, { success: true, response: { data: { status_code: 200, json: { download_url: PDF_QA } } } });
    await page.route(PDF_QA, (route) => route.fulfill({ status: 200, contentType: "application/pdf", body: "%PDF-1.4\n%QA\n" }));
    await abrirAreas(page, back);

    await page.getByRole("button", { name: "Imprimir plantilla QR" }).click();
    const modal = page.getByRole("dialog", { name: "Imprimir plantilla QR" });
    await modal.locator("#plantilla-qr-paginas").fill("3");
    await modal.getByRole("button", { name: "Imprimir plantilla" }).click();

    await expect.poll(() => back.llamadas(PDF).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR_IMPRESION)[0]).toMatchObject({ paginas: 3 });
    // Con la plantilla "Predeterminada" no se manda template_id.
    expect(back.llamadas(PDF)[0]).toMatchObject({ qr_code: "imp-qa-1" });
    expect(back.llamadas(PDF)[0]).not.toHaveProperty("template_id");
  });

  // TF-112
  test("si crear la plantilla qr falla muestra el mensaje del back", async ({ page, back }) => {
    back.simular("update_area_sdk.py:get_plantillas_impresion_qr", { success: true, response: { data: [] } });
    await abrirAreas(page, back);
    // update_area_sdk.py convierte el error de Sanic en excepción: el runner responde HTTP 400.
    await fallarCon(page, "create_impresion_qr", "Indica cuántas páginas quieres imprimir (mínimo 1).");

    await page.getByRole("button", { name: "Imprimir plantilla QR" }).click();
    const modal = page.getByRole("dialog", { name: "Imprimir plantilla QR" });
    await modal.getByRole("button", { name: "Imprimir plantilla" }).click();

    await expect(page.getByText(/Indica cu.ntas p.ginas quieres imprimir/)).toBeVisible({ timeout: 10_000 });
    expect(back.llamadas(PDF)).toHaveLength(0);
  });

  // TF-113
  test("con cero páginas no deja imprimir la plantilla", async ({ page, back }) => {
    back.simular("update_area_sdk.py:get_plantillas_impresion_qr", { success: true, response: { data: [] } });
    await abrirAreas(page, back);

    await page.getByRole("button", { name: "Imprimir plantilla QR" }).click();
    const modal = page.getByRole("dialog", { name: "Imprimir plantilla QR" });
    await modal.locator("#plantilla-qr-paginas").fill("0");

    await expect(modal.getByText("Ingresa un número de páginas mayor a 0.")).toBeVisible();
    await expect(modal.getByRole("button", { name: "Imprimir plantilla" })).toBeDisabled();
  });

  // TF-444
  test("fallas del área pide las fallas con la ubicación y el área y las muestra", async ({ page, back }) => {
    const FALLAS = "fallas_sdk.py:get_fallas";
    const panel = await abrirDetalle(page, back);
    // Una falla de hoy: la pestaña pide los últimos 360 días.
    const hoy = new Date().toISOString().slice(0, 10);
    back.simular(FALLAS, {
      success: true,
      response: {
        data: [{
          folio: "FAL-QA-1",
          created_at: `${hoy} 08:00:00`,
          falla_estatus: "abierto",
          falla_fecha_hora: `${hoy} 08:00:00`,
          falla_reporta_nombre: "Guardia QA",
          falla_reporta_departamento: "Seguridad",
          falla_ubicacion: UBICACION,
          falla_caseta: "Bodega QA",
          falla: "Luminaria fundida QA",
          falla_objeto_afectado: "Lámpara",
          falla_comentarios: "",
          falla_evidencia: [],
          falla_documento: [],
          falla_responsable_solucionar_nombre: "",
          falla_comentario_solucion: "",
          falla_folio_accion_correctiva: "",
          falla_grupo_seguimiento_formated: [],
        }],
      },
    });

    await panel.getByRole("button", { name: "Fallas", exact: true }).click();
    await expect(panel.getByText("Luminaria fundida QA").first()).toBeVisible({ timeout: 20_000 });
    expect(back.llamadas(FALLAS).at(-1)).toMatchObject({ location: UBICACION, area: "Bodega QA", filterDate: "range" });
  });

  // TF-445
  test("ver área desde la fila abre su detalle en general", async ({ page, back }) => {
    await abrirAreas(page, back);
    // Los botones de la fila salen en la vista de tabla.
    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByTitle("Ver Área").first().click();

    const panel = page.getByRole("dialog", { name: "Detalle del área" });
    await expect(panel.getByRole("heading", { name: "Bodega QA" })).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/id=rec-area-qa-1/);
    await expect(panel.getByText("Sin tag", { exact: true })).toBeVisible();
  });

  // TF-446
  test("editar área desde la fila abre su detalle en configuración", async ({ page, back }) => {
    await abrirAreas(page, back);
    // Los botones de la fila salen en la vista de tabla.
    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByTitle("Editar área").first().click();

    const panel = page.getByRole("dialog", { name: "Detalle del área" });
    await expect(panel.getByRole("heading", { name: "Bodega QA" })).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/id=rec-area-qa-1/);
    // Abre en Configuración: se ve el botón de guardar del formulario.
    await expect(panel.getByRole("button", { name: "Guardar cambios" })).toBeVisible();
  });

  // TF-447
  test("imprimir qr desde la fila pide el pdf del área", async ({ page, back }) => {
    back.simular(PDF, { success: true, response: { data: { status_code: 200, json: { download_url: PDF_QA } } } });
    await page.route(PDF_QA, (route) => route.fulfill({ status: 200, contentType: "application/pdf", body: "%PDF-1.4\n%QA\n" }));
    await abrirAreas(page, back);
    // Los botones de la fila salen en la vista de tabla.
    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByTitle("Imprimir QR").first().click();

    await expect.poll(() => back.llamadas(PDF).length, { timeout: 10_000 }).toBe(1);
    // El QR físico del área es su record_id.
    expect(back.llamadas(PDF)[0]).toMatchObject({ qr_code: "rec-area-qa-1" });
  });

  // TF-448
  test("si los tipos de área no cargan el alta avisa el error", { tag: "@bug-1934" }, async ({ page, back }) => {
    await prepararAreas(page, back);
    back.simular("rondines_sdk.py:filters_areas", { success: false, error: "Error QA" });
    await abrir(page, RUTA);
    await expect(page.getByRole("button", { name: "Nueva área" })).toBeVisible({ timeout: 45_000 });

    await page.getByRole("button", { name: "Nueva área" }).click();
    // Hoy useCreateArea no revisa el error: el select de tipo queda vacío sin aviso.
    await expect(page.locator('[data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 10_000 });
  });

  // TF-566
  test("si las plantillas qr no cargan avisa el error", { tag: "@bug-1934" }, async ({ page, back }) => {
    await fallarCon(page, "get_plantillas_impresion_qr", "Plantillas QA no disponibles");
    await abrirAreas(page, back);

    await page.getByRole("button", { name: "Imprimir plantilla QR" }).click();

    // Hoy el hook regresa [] con el error: solo sale "Predeterminada" sin aviso.
    const aviso = page.locator('[data-sonner-toast][data-type="error"]').or(page.getByText(/Plantillas QA no disponibles/));
    await expect(aviso.first()).toBeVisible({ timeout: 20_000 });
  });

  // TF-567
  test("si las direcciones no cargan el alta avisa el error", { tag: "@bug-1934" }, async ({ page, back }) => {
    await prepararAreas(page, back);
    back.simular("rondines_sdk.py:catalog_direcciones", { success: false, error: "Error QA" });
    await abrir(page, RUTA);
    await expect(page.getByRole("button", { name: "Nueva área" })).toBeVisible({ timeout: 45_000 });

    await page.getByRole("button", { name: "Nueva área" }).click();

    // Hoy useCatalogDirecciones no revisa el error: el selector de dirección queda vacío sin aviso.
    await expect(page.locator('[data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 10_000 });
  });

  // TF-293
  test("entrar con action nueva_area abre el alta", async ({ page, back }) => {
    await prepararAreas(page, back);
    await abrir(page, `${RUTA}?action=nueva_area`);

    await expect(page.getByRole("dialog", { name: "Nueva área" })).toBeVisible({ timeout: 45_000 });
  });

  // TF-294
  test("siguiente página pide las áreas que siguen", async ({ page, back }) => {
    await prepararAreas(page, back);
    back.simularDesde(RUTA, ["rondines_sdk__get_catalog_areas_formatted"], {
      rondines_sdk__get_catalog_areas_formatted: (data) => Object.assign(data, { total_records: 30, total_pages: 2, actual_page: 1 }),
    });
    await abrir(page, RUTA);

    await page.getByRole("button", { name: "Siguiente", exact: true }).click({ timeout: 45_000 });
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.offset, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(LISTA).at(-1)).toMatchObject({ limit: 25 });
  });

  // TF-295
  test("imprimir qr del detalle pide el pdf del área", async ({ page, back }) => {
    back.simular(PDF, { success: true, response: { data: { status_code: 200, json: { download_url: PDF_QA } } } });
    await page.route(PDF_QA, (route) => route.fulfill({ status: 200, contentType: "application/pdf", body: "%PDF-1.4\n%QA\n" }));
    const panel = await abrirDetalle(page, back);

    await panel.getByRole("button", { name: "Imprimir QR" }).click();

    await expect.poll(() => back.llamadas(PDF).length, { timeout: 10_000 }).toBe(1);
    // El QR físico del área es su record_id.
    expect(back.llamadas(PDF)[0]).toMatchObject({ qr_code: "rec-area-qa-1" });
  });

  // TF-331
  test("elegir Nombre del área en el buscador filtra por el nombre y conserva Activa", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirAreas(page, back);
    await buscador(page).fill("Bodega");
    await sugerencia(page, /^Buscar Bodega en\s*Nombre del área$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "area", values: ["Bodega"], exact: false });
    expect(back.llamadas(LISTA).at(-1)?.facets).toContainEqual({ key: "estado", values: ["activa"], exact: true });
  });

  // TF-332
  test("las sugerencias del buscador muestran cuántas áreas darían", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("rondines_sdk.py:get_search_counts_areas", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "area" ? 1 : 0)) },
    }));
    await abrirAreas(page, back);
    await buscador(page).fill("Bodega");

    await expect(sugerencia(page, /^Buscar Bodega en\s*Nombre del área$/)).toContainText("1 registro", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar Bodega en\s*Folio$/)).toContainText("Sin resultados");
  });

  // TF-333
  test("el filtro Disponibilidad Ocupada del panel pide solo las ocupadas", async ({ page, back }) => {
    await abrirAreas(page, back, conPanel);
    const panel = page.locator("aside").filter({ hasText: "Disponibilidad" });
    // Disponibilidad arranca cerrado.
    await panel.getByRole("button", { name: "Disponibilidad" }).click();
    await panel.getByRole("button", { name: "Ocupada", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "disponibilidad", values: ["ocupada"], exact: true });
  });

  // TF-334
  test("el filtro Tipo de área del panel pide solo ese tipo", async ({ page, back }) => {
    await abrirAreas(page, back, conPanel);
    const panel = page.locator("aside").filter({ hasText: "Tipo de área" });
    // Tipo de área arranca cerrado.
    await panel.getByRole("button", { name: "Tipo de área" }).click();
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar tipo de área..." }).click();
    await page.getByRole("option", { name: "Bodega", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "tipo", values: ["Bodega"], exact: true });
  });

  // TF-335
  test("quitar Activa del panel pide también las áreas inactivas", async ({ page, back }) => {
    await abrirAreas(page, back, conPanel);
    // "Todas" arranca con Estatus Activa marcado.
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 }).toContainEqual({ key: "estado", values: ["activa"], exact: true });
    await page.locator("aside").getByRole("button", { name: "Activa", exact: true }).click();

    await expect
      .poll(() => (back.llamadas(LISTA).at(-1)?.facets ?? []).some((f: any) => f.key === "estado"), { timeout: 10_000 })
      .toBe(false);
  });
});
