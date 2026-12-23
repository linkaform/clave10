import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * pase-entrada · formulario: validaciones y el body que manda el front al
 * crear el pase. La creación se simula: nunca se crea un pase de verdad (si
 * el front cambia de script u opción, el candado de tests/support hace
 * fallar el test en vez de dejar pasar la escritura).
 */
const CREAR = "pase_de_acceso.py:create_access_pass";
const CREADO = { response: { data: { status_code: 201, json: { id: "000000000000000000000000" } } } };

/** Llena nombre, correo y teléfono y elige un rango hasta el día 15 del mes siguiente. */
async function llenarConRango(page: Page) {
  await page.getByPlaceholder("Nombre Completo").fill("Visitante Prueba");
  await page.getByPlaceholder("example@example.com").fill("visitante@ejemplo.com");
  await page.getByPlaceholder("Teléfono").fill("8112345678");
  await page.getByRole("button", { name: "Rango de fechas" }).click();
  await page.getByRole("button", { name: "Selecciona vigencia hasta" }).click();
  await page.getByRole("button", { name: /next month/i }).click();
  await page.getByRole("grid").getByRole("gridcell", { name: "15", exact: true }).first().click();
}

/** Siguiente → Crear pase, y regresa el access_pass que se mandó. */
async function crearPase(page: Page, back: Back) {
  await page.getByRole("button", { name: "Siguiente →" }).click();
  await expect(page.getByText("Confirma los detalles del pase")).toBeVisible();
  await page.getByRole("button", { name: "Crear pase" }).click();
  await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
  return back.llamadas(CREAR)[0].access_pass;
}

test.describe("pase-entrada · formulario", () => {
  test.beforeEach(async ({ page, back }) => {
    // Config que solo pide correo: sin identificación que capturar.
    back.simularDesde(
      "pase-entrada",
      [
        "pase_de_acceso__catalogos_pase_location",
        "script_turnos__assets_access_pass",
        "pase_de_acceso_use_api__get_config_modulo_seguridad",
      ],
      { pase_de_acceso_use_api__get_config_modulo_seguridad: (data) => (data.requerimientos = ["correo"]) },
    );
    await abrir(page, "pase-entrada");
    await expect(page.getByRole("button", { name: "Siguiente →" })).toBeEnabled({ timeout: 20_000 });
  });

  // TF-011
  test("pide el nombre completo", async ({ page }) => {
    await page.getByRole("button", { name: "Siguiente →" }).click();
    await expect(page.getByText("Por favor, ingresa un tu nombre completo")).toBeVisible();
  });

  // TF-012
  test("pide el correo cuando la config lo exige", async ({ page }) => {
    await page.getByPlaceholder("Nombre Completo").fill("Visitante Prueba");
    await page.getByRole("button", { name: "Siguiente →" }).click();
    await expect(page.getByText("El correo es requerido.")).toBeVisible();
  });

  // TF-013
  test("manda nombre, correo, teléfono y fecha al crear el pase", async ({ page, back }) => {
    back.simular(CREAR, {
      response: { data: { status_code: 201, json: { id: "000000000000000000000000" } } },
    });

    await page.getByPlaceholder("Nombre Completo").fill("Visitante Prueba");
    await page.getByPlaceholder("example@example.com").fill("visitante@ejemplo.com");
    await page.getByPlaceholder("Teléfono").fill("8112345678");
    await page.getByRole("button", { name: "Un solo día" }).click();
    await page.getByRole("button", { name: "Siguiente →" }).click();

    await expect(page.getByText("Confirma los detalles del pase")).toBeVisible();
    await page.getByRole("button", { name: "Crear pase" }).click();
    await expect(page.getByText("El pase de entrada se ha generado correctamente.")).toBeVisible();

    const [body] = back.llamadas(CREAR);
    expect(body.access_pass).toMatchObject({
      nombre: "Visitante Prueba",
      email: "visitante@ejemplo.com",
      created_from: "web",
    });
    expect(body.access_pass.telefono).toContain("8112345678");
    expect(body.access_pass.fecha_desde_visita).toMatch(/^\d{4}-\d{2}-\d{2}/);
  });

  // TF-037
  test("sin responsable no deja confirmar el pase", { tag: "@bug-1689" }, async ({ page }) => {
    await page.getByPlaceholder("Nombre Completo").fill("Visitante Prueba");
    await page.getByPlaceholder("example@example.com").fill("visitante@ejemplo.com");
    await page.getByRole("button", { name: "Un solo día" }).click();
    // "Otro" con el nombre borrado deja el pase sin responsable (visita_a vacío).
    await page.getByRole("button", { name: "Otro", exact: true }).click();
    await page.getByPlaceholder("Escribe el nombre...").fill("Responsable");
    await page.getByPlaceholder("Escribe el nombre...").fill("");
    await page.getByRole("button", { name: "Siguiente →" }).click();

    // El back rechaza el pase sin visita_a ("Faltan campos requeridos: visita_a.").
    await page.waitForTimeout(1_000);
    await expect(page.getByText("Confirma los detalles del pase")).toBeHidden();
  });

  // TF-038
  test("con un teléfono incompleto no deja confirmar el pase", { tag: "@bug-1689" }, async ({ page }) => {
    await page.getByPlaceholder("Nombre Completo").fill("Visitante Prueba");
    await page.getByPlaceholder("example@example.com").fill("visitante@ejemplo.com");
    await page.getByPlaceholder("Teléfono").fill("81123");
    await page.getByRole("button", { name: "Un solo día" }).click();
    await page.getByRole("button", { name: "Siguiente →" }).click();

    // El back exige 10 dígitos después de la lada (+52XXXXXXXXXX).
    await page.waitForTimeout(1_000);
    await expect(page.getByText("Confirma los detalles del pase")).toBeHidden();
  });

  // TF-039
  test("si el back rechaza el pase muestra su motivo", { tag: "@bug-1690" }, async ({ page }) => {
    const motivo = "El telefono debe contener exactamente 10 digitos, sin letras ni simbolos.";
    // Respuesta del runner cuando el script lanza la excepción (HTTP 400).
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "create_access_pass") return route.fallback();
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: [motivo] } } }),
      });
    });

    await page.getByPlaceholder("Nombre Completo").fill("Visitante Prueba");
    await page.getByPlaceholder("example@example.com").fill("visitante@ejemplo.com");
    await page.getByRole("button", { name: "Un solo día" }).click();
    await page.getByRole("button", { name: "Siguiente →" }).click();
    await page.getByRole("button", { name: "Crear pase" }).click();

    await expect(page.getByText(motivo)).toBeVisible({ timeout: 10_000 });
  });

  // TF-169
  test("cerrar el pase generado y volver a dar Crear pase no lo duplica", { tag: "@bug-1792" }, async ({ page, back }) => {
    back.simular(CREAR, {
      response: { data: { status_code: 201, json: { id: "000000000000000000000000" } } },
    });

    await page.getByPlaceholder("Nombre Completo").fill("Visitante Prueba");
    await page.getByPlaceholder("example@example.com").fill("visitante@ejemplo.com");
    await page.getByRole("button", { name: "Un solo día" }).click();
    await page.getByRole("button", { name: "Siguiente →" }).click();
    await page.getByRole("button", { name: "Crear pase" }).click();
    await expect(page.getByText("El pase de entrada se ha generado correctamente.")).toBeVisible();

    // La X del pase generado: tiene las mismas clases que la X de la confirmación,
    // así que se busca dentro de la tarjeta del pase generado.
    await page.locator("div.rounded-2xl.z-10 > button", { hasText: "Close" }).click();
    // Hoy la confirmación sigue abierta con "Crear pase" activo.
    const crear = page.getByRole("button", { name: "Crear pase" });
    if (await crear.isVisible()) await crear.click();
    await page.waitForTimeout(2_000);
    expect(back.llamadas(CREAR)).toHaveLength(1);
  });

  // TF-133
  test("con rango de fechas manda la vigencia hasta el final del día elegido", async ({ page, back }) => {
    back.simular(CREAR, {
      response: { data: { status_code: 201, json: { id: "000000000000000000000000" } } },
    });

    await page.getByPlaceholder("Nombre Completo").fill("Visitante Prueba");
    await page.getByPlaceholder("example@example.com").fill("visitante@ejemplo.com");
    await page.getByPlaceholder("Teléfono").fill("8112345678");
    await page.getByRole("button", { name: "Rango de fechas" }).click();
    // Hasta: el día 15 del mes siguiente (siempre en el futuro).
    await page.getByRole("button", { name: "Selecciona vigencia hasta" }).click();
    await page.getByRole("button", { name: /next month/i }).click();
    await page.getByRole("grid").getByRole("gridcell", { name: "15", exact: true }).first().click();
    await page.getByRole("button", { name: "Siguiente →" }).click();

    await expect(page.getByText("Confirma los detalles del pase")).toBeVisible();
    await page.getByRole("button", { name: "Crear pase" }).click();
    await expect(page.getByText("El pase de entrada se ha generado correctamente.")).toBeVisible();

    const [body] = back.llamadas(CREAR);
    expect(body.access_pass.tipo_visita_pase).toBe("rango_de_fechas");
    expect(body.access_pass.fecha_desde_visita).toMatch(/^\d{4}-\d{2}-\d{2}/);
    expect(body.access_pass.fecha_desde_hasta).toMatch(/^\d{4}-\d{2}-15 23:59:00$/);
  });

  // TF-385
  test("limitar días manda solo los días elegidos", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await llenarConRango(page);
    await page.getByRole("button", { name: "Limitar días", exact: true }).click();
    await page.getByRole("button", { name: "Lunes", exact: true }).click();
    await page.getByRole("button", { name: "Miércoles", exact: true }).click();

    const pase = await crearPase(page, back);
    expect(pase.config_dia_de_acceso).toBe("limitar_días_de_acceso");
    expect([...pase.config_dias_acceso].sort()).toEqual(["lunes", "miércoles"]);
  });

  // TF-386
  test("limitar accesos manda el número máximo de accesos", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await llenarConRango(page);
    // "Limitar accesos" ya viene activo: el número se calcula por la vigencia y se ajusta a mano.
    await page.getByPlaceholder("Ejemplo: 5").fill("3");

    const pase = await crearPase(page, back);
    expect(pase.config_limitar_acceso).toBe(3);
    expect(pase.accesos_ilimitados).toBeUndefined();
  });

  // TF-387
  test("accesos ilimitados manda 0 con la bandera de ilimitados", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await llenarConRango(page);
    await page.getByRole("button", { name: "Accesos ilimitados", exact: true }).click();
    await expect(page.getByText("El visitante podrá entrar las veces que necesite")).toBeVisible();

    const pase = await crearPase(page, back);
    expect(pase).toMatchObject({ config_limitar_acceso: 0, accesos_ilimitados: true });
  });

  // TF-388
  test("todas las áreas manda todas las áreas de la ubicación elegida", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await llenarConRango(page);
    // "Todas las áreas" viene encendido: el switch junto a su etiqueta.
    await expect(page.getByText("Todas las áreas:", { exact: true }).locator("xpath=following::button[@role='switch'][1]")).toBeChecked();

    const pase = await crearPase(page, back);
    expect(pase.todas_las_areas).toBe(true);
    // Las áreas de Planta Monterrey (la ubicación por omisión) en el catálogo guardado.
    expect(pase.areas).toContainEqual({ nombre_area: "Caseta Principal", commentario_area: "" });
    expect(pase.areas.length).toBeGreaterThan(1);
  });

  // TF-389
  test("apagar Vehículo manda el pase sin acceso con vehículo", async ({ page, back }) => {
    back.simular(CREAR, CREADO);
    await llenarConRango(page);
    // Vehículo viene encendido: el switch de su tarjeta.
    await page.getByText("Permitir acceso con vehículo", { exact: true }).locator("xpath=following::button[@role='switch'][1]").click();

    const pase = await crearPase(page, back);
    expect(pase.habilitar_vehiculo).toBe("no");
  });
});
