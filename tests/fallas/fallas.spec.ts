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
const CREADA = { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000e2" } } } };

/** Simula las lecturas, fija la caseta y abre la ruta (con o sin ?action). */
async function abrirFallas(page: Page, back: Back, ruta = `incidencias?tab=falla`) {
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
  ]);
  await page.addInitScript(
    ({ area, location }) => {
      localStorage.setItem("booth-storage", JSON.stringify({ state: { area, location, extra_locations: [] }, version: 0 }));
      localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: [location] }, version: 0 }));
    },
    { area: CASETA, location: UBICACION },
  );
  await abrir(page, ruta);
}

/** Abre Crear falla con la ubicación de la caseta y llena Reporta y Descripción. */
async function llenarAlta(page: Page, back: Back) {
  await abrirFallas(page, back, "incidencias?tab=falla&action=nueva_falla");
  const modal = page.getByRole("dialog", { name: "Crear falla" });
  await modal.getByText("Reporta", { exact: true }).click();
  await page.getByRole("option", { name: "Guardia QA", exact: true }).click();
  await modal.getByPlaceholder("Texto").fill("Lámpara fundida en la caseta QA");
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
  test("si linkaform rechaza la falla el modal se queda abierto con lo capturado", async ({ page, back }) => {
    // Así regresa post_forms_answers cuando LinkaForm rechaza el registro.
    back.simular(CREAR, { success: true, response: { data: { status_code: 400, json: { error: "Registro QA rechazado" } } } });
    const modal = await llenarAlta(page, back);
    await modal.getByRole("button", { name: "Crear falla" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el modal se cierra al terminar la llamada aunque falle y se pierde lo capturado.
    await expect(modal).toBeVisible();
    await expect(modal.getByPlaceholder("Texto")).toHaveValue("Lámpara fundida en la caseta QA");
  });

  // TF-145
  test("si la lista no carga avisa el error", async ({ page, back }) => {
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
});
