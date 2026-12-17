// Periodos de los reportes que piden todo el historial y lo cortan en el front (día, semana, mes,
// año o histórico), con el periodo anterior para comparar y los tramos de las gráficas por tiempo.
// Es la misma lógica de reporte_fallas/lib/core.ts, aquí para que otros reportes no la copien.
import { DIA, HORA, MES, MESL, addDias, grupo, hh, lunes, sod } from "../formato";
import { DIAS } from "./period";

// ───── formato ─────
const p2 = (x: number) => String(x).padStart(2, "0");
export const ymd = (t: number) => { const d = new Date(t); return `${String(d.getFullYear()).slice(2)}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const ymdh = (t: number) => { const d = new Date(t); return `${ymd(t)} · ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
// "YYYY-MM-DD HH:mm" del back → milisegundos (hora local)
export const fechaMs = (s: string | null) => (s ? new Date(`${s.slice(0, 16).replace(" ", "T")}:00`).getTime() : null);

// Como `grupo`, pero deja fuera los registros que no traen el dato
export const grupoS = <T,>(l: T[], f: (x: T) => string | undefined) => grupo(l.filter(f), r => f(r) as string);

// ───── periodos ─────
export type Vista = "dia" | "semana" | "mes" | "anio" | "historico";
export const VISTAS: { value: Vista; label: string }[] = [
  { value: "dia", label: "Día" }, { value: "semana", label: "Semana" }, { value: "mes", label: "Mes" },
  { value: "anio", label: "Año" }, { value: "historico", label: "Histórico" },
];
export const PREV_TXT: Record<Vista, string> = { dia: "día anterior", semana: "semana anterior", mes: "mes anterior", anio: "año anterior", historico: "" };

// end = hasta dónde se cuenta: el fin del periodo o, si todavía no termina, este momento
export type Periodo = { v: Vista; ini: number; fin: number; end: number; label: string; ahora: number; d0: number };

// ahora = momento del corte; d0 = inicio del historial
export const periodo = (v: Vista, ref: number, ahora: number, d0: number): Periodo => {
  const d = new Date(ref), y = d.getFullYear(), m = d.getMonth();
  let ini: number, fin: number, label: string;
  if (v === "dia") {
    ini = sod(ref); fin = addDias(ini, 1);
    label = `${DIA[d.getDay()]} ${d.getDate()} ${MES[m]} ${y}`;
  } else if (v === "semana") {
    ini = lunes(ref); fin = addDias(ini, 7);
    const a = new Date(ini), b = new Date(addDias(ini, 6));
    label = `${a.getDate()} ${MES[a.getMonth()]} – ${b.getDate()} ${MES[b.getMonth()]} ${b.getFullYear()}`;
  } else if (v === "mes") {
    ini = new Date(y, m, 1).getTime(); fin = new Date(y, m + 1, 1).getTime();
    label = `${MESL[m]} ${y}`;
  } else if (v === "anio") {
    ini = new Date(y, 0, 1).getTime(); fin = new Date(y + 1, 0, 1).getTime();
    label = String(y);
  } else { ini = d0; fin = addDias(sod(ahora), 1); label = "Histórico"; }
  return { v, ini, fin, end: Math.min(fin, ahora), label, ahora, d0 };
};

export const paso = (v: Vista, ref: number, k: number) => {
  if (v === "dia") return addDias(ref, k);
  if (v === "semana") return addDias(ref, 7 * k);
  const d = new Date(ref);
  if (v === "anio") return new Date(d.getFullYear() + k, 0, 1, 12).getTime();
  return new Date(d.getFullYear(), d.getMonth() + k, Math.min(d.getDate(), 28), 12).getTime();
};

// Periodo anterior, si el historial llega hasta ahí
export const anterior = (p: Periodo) => {
  if (p.v === "historico") return null;
  const a = periodo(p.v, paso(p.v, p.ini, -1), p.ahora, p.d0);
  return a.fin > p.d0 ? a : null;
};

// Tramos del periodo para las gráficas por tiempo. x = etiqueta, wk = letra del día, h = nombre completo
export type Tramo = { a: number; b: number; x: string; wk?: string; h: string };
export const tramos = (p: Periodo): { L: Tramo[]; u: "hora" | "día" | "mes" | "año" } => {
  const L: Tramo[] = [];
  if (p.v === "dia") {
    for (let h = 0; h < 24; h++) L.push({ a: p.ini + h * HORA, b: p.ini + (h + 1) * HORA, x: h % 2 ? "" : hh(h), h: `${hh(h)} – ${hh((h + 1) % 24)}` });
    return { L, u: "hora" };
  }
  if (p.v === "semana" || p.v === "mes") {
    for (let t = p.ini; t < p.fin; t = addDias(t, 1)) {
      const d = new Date(t), w = DIA[d.getDay()].toUpperCase();
      L.push({ a: t, b: addDias(t, 1), wk: p.v === "mes" ? w[0] : w, x: String(d.getDate()), h: `${DIAS[d.getDay()]} ${d.getDate()} de ${MESL[d.getMonth()].toLowerCase()}` });
    }
    return { L, u: "día" };
  }
  const end = Math.min(p.fin, addDias(sod(p.ahora), 1)), y0 = new Date(p.ini).getFullYear(), y1 = new Date(end - 1).getFullYear();
  if (p.v === "historico" && y1 - y0 >= 2) {
    for (let y = y0; y <= y1; y++) L.push({ a: Math.max(p.ini, new Date(y, 0, 1).getTime()), b: Math.min(end, new Date(y + 1, 0, 1).getTime()), x: String(y), h: String(y) });
    return { L, u: "año" };
  }
  for (let t = p.ini; t < end;) {
    const d = new Date(t), b = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
    L.push({ a: t, b, x: MES[d.getMonth()].toUpperCase(), h: `${MESL[d.getMonth()]} ${d.getFullYear()}` });
    t = b;
  }
  return { L, u: "mes" };
};
