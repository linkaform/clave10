// MX-01 · Cumplimiento de contratistas: filas del motor ME-15 (list_cumplimiento) →
// celdas del motor de matriz F0-12.
import { agruparPeriodos } from "@/lib/contratistas/matriz";
import type { EstadoCelda, MatrizCelda } from "@/types/contratistas/matriz";
import { etiquetaPeriodo } from "@/components/contratistas/empresa/cumplimiento";
import type { CumplimientoFila, EstadoCumplimiento } from "@/types/contratistas";

/**
 * Estado del motor → celda. "Por subir" ya vencido es No entregado (como en MX-03);
 * "En plazo" todavía no vence: Por subir.
 */
export function estadoCelda(f: Pick<CumplimientoFila, "estado" | "periodo">, hoy: string): EstadoCelda {
  const e: EstadoCumplimiento = f.estado;
  switch (e) {
    case "Cumplido":
    case "En ceros":
      return "ok";
    case "Por revisar":
      return "rev";
    case "Rechazado":
      return "rech";
    case "Vencido":
      return "venc";
    case "No aplica":
      return "na";
    case "Por transcurrir":
      return "fut";
    case "En plazo":
      return "pend";
    case "Por subir":
      return f.periodo.vence && f.periodo.vence < hoy ? "falta" : "pend";
  }
}

/** Celda de la vista general: el año del requerimiento resumido con el peor estado. */
export function celdaGeneral(filas: CumplimientoFila[], hoy: string): MatrizCelda {
  if (!filas.length) return { estado: "na", titulo: "No asignado" };
  return agruparPeriodos(filas.map((f) => estadoCelda(f, hoy)));
}

/** "Ene", "Ene–Abr", "2026" o "Vigencia" (documento único). */
export const etiquetaPeriodoFila = (p: CumplimientoFila["periodo"]) =>
  p.clave === "unico" ? "Vigencia" : etiquetaPeriodo(p);

export const hoyISO = () => new Date().toISOString().slice(0, 10);

/** Periodo en curso: hoy cae entre inicio y fin. */
export const enCurso = (p: CumplimientoFila["periodo"], hoy: string) => p.clave !== "unico" && p.inicio <= hoy && hoy <= p.fin;
