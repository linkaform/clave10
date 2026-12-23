import { test, expect, abrir } from "../support/fixtures";
import type { Locator, Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * articulos · concesionados: la pestaña Concesionados de /dashboard/articulos.
 * La lista sale de respuestas guardadas: concesión CON-QA-1 parcial con
 * "Radio QA A" (5 de 5 devueltos, pendiente 0, como lo deja el back) y
 * "Radio QA B" (1 de 4 devuelto, 3 pendientes). El catálogo de equipos, la
 * disponibilidad y los filtros se simulan (el candado bloquea los que no son
 * lecturas por nombre); la subida de la firma y la foto (cloud_upload) se
 * intercepta. Todas las escrituras se simulan. articulos_consecionados.py
 * corre en addons: si el script lanza una excepción el runner responde 400.
 */
const RUTA = "articulos";
const CREAR = "articulos_consecionados.py:new_article";
const DEVOLVER = "articulos_consecionados.py:update_article";
const CREADO = { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000da" } } } };
const LISTA = "articulos_consecionados.py:get_articles";
const CAMPOS = "articulos_consecionados.py:get_search_fields";
/** Campos del buscador como los arma el back (concesionados_search_fields). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "nombre_equipo", label: "Nombre del equipo", type: "text" },
      { key: "categoria_equipo_concesion", label: "Categoría", type: "text" },
      {
        key: "status_concesion", label: "Estado", type: "enum",
        options: [
          { value: "abierto", label: "Abierto" },
          { value: "parcial", label: "Parcial" },
          { value: "devuelto", label: "Devuelto" },
        ],
      },
      { key: "persona_nombre_concesion", label: "Empleado", type: "text" },
      { key: "created_by", label: "Creado por", type: "text" },
      { key: "area_paqueteria", label: "Área", type: "text" },
    ],
  },
};
/** Panel de filtros como lo arma filters.py (get_filters_concesionados). */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "status_concesion", label: "Estatus", type: "multiple", options: [{ label: "Abierto", value: "abierto" }, { label: "Parcial", value: "parcial" }, { label: "Devuelto", value: "devuelto" }] },
  { defaultDisplayOpen: false, key: "categoria_equipo_concesion", label: "Categoría", type: "multiselect", options: [{ label: "Comunicación QA", value: "Comunicación QA" }] },
];
const conPanel = { filters__concesionados: (data: any[]) => data.push(...FILTROS_PANEL) };
const FOTO = { name: "identificacion.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") };

/** Simula lecturas, catálogos y subidas; fija la caseta; abre la ruta. */
async function abrirConcesionados(page: Page, back: Back, ruta = `${RUTA}?tab=articulos_concesionados`, cambios: Record<string, (data: any) => void> = {}) {
  back.simularDesde(RUTA, [
    "articulos_consecionados__get_articles",
    "articulos_perdidos__get_articles",
    "filters__perdidos",
    "filters__paqueteria",
    "filters__concesionados",
    "pase_de_acceso__catalogos_pase_location",
    "pase_de_acceso__catalogos_pase_area",
  ], cambios);
  back.simular("paqueteria.py:get_paquetes", { success: true, response: { data: { records: [], total_records: 0 } } });
  back.simular("fallas.py:catalogo_area_empleado_apoyo", { success: true, response: { data: ["Empleado QA"] } });
  // Sin tipo regresa las categorías; con tipo, los equipos de esa categoría.
  back.simular("articulos_consecionados.py:catalogo_tipo_concesion", (body: any) => ({
    success: true,
    response: { data: body.tipo ? [{ article_name: "Radio QA", article_cost: 100, article_plazo: 24, article_image: [] }] : ["Comunicación QA"] },
  }));
  back.simular("articulos_consecionados.py:revisar_disponibilidad_art_concesionado", { success: true, response: { data: [] } });
  await page.route("**/cloud_upload/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ file: "https://f001.backblazeb2.com/file/qa/firma-qa.png", file_name: "firma-qa.png" }),
    }),
  );
  await page.addInitScript(() => {
    localStorage.setItem("booth-storage", JSON.stringify({ state: { area: "Recepción QA", location: "Planta Monterrey", extra_locations: [] }, version: 0 }));
    localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: ["Planta Monterrey"] }, version: 0 }));
  });
  await abrir(page, ruta);
}

/** Sugerencia del buscador cuyo texto es exactamente `texto`. */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer.h-9").filter({ has: page.locator("span").filter({ hasText: texto }) });

/** Control de un react-select dentro de `scope` por el texto que muestra. */
const selector = (page: Page, texto: string) =>
  page.locator("div[class*='-control']").filter({ has: page.getByText(texto, { exact: true }) });

/** En Nueva Concesión, agrega Radio QA (Comunicación QA) con `unidades`; regresa el modal del equipo. */
async function agregarEquipo(page: Page, modal: Locator, unidades: string) {
  await modal.getByRole("button", { name: /Agregar equipo/ }).click();
  const equipo = page.getByRole("dialog", { name: "Nuevo Equipo" });
  await selector(page, "Selecciona una categoría").click();
  await page.getByRole("option", { name: "Comunicación QA", exact: true }).click();
  await equipo.locator("div[class*='-control']").nth(1).click();
  await page.getByRole("option", { name: "Radio QA", exact: true }).click();
  await equipo.getByPlaceholder("0").fill(unidades);
  await equipo.getByRole("button", { name: "Agregar equipo", exact: true }).click();
  return equipo;
}

/** Abre Nueva Concesión con solicitante "Otro", un equipo (2 Radio QA) y la firma. */
async function llenarAlta(page: Page, back: Back) {
  await abrirConcesionados(page, back, `${RUTA}?tab=articulos_concesionados&action=nuevo_articulo_concesionado`);
  const modal = page.getByRole("dialog", { name: "Nueva Concesión" });
  await modal.getByRole("button", { name: "Otro", exact: true }).click({ timeout: 45_000 });
  await modal.getByPlaceholder("Nombre de la persona").fill("Visitante QA");

  const equipo = await agregarEquipo(page, modal, "2");
  await expect(equipo).toBeHidden();

  // La firma se sube 800 ms después de escribirla: se espera la subida antes de seguir.
  const firma = page.waitForResponse("**/cloud_upload/**");
  await modal.getByPlaceholder("Escribe tu firma...").fill("Guardia QA");
  await firma;
  await expect(modal.getByText("Subiendo firma...")).toHaveCount(0, { timeout: 10_000 });
  return modal;
}

/** Abre el seguimiento (devolución) de CON-QA-1 desde la vista de tabla. */
async function abrirDevolucion(page: Page, back: Back) {
  await abrirConcesionados(page, back);
  await page.locator("button:has(svg.lucide-sheet)").first().click({ timeout: 45_000 });
  await page.getByRole("row").filter({ hasText: "CON-QA-1" }).locator("svg.lucide-arrow-left-right").click();
  return page.getByRole("dialog").filter({ hasText: "Pendientes:" });
}

/** Abre Devolver todo de CON-QA-1 y llena quién devuelve ("Otro"); regresa el modal. */
async function devolverTodo(page: Page, back: Back) {
  const devolucion = await abrirDevolucion(page, back);
  await devolucion.getByRole("button", { name: "Devolver todo" }).click({ timeout: 45_000 });
  const modal = page.getByRole("dialog", { name: "Devolución Total" });
  await modal.getByRole("button", { name: "Otro", exact: true }).click();
  await modal.getByPlaceholder("Nombre de la persona").fill("Visitante QA");
  await modal.getByPlaceholder("Empresa (opcional)").fill("Empresa QA");
  return modal;
}

test.describe("articulos · concesionados", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-176
  test("crear una concesión manda el alta completa", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    const modal = await llenarAlta(page, back);
    await modal.getByRole("button", { name: "Crear Consesión" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { data_article } = back.llamadas(CREAR)[0];
    expect(data_article).toMatchObject({
      status_concesion: "abierto",
      persona_nombre_otro: "Visitante QA",
      equipos: [expect.objectContaining({ nombre_equipo: "Radio QA", categoria_equipo_concesion: "Comunicación QA", cantidad_equipo_concesion: 2 })],
      firma: expect.objectContaining({ file_url: "https://f001.backblazeb2.com/file/qa/firma-qa.png" }),
    });
    expect(data_article.caseta_concesion).toBe(data_article.area_concesion);
    expect(data_article.fecha_concesion).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  // TF-177
  test("la fecha elegida en la concesión es la que se manda", { tag: "@bug-1810" }, async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    const modal = await llenarAlta(page, back);

    // El selector de fecha ya trae la de hoy: se elige el día 15 del mes.
    // El div más interno que tiene la etiqueta y el selector: su primer botón abre el calendario.
    const campo = modal.locator("div").filter({ has: page.getByText("Fecha y hora de la concesión", { exact: true }) }).filter({ has: page.locator("button") }).last();
    const fecha = campo.getByRole("button").first();
    await fecha.click();
    await page.getByRole("gridcell", { name: "15", exact: true, includeHidden: true }).first().click();
    await page.getByRole("button", { name: "Guardar", exact: true, includeHidden: true }).click();
    await modal.getByRole("button", { name: "Crear Consesión" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy se manda el estado `date`, que solo se fija al abrir el modal: va la fecha de hoy.
    expect(back.llamadas(CREAR)[0].data_article.fecha_concesion.substring(8, 10)).toBe("15");
  });

  // TF-178
  test("si el alta de la concesión falla el modal se queda abierto", { tag: "@bug-1811" }, async ({ page, back }) => {
    let enviado = false;
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "new_article") return route.fallback();
      enviado = true;
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: ["La fecha límite de devolución no es válida."] } } }),
      });
    });
    const modal = await llenarAlta(page, back);
    await modal.getByRole("button", { name: "Crear Consesión" }).click();

    // Sin esto el test pasaría aunque la validación del front no dejara mandar el alta.
    await expect.poll(() => enviado, { timeout: 10_000 }).toBe(true);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // El cierre llega un render después del aviso (efecto sobre isLoading): se da un segundo antes de revisar.
    await page.waitForTimeout(1_000);
    // Hoy el modal se cierra al terminar la llamada aunque falle y se pierde lo capturado.
    expect(await modal.count()).toBe(1);
  });

  // TF-179
  test("pendientes cuenta solo las unidades que faltan", { tag: "@bug-1812" }, async ({ page, back }) => {
    const devolucion = await abrirDevolucion(page, back);

    // A: 5 de 5 devueltos (pendiente 0) · B: 3 pendientes. Hoy A cuenta sus 5: dice 8.
    await expect(devolucion.getByText("Pendientes:").locator("xpath=following-sibling::span")).toHaveText("3", { timeout: 45_000 });
  });

  // TF-180
  test("la devolución parcial manda el equipo, las unidades, el estado y quien devuelve", async ({ page, back }) => {
    back.simular(DEVOLVER, CREADO);
    const devolucion = await abrirDevolucion(page, back);

    await devolucion.getByText("Radio QA B", { exact: true }).first().click({ timeout: 45_000 });
    await devolucion.locator('input[type="number"]').first().fill("2");
    await devolucion.getByRole("button", { name: "Dañado", exact: true }).click();
    await devolucion.getByRole("button", { name: /Agregar a devolución/ }).click();
    await devolucion.getByRole("button", { name: "Otro", exact: true }).click();
    await devolucion.getByPlaceholder("Nombre de la persona").fill("Visitante QA");
    const foto = page.waitForResponse("**/cloud_upload/**");
    await devolucion.locator('input[type="file"]:not([capture])').first().setInputFiles(FOTO);
    await foto;
    // La firma se sube 800 ms después de escribirla: se espera la subida antes de seguir.
    const firma = page.waitForResponse("**/cloud_upload/**");
    await devolucion.getByPlaceholder("Escribe tu firma...").fill("Visitante QA");
    await firma;
    await expect(devolucion.getByText(/Subiendo (firma|foto)\.\.\./)).toHaveCount(0, { timeout: 10_000 });
    await devolucion.getByRole("button", { name: "Devolver", exact: true }).click();
    await page.getByRole("button", { name: "Confirmar devolución" }).click();

    await expect.poll(() => back.llamadas(DEVOLVER).length, { timeout: 10_000 }).toBe(1);
    const cuerpo = back.llamadas(DEVOLVER)[0];
    expect(cuerpo).toMatchObject({
      record_id: "0000000000000000000000d9",
      status: "parcial",
      entregado_por: "otro",
      equipos: [expect.objectContaining({ id_movimiento: "mov-qa-b", state: "damage" })],
    });
    expect(Number(cuerpo.equipos[0].cantidad_devuelta)).toBe(2);
  });

  // TF-430
  test("solicitante empleado manda el empleado elegido sin empresa", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await abrirConcesionados(page, back, `${RUTA}?tab=articulos_concesionados&action=nuevo_articulo_concesionado`);
    const modal = page.getByRole("dialog", { name: "Nueva Concesión" });
    await modal.getByRole("button", { name: "Empleado", exact: true }).click({ timeout: 45_000 });
    // Empleado QA sale de catalogo_area_empleado_apoyo.
    await selector(page, "Selecciona una opción...").click();
    await page.getByRole("option", { name: "Empleado QA", exact: true }).click();
    const equipo = await agregarEquipo(page, modal, "1");
    await expect(equipo).toBeHidden();
    // La firma se sube 800 ms después de escribirla: se espera la subida antes de seguir.
    const firma = page.waitForResponse("**/cloud_upload/**");
    await modal.getByPlaceholder("Escribe tu firma...").fill("Guardia QA");
    await firma;
    await expect(modal.getByText("Subiendo firma...")).toHaveCount(0, { timeout: 10_000 });
    await modal.getByRole("button", { name: "Crear Consesión" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { data_article } = back.llamadas(CREAR)[0];
    expect(data_article.persona_nombre_concesion).toBe("Empleado QA");
    // A los empleados el back les pone la empresa de la cuenta: el front no la manda.
    expect(data_article).not.toHaveProperty("empresa_concesion");
  });

  // TF-431
  test("solicitante otro manda la empresa sin espacios", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    const modal = await llenarAlta(page, back);
    await modal.getByPlaceholder("Empresa de la persona").fill("  Empresa QA  ");
    await modal.getByRole("button", { name: "Crear Consesión" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_article).toMatchObject({
      persona_nombre_otro: "Visitante QA",
      empresa_concesion: "Empresa QA",
    });
  });

  // TF-432
  test("las observaciones de la concesión se mandan en el alta", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    const modal = await llenarAlta(page, back);
    await modal.getByPlaceholder("Escribe un comentario...").fill("Se entrega con cargador QA");
    await modal.getByRole("button", { name: "Crear Consesión" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_article.observacion_concesion).toBe("Se entrega con cargador QA");
  });

  // TF-433
  test("el comentario del equipo se manda con el equipo", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await abrirConcesionados(page, back, `${RUTA}?tab=articulos_concesionados&action=nuevo_articulo_concesionado`);
    const modal = page.getByRole("dialog", { name: "Nueva Concesión" });
    await modal.getByRole("button", { name: "Otro", exact: true }).click({ timeout: 45_000 });
    await modal.getByPlaceholder("Nombre de la persona").fill("Visitante QA");
    await modal.getByRole("button", { name: /Agregar equipo/ }).click();
    const equipo = page.getByRole("dialog", { name: "Nuevo Equipo" });
    await selector(page, "Selecciona una categoría").click();
    await page.getByRole("option", { name: "Comunicación QA", exact: true }).click();
    await equipo.locator("div[class*='-control']").nth(1).click();
    await page.getByRole("option", { name: "Radio QA", exact: true }).click();
    await equipo.getByPlaceholder("0").fill("1");
    await equipo.getByPlaceholder("Comentarios...").fill("Antena con raspón QA");
    await equipo.getByRole("button", { name: "Agregar equipo", exact: true }).click();
    await expect(equipo).toBeHidden();
    // La firma se sube 800 ms después de escribirla: se espera la subida antes de seguir.
    const firma = page.waitForResponse("**/cloud_upload/**");
    await modal.getByPlaceholder("Escribe tu firma...").fill("Guardia QA");
    await firma;
    await expect(modal.getByText("Subiendo firma...")).toHaveCount(0, { timeout: 10_000 });
    await modal.getByRole("button", { name: "Crear Consesión" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_article.equipos).toMatchObject([
      { nombre_equipo: "Radio QA", comentario_prestamo: "Antena con raspón QA" },
    ]);
  });

  // TF-434
  test("forzar devolución de un equipo prestado manda la devolución total de esa concesión", async ({ page, back }) => {
    back.simular(DEVOLVER, CREADO);
    await abrirConcesionados(page, back, `${RUTA}?tab=articulos_concesionados&action=nuevo_articulo_concesionado`);
    const modal = page.getByRole("dialog", { name: "Nueva Concesión" });
    // Radio QA está en CON-QA-9 hasta que se fuerza su devolución.
    back.simular("articulos_consecionados.py:revisar_disponibilidad_art_concesionado", () => ({
      success: true,
      response: {
        data: back.llamadas(DEVOLVER).length
          ? []
          : [{ _id: "0000000000000000000000c9", folio: "CON-QA-9", persona_nombre_otro: "Visitante QA Anterior", fecha_concesion: "2026-12-01 09:00:00" }],
      },
    }));
    await modal.getByRole("button", { name: /Agregar equipo/ }).click({ timeout: 45_000 });
    await selector(page, "Selecciona una categoría").click();
    await page.getByRole("option", { name: "Comunicación QA", exact: true }).click();
    await page.getByRole("dialog", { name: "Nuevo Equipo" }).locator("div[class*='-control']").nth(1).click();
    await page.getByRole("option", { name: "Radio QA", exact: true }).click();

    const prestado = page.getByRole("dialog", { name: "Equipo ya prestado" });
    await expect(prestado.getByText("CON-QA-9")).toBeVisible({ timeout: 10_000 });
    await prestado.getByRole("button", { name: "Forzar devolución" }).click();

    await expect.poll(() => back.llamadas(DEVOLVER).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(DEVOLVER)[0]).toMatchObject({
      record_id: "0000000000000000000000c9",
      status: "total",
      state: "complete",
      entregado_por: "otro",
      quien_entrega: "Visitante QA Anterior",
      forzar_dev: true,
    });
    // Ya disponible, el aviso se cierra solo.
    await expect(prestado).toBeHidden({ timeout: 10_000 });
  });

  // TF-202
  test("si la lista de concesiones no carga avisa el error", { tag: "@bug-1838" }, async ({ page, back }) => {
    // Así contesta el runner cuando get_articles lanza una excepción (HTTP 400).
    await page.route("**/scripts/run/", async (route) => {
      const body = route.request().postDataJSON() ?? {};
      if (body.script_name !== "articulos_consecionados.py" || body.option !== "get_articles") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: ["Error QA al consultar concesiones"] } } }),
      });
    });
    await abrirConcesionados(page, back);

    // Hoy la página no lee el error del hook: tras los reintentos solo dice que no hay registros.
    await expect(page.getByText(/Error QA al consultar concesiones/).first()).toBeVisible({ timeout: 45_000 });
  });

  // TF-203
  test("agregar un equipo con unidades negativas no lo agrega", { tag: "@bug-1839" }, async ({ page, back }) => {
    await abrirConcesionados(page, back, `${RUTA}?tab=articulos_concesionados&action=nuevo_articulo_concesionado`);
    const modal = page.getByRole("dialog", { name: "Nueva Concesión" });
    await modal.getByRole("button", { name: "Otro", exact: true }).click({ timeout: 45_000 });

    await agregarEquipo(page, modal, "-2");

    // El equipo se agrega (o no) un render después del clic.
    await page.waitForTimeout(1_000);
    // Hoy Unidades no tiene mínimo: el equipo entra a la lista con -2 unidades.
    expect(await modal.getByText("Radio QA", { exact: true }).count()).toBe(0);
  });

  // TF-204
  test("editar un equipo antes de crear la concesión conserva su nombre", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    const modal = await llenarAlta(page, back);

    await modal.getByTitle("Editar").first().click();
    const equipo = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: "Guardar cambios" }) });
    await equipo.getByPlaceholder("0").fill("3");
    await equipo.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(equipo).toBeHidden();
    await modal.getByRole("button", { name: "Crear Consesión" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Al abrir la edición cambia la categoría seleccionada y fetchEquipos limpia nombre_equipo: no debe perderse.
    expect(back.llamadas(CREAR)[0].data_article.equipos[0]).toMatchObject({ nombre_equipo: "Radio QA", cantidad_equipo_concesion: 3 });
  });

  // TF-205
  test("si falla la descarga del pdf no dice que se descargó", { tag: "@bug-1840" }, async ({ page, back }) => {
    const archivo = "https://f001.backblazeb2.com/file/qa/concesion-qa.pdf";
    back.simular("pase_de_acceso_use_api.py:get_pdf_incidencias", { success: true, response: { data: { json: { download_url: archivo } } } });
    // El PDF se generó, pero el archivo no se puede bajar.
    await page.route(archivo, (route) => route.fulfill({ status: 404, body: "" }));
    await abrirConcesionados(page, back);
    await page.locator("button:has(svg.lucide-sheet)").first().click({ timeout: 45_000 });

    await page.getByRole("row").filter({ hasText: "CON-QA-1" }).getByTitle("Descargar PDF").click();

    await expect.poll(() => back.llamadas("pase_de_acceso_use_api.py:get_pdf_incidencias").length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy descargarPdfPase se traga el error de la descarga y el hook avisa "PDF descargado.".
    expect(await page.getByText("PDF descargado.").count()).toBe(0);
  });

  // TF-435
  test("el área elegida en la concesión se manda como área y caseta con su ubicación", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    const modal = await llenarAlta(page, back);
    // La ubicación viene con la default (Planta Monterrey); el área sale de catalogos_pase_area.
    await selector(page, "Selecciona un área").click();
    await page.getByRole("option", { name: "Recepción QA", exact: true }).click();
    await modal.getByRole("button", { name: "Crear Consesión" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_article).toMatchObject({
      ubicacion_concesion: "Planta Monterrey",
      area_concesion: "Recepción QA",
      caseta_concesion: "Recepción QA",
    });
  });

  // TF-436
  test("el enlace con folio filtra la bitácora por ese folio y abre su detalle", async ({ page, back }) => {
    await abrirConcesionados(page, back, `${RUTA}?tab=articulos_concesionados&folio=CON-QA-1`);
    const detalle = page.getByRole("dialog", { name: "Detalle de la Concesión" });
    await expect(detalle.getByText("Folio: CON-QA-1")).toBeVisible({ timeout: 45_000 });
    // La bitácora se pide filtrada por ese folio exacto.
    const LISTA = "articulos_consecionados.py:get_articles";
    expect(back.llamadas(LISTA).some((b: any) =>
      (b.facets ?? []).some((f: any) => f.key === "folio" && f.exact && f.values?.includes("CON-QA-1")),
    )).toBe(true);
  });

  // TF-437
  test("cerrar el detalle abierto por el enlace quita el folio de la dirección", async ({ page, back }) => {
    await abrirConcesionados(page, back, `${RUTA}?tab=articulos_concesionados&folio=CON-QA-1`);
    const detalle = page.getByRole("dialog", { name: "Detalle de la Concesión" });
    await expect(detalle.getByText("Folio: CON-QA-1")).toBeVisible({ timeout: 45_000 });
    await page.keyboard.press("Escape");

    await expect(detalle).toBeHidden();
    await expect(page).not.toHaveURL(/folio=/);
    await expect(page).toHaveURL(/tab=articulos_concesionados/);
  });

  // TF-438
  test("el detalle de la concesión muestra ubicación, caseta, fecha, solicitante y equipos", async ({ page, back }) => {
    await abrirConcesionados(page, back, `${RUTA}?tab=articulos_concesionados&folio=CON-QA-1`);
    const detalle = page.getByRole("dialog", { name: "Detalle de la Concesión" });
    const dato = (etiqueta: string) => detalle.getByText(etiqueta, { exact: true }).locator("xpath=following-sibling::p[1]");
    await expect(dato("Ubicación")).toHaveText("Planta Monterrey", { timeout: 45_000 });
    await expect(dato("Área")).toHaveText("Recepción QA");
    await expect(dato("Fecha y hora del préstamo")).toHaveText("2026-12-07 09:00:00");
    await expect(dato("Empleado que solicita el préstamo")).toHaveText("Empleado QA");

    await detalle.getByRole("tab", { name: "Seguimientos" }).click();
    await expect(detalle.getByText("Radio QA A").first()).toBeVisible();
    await expect(detalle.getByText("Radio QA B").first()).toBeVisible();
  });

  // TF-287
  test("pendientes, parciales, devueltos y todos piden las concesiones con su estatus", async ({ page, back }) => {
    test.setTimeout(150_000);
    const LISTA = "articulos_consecionados.py:get_articles";
    await abrirConcesionados(page, back, `${RUTA}?tab=articulos_concesionados&status=abierto`);
    await expect.poll(() => back.llamadas(LISTA).some((b) => b.status === "abierto"), { timeout: 45_000 }).toBe(true);

    for (const estatus of ["parcial", "devuelto"]) {
      await abrir(page, `${RUTA}?tab=articulos_concesionados&status=${estatus}`);
      await expect.poll(() => back.llamadas(LISTA).some((b) => b.status === estatus), { timeout: 45_000 }).toBe(true);
    }
    const antes = back.llamadas(LISTA).length;
    await abrir(page, `${RUTA}?tab=articulos_concesionados`);
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(antes);
    expect(back.llamadas(LISTA).at(-1).status).toBe("");
  });

  // TF-288
  test("siguiente página pide las concesiones que siguen", async ({ page, back }) => {
    const LISTA = "articulos_consecionados.py:get_articles";
    await abrirConcesionados(page, back, undefined, {
      articulos_consecionados__get_articles: (data) => Object.assign(data, { total_records: 30, total_pages: 2, actual_page: 1 }),
    });

    await page.getByRole("button", { name: "Siguiente", exact: true }).click({ timeout: 45_000 });
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.skip, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(LISTA).at(-1)).toMatchObject({ limit: 25 });
  });

  // TF-352
  test("devolver todo manda la devolución total con el estado y quien devuelve", async ({ page, back }) => {
    back.simular(DEVOLVER, CREADO);
    const modal = await devolverTodo(page, back);
    await modal.getByRole("button", { name: "Completo", exact: true }).click();
    await modal.getByPlaceholder("Escribe un comentario...").fill("Todo en orden QA");
    await modal.getByRole("button", { name: "Devolver", exact: true }).click();

    await expect.poll(() => back.llamadas(DEVOLVER).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(DEVOLVER)[0]).toMatchObject({
      record_id: "0000000000000000000000d9",
      status: "total",
      state: "complete",
      entregado_por: "otro",
      quien_entrega: "Visitante QA",
      company: "Empresa QA",
      comentario_entrega: "Todo en orden QA",
    });
  });

  // TF-353
  test("devolver todo como dañado manda el estado damage", async ({ page, back }) => {
    back.simular(DEVOLVER, CREADO);
    const modal = await devolverTodo(page, back);
    await modal.getByRole("button", { name: "Dañado", exact: true }).click();
    await modal.getByRole("button", { name: "Devolver", exact: true }).click();

    await expect.poll(() => back.llamadas(DEVOLVER).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(DEVOLVER)[0]).toMatchObject({ status: "total", state: "damage" });
  });

  // TF-354
  test("devolver todo sin persona ni estado no manda nada y dice qué falta", async ({ page, back }) => {
    back.simular(DEVOLVER, CREADO);
    const devolucion = await abrirDevolucion(page, back);
    await devolucion.getByRole("button", { name: "Devolver todo" }).click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Devolución Total" });
    await modal.getByRole("button", { name: "Otro", exact: true }).click();
    await modal.getByRole("button", { name: "Devolver", exact: true }).click();

    await expect(modal.getByText("Escribe el nombre de la persona que devuelve")).toBeVisible();
    await expect(modal.getByText("Este campo es obligatorio")).toBeVisible();
    expect(back.llamadas(DEVOLVER)).toHaveLength(0);
  });

  // TF-355
  test("elegir Nombre del equipo en el buscador filtra por el equipo", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirConcesionados(page, back);
    await page.getByPlaceholder("Buscar por folio, equipo, empleado...").fill("Radio", { timeout: 45_000 });
    await sugerencia(page, /^Buscar Radio en\s*Nombre del equipo$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "nombre_equipo", values: ["Radio"], exact: false });
  });

  // TF-356
  test("las sugerencias del buscador muestran cuántas concesiones darían", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("articulos_consecionados.py:get_search_counts", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "nombre_equipo" ? 2 : 0)) },
    }));
    await abrirConcesionados(page, back);
    await page.getByPlaceholder("Buscar por folio, equipo, empleado...").fill("Radio", { timeout: 45_000 });

    await expect(sugerencia(page, /^Buscar Radio en\s*Nombre del equipo$/)).toContainText("2 registros", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar Radio en\s*Empleado$/)).toContainText("Sin resultados");
  });

  // TF-357
  test("elegir Parcial en el buscador filtra por estado exacto", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirConcesionados(page, back);
    // El estado es un enum: con "parc" sale su opción Parcial.
    await page.getByPlaceholder("Buscar por folio, equipo, empleado...").fill("parc", { timeout: 45_000 });
    await sugerencia(page, /^Parcial$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "status_concesion", values: ["parcial"], exact: true });
  });

  // TF-358
  test("el filtro Estatus Devuelto del panel pide solo las devueltas", async ({ page, back }) => {
    await abrirConcesionados(page, back, undefined, conPanel);
    await page.locator("aside").getByRole("button", { name: "Devuelto", exact: true }).click({ timeout: 45_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "status_concesion", values: ["devuelto"], exact: true });
  });

  // TF-359
  test("el filtro Categoría del panel pide solo las concesiones de esa categoría", async ({ page, back }) => {
    await abrirConcesionados(page, back, undefined, conPanel);
    const panel = page.locator("aside").filter({ hasText: "Categoría" });
    // Categoría arranca cerrado.
    await panel.getByRole("button", { name: "Categoría" }).click({ timeout: 45_000 });
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar categoría..." }).click();
    await page.getByRole("option", { name: "Comunicación QA", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "categoria_equipo_concesion", values: ["Comunicación QA"], exact: true });
  });
});
