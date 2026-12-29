import { test, expect, abrir } from "../support/fixtures";
import type { Locator, Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * articulos · perdidos: la pestaña Perdidos de /dashboard/articulos. La lista
 * sale de respuestas guardadas (artículo 100-1 pendiente y 100-2 entregado),
 * igual que los catálogos del alta (ubicación, área, lockers, empleados y
 * tipos de artículo). Los filtros de las tres pestañas se simulan porque el
 * candado los bloquea por nombre. Todas las escrituras se simulan.
 */
const RUTA = "articulos";
const CREAR = "articulos_perdidos.py:nuevo_articulo";
const ACTUALIZAR = "articulos_perdidos.py:update_article";
const OK = { success: true, response: { data: { status_code: 201, json: {} } } };

/** Abre la pestaña Perdidos con la lista y los catálogos guardados. */
async function abrirPerdidos(page: Page, back: Back, ruta = "articulos?tab=perdidos", cambios: Record<string, (data: any) => void> = {}) {
  back.simularDesde(RUTA, [
    "articulos_perdidos__get_articles",
    "filters__perdidos",
    "filters__paqueteria",
    "filters__concesionados",
    "pase_de_acceso__catalogos_pase_location",
    "pase_de_acceso__catalogos_pase_area",
    "gafetes_lockers__get_lockers",
    "incidencias_sdk__catalogo_area_empleado",
  ], cambios);
  // Sin tipo regresa categorías; con tipo, los artículos de esa categoría.
  back.simular("articulos_perdidos.py:catalogo_tipo_articulo", (body: any) => ({
    success: true,
    response: { data: body.tipo ? ["Celular QA"] : ["Electrónicos QA"] },
  }));
  await abrir(page, ruta);
  await expect(page.getByRole("button", { name: "Nuevo Artículo Perdido" })).toBeVisible({ timeout: 45_000 });
}

const LISTA = "articulos_perdidos.py:get_articles";
const CAMPOS = "articulos_perdidos.py:get_search_fields";
/** Campos del buscador como los arma el back (perdidos_search_fields). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "articulo_perdido", label: "Nombre", type: "text" },
      { key: "articulo", label: "Artículo", type: "text" },
      { key: "categoria", label: "Categoría", type: "text" },
      { key: "estatus_p", label: "Estatus", type: "enum", options: [{ value: "pendiente", label: "Pendiente" }, { value: "entregado", label: "Entregado" }] },
      { key: "color", label: "Color", type: "text" },
      { key: "area_paqueteria", label: "Área", type: "text" },
      { key: "descripcion", label: "Descripción", type: "text" },
    ],
  },
};
const FOTO = { name: "articulo.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") };
const FOTO_URL = "https://f001.backblazeb2.com/file/qa/articulo-qa.jpg";

/** Panel de filtros como lo arma filters.py (get_filters_perdidos). */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "estatus_p", label: "Estatus", type: "multiple", options: [{ label: "Pendiente", value: "pendiente" }, { label: "Entregado", value: "entregado" }] },
  { defaultDisplayOpen: false, key: "categoria", label: "Categoría", type: "multiselect", options: [{ label: "Electrónicos QA", value: "Electrónicos QA" }] },
];
const conPanel = { filters__perdidos: (data: any[]) => data.push(...FILTROS_PANEL) };

/** Sugerencia del buscador cuyo texto es exactamente `texto`. */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer").filter({ has: page.locator("span").filter({ hasText: texto }) });

/** Simula la subida de fotos (cloud_upload, fuera de scripts/run) y cuenta las subidas. */
async function simularSubidas(page: Page) {
  const subidas = { total: 0 };
  await page.route("**/cloud_upload/**", (route) => {
    subidas.total += 1;
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: FOTO_URL, file_name: "articulo-qa.jpg" }) });
  });
  return subidas;
}

/** Áreas distintas por ubicación, como las regresa catalogos_pase_area. */
function areasPorUbicacion(back: Back) {
  back.simular("pase_de_acceso.py:catalogos_pase_area", (body: any) => ({
    success: true,
    response: { data: { areas_by_location: body.location === "Planta Durango" ? ["Andén Durango QA"] : ["Recepción QA"] } },
  }));
}

/** Así contesta el runner cuando el script lanza una excepción (HTTP 400). `llave` = "script.py:option". */
async function fallarCon(page: Page, llave: string, mensaje: string) {
  await page.route("**/scripts/run/", async (route) => {
    const body = route.request().postDataJSON() ?? {};
    if (`${body.script_name}:${body.option}` !== llave) return route.fallback();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: [mensaje] } } }),
    });
  });
}

/** Elige `opcion` en el select del campo `etiqueta` dentro de `modal`. */
async function elegir(page: Page, modal: Locator, etiqueta: string, opcion: string) {
  const campo = modal.locator("div").filter({ has: page.getByText(etiqueta, { exact: true }) }).filter({ has: page.getByRole("combobox") }).last();
  await campo.getByRole("combobox").click();
  await page.getByRole("option", { name: opcion, exact: true }).click();
}

/** Abre el alta y llena lo obligatorio (artículo, color, resguardo) con ubicación y área. */
async function llenarAlta(page: Page) {
  await page.getByRole("button", { name: "Nuevo Artículo Perdido" }).click();
  const modal = page.getByRole("dialog", { name: "Crear Artículo Perdido" });
  await elegir(page, modal, "Ubicación", "Planta Monterrey");
  await elegir(page, modal, "Área", "Recepción QA");
  await elegir(page, modal, "Área de resguardo", "Locker QA 1 - Recepción QA");
  await modal.getByPlaceholder("Nombre del artículo").fill("Celular de prueba");
  await elegir(page, modal, "Tipo de artículo", "Electrónicos QA");
  await elegir(page, modal, "Artículo", "Celular QA");
  await elegir(page, modal, "Color", "Azul");
  return modal;
}

test.describe("articulos · perdidos", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-074
  test("crear con quien entrega interno manda quien_entrega interno", { tag: "@bug-1718" }, async ({ page, back }) => {
    back.simular(CREAR, OK);
    await abrirPerdidos(page, back);

    const modal = await llenarAlta(page);
    await modal.getByRole("button", { name: "Interno", exact: true }).click();
    await elegir(page, modal, "Quien entrega (Interno)", "Empleado QA");
    await modal.getByRole("button", { name: "Crear Artículo" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { data_article } = back.llamadas(CREAR)[0];
    expect(data_article.quien_entrega_interno).toBe("Empleado QA");
    // Hoy los botones Interno / Externo no cambian el campo: siempre va "externo".
    expect(data_article.quien_entrega).toBe("interno");
  });

  // TF-075
  test("crear con quien entrega externo manda el artículo completo", async ({ page, back }) => {
    back.simular(CREAR, OK);
    await abrirPerdidos(page, back);

    const modal = await llenarAlta(page);
    await modal.getByRole("button", { name: "Externo", exact: true }).click();
    await modal.getByPlaceholder("Nombre de quien entrega").fill("Visitante QA");
    await modal.getByRole("button", { name: "Crear Artículo" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { data_article } = back.llamadas(CREAR)[0];
    expect(data_article).toMatchObject({
      ubicacion_perdido: "Planta Monterrey",
      area_perdido: "Recepción QA",
      // El select muestra "Locker QA 1 - Recepción QA" pero se manda el locker_id, no el _id.
      locker_perdido: "Locker QA 1",
      articulo_perdido: "Celular de prueba",
      tipo_articulo_perdido: "Electrónicos QA",
      articulo_seleccion: "Celular QA",
      color_perdido: "Azul",
      quien_entrega: "externo",
      quien_entrega_externo: "Visitante QA",
      estatus_perdido: "pendiente",
    });
    expect(data_article.date_hallazgo_perdido).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  // TF-076
  test("devolver como donado manda el estatus donado", { tag: "@bug-1530" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await abrirPerdidos(page, back);

    // Vista de tabla: el botón con el ícono de hoja (no tiene nombre).
    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "100-1" }).getByTitle("Devolver Artículo").click();
    const modal = page.getByRole("dialog", { name: "Devolver Artículo Perdido" });
    await modal.getByPlaceholder("Nombre de quien recibe...").fill("Recibe QA");
    await modal.getByPlaceholder("Teléfono...").fill("8112345678");
    await modal.getByRole("button", { name: "Donado", exact: true }).click();
    await modal.getByRole("button", { name: "Devolver artículo" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(ACTUALIZAR)[0];
    expect(body.folio).toBe("100-1");
    // El back (update_article_lost) solo reconoce "donado" en minúscula.
    expect(body.data_article_update.estatus_perdido).toBe("donado");
  });

  // TF-077
  test("un artículo entregado no ofrece devolverlo otra vez", { tag: "@bug-1719" }, async ({ page, back }) => {
    await abrirPerdidos(page, back);

    await page.locator("button:has(svg.lucide-sheet)").click();
    const entregado = page.getByRole("row").filter({ hasText: "100-2" });
    await expect(entregado).toBeVisible();
    await expect(entregado.getByTitle("Devolver Artículo")).toHaveCount(0);
  });

  // TF-078
  test("si el back rechaza el artículo muestra su mensaje", { tag: "@bug-1720" }, async ({ page, back }) => {
    const mensaje = "El locker seleccionado ya no está disponible.";
    await abrirPerdidos(page, back);
    // Así contesta el runner cuando el script lanza una excepción (HTTP 400).
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "nuevo_articulo") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: [mensaje] } } }),
      });
    });

    const modal = await llenarAlta(page);
    await modal.getByRole("button", { name: "Externo", exact: true }).click();
    await modal.getByPlaceholder("Nombre de quien entrega").fill("Visitante QA");
    await modal.getByRole("button", { name: "Crear Artículo" }).click();

    // Hoy el hook lee response.data.status_code de una respuesta vacía y truena.
    await expect(page.getByText(mensaje)).toBeVisible({ timeout: 10_000 });
  });

  // TF-119
  test("al cambiar la ubicación del alta no se queda el área de la anterior", { tag: "@bug-1744" }, async ({ page, back }) => {
    back.simular(CREAR, OK);
    await abrirPerdidos(page, back);
    areasPorUbicacion(back);

    await page.getByRole("button", { name: "Nuevo Artículo Perdido" }).click();
    const modal = page.getByRole("dialog", { name: "Crear Artículo Perdido" });
    await elegir(page, modal, "Ubicación", "Planta Monterrey");
    await elegir(page, modal, "Área", "Recepción QA");
    await elegir(page, modal, "Ubicación", "Planta Durango");
    await elegir(page, modal, "Área de resguardo", "Locker QA 1 - Recepción QA");
    await modal.getByPlaceholder("Nombre del artículo").fill("Celular de prueba");
    await elegir(page, modal, "Tipo de artículo", "Electrónicos QA");
    await elegir(page, modal, "Artículo", "Celular QA");
    await elegir(page, modal, "Color", "Azul");
    await modal.getByRole("button", { name: "Externo", exact: true }).click();
    await modal.getByPlaceholder("Nombre de quien entrega").fill("Visitante QA");
    await modal.getByRole("button", { name: "Crear Artículo" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { data_article } = back.llamadas(CREAR)[0];
    expect(data_article.ubicacion_perdido).toBe("Planta Durango");
    // Hoy el área de Planta Monterrey se queda y se manda con Planta Durango.
    expect(data_article.area_perdido).not.toBe("Recepción QA");
  });

  // TF-120
  test("después de elegir una categoría tipo de artículo sigue listando categorías", { tag: "@bug-1745" }, async ({ page, back }) => {
    await abrirPerdidos(page, back);

    await page.getByRole("button", { name: "Nuevo Artículo Perdido" }).click();
    const modal = page.getByRole("dialog", { name: "Crear Artículo Perdido" });
    await elegir(page, modal, "Tipo de artículo", "Electrónicos QA");
    await expect.poll(() => back.llamadas("articulos_perdidos.py:catalogo_tipo_articulo").some((b) => b.tipo), { timeout: 10_000 }).toBe(true);

    const tipo = modal.locator("div").filter({ has: page.getByText("Tipo de artículo", { exact: true }) }).filter({ has: page.getByRole("combobox") }).last();
    await tipo.getByRole("combobox").click();
    // Hoy "Tipo de artículo" y "Artículo" comparten la lista: ya solo salen los artículos.
    await expect(page.getByRole("option", { name: "Electrónicos QA", exact: true })).toBeVisible();
  });

  // TF-121
  test("editar con otra ubicación manda la ubicación nueva", { tag: "@bug-1746" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await abrirPerdidos(page, back);
    areasPorUbicacion(back);

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "100-1" }).getByTitle("Editar Artículo").click();
    const modal = page.getByRole("dialog", { name: "Editar Artículo Perdido" });
    await expect(modal.getByPlaceholder("Nombre del artículo")).toHaveValue("Celular de prueba", { timeout: 15_000 });
    await elegir(page, modal, "Ubicación", "Planta Durango");
    await elegir(page, modal, "Área", "Andén Durango QA");
    await modal.getByRole("button", { name: "Editar artículo" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const { folio, data_article_update } = back.llamadas(ACTUALIZAR)[0];
    expect(folio).toBe("100-1");
    // Hoy al cambiar la ubicación el formulario se reinicia y manda la ubicación original.
    expect(data_article_update).toMatchObject({ ubicacion_perdido: "Planta Durango", area_perdido: "Andén Durango QA" });
  });

  // TF-122
  test("devolver sin foto ni identificación no deja guardar", { tag: "@bug-1747" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await abrirPerdidos(page, back);

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "100-1" }).getByTitle("Devolver Artículo").click();
    const modal = page.getByRole("dialog", { name: "Devolver Artículo Perdido" });
    await modal.getByPlaceholder("Nombre de quien recibe...").fill("Recibe QA");
    await modal.getByPlaceholder("Teléfono...").fill("8112345678");
    await modal.getByRole("button", { name: "Entregado", exact: true }).click();
    await modal.getByRole("button", { name: "Devolver artículo" }).click();

    // Hoy la validación revisa la lista de fotos vacía como si tuviera algo y se guarda.
    await expect(modal.getByText("Foto es un campo requerido.")).toBeVisible({ timeout: 10_000 });
    expect(back.llamadas(ACTUALIZAR)).toHaveLength(0);
  });

  // TF-123
  test("si la lista no carga el aviso dice el error del back", { tag: "@bug-1748" }, async ({ page, back }) => {
    back.simularDesde(RUTA, ["filters__perdidos", "filters__paqueteria", "filters__concesionados"]);
    // articulos_perdidos.py corre en addons: cualquier excepción llega como HTTP 400 del runner.
    await fallarCon(page, "articulos_perdidos.py:get_articles", "No se pudieron consultar los artículos perdidos.");
    await abrir(page, "articulos?tab=perdidos");

    // Primero que salga algún aviso; luego que traiga el mensaje del back (si no, el error muestra el texto real).
    const aviso = page.locator("[data-sonner-toast]").first();
    await expect(aviso).toBeVisible({ timeout: 45_000 });
    await expect(aviso).toContainText(/No se pudieron consultar los art.culos perdidos/);
  });

  // TF-236
  test("pendientes, entregados y todos piden los artículos con su estatus", async ({ page, back }) => {
    await abrirPerdidos(page, back, "articulos?tab=articulos_perdidos&status=pendiente");
    await expect.poll(() => back.llamadas(LISTA).map((b) => b.status), { timeout: 10_000 }).toContain("pendiente");

    await abrir(page, "articulos?tab=articulos_perdidos&status=entregado");
    await expect.poll(() => back.llamadas(LISTA).map((b) => b.status), { timeout: 45_000 }).toContain("entregado");

    const antes = back.llamadas(LISTA).length;
    await abrir(page, "articulos?tab=articulos_perdidos");
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(antes);
    expect(back.llamadas(LISTA).at(-1).status).toBe("");
  });

  // TF-237
  test("siguiente página pide los artículos perdidos que siguen", async ({ page, back }) => {
    await abrirPerdidos(page, back, undefined, {
      articulos_perdidos__get_articles: (data) => Object.assign(data, { total_records: 30, total_pages: 2, actual_page: 1 }),
    });

    await page.getByRole("button", { name: "Siguiente", exact: true }).click();
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.skip, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(LISTA).at(-1)).toMatchObject({ limit: 25 });
  });

  // TF-238
  test("el detalle de un artículo entregado muestra la entrega", async ({ page, back }) => {
    await abrirPerdidos(page, back, undefined, {
      articulos_perdidos__get_articles: (data) => {
        data.records[1].recibe_perdido = "Recibe QA";
      },
    });

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "100-2" }).getByTitle("Ver Artículo", { exact: true }).click();
    const detalle = page.getByRole("dialog").filter({ hasText: "Fecha hallazgo" });
    // Cada dato es una etiqueta seguida de su valor.
    const valor = (etiqueta: string) => detalle.getByText(etiqueta, { exact: true }).locator("xpath=following::p[1]");
    await expect(valor("Artículo")).toHaveText("Llaves QA", { timeout: 10_000 });
    await expect(valor("Locker")).toHaveText("Locker QA 1");
    await expect(valor("Fecha hallazgo")).toHaveText("2026-11-27 09:00:00");
    await expect(valor("Fecha entrega")).toHaveText("2026-11-28 12:00:00");
    await expect(valor("Recibe")).toHaveText("Recibe QA");
  });

  // TF-239
  test("devolver con foto e identificación manda quién recibe y sus fotos", async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    back.simular("pase_de_acceso_use_api.py:ocr_id", { success: true, response: { data: {} } });
    const subidas = await simularSubidas(page);
    await abrirPerdidos(page, back);

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "100-1" }).getByTitle("Devolver Artículo").click();
    const modal = page.getByRole("dialog", { name: "Devolver Artículo Perdido" });
    const archivos = modal.locator('input[type="file"]:not([capture])');
    await archivos.nth(0).setInputFiles(FOTO);
    await expect.poll(() => subidas.total, { timeout: 10_000 }).toBe(1);
    await archivos.nth(1).setInputFiles(FOTO);
    await expect.poll(() => subidas.total, { timeout: 10_000 }).toBe(2);
    await modal.getByPlaceholder("Nombre de quien recibe...").fill("Recibe QA");
    await modal.getByPlaceholder("Teléfono...").fill("8112345678");
    await modal.getByRole("button", { name: "Devolver artículo" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const { folio, data_article_update } = back.llamadas(ACTUALIZAR)[0];
    expect(folio).toBe("100-1");
    expect(data_article_update).toMatchObject({
      estatus_perdido: "entregado",
      recibe_perdido: "Recibe QA",
      telefono_recibe_perdido: "8112345678",
      foto_recibe_perdido: [{ file_url: FOTO_URL, file_name: "articulo-qa.jpg" }],
      identificacion_recibe_perdido: [{ file_url: FOTO_URL, file_name: "articulo-qa.jpg" }],
    });
    await expect(page.getByText("Devolución registrada correctamente.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-240
  test("crear con fotografía del artículo manda la foto", async ({ page, back }) => {
    back.simular(CREAR, OK);
    back.simular("pase_de_acceso_use_api.py:ocr_id", { success: true, response: { data: {} } });
    const subidas = await simularSubidas(page);
    await abrirPerdidos(page, back);

    const modal = await llenarAlta(page);
    await modal.locator('input[type="file"]:not([capture])').first().setInputFiles(FOTO);
    await expect.poll(() => subidas.total, { timeout: 10_000 }).toBe(1);
    await modal.getByRole("button", { name: "Externo", exact: true }).click();
    await modal.getByPlaceholder("Nombre de quien entrega").fill("Visitante QA");
    await modal.getByRole("button", { name: "Crear Artículo" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_article.foto_perdido).toEqual([{ file_url: FOTO_URL, file_name: "articulo-qa.jpg" }]);
  });

  // TF-568
  test("un artículo sin foto se muestra en la tabla", { tag: "@bug-1968" }, async ({ page, back }) => {
    // Si la tabla truena, la app reporta el error con log_client_error.
    back.simular("pase_de_acceso_use_api.py:log_client_error", { success: true, response: { data: {} } });
    await abrirPerdidos(page, back, undefined, {
      articulos_perdidos__get_articles: (data) => { delete data.records[0].foto_perdido; },
    });

    await page.locator("button:has(svg.lucide-sheet)").click();

    // Hoy la columna Fotografía lee foto_perdido.length sin revisar que exista y la tabla truena.
    await expect(page.getByRole("row").filter({ hasText: "100-1" })).toBeVisible({ timeout: 10_000 });
  });

  // TF-569
  test("si el back rechaza la edición el modal se queda abierto", { tag: "@bug-1720" }, async ({ page, back }) => {
    await abrirPerdidos(page, back);
    // Así contesta el runner cuando el script lanza una excepción (HTTP 400).
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "update_article") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: ["Edición QA rechazada"] } } }),
      });
    });

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "100-1" }).getByTitle("Editar Artículo").click();
    const modal = page.getByRole("dialog", { name: "Editar Artículo Perdido" });
    await expect(modal.getByPlaceholder("Nombre del artículo")).toHaveValue("Celular de prueba", { timeout: 15_000 });
    await modal.getByRole("button", { name: "Editar artículo" }).click();

    await expect(page.locator('[data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 10_000 });
    // Hoy un efecto cierra el modal en cuanto termina la llamada, aunque haya fallado.
    await page.waitForTimeout(1_000);
    await expect(modal).toBeVisible();
  });

  // TF-570
  test("editar sin color no dice que falta el comentario", { tag: "@bug-1969" }, async ({ page, back }) => {
    await abrirPerdidos(page, back, undefined, {
      articulos_perdidos__get_articles: (data) => { data.records[0].color_perdido = ""; },
    });

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "100-1" }).getByTitle("Editar Artículo").click();
    const modal = page.getByRole("dialog", { name: "Editar Artículo Perdido" });
    await expect(modal.getByPlaceholder("Nombre del artículo")).toHaveValue("Celular de prueba", { timeout: 15_000 });
    await modal.getByRole("button", { name: "Editar artículo" }).click();

    await expect(modal.getByText(/obligatorio/).first()).toBeVisible({ timeout: 10_000 });
    // Hoy el esquema de Editar usa "Comentario es obligatorio" para Artículo y Color.
    await expect(modal.getByText("Comentario es obligatorio")).toHaveCount(0);
  });

  // TF-327
  test("elegir Artículo en el buscador filtra por el artículo", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirPerdidos(page, back);
    await page.getByPlaceholder("Buscar por folio, artículo, categoría...").fill("Celular");
    await sugerencia(page, /^Buscar Celular en\s*Artículo$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "articulo", values: ["Celular"], exact: false });
  });

  // TF-328
  test("las sugerencias del buscador muestran cuántos artículos darían", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("articulos_perdidos.py:get_search_counts", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "articulo" ? 4 : 0)) },
    }));
    await abrirPerdidos(page, back);
    await page.getByPlaceholder("Buscar por folio, artículo, categoría...").fill("Celular");

    await expect(sugerencia(page, /^Buscar Celular en\s*Artículo$/)).toContainText("4 registros", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar Celular en\s*Categoría$/)).toContainText("Sin resultados");
  });

  // TF-329
  test("el filtro Estatus Entregado del panel pide solo los entregados", async ({ page, back }) => {
    await abrirPerdidos(page, back, undefined, conPanel);
    await page.locator("aside").getByRole("button", { name: "Entregado", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "estatus_p", values: ["entregado"], exact: true });
  });

  // TF-330
  test("el filtro Categoría del panel pide solo los artículos de esa categoría", async ({ page, back }) => {
    await abrirPerdidos(page, back, undefined, conPanel);
    const panel = page.locator("aside").filter({ hasText: "Categoría" });
    // Categoría arranca cerrado.
    await panel.getByRole("button", { name: "Categoría" }).click();
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar categoría..." }).click();
    await page.getByRole("option", { name: "Electrónicos QA", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "categoria", values: ["Electrónicos QA"], exact: true });
  });
});
