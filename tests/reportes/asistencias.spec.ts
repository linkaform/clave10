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
async function abrirReporte(page: Page, back: Back, empleados = [empleado(1, "Ana QA", "Ventas QA")]) {
  back.simular(REPORTE, (body: any) => ({ success: true, response: { data: body.group_by === "locations" ? [TURNO] : empleados } }));
  back.simular(PLANTILLA, { success: true, response: { data: [] } });
  await page.clock.setFixedTime(new Date(`${HOY}T10:00:00`));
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

  // TF-162
  test("si el reporte no carga avisa el error", async ({ page, back }) => {
    await fallarCon(page, "get_report");
    await abrirReporte(page, back);

    // Hoy el endpoint convierte el 400 en lista vacía y dice "No se encontraron registros".
    await expect(page.getByText("Error al cargar los datos")).toBeVisible({ timeout: 45_000 });
  });

  // TF-163
  test("si la plantilla del tablero no carga avisa el error", async ({ page, back }) => {
    await fallarCon(page, "get_plantilla");
    await abrirReporte(page, back);

    await page.getByRole("tablist", { name: "Agrupar por" }).getByRole("tab", { name: "Ubicaciones" }).click();
    await page.getByRole("tab", { name: "Vista de tablero" }).click();

    // Hoy el 400 llega como plantilla vacía: "No hay plantilla configurada…".
    await expect(page.getByText("Error al cargar la plantilla")).toBeVisible({ timeout: 45_000 });
  });
});
