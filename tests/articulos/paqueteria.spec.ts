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
const FOTO = { name: "paquete.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") };

/** Simula lecturas, OCR y subida de fotos; fija la caseta; abre la pestaña Paquetería. */
async function abrirPaqueteria(page: Page, back: Back, ruta = `${RUTA}?tab=paqueteria`) {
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
  ]);
  back.simular("paqueteria.py:get_catalogo_paquetes", { success: true, response: { data: [] } });
  back.simular("paqueteria.py:get_search_fields", { success: true, response: { data: [] } });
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
    await page.getByRole("gridcell", { name: "7", exact: true }).first().click();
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

  // TF-226
  test("si la lista de paquetes no carga el aviso dice el motivo", async ({ page, back }) => {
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
  test("en la tabla la columna fecha de entrega muestra la fecha de entrega", async ({ page, back }) => {
    back.simular(LISTA, {
      success: true,
      response: {
        data: {
          records: [{
            _id: "0000000000000000000000c8", folio: "PAQ-QA-2", estatus_paqueteria: "entregado",
            ubicacion_paqueteria: "Planta Monterrey", area_paqueteria: "Recepción QA",
            descripcion_paqueteria: "Caja QA entregada", quien_recibe_paqueteria: "Empleado QA", guardado_en_paqueteria: "Locker QA 1",
            fecha_recibido_paqueteria: "2026-12-07 09:00:00", fecha_entregado_paqueteria: "2026-12-08 17:30:00", entregado_a_paqueteria: "Recibe QA",
            fotografia_paqueteria: [], proveedor: "",
          }],
          total_records: 1, total_pages: 1, actual_page: 1, records_on_page: 1,
        },
      },
    });
    await abrirPaqueteria(page, back);

    await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
    const encabezados = await page.getByRole("columnheader").allInnerTexts();
    const columna = encabezados.findIndex((h) => h.trim() === "Fecha de entrega");
    expect(columna).toBeGreaterThanOrEqual(0);
    const fila = page.getByRole("row").filter({ hasText: "PAQ-QA-2" });
    // Hoy la columna "Fecha de entrega" muestra fecha_recibido y "Fecha de devolucion" la de entrega.
    await expect(fila.getByRole("cell").nth(columna)).toHaveText("2026-12-08 17:30:00");
  });

  // TF-228
  test("si linkaform responde 500 al registrar el paquete no dice que se registró", async ({ page, back }) => {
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
  test("si linkaform rechaza la edición el modal de editar se queda abierto", async ({ page, back }) => {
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
});
