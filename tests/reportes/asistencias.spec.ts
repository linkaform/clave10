import { test, expect, abrir } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { Back } from "../support/mock-back";

/**
 * reportes/asistencias: /dashboard/reportes/reporte_asistencias. Todo sale de
 * asistencia_report.py (addons): get_report (por empleados o por ubicaciones),
 * get_plantilla y get_attendance_data se simulan. La fecha del navegador se fija
 * al lunes 2026-12-07 a las 10:00 porque la pantalla abre en "hoy". Sin
 * ubicaciones elegidas en el encabezado (vacío = todas). Cuando el script lanza
 * una excepción, el runner responde 400 con response vacío.
 */
const RUTA = "reportes/reporte_asistencias";
const HOY = "2026-12-07";
const REPORTE = "asistencia_report.py:get_report";
const PLANTILLA = "asistencia_report.py:get_plantilla";
const GALERIA = "asistencia_report.py:get_attendance_data";
const RESUMEN = { asistencias: 1, retardos: 0, faltas: 0, sin_salida: 0, vacaciones: 0, incapacidades: 0, permisos: 0, fuera_oficina: 0, descansos: 0 };

/** Fila de get_report por empleados: un día presente en Planta QA. */
const empleado = (employee_id: number, nombre: string, departamento: string) => ({
  employee_id,
  nombre,
  departamento,
  puesto: "Guardia",
  jornada: { nombre: "Matutina", hora_entrada: "08:00:00", hora_salida: "16:00:00", tolerancia_retardo: 10 },
  ubicacion: "Planta QA",
  asistencia_mes: [{ fecha: HOY, dia: 7, status: "presente", fecha_inicio: `${HOY} 08:00:00`, fecha_cierre: `${HOY} 16:00:00`, ubicacion: "Planta QA" }],
  resumen: RESUMEN,
});

/** Fila de get_report por ubicaciones: el turno matutino de Caseta QA abierto por Ana QA. */
const TURNO = {
  ubicacion: "Planta QA",
  caseta: "Caseta QA",
  horario: "Matutino",
  hora_entrada: "08:00:00",
  hora_salida: "16:00:00",
  dias: [{ fecha: HOY, status: "a_tiempo", guardias: [{ employee_id: 1, nombre: "Ana QA", status: "a_tiempo", fecha_inicio: `${HOY} 08:00:00` }] }],
  resumen: { programados: 1, a_tiempo: 1, tarde: 0, sin_abrir: 0, sin_cierre: 0, en_curso: 0 },
};

/** Fija la fecha, vacía las ubicaciones del encabezado y simula las lecturas; abre la pantalla. */
async function abrirReporte(page: Page, back: Back, empleados = [empleado(1, "Ana QA", "Ventas QA")], ahora = `${HOY}T10:00:00`) {
  back.simular(REPORTE, (body: any) => ({ success: true, response: { data: body.group_by === "locations" ? [TURNO] : empleados } }));
  back.simular(PLANTILLA, { success: true, response: { data: [] } });
  await page.clock.setFixedTime(new Date(ahora));
  await page.addInitScript(() => {
    localStorage.setItem("booth-storage", JSON.stringify({ state: { area: "", location: "", extra_locations: [] }, version: 0 }));
    localStorage.setItem("selected-locations-storage", JSON.stringify({ state: { selectedLocations: [] }, version: 0 }));
  });
  await abrir(page, RUTA);
}

/** Así contesta el runner cuando el script lanza una excepción (HTTP 400). */
async function fallarCon(page: Page, option: string) {
  await page.route("**/scripts/run/", async (route) => {
    if (route.request().postDataJSON()?.option !== option) return route.fallback();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: 12, success: false, response: {}, error: { exception: { msg: ["No se pudo consultar las asistencias QA."] } } }),
    });
  });
}

test.describe("reportes/asistencias", () => {
  test.describe.configure({ timeout: 90_000 });

  // TF-164
  test("si el reporte no carga avisa el error", { tag: "@bug-1782" }, async ({ page, back }) => {
    await fallarCon(page, "get_report");
    await abrirReporte(page, back);

    // Hoy el endpoint convierte el 400 en lista vacía y dice "No se encontraron registros".
    await expect(page.getByText("Error al cargar los datos")).toBeVisible({ timeout: 45_000 });
  });

  // TF-165
  test("si la plantilla del tablero no carga avisa el error", { tag: "@bug-1783" }, async ({ page, back }) => {
    await fallarCon(page, "get_plantilla");
    await abrirReporte(page, back);

    await page.getByRole("tablist", { name: "Agrupar por" }).getByRole("tab", { name: "Ubicaciones" }).click();
    await page.getByRole("tab", { name: "Vista de tablero" }).click();

    // Hoy el 400 llega como plantilla vacía: "No hay plantilla configurada…".
    await expect(page.getByText("Error al cargar la plantilla")).toBeVisible({ timeout: 45_000 });
  });

  // TF-166
  test("la búsqueda de la galería encuentra a alguien de otra página", { tag: "@bug-1784" }, async ({ page, back }) => {
    const registros = Array.from({ length: 25 }, (_, i) => ({
      _id: `0000000000000000000002${String(i).padStart(2, "0")}`,
      folio: `ASI-QA-${i + 1}`,
      attendance_user_id: i + 1,
      attendance_name: `Empleado QA ${i + 1}`,
      attendance_location: "Planta QA",
      attendance_area: "Caseta QA",
      attendance_status: "presente",
      attendance_start_time: `${HOY} 08:00:00`,
      attendance_start_pic: [],
      attendance_end_pic: [],
    }));
    // Página 1 de 3: "Empleado QA 30" está en la página 2.
    back.simular(GALERIA, { success: true, response: { data: { records: registros, total_records: 60, total_pages: 3, actual_page: 1, records_on_page: 25 } } });
    // El reporte trae a todos los empleados (el buscador solo sugiere nombres que conoce).
    await abrirReporte(page, back, Array.from({ length: 30 }, (_, i) => empleado(i + 1, `Empleado QA ${i + 1}`, "Ventas QA")));

    await page.getByRole("tab", { name: "Vista de galería" }).click();
    await expect(page.getByText("Empleado QA 1", { exact: true })).toBeVisible({ timeout: 45_000 });
    const buscador = page.getByPlaceholder("Buscar empleado, departamento, jornada...");
    await buscador.fill("Empleado QA 30");
    // El menú del buscador se arma un momento después de escribir: al aplicar, la caja pierde el placeholder.
    await expect(async () => {
      if (await buscador.count()) await buscador.press("Enter");
      await expect(buscador).toHaveCount(0, { timeout: 1_000 });
    }).toPass({ timeout: 10_000 });

    // Hoy el texto solo filtra los 25 registros de la página actual: "No se encontraron registros".
    await expect(page.getByText("Empleado QA 30", { exact: true }).last()).toBeVisible({ timeout: 10_000 });
  });

  // TF-167
  test("en la galería por ubicaciones el filtro de caseta tiene opciones", { tag: "@bug-1785" }, async ({ page, back }) => {
    back.simular(GALERIA, { success: true, response: { data: { records: [], total_records: 0, total_pages: 1, actual_page: 1, records_on_page: 0 } } });
    await abrirReporte(page, back);

    // Primero la galería y después Ubicaciones: así el reporte por ubicaciones nunca se pidió.
    await page.getByRole("tab", { name: "Vista de galería" }).click();
    await page.getByRole("tablist", { name: "Agrupar por" }).getByRole("tab", { name: "Ubicaciones" }).click();
    await page.getByRole("textbox", { name: "Buscar caseta", exact: true }).click();

    // Hoy get_report no se pide en Galería · Ubicaciones y el combo sale vacío.
    await expect(page.getByRole("option", { name: /Caseta QA/ })).toBeVisible({ timeout: 10_000 });
  });

  // TF-168
  test("filtrar después de seleccionar actualiza la barra de selección", { tag: "@bug-1786" }, async ({ page, back }) => {
    await abrirReporte(page, back, [
      empleado(1, "Ana QA", "Ventas QA"),
      empleado(2, "Beto QA", "Operación QA"),
      empleado(3, "Caro QA", "Operación QA"),
    ]);

    await page.getByRole("tab", { name: "Vista de tabla" }).click();
    await page.getByRole("checkbox", { name: "Seleccionar todos" }).click();
    await expect(page.getByText("3 seleccionados", { exact: true })).toBeVisible({ timeout: 45_000 });
    await page.getByRole("button", { name: "Mostrar filtros" }).click();
    await page.getByPlaceholder("Buscar departamento").click();
    await page.getByRole("option", { name: /Ventas QA/ }).click();
    await expect(page.getByRole("checkbox", { name: "Seleccionar a Beto QA" })).toHaveCount(0);

    // Hoy la selección no se limpia al filtrar: sigue diciendo "3 seleccionados" y exporta 1.
    await expect(page.getByText("1 seleccionado", { exact: true })).toBeVisible({ timeout: 10_000 });
  });
  // TF-188
  test("cambiar las ubicaciones del encabezado regresa la galería a la página 1", { tag: "@bug-1824" }, async ({ page, back }) => {
    const registros = Array.from({ length: 25 }, (_, i) => ({
      _id: `0000000000000000000003${String(i).padStart(2, "0")}`,
      folio: `ASI-QA-${i + 1}`,
      attendance_user_id: i + 1,
      attendance_name: `Empleado QA ${i + 1}`,
      attendance_location: "Planta QA",
      attendance_area: "Caseta QA",
      attendance_status: "presente",
      attendance_start_time: `${HOY} 08:00:00`,
      attendance_start_pic: [],
      attendance_end_pic: [],
    }));
    back.simular(GALERIA, { success: true, response: { data: { records: registros, total_records: 75, total_pages: 3, actual_page: 1, records_on_page: 25 } } });
    await abrirReporte(page, back);

    await page.getByRole("tab", { name: "Vista de galería" }).click();
    await expect(page.getByText("Empleado QA 1", { exact: true })).toBeVisible({ timeout: 45_000 });
    await page.getByRole("button", { name: "Página siguiente" }).click();
    await page.getByRole("button", { name: "Página siguiente" }).click();
    await expect.poll(() => back.llamadas(GALERIA).at(-1)?.offset, { timeout: 10_000 }).toBe(50);

    // Elige la primera ubicación del encabezado (antes vacío = todas).
    await page.getByTitle("Seleccionar Ubicación").click();
    await page.getByRole("menuitem").first().click();
    await page.keyboard.press("Escape");

    // Hoy la página se queda en 3: pide offset 50 con menos ubicaciones y la lista sale vacía.
    await expect.poll(() => back.llamadas(GALERIA).at(-1)?.locations?.length, { timeout: 10_000 }).toBe(1);
    expect(back.llamadas(GALERIA).at(-1).offset).toBe(0);
  });

  // TF-189
  test("si el detalle del turno no carga avisa en lugar de decir sin foto", { tag: "@bug-1825" }, async ({ page, back }) => {
    await fallarCon(page, "get_attendance_day_detail");
    await abrirReporte(page, back);

    await page.getByRole("tablist", { name: "Agrupar por" }).getByRole("tab", { name: "Ubicaciones" }).click();
    await page.getByRole("tab", { name: "Vista de tabla" }).click();
    const detalle = page.waitForResponse((r) => r.request().postDataJSON()?.option === "get_attendance_day_detail");
    await page.getByRole("row").filter({ hasText: "Caseta QA" }).first().click({ timeout: 45_000 });
    await detalle;
    // Que el panel termine de pintarse con la respuesta antes de revisar (si no, pasaría en falso).
    await page.waitForTimeout(2_000);

    // Hoy el error se toma como detalle vacío: "Inicio sin foto" / "Cierre sin foto".
    await expect(page.getByText("Inicio sin foto")).toHaveCount(0, { timeout: 5_000 });
  });

  // TF-217
  test("si la galería no carga avisa el error", { tag: "@bug-1891" }, async ({ page, back }) => {
    await fallarCon(page, "get_attendance_data");
    await abrirReporte(page, back);

    await page.getByRole("tab", { name: "Vista de galería" }).click();
    // Hoy getAttendanceData no revisa success: el 400 se vuelve null y la galería sale vacía sin aviso.
    await expect(page.getByText("No se pudo consultar las asistencias QA.").first()).toBeVisible({ timeout: 45_000 });
  });

  // TF-218
  test("si el detalle del día de un empleado no carga avisa en lugar de decir sin foto", { tag: "@bug-1825" }, async ({ page, back }) => {
    await fallarCon(page, "get_attendance_day_detail");
    await abrirReporte(page, back);

    await page.getByRole("tab", { name: "Vista de tabla" }).click();
    // El día de la lista no trae detalle: el drawer lo pide al abrirlo.
    const detalle = page.waitForResponse((r) => r.request().postDataJSON()?.option === "get_attendance_day_detail");
    await page.getByRole("row").filter({ hasText: "Ana QA" }).first().click({ timeout: 45_000 });
    await detalle;
    // Que el drawer termine de pintarse con la respuesta antes de revisar (si no, pasaría en falso).
    await page.waitForTimeout(2_000);

    // Hoy el error se toma como detalle vacío: "Entrada sin foto" (misma causa que el drawer del turno, TF-189).
    await expect(page.getByText("Entrada sin foto")).toHaveCount(0, { timeout: 5_000 });
  });

  // TF-219
  test("un turno en curso hoy no baja el porcentaje de horas de la semana", { tag: "@bug-1892" }, async ({ page, back }) => {
    // Así manda get_report los días: el cerrado trae closed; el de hoy sigue abierto (sin cierre ni closed).
    const ana = empleado(1, "Ana QA", "Ventas QA");
    ana.asistencia_mes = [
      { fecha: HOY, dia: 7, status: "presente", fecha_inicio: `${HOY} 08:00:00`, fecha_cierre: `${HOY} 16:00:00`, closed: true, ubicacion: "Planta QA" } as any,
      { fecha: "2026-12-08", dia: 8, status: "retardo", fecha_inicio: "2026-12-08 08:20:00", ubicacion: "Planta QA" } as any,
    ];
    // Martes 8 a las 12:00: el lunes ya se trabajó completo y el martes va en curso.
    await abrirReporte(page, back, [ana], "2026-12-08T12:00:00");

    await page.getByRole("tablist", { name: "Periodo" }).getByRole("tab", { name: "Semana" }).click();
    await page.getByRole("tab", { name: "Vista de tabla" }).click();

    // Hoy employeeMetrics no suma las horas del día en curso pero sí sus esperadas: la fila dice 10.7 h y 50%.
    await expect(page.getByRole("row").filter({ hasText: "Ana QA" }).first()).toContainText("100%", { timeout: 45_000 });
  });

  // TF-491
  test("la píldora retardo de la galería pide solo los retardos", async ({ page, back }) => {
    const registro = {
      _id: "000000000000000000000401",
      folio: "ASI-QA-1",
      attendance_user_id: 1,
      attendance_name: "Ana QA",
      attendance_location: "Planta QA",
      attendance_area: "Caseta QA",
      attendance_status: "presente",
      attendance_start_time: `${HOY} 08:00:00`,
      attendance_start_pic: [],
      attendance_end_pic: [],
    };
    // status_counts es el conteo de todo el periodo: con él se arman las píldoras.
    back.simular(GALERIA, {
      success: true,
      response: { data: { records: [registro], total_records: 1, total_pages: 1, actual_page: 1, records_on_page: 1, status_counts: { presente: 1, retardo: 2 } } },
    });
    await abrirReporte(page, back);

    await page.getByRole("tab", { name: "Vista de galería" }).click();
    await expect(page.getByText("Ana QA", { exact: true }).first()).toBeVisible({ timeout: 45_000 });
    // En pantalla ancha el panel de Filtros ya está abierto.
    await page.getByRole("complementary", { name: "Filtros" }).getByRole("button", { name: /^Retardo/ }).click();

    await expect.poll(() => back.llamadas(GALERIA).at(-1)?.statuses, { timeout: 10_000 }).toEqual(["retardo"]);
  });

  // TF-492
  test("el tablero muestra cuántas plazas del turno tienen entrada", async ({ page, back }) => {
    await abrirReporte(page, back);
    // Turno matutino de Caseta QA con dos plazas: Ana QA entró y Beto QA no.
    back.simular(PLANTILLA, {
      success: true,
      response: {
        data: [{
          ubicacion: "Planta QA",
          caseta: "Caseta QA",
          horario: "Matutino",
          hora_entrada: "08:00:00",
          hora_salida: "16:00:00",
          tolerancia_retardo: 10,
          dias: [{
            fecha: HOY,
            plazas: [
              { rol: "Guardia", guardia_programado: "Ana QA", status: "A", guardia: "Ana QA", suplente: false, hora: "08:00" },
              { rol: "Guardia", guardia_programado: "Beto QA", status: "F", guardia: "", suplente: false },
            ],
            extras: [],
          }],
        }],
      },
    });

    await page.getByRole("tablist", { name: "Agrupar por" }).getByRole("tab", { name: "Ubicaciones" }).click();
    await page.getByRole("tab", { name: "Vista de tablero" }).click();

    await expect.poll(() => back.llamadas(PLANTILLA).length, { timeout: 45_000 }).toBeGreaterThan(0);
    await expect(page.getByRole("img", { name: "1 de 2 plazas con entrada" }).first()).toBeVisible({ timeout: 10_000 });
  });

  // TF-274
  test("agrupar por ubicaciones pide el reporte por ubicaciones", async ({ page, back }) => {
    await abrirReporte(page, back);
    await expect(page.getByText("Ana QA").first()).toBeVisible({ timeout: 45_000 });

    await page.getByRole("tablist", { name: "Agrupar por" }).getByRole("tab", { name: "Ubicaciones" }).click();

    await expect.poll(() => back.llamadas(REPORTE).some((b) => b.group_by === "locations"), { timeout: 10_000 }).toBe(true);
    await expect(page.getByText("Caseta QA").first()).toBeVisible({ timeout: 10_000 });
  });

  // TF-275
  test("quincena y mes piden el reporte con su rango de fechas", async ({ page, back }) => {
    await abrirReporte(page, back);
    await expect(page.getByText("Ana QA").first()).toBeVisible({ timeout: 45_000 });
    const periodo = page.getByRole("tablist", { name: "Periodo" });
    const pidio = (desde: string, hasta: string) =>
      back.llamadas(REPORTE).some((b) => String(b.date_from).startsWith(desde) && String(b.date_to).startsWith(hasta));

    // La fecha del navegador es el lunes 2026-12-07.
    await periodo.getByRole("tab", { name: "Quincena" }).click();
    await expect.poll(() => pidio("2026-12-01", "2026-12-15"), { timeout: 10_000 }).toBe(true);

    await periodo.getByRole("tab", { name: "Mes" }).click();
    await expect.poll(() => pidio("2026-12-01", "2026-12-31"), { timeout: 10_000 }).toBe(true);
  });

  // TF-276
  test("el buscador deja solo al empleado buscado en la tabla", async ({ page, back }) => {
    await abrirReporte(page, back, [
      empleado(1, "Ana QA", "Ventas QA"),
      empleado(2, "Beto QA", "Operación QA"),
    ]);

    await page.getByRole("tab", { name: "Vista de tabla" }).click();
    await expect(page.getByRole("checkbox", { name: "Seleccionar a Ana QA" })).toBeVisible({ timeout: 45_000 });
    const buscador = page.getByPlaceholder("Buscar empleado, departamento, jornada...");
    await buscador.fill("Beto QA");
    // El menú del buscador se arma un momento después de escribir: al aplicar, la caja pierde el placeholder.
    await expect(async () => {
      if (await buscador.count()) await buscador.press("Enter");
      await expect(buscador).toHaveCount(0, { timeout: 1_000 });
    }).toPass({ timeout: 10_000 });

    await expect(page.getByRole("checkbox", { name: "Seleccionar a Beto QA" })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("checkbox", { name: "Seleccionar a Ana QA" })).toHaveCount(0);
  });
});
