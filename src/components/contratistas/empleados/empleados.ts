// ME-03 · Reglas de la lista de empleados que comparten Mi empresa (ME-03), el detalle
// de un contrato (ME-11) y Contratistas › Empleados (R-06): cumplimiento, contratos
// ("Libre") y la descarga de registros. Diseño: plataforma.dc.html, emplVals (~8151),
// emSelDl (~8397).
import { celdaCsv } from "@/lib/contratistas/matriz";
import type { EmpleadoContratista } from "@/types/contratistas";

/** Consulta de los empleados de Mi empresa (ME-03); MX-04 la comparte para no pedirlos dos veces. */
export const CLAVE_EMPLEADOS_EMPRESA = ["contratistas", "empleados", "empresa"];

export const CUMPLIMIENTO = ["Completo", "Incompleto"] as const;

/** Sin requerimientos cuenta como Completo (no le falta nada). */
export const cumplimientoDe = (e: EmpleadoContratista) =>
  e.cumplimiento_pct == null || e.cumplimiento_pct >= 100 ? "Completo" : "Incompleto";

/** Opción del filtro Contrato para los que no están en ninguno. */
export const LIBRE = "Libre";

/** "#CT-0012 · Mantenimiento de planta", como en el tooltip de contratos ligados. */
export const nombreContrato = (k: { folio: string; objeto: string }) => `#${k.folio} · ${k.objeto}`;

/** Contratos del empleado para el filtro; sin contratos = "Libre". */
export const contratosFiltro = (e: EmpleadoContratista) =>
  e.contratos?.length ? e.contratos.map(nombreContrato) : [LIBRE];

const COLUMNAS_CSV = ["Nombre", "Puesto", "Perfiles", "Centro", "RFC", "CURP", "NSS", "Estatus"];

/** Contenido de `empleados.csv`: las columnas del diseño, con BOM para que Excel lea los acentos. */
/** R-06: contratista de cada empleado (por id de su empresa) para la lista de Contratistas. */
export type ContratistasDe = Record<string, { relacionId: string; razon_social: string; rfc: string }>;

export const contratistaDe = (e: EmpleadoContratista, c?: ContratistasDe) => (c && e.empresa ? c[e.empresa.id] : undefined);

/** Con `contratistas`, la columna Contratista va después del nombre (R-06). */
export function csvEmpleados(empleados: EmpleadoContratista[], contratistas?: ContratistasDe): string {
  const encabezado = contratistas ? [COLUMNAS_CSV[0], "Contratista", ...COLUMNAS_CSV.slice(1)] : COLUMNAS_CSV;
  const filas = empleados.map((e) => {
    const resto = [e.puesto, e.perfiles.map((p) => p.nombre).join(" / "), e.centro_trabajo?.nombre, e.rfc, e.curp, e.nss, e.estatus];
    return [e.nombre, ...(contratistas ? [contratistaDe(e, contratistas)?.razon_social ?? e.empresa?.razon_social] : []), ...resto]
      .map(celdaCsv)
      .join(",");
  });
  return "﻿" + [encabezado.map(celdaCsv).join(","), ...filas].join("\n");
}

/** Baja `empleados.csv` con los empleados seleccionados. */
export function descargarEmpleados(empleados: EmpleadoContratista[], contratistas?: ContratistasDe) {
  const url = URL.createObjectURL(new Blob([csvEmpleados(empleados, contratistas)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "empleados.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
