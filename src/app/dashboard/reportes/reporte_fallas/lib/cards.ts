// Colores, celdas y filas que comparten las gráficas y tablas del reporte de fallas
import type { HRow, MatrixCard, Serie, Tip, TipLine } from "../../components/shared/graficas/tipos";
import type { Cell } from "../../components/shared/tabla/tipos";
import { money, n, pct, plural, suma } from "../../components/shared/formato";
import { Corte, Falla, Inspeccion, estatus } from "./core";

export const C = { BLUE: "#2F80ED", NAVY: "#192A4E", RED: "#DC2626", GREEN: "#16A34A", AMBAR: "#F59E0B", GRIS: "#F1F5F9" };
export const TX = { red: "#B91C1C", green: "#15803D" };
export type Pildora = { bg: string; fg: string; dot: string };
export const EC: Record<"abi" | "cer", Pildora & { t: string; tt: string }> = {
  abi: { bg: "#FEE2E2", fg: "#B91C1C", dot: "#DC2626", t: "Abierta", tt: "Abiertas" },
  cer: { bg: "#DCFCE7", fg: "#15803D", dot: "#16A34A", t: "Resuelta", tt: "Resueltas" },
};
const AMBAR: Pildora = { fg: "#B45309", bg: "rgba(245,158,11,.14)", dot: "#F59E0B" };
// Semáforo de una calificación (0–100)
export const tonoCal = (v: number): Pildora => (v >= 95 ? EC.cer : v >= 90 ? AMBAR : EC.abi);

export const SERIES: Serie[] = [{ k: "abi", t: "Abiertas", col: C.RED }, { k: "cer", t: "Resueltas", col: C.GREEN }];
export const serie = (k: string, t: string, col = C.BLUE): Serie[] => [{ k, t, col }];

// ───── celdas ─────
export const cell = (t: string, o: Omit<Cell, "t"> = {}): Cell => ({ t, ...o });
export const num = (v: number, o: Omit<Cell, "t" | "v"> = {}) => cell(n(v), { ...o, v });
export const rojo = (v: number) => num(v, v ? { col: TX.red, fw: 700 } : {});
export const B = { fw: 700 };
export const NADA = "---";
const pill = (t: string, e: Pildora, v?: number) => cell(t, { v, col: e.fg, fw: 600, pill: { bg: e.bg, dot: e.dot } });
export const estPill = (r: Falla, c: Corte) => { const e = EC[estatus(r, c)]; return pill(e.t, e); };
export const calPill = (v: number) => pill(pct(v), tonoCal(v), v);

// Costo: "---" cuando ninguna falla lo trae capturado, para no enseñar $0 como si fuera un dato
export const costoTxt = (l: Falla[]) => (l.some(r => r.costo != null) ? money(suma(l, r => r.costo ?? 0)) : NADA);
export const costoCell = (l: Falla[]) => cell(costoTxt(l), { v: l.some(r => r.costo != null) ? suma(l, r => r.costo ?? 0) : undefined });

// ───── gráficas ─────
export const fallas = (k: number) => plural(k, "falla", "fallas");
export const tipL = (t: string, col?: string): TipLine => ({ t, col });

// Fila de abiertas y resueltas
export const filaEst = (c: Corte, l: string, v: Falla[], sel?: string, sub?: string): HRow => {
  const cer = v.filter(c.cerro).length, abi = v.length - cer;
  const tip: Tip = { h: l, s: sub, tt: fallas(v.length), l: [...(abi ? [tipL(`Abiertas: ${n(abi)}`, C.RED)] : []), ...(cer ? [tipL(`Resueltas: ${n(cer)}`, C.GREEN)] : [])] };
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
  const legend: MatrixCard["legend"] = [{ t: "Sin fallas", col: C.GRIS }, ...rangos.map(r => ({ col: r.col, t: `${r.x === r.y ? r.x : `${r.x}–${r.y}`} ${r.y === 1 ? "falla" : "fallas"}` }))];
  const nivel = (k: number) => Math.min(3, Math.floor((k - 1) / q));
  const tono = (k: number) => (k ? TONOS[nivel(k)] : C.GRIS);
  // Celda con su número; en 0 va vacía, como en el reporte de concesionados
  const celda = (k: number) => ({ bg: tono(k), ...(k ? { v: k, fg: nivel(k) >= 2 ? "#FFFFFF" : "#1D4ED8" } : {}) });
  return { tono, celda, legend };
};

// Calificación de varias inspecciones: puntos sin falla entre puntos revisados
export const calDe = (l: Inspeccion[]) => {
  const pts = suma(l, i => i.puntos);
  return pts ? ((pts - suma(l, i => i.fallas)) / pts) * 100 : null;
};
export type AreaInsp = { k: string; area: string; ubicacion: string; v: Inspeccion[]; pts: number; nf: number; idx: number; cal: number };
// Inspecciones por área, de mayor a menor índice de fallas (fallas por cada 100 puntos)
export const porArea = (I: Inspeccion[]): AreaInsp[] => {
  const m = new Map<string, Inspeccion[]>();
  I.forEach(i => { const k = `${i.area}¦${i.ubicacion}`; m.set(k, [...(m.get(k) ?? []), i]); });
  return [...m].map(([k, v]) => {
    const pts = suma(v, i => i.puntos), nf = suma(v, i => i.fallas);
    return { k, area: v[0].area, ubicacion: v[0].ubicacion, v, pts, nf, idx: (nf / pts) * 100, cal: calDe(v) ?? 0 };
  }).sort((a, b) => b.idx - a.idx || a.k.localeCompare(b.k));
};
