import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * accesos · tarjeta: los botones del anfitrión en la tarjeta del visitante de
 * Nuevo Acceso. El turno y el pase salen de las respuestas guardadas de
 * tests/accesos; el anfitrión ("Empleado QA") va con correo y teléfono como
 * los arma el back en anfitrions_data. El envío del aviso se simula.
 */
const AVISO = "script_turnos.py:send_msj_by_access";
const QR = "0000000000000000000000c1";
const VISITANTE = "Visitante QA Pase";
const ANFITRION = { nombre: "Empleado QA", name: "Empleado QA", email: "empleado.qa@ejemplo.com", telefono: "+528100000000" };
const PASE = "script_turnos__search_access_pass";

/** Abre Nuevo Acceso y escanea el pase; `cambios` modifica el pase guardado. */
async function escanearPase(page: Page, back: Back, cambios: (pase: any) => void = () => {}) {
  back.simularDesde("accesos", ["script_turnos__load_shift", "get_stats__get_stats", PASE], {
    [PASE]: (data) => {
      data.anfitrions_data = [ANFITRION];
      cambios(data);
    },
  });
  await abrir(page, "accesos");
  // Mientras llegan las lecturas reales la página se queda en el spinner.
  const escanear = page.getByPlaceholder("Escanear Pase");
  await expect(escanear).toBeVisible({ timeout: 45_000 });
  await escanear.fill(QR);
  await expect(page.getByText(VISITANTE).first()).toBeVisible({ timeout: 20_000 });
}

/** Escanea el pase y abre Enviar Aviso del anfitrión. */
async function abrirEnviarAviso(page: Page, back: Back) {
  await escanearPase(page, back);
  // Botón de solo ícono (globo de mensaje) en la fila del anfitrión.
  const fila = page.locator("div").filter({ has: page.getByText(ANFITRION.name, { exact: true }) }).filter({ has: page.locator("svg.lucide-phone") }).last();
  await fila.locator("button:has(svg.lucide-message-square)").click();
  await expect(page.getByRole("dialog", { name: "Enviar Aviso" })).toBeVisible();
}

test.describe("accesos · tarjeta", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-061
  test("enviar aviso por SMS manda el mensaje y el teléfono del anfitrión", async ({ page, back }) => {
    back.simular(AVISO, { success: true, response: { data: { status_code: 200, json: {} } } });
    await abrirEnviarAviso(page, back);

    const modal = page.getByRole("dialog", { name: "Enviar Aviso" });
    await modal.getByPlaceholder("Escribe el mensaje que recibirá el anfitrión...").fill("Su visita ya llegó a caseta.");
    await modal.getByRole("button", { name: "Enviar mensaje" }).click();

    await expect.poll(() => back.llamadas(AVISO).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(AVISO);
    expect(body.data_msj).toMatchObject({
      mensaje: "Su visita ya llegó a caseta.",
      phone_to: ANFITRION.telefono,
      email_to: ANFITRION.email,
      nombre: ANFITRION.name,
      tipo: "sms",
    });
  });

  // TF-062
  test("si el back no puede enviar el aviso lo dice", { tag: "@bug-1708" }, async ({ page, back }) => {
    const mensaje = "No se pudo enviar el SMS.";
    // Así contesta el runner cuando el script lanza LKFException.
    back.simular(AVISO, { success: false, response: {}, error: { exception: { msg: [mensaje] } } });
    await abrirEnviarAviso(page, back);

    const modal = page.getByRole("dialog", { name: "Enviar Aviso" });
    await modal.getByPlaceholder("Escribe el mensaje que recibirá el anfitrión...").fill("Su visita ya llegó a caseta.");
    await modal.getByRole("button", { name: "Enviar mensaje" }).click();

    await expect.poll(() => back.llamadas(AVISO).length, { timeout: 10_000 }).toBe(1);
    // Hoy el hook solo revisa status_code: con la respuesta de error vacía dice que se envió.
    await expect(page.getByText(mensaje)).toBeVisible();
    await expect(page.getByText("Mensaje enviado correctamente.")).toBeHidden();
  });

  // TF-063
  test("confirmar ingreso manda los acompañantes marcados en el modal", async ({ page, back }) => {
    const INGRESO = "script_turnos.py:do_access";
    const ACOMPANANTE = "0000000000000000000000c3";
    back.simular(INGRESO, { success: true, response: { data: { status_code: 201, accesos: [] } } });
    await escanearPase(page, back, (pase) => {
      pase.acompanantes_grupo = [{ nombre_acompanante: "Acompañante QA", qr_code: ACOMPANANTE, estatus: "activo" }];
    });

    // Con acompañantes, Registrar Ingreso abre la confirmación en vez de registrar.
    await page.getByRole("button", { name: "Registrar Ingreso" }).click();
    await expect(page.getByRole("heading", { name: "Confirmar ingreso" })).toBeVisible();
    await page.locator("label").filter({ hasText: "Acompañante QA" }).click();
    await page.getByRole("button", { name: "Confirmar ingreso" }).click();

    await expect.poll(() => back.llamadas(INGRESO).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(INGRESO);
    expect(body.selected_passes.map((p: any) => p.id)).toEqual([ACOMPANANTE]);
  });

  // TF-378
  test("ver el listado de acompañantes y compartir el link de uno lo copia", async ({ page, back, context }) => {
    const LINK = "https://app.clave10.com/pase/qa-acompanante";
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    // Sin navigator.share (como en un escritorio), Compartir copia el link.
    await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
    await escanearPase(page, back, (pase) => {
      pase.acompanantes_grupo = [{ nombre_acompanante: "Acompañante QA", qr_code: "0000000000000000000000c3", estatus: "activo", link: LINK }];
    });

    await expect(page.getByText("PASE CON ACOMPAÑANTES", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Ver listado completo" }).click();
    // El listado es un panel fijo (no un dialog).
    const listado = page.locator("div.fixed.inset-0").filter({ hasText: "Acompañante QA" });
    await expect(listado).toBeVisible();
    await listado.getByTitle("Compartir link").click();

    await expect(page.getByText("Link copiado al portapapeles")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(LINK);
  });

  // TF-379
  test("permisos, últimos accesos y accesos permitidos muestran lo que trae el pase", async ({ page, back }) => {
    await escanearPase(page, back, (pase) => {
      pase.certificaciones = [{ nombre_certificacion: "Curso de seguridad QA", tipo_vigencia: "vigente" }];
      pase.ultimo_acceso = [{ visita_a: [{ nombre: "Empleado QA" }], fecha: "2026-12-20 10:00", duration: "1 h 5 min", comentarios: [] }];
      pase.grupo_areas_acceso = [{ nombre_area: "Bodega QA", status: "autorizado", commentario_area: "Solo con casco QA" }];
    });

    const fila = (texto: string) => page.getByRole("row").filter({ hasText: texto });
    await expect(fila("Curso de seguridad QA")).toContainText(/vigente/i);
    await expect(fila("2026-12-20 10:00")).toContainText("Empleado QA");
    await expect(fila("2026-12-20 10:00")).toContainText("1 h 5 min");
    await expect(fila("Bodega QA")).toContainText(/autorizado/i);
    await expect(fila("Bodega QA")).toContainText(/Solo con casco QA/i);
  });
});
