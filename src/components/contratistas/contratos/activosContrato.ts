// Activos del contrato (junta 12-18, punto 8): el contrato pide tipos con cantidad
// (`contrato.equipos`) y el contratista los cubre con activos reales (`contrato.activos`).
// Una fila por activo ligado; el tipo que aún no tiene ninguno sale como una fila propia,
// igual que lo calcula el motor (ME-15).
import type { Tono } from "@/components/contratistas/ui";
import type { ClaseEquipo, Contrato, CumplimientoFila, Id } from "@/types/contratistas";
import { ESTATUS_DE, TONO_ESTATUS, type EstatusRequerimiento } from "./contratoRequerimientos";

export const CLASES_ACTIVO: ClaseEquipo[] = ["Vehículo", "Equipo", "Herramienta"];

export interface TipoContrato {
  id: Id;
  nombre: string;
  clase: ClaseEquipo;
  cantidad: number;
}

export interface FilaActivo {
  id: Id;
  nombre: string;
  clase: ClaseEquipo;
  /** Tipo de activo que cubre (el mismo activo si aún no hay ninguno ligado). */
  tipo: TipoContrato;
  /** Cuántos activos hay ligados a ese tipo. */
  ligados: number;
  /** false = la fila es el tipo, sin activo ligado. */
  real: boolean;
  foto_url?: string | null;
  /** "Nissan · NP300 · serie" */
  detalle?: string;
  /** Requerimientos que aplican hoy, uno por periodo. */
  total: number;
  aceptados: number;
  /** Tiene requerimientos, pero su periodo aún no empieza. */
  porTranscurrir: boolean;
  /** Lo que falta, lo más grave primero. */
  faltan: { estatus: EstatusRequerimiento; n: number }[];
}

const GRAVEDAD: EstatusRequerimiento[] = ["Rechazado", "Vencido", "Por subir", "Por revisar"];

export function filasActivos(c: Contrato, filas: CumplimientoFila[]): FilaActivo[] {
  const porActivo = new Map<Id, EstatusRequerimiento[]>();
  const futuros = new Set<Id>();
  for (const f of filas) {
    const id = f.sujeto.equipo?.id;
    const estatus = ESTATUS_DE[f.estado];
    if (f.sujeto.tipo !== "Equipo" || !id) continue;
    if (f.estado === "Por transcurrir") futuros.add(id);
    if (!estatus) continue;
    porActivo.set(id, [...(porActivo.get(id) ?? []), estatus]);
  }
  const fila = (id: Id, nombre: string, tipo: TipoContrato, ligados: number): FilaActivo => {
    const estatus = porActivo.get(id) ?? [];
    const cuantos = (x: EstatusRequerimiento) => estatus.filter((y) => y === x).length;
    return {
      id, nombre, tipo, ligados, real: false, clase: tipo.clase,
      total: estatus.length,
      porTranscurrir: futuros.has(id),
      aceptados: cuantos("Aceptado"),
      faltan: GRAVEDAD.map((x) => ({ estatus: x, n: cuantos(x) })).filter((x) => x.n > 0),
    };
  };
  return tiposDelContrato(c).flatMap((t) => {
    const suyos = ligadosDe(c, t.id);
    if (!suyos.length) return [fila(t.id, t.nombre, t, 0)];
    return suyos.map((x) => ({
      ...fila(x.activo.id, x.activo.nombre, t, suyos.length),
      real: true, foto_url: x.foto_url, detalle: [x.marca, x.modelo, x.serie].filter(Boolean).join(" · "),
    }));
  });
}

/** Tipos que pide el contrato. El mismo tipo en dos renglones es uno solo con la cantidad sumada. */
export function tiposDelContrato(c: Contrato): TipoContrato[] {
  const out = new Map<Id, TipoContrato>();
  for (const e of c.equipos) {
    const id = e.equipo.id || e.equipo.nombre;
    const cantidad = (out.get(id)?.cantidad ?? 0) + (e.cantidad || 0);
    out.set(id, { id, nombre: e.equipo.nombre, clase: e.clase || "Equipo", cantidad });
  }
  return [...out.values()];
}

export const ligadosDe = (c: Contrato, tipoId: Id) => (c.activos ?? []).filter((x) => x.equipo.id === tipoId);

/** "2 de 3 · 1 rechazado"; con todo aceptado, "3 de 3". */
export function textoAvance(f: FilaActivo): string {
  const peor = f.faltan[0];
  const base = `${f.aceptados} de ${f.total}`;
  if (!peor) return base;
  const nombre = peor.estatus.toLowerCase();
  return `${base} · ${peor.n} ${peor.n > 1 && !nombre.startsWith("por ") ? `${nombre}s` : nombre}`;
}

/** El color del pendiente más grave, igual que en Requerimientos. */
export const tonoAvance = (f: FilaActivo): Tono => (f.faltan[0] ? TONO_ESTATUS[f.faltan[0].estatus] : "success");
