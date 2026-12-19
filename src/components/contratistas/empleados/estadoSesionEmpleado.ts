// ME-04 · Pestaña Sesiones del detalle del empleado (sin React): qué sesiones tiene y cómo le
// fue en cada una. Diseño: Inicio.dc.html, "Sesiones del empleado" (CLAUDE.md §8) y sesData /
// edTSes. Sale de list_sesiones filtrando por participante en el front.
//
// Lo que el back todavía no da y se deja fuera: "Sin agendar" (sesiones que le tocan por puesto
// o perfil sin fecha), Origen (Cliente / Interna), Retardo y la hora de entrada y salida.
import type { Tono } from "@/components/contratistas/ui";
import type { Sesion } from "@/types/contratistas";
import { marcasDe, participanteDe } from "./sesionesEmpleados";

export type EstatusEnSesion = "Programada" | "En curso" | "Completa" | "No aprobada" | "No tomada" | "Cancelada";

/** Orden del filtro Estatus del diseño (sin "Sin agendar"). */
export const ESTATUS_EN_SESION: EstatusEnSesion[] = ["Programada", "En curso", "Completa", "No aprobada", "No tomada", "Cancelada"];

export const TONO_EN_SESION: Record<EstatusEnSesion, Tono> = {
  Programada: "neutral",
  "En curso": "info",
  Completa: "success",
  "No aprobada": "warning",
  "No tomada": "danger",
  Cancelada: "neutral",
};

/** Sesiones en las que está inscrito, de la más reciente a la más vieja. */
export const sesionesDe = (sesiones: Sesion[], empleadoId: string) =>
  sesiones
    .filter((s) => !!participanteDe(s, empleadoId))
    .sort((a, b) => b.fecha_inicio.localeCompare(a.fecha_inicio) || (b.hora_inicio ?? "").localeCompare(a.hora_inicio ?? ""));

/**
 * Estatus para el empleado (spec §8): Completa = asistió y aprobó el examen si lo hay;
 * No aprobada = asistió pero reprobó; No tomada = faltó (o terminó sin asistencia).
 */
export function estatusEnSesion(s: Sesion, empleadoId: string): EstatusEnSesion {
  if (s.estatus === "Cancelada" || s.estatus === "Programada" || s.estatus === "En curso") return s.estatus;
  const marcas = marcasDe(s, empleadoId).map(([, m]) => m);
  if (!marcas.includes("Asistió")) return "No tomada";
  return participanteDe(s, empleadoId)?.resultado === "No aprobado" ? "No aprobada" : "Completa";
}

/** Asistencia con los términos del cumplimiento de sesiones (Asistencia / Falta; Retardo no existe en el back). */
export function asistenciaEnSesion(s: Sesion, empleadoId: string): { texto: string; detalle?: string; tono?: Tono } {
  const marcas = marcasDe(s, empleadoId).map(([, m]) => m);
  const asistio = marcas.filter((m) => m === "Asistió").length;
  const detalle = marcas.length > 1 ? `Asistió ${asistio} de ${marcas.length} días` : undefined;
  if (marcas.includes("Faltó")) return { texto: "Falta", detalle, tono: "danger" };
  if (asistio) return { texto: "Asistencia", detalle, tono: "success" };
  if (s.estatus === "Finalizada") return { texto: "Falta", detalle: "Sin asistencia registrada", tono: "danger" };
  return { texto: "---" };
}

/** Calificación (la menor de sus exámenes) o "---". */
export const calificacionEnSesion = (s: Sesion, empleadoId: string) => {
  const c = participanteDe(s, empleadoId)?.calificacion;
  return c == null ? "---" : String(c);
};

/** Sesiones a las que se le puede inscribir: Programadas o En curso donde no está y con lugar. */
export const sesionesParaInscribir = (sesiones: Sesion[], empleadoId: string) =>
  sesiones
    .filter((s) => (s.estatus === "Programada" || s.estatus === "En curso") && !participanteDe(s, empleadoId))
    .filter((s) => !s.cupo || (s.inscritos ?? s.participantes.length) < s.cupo)
    .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio) || a.nombre.localeCompare(b.nombre, "es"));
