// Colores, celdas y filas que comparten las gráficas y tablas del reporte de incidencias
import type { HRow, MatrixCard, Serie, Tip, TipLine } from "../../components/shared/graficas/tipos";
import type { Cell } from "../../components/shared/tabla/tipos";
import { money, n, plural } from "../../components/shared/formato";
import { Corte, Incidencia, SIN_GRAV, estatus } from "./core";

export const C = { BLUE: "#2F80ED", NAVY: "#192A4E", RED: "#DC2626", GREEN: "#16A34A", AMBAR: "#F59E0B", GRIS: "#F1F5F9" };
export const TX = { red: "#B91C1C", green: "#15803D" };
export type Pildora = { bg: string; fg: string; dot: string; bar: string };

// Gravedad (bar: color en las gráficas)
export const GC: Record<string, Pildora> = {
  Leve: { bg: "#F1F5F9", fg: "#475569", dot: "#94A3B8", bar: "#CBD5E1" },
  Media: { bg: "#DBEAFE", fg: "#1E6FDB", dot: "#2F80ED", bar: "#93C5FD" },
  Moderada: { bg: "rgba(245,158,11,.14)", fg: "#B45309", dot: "#F59E0B", bar: "#F59E0B" },
  Alta: { bg: "#FEE2E2", fg: "#B91C1C", dot: "#DC2626", bar: "#F87171" },
  Crítica: { bg: "#FEE2E2", fg: "#B91C1C", dot: "#DC2626", bar: "#DC2626" },
  [SIN_GRAV]: { bg: "#F8FAFC", fg: "#64748B", dot: "#CBD5E1", bar: "#E2E8F0" },
};
export const EC: Record<"abi" | "cer", Pildora & { t: string; tt: string }> = {
  abi: { bg: "#FEE2E2", fg: "#B91C1C", dot: "#DC2626", bar: "#DC2626", t: "Abierta", tt: "Abiertas" },
  cer: { bg: "#DCFCE7", fg: "#15803D", dot: "#16A34A", bar: "#16A34A", t: "Cerrada", tt: "Cerradas" },
};
// Rol en la incidencia
export const RC: Record<string, Pildora> = {
  Responsable: { bg: "#FEE2E2", fg: "#B91C1C", dot: "#DC2626", bar: "#DC2626" },
  Afectado: { bg: "rgba(245,158,11,.14)", fg: "#B45309", dot: "#F59E0B", bar: "#F59E0B" },
  Testigo: { bg: "#DBEAFE", fg: "#1E6FDB", dot: "#2F80ED", bar: "#93C5FD" },
  Sospechoso: { bg: "#EDE9FE", fg: "#6D28D9", dot: "#8B5CF6", bar: "#8B5CF6" },
  Agresor: { bg: "#FDE8E8", fg: "#7F1D1D", dot: "#7F1D1D", bar: "#7F1D1D" },
  Otro: { bg: "#F1F5F9", fg: "#475569", dot: "#94A3B8", bar: "#CBD5E1" },
};
export const rolC = (rol: string) => RC[rol] ?? RC.Otro;

export const SERIES: Serie[] = [{ k: "abi", t: "Abiertas", col: C.RED }, { k: "cer", t: "Cerradas", col: C.GREEN }];
export const serie = (k: string, t: string, col = C.BLUE): Serie[] => [{ k, t, col }];
// Una serie por gravedad; la clave es la gravedad para que los filtros rápidos la oculten
export const serGrav = (gravs: string[]): Serie[] => gravs.map(g => ({ k: g, t: g, col: GC[g].bar }));

// ───── celdas ─────
export const cell = (t: string, o: Omit<Cell, "t"> = {}): Cell => ({ t, ...o });
export const num = (v: number, o: Omit<Cell, "t" | "v"> = {}) => cell(n(v), { ...o, v });
export const rojo = (v: number) => num(v, v ? { col: TX.red, fw: 700 } : {});
export const mon = (v: number, o: Omit<Cell, "t" | "v"> = {}) => cell(money(v), { ...o, v });
export const monoNada = (v: number) => (v ? mon(v) : cell(NADA, { v: 0 }));
export const B = { fw: 700 };
export const NADA = "---";
const pill = (t: string, e: Pildora) => cell(t, { col: e.fg, fw: 600, pill: { bg: e.bg, dot: e.dot } });
export const estPill = (r: Incidencia, c: Corte) => { const e = EC[estatus(r, c)]; return pill(e.t, e); };
export const gravPill = (g: string) => pill(g, GC[g] ?? GC[SIN_GRAV]);

// ───── gráficas ─────
export const incidencias = (k: number) => plural(k, "incidencia", "incidencias");
export const tipL = (t: string, col?: string): TipLine => ({ t, col });

// Fila de barras partida por gravedad
export const tipGrav = (gravs: string[], h: string, v: Incidencia[], s?: string): Tip => ({
  h, s, tt: incidencias(v.length),
  l: gravs.map(g => [g, v.filter(r => r.grav === g).length] as const).filter(([, k]) => k).map(([g, k]) => tipL(`${g}: ${n(k)}`, GC[g].bar)),
});
export const filaGrav = (gravs: string[], l: string, v: Incidencia[], sel?: string, sub?: string): HRow => ({
  l, sub, vals: gravs.map(g => v.filter(r => r.grav === g).length), tip: tipGrav(gravs, l, v, sub), sel: v.length ? sel : undefined,
});
// Fila de abiertas y cerradas
export const filaEst = (c: Corte, l: string, v: Incidencia[], sel?: string, sub?: string): HRow => {
  const cer = v.filter(c.cerro).length, abi = v.length - cer;
  const tip: Tip = { h: l, s: sub, tt: incidencias(v.length), l: [...(abi ? [tipL(`Abiertas: ${n(abi)}`, C.RED)] : []), ...(cer ? [tipL(`Cerradas: ${n(cer)}`, C.GREEN)] : [])] };
  return { l, sub, vals: [abi, cer], tip, sel: v.length ? sel : undefined };
};

const FEMENINO = /^(personas|áreas|categorías|ubicaciones|empresas)/;
export const nota10 = (total: number, quien: string) => {
  if (!total) return "";
  const k = Math.min(10, total);
  return `Mostrando ${k} de ${total} ${quien}${total > k ? ` · en Tablas están ${FEMENINO.test(quien) ? "todas" : "todos"}` : ""}`;
};

// Tonos de azul según la cantidad, en cuatro rangos iguales
const TONOS = ["#DBEAFE", "#93C5FD", "#3B82F6", "#1D4ED8"];
export const escala = (max: number) => {
  const q = Math.max(1, Math.ceil(max / 4));
  const rangos = TONOS.map((col, i) => ({ col, x: i * q + 1, y: Math.min(max, (i + 1) * q) })).filter(r => r.x <= r.y);
  const legend: MatrixCard["legend"] = [{ t: "Sin incidencias", col: C.GRIS }, ...rangos.map(r => ({ col: r.col, t: `${r.x === r.y ? r.x : `${r.x}–${r.y}`} ${r.y === 1 ? "incidencia" : "incidencias"}` }))];
  const nivel = (k: number) => Math.min(3, Math.floor((k - 1) / q));
  const tono = (k: number) => (k ? TONOS[nivel(k)] : C.GRIS);
  // Celda con su número; en 0 va vacía
  const celda = (k: number) => ({ bg: tono(k), ...(k ? { v: k, fg: nivel(k) >= 2 ? "#FFFFFF" : "#1D4ED8" } : {}) });
  return { tono, celda, legend };
};
