// R-05 · Reglas del panel lateral "Cumplimiento documental" del detalle de un
// contratista. Diseño: plataforma.dc.html, ctrDPend (~5696).
import { CUMPLE, NO_APLICABLE, porcentajeCumplimiento } from "@/mappers/contratistas.mapper";
import type { CumplimientoFila, IncumplimientoRequerimiento } from "@/types/contratistas";

/** Tramos del anillo, como `R` en ctrDPend. */
export interface TramoCumplimiento {
  k: string;
  pct: number;
  ok: number;
  total: number;
  color: string;
  titulo: string;
}

/**
 * Periódicos (periodo con clave) y Por vigencia / sin vencimiento (clave "unico").
 * Un tramo sin obligaciones no se dibuja.
 */
export function tramosCumplimiento(filas: CumplimientoFila[]): TramoCumplimiento[] {
  const grupo = (k: string, color: string, frase: string, f: CumplimientoFila[]) => {
    const aplica = f.filter((x) => !NO_APLICABLE.includes(x.estado));
    const ok = aplica.filter((x) => CUMPLE.includes(x.estado)).length;
    // Un tramo sin aplicables se filtra abajo (total > 0), así que aquí nunca es null.
    const pct = porcentajeCumplimiento(f.map((x) => x.estado)) ?? 0;
    return { k, pct, ok, total: aplica.length, color, titulo: `${k}: ${ok} de ${aplica.length} ${frase}` };
  };
  return [
    grupo("Periódicos", "var(--c10-acc)", "obligaciones periódicas al corriente", filas.filter((f) => f.periodo.clave !== "unico")),
    grupo("Por vigencia y sin vencimiento", "var(--c10-acc-m)", "documentos vigentes", filas.filter((f) => f.periodo.clave === "unico")),
  ].filter((t) => t.total > 0);
}

/** "Vencido" / "2 periodos · Rechazado, No entregado" para la lista de pendientes. */
export function estadoPendiente(i: IncumplimientoRequerimiento): string {
  const estados = [...new Set(i.periodos.map((p) => p.estado))].join(", ");
  return i.periodos.length > 1 ? `${i.periodos.length} periodos · ${estados}` : estados;
}

/** Total de incumplimientos (periodos) de una lista de requerimientos. */
export const totalIncumplimientos = (l: IncumplimientoRequerimiento[]) => l.reduce((n, i) => n + i.periodos.length, 0);
