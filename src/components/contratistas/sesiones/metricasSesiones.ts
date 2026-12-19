// CF-03 · Vista Gráficas de Configuraciones › Sesiones (sin React): métricas del periodo a
// partir de list_sesiones (participantes con su asistencia por día, calificación y resultado).
// Diseño: Inicio.dc.html, ssnIsGraf (sgKpis, sgCmp, sgHeat, sgRank, sgTipos, sgInst).
//
// Cuenta cada sesión por su fecha de inicio (las repeticiones de una recurrente no se
// separan). Lo que necesita datos que el back no da (vigencias de acreditación, perfiles,
// contratos, tendencia por intento de examen) no se calcula aquí.
import type { Sesion, TipoSesion } from "@/types/contratistas";
import { TIPOS_SESION } from "./sesiones";

export type ModoPeriodo = "mes" | "anio";

/** [desde, hasta] (aaaa-mm-dd) del mes o año que contiene `ref`, desplazado `n` periodos. */
export function periodo(modo: ModoPeriodo, ref: string, n = 0): [string, string] {
  const y = Number(ref.slice(0, 4));
  const m = Number(ref.slice(5, 7)) - 1;
  if (modo === "anio") return [`${y + n}-01-01`, `${y + n}-12-31`];
  const d = new Date(y, m + n, 1);
  const fin = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  return [iso(d), iso(fin)];
}

export const enPeriodo = (s: Sesion, [a, b]: [string, string]) => s.fecha_inicio >= a && s.fecha_inicio <= b;

const asistio = (p: Sesion["participantes"][number]) => Object.values(p.asistencia ?? {}).includes("Asistió");
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export interface Metricas {
  realizadas: number;
  programadas: number;
  canceladas: number;
  /** Inscripciones en sesiones realizadas. */
  inscripciones: number;
  personas: number;
  asistieron: number;
  acreditaron: number;
  examenes: number;
  aprobados: number;
  promedio: number | null;
}

export function metricas(sesiones: Sesion[]): Metricas {
  const fin = sesiones.filter((s) => s.estatus === "Finalizada");
  const ins = fin.flatMap((s) => s.participantes);
  const califs = ins.map((p) => p.calificacion).filter((c): c is number => c != null);
  return {
    realizadas: fin.length,
    programadas: sesiones.filter((s) => s.estatus === "Programada" || s.estatus === "En curso").length,
    canceladas: sesiones.filter((s) => s.estatus === "Cancelada").length,
    inscripciones: ins.length,
    personas: new Set(ins.map((p) => p.empleado.id)).size,
    asistieron: ins.filter(asistio).length,
    acreditaron: ins.filter((p) => p.resultado === "Aprobado").length,
    examenes: califs.length,
    aprobados: ins.filter((p) => p.calificacion != null && p.resultado === "Aprobado").length,
    promedio: califs.length ? Math.round(califs.reduce((a, b) => a + b, 0) / califs.length) : null,
  };
}

/** Cumplimiento por inscripción, con el criterio de Sesiones del empleado. */
export const CUMPLIMIENTO_SESION = ["Completa", "No aprobada", "No tomada", "Programada"] as const;
export function cumplimiento(sesiones: Sesion[]): Record<(typeof CUMPLIMIENTO_SESION)[number], number> {
  const r = { Completa: 0, "No aprobada": 0, "No tomada": 0, Programada: 0 };
  for (const s of sesiones) {
    if (s.estatus === "Cancelada") continue;
    for (const p of s.participantes) {
      if (s.estatus !== "Finalizada") r.Programada++;
      else if (!asistio(p)) r["No tomada"]++;
      else if (p.resultado === "No aprobado") r["No aprobada"]++;
      else r.Completa++;
    }
  }
  return r;
}

/** Mapa de calor: lunes a sábado × franja de la hora de inicio, % de inscritos que asistieron. */
export const FRANJAS: [number, number, string][] = [[6, 9, "06–09"], [9, 12, "09–12"], [12, 15, "12–15"], [15, 18, "15–18"], [18, 22, "18–22"]];
export const DIAS_CALOR = [1, 2, 3, 4, 5, 6];
export const NOMBRE_DIA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export function mapaCalor(sesiones: Sesion[]) {
  const celdas = DIAS_CALOR.map(() => FRANJAS.map(() => ({ ins: 0, asis: 0 })));
  for (const s of sesiones) {
    if (s.estatus !== "Finalizada" || !s.hora_inicio) continue;
    const dia = new Date(`${s.fecha_inicio}T00:00:00`).getDay();
    const h = Number(s.hora_inicio.slice(0, 2));
    const i = DIAS_CALOR.indexOf(dia);
    const j = FRANJAS.findIndex(([a, b]) => h >= a && h < b);
    if (i < 0 || j < 0) continue;
    celdas[i][j].ins += s.participantes.length;
    celdas[i][j].asis += s.participantes.filter(asistio).length;
  }
  return celdas.map((fila) => fila.map((c) => (c.ins ? pct(c.asis, c.ins) : null)));
}

/** Sesiones realizadas con inscritos, por % de asistencia. */
export const ranking = (sesiones: Sesion[]) =>
  sesiones
    .filter((s) => s.estatus === "Finalizada" && s.participantes.length)
    .map((s) => ({ s, asis: s.participantes.filter(asistio).length, ins: s.participantes.length, p: pct(s.participantes.filter(asistio).length, s.participantes.length) }))
    .sort((a, b) => b.p - a.p || b.ins - a.ins);

/** Por tipo: sesiones creadas y cuántas tienen inscritos (sin canceladas). */
export const porTipo = (sesiones: Sesion[]): { tipo: TipoSesion; total: number; conInscritos: number }[] =>
  TIPOS_SESION.map((tipo) => {
    const xs = sesiones.filter((s) => s.tipo === tipo && s.estatus !== "Cancelada");
    return { tipo, total: xs.length, conInscritos: xs.filter((s) => s.participantes.length).length };
  });

/** Responsables de sesión: sesiones realizadas, % de asistencia y calificación promedio. */
export function responsables(sesiones: Sesion[]) {
  const m = new Map<string, Sesion[]>();
  for (const s of sesiones) if (s.estatus === "Finalizada" && s.instructor) m.set(s.instructor, [...(m.get(s.instructor) ?? []), s]);
  return [...m.entries()]
    .map(([nombre, xs]) => {
      const r = metricas(xs);
      return { nombre, tipos: [...new Set(xs.map((s) => s.tipo))].join(", "), sesiones: xs.length, asistencia: pct(r.asistieron, r.inscripciones), promedio: r.promedio };
    })
    .sort((a, b) => b.sesiones - a.sesiones || a.nombre.localeCompare(b.nombre, "es"));
}
