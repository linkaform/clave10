// Requerimientos generales de un contratista (junta 12-18, punto 9): los de ámbito Empresa
// asignados a la relación, sin los que pide cada contrato. Un renglón por requerimiento.
import { periodoLargo } from "@/components/contratistas/empresa/cumplimiento";
import type { CumplimientoFila, Documento, Id } from "@/types/contratistas";
import type { EstadoCelda } from "@/types/contratistas/matriz";
import { estadoCelda, enCurso } from "./matrizContratistas";

export interface FilaGeneral {
  /** id del requerimiento */
  id: Id;
  nombre: string;
  limitante: boolean;
  /** "Ene–Abr 2026"; null si es por vigencia. */
  periodo: string | null;
  estado: EstadoCelda;
  /** Fecha límite del periodo, o fin de vigencia del documento (por vigencia o ya vencido); null = no tiene. */
  vence: string | null;
  documentoId: Id | null;
  documento: Documento | null;
  /** Periodos anteriores no entregados o rechazados. Un Vencido con documento no cuenta: sí se entregó. */
  atrasados: number;
}

/**
 * El periodo que se muestra. Cada periodo se entrega después de que termina (noviembre vence
 * el 17 de diciembre), así que es el último terminado. El que está en curso solo si ya tiene
 * documento y el terminado quedó resuelto, o si no hay uno terminado que aplique.
 */
export function periodoPorEntregar(filas: CumplimientoFila[], hoy: string): CumplimientoFila {
  const orden = [...filas].sort((a, b) => a.periodo.inicio.localeCompare(b.periodo.inicio));
  const unico = orden.find((f) => f.periodo.clave === "unico");
  if (unico) return unico;
  const actual = orden.find((f) => enCurso(f.periodo, hoy));
  const terminados = orden.filter((f) => f.periodo.fin < hoy);
  const ultimo = terminados.filter((f) => f.estado !== "No aplica").pop();
  if (!ultimo) return actual ?? terminados.pop() ?? orden[0];
  const resuelto = ["ok", "venc"].includes(estadoCelda(ultimo, hoy));
  return resuelto && actual?.documento ? actual : ultimo;
}

export function filasGenerales(filas: CumplimientoFila[], documentos: Documento[], hoy: string): FilaGeneral[] {
  const docs = new Map(documentos.map((d) => [d.id, d]));
  const porReq = new Map<Id, CumplimientoFila[]>();
  for (const f of filas) {
    if (f.contrato || f.sujeto.tipo !== "Empresa") continue;
    porReq.set(f.requerimiento.id, [...(porReq.get(f.requerimiento.id) ?? []), f]);
  }
  return [...porReq.values()]
    .map((l) => {
      const f = periodoPorEntregar(l, hoy);
      const unico = f.periodo.clave === "unico";
      const documento = (f.documento && docs.get(f.documento)) || null;
      const estado = estadoCelda(f, hoy);
      const sinCumplir = (x: CumplimientoFila) => {
        const e = estadoCelda(x, hoy);
        return e === "falta" || e === "rech" || (e === "venc" && !x.documento);
      };
      return {
        id: f.requerimiento.id,
        nombre: f.requerimiento.nombre,
        limitante: f.limitante,
        periodo: unico ? null : periodoLargo(f.periodo),
        estado,
        vence: (unico ? documento?.vigencia_fin : (estado === "venc" && documento?.vigencia_fin) || f.periodo.vence) || null,
        documentoId: f.documento,
        documento,
        atrasados: l.filter((x) => x !== f && x.periodo.inicio < f.periodo.inicio && sinCumplir(x)).length,
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
