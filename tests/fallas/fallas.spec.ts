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
  // react-select: el input tapa el placeholder, el clic va al control.
  await modal.locator("div[class*='-control']").filter({ has: page.getByText("Reporta", { exact: true }) }).click();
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
});
