import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * notas: /dashboard/notas. La lista sale de respuestas guardadas: nota 900-10
 * abierta y 900-11 cerrada. filters.py (notas) se simula porque el candado lo
 * bloquea por nombre. La caseta y la ubicación son las de la sesión de
 * pruebas: se comparan contra el booth-storage de la página. Todas las
 * escrituras se simulan.
 */
const RUTA = "notas";
const CREAR = "notes.py:new_notes";
const ACTUALIZAR = "notes.py:update_note";
const OK = { success: true, response: { data: { status_code: 202, json: {} } } };

const LISTA = "notes.py:get_notes";
const CAMPOS = "notes.py:get_search_fields";
/** Campos del buscador como los arma el back (notas_search_fields). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "note", label: "Nota", type: "text" },
      { key: "estatus", label: "Estatus", type: "enum", options: [{ value: "abierto", label: "Abierto" }, { value: "cerrado", label: "Cerrado" }] },
      { key: "creador_por", label: "Creado por", type: "text" },
      { key: "note_guard", label: "Guardia", type: "text" },
      { key: "note_booth", label: "Caseta", type: "text" },
    ],
  },
};
/** Panel de filtros como lo arma filters.py (get_filters_notas). */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "estatus", label: "Estatus", type: "multiple", options: [{ label: "Abierto", value: "abierto" }, { label: "Cerrado", value: "cerrado" }] },
  { defaultDisplayOpen: false, key: "creador_por", label: "Creado por", type: "multiselect", options: [{ label: "Guardia QA", value: "Guardia QA" }] },
];

/**
 * Abre la lista con las notas guardadas. `ruta` permite entrar con ?status= y
 * `lista` cambia la copia de get_notes (p. ej. para tener dos páginas) y
 * `filtros` llena el panel de filtros.
 */
async function abrirNotas(page: Page, back: Back, ruta = RUTA, lista?: (data: any) => void, filtros: any[] = []) {
  back.simularDesde(RUTA, ["notes__get_notes", "filters__notas"], {
    notes__get_notes: lista ?? (() => {}),
    filters__notas: (data) => data.push(...filtros),
  });
  await abrir(page, ruta);
  await expect(page.getByRole("row").filter({ hasText: "900-10" })).toBeVisible({ timeout: 45_000 });
}

/** Sugerencia del buscador cuyo texto es exactamente `texto`. */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer").filter({ has: page.locator("span").filter({ hasText: texto }) });

/** Abre el panel de filtros (en la vista de tabla es un cajón lateral). */
async function abrirPanel(page: Page) {
  await page.locator("div.fixed > button:has(svg.lucide-sliders-horizontal)").click();
  return page.locator("aside.translate-x-0");
}

/** Fila de la nota con ese folio. */
const fila = (page: Page, folio: string) => page.getByRole("row").filter({ hasText: folio });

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

/** Abre Nueva Nota y escribe la nota y el comentario. */
async function llenarNueva(page: Page) {
  await page.getByRole("button", { name: "Nueva Nota" }).click();
  const modal = page.getByRole("dialog", { name: "Nueva nota" });
  await modal.getByRole("textbox").first().fill("Ronda QA de prueba");
  await modal.locator("textarea").fill("Sin novedad en la ronda");
  return modal;
}

/** Simula la subida a cloud_upload (fuera de scripts/run) y el OCR de las fotos; cuenta las subidas. */
async function simularSubidas(page: Page, back: Back) {
  back.simular("pase_de_acceso_use_api.py:ocr_id", { success: true, response: { data: {} } });
  const subidas = { total: 0 };
  await page.route("**/cloud_upload/**", (route) => {
    subidas.total += 1;
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: "https://f001.backblazeb2.com/file/qa/nota-qa.jpg", file_name: "nota-qa.jpg" }) });
  });
  return subidas;
}

const FOTO = { name: "nota.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") };
const DOC = { name: "nota.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 QA") };

test.describe("notas", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-089
  test("nueva nota manda la nota, el comentario, la caseta y el estatus abierto", async ({ page, back }) => {
    back.simular(CREAR, OK);
    await abrirNotas(page, back);

    const modal = await llenarNueva(page);
    await modal.getByRole("button", { name: "Agregar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(CREAR)[0];
    const caseta = await page.evaluate(() => JSON.parse(localStorage.getItem("booth-storage") ?? "{}").state ?? {});
    expect(body.location).toBe(caseta.location);
    expect(body.area).toBe(caseta.area);
    expect(body.data_notes).toMatchObject({
      note: "Ronda QA de prueba",
      note_comments: ["Sin novedad en la ronda"],
      note_booth: caseta.area,
      note_status: "abierto",
    });
    await expect(modal).toBeHidden();
  });

  // TF-090
  test("si el back rechaza la nota muestra su mensaje", { tag: "@bug-1728" }, async ({ page, back }) => {
    await abrirNotas(page, back);
    await fallarCon(page, "new_notes", "No se encontró el empleado del usuario.");

    const modal = await llenarNueva(page);
    await modal.getByRole("button", { name: "Agregar" }).click();

    // Hoy el hook lee response.data.status_code de una respuesta vacía y truena.
    await expect(page.getByText(/No se encontr. el empleado del usuario/)).toBeVisible({ timeout: 10_000 });
  });

  // TF-091
  test("cerrar nota manda el folio y el estatus cerrado", async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await abrirNotas(page, back);

    await fila(page, "900-10").locator("svg.lucide-check").click();
    const modal = page.getByRole("dialog", { name: "Cerrar Nota" });
    await modal.getByRole("button", { name: "Cerrar nota" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(ACTUALIZAR)[0];
    expect(body.folio).toBe("900-10");
    expect(body.data_update.note_status).toBe("cerrado");
    expect(body.data_update.note_close_date).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  // TF-092
  test("el detalle de una nota cerrada no ofrece cerrarla", { tag: "@bug-1729" }, async ({ page, back }) => {
    await abrirNotas(page, back);

    await fila(page, "900-11").locator("svg.lucide-eye").click();
    const detalle = page.getByRole("dialog", { name: "Puerta norte revisada QA" });
    await expect(detalle.getByText("Se cerró la puerta")).toBeVisible();
    // Hoy el botón sale siempre, aunque la nota ya esté cerrada.
    await expect(detalle.getByRole("button", { name: "Cerrar Nota" })).toHaveCount(0);
  });

  // TF-093
  test("editar sin comentario no agrega un comentario vacío", { tag: "@bug-1730" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await abrirNotas(page, back);

    await fila(page, "900-10").locator("svg.lucide-pencil").click();
    const modal = page.getByRole("dialog", { name: "Editar Nota" });
    await modal.getByRole("button", { name: "Editar", exact: true }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const { folio, data_update } = back.llamadas(ACTUALIZAR)[0];
    expect(folio).toBe("900-10");
    // Hoy manda note_comments [""] y el back agrega una fila de comentario vacía.
    expect(data_update.note_comments ?? []).not.toContain("");
  });

  // TF-104
  test("el rango de fechas del panel se manda a la lista", { tag: "@bug-1741" }, async ({ page, back }) => {
    await abrirNotas(page, back);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    await page.getByRole("combobox").filter({ hasText: /Hoy|Todos|Fecha/ }).first().click();
    await page.getByRole("option", { name: "Personalizado" }).click();
    const desde = page.locator("div.space-y-1").filter({ hasText: "Desde" });
    await desde.getByRole("button").first().click();
    await page.getByRole("grid").getByRole("gridcell", { name: "1", exact: true }).first().click();
    await page.keyboard.press("Escape");

    // La lista se vuelve a pedir con el rango; los conteos del buscador ya mandan dateFrom.
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.filterDate, { timeout: 10_000 }).toBe("range");
    // Hoy la tabla manda dateFrom y dateTo fijos en "" y el back no filtra por fecha.
    expect(back.llamadas(LISTA).at(-1)?.dateFrom).not.toBe("");
  });

  // TF-105
  test("si la lista no carga avisa el error", { tag: "@bug-1740" }, async ({ page, back }) => {
    back.simularDesde(RUTA, ["filters__notas"]);
    await fallarCon(page, "get_notes", "No se pudieron consultar las notas.");
    await abrir(page, RUTA);

    // Hoy la tabla solo dice "No hay registros disponibles..." y el error se pierde.
    await expect(page.getByText(/No se pudieron consultar las notas/)).toBeVisible({ timeout: 45_000 });
  });

  // TF-106
  test("pendientes pide solo las notas abiertas", async ({ page, back }) => {
    await abrirNotas(page, back, `${RUTA}?status=abierto`);

    expect(back.llamadas(LISTA).at(-1)?.status).toBe("abierto");
  });

  // TF-107
  test("siguiente pide la segunda página", async ({ page, back }) => {
    await abrirNotas(page, back, RUTA, (data) => {
      data.total_records = 12;
      data.total_pages = 2;
    });

    await page.getByRole("button", { name: "Siguiente" }).click();

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.offset, { timeout: 10_000 }).toBe(10);
    expect(back.llamadas(LISTA).at(-1)?.limit).toBe(10);
  });

  // TF-108
  test("cerrar desde el detalle de una nota abierta manda el folio y el estatus cerrado", async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await abrirNotas(page, back);

    await fila(page, "900-10").locator("svg.lucide-eye").click();
    const detalle = page.getByRole("dialog", { name: "Ronda sin novedad QA" });
    await detalle.getByRole("button", { name: "Cerrar Nota" }).click();
    const cerrar = page.getByRole("dialog", { name: "Cerrar nota" });
    await cerrar.getByRole("button", { name: "Cerrar nota" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ACTUALIZAR)[0]).toMatchObject({ folio: "900-10", data_update: { note_status: "cerrado" } });
  });

  // TF-214
  test("la paginación muestra el rango real de la página", { tag: "@bug-1889" }, async ({ page, back }) => {
    // 12 notas en páginas de 10: la segunda página trae las 2 guardadas.
    await abrirNotas(page, back, RUTA, (data) => {
      data.total_records = 12;
      data.total_pages = 2;
    });

    await page.getByRole("button", { name: "Siguiente" }).click();
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.offset, { timeout: 10_000 }).toBe(10);

    // Hoy el texto está fijo en "1-{cantidad}" con el tamaño de página: en la página 2 sigue diciendo "1-10 de 12 registros".
    await expect(page.getByText(/de 12 registros/)).toHaveText(/11\s*-\s*12 de 12 registros/);
  });

  // TF-215
  test("una nota nueva sin comentario no manda un comentario vacío", { tag: "@bug-1890" }, async ({ page, back }) => {
    back.simular(CREAR, OK);
    await abrirNotas(page, back);

    await page.getByRole("button", { name: "Nueva Nota" }).click();
    const modal = page.getByRole("dialog", { name: "Nueva nota" });
    await modal.getByRole("textbox").first().fill("Ronda QA sin comentario");
    await modal.getByRole("button", { name: "Agregar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy manda note_comments [""] y el back agrega una fila de comentario vacía (igual que Editar, 2612-1730).
    expect(back.llamadas(CREAR)[0].data_notes.note_comments ?? []).not.toContain("");
  });

  // TF-571
  test("cancelar la nueva nota y volver a abrirla la deja vacía", { tag: "@bug-1970" }, async ({ page, back }) => {
    await abrirNotas(page, back);
    const modal = await llenarNueva(page);
    await modal.getByRole("button", { name: "Cancelar" }).click();
    await expect(modal).toBeHidden();

    await page.getByRole("button", { name: "Nueva Nota" }).click();

    // Hoy el formulario solo se limpia al guardar: sigue la nota que se canceló.
    await expect(modal.getByRole("textbox").first()).toHaveValue("");
    await expect(modal.locator("textarea")).toHaveValue("");
  });

  // TF-265
  test("entrar con action nueva_nota abre el alta", async ({ page, back }) => {
    // Sin abrirNotas: el modal se abre encima de la tabla y la deja oculta.
    back.simularDesde(RUTA, ["notes__get_notes", "filters__notas"]);
    await abrir(page, `${RUTA}?action=nueva_nota`);

    await expect(page.getByRole("dialog", { name: "Nueva nota" })).toBeVisible({ timeout: 45_000 });
  });

  // TF-266
  test("nueva nota con foto manda la foto", async ({ page, back }) => {
    back.simular(CREAR, OK);
    const subidas = await simularSubidas(page, back);
    await abrirNotas(page, back);
    const modal = await llenarNueva(page);

    await modal.locator('input[type="file"]:not([capture])').first().setInputFiles(FOTO);
    await expect.poll(() => subidas.total, { timeout: 10_000 }).toBe(1);
    await modal.getByRole("button", { name: "Agregar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(JSON.stringify(back.llamadas(CREAR)[0].data_notes.note_pic)).toContain("nota-qa.jpg");
  });

  // TF-267
  test("nueva nota con archivo manda el archivo", async ({ page, back }) => {
    back.simular(CREAR, OK);
    const subidas = await simularSubidas(page, back);
    await abrirNotas(page, back);
    const modal = await llenarNueva(page);

    // El último campo de archivo es "Subir un archivo"; los de antes son de la foto.
    await modal.locator('input[type="file"]').last().setInputFiles(DOC);
    await expect.poll(() => subidas.total, { timeout: 10_000 }).toBe(1);
    await modal.getByRole("button", { name: "Agregar" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(JSON.stringify(back.llamadas(CREAR)[0].data_notes.note_file)).toContain("nota-qa.jpg");
  });

  // TF-268
  test("el detalle de una nota muestra su contenido", async ({ page, back }) => {
    await abrirNotas(page, back);

    await fila(page, "900-10").locator("svg.lucide-eye").click();
    const detalle = page.getByRole("dialog", { name: "Ronda sin novedad QA" });
    await expect(detalle.getByText("Todo en orden")).toBeVisible({ timeout: 10_000 });
    await expect(detalle.getByText("Creado", { exact: true }).locator("xpath=following::p[1]")).toHaveText("2026-12-01 10:00:00");
    await expect(detalle.getByText("Reporta", { exact: true }).locator("xpath=following::p[1]")).toHaveText("Guardia QA");
  });

  // TF-269
  test("cancelar en cerrar nota no manda nada", async ({ page, back }) => {
    back.simular(ACTUALIZAR, OK);
    await abrirNotas(page, back);

    await fila(page, "900-10").locator("svg.lucide-check").click();
    const modal = page.getByRole("dialog", { name: "Cerrar Nota" });
    await modal.getByRole("button", { name: "Cancelar" }).click();

    await expect(modal).toBeHidden({ timeout: 10_000 });
    await page.waitForTimeout(1_000);
    expect(back.llamadas(ACTUALIZAR)).toHaveLength(0);
  });

  // TF-313
  test("elegir Nota en el buscador filtra por el texto de la nota", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirNotas(page, back);
    await page.getByPlaceholder("Buscar por nota, folio, guardia...").fill("Ronda");
    await sugerencia(page, /^Buscar Ronda en\s*Nota$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "note", values: ["Ronda"], exact: false });
  });

  // TF-314
  test("las sugerencias del buscador muestran cuántas notas darían", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("notes.py:get_search_counts", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "note" ? 1 : 0)) },
    }));
    await abrirNotas(page, back);
    await page.getByPlaceholder("Buscar por nota, folio, guardia...").fill("Ronda");

    await expect(sugerencia(page, /^Buscar Ronda en\s*Nota$/)).toContainText("1 registro", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar Ronda en\s*Folio$/)).toContainText("Sin resultados");
  });

  // TF-315
  test("elegir Cerrado en el buscador filtra por estatus exacto", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirNotas(page, back);
    // El estatus es un enum: con "cerr" sale su opción Cerrado debajo de "Buscar cerr en Estatus".
    await page.getByPlaceholder("Buscar por nota, folio, guardia...").fill("cerr");
    await sugerencia(page, /^Cerrado$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "estatus", values: ["cerrado"], exact: true });
  });

  // TF-316
  test("el filtro Estatus Cerrado del panel pide solo las cerradas", async ({ page, back }) => {
    await abrirNotas(page, back, RUTA, undefined, FILTROS_PANEL);
    const panel = await abrirPanel(page);
    await panel.getByRole("button", { name: "Cerrado", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "estatus", values: ["cerrado"], exact: true });
  });

  // TF-317
  test("el filtro Creado por del panel pide solo las notas de ese guardia", async ({ page, back }) => {
    await abrirNotas(page, back, RUTA, undefined, FILTROS_PANEL);
    const panel = await abrirPanel(page);
    // Creado por arranca cerrado.
    await panel.getByRole("button", { name: "Creado por" }).click();
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar creado por..." }).click();
    await page.getByRole("option", { name: "Guardia QA", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "creador_por", values: ["Guardia QA"], exact: true });
  });
});
