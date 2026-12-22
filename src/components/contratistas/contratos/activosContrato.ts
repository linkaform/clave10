// Activos del contrato (junta 12-18, punto 8): los renglones de `contrato.equipos` con el
// avance de sus requerimientos según el motor (ME-15). El contrato guarda el tipo de activo
// y la cantidad, no los activos concretos.
import type { Tono } from "@/components/contratistas/ui";
import type { ClaseEquipo, Contrato, CumplimientoFila, Id } from "@/types/contratistas";
import { ESTATUS_DE, TONO_ESTATUS, type EstatusRequerimiento } from "./contratoRequerimientos";

export const CLASES_ACTIVO: ClaseEquipo[] = ["Vehículo", "Equipo", "Herramienta"];

export interface FilaActivo {
  id: Id;
  nombre: string;
  clase: ClaseEquipo;
  cantidad: number;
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
  // Contratos con el mismo activo en dos renglones: uno solo con la cantidad sumada, porque
  // el motor calcula los requerimientos por activo.
  const equipos = new Map<Id, Contrato["equipos"][number]>();
  for (const e of c.equipos) {
    const llave = e.equipo.id || e.equipo.nombre;
    const previo = equipos.get(llave);
    equipos.set(llave, previo ? { ...previo, cantidad: (previo.cantidad || 0) + (e.cantidad || 0) } : e);
  }
  return [...equipos.values()].map((e) => {
    const estatus = porActivo.get(e.equipo.id) ?? [];
    const cuantos = (x: EstatusRequerimiento) => estatus.filter((y) => y === x).length;
    return {
      id: e.equipo.id || e.equipo.nombre,
      nombre: e.equipo.nombre,
      clase: e.clase || "Equipo",
      cantidad: e.cantidad || 0,
      total: estatus.length,
      porTranscurrir: futuros.has(e.equipo.id),
      aceptados: cuantos("Aceptado"),
      faltan: GRAVEDAD.map((x) => ({ estatus: x, n: cuantos(x) })).filter((x) => x.n > 0),
    };
  });
}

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
