import { test, expect, abrir } from "../support/fixtures";

/**
 * workflow-logs · formulario: /dashboard/workflow-logs (Logs de workflows).
 * Pantalla de solo lectura; sus llamadas empiezan con list_/get_ y el candado
 * las deja pasar al back real, así que se simulan todas. workflow_logs_sdk.py
 * escribe la respuesta de Sanic sin revisar el status: un 500/504 llega como
 * success:true con {error}.
 */
const LISTA = "workflow_logs_sdk.py:list_workflow_logs";
const FILTROS = "workflow_logs_sdk.py:get_workflow_log_filters";
const DETALLE = "workflow_logs_sdk.py:get_workflow_log_detail";

/** Así contesta workflow_logs_sdk.py cuando Sanic regresa 504. */
const ERROR_SANIC = { success: true, response: { error: "Linkaform no respondio a tiempo" } };

const FILA = {
  id: "0000000000000000000000f2",
  success: true,
  name: "Avisar al supervisor QA",
  rule: 2,
  rule_label: "Crear registro",
  rule_name: "create_record",
  event: "created",
  event_label: "Creado",
  form_id: 5001,
  form_name: "Incidencias QA",
  folio: "INC-QA-1",
  user_id: 10,
  user_name: "Ana QA",
  created_at: "2026-12-10T16:00:00Z",
  record_id: "0000000000000000000000a1",
  workflow_record_id: "0000000000000000000000a2",
  has_log: false,
  log_url: "",
  error: "",
};

test.describe("workflow-logs · formulario", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-194
  test("si el detalle no carga el panel avisa el error", { tag: "@bug-1823" }, async ({ page, back }) => {
    back.simular(LISTA, { success: true, response: { data: { records: [FILA], has_next: false, actual_page: 1, records_on_page: 1 } } });
    back.simular(FILTROS, {
      success: true,
      response: {
        data: {
          rule: [{ value: 2, label: "Crear registro" }],
          event: [{ value: "created", label: "Creado" }],
          workflow: [{ value: "Avisar al supervisor QA", label: "Avisar al supervisor QA" }],
          form: [{ value: 5001, label: "Incidencias QA" }],
          user: [{ value: 10, label: "Ana QA" }],
        },
      },
    });
    back.simular(DETALLE, ERROR_SANIC);
    await abrir(page, "workflow-logs");

    await page.getByTitle("Ver detalle").first().click({ timeout: 45_000 });
    const panel = page.getByRole("dialog", { name: "Detalle del workflow" });
    await expect.poll(() => back.llamadas(DETALLE).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(DETALLE)[0]).toMatchObject({ log_id: FILA.id });
    // Hoy el cuerpo del panel queda en blanco, sin mensaje.
    await expect(panel.getByText(/Linkaform no respondio a tiempo/)).toBeVisible({ timeout: 10_000 });
  });

  // TF-484
  test("el filtro acción manda la acción elegida", async ({ page, back }) => {
    back.simular(LISTA, { success: true, response: { data: { records: [FILA], has_next: false, actual_page: 1, records_on_page: 1 } } });
    back.simular(FILTROS, {
      success: true,
      response: {
        data: {
          rule: [{ value: 2, label: "Crear registro" }, { value: 5, label: "Ejecutar script" }],
          event: [], workflow: [], form: [], user: [],
        },
      },
    });
    await abrir(page, "workflow-logs");
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    // Acción viene desplegada en el panel; si no, se abre con su encabezado.
    const ejecutar = page.getByRole("button", { name: "Ejecutar script", exact: true });
    if (!(await ejecutar.isVisible())) await page.getByRole("button", { name: "Acción" }).click();
    await ejecutar.click();

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.rules, { timeout: 10_000 }).toEqual(["5"]);
  });

  // TF-558
  test("cambiar un filtro en la página 2 no pide con el offset viejo", { tag: "@bug-1962" }, async ({ page, back }) => {
    back.simular(LISTA, { success: true, response: { data: { records: [FILA], has_next: true, actual_page: 1, records_on_page: 1 } } });
    back.simular(FILTROS, {
      success: true,
      response: { data: { rule: [], workflow: [], form: [], user: [], event: [{ value: "created", label: "Creado" }, { value: "edited", label: "Editado" }] } },
    });
    await abrir(page, "workflow-logs");
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Go to next page" }).click();
    await expect.poll(() => back.llamadas(LISTA).at(-1)?.offset, { timeout: 10_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    const editado = page.getByRole("button", { name: "Editado", exact: true });
    if (!(await editado.isVisible())) await page.getByRole("button", { name: "Evento" }).click();
    await editado.click();

    await expect.poll(() => back.llamadas(LISTA).at(-1), { timeout: 10_000 }).toMatchObject({ events: ["edited"], offset: 0 });
    // Hoy la página se reinicia en un efecto: antes sale una petición con el filtro nuevo y el offset de la página 2.
    expect(back.llamadas(LISTA).filter((b) => b.events?.length && b.offset > 0)).toHaveLength(0);
  });

  // TF-485
  test("el detalle muestra el payload que el workflow mandó al destino", async ({ page, back }) => {
    back.simular(LISTA, { success: true, response: { data: { records: [FILA], has_next: false, actual_page: 1, records_on_page: 1 } } });
    back.simular(FILTROS, { success: true, response: { data: { rule: [], event: [], workflow: [], form: [], user: [] } } });
    back.simular(DETALLE, {
      success: true,
      response: { data: { workflow_request: { form_id: 5002, answers: { folio_origen: "INC-QA-1" } }, record_request: { folio: "INC-QA-1" } } },
    });
    await abrir(page, "workflow-logs");

    await page.getByTitle("Ver detalle").first().click({ timeout: 45_000 });
    const panel = page.getByRole("dialog", { name: "Detalle del workflow" });
    await expect.poll(() => back.llamadas(DETALLE).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(DETALLE)[0]).toMatchObject({ log_id: FILA.id });

    // Cada sección es un <details> cerrado: se abre con su título.
    await panel.getByText("Payload enviado al destino").click();
    const seccion = panel.locator("details").filter({ hasText: "Payload enviado al destino" });
    await expect(seccion).toContainText('"folio_origen": "INC-QA-1"');
    await expect(panel.getByText("Registro que disparó el workflow")).toBeVisible();
  });

  // TF-509
  test("si la lista de logs no carga avisa el error", { tag: "@bug-1819" }, async ({ page, back }) => {
    back.simular(LISTA, ERROR_SANIC);
    back.simular(FILTROS, { success: true, response: { data: { rule: [], event: [], workflow: [], form: [], user: [] } } });
    await abrir(page, "workflow-logs");

    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);
    // Hoy el hook no ve el error y la tabla dice "No se encontraron registros".
    await expect(page.getByText(/Linkaform no respondio a tiempo/).first()).toBeVisible({ timeout: 30_000 });
  });

  // TF-510
  test("el filtro formulario manda el formulario elegido", async ({ page, back }) => {
    back.simular(LISTA, { success: true, response: { data: { records: [FILA], has_next: false, actual_page: 1, records_on_page: 1 } } });
    back.simular(FILTROS, {
      success: true,
      response: { data: { rule: [], event: [], workflow: [], form: [{ value: 5001, label: "Incidencias QA" }], user: [] } },
    });
    await abrir(page, "workflow-logs");
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    const panel = page.locator("aside");
    await panel.getByRole("button", { name: "Formulario", exact: true }).click();
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar formulario..." }).click();
    await page.getByRole("option", { name: "Incidencias QA", exact: true }).click();

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.form_ids, { timeout: 10_000 }).toEqual(["5001"]);
  });

  // TF-297
  test("la siguiente página pide los logs que siguen", async ({ page, back }) => {
    back.simular(LISTA, { success: true, response: { data: { records: [FILA], has_next: true, actual_page: 1, records_on_page: 1 } } });
    back.simular(FILTROS, { success: true, response: { data: { rule: [], event: [], workflow: [], form: [], user: [] } } });
    await abrir(page, "workflow-logs");
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);
    const { limit } = back.llamadas(LISTA).at(-1);

    await page.getByRole("button", { name: "Go to next page" }).click();

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.offset, { timeout: 10_000 }).toBe(limit);
  });

  // TF-537
  test("copiar id en el detalle copia el id del log del workflow", async ({ page, back, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    back.simular(LISTA, { success: true, response: { data: { records: [FILA], has_next: false, actual_page: 1, records_on_page: 1 } } });
    back.simular(FILTROS, { success: true, response: { data: { rule: [], event: [], workflow: [], form: [], user: [] } } });
    back.simular(DETALLE, { success: true, response: { data: {} } });
    await abrir(page, "workflow-logs");

    await page.getByTitle("Ver detalle").first().click({ timeout: 45_000 });
    await page.getByRole("dialog", { name: "Detalle del workflow" }).getByTitle("Copiar ID").click();

    await expect(page.getByText("ID copiado")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(FILA.id);
  });

  // TF-299
  test("el filtro evento manda el evento elegido", async ({ page, back }) => {
    back.simular(LISTA, { success: true, response: { data: { records: [FILA], has_next: false, actual_page: 1, records_on_page: 1 } } });
    back.simular(FILTROS, {
      success: true,
      response: {
        data: {
          rule: [], workflow: [], form: [], user: [],
          // Valores reales de record_status (datos reales 2026-12-17: created y edited).
          event: [{ value: "created", label: "Creado" }, { value: "edited", label: "Editado" }],
        },
      },
    });
    await abrir(page, "workflow-logs");
    await expect.poll(() => back.llamadas(LISTA).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    const editado = page.getByRole("button", { name: "Editado", exact: true });
    if (!(await editado.isVisible())) await page.getByRole("button", { name: "Evento" }).click();
    await editado.click();

    await expect.poll(() => back.llamadas(LISTA).at(-1)?.events, { timeout: 10_000 }).toEqual(["edited"]);
  });
});
