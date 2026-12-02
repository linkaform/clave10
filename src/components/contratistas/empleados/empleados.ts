// ME-03 · Reglas de la lista de empleados que comparten Mi empresa (ME-03), el detalle
// de un contrato (ME-11) y Contratistas › Empleados (R-06): cumplimiento, contratos
// ("Libre") y la descarga de registros. Diseño: plataforma.dc.html, emplVals (~8151),
// emSelDl (~8397).
import type { EmpleadoContratista } from "@/types/contratistas";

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
export function csvEmpleados(empleados: EmpleadoContratista[]): string {
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const filas = empleados.map((e) =>
    [e.nombre, e.puesto, e.perfiles.map((p) => p.nombre).join(" / "), e.centro_trabajo?.nombre, e.rfc, e.curp, e.nss, e.estatus]
      .map(q)
      .join(","),
  );
  return "﻿" + [COLUMNAS_CSV.map(q).join(","), ...filas].join("\n");
}

/** Baja `empleados.csv` con los empleados seleccionados. */
export function descargarEmpleados(empleados: EmpleadoContratista[]) {
  const url = URL.createObjectURL(new Blob([csvEmpleados(empleados)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "empleados.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
