import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * accesos · formulario: lo que manda Nuevo Acceso al buscar un pase y al
 * registrar ingreso o salida, y lo que muestra con la respuesta del back.
 * El turno abierto y el pase salen de respuestas guardadas (turno en Planta
 * Monterrey / Caseta Principal; pase de "Visitante QA Pase" con un vehículo
 * y un equipo) y todas las escrituras se simulan: nunca se registra un
 * acceso de verdad.
 */
const BUSCAR = "script_turnos.py:search_access_pass";
const INGRESO = "script_turnos.py:do_access";
const SALIDA = "script_turnos.py:do_out";

const QR = "0000000000000000000000c1";
const VISITANTE = "Visitante QA Pase";
const PASE = "script_turnos__search_access_pass";

/** Así contesta el runner cuando el script lanza LKFException. */
const errorDelBack = (mensaje: string) => ({
  success: false,
  response: {},
  error: { exception: { msg: [mensaje] } },
});

const LISTA_PASES = "script_turnos.py:lista_pases";

/** Abre Nuevo Acceso con turno abierto y sin pase cargado. */
async function abrirNuevoAcceso(page: Page, back: Back) {
  back.simularDesde("accesos", ["script_turnos__load_shift", "get_stats__get_stats"]);
  await abrir(page, "accesos");
  await expect(page.getByPlaceholder("Escanear Pase")).toBeVisible({ timeout: 45_000 });
}

/** Abre Nuevo Acceso con turno abierto y escanea el pase; `movimiento` = lo que toca hacer. */
async function escanearPase(page: Page, back: Back, movimiento: "Entrada" | "Salida") {
  back.simularDesde("accesos", ["script_turnos__load_shift", "get_stats__get_stats", PASE], {
    [PASE]: (data) => (data.tipo_movimiento = movimiento),
  });
  await abrir(page, "accesos");
  // Mientras llegan las lecturas reales (ubicaciones del encabezado, menús)
  // la página se queda en el spinner; tras un update de prod el back
  // arranca en frío y puede pasar de 30 s, como en pase-entrada · humo.
  const escanear = page.getByPlaceholder("Escanear Pase");
  await expect(escanear).toBeVisible({ timeout: 45_000 });
  await escanear.fill(QR);
  await expect(page.getByText(VISITANTE)).toBeVisible({ timeout: 20_000 });
}

test.describe("accesos · formulario", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-019
  test("busca el pase escaneado y muestra al visitante", async ({ page, back }) => {
    await escanearPase(page, back, "Entrada");

    expect(back.llamadas(BUSCAR).some((body) => body.qr_code === QR)).toBe(true);
    await expect(page.getByRole("button", { name: "Registrar Ingreso" })).toBeVisible();
  });

  // TF-020
  test("registra el ingreso con el pase, la caseta, el vehículo y el equipo", async ({ page, back }) => {
    back.simular(INGRESO, { success: true, response: { data: { status_code: 201, accesos: [] } } });
    await escanearPase(page, back, "Entrada");

    await page.getByRole("button", { name: "Registrar Ingreso" }).click();
    await expect(page.getByText("Entrada Exitosa")).toBeVisible();

    const [body] = back.llamadas(INGRESO);
    expect(body).toMatchObject({ qr_code: QR, location: "Planta Monterrey", area: "Caseta Principal" });
    expect(body.vehiculo).toEqual([expect.objectContaining({ placas: "QA-123" })]);
    expect(body.equipo).toEqual([expect.objectContaining({ serie: "SERIE-QA-1" })]);
    expect(body.visita_a).toEqual([expect.objectContaining({ nombre: "Empleado QA" })]);
  });

  // TF-021
  test("muestra el mensaje del back si no se puede registrar el ingreso", async ({ page, back }) => {
    const mensaje = "El pase no está vigente para hoy.";
    back.simular(INGRESO, errorDelBack(mensaje));
    await escanearPase(page, back, "Entrada");

    await page.getByRole("button", { name: "Registrar Ingreso" }).click();

    await expect(page.getByText("Error al realizar ingreso:")).toBeVisible();
    await expect(page.getByText(mensaje)).toBeVisible();
  });

  // TF-022
  test("registra la salida con el pase y la caseta", async ({ page, back }) => {
    back.simular(SALIDA, { success: true, response: { data: { status_code: 202 } } });
    await escanearPase(page, back, "Salida");

    await page.getByRole("button", { name: "Registrar Salida" }).click();
    await expect(page.getByText("Salida Exitosa")).toBeVisible();

    const [body] = back.llamadas(SALIDA);
    expect(body).toMatchObject({ qr_code: QR, location: "Planta Monterrey", area: "Caseta Principal" });
  });

  // TF-023 · bug 2611-1656 corregido
  test("muestra el mensaje del back si no se puede registrar la salida", async ({ page, back }) => {
    const mensaje = "Se necesita liberar el gafete antes de registrar la salida.";
    back.simular(SALIDA, errorDelBack(mensaje));
    await escanearPase(page, back, "Salida");

    await page.getByRole("button", { name: "Registrar Salida" }).click();

    await expect(page.getByText("Error al realizar la salida:")).toBeVisible();
    await expect(page.getByText(mensaje)).toBeVisible();
  });

  // TF-057
  test("imprimir etiqueta pide la imagen del pase cargado", async ({ page, back }) => {
    const ETIQUETA = "pase_de_acceso_use_api.py:get_pass_img";
    // get_pass_img guarda la imagen en el pase aunque empiece con get_: se simula.
    // Sin url el front avisa y no abre la impresión.
    back.simular(ETIQUETA, { success: true, response: { data: "" } });
    await escanearPase(page, back, "Entrada");

    await page.getByRole("button", { name: "Imprimir Etiqueta" }).click();

    await expect.poll(() => back.llamadas(ETIQUETA).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(ETIQUETA);
    expect(body.qr_code).toBe(QR);
  });

  // TF-207
  test("si la lista de pases activos no carga avisa el error", { tag: "@bug-1883" }, async ({ page, back }) => {
    back.simular(LISTA_PASES, errorDelBack("Error QA al listar los pases"));
    await abrirNuevoAcceso(page, back);

    // El ≡ junto a "Escanear Pase" (el encabezado tiene otro botón con el mismo ícono).
    await page.getByRole("main").locator("button:has(svg.lucide-menu)").click();
    const modal = page.getByRole("dialog", { name: "Pases Activos" });
    // Hoy usePasses convierte la falla en lista vacía: "No hay resultados disponibles".
    await expect(modal.getByText(/Error QA al listar los pases/)).toBeVisible({ timeout: 30_000 });
  });

  // TF-208
  test("si la lista de pases en proceso no carga avisa el error", { tag: "@bug-1884" }, async ({ page, back }) => {
    back.simular(LISTA_PASES, errorDelBack("Error QA al listar los pases"));
    await abrirNuevoAcceso(page, back);

    await page.getByRole("button", { name: "Pases en Proceso" }).click();
    const modal = page.getByRole("dialog", { name: "Pases en Proceso" });
    await expect.poll(() => back.llamadas(LISTA_PASES).some((b) => b.inActive === "true"), { timeout: 10_000 }).toBe(true);
    // Hoy el modal toma response.data o una lista vacía, sin aviso.
    await expect(modal.getByText(/Error QA al listar los pases/)).toBeVisible({ timeout: 30_000 });
  });

  // TF-241
  test("sin turno abierto pide iniciar turno y liga a turnos", async ({ page, back }) => {
    back.simularDesde("accesos", ["script_turnos__load_shift", "get_stats__get_stats"], {
      script_turnos__load_shift: (data) => (data.guard.status_turn = "Turno Cerrado"),
    });
    await abrir(page, "accesos");

    await expect(page.getByText("Inicia turno para comenzar...")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByPlaceholder("Escanear Pase")).toHaveCount(0);
    await expect(page.getByRole("link").filter({ has: page.getByRole("button", { name: "Turnos", exact: true }) })).toHaveAttribute("href", "/dashboard/turnos");
  });

  // TF-242
  test("borrar quita el pase cargado", async ({ page, back }) => {
    await escanearPase(page, back, "Entrada");

    // El botón Borrar solo tiene el ícono; las gomas de las tablas tienen título "Limpiar selección".
    await page.locator("button:has(svg.lucide-eraser):not([title])").click();

    await expect(page.getByText(VISITANTE)).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Registrar Ingreso" })).toHaveCount(0);
    await expect(page.getByPlaceholder("Escanear Pase")).toHaveValue("");
  });

  // TF-243
  test("el comentario añadido viaja con el ingreso", async ({ page, back }) => {
    back.simular(INGRESO, { success: true, response: { data: { status_code: 201, accesos: [] } } });
    await escanearPase(page, back, "Entrada");

    await page.getByRole("button", { name: "Añadir", exact: true }).click();
    const modal = page.getByRole("dialog", { name: "Comentario al pase" });
    await modal.getByPlaceholder("Texto").fill("Trae paquete QA para recepción");
    await modal.getByRole("button", { name: "Agregar", exact: true }).click();
    await expect(page.getByText("Trae paquete QA para recepción")).toBeVisible();
    await page.getByRole("button", { name: "Registrar Ingreso" }).click();
    await expect(page.getByText("Entrada Exitosa")).toBeVisible();

    const [body] = back.llamadas(INGRESO);
    expect(body.comentario_pase).toEqual(expect.arrayContaining([expect.objectContaining({ comentario_pase: "Trae paquete QA para recepción" })]));
  });

  // TF-244
  test("un equipo desmarcado no viaja con el ingreso", async ({ page, back }) => {
    back.simular(INGRESO, { success: true, response: { data: { status_code: 201, accesos: [] } } });
    await escanearPase(page, back, "Entrada");

    const equipo = page.getByRole("row").filter({ hasText: "SERIE-QA-1" }).getByRole("checkbox");
    await expect(equipo).toBeChecked();
    await equipo.click();
    await expect(equipo).not.toBeChecked();
    await page.getByRole("button", { name: "Registrar Ingreso" }).click();
    await expect(page.getByText("Entrada Exitosa")).toBeVisible();

    const [body] = back.llamadas(INGRESO);
    expect(body.equipo).toEqual([]);
    // El vehículo sigue marcado y sí viaja.
    expect(body.vehiculo).toEqual([expect.objectContaining({ placas: "QA-123" })]);
  });

  // TF-245
  test("la tarjeta visitas en el día abre la bitácora con las entradas de hoy", async ({ page, back }) => {
    back.simularDesde("accesos", ["script_turnos__load_shift", "get_stats__get_stats"]);
    back.simularDesde("bitacoras", ["script_turnos__list_bitacora2", "filters__in_and_out"]);
    await abrir(page, "accesos");

    await page.getByText("Visitas En El Día").click({ timeout: 45_000 });

    await expect(page).toHaveURL(/\/dashboard\/bitacoras/, { timeout: 30_000 });
    await expect
      .poll(() => back.llamadas("script_turnos.py:list_bitacora2").some((b) => b.filterDate === "today"), { timeout: 45_000 })
      .toBe(true);
  });

  // TF-376
  test("elegir Scanner guarda la preferencia y Resetear preferencia la quita", async ({ page, back }) => {
    await abrirNuevoAcceso(page, back);
    const preferencia = () => page.evaluate(() => localStorage.getItem("scan_preference"));

    await page.getByRole("button", { name: "Escanear Pase", exact: true }).click();
    await page.getByRole("dialog", { name: "Escanea Pase" }).getByRole("button", { name: "Utilizar Scanner" }).click();
    await expect(page.getByRole("button", { name: "Escanear con Scanner" })).toBeVisible();
    expect(await preferencia()).toBe("scanner");
    // Con el lector, el cursor queda en el campo para escanear.
    await expect(page.getByPlaceholder("Escanear Pase")).toBeFocused();

    await page.getByTitle("Resetear preferencia").click();
    await expect(page.getByRole("button", { name: "Escanear Pase", exact: true })).toBeVisible();
    expect(await preferencia()).toBeNull();
  });

  // TF-377
  test("elegir Cámara guarda la preferencia y abre el lector con la cámara", async ({ page, back }) => {
    await abrirNuevoAcceso(page, back);

    await page.getByRole("button", { name: "Escanear Pase", exact: true }).click();
    await page.getByRole("dialog", { name: "Escanea Pase" }).getByRole("button", { name: "Utilizar Cámara" }).click();
    await expect(page.getByRole("dialog", { name: "Escanea un pase con la camara" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("scan_preference"))).toBe("camera");
    // Al cerrar el lector, el botón ya dice con qué se escanea.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Escanear con Cámara" })).toBeVisible();
  });
});
