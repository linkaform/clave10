import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * fallas: /dashboard/incidencias?tab=falla (misma página que Incidencias). La
 * lista, los catálogos y las áreas salen de respuestas guardadas: falla
 * FAL-QA-1 abierta en "Caseta QA" de "Planta QA" (booth-storage), reportada
 * por "Guardia QA". Los filtros (fallas e incidencias) se simulan porque el
 * candado los bloquea por nombre. Todas las escrituras se simulan. fallas.py
 * corre en addons: si el script lanza una excepción el runner responde 400.
 */
const RUTA = "fallas";
const UBICACION = "Planta QA";
const CASETA = "Caseta QA";
const CREAR = "fallas.py:new_failure";
const SEGUIMIENTO = "fallas.py:update_failure_seguimiento";
const EDITAR = "fallas.py:update_failure";
const ELIMINAR = "fallas.py:delete_failure";
const AREAS = "pase_de_acceso.py:catalogos_pase_area";
const LISTA = "fallas.py:get_failures";
/** Campos del buscador como los arma el back (fallas_search_fields). */
const CAMPOS_BUSCADOR = [
  { key: "folio", label: "Folio", type: "text" },
  { key: "tipo_falla", label: "Falla", type: "text" },
  { key: "estatus_falla", label: "Estatus", type: "enum", options: [{ value: "abierto", label: "Abierto" }, { value: "resuelto", label: "Resuelto" }] },
  { key: "reportado_por", label: "Reportado por", type: "text" },
  { key: "area", label: "Área", type: "text" },
  { key: "falla_comentarios", label: "Comentarios", type: "text" },
];
/** Panel de filtros como lo arma filters.py (get_filters_fallas). */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "estatus_falla", label: "Estatus", type: "multiple", options: [{ label: "Abierto", value: "abierto" }, { label: "Resuelto", value: "resuelto" }] },
  { defaultDisplayOpen: false, key: "reportado_por", label: "Reportado por", type: "multiselect", options: [{ label: "Guardia QA", value: "Guardia QA" }] },
  { defaultDisplayOpen: true, key: "tipo_falla", label: "Falla", type: "multiselect", options: [{ label: "Eléctrica QA", value: "Eléctrica QA" }] },
  { defaultDisplayOpen: false, key: "area", label: "Lugar de la falla", type: "multiselect", options: [{ label: CASETA, value: CASETA }] },
];
const conPanel = { filters__fallas: (data: any[]) => data.push(...FILTROS_PANEL) };
const conBuscador = { fallas__get_search_fields: (data: any[]) => data.push(...CAMPOS_BUSCADOR) };
const CREADA = { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000e2" } } } };

/** Simula las lecturas, fija la caseta y abre la ruta (con o sin ?action). */
async function abrirFallas(page: Page, back: Back, ruta = `incidencias?tab=falla`, cambios: Record<string, (data: any) => void> = {}) {
  back.simularDesde(RUTA, [
    "fallas__get_failures",
    "fallas__get_search_fields",
    "fallas__catalogo_fallas",
    "fallas__catalogo_area_empleado_apoyo",
    "filters__fallas",
    "filters__incidencias",
    "incidencias_sdk__get_incidences",
    "pase_de_acceso__catalogos_pase_area",
    "pase_de_acceso__catalogos_pase_location",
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

/** Sugerencia del buscador cuyo texto es exactamente `texto`. */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer").filter({ has: page.locator("span").filter({ hasText: texto }) });

/** Pasa a la vista de tabla y abre "Información de la Falla" de FAL-QA-1. */
async function verFalla(page: Page) {
  await page.locator("button:has(svg.lucide-sheet)").click();
  await page.getByRole("row").filter({ hasText: "FAL-QA-1" }).getByTitle("Información de la Falla").click();
}

/** Abre Crear falla con la ubicación de la caseta y llena Reporta y Descripción. */
async function llenarAlta(page: Page, back: Back) {
  await abrirFallas(page, back, "incidencias?tab=falla&action=nueva_falla");
  const modal = page.getByRole("dialog", { name: "Crear falla" });
  // react-select: el input tapa el placeholder, el clic va al control.
  await modal.locator("div[class*='-control']").filter({ has: page.getByText("Reporta", { exact: true }) }).click();
  await page.getByRole("option", { name: "Guardia QA", exact: true }).click();
  await modal.getByPlaceholder("Texto").fill("Lámpara fundida en la caseta QA");
  return modal;
}

/** Abre el seguimiento de FAL-QA-1 con el icono Cerrar Falla de la fila y llena la fecha y la acción. */
async function seguimientoDesdeFila(page: Page, back: Back) {
  await abrirFallas(page, back);
  await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
  await page.getByRole("row").filter({ hasText: "FAL-QA-1" }).getByTitle("Cerrar Falla").click();
  const modal = page.getByRole("dialog", { name: "Seguimiento Falla" });
  await modal.getByRole("button", { name: /mm \/ dd/ }).click();
  await page.getByRole("gridcell", { name: "1", exact: true }).first().click();
  await page.keyboard.press("Escape");
  await modal.getByPlaceholder("Acción realizada...").fill("Se cambió la lámpara QA");
  return modal;
}

test.describe("fallas", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-143
  test("crear falla manda la ubicación, quién reporta, la descripción y el estatus abierto", async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    const modal = await llenarAlta(page, back);
    await modal.getByRole("button", { name: "Crear falla" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { data_failure } = back.llamadas(CREAR)[0];
    expect(data_failure).toMatchObject({
      falla_ubicacion: UBICACION,
      falla_reporta_nombre: "Guardia QA",
      falla_comentarios: "Lámpara fundida en la caseta QA",
      falla_estatus: "abierto",
      falla_grupo_seguimiento: [],
    });
    expect(data_failure.falla_fecha_hora).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  // TF-144
  test("si linkaform rechaza la falla el modal se queda abierto con lo capturado", { tag: "@bug-1762" }, async ({ page, back }) => {
    // Así regresa post_forms_answers cuando LinkaForm rechaza el registro.
    back.simular(CREAR, { success: true, response: { data: { status_code: 400, json: { error: "Registro QA rechazado" } } } });
    const modal = await llenarAlta(page, back);
    await modal.getByRole("button", { name: "Crear falla" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // El cierre llega un render después del aviso (efecto sobre isLoading): se da un segundo antes de revisar.
    await expect(page.getByText("Creando falla...")).toHaveCount(0);
    await page.waitForTimeout(1_000);
    // Hoy el modal se cierra al terminar la llamada aunque falle y se pierde lo capturado.
    expect(await modal.count()).toBe(1);
    await expect(modal.getByPlaceholder("Texto")).toHaveValue("Lámpara fundida en la caseta QA");
  });

  // TF-145
  test("si la lista no carga avisa el error", { tag: "@bug-1763" }, async ({ page, back }) => {
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "get_failures") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: ["No se pudo consultar las fallas QA."] } } }),
      });
    });
    await abrirFallas(page, back);

    // Hoy la lista sale vacía ("No se encontraron registros") sin ningún aviso.
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 45_000 });
    await expect(page.locator("[data-sonner-toast]").first()).toContainText(/No se pudo consultar las fallas QA/);
  });

  // TF-146
  test("agregar seguimiento desde el detalle lo manda al back", { tag: "@bug-1764" }, async ({ page, back }) => {
    back.simular(SEGUIMIENTO, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirFallas(page, back);

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "FAL-QA-1" }).getByTitle("Información de la Falla").click();
    await page.getByRole("button", { name: "Seguimientos fallas" }).click();
    const modal = page.getByRole("dialog", { name: "Seguimiento Falla" });
    await modal.getByRole("button", { name: /mm \/ dd/ }).click();
    await page.getByRole("gridcell", { name: "1", exact: true }).first().click();
    await page.keyboard.press("Escape");
    await modal.getByPlaceholder("Acción realizada...").fill("Se cambió la lámpara QA");
    await modal.getByRole("button", { name: "Agregar", exact: true }).click();

    // Hoy la llamada está comentada: no manda nada y dice "Seguimiento agregado correctamente".
    await expect.poll(() => back.llamadas(SEGUIMIENTO).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(SEGUIMIENTO)[0]).toMatchObject({ folio: "FAL-QA-1" });
  });

  // TF-147
  test("recargar después de elegir la pestaña fallas sigue en fallas", { tag: "@bug-1765" }, async ({ page, back }) => {
    await abrirFallas(page, back, "incidencias");

    await page.getByRole("tab", { name: "Fallas", exact: true }).click();
    await expect(page.getByRole("button", { name: "Nueva Falla" })).toBeVisible({ timeout: 45_000 });
    await page.reload();

    // Hoy el clic deja ?tab=fallas y la página solo reconoce "falla": abre Incidencias.
    await expect(page.getByRole("button", { name: "Nueva Falla" })).toBeVisible({ timeout: 45_000 });
  });

  // TF-222
  test("en nueva falla elegir otra ubicación pide las áreas de esa ubicación", { tag: "@bug-1896" }, async ({ page, back }) => {
    await abrirFallas(page, back, "incidencias?tab=falla&action=nueva_falla", {
      pase_de_acceso__catalogos_pase_location: (data) => {
        data.ubicaciones_user.push("Planta Norte QA");
      },
    });
    const modal = page.getByRole("dialog", { name: "Crear falla" });
    await modal.locator("div[class*='-control']").filter({ has: page.getByText("Ubicación", { exact: true }) }).click();
    const otra = page.getByRole("option").filter({ hasNotText: UBICACION }).first();
    await expect(otra).toBeVisible({ timeout: 10_000 });
    const nombre = (await otra.textContent())!.trim();
    await otra.click();

    // Hoy elegir la ubicación no cambia la que usa el catálogo de áreas: solo se piden las de la caseta.
    await expect.poll(() => back.llamadas(AREAS).map((b) => b.location), { timeout: 10_000 }).toContain(nombre);
  });

  // TF-223
  test("si el catálogo de fallas no carga el editor no se queda cargando", { tag: "@bug-1897" }, async ({ page, back }) => {
    await abrirFallas(page, back);
    await verFalla(page);
    // Red caída al pedir el catálogo al abrir el editor.
    await page.route("**/scripts/run/", (route) =>
      route.request().postDataJSON()?.option === "catalogo_fallas" ? route.abort("connectionfailed") : route.fallback(),
    );
    await page.getByRole("button", { name: "Editar Falla", exact: true }).click();

    await expect(page.getByText("Error al cargar catálogo de fallas, intenta de nuevo.")).toBeVisible({ timeout: 10_000 });
    // Hoy el catch regresa [], truena al leer [].response.data y el spinner nunca se quita.
    await expect(page.getByRole("dialog", { name: "Editar Falla" }).getByRole("tab", { name: "Datos" })).toBeVisible({ timeout: 10_000 });
  });

  // TF-224
  test("si el back rechaza eliminar la falla no dice que se eliminó", { tag: "@bug-1894" }, async ({ page, back }) => {
    // check_status_code del back regresa el código como texto cuando LinkaForm no borra.
    back.simular(ELIMINAR, { success: true, response: { data: { status_code: "400" } } });
    await abrirFallas(page, back);

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "FAL-QA-1" }).getByTitle("Eliminar Falla").click();
    await page.getByRole("dialog", { name: "Eliminar Falla" }).getByRole("button", { name: "Eliminar falla seleccionada" }).click();

    await expect.poll(() => back.llamadas(ELIMINAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ELIMINAR)[0]).toMatchObject({ folio: ["FAL-QA-1"] });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el hook compara status_code === 400 (número): con "400" lo da por eliminada.
    expect(await page.getByText("Falla eliminada correctamente.").count()).toBe(0);
  });

  // TF-225
  test("borrar un seguimiento en editar falla manda la lista que queda", { tag: "@bug-1898" }, async ({ page, back }) => {
    back.simular(EDITAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    // Dos seguimientos con las llaves que regresa format_seguimiento_fallas.
    await abrirFallas(page, back, undefined, {
      fallas__get_failures: (data) => {
        data.records[0].falla_grupo_seguimiento_formated = [
          { falla_fecha_seguimiento: "2026-12-02 10:00:00", falla_tiempo_transcurrido: "1 h", falla_accion_realizada: "Se revisó la lámpara QA", falla_personas_involucradas: "", falla_documento_solucion: [], falla_evidencia_solucion: [] },
          { falla_fecha_seguimiento: "2026-12-03 10:00:00", falla_tiempo_transcurrido: "1 día", falla_accion_realizada: "Se cambió el balastro QA", falla_personas_involucradas: "", falla_documento_solucion: [], falla_evidencia_solucion: [] },
        ];
      },
    });
    await verFalla(page);
    await page.getByRole("button", { name: "Editar Falla", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Editar Falla" });
    await editor.getByRole("tab", { name: "Seguimiento" }).click({ timeout: 30_000 });
    await editor.getByRole("row").filter({ hasText: "Se revisó la lámpara QA" }).getByTitle("Borrar").click();
    await expect(editor.getByText("Se revisó la lámpara QA")).toHaveCount(0);
    await editor.getByRole("button", { name: "Editar falla", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy falla_grupo_seguimiento está comentado en el payload: el borrado nunca llega al back.
    const seguimientos = back.llamadas(EDITAR)[0].data_failure_update.falla_grupo_seguimiento;
    expect(seguimientos).toHaveLength(1);
    expect(JSON.stringify(seguimientos)).toContain("Se cambió el balastro QA");
  });

  // TF-471
  test("editar una falla resuelta no la vuelve a abrir", { tag: "@bug-1942" }, async ({ page, back }) => {
    back.simular(EDITAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirFallas(page, back, undefined, {
      fallas__get_failures: (data) => (data.records[0].falla_estatus = "resuelto"),
    });
    await verFalla(page);
    await page.getByRole("button", { name: "Editar Falla", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Editar Falla" });
    // Mientras carga los catálogos el editor muestra un spinner.
    await editor.getByPlaceholder("Texto").fill("Lámpara cambiada, se corrige la descripción QA", { timeout: 30_000 });
    await editor.getByRole("button", { name: "Editar falla", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR).length, { timeout: 10_000 }).toBe(1);
    const { folio, data_failure_update } = back.llamadas(EDITAR)[0];
    expect(folio).toBe("FAL-QA-1");
    expect(data_failure_update.falla_comentarios).toBe("Lámpara cambiada, se corrige la descripción QA");
    // Hoy manda falla_estatus "abierto" fijo: guardar la edición reabre la falla.
    expect(data_failure_update.falla_estatus).toBe("resuelto");
  });

  // TF-472
  test("cerrar la falla desde la fila manda el seguimiento con estatus resuelto", async ({ page, back }) => {
    back.simular(SEGUIMIENTO, { success: true, response: { data: { status_code: 202, json: {} } } });
    const modal = await seguimientoDesdeFila(page, back);
    await modal.locator("#cerrar_falla").check();
    await modal.getByRole("button", { name: "Agregar", exact: true }).click();

    await expect.poll(() => back.llamadas(SEGUIMIENTO).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(SEGUIMIENTO)[0];
    expect(body).toMatchObject({ folio: "FAL-QA-1", status: "resuelto" });
    expect(JSON.stringify(body.falla_grupo_seguimiento)).toContain("Se cambió la lámpara QA");
  });

  // TF-473
  test("después de agregar un seguimiento desde la fila se vuelve a pedir la lista de fallas", { tag: "@bug-1943" }, async ({ page, back }) => {
    back.simular(SEGUIMIENTO, { success: true, response: { data: { status_code: 202, json: {} } } });
    const modal = await seguimientoDesdeFila(page, back);
    const antes = back.llamadas(LISTA).length;
    await modal.getByRole("button", { name: "Agregar", exact: true }).click();

    await expect.poll(() => back.llamadas(SEGUIMIENTO).length, { timeout: 10_000 }).toBe(1);
    // Hoy invalida las llaves de Incidencias (getListIncidencias): la lista de fallas no se refresca.
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 10_000 }).toBeGreaterThan(antes);
  });

  // TF-474
  test("una foto de evidencia en el alta se manda con su liga", async ({ page, back }) => {
    const URL_ARCHIVO = "https://f001.backblazeb2.com/file/qa/falla-qa.jpg";
    back.simular(CREAR, CREADA);
    // La subida va directo a cloud_upload, fuera de scripts/run.
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: URL_ARCHIVO, file_name: "falla-qa.jpg" }) }),
    );
    const modal = await llenarAlta(page, back);
    await modal.locator('input[type="file"][accept^="image"]:not([capture])').first()
      .setInputFiles({ name: "falla-qa.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") });
    await expect(modal.getByRole("img", { name: "Imagen" }).first()).toBeVisible({ timeout: 10_000 });
    await modal.getByRole("button", { name: "Crear falla" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_failure.falla_evidencia).toMatchObject([{ file_url: URL_ARCHIVO }]);
  });

  // TF-475
  test("un documento en el alta se manda con su liga y su nombre", async ({ page, back }) => {
    const URL_ARCHIVO = "https://f001.backblazeb2.com/file/qa/falla-qa.pdf";
    const NOMBRE = "falla-qa.pdf";
    back.simular(CREAR, CREADA);
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ file: URL_ARCHIVO, file_name: NOMBRE }) }),
    );
    const modal = await llenarAlta(page, back);
    // El de documentos es el único input de archivos que no es de imagen.
    await modal.locator('input[type="file"]:not([accept^="image"])').first()
      .setInputFiles({ name: NOMBRE, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 QA") });
    await expect(modal.getByTitle(NOMBRE)).toBeVisible({ timeout: 10_000 });
    await modal.getByRole("button", { name: "Crear falla" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_failure.falla_documento).toMatchObject([{ file_url: URL_ARCHIVO, file_name: NOMBRE }]);
  });

  // TF-533
  test("fallas pendientes desde turnos abre fallas y pide las abiertas", async ({ page, back }) => {
    // Turnos con sus lecturas guardadas; las de Incidencias y Fallas las simula abrirFallas.
    back.simularDesde("turnos", ["script_turnos__load_shift", "script_turnos__guardias_de_apoyo"]);
    await abrirFallas(page, back, "turnos");

    await page.getByText("Fallas Pendientes", { exact: true }).click({ timeout: 45_000 });

    await expect(page).toHaveURL(/\/dashboard\/incidencias/, { timeout: 30_000 });
    await expect.poll(() => back.llamadas(LISTA).some((b) => b.status === "abierto"), { timeout: 45_000 }).toBe(true);
    await expect(page.getByText("FAL-QA-1").first()).toBeVisible({ timeout: 10_000 });
  });

  // TF-534
  test("un seguimiento desde la fila sin cerrar la falla la deja abierta", async ({ page, back }) => {
    back.simular(SEGUIMIENTO, { success: true, response: { data: { status_code: 202, json: {} } } });
    const modal = await seguimientoDesdeFila(page, back);
    await modal.getByRole("button", { name: "Agregar", exact: true }).click();

    await expect.poll(() => back.llamadas(SEGUIMIENTO).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(SEGUIMIENTO)[0];
    expect(body).toMatchObject({ folio: "FAL-QA-1", status: "abierto" });
    expect(JSON.stringify(body.falla_grupo_seguimiento)).toContain("Se cambió la lámpara QA");
  });

  // TF-281
  test("abiertas, cerradas y todos piden las fallas con su estatus", async ({ page, back }) => {
    test.setTimeout(150_000);
    const LISTA = "fallas.py:get_failures";
    await abrirFallas(page, back, "incidencias?tab=falla&status=abierto");
    await expect.poll(() => back.llamadas(LISTA).some((b) => b.status === "abierto"), { timeout: 45_000 }).toBe(true);

    await abrir(page, "incidencias?tab=falla&status=resuelto");
    await expect.poll(() => back.llamadas(LISTA).some((b) => b.status === "resuelto"), { timeout: 45_000 }).toBe(true);

    const antes = back.llamadas(LISTA).length;
    await abrir(page, "incidencias?tab=falla");
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(antes);
    expect(back.llamadas(LISTA).at(-1).status).toBe("");
  });

  // TF-282
  test("el concepto y el subconcepto elegidos viajan en la falla", async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    // Sin tipo el catálogo regresa conceptos; con tipo, los subconceptos de ese concepto.
    await page.route("**/scripts/run/", async (route) => {
      const body = route.request().postDataJSON() ?? {};
      if (body.option !== "catalogo_fallas") return route.fallback();
      const data = body.tipo ? ["Lámpara QA"] : ["Eléctrica QA"];
      await route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, response: { data } }) });
    });
    const modal = await llenarAlta(page, back);

    await modal.locator("div[class*='-control']").filter({ has: page.getByText("Concepto", { exact: true }) }).click();
    await page.getByRole("option", { name: "Eléctrica QA", exact: true }).click();
    await modal.locator("div[class*='-control']").filter({ has: page.getByText("Sub concepto", { exact: true }) }).click();
    await page.getByRole("option", { name: "Lámpara QA", exact: true }).click();
    await modal.getByRole("button", { name: "Crear falla" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_failure).toMatchObject({ falla: "Eléctrica QA", falla_objeto_afectado: "Lámpara QA" });
  });

  // TF-541
  test("si linkaform rechaza la edición el editor se queda abierto con lo capturado", { tag: "@bug-1954" }, async ({ page, back }) => {
    back.simular(EDITAR, { success: true, response: { data: { status_code: 400, json: { error: "Edición QA rechazada" } } } });
    await abrirFallas(page, back);
    await verFalla(page);
    await page.getByRole("button", { name: "Editar Falla", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Editar Falla" });
    await editor.getByPlaceholder("Texto").fill("Descripción corregida QA", { timeout: 30_000 });
    await editor.getByRole("button", { name: "Editar falla", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator('[data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 10_000 });
    // Hoy onError también cierra el editor y se pierde la edición.
    await page.waitForTimeout(1_000);
    await expect(editor).toBeVisible();
    await expect(editor.getByPlaceholder("Texto")).toHaveValue("Descripción corregida QA");
  });

  // TF-542
  test("en el detalle el estatus abierto no se ve igual que el resuelto", { tag: "@bug-1955" }, async ({ page, back }) => {
    await abrirFallas(page, back);
    await verFalla(page);
    const detalle = page.getByRole("dialog", { name: "Información de la Falla" });

    // El verde es el color de resuelta; hoy las dos ramas del estatus usan text-green-600.
    await expect(detalle.getByText("Abierto", { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(detalle.getByText("Abierto", { exact: true })).not.toHaveClass(/text-green/);
  });

  // TF-543
  test("la pestaña seguimiento de nueva falla muestra el concepto elegido", { tag: "@bug-1956" }, async ({ page, back }) => {
    await page.route("**/scripts/run/", async (route) => {
      const body = route.request().postDataJSON() ?? {};
      if (body.option !== "catalogo_fallas") return route.fallback();
      const data = body.tipo ? ["Lámpara QA"] : ["Eléctrica QA"];
      await route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, response: { data } }) });
    });
    const modal = await llenarAlta(page, back);
    await modal.locator("div[class*='-control']").filter({ has: page.getByText("Concepto", { exact: true }) }).click();
    await page.getByRole("option", { name: "Eléctrica QA", exact: true }).click();

    await modal.getByRole("tab", { name: "Seguimiento" }).click();
    // Hoy selectedFalla nunca se llena: siempre dice "No se ha seleccionado una falla."
    await expect(modal.getByRole("tabpanel")).toContainText("Eléctrica QA");
  });

  // TF-544
  test("el seguimiento desde la fila manda el tiempo desde que se reportó la falla", { tag: "@bug-1957" }, async ({ page, back }) => {
    back.simular(SEGUIMIENTO, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirFallas(page, back);
    await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
    await page.getByRole("row").filter({ hasText: "FAL-QA-1" }).getByTitle("Cerrar Falla").click();
    const modal = page.getByRole("dialog", { name: "Seguimiento Falla" });
    // FAL-QA-1 se reportó el 2026-12-01 09:00; el seguimiento va el día 2 del mes actual.
    await modal.getByRole("button", { name: /mm \/ dd/ }).click();
    await page.getByRole("gridcell", { name: "2", exact: true }).first().click();
    await page.keyboard.press("Escape");
    await modal.getByPlaceholder("Acción realizada...").fill("Se cambió la lámpara QA");
    await modal.getByRole("button", { name: "Agregar", exact: true }).click();

    await expect.poll(() => back.llamadas(SEGUIMIENTO).length, { timeout: 10_000 }).toBe(1);
    // Hoy la fila pasa dateIncidencia "" y el cálculo siempre da "0 minutos".
    expect(back.llamadas(SEGUIMIENTO)[0].falla_grupo_seguimiento.tiempo_transcurrido).toMatch(/día|hora/);
  });

  // TF-283
  test("el detalle de la falla muestra sus datos", async ({ page, back }) => {
    await abrirFallas(page, back);

    await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
    await page.getByRole("row").filter({ hasText: "FAL-QA-1" }).getByTitle("Información de la Falla").click();
    const detalle = page.getByRole("dialog", { name: "Información de la Falla" });
    for (const dato of ["FAL-QA-1", "Eléctrica QA", "Lámpara fundida en la caseta QA", "Guardia QA", UBICACION]) {
      await expect(detalle.getByText(dato, { exact: true }).first()).toBeVisible({ timeout: 10_000 });
    }
  });

  // TF-538
  test("cambiar el concepto quita el subconcepto que se había elegido", { tag: "@bug-1951" }, async ({ page, back }) => {
    back.simular(CREAR, CREADA);
    // Sin tipo el catálogo regresa conceptos; con tipo, los subconceptos de ese concepto.
    await page.route("**/scripts/run/", async (route) => {
      const body = route.request().postDataJSON() ?? {};
      if (body.option !== "catalogo_fallas") return route.fallback();
      const data = body.tipo === "Eléctrica QA" ? ["Lámpara QA"] : body.tipo ? ["Fuga QA"] : ["Eléctrica QA", "Plomería QA"];
      await route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, response: { data } }) });
    });
    const modal = await llenarAlta(page, back);

    const concepto = modal.locator("div[class*='-control']").filter({ has: page.getByText("Concepto", { exact: true }) });
    await concepto.click();
    await page.getByRole("option", { name: "Eléctrica QA", exact: true }).click();
    await modal.locator("div[class*='-control']").filter({ has: page.getByText("Sub concepto", { exact: true }) }).click();
    await page.getByRole("option", { name: "Lámpara QA", exact: true }).click();
    // Se cambia el concepto: "Lámpara QA" ya no es un subconcepto de Plomería.
    await modal.locator("div[class*='-control']").filter({ hasText: "Eléctrica QA" }).click();
    await page.getByRole("option", { name: "Plomería QA", exact: true }).click();
    await modal.getByRole("button", { name: "Crear falla" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_failure.falla).toBe("Plomería QA");
    // Hoy el subconcepto anterior se queda y se manda con el concepto nuevo.
    expect(back.llamadas(CREAR)[0].data_failure.falla_objeto_afectado).toBe("");
  });

  // TF-539
  test("en la vista de fotos una falla resuelta no ofrece cerrarla otra vez", { tag: "@bug-1952" }, async ({ page, back }) => {
    await abrirFallas(page, back, undefined, {
      fallas__get_failures: (data) => (data.records[0].falla_estatus = "resuelto"),
    });

    // La vista de fotos es la de inicio; en la tabla el icono de una resuelta sale deshabilitado.
    await page.getByTitle("Cerrar falla").first().click({ timeout: 45_000 });

    // Hoy el icono siempre está activo y abre el seguimiento para cerrarla de nuevo.
    await page.waitForTimeout(1_000);
    await expect(page.getByRole("dialog", { name: "Seguimiento Falla" })).toHaveCount(0);
  });

  // TF-540
  test("si el seguimiento desde la fila falla el modal se queda abierto con lo capturado", { tag: "@bug-1953" }, async ({ page, back }) => {
    back.simular(SEGUIMIENTO, { success: true, response: { data: { status_code: 400, json: { error: "Registro QA rechazado" } } } });
    const modal = await seguimientoDesdeFila(page, back);
    await modal.getByRole("button", { name: "Agregar", exact: true }).click();

    await expect.poll(() => back.llamadas(SEGUIMIENTO).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator('[data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 10_000 });
    // Hoy onError también cierra el modal y se pierde la acción escrita.
    await page.waitForTimeout(1_000);
    await expect(modal).toBeVisible();
    await expect(modal.getByPlaceholder("Acción realizada...")).toHaveValue("Se cambió la lámpara QA");
  });

  // TF-318
  test("el buscador aplica lo escrito como filtro de folio", async ({ page, back }) => {
    await abrirFallas(page, back, undefined, conBuscador);
    await page.getByPlaceholder("Buscar por folio, falla, lugar...").fill("FAL-QA", { timeout: 45_000 });
    // La primera sugerencia es Folio; Enter aplica la activa.
    await expect(sugerencia(page, /^Buscar FAL-QA en\s*Folio$/)).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Enter");

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "folio", values: ["FAL-QA"], exact: false });
  });

  // TF-319
  test("las sugerencias del buscador muestran cuántas fallas darían", async ({ page, back }) => {
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("fallas.py:get_search_counts", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "folio" ? 3 : 0)) },
    }));
    await abrirFallas(page, back, undefined, conBuscador);
    await page.getByPlaceholder("Buscar por folio, falla, lugar...").fill("FAL-QA", { timeout: 45_000 });

    await expect(sugerencia(page, /^Buscar FAL-QA en\s*Folio$/)).toContainText("3 registros", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar FAL-QA en\s*Falla$/)).toContainText("Sin resultados");
  });

  // TF-320
  test("el filtro Estatus Resuelto del panel pide solo las resueltas", async ({ page, back }) => {
    await abrirFallas(page, back, undefined, conPanel);
    await page.locator("aside").getByRole("button", { name: "Resuelto", exact: true }).click({ timeout: 45_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "estatus_falla", values: ["resuelto"], exact: true });
  });

  // TF-321
  test("el filtro Falla del panel pide solo ese tipo de falla", async ({ page, back }) => {
    await abrirFallas(page, back, undefined, conPanel);
    // react-select: el input tapa el placeholder, el clic va al control.
    await page.locator("aside div[class*='-control']").filter({ hasText: "Buscar falla..." }).click({ timeout: 45_000 });
    await page.getByRole("option", { name: "Eléctrica QA", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "tipo_falla", values: ["Eléctrica QA"], exact: true });
  });

  // TF-322
  test("siguiente página pide las fallas que siguen de la ubicación", async ({ page, back }) => {
    await abrirFallas(page, back, undefined, {
      fallas__get_failures: (data) => Object.assign(data, { total_records: 30, total_pages: 2, actual_page: 1 }),
    });
    await page.getByRole("button", { name: "Siguiente", exact: true }).click({ timeout: 45_000 });

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.skip, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(LISTA).at(-1)).toMatchObject({ limit: 25, locations: [UBICACION] });
  });
});
