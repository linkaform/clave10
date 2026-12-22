import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * accesos · nueva visita: el modal "Nueva Visita" de Nuevo Acceso (sin pase
 * cargado). El turno sale de las respuestas guardadas de tests/accesos y los
 * catálogos de la ubicación (visita a, perfiles) de las de tests/pase-entrada,
 * sin requisitos de foto ni identificación. La creación del pase se simula.
 */
const CREAR = "pase_de_acceso.py:create_access_pass";
const ASSETS = "script_turnos__assets_access_pass";

/** Abre Nuevo Acceso con turno abierto y el modal Nueva Visita. */
async function abrirNuevaVisita(page: Page, back: Back) {
  // search_access_pass: al crear la visita el front carga el pase nuevo.
  back.simularDesde("accesos", ["script_turnos__load_shift", "get_stats__get_stats", "script_turnos__search_access_pass"]);
  back.simularDesde("pase-entrada", [ASSETS], { [ASSETS]: (data) => (data.requerimientos = []) });
  await abrir(page, "accesos");
  const boton = page.getByRole("button", { name: "Nueva Visita" });
  // Mientras llegan las lecturas reales la página se queda en el spinner.
  await expect(boton).toBeVisible({ timeout: 45_000 });
  await boton.click();
}

/** Llena lo obligatorio: nombre, empresa, a quién visita y tipo de visita. */
async function llenarVisita(page: Page) {
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Nombre Completo").fill("Visitante QA Nueva");
  await modal.getByLabel("Empresa").fill("Empresa QA");
  await modal.getByLabel("Visita a").click();
  await page.getByRole("option", { name: "Médico Soter" }).click();
  await modal.getByRole("button", { name: "Auditor de Gobierno" }).click();
}

/**
 * Las 19:00 de Monterrey (UTC-6, zona del usuario de prueba) más recientes:
 * en UTC ya es el día siguiente. Se usa una hora pasada para que el token de
 * la sesión siga vigente con el reloj fijo.
 */
function ultimas19EnMonterrey() {
  const ahora = new Date(Date.now() - 6 * 3600_000);
  if (ahora.getUTCHours() < 19) ahora.setUTCDate(ahora.getUTCDate() - 1);
  const fecha = ahora.toISOString().slice(0, 10);
  return { instante: new Date(`${fecha}T19:00:00-06:00`), fecha };
}

test.describe("accesos · nueva visita", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-055
  test("crear visita manda el pase con el visitante, a quién visita y la ubicación", async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000c2" } } } });
    await abrirNuevaVisita(page, back);

    await llenarVisita(page);
    await page.getByRole("button", { name: "Crear Visita" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(CREAR);
    expect(body.location).toBe("Planta Monterrey");
    expect(body.access_pass).toMatchObject({
      nombre: "Visitante QA Nueva",
      empresa: "Empresa QA",
      visita_a: "Médico Soter",
      perfil_pase: "Auditor de Gobierno",
      ubicaciones: ["Planta Monterrey"],
      created_from: "nueva_visita",
    });
  });

  // TF-056
  test("si el back rechaza la visita lo avisa", { tag: "@bug-1705" }, async ({ page, back }) => {
    const mensaje = "Faltan campos requeridos: visita_a.";
    // Así contesta el runner cuando el script lanza LKFException.
    back.simular(CREAR, { success: false, response: {}, error: { exception: { msg: [mensaje] } } });
    await abrirNuevaVisita(page, back);

    await llenarVisita(page);
    await page.getByRole("button", { name: "Crear Visita" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy el modal se cierra sin crear el pase y sin decir nada.
    await expect(page.getByText(mensaje)).toBeVisible();
  });

  // TF-152
  test("sin vigencia hasta, después de las 18:00 el pase vence hoy en la zona del usuario", { tag: "@bug-1766" }, async ({ page, back }) => {
    const { instante, fecha } = ultimas19EnMonterrey();
    await page.clock.setFixedTime(instante);
    back.simular(CREAR, { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000c2" } } } });
    await abrirNuevaVisita(page, back);

    // "Vigencia hasta" se deja vacío.
    await llenarVisita(page);
    await page.getByRole("button", { name: "Crear Visita" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(CREAR);
    expect(body.access_pass.fecha_desde_visita).toBe(`${fecha} 00:00:00`);
    expect(body.access_pass.fecha_desde_hasta).toBe(`${fecha} 23:59:00`);
  });

  // TF-206
  test("en fecha fija para hoy no manda una fecha desde en el pasado", { tag: "@bug-1547" }, async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { status_code: 201, json: { id: "0000000000000000000000c2" } } } });
    await abrirNuevaVisita(page, back);
    await llenarVisita(page);

    const modal = page.getByRole("dialog");
    // El tipo de fecha está en las opciones avanzadas.
    await modal.getByRole("button", { name: "Ver opciones avanzadas" }).click();
    await modal.getByRole("button", { name: "Fecha Fija" }).click();
    const fecha = modal.locator('input[type="date"][name="fecha_desde_hasta"]');
    // El mínimo del campo es hoy en la zona del usuario.
    const hoy = (await fecha.getAttribute("min")) ?? "";
    await fecha.fill(hoy);
    await page.getByRole("button", { name: "Crear Visita" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const desde = String(back.llamadas(CREAR)[0].access_pass.fecha_desde_visita).slice(0, 10);
    // Hoy getPreviousDay manda el día anterior y el back rechaza la visita por "fecha en el pasado".
    expect(desde >= hoy).toBe(true);
  });
});
