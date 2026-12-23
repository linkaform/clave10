// Datos y reglas del reporte de accesos: qué es cada acceso, en qué estatus está, cuánto tiempo
// tenía permitido y qué registros pasan los filtros. Lo usan tablero, calendario, tabla, gráficas
// y paneles. Las horas se manejan en minutos desde la medianoche del día de entrada.
import { DIA, MES, MESL, addDias, n, plural, sod } from "../../components/shared/formato";
export { n };
import { DIAS, DIAS_1, DIAS_3, MESES, PeriodView, periodLabel, periodRange, toISO } from "../../components/shared/periodo/period";
import type { EtapaVisita } from "@/hooks/useGetVisitTransportista";
import type { TipLine } from "../../components/shared/graficas/tipos";

export type Tipo = "V" | "C" | "T" | "E";
export type Estatus = "AD" | "OK" | "SS";
export type Por = "G" | Tipo; // pestaña: global o un perfil
export type Vista = "tablero" | "calendario" | "tabla" | "graficas";

// Una fila del back (get_reporte_accesos). Fechas "AAAA-MM-DD HH:MM"
export type AccesoRaw = {
  id: string; folio: string; origen: "acceso" | "transportista"; tipo: Tipo;
  persona: string; perfil: string; empresa: string; departamento: string;
  ubicacion: string; caseta: string; entrada: string; salida: string | null;
  area_visitada: string; persona_visitada: string;
  vehiculo: { tipo: string; placas: string; color: string } | null;
  equipo: { tipo: string; color: string; serie: string } | null;
  gafete: string; pase: string; pase_id: string; vigencia_desde: string | null; vigencia_hasta: string | null;
  programada: boolean | null; operacion: "E" | "R" | null; remolque: string;
  etapas?: EtapaVisita[]; // solo transportistas
};
// Intento de entrada rechazado en caseta. La plataforma todavía no los guarda: la lista llega vacía.
export type RechazoRaw = Pick<AccesoRaw, "id" | "tipo" | "persona" | "perfil" | "empresa" | "departamento" | "ubicacion" | "caseta" | "area_visitada" | "persona_visitada"> & { fecha: string; motivo: string };
export type ReporteRaw = { accesos: AccesoRaw[]; rechazados: RechazoRaw[] };

export type Acceso = {
  id: string; origen: "acceso" | "transportista"; t: Tipo;
  per: string; // llave de la persona
  n: string; perf: string; emp: string; dep: string;
  loc: string; cas: string; d: number; inM: number; outM: number | null; s: Estatus;
  lim: number | null; // hasta qué minuto tenía permitido estar
  hasta: number | null; // fin de la vigencia del pase
  desdeT: string; hastaT: string;
  veh: AccesoRaw["vehiculo"]; eq: AccesoRaw["equipo"]; host: string; hp: string;
  f: string; gafete: string; prog: boolean | null; op: "E" | "R" | null; rem: string;
  et: EtapaVisita[];
};
export type Rechazo = { id: string; t: Tipo; per: string; n: string; perf: string; emp: string; dep: string; loc: string; cas: string; host: string; hp: string; d: number; inM: number; mot: string };

// ───── textos y colores ─────
export const NADA = "---";
export const GRIS = "#94A3B8";
export const TL: Record<Tipo, string> = { V: "Visitante", C: "Contratista", T: "Transportista", E: "Empleado" };
export const TIPOS: [Tipo, string][] = [["V", "Visitas"], ["C", "Contratistas"], ["T", "Transportistas"], ["E", "Empleados"]];
export const ST: Record<Estatus, { l: string; desc: string; fg: string; ic: string; bg: string }> = {
  AD: { l: "Adentro", desc: "Siguen dentro de la planta.", fg: "#15803D", ic: "#16A34A", bg: "#DCFCE7" },
  OK: { l: "Afuera", desc: "Entraron y registraron su salida.", fg: "#1E6FDB", ic: "#2F80ED", bg: "#DBEAFE" },
  SS: { l: "Sin salida", desc: "Su salida no se registró al cierre del día.", fg: "#9A3412", ic: "#EA580C", bg: "#FFEDD5" },
};
export const EST: Estatus[] = ["OK", "AD", "SS"];
export const OP = { E: { l: "Entrega", ls: "Entregas", bg: "#CCFBF1", fg: "#0F766E" }, R: { l: "Recolección", ls: "Recolecciones", bg: "#EDE9FE", fg: "#6D28D9" } };
const AVC = ["#192A4E", "#0E7490", "#EA580C", "#DB2777", "#7C3AED", "#15803D", "#2F80ED", "#B45309"];
export const colorDe = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVC[h % AVC.length]; };

// ───── formato ─────
const p2 = (v: number) => String(v).padStart(2, "0");
export const hm = (m: number) => { const x = ((m % 1440) + 1440) % 1440; return `${p2(Math.floor(x / 60))}:${p2(x % 60)}`; };
export const dur = (m: number) => (m < 60 ? `${m} min` : `${n(Math.floor(m / 60))} h${m % 60 ? ` ${m % 60} min` : ""}`);
// Fecha de la salida (puede ser de un día posterior a la entrada)
export const salidaT = (r: Acceso) => (r.outM === null ? NADA : `${ymd(addDias(r.d, Math.floor(r.outM / 1440)))} · ${hm(r.outM)}`);
export const hf = (m: number) => `${(Math.round(m / 6) / 10).toLocaleString("es-MX")} h`;
export const ymd = (t: number) => { const d = new Date(t); return `${String(d.getFullYear()).slice(2)}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const fechaL = (t: number) => { const d = new Date(t); return `${DIA[d.getDay()]} ${d.getDate()} ${MES[d.getMonth()]}`; };
export const fechaA = (t: number) => `${fechaL(t)} ${new Date(t).getFullYear()}`;
export const juntar = (...l: (string | false | null | undefined)[]) => l.filter(Boolean).join(" · ");
export const vehT = (v: Acceso["veh"]) => (v ? juntar(v.tipo, v.placas, v.color) : "");
export const eqT = (e: Acceso["eq"]) => (e ? juntar(e.tipo, e.color, e.serie) : "");
export const uniq = <T,>(l: T[]) => [...new Set(l)];
export const cuantos = <T, K>(l: T[], f: (x: T) => K) => new Set(l.map(f)).size;
export const porNombre = (a: string, b: string) => a.localeCompare(b, "es");
export const personasT = (k: number) => plural(k, "persona", "personas");
export const accesosT = (k: number) => plural(k, "acceso", "accesos");

// ───── del back al front ─────
export const EXM = 15; // minutos de tolerancia antes de contar como excedido
const fecha = (s: string | null) => { const m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d))?/.exec(s ?? ""); return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)).getTime() : null; };
// La vigencia que llega al final del día es de día completo: no fija una hora de salida
const esDiaCompleto = (s: string | null) => !s || !/\d\d:\d\d/.test(s) || /(23:5\d|00:00)/.test(s.slice(11));
const llave = (r: { tipo: Tipo; persona: string; empresa: string }) => `${r.tipo}|${r.persona}|${r.empresa}`;
// Minutos entre la medianoche de d y t por reloj (no por milisegundos, por si hubo cambio de horario)
const minutos = (t: number, d: number) => { const x = new Date(t); return Math.round((sod(t) - d) / 864e5) * 1440 + x.getHours() * 60 + x.getMinutes(); };

export const enriquecer = (filas: AccesoRaw[], ahora: number): Acceso[] => {
  const hoy = sod(ahora);
  return filas.flatMap(r => {
    const ent = fecha(r.entrada), sal = fecha(r.salida), hasta = fecha(r.vigencia_hasta);
    if (ent === null) return [];
    const d = sod(ent), inM = minutos(ent, d), outM = sal === null ? null : Math.max(inM, minutos(sal, d));
    const lim = r.tipo === "E" || hasta === null || esDiaCompleto(r.vigencia_hasta) || hasta <= ent ? null : minutos(hasta, d);
    const dep = r.departamento || (r.tipo === "E" ? r.empresa : "") || NADA;
    return [{
      id: r.id, origen: r.origen, t: r.tipo, per: llave(r), n: r.persona || "Sin nombre", perf: r.perfil || TL[r.tipo], emp: r.empresa || NADA, dep,
      loc: r.ubicacion || NADA, cas: r.caseta || NADA, d, inM, outM, s: outM !== null ? "OK" as const : d === hoy ? "AD" as const : "SS" as const, lim, hasta,
      desdeT: r.vigencia_desde ?? "", hastaT: r.vigencia_hasta ?? "", veh: r.vehiculo, eq: r.equipo, host: r.area_visitada, hp: r.persona_visitada,
      f: r.pase, gafete: r.gafete, prog: r.tipo === "V" ? r.programada : null, op: r.tipo === "T" ? r.operacion : null, rem: r.remolque, et: r.etapas ?? [],
    }];
  });
};
export const enriquecerRechazos = (l: RechazoRaw[]): Rechazo[] => l.flatMap(r => {
  const t = fecha(r.fecha);
  return t === null ? [] : [{ id: r.id, t: r.tipo, per: llave(r), n: r.persona || "Sin nombre", perf: r.perfil || TL[r.tipo], emp: r.empresa || NADA, dep: r.departamento || NADA, loc: r.ubicacion || NADA, cas: r.caseta || NADA, host: r.area_visitada, hp: r.persona_visitada, d: sod(t), inM: minutos(t, sod(t)), mot: r.motivo }];
});

// ───── filtros ─────
export type FKey = "loc" | "cas" | "perf" | "emp" | "host" | "hp" | "per";
export type Filtros = { q: string; st: Estatus[]; ves: ("VEH" | "EQ")[]; op: ("E" | "R")[]; f: Record<FKey, string[]> };
export const F0: Filtros = { q: "", st: [], ves: [], op: [], f: { loc: [], cas: [], perf: [], emp: [], host: [], hp: [], per: [] } };
export const FDEF: Record<FKey, { t: string; ph: string }> = {
  loc: { t: "Ubicación", ph: "Buscar ubicación" }, cas: { t: "Caseta", ph: "Buscar caseta" }, perf: { t: "Rol", ph: "Buscar rol" },
  emp: { t: "Empresa", ph: "Buscar empresa" }, host: { t: "Área visitada", ph: "Buscar área" }, hp: { t: "Persona visitada", ph: "Buscar persona visitada" },
  per: { t: "Persona", ph: "Buscar persona" },
};
export const FV: Record<FKey, (r: Acceso | Rechazo) => string> = { loc: r => r.loc, cas: r => r.cas, perf: r => r.perf, emp: r => r.emp, host: r => r.host, hp: r => r.hp, per: r => r.n };
export const filtrosDe = (por: Por, multi: boolean): FKey[] => [...(multi ? ["loc" as const] : []), "cas", "perf", ...(por === "E" ? [] : ["emp", "host", "hp"] as const), "per"];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// ───── periodo ─────
export type Periodo = { v: PeriodView; ref: number; a: number; b: number; label: string; dia: boolean; esHoy: boolean };
export const periodo = (v: PeriodView, ref: number, hoy: number): Periodo => {
  const [a, b] = periodRange(v, new Date(ref));
  return { v, ref, a: sod(a.getTime()), b: sod(b.getTime()), label: periodLabel(v, new Date(ref)), dia: v === "dia", esHoy: v === "dia" && ref === hoy };
};
// Qué fechas se piden al back. El tablero de hoy incluye a quien entró en los 7 días previos y
// sigue sin registrar su salida.
export const PREVIOS = 7;
export const rangoDe = (p: Periodo, vista: Vista, hoy: number) => ({
  desde: toISO(new Date(vista === "tablero" && p.esHoy ? addDias(p.a, -PREVIOS) : p.a)), hasta: toISO(new Date(Math.min(p.b, hoy))),
});

// ───── contexto: todo lo que necesitan las vistas ─────
export type Entrada = { todos: Acceso[]; rechazos: Rechazo[]; por: Por; vista: Vista; p: Periodo; ahora: number; ubics: string[]; F: Filtros; grp: "P" | "E"; rap: string[] };
export type Ctx = Entrada & {
  hoy: number; ahoraM: number; multi: boolean;
  porPersona: boolean; // agrupar por persona (si no, por empresa)
  base: Acceso[]; // del periodo, sin filtrar
  R: Acceso[]; // del periodo, filtrados
  RR: Acceso[]; // R y, en el tablero de hoy, los sin salida de los días previos
  RJ: Rechazo[];
};
export const pasa = (x: Entrada, r: Acceso, salvo?: FKey | "st" | "op" | "ves" | "por") => {
  const { F, por } = x, q = norm(F.q.trim());
  if (salvo !== "op" && por === "T" && x.vista !== "tablero" && F.op.length === 1 && r.op !== F.op[0]) return false;
  if (q && ![r.n, r.emp, r.veh?.placas ?? "", r.f].some(t => norm(t).includes(q))) return false;
  if (salvo !== "por" && por !== "G" && r.t !== por) return false;
  if (salvo !== "ves" && !F.ves.every(v => (v === "VEH" ? r.veh : r.eq))) return false;
  if (salvo !== "st" && F.st.length && !F.st.includes(r.s)) return false;
  return (Object.keys(F.f) as FKey[]).every(k => salvo === k || !F.f[k].length || F.f[k].includes(FV[k](r)));
};
export const contexto = (e: Entrada): Ctx => {
  const { todos, p, F, por, ahora } = e, hoy = sod(ahora), d = new Date(ahora), q = norm(F.q.trim());
  const base = todos.filter(r => r.d >= p.a && r.d <= p.b), R = base.filter(r => pasa(e, r));
  const previos = e.vista === "tablero" && p.esHoy ? todos.filter(r => r.d < p.a && r.s === "SS" && pasa(e, r)) : [];
  const RJ = e.rechazos.filter(r => r.d >= p.a && r.d <= p.b && (por === "G" || r.t === por) && (!q || norm(`${r.n} ${r.emp}`).includes(q)) && (Object.keys(F.f) as FKey[]).every(k => !F.f[k].length || F.f[k].includes(FV[k](r))));
  return { ...e, hoy, ahoraM: d.getHours() * 60 + d.getMinutes(), multi: e.ubics.length > 1, porPersona: por === "E" || e.grp !== "E" || e.vista === "calendario", base, R, RR: [...previos, ...R], RJ };
};

// ───── medidas de un acceso ─────
// Último minuto conocido: su salida o, si sigue adentro, la hora actual
export const finDe = (x: Ctx, r: Acceso) => r.outM ?? (r.s === "AD" ? x.ahoraM : null);
// Minutos que se pasó de su tiempo permitido (0 si no se pasó o no se sabe)
export const excede = (x: Ctx, r: Acceso) => { const e = finDe(x, r); return r.lim === null || e === null || e - r.lim <= EXM ? 0 : e - r.lim; };
export const trabajado = (x: Ctx, r: Acceso) => { const e = finDe(x, r); return e === null ? 0 : Math.max(0, e - r.inM); };
// Entró o siguió adentro con su pase ya vencido
export const vencido = (x: Ctx, r: Acceso) => r.t !== "E" && r.hasta !== null && r.hasta < (r.outM !== null ? r.d + r.outM * 6e4 : x.ahora);
export const promedio = (l: Acceso[]) => { const o = l.filter(r => r.outM !== null); return o.length ? Math.round(o.reduce((a, r) => a + r.outM! - r.inM, 0) / o.length) : 0; };
// Etapas de un transportista: minutos que estuvo en una (null si no pasó por ella) y promedio de varios
export const ETAPAS: [string, string, string][] = [["arribo", "Arribo", "#2F80ED"], ["inspeccion_entrada", "Inspección de entrada", "#8B5CF6"], ["carga_/_descarga", "Carga / Descarga", "#16A34A"], ["inspeccion_salida", "Inspección de salida", "#EA580C"]];
export const enEtapa = (r: Acceso, k: string) => { const l = r.et.filter(e => e.etapa === k); return l.length ? l.reduce((a, e) => a + e.minutos, 0) : null; };
export const enCurso = (r: Acceso, k: string) => r.et.some(e => e.etapa === k && !e.fin);
export const enPatio = (r: Acceso) => r.et.reduce((a, e) => a + e.minutos, 0);
export const promEtapa = (l: Acceso[], k: string) => { const m = l.flatMap(r => enEtapa(r, k) ?? []); return m.length ? Math.round(m.reduce((a, v) => a + v, 0) / m.length) : null; };
export const deEst = (l: Acceso[], s: Estatus) => l.filter(r => r.s === s).length;
export const reciente = (a: Acceso, b: Acceso) => b.d - a.d || b.inM - a.inM;
export const ultimo = (l: Acceso[]) => l.reduce((m, r) => (reciente(m, r) > 0 ? r : m), l[0]);

// ───── nombres según la pestaña ─────
export const quienC = (x: Ctx, r: Acceso | Rechazo) => (x.por === "G" ? `${TL[r.t]} · ${r.perf}` : `${r.t === "E" ? r.dep : r.emp} · ${r.perf}`);
export const quienL = (x: Ctx, r: Acceso | Rechazo) => `${x.por === "G" ? `${TL[r.t]} · ` : ""}${r.perf} · ${r.t === "E" ? r.dep : r.emp}`;
export const lugar = (x: Ctx, r: { loc: string; cas: string }) => (x.multi ? `${r.loc} · ${r.cas}` : r.cas);
export const folioT = (r: Acceso) => r.f || (r.t === "E" || r.gafete ? "Gafete" : NADA);
export const vehRem = (r: Acceso) => (r.veh?.tipo ? juntar(r.veh.tipo, r.rem) : "Sin vehículo");
// En transportistas, a la empresa se le llama línea
export const palabras = (por: Por) => (por === "T" ? { e: "línea", es: "líneas", E: "Línea", Es: "Líneas" } : { e: "empresa", es: "empresas", E: "Empresa", Es: "Empresas" });

export const agrupar = <T, K>(l: T[], f: (r: T) => K | null | undefined | "") => {
  const m = new Map<K, T[]>();
  l.forEach(r => { const k = f(r); if (k === null || k === undefined || k === "" || (k as unknown) === NADA) return; const v = m.get(k); if (v) v.push(r); else m.set(k, [r]); });
  return m;
};

export const lineasEst = (l: Acceso[]): TipLine[] => EST.filter(s => deEst(l, s)).map(s => ({ t: `${ST[s].l}: ${n(deEst(l, s))}`, col: ST[s].ic }));

// ───── columnas de tiempo del periodo: horas, días o meses ─────
export type Columna = { lab: string; wk: string; dia3: string; head: string; fut: boolean; hoy: boolean; t: number };
export const columnas = (x: Ctx): Columna[] => {
  const { p, hoy, ahoraM } = x, l: Columna[] = [];
  if (p.dia) {
    for (let h = 6; h < 22; h++) l.push({ lab: hm(h * 60), wk: "", dia3: "", head: `${hm(h * 60)} – ${hm(h * 60 + 60)}`, fut: p.esHoy && h * 60 > ahoraM, hoy: p.esHoy && Math.floor(ahoraM / 60) === h, t: p.a });
  } else if (p.v === "anio") {
    const y = new Date(p.a).getFullYear();
    for (let m = 0; m < 12; m++) { const t = new Date(y, m, 1).getTime(), H = new Date(hoy); l.push({ lab: MES[m].toUpperCase(), wk: "", dia3: "", head: `${MESL[m]} ${y}`, fut: t > hoy, hoy: H.getFullYear() === y && H.getMonth() === m, t }); }
  } else {
    const dias = Math.round((p.b - p.a) / 864e5) + 1;
    for (let t = p.a; t <= p.b; t = addDias(t, 1)) { const d = new Date(t), w = d.getDay(); l.push({ lab: String(d.getDate()), wk: dias > 16 ? DIAS_1[w] : DIAS_3[w].toUpperCase(), dia3: DIAS_3[w].toUpperCase(), head: `${DIAS[w]} ${d.getDate()} de ${MESES[d.getMonth()]}`, fut: t > hoy, hoy: t === hoy, t }); }
  }
  return l;
};
const hora = (m: number) => Math.max(0, Math.min(15, Math.floor(m / 60) - 6));
export const colDe = (x: Ctx, r: Acceso) => (x.p.dia ? hora(r.inM) : x.p.v === "anio" ? new Date(r.d).getMonth() : Math.round((r.d - x.p.a) / 864e5));
export const colSalida = (x: Ctx, r: Acceso) => (r.outM === null || (x.p.dia && r.outM >= 1440) ? -1 : x.p.dia ? hora(r.outM) : colDe(x, r));

