import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * rondines: /dashboard/rondines (pestañas recorridos, rondines, check-areas,
 * incidencias-rondines) y el detalle /dashboard/ver-recorrido/[id]. Las
 * listas salen vacías salvo lo que cada test necesita; el recorrido REC-QA-1
 * y la incidencia RON-QA-1 salen de respuestas guardadas. La caseta es "Caseta
 * QA" de "Planta QA" (booth-storage). Los filtros y el catálogo de grupos se
 * simulan porque el candado los bloquea por nombre. Todas las escrituras se
 * simulan. Si Sanic responde >= 400, dispatch() lanza y el runner contesta
 * HTTP 400 con success:false y error.exception (fallarCon). Si Sanic responde
 * 200 con el rechazo de LinkaForm adentro, llega como success:true con
 * { status_code: 400, type: "error" }.
 */
const RUTA = "rondines";
const UBICACION = "Planta QA";
const ID = "0000000000000000000000b1";
const CREAR = "rondines_sdk.py:create_rondin";
const BITACORA = "rondines_sdk.py:get_bitacora";
const ACTUALIZAR = "rondines_sdk.py:update_rondin";
const GENERAR = "rondines_sdk.py:create_incidencia_by_rondin";
const CHECKS = "rondines_sdk.py:get_all_checks";
const PAUSAR = "rondines_sdk.py:pause_or_play_rondin";
const ELIMINAR = "rondines_sdk.py:delete_rondin";
const INCIDENCIAS = "rondines_sdk.py:get_incidencias_rondines";
const VACIA = { success: true, response: { data: [] } };
/** Campos del buscador de cada pestaña como los arma Sanic (*_search_fields). */
const CAMPOS: Record<string, unknown[]> = {
  recorridos: [
    { key: "folio", label: "Folio", type: "text" },
    { key: "nombre_del_rondin", label: "Recorrido", type: "text" },
    { key: "ubicacion", label: "Ubicación", type: "text" },
    { key: "area", label: "Área", type: "text" },
  ],
  rondines: [
    { key: "folio", label: "Folio", type: "text" },
    { key: "nombre_recorrido", label: "Recorrido", type: "text" },
    { key: "ubicacion", label: "Ubicación", type: "text" },
    { key: "area", label: "Área", type: "text" },
  ],
  check_areas: [
    { key: "folio", label: "Folio", type: "text" },
    { key: "area", label: "Área", type: "text" },
    { key: "ubicacion", label: "Ubicación", type: "text" },
    { key: "incidencias", label: "Con incidencias", type: "enum", options: [{ value: "Si", label: "Sí" }, { value: "No", label: "No" }] },
  ],
  incidencias_rondines: [
    { key: "folio", label: "Folio", type: "text" },
    { key: "tipo_incidencia", label: "Incidente", type: "text" },
    { key: "area", label: "Área", type: "text" },
    { key: "nombre_del_recorrido", label: "Recorrido", type: "text" },
  ],
};

/** Simula los campos del buscador de las cuatro pestañas (todas los piden al abrir). */
function simularCampos(back: Back) {
  for (const [sufijo, data] of Object.entries(CAMPOS)) {
    back.simular(`rondines_sdk.py:get_search_fields_${sufijo}`, { success: true, response: { data } });
  }
}

/** Sugerencia del buscador cuyo texto es exactamente `texto`. */
const sugerencia = (page: Page, texto: RegExp) =>
  page.locator("div.cursor-pointer.h-9").filter({ has: page.locator("span").filter({ hasText: texto }) });

const BUSCADOR = "Buscar por recorrido, ubicación, área...";
const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

/** Simula filtros, catálogos y listas vacías; fija la caseta y la ubicación; abre la ruta. */
async function abrirRondines(
  page: Page,
  back: Back,
  ruta: string,
  archivos: string[] = [],
  bitacora: unknown = { success: true, response: { data: { data: [], total_records: 0 } } },
) {
  back.simularDesde(RUTA, ["pase_de_acceso__catalogos_pase_location", ...archivos]);
  for (const opcion of ["recorridos", "rondines", "check_areas", "incidencias_rondines"]) {
    back.simular(`filters_sdk.py:${opcion}`, VACIA);
  }
  back.simular("rondines_sdk.py:catalago_grupos_recorridos", VACIA);
  back.simular("rondines_sdk.py:catalogo_inspecciones", VACIA);
  back.simular("rondines_sdk.py:get_catalog_areas", VACIA);
  back.simular("script_turnos.py:catalogo_roles", { success: true, response: { data: ["Guardia QA"] } });
  back.simular("rondines_sdk.py:get_recorridos", { success: true, response: { data: { records: [], total_records: 0 } } });
  back.simular(BITACORA, bitacora as any);
  await page.addInitScript((ubicacion) => {
    localStorage.setItem("booth-storage", JSON.stringify({ state: { area: "Caseta QA", location: ubicacion, extra_locations: [] }, version: 0 }));
    localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: [ubicacion] }, version: 0 }));
    localStorage.setItem("ubicaciones_soter", JSON.stringify([ubicacion, "Planta QA Norte"]));
  }, UBICACION);
  await abrir(page, ruta);
}

/** Así contesta el runner cuando el script falla (Sanic respondió >= 400): HTTP 400. */
async function fallarCon(page: Page, script: string, opciones: string[], mensaje: string) {
  const llamadas: unknown[] = [];
  await page.route("**/scripts/run/", async (route) => {
    const body = route.request().postDataJSON();
    if (body?.script_name !== script || !opciones.includes(body?.option)) return route.fallback();
    llamadas.push(body);
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ success: false, response: {}, error: { exception: { title: "Error", msg: [mensaje], status_code: 400 } } }),
    });
  });
  return llamadas;
}

const EDITAR_AREAS = "rondines_sdk.py:edit_areas_rondin";
const INSPECCION = "rondines_sdk.py:update_inspeccion";

/** Área del recorrido o del catálogo de la ubicación, con geolocalización. */
const area = (nombre: string, tag: string) => ({
  rondin_area: nombre,
  area_tag_id: [tag],
  geolocalizacion_area_ubicacion: [{ latitude: 25.67, longitude: -100.31 }],
  foto_area: [],
});

/**
 * Abre el detalle de REC-QA-1 con Bodega QA y Caseta QA como puntos. El catálogo de la
 * ubicación trae Patio QA y el de inspecciones "Inspección QA" (id 7); van por page.route
 * porque abrirRondines deja vacíos los catálogos.
 */
async function abrirDetalleConPuntos(page: Page, back: Back) {
  back.simularDesde(RUTA, ["rondines_sdk__get_rondin_by_id"], {
    rondines_sdk__get_rondin_by_id: (data) => {
      data.areas = [area("Bodega QA", "tag-qa-1"), area("Caseta QA", "tag-qa-2")];
    },
  });
  await page.route("**/scripts/run/", async (route) => {
    const opcion = route.request().postDataJSON()?.option;
    const data =
      opcion === "get_catalog_areas_formatted"
        ? { records: [area("Patio QA", "tag-qa-3")], total_records: 1 }
        : opcion === "catalogo_inspecciones"
          ? [{ id: 7, nombre: "Inspección QA" }]
          : null;
    if (!data) return route.fallback();
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, response: { data } }) });
  });
  await abrirRondines(page, back, `ver-recorrido/${ID}`);
  await expect(page.getByText("Bodega QA", { exact: true }).first()).toBeVisible({ timeout: 45_000 });
}

/** Control de un react-select por el texto que muestra (el input tapa el placeholder). */
const selector = (page: Page, texto: string) =>
  page.locator("div[class*='-control']").filter({ has: page.getByText(texto, { exact: true }) });

const CREAR_DESDE_RONDIN = "rondines_sdk.py:crear_incidencia_desde_rondin";

/** Rondín BIT-QA-1 de la bitácora con una incidencia en Bodega QA que solo quedó en el rondín. */
const RONDIN_CON_INCIDENCIA = {
  id: "0000000000000000000008a1",
  folio: "BIT-QA-1",
  nombre_recorrido: "Recorrido QA",
  ubicacion: UBICACION,
  asignado_a: "Ana QA",
  tipo_rondin: "qr",
  estatus_recorrido: "realizado",
  fecha_hora_programada_inicio: "2026-12-09 08:00:00",
  fecha_hora_inicio: "2026-12-09 08:02:00",
  duracion_rondin: 20,
  porcentaje_avance: 100,
  cantidad_areas_inspeccionadas: 1,
  total_checks: 1,
  areas: [],
  incidencias: [
    {
      incidente: "Puerta abierta QA",
      area_incidente: "Bodega QA",
      fecha_hora_incidente: "2026-12-09 08:10:00",
      comentarios: "La puerta de la bodega quedó abierta QA",
      evidencias: [],
    },
  ],
  comentarios_generales: [],
};

/** Abre la bitácora en tabla, el panel de BIT-QA-1 y el detalle de su incidencia; regresa el panel. */
async function abrirIncidenciaDelRondin(page: Page, back: Back) {
  await abrirRondines(page, back, `${RUTA}?tab=rondines`, [], { success: true, response: { data: { data: [RONDIN_CON_INCIDENCIA], total_records: 1 } } });
  await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
  await page.getByRole("row").filter({ hasText: "BIT-QA-1" }).getByTitle("Ver Rondín").click({ timeout: 10_000 });
  const panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: /^Incidencias/ }).click();
  await panel.getByText("Puerta abierta QA").click();
  return panel;
}

/** Llena nombre, rol, fecha (día 15) y recurrencia del modal Crear recorrido; regresa el modal. */
async function llenarRecorrido(page: Page, nombre: string, recurrencia: string) {
  const modal = page.getByRole("dialog", { name: "Crear recorrido" });
  await modal.getByPlaceholder("Nombre del recorrido").fill(nombre);
  await selector(page, "Selecciona uno o más roles").click();
  await page.getByRole("option").first().click();
  await modal.getByRole("heading", { name: "Crear recorrido" }).click();
  const dia = page.getByRole("gridcell", { name: "15", exact: true, includeHidden: true }).first();
  await expect(async () => {
    await modal.getByRole("button", { name: /Selecciona fecha y hora/ }).click();
    await expect(dia).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  await dia.click();
  await page.getByRole("button", { name: "Guardar", exact: true, includeHidden: true }).click();
  await selector(page, "Selecciona una opción").click();
  await page.getByRole("option", { name: recurrencia, exact: true }).click();
  return modal;
}

/** La lista de recorridos regresa REC-QA-1 con `estatus` (abrirRondines la deja vacía); `total` es el total del back. */
async function conRecorrido(page: Page, estatus = "corriendo", total = 1) {
  await page.route("**/scripts/run/", async (route) => {
    if (route.request().postDataJSON()?.option !== "get_recorridos") return route.fallback();
    const records = [{ _id: ID, folio: "REC-QA-1", nombre_del_rondin: "Recorrido QA", estatus_rondin: estatus, ubicacion: UBICACION }];
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, response: { data: { records, total_records: total } } }) });
  });
}

/** 25 checks de Bodega QA de un total de 60, como los pagina get_all_checks. */
const checksPagina = () => ({
  success: true,
  response: {
    data: {
      data: Array.from({ length: 25 }, (_, i) => ({
        _id: `0000000000000000000005${String(i).padStart(2, "0")}`,
        folio: `CHK-QA-${i + 1}`,
        rondin_area: ["Bodega QA"],
        foto_evidencia_area: [],
        created_at: "2026-12-03 10:00:00",
      })),
      total_records: 60,
    },
  },
});

/** 25 incidencias de rondín de un total de 60, como las pagina get_incidencias_rondines. */
const incidenciasPagina = () => ({
  success: true,
  response: {
    data: {
      records: Array.from({ length: 25 }, (_, i) => ({
        _id: `0000000000000000000006${String(i).padStart(2, "0")}`,
        folio: `RON-QA-${i + 1}`,
        nombre_del_recorrido: "Recorrido QA",
        fecha_hora_incidente: "2026-12-03 10:00:00",
        ubicacion_incidente: UBICACION,
        area_incidente: "Bodega QA",
        incidente: "Persona sospechosa",
        tipo_incidencia: "Persona sospechosa",
        comentarios: "",
        evidencias: [],
        documentos: [],
      })),
      total_records: 60,
    },
  },
});

test.describe("rondines", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-157
  test("programar un recorrido semanal manda el día de la semana de la fecha", { tag: "@bug-1767" }, async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { status_code: 201, json: { id: ID } } } });
    await abrirRondines(page, back, `${RUTA}?tab=recorridos&action=programar-recorrido`);
    const modal = page.getByRole("dialog", { name: "Crear recorrido" });

    await modal.getByPlaceholder("Nombre del recorrido").fill("Recorrido QA semanal");
    await selector(page, "Selecciona uno o más roles").click();
    // Sin catálogo de roles el modal usa su lista por omisión: basta el primero.
    await page.getByRole("option").first().click();
    // Cierra el menú de roles, que tapa el botón de la fecha.
    await modal.getByRole("heading", { name: "Crear recorrido" }).click();
    // El calendario vive en un portal fuera del modal: Radix lo marca oculto para lectores.
    const dia = page.getByRole("gridcell", { name: "15", exact: true, includeHidden: true }).first();
    await expect(async () => {
      await modal.getByRole("button", { name: /Selecciona fecha y hora/ }).click();
      await expect(dia).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await dia.click();
    await page.getByRole("button", { name: "Guardar", exact: true, includeHidden: true }).click();
    await selector(page, "Selecciona una opción").click();
    await page.getByRole("option", { name: "Semanal", exact: true }).click();
    await modal.getByRole("button", { name: "Crear recorrido" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    const { rondin_data } = back.llamadas(CREAR)[0];
    const diaSemana = DIAS[new Date(rondin_data.fecha_hora_programada.replace(" ", "T")).getDay()];
    // Hoy obtenerDiaSemana corre un día: un miércoles lo manda como "martes".
    expect(rondin_data).toMatchObject({ se_repite_cada: "semana", que_dias_de_la_semana: [diaSemana] });
  });

  // TF-520
  test("programar un recorrido por día cada 3 horas manda la frecuencia y la duración", async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { status_code: 201, json: { id: ID } } } });
    await abrirRondines(page, back, `${RUTA}?tab=recorridos&action=programar-recorrido`);

    const modal = await llenarRecorrido(page, "Recorrido QA diario", "Por Día");
    await modal.getByPlaceholder("1–60").fill("45");
    await modal.locator("div.mb-2").filter({ hasText: "Frecuencia (horas)" }).getByRole("switch").click();
    await modal.locator('input[type="number"][max="24"]').fill("3");
    await modal.getByRole("button", { name: "Crear recorrido" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR)[0].rondin_data).toMatchObject({
      nombre_rondin: "Recorrido QA diario",
      duracion_estimada: "45 minutos",
      se_repite_cada: "diario",
      cada_cuantas_horas_se_repite: "3",
    });
    await expect(page.getByText("Rondin creado correctamente.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-521
  test("si sanic falla al crear el recorrido no dice que se creó", { tag: "@bug-1950" }, async ({ page, back }) => {
    // Así llega cuando Sanic responde con error y rondines_sdk.py lo escribe sin revisar el status.
    back.simular(CREAR, { success: true, response: { error: "Linkaform no respondio a tiempo" } });
    await abrirRondines(page, back, `${RUTA}?tab=recorridos&action=programar-recorrido`);

    const modal = await llenarRecorrido(page, "Recorrido QA con error", "Por Día");
    await modal.getByRole("button", { name: "Crear recorrido" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el hook solo revisa success y status_code 400: dice "Rondin creado correctamente.".
    expect(await page.getByText("Rondin creado correctamente.").count()).toBe(0);
  });

  // TF-153
  test("el filtro de fecha de la bitácora manda las fechas", { tag: "@bug-1768" }, async ({ page, back }) => {
    await abrirRondines(page, back, `${RUTA}?tab=rondines`);
    await expect.poll(() => back.llamadas(BITACORA).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    await page.getByRole("combobox").filter({ hasText: /Hoy|Todos|Fecha/ }).first().click();
    await page.getByRole("option", { name: "Ayer", exact: true }).click();

    // Hoy la tabla siempre pide get_bitacora con date_from y date_to vacíos.
    await expect.poll(() => back.llamadas(BITACORA).some((b) => b.date_from), { timeout: 10_000 }).toBe(true);
  });

  // TF-154
  test("si generar incidencia falla en el back no dice que se creó", { tag: "@bug-1769" }, async ({ page, back }) => {
    // Así regresa create_incidencia_by_rondin cuando LinkaForm no guarda el registro.
    back.simular(GENERAR, { success: true, response: { data: { status_code: 400, type: "error", msg: { error: "Registro QA rechazado" }, data: {} } } });
    await abrirRondines(page, back, `${RUTA}?tab=incidencias-rondines`, ["rondines_sdk__get_incidencias_rondines"]);

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "RON-QA-1" }).getByTitle("Información de la Incidencia").click();
    await page.getByRole("button", { name: "Generar Incidencia" }).click();

    await expect.poll(() => back.llamadas(GENERAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el hook busca status == "error" y el back manda type: "error": lo da por creado.
    expect(await page.getByText("Incidencia creada correctamente.").count()).toBe(0);
  });

  // TF-155
  test("cambiar la ubicación en el detalle del recorrido la manda al actualizar", { tag: "@bug-1770" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirRondines(page, back, `ver-recorrido/${ID}`, ["rondines_sdk__get_rondin_by_id"]);
    const ubicacion = page.locator("select").filter({ has: page.locator("option", { hasText: "Selecciona ubicación" }) });
    await expect(ubicacion).toHaveValue(UBICACION, { timeout: 45_000 });

    await ubicacion.selectOption("Planta QA Norte");
    await page.getByRole("button", { name: "Actualizar Recorrido" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const { folio, rondin_data } = back.llamadas(ACTUALIZAR)[0];
    expect(folio).toBe("REC-QA-1");
    // Hoy el select cambia pero handleActualizar no manda la ubicación.
    expect(rondin_data.ubicacion).toBe("Planta QA Norte");
  });

  // TF-156
  test("check de áreas en la vista de fotos deja pasar de página", { tag: "@bug-1771" }, async ({ page, back }) => {
    const checks = Array.from({ length: 25 }, (_, i) => ({
      _id: `0000000000000000000001${String(i).padStart(2, "0")}`,
      folio: `CHK-QA-${i + 1}`,
      rondin_area: ["Bodega QA"],
      foto_evidencia_area: [],
      created_at: "2026-12-03 10:00:00",
    }));
    back.simular(CHECKS, { success: true, response: { data: { data: checks, total_records: 60 } } });
    await abrirRondines(page, back, `${RUTA}?tab=check-areas`);
    await expect.poll(() => back.llamadas(CHECKS).length, { timeout: 45_000 }).toBeGreaterThan(0);

    // La vista de fotos es la que abre por omisión: hoy solo la tabla tiene Anterior/Siguiente.
    await expect(page.getByRole("button", { name: "Siguiente" })).toBeVisible({ timeout: 10_000 });
  });

  // TF-524
  test("crear la incidencia desde el rondín manda el rondín, su posición, la fecha y el comentario", async ({ page, back }) => {
    back.simular(CREAR_DESDE_RONDIN, {
      success: true,
      response: { data: { status_code: 201, type: "success", msg: "OK", data: { url: "https://app.linkaform.com/#/records/detail/0000000000000000000000d9" } } },
    });
    const panel = await abrirIncidenciaDelRondin(page, back);

    await panel.getByRole("button", { name: "Crear incidencia" }).click();

    await expect.poll(() => back.llamadas(CREAR_DESDE_RONDIN).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(CREAR_DESDE_RONDIN)[0]).toMatchObject({
      record_id: RONDIN_CON_INCIDENCIA.id,
      index: 0,
      fecha: "2026-12-09 08:10:00",
      comentario: "La puerta de la bodega quedó abierta QA",
    });
    await expect(page.getByText("Incidencia creada y vinculada.")).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText("Ver incidencia creada")).toBeVisible();
  });

  // TF-525
  test("ver la incidencia creada pide la incidencia por su id", async ({ page, back }) => {
    const VER = "rondines_sdk.py:get_incidence_by_id";
    back.simular(CREAR_DESDE_RONDIN, {
      success: true,
      response: { data: { status_code: 201, type: "success", msg: "OK", data: { url: "https://app.linkaform.com/#/records/detail/0000000000000000000000d9" } } },
    });
    back.simular(VER, { success: true, response: { data: {} } });
    const panel = await abrirIncidenciaDelRondin(page, back);

    await panel.getByRole("button", { name: "Crear incidencia" }).click();
    await panel.getByText("Ver incidencia creada").click({ timeout: 10_000 });

    // El id sale del final de la liga que regresó crear_incidencia_desde_rondin.
    await expect.poll(() => back.llamadas(VER).at(-1)?.record_id, { timeout: 10_000 }).toBe("0000000000000000000000d9");
  });

  // TF-526
  test("si el back no puede crear la incidencia del rondín avisa el motivo", async ({ page, back }) => {
    back.simular(CREAR_DESDE_RONDIN, {
      success: true,
      response: { data: { status_code: 400, type: "error", msg: "La incidencia QA ya está vinculada", data: {} } },
    });
    const panel = await abrirIncidenciaDelRondin(page, back);

    await panel.getByRole("button", { name: "Crear incidencia" }).click();

    await expect(page.getByText("La incidencia QA ya está vinculada")).toBeVisible({ timeout: 10_000 });
    expect(await page.getByText("Incidencia creada y vinculada.").count()).toBe(0);
    await expect(panel.getByRole("button", { name: "Crear incidencia" })).toBeVisible();
  });

  // TF-195
  test("programar un recorrido mensual cada x meses manda cuántos meses", { tag: "@bug-1826" }, async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { status_code: 201, json: { id: ID } } } });
    await abrirRondines(page, back, `${RUTA}?tab=recorridos&action=programar-recorrido`);
    const modal = await llenarRecorrido(page, "Recorrido QA mensual", "Mensual");

    await modal.getByRole("button", { name: "Repetir cada X mes" }).click();
    await modal.locator('input[type="number"][max="12"]').fill("2");
    await modal.getByRole("button", { name: "Crear recorrido" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy las ramas de obtenerRecurrencia están intercambiadas: manda "configurable" sin el número de meses.
    expect(back.llamadas(CREAR)[0].rondin_data).toMatchObject({ se_repite_cada: "mes", cada_cuantos_meses_se_repite: 2 });
  });

  // TF-196
  test("la selección de la bitácora no pasa a otro rondín al cambiar de página", { tag: "@bug-1830" }, async ({ page, back }) => {
    const rondin = (n: number) => ({
      id: `0000000000000000000002${String(n).padStart(2, "0")}`,
      folio: `BIT-QA-${n}`,
      nombre_recorrido: "Recorrido QA",
      ubicacion: UBICACION,
      asignado_a: "Ana QA",
      tipo_rondin: "qr",
      estatus_recorrido: "realizado",
      fecha_hora_programada_inicio: "2026-12-09 08:00:00",
      fecha_hora_inicio: "2026-12-09 08:02:00",
      duracion_rondin: 20,
      porcentaje_avance: 100,
      cantidad_areas_inspeccionadas: 0,
      total_checks: 0,
      areas: [],
      incidencias: [],
      comentarios_generales: [],
    });
    // 30 rondines: la primera página trae 25 y la segunda 5, según el offset.
    const bitacora = (body: any) => {
      const inicio = body.offset ?? 0;
      const filas = Array.from({ length: inicio === 0 ? 25 : 5 }, (_, i) => rondin(inicio + i + 1));
      return { success: true, response: { data: { data: filas, total_records: 30 } } };
    };
    await abrirRondines(page, back, `${RUTA}?tab=rondines`, [], bitacora);
    // La pestaña abre en vista de lista: se cambia a la tabla.
    await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });

    await page.getByRole("row").filter({ hasText: /BIT-QA-1(?!\d)/ }).getByRole("checkbox").click();
    // Con filas seleccionadas la barra fija de "seleccionado" tapa Siguiente: se llega con el teclado.
    await page.getByRole("button", { name: "Siguiente" }).focus();
    await page.keyboard.press("Enter");

    const otraPagina = page.getByRole("row").filter({ hasText: "BIT-QA-26" });
    await expect(otraPagina).toBeVisible({ timeout: 10_000 });
    // Hoy la selección va por posición: queda marcada la primera fila de la página nueva.
    await expect(otraPagina.getByRole("checkbox")).not.toBeChecked();
  });

  // TF-197
  test("si linkaform rechaza pausar el recorrido el aviso es de error", { tag: "@bug-1827" }, async ({ page, back }) => {
    // Así regresa pause_or_play_rondin cuando patch_multi_record no responde 200/201/202.
    back.simular(PAUSAR, { success: true, response: { data: { status_code: 400, type: "error", msg: { status_code: 400, json: { error: "Registro QA bloqueado" } }, data: {} } } });
    back.simularDesde(RUTA, ["rondines_sdk__get_rondin_by_id"], {
      rondines_sdk__get_rondin_by_id: (data) => { data.estatus_rondin = "Corriendo"; },
    });
    await abrirRondines(page, back, `ver-recorrido/${ID}`);

    await page.getByRole("button", { name: "Pausar" }).click({ timeout: 45_000 });

    await expect.poll(() => back.llamadas(PAUSAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(PAUSAR)[0]).toMatchObject({ record_id: ID, paused: true });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy onError usa toast.success: "Error al intentar pausar un rondin." sale en verde, como éxito.
    expect(await page.locator('[data-sonner-toast][data-type="success"]').count()).toBe(0);
  });

  // TF-198
  test("si linkaform rechaza eliminar el recorrido no dice que se eliminó", { tag: "@bug-1828" }, async ({ page, back }) => {
    // delete_rondin regresa tal cual la respuesta de patch_multi_record de LinkaForm.
    back.simular(ELIMINAR, { success: true, response: { data: { status_code: 400, json: { error: "Registro QA bloqueado" } } } });
    await abrirRondines(page, back, `ver-recorrido/${ID}`, ["rondines_sdk__get_rondin_by_id"]);

    await page.getByRole("button", { name: "Eliminar", exact: true }).click({ timeout: 45_000 });
    await page.getByRole("button", { name: "Eliminar rondín" }).click();

    await expect.poll(() => back.llamadas(ELIMINAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ELIMINAR)[0]).toMatchObject({ folio: "REC-QA-1" });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el hook solo revisa success: dice "Rondin eliminado correctamente." y regresa a la lista.
    expect(await page.getByText("Rondin eliminado correctamente.").count()).toBe(0);
  });

  // TF-522
  test("ejecutar ahora manda el dag del recorrido y avisa", async ({ page, back }) => {
    const EJECUTAR = "rondines_sdk.py:run_rondin";
    back.simular(EJECUTAR, { success: true, response: { data: { status_code: 200 } } });
    back.simularDesde(RUTA, ["rondines_sdk__get_rondin_by_id"], {
      rondines_sdk__get_rondin_by_id: (data) => { data.dag_id = "rondin_qa_dag"; },
    });
    await abrirRondines(page, back, `ver-recorrido/${ID}`);

    await page.getByRole("button", { name: "Ejecutar ahora" }).click({ timeout: 45_000 });

    await expect.poll(() => back.llamadas(EJECUTAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(EJECUTAR)[0]).toMatchObject({ dag_id: "rondin_qa_dag" });
    await expect(page.getByText("Rondín ejecutado correctamente.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-523
  test("si linkaform rechaza ejecutar ahora el aviso es de error", { tag: "@bug-1827" }, async ({ page, back }) => {
    const EJECUTAR = "rondines_sdk.py:run_rondin";
    back.simular(EJECUTAR, { success: true, response: { data: { status_code: 400, type: "error", msg: "No se pudo lanzar el DAG QA" } } });
    back.simularDesde(RUTA, ["rondines_sdk__get_rondin_by_id"], {
      rondines_sdk__get_rondin_by_id: (data) => { data.dag_id = "rondin_qa_dag"; },
    });
    await abrirRondines(page, back, `ver-recorrido/${ID}`);

    await page.getByRole("button", { name: "Ejecutar ahora" }).click({ timeout: 45_000 });

    await expect.poll(() => back.llamadas(EJECUTAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy onError usa toast.success: "Error al intentar ejecutare el recorrido." sale en verde.
    expect(await page.locator('[data-sonner-toast][data-type="success"]').count()).toBe(0);
  });

  // TF-200
  test("si el script de actualizar el recorrido falla avisa el error de sanic", async ({ page, back }) => {
    const llamadas = await fallarCon(page, "rondines_sdk.py", ["update_rondin"], "Recorrido QA no encontrado");
    await abrirRondines(page, back, `ver-recorrido/${ID}`, ["rondines_sdk__get_rondin_by_id"]);
    const ubicacion = page.locator("select").filter({ has: page.locator("option", { hasText: "Selecciona ubicación" }) });
    await expect(ubicacion).toHaveValue(UBICACION, { timeout: 45_000 });

    await ubicacion.selectOption("Planta QA Norte");
    await page.getByRole("button", { name: "Actualizar Recorrido" }).click();

    await expect.poll(() => llamadas.length, { timeout: 10_000 }).toBe(1);
    // Antes el hook leía response.response.data.status_code y tronaba con "Cannot read properties of undefined".
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Recorrido QA no encontrado" })).toBeVisible({ timeout: 10_000 });
    expect(await page.getByText("Rondin editado correctamente.").count()).toBe(0);
  });

  // TF-201
  test("si el script de generar incidencia falla avisa el error de sanic", async ({ page, back }) => {
    const llamadas = await fallarCon(page, "rondines_sdk.py", ["create_incidencia_by_rondin"], "Incidencia QA rechazada");
    await abrirRondines(page, back, `${RUTA}?tab=incidencias-rondines`, ["rondines_sdk__get_incidencias_rondines"]);

    await page.locator("button:has(svg.lucide-sheet)").click();
    await page.getByRole("row").filter({ hasText: "RON-QA-1" }).getByTitle("Información de la Incidencia").click();
    await page.getByRole("button", { name: "Generar Incidencia" }).click();

    await expect.poll(() => llamadas.length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Incidencia QA rechazada" })).toBeVisible({ timeout: 10_000 });
    expect(await page.getByText("Incidencia creada correctamente.").count()).toBe(0);
  });

  // TF-202
  test("si el script de filtros falla el aviso trae el mensaje de sanic", async ({ page, back }) => {
    // apiPost lanzaba "Error 400" sin leer error.exception.msg.
    await fallarCon(page, "filters_sdk.py", ["recorridos", "rondines", "check_areas", "incidencias_rondines"], "Filtros QA no disponibles");
    await abrirRondines(page, back, `${RUTA}?tab=rondines`);

    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Filtros QA no disponibles" }).first()).toBeVisible({ timeout: 45_000 });
  });

  // TF-206
  test("si el runner rechaza la petición el aviso trae su mensaje", async ({ page, back }) => {
    // Cuando el runner rechaza antes de correr el script (JWT vencido, script privado)
    // contesta { success: false, error: "<texto>" } y el front mostraba "Error 400".
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.script_name !== "filters_sdk.py") return route.fallback();
      await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ success: false, error: "Missing params." }) });
    });
    await abrirRondines(page, back, `${RUTA}?tab=rondines`);

    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Missing params." }).first()).toBeVisible({ timeout: 45_000 });
    expect(await page.getByText("Error 400").count()).toBe(0);
  });

  // TF-199
  test("el filtro de fecha de incidencias de rondín manda las fechas", { tag: "@bug-1829" }, async ({ page, back }) => {
    await abrirRondines(page, back, `${RUTA}?tab=incidencias-rondines`, ["rondines_sdk__get_incidencias_rondines"]);
    // La pestaña abre en vista de fotos; el panel de filtros solo está en la tabla.
    await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
    await expect.poll(() => back.llamadas(INCIDENCIAS).length, { timeout: 10_000 }).toBeGreaterThan(0);

    await page.locator("button:has(svg.lucide-sliders-horizontal)").click();
    await page.getByRole("combobox").filter({ hasText: /Hoy|Todos|Fecha/ }).first().click();
    await page.getByRole("option", { name: "Ayer", exact: true }).click();

    // Hoy useFacetSection calcula las fechas, pero la página no las pasa y get_incidencias_rondines va sin date_from.
    await expect.poll(() => back.llamadas(INCIDENCIAS).some((b) => b.date_from), { timeout: 10_000 }).toBe(true);
  });

  // TF-493
  test("si linkaform rechaza pausar desde la lista el aviso es de error", { tag: "@bug-1827" }, async ({ page, back }) => {
    back.simular(PAUSAR, { success: true, response: { data: { status_code: 400, type: "error", msg: { status_code: 400, json: { error: "Registro QA bloqueado" } }, data: {} } } });
    await conRecorrido(page, "Corriendo");
    await abrirRondines(page, back, `${RUTA}?tab=recorridos`);

    await page.getByRole("row").filter({ hasText: "REC-QA-1" }).getByTitle("Pausar Rondín").click({ timeout: 45_000 });

    await expect.poll(() => back.llamadas(PAUSAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(PAUSAR)[0]).toMatchObject({ record_id: ID, paused: true });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy onError usa toast.success: el error sale en verde, como éxito.
    expect(await page.locator('[data-sonner-toast][data-type="success"]').count()).toBe(0);
  });

  // TF-494
  test("reanudar un recorrido pausado desde la lista lo manda a correr", async ({ page, back }) => {
    back.simular(PAUSAR, { success: true, response: { data: { status_code: 202, type: "success", msg: "OK", data: {} } } });
    await conRecorrido(page, "Pausado");
    await abrirRondines(page, back, `${RUTA}?tab=recorridos`);

    await page.getByRole("row").filter({ hasText: "REC-QA-1" }).getByTitle("Reanudar Rondín").click({ timeout: 45_000 });

    await expect.poll(() => back.llamadas(PAUSAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(PAUSAR)[0]).toMatchObject({ record_id: ID, paused: false });
    await expect(page.getByText("Rondín ejecutado")).toBeVisible({ timeout: 10_000 });
  });

  // TF-495
  test("si linkaform rechaza eliminar desde la lista no dice que se eliminó", { tag: "@bug-1828" }, async ({ page, back }) => {
    // delete_rondin regresa tal cual la respuesta de patch_multi_record de LinkaForm.
    back.simular(ELIMINAR, { success: true, response: { data: { status_code: 400, json: { error: "Registro QA bloqueado" } } } });
    await conRecorrido(page);
    await abrirRondines(page, back, `${RUTA}?tab=recorridos`);

    await page.getByRole("row").filter({ hasText: "REC-QA-1" }).getByTitle("Eliminar Rondin").click({ timeout: 45_000 });
    await page.getByRole("button", { name: "Eliminar rondín" }).click();

    await expect.poll(() => back.llamadas(ELIMINAR).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(ELIMINAR)[0]).toMatchObject({ folio: "REC-QA-1" });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el hook solo revisa success: dice "Rondin eliminado correctamente.".
    expect(await page.getByText("Rondin eliminado correctamente.").count()).toBe(0);
  });

  // TF-496
  test("siguiente en la lista de recorridos pide los que siguen", async ({ page, back }) => {
    // 30 recorridos en páginas de 25.
    await conRecorrido(page, "Corriendo", 30);
    await abrirRondines(page, back, `${RUTA}?tab=recorridos`);
    await expect(page.getByRole("row").filter({ hasText: "REC-QA-1" })).toBeVisible({ timeout: 45_000 });
    const pedidas: { limit: number; offset: number }[] = [];
    // La lista se responde con page.route (conRecorrido): se leen las peticiones directo.
    page.on("request", (r) => {
      if (!r.url().includes("/scripts/run/")) return;
      const body = r.postDataJSON();
      if (body?.option === "get_recorridos") pedidas.push(body);
    });

    await page.getByRole("button", { name: "Siguiente", exact: true }).click();

    await expect.poll(() => pedidas.at(-1)?.offset, { timeout: 10_000 }).toBe(25);
    expect(pedidas.at(-1)?.limit).toBe(25);
  });

  // TF-511
  test("siguiente en la tabla de check de áreas pide los checks que siguen", async ({ page, back }) => {
    back.simular(CHECKS, checksPagina());
    await abrirRondines(page, back, `${RUTA}?tab=check-areas`);
    await expect.poll(() => back.llamadas(CHECKS).length, { timeout: 45_000 }).toBeGreaterThan(0);
    // La pestaña abre en la vista de fotos: se cambia a la tabla.
    await page.locator("button:has(svg.lucide-sheet)").click();

    await page.getByRole("button", { name: "Siguiente" }).click({ timeout: 10_000 });

    await expect.poll(() => back.llamadas(CHECKS).at(-1)?.skip, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(CHECKS).at(-1)?.limit).toBe(25);
  });

  // TF-512
  test("siguiente en la tabla de incidencias de rondín pide las que siguen", async ({ page, back }) => {
    back.simular(INCIDENCIAS, incidenciasPagina());
    await abrirRondines(page, back, `${RUTA}?tab=incidencias-rondines`);
    await expect.poll(() => back.llamadas(INCIDENCIAS).length, { timeout: 45_000 }).toBeGreaterThan(0);
    await page.locator("button:has(svg.lucide-sheet)").click();

    await page.getByRole("button", { name: "Siguiente" }).click({ timeout: 10_000 });

    await expect.poll(() => back.llamadas(INCIDENCIAS).at(-1)?.offset, { timeout: 10_000 }).toBe(25);
    expect(back.llamadas(INCIDENCIAS).at(-1)?.limit).toBe(25);
  });

  // TF-513
  test("incidencias de rondín en la vista de fotos deja pasar de página", { tag: "@bug-1771" }, async ({ page, back }) => {
    back.simular(INCIDENCIAS, incidenciasPagina());
    await abrirRondines(page, back, `${RUTA}?tab=incidencias-rondines`);
    await expect.poll(() => back.llamadas(INCIDENCIAS).length, { timeout: 45_000 }).toBeGreaterThan(0);

    // La vista de fotos es la que abre por omisión: hoy solo la tabla tiene Anterior/Siguiente.
    await expect(page.getByRole("button", { name: "Siguiente" })).toBeVisible({ timeout: 10_000 });
  });

  // TF-514
  test("la bitácora de rondines en la vista de lista deja pasar de página", { tag: "@bug-1771" }, async ({ page, back }) => {
    const filas = Array.from({ length: 25 }, (_, i) => ({
      id: `0000000000000000000007${String(i).padStart(2, "0")}`,
      folio: `BIT-QA-${i + 1}`,
      nombre_recorrido: "Recorrido QA",
      ubicacion: UBICACION,
      asignado_a: "Ana QA",
      tipo_rondin: "qr",
      estatus_recorrido: "realizado",
      fecha_hora_programada_inicio: "2026-12-09 08:00:00",
      fecha_hora_inicio: "2026-12-09 08:02:00",
      duracion_rondin: 20,
      porcentaje_avance: 100,
      cantidad_areas_inspeccionadas: 0,
      total_checks: 0,
      areas: [],
      incidencias: [],
      comentarios_generales: [],
    }));
    await abrirRondines(page, back, `${RUTA}?tab=rondines`, [], { success: true, response: { data: { data: filas, total_records: 30 } } });
    // Se elige la vista de lista a propósito (es la de inicio de la pestaña).
    await page.locator("button:has(svg.lucide-layout-list)").click({ timeout: 45_000 });
    await expect(page.getByText("BIT-QA-1", { exact: true }).first()).toBeVisible({ timeout: 10_000 });

    // Hoy solo la tabla tiene Anterior/Siguiente.
    await expect(page.getByRole("button", { name: "Siguiente" })).toBeVisible({ timeout: 10_000 });
  });

  // TF-284
  test("cada pestaña de rondines pide su lista", async ({ page, back }) => {
    test.setTimeout(150_000);
    back.simular(CHECKS, { success: true, response: { data: { data: [], total_records: 0 } } });
    back.simular(INCIDENCIAS, { success: true, response: { data: { data: [], total_records: 0 } } });

    await abrirRondines(page, back, `${RUTA}?tab=check-areas`);
    await expect.poll(() => back.llamadas(CHECKS).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await abrir(page, `${RUTA}?tab=incidencias-rondines`);
    await expect.poll(() => back.llamadas(INCIDENCIAS).length, { timeout: 45_000 }).toBeGreaterThan(0);

    await abrir(page, `${RUTA}?tab=rondines`);
    await expect.poll(() => back.llamadas(BITACORA).length, { timeout: 45_000 }).toBeGreaterThan(0);
  });

  // TF-285
  test("check de áreas con area en la url filtra por esa área", async ({ page, back }) => {
    back.simular(CHECKS, { success: true, response: { data: { data: [], total_records: 0 } } });
    await abrirRondines(page, back, `${RUTA}?tab=check-areas&area=Caseta%20QA`);

    // El área de la URL viaja como filtro del buscador en get_all_checks.
    await expect
      .poll(() => back.llamadas(CHECKS).some((b) => JSON.stringify(b.facets ?? []).includes("Caseta QA")), { timeout: 45_000 })
      .toBe(true);
  });

  // TF-515
  test("guardar los puntos del recorrido manda sus áreas con el folio", async ({ page, back }) => {
    back.simular(EDITAR_AREAS, { success: true, response: { data: { status_code: 202 } } });
    await abrirDetalleConPuntos(page, back);

    await page.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR_AREAS).length, { timeout: 10_000 }).toBe(1);
    const body = back.llamadas(EDITAR_AREAS)[0];
    expect(body).toMatchObject({ record_id: ID, folio: "REC-QA-1" });
    expect(body.areas.map((a: { rondin_area: string }) => a.rondin_area)).toEqual(["Bodega QA", "Caseta QA"]);
    await expect(page.getByText("Áreas editadas correctamente.")).toBeVisible({ timeout: 10_000 });
  });

  // TF-516
  test("agregar un área de la ubicación y guardar la manda al final de los puntos", async ({ page, back }) => {
    back.simular(EDITAR_AREAS, { success: true, response: { data: { status_code: 202 } } });
    await abrirDetalleConPuntos(page, back);

    // react-select: el input tapa el placeholder, el clic va al control.
    await page.locator("div[class*='-control']").filter({ hasText: "Buscar área para agregar..." }).click({ timeout: 10_000 });
    await page.getByRole("option", { name: "Patio QA", exact: true }).click();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR_AREAS).length, { timeout: 10_000 }).toBe(1);
    const { areas } = back.llamadas(EDITAR_AREAS)[0];
    expect(areas.map((a: { rondin_area: string }) => a.rondin_area)).toEqual(["Bodega QA", "Caseta QA", "Patio QA"]);
    expect(areas[2]).toMatchObject({ area_tag_id: ["tag-qa-3"] });
  });

  // TF-517
  test("borrar un punto y guardar manda solo los que quedan", async ({ page, back }) => {
    back.simular(EDITAR_AREAS, { success: true, response: { data: { status_code: 202 } } });
    await abrirDetalleConPuntos(page, back);

    // Bodega QA es el primer punto: su bote es el primero.
    await page.getByTitle("Borrar área").first().click();
    await expect(page.getByText("Bodega QA", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();

    await expect.poll(() => back.llamadas(EDITAR_AREAS).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(EDITAR_AREAS)[0].areas.map((a: { rondin_area: string }) => a.rondin_area)).toEqual(["Caseta QA"]);
  });

  // TF-518
  test("asignar una inspección a un punto manda la forma y el área", async ({ page, back }) => {
    back.simular(INSPECCION, { success: true, response: { data: { status_code: 202 } } });
    await abrirDetalleConPuntos(page, back);

    // Bodega QA es el primer punto.
    await page.getByTitle("Asignar inspección").first().click();
    await page.locator("select").filter({ has: page.locator("option", { hasText: "Inspección QA" }) }).selectOption({ label: "Inspección QA" });
    await page.getByPlaceholder("Escribe tu observación...").fill("Revisar candados QA");
    await page.getByRole("button", { name: "Actualizar Área" }).click();

    await expect.poll(() => back.llamadas(INSPECCION).length, { timeout: 10_000 }).toBe(1);
    // folio es el record_id del recorrido (así lo resuelve update_inspeccion en Sanic).
    expect(back.llamadas(INSPECCION)[0]).toMatchObject({
      folio: ID,
      rondin_data: { inspeccion_id: "7", areas: ["Bodega QA"], prompt_inspeccion: "Revisar candados QA" },
    });
  });

  // TF-519
  test("agregar inspección a todas las áreas manda todas", async ({ page, back }) => {
    back.simular(INSPECCION, { success: true, response: { data: { status_code: 202 } } });
    await abrirDetalleConPuntos(page, back);

    await page.getByRole("button", { name: "+ Agregar Inspección" }).click();
    await page.getByLabel("Todas las áreas").check();
    await page.locator("select").filter({ has: page.locator("option", { hasText: "Inspección QA" }) }).selectOption({ label: "Inspección QA" });
    await page.getByRole("button", { name: "Actualizar Área" }).click();

    await expect.poll(() => back.llamadas(INSPECCION).length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(INSPECCION)[0].rondin_data).toMatchObject({ inspeccion_id: "7", areas: ["todas"] });
  });

  // TF-286
  test("ver un recorrido abre su detalle", async ({ page, back }) => {
    back.simularDesde(RUTA, ["rondines_sdk__get_rondin_by_id"]);
    // Un recorrido en la lista (abrirRondines la deja vacía).
    await page.route("**/scripts/run/", async (route) => {
      if (route.request().postDataJSON()?.option !== "get_recorridos") return route.fallback();
      const records = [{ _id: ID, folio: "REC-QA-1", nombre_del_rondin: "Recorrido QA", estatus_rondin: "activo", ubicacion: UBICACION }];
      await route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, response: { data: { records, total_records: 1 } } }) });
    });
    await abrirRondines(page, back, `${RUTA}?tab=recorridos`);

    await page.getByRole("row").filter({ hasText: "REC-QA-1" }).getByTitle("Ver Rondin").click({ timeout: 45_000 });

    await expect(page).toHaveURL(new RegExp(`/dashboard/ver-recorrido/${ID}`), { timeout: 30_000 });
  });

  // TF-545
  test("si sanic falla al actualizar el recorrido no dice que se editó", { tag: "@bug-1950" }, async ({ page, back }) => {
    // Así llega cuando Sanic responde con error y rondines_sdk.py lo escribe sin revisar el status.
    back.simular(ACTUALIZAR, { success: true, response: { error: "Linkaform no respondio a tiempo" } });
    await abrirRondines(page, back, `ver-recorrido/${ID}`, ["rondines_sdk__get_rondin_by_id"]);
    await expect(page.getByRole("button", { name: "Actualizar Recorrido" })).toBeVisible({ timeout: 45_000 });

    await page.getByRole("button", { name: "Actualizar Recorrido" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
    // Hoy el hook solo revisa success y status_code: dice "Rondin editado correctamente.".
    expect(await page.getByText("Rondin editado correctamente.").count()).toBe(0);
  });

  // TF-546
  test("actualizar el recorrido como configurable manda el cron", { tag: "@bug-1958" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirRondines(page, back, `ver-recorrido/${ID}`, ["rondines_sdk__get_rondin_by_id"]);
    const recurrencia = page.locator("select").filter({ has: page.locator("option", { hasText: "Selecciona recurrencia" }) });
    await expect(recurrencia).toHaveValue("diario", { timeout: 45_000 });

    await recurrencia.selectOption("configurable");
    await page.getByPlaceholder("* * * * *").fill("0 8 * * 1");
    await page.getByRole("button", { name: "Actualizar Recorrido" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const { rondin_data } = back.llamadas(ACTUALIZAR)[0];
    expect(rondin_data.se_repite_cada).toBe("configurable");
    // Hoy handleActualizar no manda cron_conf: el recorrido queda configurable sin horario.
    expect(rondin_data.cron_conf).toBe("0 8 * * 1");
  });

  // TF-547
  test("actualizar el recorrido como mensual manda los meses elegidos", { tag: "@bug-1958" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    await abrirRondines(page, back, `ver-recorrido/${ID}`, ["rondines_sdk__get_rondin_by_id"]);
    const recurrencia = page.locator("select").filter({ has: page.locator("option", { hasText: "Selecciona recurrencia" }) });
    await expect(recurrencia).toHaveValue("diario", { timeout: 45_000 });

    await recurrencia.selectOption("mes");
    await page.getByRole("button", { name: "Seleccionar meses" }).click();
    await page.getByRole("button", { name: "Marzo", exact: true }).click();
    await page.getByRole("button", { name: "Junio", exact: true }).click();
    await page.getByRole("button", { name: "Actualizar Recorrido" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    const { rondin_data } = back.llamadas(ACTUALIZAR)[0];
    expect(rondin_data.se_repite_cada).toBe("mes");
    // Hoy handleActualizar no manda en_que_mes: los meses elegidos se pierden.
    expect(rondin_data.en_que_mes).toEqual(["marzo", "junio"]);
  });

  // TF-548
  test("con rondines seleccionados siguiente se puede usar con el mouse", { tag: "@bug-1830" }, async ({ page, back }) => {
    const rondin = (n: number) => ({
      id: `0000000000000000000003${String(n).padStart(2, "0")}`,
      folio: `BIT-QA-${n}`,
      nombre_recorrido: "Recorrido QA",
      ubicacion: UBICACION,
      asignado_a: "Ana QA",
      tipo_rondin: "qr",
      estatus_recorrido: "realizado",
      fecha_hora_programada_inicio: "2026-12-09 08:00:00",
      fecha_hora_inicio: "2026-12-09 08:02:00",
      duracion_rondin: 20,
      porcentaje_avance: 100,
      cantidad_areas_inspeccionadas: 0,
      total_checks: 0,
      areas: [],
      incidencias: [],
      comentarios_generales: [],
    });
    // 30 rondines: la primera página trae 25 y la segunda 5, según el offset.
    const bitacora = (body: any) => {
      const inicio = body.offset ?? 0;
      const filas = Array.from({ length: inicio === 0 ? 25 : 5 }, (_, i) => rondin(inicio + i + 1));
      return { success: true, response: { data: { data: filas, total_records: 30 } } };
    };
    await abrirRondines(page, back, `${RUTA}?tab=rondines`, [], bitacora);
    await page.locator("button:has(svg.lucide-sheet)").click({ timeout: 45_000 });
    await page.getByRole("row").filter({ hasText: /BIT-QA-1(?!\d)/ }).getByRole("checkbox").click();

    // Hoy la barra fija de "seleccionado / Imprimir" queda encima de Anterior y Siguiente.
    await page.getByRole("button", { name: "Siguiente" }).click({ timeout: 10_000 });

    await expect.poll(() => back.llamadas(BITACORA).some((b) => b.offset === 25), { timeout: 10_000 }).toBe(true);
  });

  // TF-368
  test("elegir Recorrido en el buscador de recorridos filtra por el nombre", async ({ page, back }) => {
    simularCampos(back);
    await abrirRondines(page, back, `${RUTA}?tab=recorridos`);
    await page.getByPlaceholder(BUSCADOR).fill("Ronda", { timeout: 45_000 });
    await sugerencia(page, /^Buscar Ronda en\s*Recorrido$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas("rondines_sdk.py:get_recorridos").at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "nombre_del_rondin", values: ["Ronda"], exact: false });
  });

  // TF-369
  test("las sugerencias del buscador de recorridos muestran cuántos darían", async ({ page, back }) => {
    simularCampos(back);
    // Un número por candidato, en el orden en que los manda el front.
    back.simular("rondines_sdk.py:get_search_counts_recorridos", (body: any) => ({
      success: true,
      response: { data: body.candidates.map((c: any) => (c.key === "nombre_del_rondin" ? 3 : 0)) },
    }));
    await abrirRondines(page, back, `${RUTA}?tab=recorridos`);
    await page.getByPlaceholder(BUSCADOR).fill("Ronda", { timeout: 45_000 });

    await expect(sugerencia(page, /^Buscar Ronda en\s*Recorrido$/)).toContainText("3 registros", { timeout: 10_000 });
    await expect(sugerencia(page, /^Buscar Ronda en\s*Folio$/)).toContainText("Sin resultados");
  });

  // TF-549
  test("programar un recorrido sin duración no manda solo la palabra minutos", { tag: "@bug-1959" }, async ({ page, back }) => {
    back.simular(CREAR, { success: true, response: { data: { status_code: 201, json: { id: ID } } } });
    await abrirRondines(page, back, `${RUTA}?tab=recorridos&action=programar-recorrido`);

    const modal = await llenarRecorrido(page, "Recorrido QA sin duración", "Por Día");
    await modal.getByRole("button", { name: "Crear recorrido" }).click();

    await expect.poll(() => back.llamadas(CREAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy arma values.duracion_estimada + " minutos" aunque la duración esté vacía.
    expect(back.llamadas(CREAR)[0].rondin_data.duracion_estimada).not.toMatch(/^\s*(undefined\s*)?minutos$/);
  });

  // TF-550
  test("actualizar un recorrido sin duración no manda no especificada minutos", { tag: "@bug-1959" }, async ({ page, back }) => {
    back.simular(ACTUALIZAR, { success: true, response: { data: { status_code: 202, json: {} } } });
    // Sanic regresa "No especificada" cuando el recorrido no tiene duración.
    back.simularDesde(RUTA, ["rondines_sdk__get_rondin_by_id"], {
      rondines_sdk__get_rondin_by_id: (data) => { data.duracion_esperada_rondin = "No especificada"; },
    });
    await abrirRondines(page, back, `ver-recorrido/${ID}`);
    await expect(page.getByRole("button", { name: "Actualizar Recorrido" })).toBeVisible({ timeout: 45_000 });

    await page.getByRole("button", { name: "Actualizar Recorrido" }).click();

    await expect.poll(() => back.llamadas(ACTUALIZAR).length, { timeout: 10_000 }).toBe(1);
    // Hoy el detalle guarda "No especificada" como duración y la reenvía con " minutos".
    expect(back.llamadas(ACTUALIZAR)[0].rondin_data.duracion_estimada).not.toContain("No especificada");
  });

  // TF-551
  test("si la lista de recorridos no carga avisa el error", { tag: "@bug-1960" }, async ({ page, back }) => {
    const llamadas = await fallarCon(page, "rondines_sdk.py", ["get_recorridos"], "Recorridos QA no disponibles");
    await abrirRondines(page, back, `${RUTA}?tab=recorridos`);

    await expect.poll(() => llamadas.length, { timeout: 45_000 }).toBeGreaterThan(0);
    // Hoy errorListRecorridos no se usa: la tabla sale vacía sin aviso.
    const aviso = page.locator('[data-sonner-toast][data-type="error"]').or(page.getByText(/Recorridos QA no disponibles/));
    await expect(aviso.first()).toBeVisible({ timeout: 20_000 });
  });

  // TF-552
  test("si la lista de check de áreas no carga avisa el error", { tag: "@bug-1960" }, async ({ page, back }) => {
    const llamadas = await fallarCon(page, "rondines_sdk.py", ["get_all_checks"], "Checks QA no disponibles");
    await abrirRondines(page, back, `${RUTA}?tab=check-areas`);

    await expect.poll(() => llamadas.length, { timeout: 45_000 }).toBeGreaterThan(0);
    // Hoy errorListCheckUbicaciones no se usa: la lista sale vacía sin aviso.
    const aviso = page.locator('[data-sonner-toast][data-type="error"]').or(page.getByText(/Checks QA no disponibles/));
    await expect(aviso.first()).toBeVisible({ timeout: 20_000 });
  });

  // TF-370
  test("elegir Recorrido en el buscador de la bitácora de rondines filtra por el recorrido", async ({ page, back }) => {
    simularCampos(back);
    await abrirRondines(page, back, `${RUTA}?tab=rondines`);
    await page.getByPlaceholder(BUSCADOR).fill("Ronda", { timeout: 45_000 });
    await sugerencia(page, /^Buscar Ronda en\s*Recorrido$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(BITACORA).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "nombre_recorrido", values: ["Ronda"], exact: false });
  });

  // TF-553
  test("si la lista de incidencias de rondines no carga avisa el error", { tag: "@bug-1960" }, async ({ page, back }) => {
    const llamadas = await fallarCon(page, "rondines_sdk.py", ["get_incidencias_rondines"], "Incidencias QA no disponibles");
    await abrirRondines(page, back, `${RUTA}?tab=incidencias-rondines`);

    await expect.poll(() => llamadas.length, { timeout: 45_000 }).toBeGreaterThan(0);
    // Hoy el hook regresa data.response.data sin revisar el error: la lista sale vacía sin aviso.
    const aviso = page.locator('[data-sonner-toast][data-type="error"]').or(page.getByText(/Incidencias QA no disponibles/));
    await expect(aviso.first()).toBeVisible({ timeout: 20_000 });
  });

  // TF-554
  test("si la bitácora de rondines no carga avisa el error", { tag: "@bug-1960" }, async ({ page, back }) => {
    const llamadas = await fallarCon(page, "rondines_sdk.py", ["get_bitacora"], "Bitácora QA no disponible");
    await abrirRondines(page, back, `${RUTA}?tab=rondines`);

    await expect.poll(() => llamadas.length, { timeout: 45_000 }).toBeGreaterThan(0);
    // Hoy errorListRondines no se usa: la tabla sale vacía sin aviso.
    const aviso = page.locator('[data-sonner-toast][data-type="error"]').or(page.getByText(/Bitácora QA no disponible/));
    await expect(aviso.first()).toBeVisible({ timeout: 20_000 });
  });

  // TF-555
  test("si el detalle del recorrido no carga avisa el error", { tag: "@bug-1960" }, async ({ page, back }) => {
    const llamadas = await fallarCon(page, "rondines_sdk.py", ["get_rondin_by_id"], "Recorrido QA no disponible");
    await abrirRondines(page, back, `ver-recorrido/${ID}`);

    await expect.poll(() => llamadas.length, { timeout: 45_000 }).toBeGreaterThan(0);
    // Hoy el hook no expone el error: tras los reintentos dice "Rondín no encontrado".
    const aviso = page.locator('[data-sonner-toast][data-type="error"]').or(page.getByText(/Recorrido QA no disponible/));
    await expect(aviso.first()).toBeVisible({ timeout: 20_000 });
  });

  // TF-556
  test("la fecha del check de área se muestra sin microsegundos", { tag: "@bug-1961" }, async ({ page, back }) => {
    // Así llega created_at de get_all_checks: el datetime de Mongo tal cual, en UTC.
    const check = { _id: "000000000000000000000401", folio: "CHK-QA-1", rondin_area: ["Bodega QA"], foto_evidencia_area: [], created_at: "2026-12-03 16:05:12.345678" };
    back.simular(CHECKS, { success: true, response: { data: { data: [check], total_records: 1 } } });
    await abrirRondines(page, back, `${RUTA}?tab=check-areas`);
    await expect.poll(() => back.llamadas(CHECKS).length, { timeout: 45_000 }).toBeGreaterThan(0);
    // La pestaña abre en la vista de fotos: se cambia a la tabla.
    await page.locator("button:has(svg.lucide-sheet)").click();

    const fila = page.getByRole("row").filter({ hasText: "Bodega QA" });
    await expect(fila).toBeVisible({ timeout: 10_000 });
    // Hoy la columna Fecha pinta created_at sin formato.
    await expect(fila).not.toContainText(".345678");
  });

  // TF-371
  test("elegir Sí en Con incidencias del buscador de check de áreas filtra exacto", async ({ page, back }) => {
    simularCampos(back);
    back.simular(CHECKS, { success: true, response: { data: { data: [], total_records: 0 } } });
    await abrirRondines(page, back, `${RUTA}?tab=check-areas`);
    // "Con incidencias" es un enum: con "si" sale su opción Sí.
    await page.getByPlaceholder(BUSCADOR).fill("si", { timeout: 45_000 });
    await sugerencia(page, /^Sí$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(CHECKS).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "incidencias", values: ["Si"], exact: true });
  });

  // TF-372
  test("elegir Incidente en el buscador de incidencias de rondines filtra por el tipo", async ({ page, back }) => {
    simularCampos(back);
    back.simular(INCIDENCIAS, { success: true, response: { data: { data: [], total_records: 0 } } });
    await abrirRondines(page, back, `${RUTA}?tab=incidencias-rondines`);
    await page.getByPlaceholder(BUSCADOR).fill("Robo", { timeout: 45_000 });
    await sugerencia(page, /^Buscar Robo en\s*Incidente$/).click({ timeout: 10_000 });

    await expect
      .poll(() => back.llamadas(INCIDENCIAS).at(-1)?.facets, { timeout: 10_000 })
      .toContainEqual({ key: "tipo_incidencia", values: ["Robo"], exact: false });
  });
});
