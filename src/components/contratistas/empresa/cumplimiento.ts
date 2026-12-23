// ME-07 · Cumplimiento documental: conversión de la respuesta de ME-07-B
// (get_cumplimiento_documental) a filas, columnas y celdas del motor F0-12.
import type { EstadoCelda, MatrizCelda } from "@/types/contratistas/matriz";
import type {
  CeldaDocumental, CumplimientoDocumental, EstadoDocumental, ObligacionDocumental, PestanaPeriodo, PestanaVigencia,
} from "@/types/contratistas";
import type { Tono } from "@/components/contratistas/ui";

export const CLAVE_CUMPLIMIENTO = ["contratistas", "cumplimiento", "documental"];

export const esPeriodica = (t: PestanaPeriodo | PestanaVigencia): t is PestanaPeriodo => "columnas" in t;

/** EstadoDocumental → estado de celda del motor. "En ceros" cuenta como cumplido. */
export const ESTADO_CELDA: Record<EstadoDocumental, EstadoCelda> = {
  Aceptado: "ok",
  "En ceros": "ok",
  "Por revisar": "rev",
  Rechazado: "rech",
  Vencido: "venc",
  "Por subir": "pend",
  "No entregado": "falta",
  "No aplica": "na",
};

export const TONO_ESTADO: Record<EstadoDocumental, Tono> = {
  Aceptado: "success",
  "En ceros": "success",
  "Por revisar": "info",
  Rechazado: "danger",
  Vencido: "danger",
  "Por subir": "warning",
  "No entregado": "danger",
  "No aplica": "neutral",
};

/** Estados con documento ya subido: solo esos tienen pestaña Aprobación (MX-02). */
export const CON_DOCUMENTO: EstadoDocumental[] = ["Aceptado", "Por revisar", "Rechazado"];

export function celdaMotor(c: CeldaDocumental | undefined): MatrizCelda {
  if (!c || !c.estado) return { estado: "fut", titulo: "Periodo por transcurrir" };
  // Un periodo "Por subir" todavía no vence: get_resumen_cumplimiento no lo cuenta.
  return { estado: ESTADO_CELDA[c.estado], fueraDelPct: c.estado === "Por subir" || undefined, titulo: c.estado === "En ceros" ? "En ceros" : undefined };
}

const MES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const mesDe = (iso: string) => MES[Number(iso.slice(5, 7)) - 1] ?? iso;

/** "Ene", "Ene–Abr" o "2026" (anual). */
export function etiquetaPeriodo(col: { inicio: string; fin: string }) {
  const a = mesDe(col.inicio), b = mesDe(col.fin);
  if (a === "Ene" && b === "Dic") return col.inicio.slice(0, 4);
  return a === b ? a : `${a}–${b}`;
}

/** "Ene 2026", "Ene–Abr 2026". */
export const periodoLargo = (col: { inicio: string; fin: string }) => {
  const e = etiquetaPeriodo(col);
  return /^\d{4}$/.test(e) ? e : `${e} ${col.inicio.slice(0, 4)}`;
};

/** Obligaciones de todas las pestañas, para el selector de Subir acuse. */
export function obligaciones(d: CumplimientoDocumental | undefined) {
  const out: { requerimiento: ObligacionDocumental; pestana: PestanaPeriodo | PestanaVigencia }[] = [];
  d?.pestanas.forEach((t) => t.filas.forEach((f) => out.push({ requerimiento: f.requerimiento, pestana: t })));
  return out;
}

export const esCuatrimestral = (r: Pick<ObligacionDocumental, "periodicidad">) => r.periodicidad === "Cuatrimestral";

/** Ejercicios del selector: dos atrás y el siguiente. */
export const ejercicios = (anio: number) => [anio + 1, anio, anio - 1, anio - 2];
