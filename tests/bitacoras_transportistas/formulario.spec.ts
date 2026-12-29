import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * bitacoras_transportistas · formulario: lo que mandan los modales "Nuevo
 * Acceso Transportista" y "Registrar llegada de pase" de Control de patio, y
 * lo que muestran con la respuesta del back (Sanic, transportistas_sdk.py).
 * El turno abierto, la bitácora vacía y el pase programado salen de
 * respuestas guardadas; todas las escrituras se simulan, y la subida de fotos
 * (va directo a cloud_upload, fuera de scripts/run) también se intercepta:
 * nunca se crea una visita ni se sube un archivo de verdad.
 */
const ALTA = "transportistas_sdk.py:create_visit_transportista";
const OCR = "ocr_docs_sdk.py:ocr_acceso_transportista";
const PASE = "PT-QA-1";
const PASE_ID = "0000000000000000000000e1";
const FOTO = { name: "licencia.jpg", mimeType: "image/jpeg", buffer: Buffer.from("foto de prueba") };

/** Respuesta del mini-back cuando el script lanza LKFException (HTTP 400). */
async function falloDelBack(page: Page, option: string, mensaje: string) {
  await page.route("**/scripts/run/", async (route) => {
    if (route.request().postDataJSON()?.option !== option) return route.fallback();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: [mensaje] } } }),
    });
  });
}

/** Subida de fotos: `ok` responde como la nube; si no, como un error de la nube. */
async function subidaDeFotos(page: Page, ok: boolean) {
  await page.route("**/cloud_upload/**", (route) =>
    route.fulfill({
      status: ok ? 200 : 500,
      contentType: "application/json",
      body: JSON.stringify(
        ok
          ? { file: "https://f001.backblazeb2.com/file/qa/licencia-qa.jpg", file_name: "licencia-qa.jpg" }
          : { error: "No se pudo guardar el archivo." },
      ),
    }),
  );
}

async function abrirControlDePatio(page: Page, back: Back, cambios: Record<string, (data: any) => void> = {}) {
  back.simularDesde("bitacoras_transportistas", [
    "script_turnos__load_shift",
    "transportistas_sdk__get_bitac_transportista_records",
    "filters_sdk__transportistas",
    "transportistas_sdk__get_pass_transportista",
  ], cambios);
  await abrir(page, "bitacoras_transportistas");
  // Mientras llegan las lecturas reales (encabezado, menús) la página se
  // queda en el spinner; tras un update de prod puede pasar de 30 s.
  await expect(page.getByRole("button", { name: "Nuevo Acceso Transportista" })).toBeVisible({ timeout: 45_000 });
}

/** Nuevo Acceso: Entrega, Torton y la foto de la licencia. */
async function capturarLlegada(page: Page) {
  await page.getByRole("button", { name: "Nuevo Acceso Transportista" }).click();
  await page.getByRole("button", { name: /^Entrega/ }).click();
  await page.getByRole("button", { name: /^Torton/ }).click();
  await page.getByRole("button", { name: "Documento del conductor" }).click();
  await page.locator('input[type="file"]').setInputFiles(FOTO);
}

/** Registrar llegada: busca el pase por su folio y llega al formulario. */
async function buscarPasePorFolio(page: Page) {
  await page.getByTitle("Registrar llegada de pase").click();
  await page.getByPlaceholder("Folio o ID del pase de entrada").fill(PASE);
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
}

const LISTA = "transportistas_sdk.py:get_bitac_transportista_records";
const CAMPOS = "transportistas_sdk.py:get_search_fields";
/** Campos del buscador como los arma Sanic (transportistas_search_fields). */
const CAMPOS_BUSCADOR = {
  success: true,
  response: {
    data: [
      { key: "folio", label: "Folio", type: "text" },
      { key: "placas", label: "Placas", type: "text" },
      { key: "conductor", label: "Conductor", type: "text" },
      { key: "proveedor_cliente", label: "Proveedor / cliente", type: "text" },
      { key: "estatus", label: "Estatus", type: "enum", options: [{ value: "arribo", label: "Arribo" }, { value: "carga_descarga", label: "Carga descarga" }] },
      { key: "tipo_de_operacion", label: "Operación", type: "text" },
      { key: "tipo_de_vehiculo", label: "Tipo de vehículo", type: "text" },
      { key: "anden_asignado", label: "Andén", type: "text" },
      { key: "material", label: "Material", type: "text" },
    ],
  },
};

/** Panel de filtros como lo arma Sanic (get_filters_transportistas). */
const FILTROS_PANEL = [
  { defaultDisplayOpen: true, key: "estatus", label: "Estatus", type: "multiple", options: [{ label: "Arribo", value: "arribo" }, { label: "Carga descarga", value: "carga_descarga" }] },
  { defaultDisplayOpen: false, key: "tipo_de_vehiculo", label: "Tipo de vehículo", type: "multiselect", options: [{ label: "Torton", value: "Torton" }] },
  { defaultDisplayOpen: false, key: "proveedor_cliente", label: "Empresa / Transportista", type: "multiselect", options: [{ label: "Proveedor QA", value: "Proveedor QA" }] },
  { defaultDisplayOpen: false, key: "anden_asignado", label: "Andén asignado", type: "multiselect", options: [{ label: "Andén QA", value: "Andén QA" }] },
];
const conPanel = { filters_sdk__transportistas: (data: any[]) => data.push(...FILTROS_PANEL) };

/** Abre el panel de filtros (en el kanban es un cajón lateral). */
async function abrirFiltros(page: Page) {
  await page.locator("div.fixed > button:has(svg.lucide-sliders-horizontal)").click();
  return page.locator("aside.translate-x-0");
}

/** Sugerencia del buscador cuyo texto es exactamente `texto`. */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer").filter({ has: page.locator("span").filter({ hasText: texto }) });

/** Unidad en Arribo para el kanban (la lista guardada viene vacía). */
const UNIDAD = {
  _id: "0000000000000000000000f2", folio: "BT-QA-2", estatus: "arribo", placas: "QA-777-T",
  proveedor_cliente: "Proveedor QA", tipo_de_operacion: "Entrega", ubicacion: "Planta Monterrey", area: "Caseta Principal",
};

/** Abre Control de patio con UNIDAD en la lista y las etapas de la cuenta guardadas. */
async function abrirConUnidad(page: Page, back: Back) {
  back.simularDesde("accesos/transportista", ["transportistas_sdk__get_config_flujo_transportistas"]);
  await abrirControlDePatio(page, back, {
    transportistas_sdk__get_bitac_transportista_records: (data) => {
      data.records.push(UNIDAD);
      Object.assign(data, { total_records: 1, records_on_page: 1 });
    },
  });
}

test.describe("bitacoras_transportistas · formulario", () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ page, back }) => {
    await abrirControlDePatio(page, back);
  });

  // TF-024
  test("al registrar la llegada buscando por folio manda el id del pase", { tag: "@bug-1660" }, async ({ page, back }) => {
    back.simular(ALTA, { success: true, response: { data: { status_code: 201, json: {} } } });

    await buscarPasePorFolio(page);
    await page.getByRole("button", { name: "Confirmar llegada" }).click();

    await expect.poll(() => back.llamadas(ALTA).length, { timeout: 10_000 }).toBe(1);
    const [body] = back.llamadas(ALTA);
    // El back busca la visita programada por el id del pase. Antes mandaba el folio buscado
    // y el back creaba otra bitácora. Corregido en d8aab1e2.
    expect(body.payload.num_de_pase).toBe(PASE_ID);
  });

  // TF-025
  test("registra el acceso con la operación, la caseta, el vehículo y la orden de compra", async ({ page, back }) => {
    await subidaDeFotos(page, true);
    back.simular(OCR, {
      success: true,
      response: {
        status_code: 200,
        data: { vehiculo: { transportista: "Transportes QA", placa: "QA-456" }, embarque: { no_orden_compra: "OC-1234" } },
      },
    });
    back.simular(ALTA, { success: true, response: { data: { status_code: 201, json: {} } } });

    await capturarLlegada(page);
    await expect(page.getByText("Archivo cargado con éxito")).toBeVisible();
    await page.getByRole("button", { name: "Analizar y continuar" }).click();
    await page.getByRole("button", { name: "Registrar acceso" }).click();

    await expect.poll(() => back.llamadas(ALTA).length, { timeout: 10_000 }).toBe(1);
    const { payload } = back.llamadas(ALTA)[0];
    expect(payload).toMatchObject({
      tipo_operacion: "Entrega",
      ubicacion: "Planta Monterrey",
      area: "Caseta Principal",
      vehiculo: expect.objectContaining({ transportista: "Transportes QA", tipo_vehiculo: "Torton", placa: "QA-456" }),
      embarque: expect.objectContaining({ no_orden_compra: "OC-1234" }),
    });
    expect(payload.documentos_adicionales).toEqual([
      expect.objectContaining({ file_url: "https://f001.backblazeb2.com/file/qa/licencia-qa.jpg" }),
    ]);
  });

  // TF-026
  test("avisa si la subida de una foto falla", { tag: "@bug-1661" }, async ({ page }) => {
    await subidaDeFotos(page, false);

    await capturarLlegada(page);

    // Antes decía "Archivo cargado con éxito" aunque la nube rechazara la foto. Corregido en deb14ae4.
    await expect(page.getByText(/error al subir/i)).toBeVisible();
    await expect(page.getByText("Archivo cargado con éxito")).toBeHidden();
  });

  // TF-027
  test("muestra el mensaje del back si no se puede registrar el acceso", { tag: "@bug-1662" }, async ({ page, back }) => {
    const mensaje = "La placa QA-456 ya tiene una visita abierta.";
    await subidaDeFotos(page, true);
    back.simular(OCR, {
      success: true,
      response: {
        status_code: 200,
        data: { vehiculo: { transportista: "Transportes QA", placa: "QA-456" }, embarque: { no_orden_compra: "OC-1234" } },
      },
    });
    await falloDelBack(page, "create_visit_transportista", mensaje);

    await capturarLlegada(page);
    await expect(page.getByText("Archivo cargado con éxito")).toBeVisible();
    await page.getByRole("button", { name: "Analizar y continuar" }).click();
    await page.getByRole("button", { name: "Registrar acceso" }).click();

    // Antes mostraba "Error 400": apiPost no leía el mensaje del runner. Corregido en 0a772960.
    await expect(page.getByText(mensaje)).toBeVisible();
  });

  // TF-028
  test("muestra el mensaje del back si no se puede confirmar la llegada", { tag: "@bug-1662" }, async ({ page }) => {
    const mensaje = "Este pase ya fue registrado en la bitácora.";
    await falloDelBack(page, "create_visit_transportista", mensaje);

    await buscarPasePorFolio(page);
    await page.getByRole("button", { name: "Confirmar llegada" }).click();

    // Antes siempre decía "No se pudo registrar la llegada.". Corregido en 01ec7bc7.
    await expect(page.getByText(mensaje)).toBeVisible();
  });

  // TF-460
  test("cambiar el andén desde la tarjeta manda el andén elegido", async ({ page, back }) => {
    const GUARDAR = "transportistas_sdk.py:save_bitac_transportista_record";
    back.simular(GUARDAR, { success: true, response: { data: { status_code: 200, msg: "OK" } } });
    // La unidad ya trae andén: solo así sale el lápiz. Los andenes salen de get_andenes.
    back.simularDesde("accesos/transportista", ["transportistas_sdk__get_config_flujo_transportistas", "transportistas_sdk__get_andenes"]);
    await abrirControlDePatio(page, back, {
      transportistas_sdk__get_bitac_transportista_records: (data) => {
        data.records.push({ ...UNIDAD, anden_asignado: "Andén QA 1" });
        Object.assign(data, { total_records: 1, records_on_page: 1 });
      },
    });
    const tarjeta = page.getByRole("link").filter({ hasText: UNIDAD.placas });
    await tarjeta.getByText("Andén QA 1").locator("xpath=following::button[1]").click({ timeout: 10_000 });
    await page.getByRole("button", { name: "Andén QA 2" }).click();
    await page.getByRole("button", { name: "Confirmar andén" }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GUARDAR)[0]).toMatchObject({ record_id: UNIDAD._id, seccion: "estatus", payload: { anden: "Andén QA 2" } });
    await expect(page.getByText("Andén actualizado")).toBeVisible({ timeout: 10_000 });
  });

  // TF-461
  test("sin andén desde la tarjeta manda el andén vacío", async ({ page, back }) => {
    const GUARDAR = "transportistas_sdk.py:save_bitac_transportista_record";
    back.simular(GUARDAR, { success: true, response: { data: { status_code: 200, msg: "OK" } } });
    // La unidad ya trae andén: solo así sale el lápiz. Los andenes salen de get_andenes.
    back.simularDesde("accesos/transportista", ["transportistas_sdk__get_config_flujo_transportistas", "transportistas_sdk__get_andenes"]);
    await abrirControlDePatio(page, back, {
      transportistas_sdk__get_bitac_transportista_records: (data) => {
        data.records.push({ ...UNIDAD, anden_asignado: "Andén QA 1" });
        Object.assign(data, { total_records: 1, records_on_page: 1 });
      },
    });
    const tarjeta = page.getByRole("link").filter({ hasText: UNIDAD.placas });
    await tarjeta.getByText("Andén QA 1").locator("xpath=following::button[1]").click({ timeout: 10_000 });
    await page.getByRole("button", { name: "Sin andén" }).click();
    await page.getByRole("button", { name: "Confirmar andén" }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    // El front manda el andén vacío; que el back no lo quite es 2610-1486.
    expect(back.llamadas(GUARDAR)[0]).toMatchObject({ record_id: UNIDAD._id, seccion: "estatus", payload: { anden: "" } });
  });

  // TF-462
  test("la flecha de programados pide los programados del día siguiente", async ({ page, back }) => {
    const LISTA = "transportistas_sdk.py:get_bitac_transportista_records";
    // La columna Programados solo sale si la cuenta la tiene en kanban_view.
    back.simularDesde("accesos/transportista", ["transportistas_sdk__get_config_flujo_transportistas"], {
      transportistas_sdk__get_config_flujo_transportistas: (data) => { data.kanban_view = ["programados"]; },
    });
    await abrirControlDePatio(page, back);
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);

    const programados = page.locator("div").filter({ has: page.getByText("Programados", { exact: true }) }).filter({ has: page.locator("svg.lucide-chevron-right") }).last();
    await programados.locator("button:has(svg.lucide-chevron-right)").click({ timeout: 20_000 });

    await expect.poll(() => back.llamadas(LISTA).some((b: any) => b.fecha === iso(manana)), { timeout: 10_000 }).toBe(true);
  });

  // TF-201
  test("la paginación de la tabla muestra el rango real de la página", { tag: "@bug-1835" }, async ({ page, back }) => {
    // 60 visitas en páginas de 25; la respuesta depende del skip que manda la tabla.
    const visita = (n: number) => ({
      _id: `0000000000000000000003${String(n).padStart(2, "0")}`,
      folio: `BT-QA-${n}`,
      estatus: "arribo",
      tipo_de_operacion: "entrega",
      tipo_de_vehiculo: "Torton",
      placas_de_vehiculo: `QA-${n}`,
      fecha_hora_ingreso: "2026-12-10 08:00:00",
    });
    await abrirControlDePatio(page, back);
    back.simular("transportistas_sdk.py:get_bitac_transportista_records", (body: any) => {
      const skip = body.skip ?? 0;
      const limit = body.limit ?? 25;
      const records = Array.from({ length: Math.min(limit, 60 - skip) }, (_, i) => visita(skip + i + 1));
      return {
        success: true,
        response: { data: { records, total_records: 60, total_pages: 3, actual_page: skip / limit + 1, records_on_page: records.length } },
      };
    });

    await page.locator("button:has(svg.lucide-sheet)").click();
    await expect(page.getByText("Página 1 de 3")).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Siguiente" }).click();

    await expect(page.getByText("Página 2 de 3")).toBeVisible({ timeout: 10_000 });
    // Antes el texto estaba fijo en "1 - {records_on_page}" y en la página 2 decía "1 - 25 de 60 registros".
    // Corregido en ba5688bd.
    await expect(page.getByText(/de 60 registros/)).toHaveText(/26 - 50 de 60 registros/);
  });

  // TF-253
  test("una unidad en arribo sale en la columna arribo del kanban", async ({ page, back }) => {
    await abrirConUnidad(page, back);

    const tarjeta = page.getByRole("link").filter({ hasText: UNIDAD.placas });
    await expect(tarjeta).toBeVisible({ timeout: 10_000 });
    await expect(tarjeta).toContainText(UNIDAD.folio);
    await expect(tarjeta).toHaveAttribute("href", `/dashboard/accesos/transportista/${UNIDAD._id}`);
    // La tarjeta queda bajo el encabezado de su columna.
    const columna = page.locator("div").filter({ has: page.getByText("Arribo", { exact: true }) }).filter({ has: tarjeta }).last();
    await expect(columna).not.toContainText("Inspección entrada");
  });

  // TF-532
  test("terminado muestra lo que terminó hoy aunque haya entrado ayer", async ({ page, back }) => {
    // Fechas locales como las manda el back ("AAAA-MM-DD HH:MM:SS"); la columna compara con el día de hoy.
    const dia = (desfase: number) => {
      const d = new Date();
      d.setDate(d.getDate() + desfase);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const terminada = (n: number, ingreso: string, terminado: string) => ({
      ...UNIDAD,
      _id: `00000000000000000000009${n}`,
      folio: `BT-QA-9${n}`,
      placas: `QA-79${n}-T`,
      estatus: "terminado",
      fecha_hora_ingreso: `${ingreso} 08:00:00`,
      fecha_hora_terminado: `${terminado} 09:00:00`,
    });
    back.simularDesde("accesos/transportista", ["transportistas_sdk__get_config_flujo_transportistas"]);
    await abrirControlDePatio(page, back, {
      transportistas_sdk__get_bitac_transportista_records: (data) => {
        // Una entró ayer y terminó hoy; la otra entró antier y terminó ayer.
        data.records.push(terminada(1, dia(-1), dia(0)), terminada(2, dia(-2), dia(-1)));
        Object.assign(data, { total_records: 2, records_on_page: 2 });
      },
    });

    await expect(page.getByRole("link").filter({ hasText: "QA-791-T" })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("link").filter({ hasText: "QA-792-T" })).toHaveCount(0);
  });

  // TF-254
  test("descartar una tarjeta del kanban la manda como descartada", async ({ page, back }) => {
    const GUARDAR = "transportistas_sdk.py:save_bitac_transportista_record";
    back.simular(GUARDAR, { success: true, response: { data: { status_code: 200, msg: "OK" } } });
    await abrirConUnidad(page, back);

    await page.getByRole("link").filter({ hasText: UNIDAD.placas }).getByTitle("Descartar registro").click({ timeout: 10_000 });
    await page.getByRole("button", { name: "Descartar", exact: true }).click();

    await expect.poll(() => back.llamadas(GUARDAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GUARDAR)[0]).toMatchObject({ record_id: UNIDAD._id, seccion: "estatus", payload: { estatus: "descartado" } });
    await expect(page.getByText("Registro descartado")).toBeVisible({ timeout: 10_000 });
  });

  // TF-559
  test("un programado de mañana no muestra tiempo negativo", { tag: "@bug-1963" }, async ({ page, back }) => {
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    const dia = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, "0")}-${String(manana.getDate()).padStart(2, "0")}`;
    // La columna Programados solo sale si la cuenta la tiene en kanban_view.
    back.simularDesde("accesos/transportista", ["transportistas_sdk__get_config_flujo_transportistas"], {
      transportistas_sdk__get_config_flujo_transportistas: (data) => { data.kanban_view = ["programados"]; },
    });
    await abrirControlDePatio(page, back, {
      transportistas_sdk__get_bitac_transportista_records: (data) => {
        data.records.push({ ...UNIDAD, estatus: "programado", fecha_hora_ingreso: `${dia} 10:00:00` });
        Object.assign(data, { total_records: 1, records_on_page: 1 });
      },
    });
    const programados = page.locator("div").filter({ has: page.getByText("Programados", { exact: true }) }).filter({ has: page.locator("svg.lucide-chevron-right") }).last();
    await programados.locator("button:has(svg.lucide-chevron-right)").click({ timeout: 20_000 });

    const tarjeta = page.getByRole("link").filter({ hasText: UNIDAD.placas });
    await expect(tarjeta).toBeVisible({ timeout: 10_000 });
    // Hoy el tiempo en etapa resta la hora programada a la actual: sale en negativo.
    await expect(tarjeta).not.toContainText(/-\d+ ?(min|h)/);
  });

  // TF-560
  test("si la bitácora no carga avisa el error", { tag: "@bug-1964" }, async ({ page, back }) => {
    await falloDelBack(page, "get_bitac_transportista_records", "Bitácora QA no disponible");
    await abrirControlDePatio(page, back);

    // Hoy la página no lee el error de la lista: las columnas salen vacías sin aviso.
    const aviso = page.locator('[data-sonner-toast][data-type="error"]').or(page.getByText(/Bitácora QA no disponible/));
    await expect(aviso.first()).toBeVisible({ timeout: 20_000 });
  });

  // TF-340
  test("elegir Placas en el buscador filtra el kanban por las placas", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    await abrirControlDePatio(page, back);
    await page.getByPlaceholder("Buscar por folio, placas, conductor...").fill("QA-777");
    await sugerencia(page, /^Buscar QA-777 en\s*Placas$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "placas", values: ["QA-777"], exact: false });
  });

  // TF-341
  test("las sugerencias del buscador muestran cuántas unidades darían", async ({ page, back }) => {
    back.simular(CAMPOS, CAMPOS_BUSCADOR);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("transportistas_sdk.py:get_search_counts", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "placas" ? 2 : 0)) },
    }));
    await abrirControlDePatio(page, back);
    await page.getByPlaceholder("Buscar por folio, placas, conductor...").fill("QA-777");

    await expect(sugerencia(page, /^Buscar QA-777 en\s*Placas$/)).toContainText("2 registros", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar QA-777 en\s*Conductor$/)).toContainText("Sin resultados");
  });

  // TF-342
  test("el filtro Estatus Carga descarga del panel pide solo esa etapa", async ({ page, back }) => {
    await abrirControlDePatio(page, back, conPanel);
    const panel = await abrirFiltros(page);
    // La etiqueta viene del valor sin guion bajo (carga_descarga).
    await panel.getByRole("button", { name: "Carga descarga", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "estatus", values: ["carga_descarga"], exact: true });
  });

  // TF-343
  test("el filtro Empresa / Transportista del panel pide solo las unidades de esa empresa", async ({ page, back }) => {
    await abrirControlDePatio(page, back, conPanel);
    const panel = await abrirFiltros(page);
    // Empresa / Transportista arranca cerrado.
    await panel.getByRole("button", { name: "Empresa / Transportista" }).click();
    // react-select: el input tapa el placeholder, el clic va al control.
    await panel.locator("div[class*='-control']").filter({ hasText: "Buscar empresa / transportista..." }).click();
    await page.getByRole("option", { name: "Proveedor QA", exact: true }).click();

    await expect
      .poll(() => back.llamadas(LISTA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "proveedor_cliente", values: ["Proveedor QA"], exact: true });
  });

  // TF-360
  test("analizar y continuar manda cada foto con su url y el tipo de documento", async ({ page, back }) => {
    await subidaDeFotos(page, true);
    back.simular(OCR, { success: true, response: { status_code: 200, data: { vehiculo: { placa: "QA-456" } } } });

    await capturarLlegada(page);
    await expect(page.getByText("Archivo cargado con éxito")).toBeVisible();
    await page.getByRole("button", { name: "Analizar y continuar" }).click();

    await expect.poll(() => back.llamadas(OCR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(OCR)[0].image_source).toEqual([
      {
        file_url: "https://f001.backblazeb2.com/file/qa/licencia-qa.jpg",
        file_name: "licencia-qa.jpg",
        tipo_hint: "Documento del conductor: licencia de conducir o identificación",
      },
    ]);
    await expect(page.getByRole("button", { name: "Registrar acceso" })).toBeVisible();
  });

  // TF-361
  test("si la IA falla sin código de error avisa y se queda en las fotos", { tag: "@bug-1928" }, async ({ page, back }) => {
    await subidaDeFotos(page, true);
    // ocr_docs_sdk.py escribe la respuesta de Sanic tal cual: un error sin
    // status_code llega como éxito con { error }.
    back.simular(OCR, { success: true, response: { error: "Linkaform no respondio a tiempo" } });

    await capturarLlegada(page);
    await expect(page.getByText("Archivo cargado con éxito")).toBeVisible();
    await page.getByRole("button", { name: "Analizar y continuar" }).click();

    await expect(page.getByText(/Linkaform no respondio a tiempo|Error al analizar los documentos con IA/)).toBeVisible({ timeout: 10_000 });
    // Hoy pasa al formulario vacío sin avisar.
    await expect(page.getByRole("button", { name: "Registrar acceso" })).toBeHidden();
  });

  // TF-362
  test("buscar pase por folio pide ese pase y pasa a las fotos", async ({ page, back }) => {
    await page.getByTitle("Registrar llegada de pase").click();
    await page.getByPlaceholder("Folio o ID del pase de entrada").fill(PASE);
    await page.getByRole("button", { name: "Buscar" }).click();

    await expect.poll(() => back.llamadas("transportistas_sdk.py:get_pass_transportista").at(-1)?.record_id, { timeout: 10_000 }).toBe(PASE);
    await expect(page.getByRole("button", { name: "Continuar" })).toBeVisible();
  });

  // TF-363
  test("buscar un pase que no existe avisa y no avanza", async ({ page, back }) => {
    back.simular("transportistas_sdk.py:get_pass_transportista", { success: true, response: { data: {} } });
    await page.getByTitle("Registrar llegada de pase").click();
    await page.getByPlaceholder("Folio o ID del pase de entrada").fill("PT-QA-999");
    await page.getByRole("button", { name: "Buscar" }).click();

    await expect(page.getByText("No se encontró ningún pase con ese folio/id.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Continuar" })).toHaveCount(0);
  });

  // TF-364
  test("buscar un pase ya completado avisa que ya se registró", async ({ page, back }) => {
    await abrirControlDePatio(page, back, {
      transportistas_sdk__get_pass_transportista: (data) => Object.assign(data, { estado_transportista: "completado" }),
    });
    await page.getByTitle("Registrar llegada de pase").click();
    await page.getByPlaceholder("Folio o ID del pase de entrada").fill(PASE);
    await page.getByRole("button", { name: "Buscar" }).click();

    await expect(page.getByText("Este pase ya fue registrado anteriormente en la bitácora.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Continuar" })).toHaveCount(0);
  });

  // TF-375
  test("si descartar falla muestra el mensaje del back", async ({ page, back }) => {
    const mensaje = "El registro ya fue terminado y no se puede descartar.";
    await falloDelBack(page, "save_bitac_transportista_record", mensaje);
    await abrirConUnidad(page, back);

    await page.getByRole("link").filter({ hasText: UNIDAD.placas }).getByTitle("Descartar registro").click({ timeout: 10_000 });
    await page.getByRole("button", { name: "Descartar", exact: true }).click();

    await expect(page.getByText(mensaje)).toBeVisible({ timeout: 10_000 });
  });
});
