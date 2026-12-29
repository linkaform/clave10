import { readFileSync } from "node:fs";
import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * script-logs · formulario: /dashboard/script-logs (Logs de scripts). Pantalla
 * de solo lectura; sus llamadas empiezan con list_/get_ y el candado las deja
 * pasar al back real, así que se simulan todas. script_logs_sdk.py escribe la
 * respuesta de Sanic sin revisar el status: un 500/504 llega como
 * success:true con {error}.
 */
const LISTA = "script_logs_sdk.py:list_script_logs";
const FILTROS = "script_logs_sdk.py:get_script_log_filters";
const CONTENIDO = "script_logs_sdk.py:get_script_log_content";

/** Así contesta script_logs_sdk.py cuando Sanic regresa 504. */
const ERROR_SANIC = { success: true, response: { error: "Linkaform no respondio a tiempo" } };

/** Así contesta el runner cuando el script lanza una excepción (HTTP 400). */
const errorDelRunner = (msg: string) => ({ success: false, response: {}, error: { exception: { title: "Error", msg: [msg], status_code: 400 } } });

const FILA = {
  id: "0000000000000000000000f1",
  status: "done",
  run_success: true,
  script_id: 101,
  script_name: "reporte_qa.py",
  user_id: 10,
  user_name: "Ana QA",
  start_date: "2026-12-10T16:00:00Z",
  end_date: "2026-12-10T16:00:04Z",
  duration: 4.2,
  has_log: true,
  log_url: "https://f000.backblazeb2.com/file/qa/reporte_qa_1.log",
};

const pagina = (records: unknown[]) => ({
  success: true,
  response: { data: { records, has_next: false, actual_page: 1, records_on_page: records.length } },
});

/** Simula la lista y las opciones de filtros; abre la pantalla. */
async function abrirScriptLogs(page: Page, back: Back, lista: unknown = pagina([FILA])) {
  back.simular(LISTA, lista as any);
  back.simular(FILTROS, {
    success: true,
    response: { data: { script: [{ value: 101, label: "reporte_qa.py" }], user: [{ value: 10, label: "Ana QA" }], status: ["running", "done"] } },
  });
  await abrir(page, "script-logs");
}

test.describe("script-logs · formulario", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-190
  test("si la lista de logs no carga avisa el error", { tag: "@bug-1819" }, async ({ page, back }) => {
    await abrirScriptLogs(page, back, ERROR_SANIC);

    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);
    // Hoy el hook no ve el error y la tabla dice "No se encontraron registros".
    await expect(page.getByText(/Linkaform no respondio a tiempo/).first()).toBeVisible({ timeout: 30_000 });
  });

  // TF-191
  test("si no se pudo bajar el log el panel avisa el error", { tag: "@bug-1820" }, async ({ page, back }) => {
    back.simular(CONTENIDO, ERROR_SANIC);
    await abrirScriptLogs(page, back);

    await page.getByTitle("Ver log").first().click({ timeout: 45_000 });
    const panel = page.getByRole("dialog", { name: "Log del script" });
    await expect.poll(() => back.llamadas(CONTENIDO).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CONTENIDO)[0]).toMatchObject({ log_url: FILA.log_url });
    // Hoy el panel dice "(log vacío)" con Descargar y Copiar deshabilitados.
    await expect(panel.getByText(/Linkaform no respondio a tiempo/)).toBeVisible({ timeout: 10_000 });
  });

  // TF-192
  test("si el runner falla al bajar el log el panel muestra el motivo", { tag: "@bug-1821" }, async ({ page, back }) => {
    // El script truena al leer como JSON una respuesta que no lo es (p. ej. un 502 en HTML del proxy).
    back.simular(CONTENIDO, errorDelRunner("Expecting value: line 1 column 1 (char 0)"));
    await abrirScriptLogs(page, back);

    await page.getByTitle("Ver log").first().click({ timeout: 45_000 });
    const panel = page.getByRole("dialog", { name: "Log del script" });
    // React Query reintenta 3 veces antes de mostrar el error.
    await expect(panel.getByText(/Error al obtener el log/)).toBeVisible({ timeout: 30_000 });
    // Hoy dice "Error al obtener el log: [object Object]".
    await expect(panel.getByText(/Expecting value/)).toBeVisible();
  });

  // TF-193
  test("actualizar con el filtro este mes busca hasta la hora actual", { tag: "@bug-1822" }, async ({ page, back }) => {
    // Reloj controlado desde la hora real, para poder adelantarlo sin vencer la sesión.
    await page.clock.install();
    await abrirScriptLogs(page, back, pagina([]));
    await expect(page.getByText("No se encontraron registros")).toBeVisible({ timeout: 45_000 });

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    await page.getByRole("combobox").filter({ hasText: "Todos" }).click();
    await page.getByRole("option", { name: "Este mes" }).click();
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.date2, { timeout: 10_000 }).toBeTruthy();
    const llamadasAntes = back.llamadas(LISTA).length;
    const hastaAlElegir = new Date(back.llamadas(LISTA).at(-1).date2).getTime();
    // Cierra el drawer con un clic en el fondo.
    await page.mouse.click(1000, 400);

    await page.clock.fastForward("01:00");
    await page.getByTitle("Actualizar").first().click();

    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 10_000 }).toBeGreaterThan(llamadasAntes);
    // Hoy date2 se queda en la hora en que se eligió "Este mes": Actualizar no trae lo que corrió después.
    const hastaAlActualizar = new Date(back.llamadas(LISTA).at(-1).date2).getTime();
    expect(hastaAlActualizar).toBeGreaterThanOrEqual(hastaAlElegir + 30_000);
  });

  // TF-481
  test("el filtro script pide solo los logs de ese script", async ({ page, back }) => {
    await abrirScriptLogs(page, back);
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    // "Script" también es una pestaña de la página: se busca dentro del panel.
    const panel = page.locator("aside");
    await panel.getByRole("button", { name: "Script", exact: true }).click();
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar script..." }).click();
    await page.getByRole("option", { name: "reporte_qa.py", exact: true }).click();

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.script_ids, { timeout: 10_000 }).toEqual(["101"]);
  });

  // TF-557
  test("cambiar un filtro en la página 2 no pide con el offset viejo", { tag: "@bug-1962" }, async ({ page, back }) => {
    await abrirScriptLogs(page, back, { success: true, response: { data: { records: [FILA], has_next: true, actual_page: 1, records_on_page: 1 } } });
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Go to next page" }).click();
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.offset, { timeout: 10_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    const conError = page.getByRole("button", { name: "Con error", exact: true });
    if (!(await conError.isVisible())) await page.getByRole("button", { name: "Estado" }).click();
    await conError.click();

    await expect.poll(() => back.llamadas(LISTA).at(-1), { timeout: 10_000 }).toMatchObject({ run_success: false, offset: 0 });
    // Hoy la página se reinicia en un efecto: antes sale una petición con el filtro nuevo y el offset de la página 2.
    expect(back.llamadas(LISTA).filter((b) => b.run_success === false && b.offset > 0)).toHaveLength(0);
  });

  // TF-482
  test("el filtro duración manda el rango en segundos", async ({ page, back }) => {
    await abrirScriptLogs(page, back);
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    const panel = page.locator("aside");
    await panel.getByRole("button", { name: "Duración", exact: true }).click();
    await panel.getByRole("button", { name: "10 s – 1 min", exact: true }).click();

    await expect.poll(() => back.llamadas(LISTA).at(-1), { timeout: 10_000 }).toMatchObject({ min_duration: "10", max_duration: "60" });
  });

  // TF-483
  test("ver log muestra el contenido que regresa el back", async ({ page, back }) => {
    back.simular(CONTENIDO, { success: true, response: { data: { content: "INICIO reporte_qa.py\nRegistros procesados: 12\nFIN OK" } } });
    await abrirScriptLogs(page, back);

    await page.getByTitle("Ver log").first().click({ timeout: 45_000 });
    const panel = page.getByRole("dialog", { name: "Log del script" });

    await expect.poll(() => back.llamadas(CONTENIDO).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CONTENIDO)[0]).toMatchObject({ log_url: FILA.log_url });
    await expect(panel.getByText(/Registros procesados: 12/)).toBeVisible({ timeout: 10_000 });
  });

  // TF-507
  test("la fecha personalizada manda la hora elegida", { tag: "@bug-1947" }, async ({ page, back }) => {
    await abrirScriptLogs(page, back);
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    await page.getByRole("combobox").filter({ hasText: "Todos" }).click();
    await page.getByRole("option", { name: "Personalizado" }).click();
    // Cada selector abre un calendario con columnas de horas y minutos; la de horas va primero.
    const elegir = async (campo: string, dia: string, hora: string) => {
      await page.locator("div.space-y-1").filter({ hasText: campo }).getByRole("button").first().click();
      const calendario = page.locator("[data-radix-popper-content-wrapper]").last();
      await calendario.getByRole("gridcell", { name: dia, exact: true }).first().click();
      await calendario.getByRole("button", { name: hora, exact: true }).first().click();
      await page.keyboard.press("Escape");
    };
    await elegir("Desde", "1", "10");
    await elegir("Hasta", "2", "18");

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.date2, { timeout: 10_000 }).toBeTruthy();
    const { date1, date2 } = back.llamadas(LISTA).at(-1);
    // Hoy buildDateRange pone 00:00 y 23:59 sin importar la hora elegida.
    expect(new Date(date1).getHours()).toBe(10);
    expect(new Date(date2).getHours()).toBe(18);
  });

  // TF-508
  test("descargar log baja el archivo con el contenido del log", async ({ page, back }) => {
    back.simular(CONTENIDO, { success: true, response: { data: { content: "INICIO reporte_qa.py\nRegistros procesados: 12\nFIN OK" } } });
    await abrirScriptLogs(page, back);

    await page.getByTitle("Ver log").first().click({ timeout: 45_000 });
    const panel = page.getByRole("dialog", { name: "Log del script" });
    await expect(panel.getByText(/Registros procesados: 12/)).toBeVisible({ timeout: 10_000 });
    const descarga = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Descargar .log" }).click();

    const archivo = await descarga;
    expect(archivo.suggestedFilename()).toBe(`reporte_qa.py_${FILA.id}.log`);
    const ruta = await archivo.path();
    expect(readFileSync(ruta, "utf8")).toContain("Registros procesados: 12");
  });

  // TF-296
  test("la siguiente página pide los logs que siguen", async ({ page, back }) => {
    await abrirScriptLogs(page, back, {
      success: true,
      response: { data: { records: [FILA], has_next: true, actual_page: 1, records_on_page: 1 } },
    });
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);
    const { limit } = back.llamadas(LISTA).at(-1);

    await page.getByRole("button", { name: "Go to next page" }).click();

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.offset, { timeout: 10_000 }).toBe(limit);
  });

  // TF-535
  test("copiar en el panel copia el contenido del log", async ({ page, back, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    back.simular(CONTENIDO, { success: true, response: { data: { content: "INICIO reporte_qa.py\nFIN OK" } } });
    await abrirScriptLogs(page, back);

    await page.getByTitle("Ver log").first().click({ timeout: 45_000 });
    const panel = page.getByRole("dialog", { name: "Log del script" });
    await expect(panel.getByText(/FIN OK/)).toBeVisible({ timeout: 10_000 });
    await panel.getByRole("button", { name: "Copiar", exact: true }).click();

    await expect(page.getByText("Log copiado")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("INICIO reporte_qa.py\nFIN OK");
  });

  // TF-536
  test("copiar id en el panel copia el id del log", async ({ page, back, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    back.simular(CONTENIDO, { success: true, response: { data: { content: "FIN OK" } } });
    await abrirScriptLogs(page, back);

    await page.getByTitle("Ver log").first().click({ timeout: 45_000 });
    await page.getByRole("dialog", { name: "Log del script" }).getByTitle("Copiar ID").click();

    await expect(page.getByText("ID copiado")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(FILA.id);
  });

  // TF-298
  test("el filtro estado con error pide los terminados con error", async ({ page, back }) => {
    await abrirScriptLogs(page, back);
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    // Estado viene desplegado en el panel; si no, se abre con su encabezado.
    const conError = page.getByRole("button", { name: "Con error", exact: true });
    if (!(await conError.isVisible())) await page.getByRole("button", { name: "Estado" }).click();
    await conError.click();

    // "Con error" es un estado derivado: terminado (done) y run_success false.
    await expect.poll(() => back.llamadas(LISTA).at(-1), { timeout: 10_000 }).toMatchObject({ status: "done", run_success: false });
  });
});
