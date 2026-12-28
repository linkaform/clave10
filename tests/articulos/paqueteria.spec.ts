import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * articulos · paqueteria: la pestaña Paquetería de /dashboard/articulos. La
 * lista sale de respuestas guardadas (paquete PAQ-QA-1 guardado en "Recepción
 * QA" de "Planta Monterrey", la caseta del booth-storage), igual que los
 * destinatarios, lockers y catálogos. Los filtros de las tres pestañas y el
 * OCR se simulan porque el candado los bloquea por nombre; la subida de fotos
 * (cloud_upload, fuera de scripts/run) se intercepta. Todas las escrituras se
 * simulan. paqueteria.py corre en addons: si LinkaForm rechaza, el back
 * regresa { status_code: 400, json } dentro de data.
 */
const RUTA = "articulos";
const CREAR = "paqueteria.py:nuevo_paquete";
const ACTUALIZAR = "paqueteria.py:actualizar_paquete";
const LISTA = "paqueteria.py:get_paquetes";
const CREADO = { success: true, response: { data: { status_code: 201, json: {}, notificaciones: {} } } };
const RECHAZADO = { success: true, response: { data: { status_code: 400, json: { error: "Registro QA rechazado" } } } };
/** Así contesta el runner cuando el script lanza una excepción (HTTP 400). */
const ERROR_RUNNER = { code: 12, success: false, response: {}, error: { exception: { msg: ["No se pudo consultar los paquetes QA."] } } };

/** PAQ-QA-1 entregado a "Recibe QA", con foto de la identificación y firma. */
const entregado = (data: any) => {
  Object.assign(data.records[0], {
    estatus_paqueteria: "entregado",
    fecha_entregado_paqueteria: "2026-12-08 17:30:00",
    entregado_a_paqueteria: "Recibe QA",
    fotografia_entrega_paqueteria: [{ file_url: "https://f001.backblazeb2.com/file/qa/entrega-qa.jpg", file_name: "entrega-qa.jpg" }],
    firma_entrega_paqueteria: [{ file_url: "https://f001.backblazeb2.com/file/qa/firma-qa.png", file_name: "firma-qa.png" }],
  });
};
/** Campos del buscador como los arma el back (paqueteria_search_fields). */
const CAMPOS_BUSCADOR = [
  { key: "folio", label: "Folio", type: "text" },
  { key: "quien_recibe_paqueteria", label: "Destinatario", type: "text" },
  { key: "proveedor", label: "Proveedor", type: "text" },
  { key: "estatus_paqueteria", label: "Estatus", type: "enum", options: [{ value: "guardado", label: "Guardado" }, { value: "entregado", label: "Entregado" }] },
  { key: "locker", label: "Locker", type: "text" },
  { key: "area_paqueteria", label: "Área", type: "text" },
  { key: "descripcion_paqueteria", label: "Descripción", type: "text" },
];
/** Panel de filtros como lo arma filters.py (get_filters_paqueteria). */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "estatus_paqueteria", label: "Estatus", type: "multiple", options: [{ label: "Guardado", value: "guardado" }, { label: "Entregado", value: "entregado" }] },
  { defaultDisplayOpen: false, key: "proveedor", label: "Proveedor", type: "multiselect", options: [{ label: "Paquetería QA", value: "Paquetería QA" }] },
];
const conPanel = { filters__paqueteria: (data: any[]) => data.push(...FILTROS_PANEL) };
const FOTO = { name: "paquete.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") };

/**
 * Simula lecturas, OCR y subida de fotos; fija la caseta; abre la pestaña
 * Paquetería. `campos` son los del buscador (vacío: sin sugerencias).
 */
async function abrirPaqueteria(page: Page, back: Back, ruta = `${RUTA}?tab=paqueteria`, cambios: Record<string, (data: any) => void> = {}, campos: any[] = []) {
  back.simularDesde(RUTA, [
    "paqueteria__get_paquetes",
    "paqueteria__catalogo_destinatarios",
    "filters__perdidos",
    "filters__paqueteria",
    "filters__concesionados",
    "pase_de_acceso__catalogos_pase_location",
    "pase_de_acceso__catalogos_pase_area",
    "gafetes_lockers__get_lockers",
    "incidencias_sdk__catalogo_area_empleado",
  ], cambios);
  back.simular("paqueteria.py:get_catalogo_paquetes", { success: true, response: { data: [] } });
  back.simular("paqueteria.py:get_search_fields", { success: true, response: { data: campos } });
  for (const ocr of ["ocr_truck", "ocr_paquete"]) back.simular(`ocr_docs.py:${ocr}`, { success: true, response: { data: {} } });
  await page.route("**/cloud_upload/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ file: "https://f001.backblazeb2.com/file/qa/paquete-qa.jpg", file_name: "paquete-qa.jpg" }),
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
  page.locator("div.cursor-pointer").filter({ has: page.locator("span").filter({ hasText: texto }) });

/** Alta hasta el paso 2: foto del paquete, destinatario "Empleado QA" y Siguiente. */
async function llenarAlta(page: Page, back: Back) {
  await abrirPaqueteria(page, back, `${RUTA}?tab=paqueteria&action=nuevo_paquete`);
  const modal = page.getByRole("dialog", { name: "Crear Paquetería" });
  await modal.locator('input[type="file"]:not([capture])').first().setInputFiles(FOTO);
  // Después de la foto corre el OCR y aparecen los datos del destinatario.
  await modal.getByRole("combobox").filter({ hasText: "Selecciona empleado..." }).click({ timeout: 45_000 });
  await page.getByRole("option", { name: "Empleado QA", exact: true }).click();
  await modal.getByRole("button", { name: "Siguiente" }).click();
  await expect(modal.getByRole("button", { name: "Guardar paquete" })).toBeVisible();
  return modal;
}

/** Abre Entregar del paquete PAQ-QA-1 y escribe quién recibe. */
async function abrirEntrega(page: Page, back: Back) {
  await abrirPaqueteria(page, back);
  await page.getByTitle("Entregar Paquete").first().click({ timeout: 45_000 });
  const modal = page.getByRole("dialog", { name: "Entregar paquete" });
  await modal.getByPlaceholder("Nombre de quien recibe...").fill("Recibe QA");
  return modal;
}

test.describe("articulos · paqueteria", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-170
  test("registrar un paquete manda la foto, el destinatario, la fecha y el aviso", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    const modal = await llenarAlta(page, back);

    await modal.getByRole("button", { name: "Correo", exact: true }).click();
    await modal.getByRole("button", { name: "Guardar paquete" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { data_paquete, notificacion } = back.llamadas(CREAR)[0];
    expect(data_paquete).toMatchObject({
      ubicacion_paqueteria: "Planta Monterrey",
      area_paqueteria: "Recepción QA",
      quien_recibe_paqueteria: "Empleado QA",
      estatus_paqueteria: ["guardado"],
      fotografia_paqueteria: [expect.objectContaining({ file_url: "https://f001.backblazeb2.com/file/qa/paquete-qa.jpg" })],
    });
    expect(data_paquete.fecha_recibido_paqueteria).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(notificacion).toMatchObject({ canales: ["correo"], email: "empleado.qa@example.com", destinatario: "Empleado QA" });
  });

  // TF-171
  test("si linkaform rechaza el paquete el modal se queda abierto con lo capturado", { tag: "@bug-1787" }, async ({ page, back }) => {
    back.simular(CREAR, RECHAZADO);
    const modal = await llenarAlta(page, back);
    await modal.getByRole("button", { name: "Guardar paquete" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // El cierre llega un render después del aviso (efecto sobre isLoading): se da un segundo antes de revisar.
    await page.waitForTimeout(1_000);
    // Hoy el modal se cierra al terminar la llamada aunque falle y se pierden la foto y los datos.
    expect(await modal.count()).toBe(1);
  });

  // TF-172
  test("entregar sin elegir fecha avisa o manda una fecha", { tag: "@bug-1788" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, CREADO);
    const modal = await abrirEntrega(page, back);

    await modal.getByRole("button", { name: "Entregar artículo" }).click();

    // Hoy la fecha empieza vacía y format(new Date("")) truena: no hay aviso ni llamada.
    await expect
      .poll(async () => back.llamadas(ACTUALIZAR).length + (await page.getByText(/fecha/i).filter({ hasText: /requerid|obligatori|selecciona/i }).count()), { timeout: 10_000 })
      .toBeGreaterThan(0);
  });

  // TF-173
  test("si falla la entrega el modal se queda abierto con quien recibe", { tag: "@bug-1789" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, RECHAZADO);
    const modal = await abrirEntrega(page, back);
    await modal.getByRole("button", { name: /mm \/ dd/ }).click();
    // El calendario deshabilita los días pasados: se elige el día de hoy.
    await page.getByRole("gridcell", { name: String(new Date().getDate()), exact: true }).first().click();
    await page.keyboard.press("Escape");
    await modal.getByRole("button", { name: "Entregar artículo" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ACTUALIZAR)[0]).toMatchObject({
      folio: "PAQ-QA-1",
      data_paquete_actualizar: { estatus_paqueteria: ["entregado"], entregado_a_paqueteria: "Recibe QA" },
    });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy onError cierra el modal y borra lo capturado.
    await expect(modal.getByPlaceholder("Nombre de quien recibe...")).toHaveValue("Recibe QA");
  });

  // TF-174
  test("editar, guardar y reabrir muestra los datos nuevos", { tag: "@bug-1790" }, async ({ page, back }) => {
    let editado = false;
    back.simular(ACTUALIZAR, () => {
      editado = true;
      return CREADO;
    });
    await abrirPaqueteria(page, back);
    // Después de guardar, la lista ya trae la descripción nueva.
    back.simular(LISTA, () => {
      const registro = {
        _id: "0000000000000000000000c7", folio: "PAQ-QA-1", estatus_paqueteria: "guardado",
        ubicacion_paqueteria: "Planta Monterrey", area_paqueteria: "Recepción QA",
        descripcion_paqueteria: editado ? "Caja QA editada" : "Caja QA original",
        quien_recibe_paqueteria: "Empleado QA", guardado_en_paqueteria: "Locker QA 1",
        fecha_recibido_paqueteria: "2026-12-07 09:00:00", fecha_entregado_paqueteria: "", entregado_a_paqueteria: "",
        fotografia_paqueteria: [], proveedor: "",
      };
      return { success: true, response: { data: { records: [registro], total_records: 1, total_pages: 1, actual_page: 1, records_on_page: 1 } } };
    });

    await page.getByTitle("Editar Paquete").first().click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Editar Paqueteria" });
    await modal.getByPlaceholder("Escribe una descripción...").fill("Caja QA editada");
    const cargas = back.llamadas(LISTA).length;
    await modal.getByRole("button", { name: "Editar paquetería" }).click();
    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    await expect(modal).toBeHidden({ timeout: 10_000 });
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 10_000 }).toBeGreaterThan(cargas);

    await page.getByTitle("Editar Paquete").first().click();
    // Hoy reset() usa los defaultValues de la primera apertura y muestra la descripción vieja.
    await expect(modal.getByPlaceholder("Escribe una descripción...")).toHaveValue("Caja QA editada", { timeout: 10_000 });
  });

  // TF-451
  test("el ocr de la foto llena el destinatario, la descripción y la paquetería", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await abrirPaqueteria(page, back, `${RUTA}?tab=paqueteria&action=nuevo_paquete`);
    const modal = page.getByRole("dialog", { name: "Crear Paquetería" });
    // Lo que lee el OCR de la foto: un destinatario que no es empleado.
    back.simular("ocr_docs.py:ocr_truck", {
      success: true,
      response: { data: { receptor: "Visitante QA Externo", descripcion: "Caja de tóner QA", paqueteria: "DHL QA" } },
    });
    await modal.locator('input[type="file"]:not([capture])').first().setInputFiles(FOTO);

    await expect(modal.getByPlaceholder("Nombre del destinatario")).toHaveValue("Visitante QA Externo", { timeout: 45_000 });
    await expect(modal.getByPlaceholder("Descripción del contenido...")).toHaveValue("Caja de tóner QA");
    await modal.getByRole("button", { name: "Siguiente" }).click();
    await modal.getByRole("button", { name: "Guardar paquete" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_paquete).toMatchObject({
      quien_recibe_otro: "Visitante QA Externo",
      descripcion_paqueteria: "Caja de tóner QA",
      proveedor: "DHL QA",
    });
  });

  // TF-452
  test("un destinatario otro se manda como destinatario externo", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await abrirPaqueteria(page, back, `${RUTA}?tab=paqueteria&action=nuevo_paquete`);
    const modal = page.getByRole("dialog", { name: "Crear Paquetería" });
    await modal.locator('input[type="file"]:not([capture])').first().setInputFiles(FOTO);
    await modal.getByRole("button", { name: "Otro", exact: true }).click({ timeout: 45_000 });
    await modal.getByPlaceholder("Nombre del destinatario").fill("Destinatario QA Externo");
    await modal.getByPlaceholder("Descripción del contenido...").fill("Sobre con documentos QA");
    await modal.getByRole("button", { name: "Siguiente" }).click();
    await modal.getByRole("button", { name: "Guardar paquete" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { data_paquete } = back.llamadas(CREAR)[0];
    expect(data_paquete).toMatchObject({
      quien_recibe_otro: "Destinatario QA Externo",
      descripcion_paqueteria: "Sobre con documentos QA",
    });
    // Un externo no va en el catálogo de empleados.
    expect(data_paquete).not.toHaveProperty("quien_recibe_paqueteria");
  });

  // TF-453
  test("el aviso por sms manda el teléfono del empleado destinatario", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    const modal = await llenarAlta(page, back);

    await modal.getByRole("button", { name: "SMS", exact: true }).click();
    await modal.getByRole("button", { name: "Guardar paquete" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Empleado QA tiene 8110000000 en catalogo_destinatarios: se manda con +52.
    expect(back.llamadas(CREAR)[0].notificacion).toMatchObject({ canales: ["sms"], telefono: "+528110000000", destinatario: "Empleado QA" });
  });

  // TF-454
  test("guardado en manda el locker elegido", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    const modal = await llenarAlta(page, back);

    // Locker QA 1 sale de get_lockers.
    await modal.getByText("Guardado en", { exact: true }).locator("xpath=following::button[@role='combobox'][1]").click();
    await page.getByRole("option", { name: "Locker QA 1", exact: true }).click();
    await modal.getByRole("button", { name: "Guardar paquete" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].data_paquete.guardado_en_paqueteria).toBe("Locker QA 1");
  });

  // TF-455
  test("aviso por sms sin teléfono pide el teléfono y no guarda", { tag: "@bug-1936" }, async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await abrirPaqueteria(page, back, `${RUTA}?tab=paqueteria&action=nuevo_paquete`);
    const modal = page.getByRole("dialog", { name: "Crear Paquetería" });
    await modal.locator('input[type="file"]:not([capture])').first().setInputFiles(FOTO);
    // Un destinatario externo sin teléfono.
    await modal.getByRole("button", { name: "Otro", exact: true }).click({ timeout: 45_000 });
    await modal.getByPlaceholder("Nombre del destinatario").fill("Destinatario QA Externo");
    await modal.getByRole("button", { name: "Siguiente" }).click();
    await modal.getByRole("button", { name: "SMS", exact: true }).click();
    await modal.getByRole("button", { name: "Guardar paquete" }).click();

    // Hoy el aviso se pinta en el campo del paso 1, que no se ve desde el paso 2.
    await expect(modal.getByText("Captura el teléfono para enviar el aviso por SMS.")).toBeVisible({ timeout: 10_000 });
    expect(back.llamadas(CREAR)).toHaveLength(0);
  });

  // TF-226
  test("si la lista de paquetes no carga el aviso dice el motivo", { tag: "@bug-1899" }, async ({ page, back }) => {
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "get_paquetes") return route.fallback();
      await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify(ERROR_RUNNER) });
    });
    await abrirPaqueteria(page, back);

    const aviso = page.locator("[data-sonner-toast]").filter({ hasText: "Error al obtener lista de paquetes" }).first();
    await expect(aviso).toBeVisible({ timeout: 45_000 });
    // Hoy arma el aviso con ${data.error}, que es un objeto: dice "Error: [object Object]".
    await expect(aviso).toContainText("No se pudo consultar los paquetes QA.");
  });

  // TF-227
  test("en la tabla la columna fecha de entrega muestra la fecha de entrega", { tag: "@bug-1901" }, async ({ page, back }) => {
    // PAQ-QA-1 ya entregado.
    await abrirPaqueteria(page, back, undefined, {
      paqueteria__get_paquetes: (data) => {
        Object.assign(data.records[0], { estatus_paqueteria: "entregado", fecha_entregado_paqueteria: "2026-12-08 17:30:00", entregado_a_paqueteria: "Recibe QA" });
      },
    });

    await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
    await expect(page.getByRole("columnheader", { name: "Fecha de entrega", exact: true })).toBeVisible({ timeout: 10_000 });
    // textContent y no innerText: los encabezados van en mayúsculas por CSS.
    const encabezados = await page.getByRole("columnheader").allTextContents();
    const columna = encabezados.findIndex((h) => h.trim() === "Fecha de entrega");
    expect(columna).toBeGreaterThanOrEqual(0);
    const fila = page.getByRole("row").filter({ hasText: "PAQ-QA-1" });
    // Hoy la columna "Fecha de entrega" muestra fecha_recibido y "Fecha de devolucion" la de entrega.
    await expect(fila.getByRole("cell").nth(columna)).toHaveText("2026-12-08 17:30:00");
  });

  // TF-228
  test("si linkaform responde 500 al registrar el paquete no dice que se registró", { tag: "@bug-1900" }, async ({ page, back }) => {
    // create_paquete regresa tal cual el status_code de LinkaForm.
    back.simular(CREAR, { success: true, response: { data: { status_code: 500, json: { error: "Error interno QA" } } } });
    const modal = await llenarAlta(page, back);
    await modal.getByRole("button", { name: "Guardar paquete" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el hook solo toma como error 400 y 401: con 500 dice "Paquete registrado correctamente.".
    expect(await page.getByText("Paquete registrado correctamente.").count()).toBe(0);
  });

  // TF-229
  test("si linkaform rechaza la edición el modal de editar se queda abierto", { tag: "@bug-1787" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, RECHAZADO);
    await abrirPaqueteria(page, back);

    await page.getByTitle("Editar Paquete").first().click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Editar Paqueteria" });
    await modal.getByPlaceholder("Escribe una descripción...").fill("Caja QA editada");
    await modal.getByRole("button", { name: "Editar paquetería" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // El cierre llega un render después del aviso (efecto sobre isLoading): se da un segundo antes de revisar.
    await page.waitForTimeout(1_000);
    // Hoy el modal se cierra al terminar la llamada aunque falle y se pierde la edición.
    expect(await modal.count()).toBe(1);
    await expect(modal.getByPlaceholder("Escribe una descripción...")).toHaveValue("Caja QA editada");
  });

  // TF-230
  test("pendientes, entregados y todos piden los paquetes con su estatus", async ({ page, back }) => {
    await abrirPaqueteria(page, back, `${RUTA}?tab=paqueteria&status=guardado`);
    await expect.poll(() => back.llamadas(LISTA).map((b) => b.status), { timeout: 45_000 }).toContain("guardado");

    await abrir(page, `${RUTA}?tab=paqueteria&status=entregado`);
    await expect.poll(() => back.llamadas(LISTA).map((b) => b.status), { timeout: 45_000 }).toContain("entregado");

    const antes = back.llamadas(LISTA).length;
    await abrir(page, `${RUTA}?tab=paqueteria`);
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(antes);
    expect(back.llamadas(LISTA).at(-1).status).toBe("");
  });

  // TF-231
  test("entregar sale en un paquete guardado y no en uno entregado", async ({ page, back }) => {
    await abrirPaqueteria(page, back, undefined, {
      paqueteria__get_paquetes: (data) => {
        data.records.push({ ...data.records[0], _id: "0000000000000000000000c8", folio: "PAQ-QA-2" });
        entregado({ records: [data.records[1]] });
        Object.assign(data, { total_records: 2, records_on_page: 2 });
      },
    });

    await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
    await expect(page.getByRole("row").filter({ hasText: "PAQ-QA-1" }).getByTitle("Entregar Paquete")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("row").filter({ hasText: "PAQ-QA-2" }).getByTitle("Ver Paquete")).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "PAQ-QA-2" }).getByTitle("Entregar Paquete")).toHaveCount(0);
  });

  // TF-232
  test("entregar manda la fecha, quien recibe, la foto de la identificación y la firma", async ({ page, back }) => {
    back.simular(ACTUALIZAR, CREADO);
    back.simular("pase_de_acceso_use_api.py:ocr_id", { success: true, response: { data: {} } });
    await abrirPaqueteria(page, back);
    await page.getByTitle("Entregar Paquete").first().click({ timeout: 45_000 });
    const modal = page.getByRole("dialog", { name: "Entregar paquete" });

    await modal.locator('input[type="file"]:not([capture])').first().setInputFiles(FOTO);
    await expect(modal.getByText("Análisis completado. Revisa y corrige si es necesario.")).toBeVisible({ timeout: 15_000 });
    await modal.getByPlaceholder("Nombre de quien recibe...").fill("Recibe QA");
    // El calendario no deja elegir días pasados: se elige hoy.
    const hoy = String(new Date().getDate());
    await modal.getByRole("button", { name: /mm \/ dd/ }).click();
    await page.locator('button[name="day"]:not([disabled])', { hasText: new RegExp(`^${hoy}$`) }).first().click();
    await page.keyboard.press("Escape");
    await modal.getByPlaceholder("Escribe tu firma...").fill("Recibe QA");
    // La firma se convierte en imagen y se sube 0.8 s después de dejar de escribir.
    await expect(modal.getByAltText("Vista previa de firma")).toBeVisible({ timeout: 10_000 });
    await expect(modal.getByText("Subiendo firma...")).toHaveCount(0, { timeout: 10_000 });
    await modal.getByRole("button", { name: "Entregar artículo" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const { folio, data_paquete_actualizar: entrega } = back.llamadas(ACTUALIZAR)[0];
    expect(folio).toBe("PAQ-QA-1");
    expect(entrega).toMatchObject({ estatus_paqueteria: ["entregado"], entregado_a_paqueteria: "Recibe QA" });
    expect(entrega.fecha_entregado_paqueteria).toMatch(new RegExp(`^\\d{4}-\\d{2}-${hoy.padStart(2, "0")} \\d{2}:\\d{2}:\\d{2}$`));
    expect(entrega.fotografia_entrega_paqueteria).toEqual([{ file_url: "https://f001.backblazeb2.com/file/qa/paquete-qa.jpg", file_name: "paquete-qa.jpg" }]);
    expect(entrega.firma_entrega_paqueteria).toEqual([{ file_url: "https://f001.backblazeb2.com/file/qa/paquete-qa.jpg", file_name: "paquete-qa.jpg" }]);
    await expect(page.getByText("Entrega registrada correctamente.")).toBeVisible({ timeout: 10_000 });
    await expect(modal).toBeHidden();
  });

  // TF-233
  test("el detalle de un paquete entregado muestra la entrega", async ({ page, back }) => {
    await abrirPaqueteria(page, back, undefined, { paqueteria__get_paquetes: entregado });

    await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
    await page.getByRole("row").filter({ hasText: "PAQ-QA-1" }).getByTitle("Ver Paquete").click();
    const detalle = page.getByRole("dialog").filter({ hasText: "Fecha entregado" });
    await expect(detalle.getByText("2026-12-08 17:30:00")).toBeVisible({ timeout: 10_000 });
    await expect(detalle.getByText("Recibe QA")).toBeVisible();
    await expect(detalle.getByRole("link").filter({ has: page.getByAltText("Fotografía de la entrega") })).toHaveAttribute("href", "https://f001.backblazeb2.com/file/qa/entrega-qa.jpg");
    await expect(detalle.getByRole("link").filter({ has: page.getByAltText("Firma de entrega") })).toHaveAttribute("href", "https://f001.backblazeb2.com/file/qa/firma-qa.png");
  });

  // TF-234
  test("siguiente página pide los paquetes que siguen", async ({ page, back }) => {
    await abrirPaqueteria(page, back, undefined, {
      paqueteria__get_paquetes: (data) => Object.assign(data, { total_records: 30, total_pages: 2, actual_page: 1 }),
    });

    await page.getByRole("button", { name: "Siguiente", exact: true }).click({ timeout: 45_000 });
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.skip, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(LISTA).at(-1)).toMatchObject({ limit: 25, status: "" });
  });

  // TF-235
  test("registrar al día siguiente una entrega de ayer deja poner la fecha real", { tag: "@bug-1902" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, CREADO);
    // El guardia registra el 9 de diciembre un paquete que se entregó el 8.
    await page.clock.setFixedTime(new Date("2026-12-09T10:00:00"));
    const modal = await abrirEntrega(page, back);
    await modal.getByRole("button", { name: /mm \/ dd/ }).click();
    const ayer = page.locator('button[name="day"]', { hasText: /^8$/ }).first();

    // Hoy DateTime deshabilita los días pasados (disablePastDates por defecto) y solo deja poner la fecha de hoy.
    await expect(ayer).toBeEnabled({ timeout: 10_000 });
    await ayer.click();
    await page.keyboard.press("Escape");
    await modal.getByRole("button", { name: "Entregar artículo" }).click();
    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ACTUALIZAR)[0].data_paquete_actualizar.fecha_entregado_paqueteria).toMatch(/^2026-12-08 /);
  });

  // TF-564
  test("si la subida de la foto del paquete falla avisa y no dice que se cargó", async ({ page, back }) => {
    await abrirPaqueteria(page, back, `${RUTA}?tab=paqueteria&action=nuevo_paquete`);
    // Se registra después de abrirPaqueteria: gana a la subida exitosa que simula.
    await page.route("**/cloud_upload/**", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "No se pudo guardar el archivo." }) }),
    );
    const modal = page.getByRole("dialog", { name: "Crear Paquetería" });

    await modal.locator('input[type="file"]:not([capture])').first().setInputFiles(FOTO);

    await expect(page.locator('[data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 20_000 });
    expect(await page.getByText("Archivo cargado con éxito").count()).toBe(0);
  });

  // TF-565
  test("si los filtros del panel no cargan avisa el error", async ({ page, back }) => {
    await page.route("**/scripts/run/", async (route) => {
      const body = route.request().postDataJSON() ?? {};
      if (body.script_name !== "filters.py" || body.option !== "paqueteria") return route.fallback();
      await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify(ERROR_RUNNER) });
    });
    await abrirPaqueteria(page, back);

    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Error al cargar filtro" }).first()).toBeVisible({ timeout: 45_000 });
  });

  // TF-323
  test("elegir Destinatario en el buscador filtra por quien recibe", async ({ page, back }) => {
    await abrirPaqueteria(page, back, undefined, {}, CAMPOS_BUSCADOR);
    await page.getByPlaceholder("Buscar por folio, destinatario, proveedor...").fill("Empleado", { timeout: 45_000 });
    await sugerencia(page, /^Buscar Empleado en\s*Destinatario$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "quien_recibe_paqueteria", values: ["Empleado"], exact: false });
  });

  // TF-324
  test("las sugerencias del buscador muestran cuántos paquetes darían", async ({ page, back }) => {
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("paqueteria.py:get_search_counts", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "quien_recibe_paqueteria" ? 2 : 0)) },
    }));
    await abrirPaqueteria(page, back, undefined, {}, CAMPOS_BUSCADOR);
    await page.getByPlaceholder("Buscar por folio, destinatario, proveedor...").fill("Empleado", { timeout: 45_000 });

    await expect(sugerencia(page, /^Buscar Empleado en\s*Destinatario$/)).toContainText("2 registros", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar Empleado en\s*Proveedor$/)).toContainText("Sin resultados");
  });

  // TF-325
  test("el filtro Estatus Entregado del panel pide solo los entregados", async ({ page, back }) => {
    await abrirPaqueteria(page, back, undefined, conPanel);
    await page.locator("aside").getByRole("button", { name: "Entregado", exact: true }).click({ timeout: 45_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "estatus_paqueteria", values: ["entregado"], exact: true });
  });

  // TF-326
  test("el filtro Proveedor del panel pide solo los paquetes de ese proveedor", async ({ page, back }) => {
    await abrirPaqueteria(page, back, undefined, conPanel);
    const panel = page.locator("aside").filter({ hasText: "Proveedor" });
    // Proveedor arranca cerrado.
    await panel.getByRole("button", { name: "Proveedor" }).click({ timeout: 45_000 });
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar proveedor..." }).click();
    await page.getByRole("option", { name: "Paquetería QA", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "proveedor", values: ["Paquetería QA"], exact: true });
  });
});
