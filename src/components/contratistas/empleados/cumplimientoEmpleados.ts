// MX-04 · Cumplimiento de empleados (sin React): filas = empleados activos, columnas =
// requerimientos de ámbito Persona que el motor de ME-15 generó para ellos, celda = sus filas
// de cumplimiento del ejercicio (una por cliente y periodo) resumidas con el peor estado.
// Spec: clave10-sdk/specs/contratos/contratos-001 (Cumplimiento de requerimientos). Ficha:
// lkf-claude, contratistas_mx04_cumplimiento_empleados.md; diseño vivo: Claude Design.
//
// Sin fila del motor = No aplica: el requerimiento no le toca por sus perfiles ni por sus
// contratos. Así el % sale con la misma regla que `cumplimiento_pct` de la lista.
import { ESTADOS, agruparPeriodos } from "@/lib/contratistas/matriz";
import type { EstadoCelda, MatrizCelda } from "@/types/contratistas/matriz";
import type { CumplimientoFila, Documento, Requerimiento } from "@/types/contratistas";
import { textoVigencia } from "@/components/contratistas/requerimientos/requerimientos";
import { estadoCelda } from "@/components/contratistas/relaciones/matrizContratistas";

/** Chips en el orden del diseño: Aceptados, Por revisar, Por subir, Rechazados, Vencidos, No entregados, No aplica. */
export const ESTADOS_EMPLEADOS: EstadoCelda[] = ["ok", "rev", "pend", "rech", "venc", "falta", "na"];

/** Lo que se le puede pedir al empleado: todo lo que aplica y no está aceptado. */
export const PENDIENTES: ReadonlySet<EstadoCelda> = new Set(["rev", "pend", "rech", "venc", "falta", "par"]);

const ultimaVersion = (d: Documento) => d.versiones[d.versiones.length - 1];

/** Fecha de la última versión (la del alta si no hay versiones). */
export const fechaCarga = (d: Documento) => ultimaVersion(d)?.fecha ?? "";

const clave = (empleadoId: string, requerimientoId: string) => `${empleadoId}|${requerimientoId}`;

/**
 * empleado|requerimiento → filas del motor, por periodo. Solo cuenta las de `empleados`:
 * list_cumplimiento también trae las de los empleados de mis contratistas.
 */
export function indiceCumplimiento(filas: CumplimientoFila[], empleados: Set<string>) {
  const m = new Map<string, CumplimientoFila[]>();
  /** Requerimientos con al menos una fila, en el orden en que llegan (el back ordena por requerimiento). */
  const requerimientos = new Map<string, string>();
  filas.forEach((x) => {
    const e = x.sujeto.empleado?.id;
    if (x.sujeto.tipo !== "Persona" || !e || !empleados.has(e)) return;
    const k = clave(e, x.requerimiento.id);
    m.set(k, [...(m.get(k) ?? []), x]);
    if (!requerimientos.has(x.requerimiento.id)) requerimientos.set(x.requerimiento.id, x.requerimiento.nombre);
  });
  m.forEach((l) => l.sort((a, b) => a.periodo.inicio.localeCompare(b.periodo.inicio)));
  return {
    filas: (empleadoId: string, requerimientoId: string) => m.get(clave(empleadoId, requerimientoId)) ?? [],
    requerimientos,
  };
}

export function celdaEmpleado(filas: CumplimientoFila[], requerimiento: string, hoy: string): MatrizCelda {
  if (!filas.length) return { estado: "na", estados: ["na"], titulo: `${requerimiento}: No aplica` };
  const c = agruparPeriodos(filas.map((f) => estadoCelda(f, hoy)));
  return { ...c, titulo: `${requerimiento}: ${c.contador ? `${c.contador} sin cumplir` : ESTADOS[c.estado].etiqueta}` };
}

/** Documento más reciente que cubre la celda (la última fila con documento). */
export const documentoDe = (filas: CumplimientoFila[]) => [...filas].reverse().find((f) => f.documento)?.documento ?? null;

/** Fecha límite más próxima de lo que falta entregar ("Por subir" o "No entregado"). */
export const limiteDe = (filas: CumplimientoFila[]) =>
  filas.find((f) => (f.estado === "Por subir" || f.estado === "En plazo") && f.periodo.vence)?.periodo.vence;

/** Clientes distintos que exigen el requerimiento al empleado. */
export const clientesDe = (filas: CumplimientoFila[]) => new Set(filas.map((f) => f.relacion)).size;

/** "Sin vencimiento", "Anual", "Vigencia de 6 meses"… */
export const vigenciaRequerimiento = (r: Requerimiento) => {
  const t = textoVigencia(r);
  return t === "Única" ? "Sin vencimiento" : t;
};

/** Tooltip del encabezado de columna: tipo, vigencia y descripción. */
export const tituloColumna = (r: Requerimiento) =>
  `${r.nombre} · ${r.tipo} · ${vigenciaRequerimiento(r)}${r.descripcion ? `\n${r.descripcion}` : ""}`;

/** Motivo del rechazo: el de la última versión, el de algún cliente o el último comentario. */
export function motivoRechazo(d: Documento): string | undefined {
  return (
    ultimaVersion(d)?.motivo_rechazo ||
    d.aprobaciones.find((a) => a.decision === "Rechazado" && a.motivo)?.motivo ||
    d.comentarios[d.comentarios.length - 1]?.texto ||
    undefined
  );
}

export const subidoPor = (d: Documento) => ultimaVersion(d)?.subido_por || undefined;

export const vencido = (d: Documento, hoy: string) => !!d.vigencia_fin && d.vigencia_fin.slice(0, 10) < hoy;

/** "Se notificó a Ana López · 3 documentos pendientes" */
export const textoNotificado = (nombre: string, pendientes: number) =>
  `Se notificó a ${nombre} · ${pendientes} ${pendientes === 1 ? "documento pendiente" : "documentos pendientes"}`;
