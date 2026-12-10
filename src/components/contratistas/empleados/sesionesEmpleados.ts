// MX-04 · Lógica de la matriz empleado × sesión (Mi empresa › Cumplimiento › Sesiones).
// Sin React: estado de cada celda a partir de los participantes y su asistencia (CF-04),
// y los textos del popover de la sesión. La asistencia solo guarda Asistió / Faltó, así
// que no hay "Retardo" (el diseño lo trae; queda para cuando exista en el back).
import { fmtFechaCorta } from "@/components/contratistas/documento/formato";
import type { EstadoCelda, MatrizCelda } from "@/components/contratistas/matriz";
import type { EmpleadoContratista, RecursoContrato, Sesion } from "@/types/contratistas";
import { horario } from "@/components/contratistas/sesiones/sesiones";

/** Chips de la matriz de sesiones, en el orden del diseño (sin Retardo). */
export const ESTADOS_SESIONES: EstadoCelda[] = ["asis", "aus", "prog", "na"];

/** Sesiones del ejercicio que entran como columna: las canceladas no, por fecha de inicio. */
export const sesionesDelAnio = (sesiones: Sesion[], anio: number) =>
  sesiones
    .filter((s) => s.estatus !== "Cancelada" && s.fecha_inicio.slice(0, 4) <= String(anio)
      && (s.recurrencia?.repetir_hasta ?? s.fecha_fin ?? s.fecha_inicio).slice(0, 4) >= String(anio))
    .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio) || a.nombre.localeCompare(b.nombre, "es"));

export const participanteDe = (s: Sesion, empleadoId: string) => s.participantes.find((p) => p.empleado.id === empleadoId);

/** Días marcados de un participante, en orden. */
export const marcasDe = (s: Sesion, empleadoId: string) =>
  Object.entries(participanteDe(s, empleadoId)?.asistencia ?? {}).sort(([a], [b]) => a.localeCompare(b));

/**
 * Estado de un empleado en una sesión:
 * - No inscrito → No aplica.
 * - Algún día con falta → Falta; si no, algún día con asistencia → Asistencia.
 * - Sin marcas: Programado mientras la sesión no termina; Falta si ya terminó.
 */
export function celdaSesion(s: Sesion, empleadoId: string): MatrizCelda {
  if (!participanteDe(s, empleadoId)) return { estado: "na", titulo: `${s.nombre}: No aplica` };
  const marcas = marcasDe(s, empleadoId).map(([, m]) => m);
  const asistio = marcas.filter((m) => m === "Asistió").length;
  const dias = marcas.length > 1 ? ` · asistió ${asistio} de ${marcas.length} días` : "";
  if (marcas.some((m) => m === "Faltó")) return { estado: "aus", titulo: `${s.nombre}: Falta${dias}` };
  if (asistio) return { estado: "asis", titulo: `${s.nombre}: Asistencia${dias}` };
  if (s.estatus === "Finalizada") return { estado: "aus", titulo: `${s.nombre}: Falta · sin asistencia registrada` };
  return { estado: "prog", titulo: `${s.nombre}: Programado` };
}

/** "26-01-05 · 08:00 – 10:00" (o con rango de fechas si dura varios días). */
export const fechaHoraSesion = (s: Sesion) => {
  const fin = s.recurrencia?.repetir_hasta ?? s.fecha_fin;
  const fechas = fin && fin !== s.fecha_inicio ? `${fmtFechaCorta(s.fecha_inicio)} al ${fmtFechaCorta(fin)}` : fmtFechaCorta(s.fecha_inicio);
  return `${fechas} · ${horario(s)}`;
};

/** Encabezado de columna: tipo y fecha. */
export const tituloSesion = (s: Sesion) => `${s.nombre}\n${s.tipo} · ${fechaHoraSesion(s)}`;

/**
 * "Requerido por": perfiles que exigen algún requerimiento que la sesión otorga o
 * evalúa, con cuántos de mis empleados lo tienen asignado.
 */
export function requeridoPor(s: Sesion, perfiles: RecursoContrato[], empleados: EmpleadoContratista[]): string | null {
  const reqs = new Set([...s.otorgados, ...s.examenes].map((r) => r.id));
  const textos = perfiles
    .filter((p) => p.requerimientos.some((r) => reqs.has(r.id)))
    .map((p) => {
      const n = empleados.filter((e) => e.perfiles.some((x) => x.id === p.id)).length;
      return `Perfil: ${p.nombre} · ${n} ${n === 1 ? "empleado asignado" : "empleados asignados"}`;
    });
  return textos.length ? textos.join("\n") : null;
}

/** Sesiones con falta del empleado (lo que se le notifica). */
export const faltasDe = (sesiones: Sesion[], empleadoId: string) =>
  sesiones.filter((s) => celdaSesion(s, empleadoId).estado === "aus").length;

export const textoNotificadoSesiones = (nombre: string, n: number) =>
  `Se notificó a ${nombre} · ${n} ${n === 1 ? "sesión con falta" : "sesiones con falta"}`;
