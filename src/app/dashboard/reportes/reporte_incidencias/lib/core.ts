// Núcleo del reporte de incidencias: tipos, filtros y "corte".
// Port de la lógica del diseño "Reporte de incidencias.dc.html". Los periodos son los de
// components/shared/periodo/historial.ts.
import { HORA, suma } from "../../components/shared/formato";
import { Periodo, fechaMs } from "../../components/shared/periodo/historial";
import { matches } from "../../components/shared/ui";

// Incidencia tal como la manda el back (get_reporte_incidencias)
export type InvolucradoRaw = { nombre: string; tipo: string; empresa: string; rol: string };
export type AfectacionRaw = { tipo: string; monto: number; estatus: string };
export type IncidenciaRaw = {
  id: string;
  folio: string;
  fecha: string; // "YYYY-MM-DD HH:mm"
  cerrada: boolean;
  fecha_cierre: string | null;
  fecha_cierre_aproximada: boolean; // sin fecha capturada: último seguimiento o modificación
  categoria: string;
  sub_categoria: string;
  incidente: string;
  gravedad: string; // leve, media, moderada, alta, critica
  ubicacion: string;
  area: string;
  reporta: string;
  origen: string; // Manual, Rondín o Inspección
  comentario: string;
  involucrados: InvolucradoRaw[];
  afectaciones: AfectacionRaw[];
  seguimientos: number;
  tareas: number;
  evidencia: number;
};

// n nombre, tipo de persona, emp empresa, rol en la incidencia
export type Involucrado = { n: string; tipo: string; emp: string; rol: string };
export type Incidencia = Omit<IncidenciaRaw, "involucrados"> & {
  t: number; fin: number | null; hrs: number;
  grav: string; afe: number; acc: boolean; inv: Involucrado[];
};

// Gravedades de la forma, de menor a mayor
export const GRAV = ["Leve", "Media", "Moderada", "Alta", "Crítica"];
const GRAV_DE: Record<string, string> = { leve: "Leve", media: "Media", moderada: "Moderada", alta: "Alta", critica: "Crítica" };
export const SIN_GRAV = "Sin gravedad";
// Roles de la forma; "Otro" al final
export const ROLES = ["Responsable", "Afectado", "Testigo", "Sospechoso", "Agresor", "Otro"];
export const SIN_EMPRESA = "Sin empresa registrada";
export const SIN_TIPO = "Sin tipo de persona";

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
// Accidente = la incidencia es de la categoría "Accidentes" (no hay casilla en la forma)
export const esAccidente = (categoria: string) => sinAcentos(categoria).startsWith("accidente");

export const enriquecer = (raw: IncidenciaRaw[]): Incidencia[] =>
  raw.flatMap(({ involucrados, ...r }) => {
    const t = fechaMs(r.fecha);
    if (!t) return [];
    const f = r.cerrada ? fechaMs(r.fecha_cierre) : null;
    // Cerrada sin ninguna fecha, o con una anterior al reporte: cuenta como cerrada al momento
    const fin = r.cerrada ? Math.max(t, f ?? t) : null;
    return [{
      ...r,
      t, fin,
      hrs: fin ? (fin - t) / HORA : 0,
      grav: GRAV_DE[sinAcentos(r.gravedad)] ?? SIN_GRAV,
      afe: suma(r.afectaciones, a => a.monto || 0),
      acc: esAccidente(r.categoria),
      inv: involucrados.map(p => ({ n: p.nombre, tipo: p.tipo || SIN_TIPO, emp: p.empresa || SIN_EMPRESA, rol: p.rol || "Otro" })),
      categoria: r.categoria || "Sin categoría",
      incidente: r.incidente || "Sin tipo de incidente",
      area: r.area || "Sin área",
      ubicacion: r.ubicacion || "Sin ubicación",
      reporta: r.reporta || "Sin nombre",
      origen: r.origen || "Manual",
    }];
  });

// ───── filtros ─────
export type Tab = "resumen" | "areas" | "incidentes" | "involucrados" | "afectacion";
export type FKey = "ubicacion" | "categoria" | "incidente" | "area" | "origen" | "reporta" | "persona" | "empresa";
export const FKEYS: FKey[] = ["ubicacion", "categoria", "incidente", "area", "origen", "reporta", "persona", "empresa"];
export const FDEF: Record<FKey, { t: string; ph: string }> = {
  ubicacion: { t: "Ubicación", ph: "Buscar ubicación" },
  categoria: { t: "Categoría", ph: "Buscar categoría" },
  incidente: { t: "Tipo de incidente", ph: "Buscar tipo de incidente" },
  area: { t: "Área", ph: "Buscar área" },
  origen: { t: "Origen", ph: "Buscar origen" },
  reporta: { t: "Reportado por", ph: "Buscar persona" },
  persona: { t: "Persona involucrada", ph: "Buscar persona" },
  empresa: { t: "Empresa involucrada", ph: "Buscar empresa" },
};
// Valores de cada filtro en una incidencia (persona y empresa pueden ser varios)
export const campo = (r: Incidencia, k: FKey): string[] =>
  k === "persona" ? r.inv.map(x => x.n) : k === "empresa" ? r.inv.map(x => x.emp).filter(e => e !== SIN_EMPRESA) : [r[k]];

export type Filtros = {
  f: Record<FKey, string[]>;
  grav: string[];             // Filtros rápidos de gravedad
  est: "" | "abi" | "cer";    // Estatus
  afe: "" | "con" | "sin";    // Afectación patrimonial
  soloPeriodo: boolean;       // Incidencias abiertas: solo las reportadas en el periodo
  q: string;
};
export const F0: Filtros = {
  f: { ubicacion: [], categoria: [], incidente: [], area: [], origen: [], reporta: [], persona: [], empresa: [] },
  grav: [], est: "", afe: "", soloPeriodo: false, q: "",
};

// Filtros que tiene cada pestaña; la ubicación solo cuando hay varias
export const filtrosDe = (multi: boolean) => FKEYS.filter(k => k !== "ubicacion" || multi);

export type Ctx = {
  tab: Tab; incidencias: Incidencia[]; p: Periodo; F: Filtros;
  ubics: string[]; multi: boolean; porEmpresa: boolean;
  gravs: string[]; // gravedades que aparecen en los datos, en orden
  roles: string[]; // roles que aparecen en los datos, en orden
};

export type Omitir = FKey | "afe" | "grav";
const filtrar = ({ tab, incidencias, F, multi }: Ctx, omit?: Omitir) => {
  const usa = filtrosDe(multi).filter(k => k !== omit && F.f[k].length);
  return incidencias.filter(r =>
    usa.every(k => campo(r, k).some(v => F.f[k].includes(v)))
    && (omit === "grav" || !F.grav.length || F.grav.includes(r.grav))
    && (omit === "afe" || tab === "afectacion" || !F.afe || (F.afe === "con") === r.afe > 0)
    && [r.folio, r.incidente, r.categoria, r.area, r.reporta, r.ubicacion, ...r.inv.map(x => x.n), ...r.inv.map(x => x.emp)].some(x => matches(x ?? "", F.q)));
};

// ───── corte: qué incidencias cuentan en el periodo ─────
export type Corte = {
  p: Periodo; ini: number; fin: number;
  hechos: Incidencia[];   // todas las que siguen abiertas + las reportadas o cerradas en el periodo
  cerrados: Incidencia[]; // cerradas en el periodo
  abiertos: Incidencia[]; // abiertas al final del periodo
  cerro: (r: Incidencia) => boolean; // ¿ya estaba cerrada al final del periodo?
};

export const corte = (x: Ctx, o: { p?: Periodo; omit?: Omitir; todas?: boolean } = {}): Corte => {
  const p = o.p ?? x.p, ini = p.ini, fin = p.end, b = filtrar(x, o.omit);
  const cerro = (r: Incidencia) => r.fin !== null && r.fin < fin;
  // El filtro de abiertas solo quita las abiertas que se reportaron antes del periodo
  const cuenta = (r: Incidencia) => o.todas || !x.F.soloPeriodo || cerro(r) || r.t >= ini;
  return {
    p, ini, fin, cerro,
    hechos: b.filter(r => r.t < fin && (r.t >= ini || r.fin === null || r.fin >= ini) && cuenta(r)),
    cerrados: b.filter(r => r.fin !== null && r.fin >= ini && r.fin < fin),
    abiertos: b.filter(r => r.t < fin && !cerro(r) && cuenta(r)),
  };
};

export const estatus = (r: Incidencia, c: Corte) => (c.cerro(r) ? "cer" : "abi");
// Aplica el filtro de estatus
export const conEst = (l: Incidencia[], c: Corte, est: Filtros["est"]) => (est ? l.filter(r => estatus(r, c) === est) : l);
