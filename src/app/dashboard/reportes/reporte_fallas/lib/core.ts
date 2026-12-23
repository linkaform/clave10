// Núcleo del reporte de fallas: tipos, periodos, filtros y "corte".
// Port de la lógica del diseño "Reporte de fallas.dc.html".
import { DIA, HORA, MES, MESL, addDias, grupo, hh, lunes, sod } from "../../components/shared/formato";
import type { Archivo } from "../../components/shared/drawer/tipos";
import { DIAS } from "../../components/shared/periodo/period";
import { matches } from "../../components/shared/ui";

// Avance capturado en el grupo Seguimiento. La forma no guarda quién lo registró;
// involucrados = texto libre.
export type SeguimientoRaw = { fecha: string | null; accion: string; involucrados: string; evidencia: string[]; documentos: Archivo[] };

// Falla tal como la manda el back (get_reporte_fallas). Los tres últimos no existen hoy en la
// forma de fallas: el back no los manda y el reporte enseña esas partes sin datos.
export type FallaRaw = {
  id: string;
  folio: string;
  fecha: string; // "YYYY-MM-DD HH:mm"
  resuelta: boolean;
  fecha_solucion: string | null;
  fecha_solucion_aproximada: boolean; // sin fecha capturada: último seguimiento o modificación
  tipo: string;
  objeto: string;
  ubicacion: string;
  area: string;
  reporta: string;
  reporta_departamento: string;
  responsable: string;
  responsable_departamento: string;
  comentarios: string;
  evidencia: string[];
  // Faltan si el back de la cuenta todavía no se actualiza
  documentos?: Archivo[];
  seguimientos?: SeguimientoRaw[];
  categoria?: string;
  costo?: number | null;
  empresa?: string;
};

// Inspección de un área. El back manda la lista vacía: los rondines no guardan calificación,
// puntos revisados ni encargado.
export type InspeccionRaw = {
  id: string;
  fecha: string;
  ubicacion: string;
  area: string;
  encargado: string;
  inspector: string;
  puntos: number;
  fallas: number;
  folios: string[]; // fallas que salieron de la inspección
  evidencia?: string[];
};

export type ReporteRaw = { fallas: FallaRaw[]; inspecciones: InspeccionRaw[] };

export type Falla = FallaRaw & { t: number; fin: number | null; hrs: number };
export type Inspeccion = InspeccionRaw & { t: number; cal: number };

export const fecha = (s: string | null) => (s ? new Date(`${s.slice(0, 16).replace(" ", "T")}:00`).getTime() : null);

export const enriquecer = (raw: FallaRaw[]): Falla[] =>
  raw.flatMap(r => {
    const t = fecha(r.fecha);
    if (!t) return [];
    const f = r.resuelta ? fecha(r.fecha_solucion) : null;
    // Resuelta sin ninguna fecha, o con una anterior al reporte: cuenta como resuelta al momento
    const fin = r.resuelta ? Math.max(t, f ?? t) : null;
    return [{
      ...r,
      t, fin,
      hrs: fin ? (fin - t) / HORA : 0,
      tipo: r.tipo || "Sin tipo de falla",
      objeto: r.objeto || "Sin objeto",
      area: r.area || "Sin área",
      ubicacion: r.ubicacion || "Sin ubicación",
      reporta: r.reporta || "Sin nombre",
      responsable: r.responsable || "Sin asignar",
      empresa: r.empresa || SIN_EMPRESA,
    }];
  });

export const SIN_EMPRESA = "Sin empresa registrada";

export const enriquecerInsp = (raw: InspeccionRaw[]): Inspeccion[] =>
  raw.flatMap(i => {
    const t = fecha(i.fecha);
    return t && i.puntos > 0 ? [{ ...i, t, cal: ((i.puntos - i.fallas) / i.puntos) * 100 }] : [];
  });

// ───── formato ─────
const p2 = (x: number) => String(x).padStart(2, "0");
export const ymd = (t: number) => { const d = new Date(t); return `${String(d.getFullYear()).slice(2)}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const ymdh = (t: number) => { const d = new Date(t); return `${ymd(t)} · ${p2(d.getHours())}:${p2(d.getMinutes())}`; };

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

// ───── filtros ─────
export type Tab = "resumen" | "areas" | "objetos" | "inspecciones" | "responsables" | "costo";
export type FKey = "ubicacion" | "tipo" | "categoria" | "objeto" | "area" | "reporta" | "responsable" | "empresa";
export const FKEYS: FKey[] = ["ubicacion", "tipo", "categoria", "objeto", "area", "reporta", "responsable", "empresa"];
export const FDEF: Record<FKey, { t: string; ph: string }> = {
  ubicacion: { t: "Ubicación", ph: "Buscar ubicación" },
  tipo: { t: "Tipo de falla", ph: "Buscar tipo de falla" },
  categoria: { t: "Categoría", ph: "Buscar categoría" },
  objeto: { t: "Objeto", ph: "Buscar objeto" },
  area: { t: "Área", ph: "Buscar área" },
  reporta: { t: "Reportado por", ph: "Buscar persona" },
  responsable: { t: "Responsable", ph: "Buscar responsable" },
  empresa: { t: "Empresa responsable", ph: "Buscar empresa" },
};

export type Filtros = {
  f: Record<FKey, string[]>;
  est: "" | "abi" | "cer";   // Estatus
  costo: "" | "con" | "sin"; // Costo de reparación
  soloPeriodo: boolean;      // Fallas abiertas: solo las reportadas en el periodo
  q: string;
};
export const F0: Filtros = {
  f: { ubicacion: [], tipo: [], categoria: [], objeto: [], area: [], reporta: [], responsable: [], empresa: [] },
  est: "", costo: "", soloPeriodo: false, q: "",
};

// Filtros que tiene cada pestaña; la ubicación solo cuando hay varias
export const filtrosDe = (tab: Tab, multi: boolean) =>
  (tab === "inspecciones" ? (["ubicacion", "area"] as FKey[]) : FKEYS).filter(k => k !== "ubicacion" || multi);

export type Ctx = {
  tab: Tab; fallas: Falla[]; insp: Inspeccion[]; p: Periodo; F: Filtros;
  ubics: string[]; multi: boolean; porEmpresa: boolean;
};

const filtrar = ({ tab, fallas, F, multi }: Ctx, omit?: FKey | "costo") => {
  const usa = filtrosDe(tab, multi).filter(k => k !== omit && F.f[k].length);
  return fallas.filter(r =>
    usa.every(k => F.f[k].includes(r[k] ?? ""))
    && (omit === "costo" || tab === "costo" || !F.costo || (F.costo === "con") === !!r.costo)
    && [r.folio, r.objeto, r.categoria, r.tipo, r.area, r.reporta, r.ubicacion, r.responsable, r.empresa].some(x => matches(x ?? "", F.q)));
};

// ───── corte: qué fallas cuentan en el periodo ─────
export type Corte = {
  p: Periodo; ini: number; fin: number;
  hechos: Falla[];   // todas las que siguen abiertas + las reportadas o resueltas en el periodo
  cerrados: Falla[]; // resueltas en el periodo
  abiertos: Falla[]; // abiertas al final del periodo
  cerro: (r: Falla) => boolean; // ¿ya estaba resuelta al final del periodo?
};

export const corte = (x: Ctx, o: { p?: Periodo; omit?: FKey | "costo"; todas?: boolean } = {}): Corte => {
  const p = o.p ?? x.p, ini = p.ini, fin = p.end, b = filtrar(x, o.omit);
  const cerro = (r: Falla) => r.fin !== null && r.fin < fin;
  // El filtro de abiertas solo quita las abiertas que se reportaron antes del periodo
  const cuenta = (r: Falla) => o.todas || !x.F.soloPeriodo || cerro(r) || r.t >= ini;
  return {
    p, ini, fin, cerro,
    hechos: b.filter(r => r.t < fin && (r.t >= ini || r.fin === null || r.fin >= ini) && cuenta(r)),
    cerrados: b.filter(r => r.fin !== null && r.fin >= ini && r.fin < fin),
    abiertos: b.filter(r => r.t < fin && !cerro(r) && cuenta(r)),
  };
};

export const estatus = (r: Falla, c: Corte) => (c.cerro(r) ? "cer" : "abi");
// Aplica el filtro de estatus
export const conEst = (l: Falla[], c: Corte, est: Filtros["est"]) => (est ? l.filter(r => estatus(r, c) === est) : l);

// ───── inspecciones ─────
export const inspeccionesDe = ({ insp, F, multi }: Ctx, p: Periodo) =>
  insp.filter(i => i.t >= p.ini && i.t < p.end
    && (!multi || !F.f.ubicacion.length || F.f.ubicacion.includes(i.ubicacion))
    && (!F.f.area.length || F.f.area.includes(i.area))
    && [i.area, i.ubicacion, i.inspector, i.encargado].some(v => matches(v, F.q)));
