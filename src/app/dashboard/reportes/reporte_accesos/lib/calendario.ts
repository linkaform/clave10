// Vista de calendario: una fila por persona y una columna por día (o por hora si el periodo es un
// día). Datos puros; los pinta components/accesos/Calendario.tsx.
import type { Tip } from "../../components/shared/graficas/tipos";
import { Acceso, Columna, Ctx, NADA, Por, ST, TIPOS, accesosT, agrupar, colDe, columnas, eqT, hf, hm, n, pasa, personasT, porNombre, quienC, reciente, trabajado, vehT } from "./core";

export type Agrupa = "t" | "emp" | "dep" | "perf" | "host" | "hp" | "veh";
// Por qué se puede agrupar en cada pestaña. En contratistas viene agrupado por empresa.
export const AGRUPA: Record<Por, [Agrupa, string][]> = {
  G: [["t", "Tipo de acceso"], ["emp", "Empresa"], ["host", "Área visitada"], ["hp", "Persona visitada"]],
  V: [["emp", "Empresa"], ["perf", "Rol"], ["host", "Área visitada"], ["hp", "Persona visitada"]],
  C: [["emp", "Empresa"], ["perf", "Rol"], ["host", "Área visitada"], ["hp", "Persona visitada"]],
  T: [["emp", "Línea"], ["veh", "Tipo de vehículo"]],
  E: [["dep", "Departamento"], ["perf", "Rol"]],
};

export type Celda = { r: Acceso; opaca: boolean; tip: Tip; t: number } | null;
export type FilaCal = { key: string; n: string; sub: string; cells: Celda[] } | { key: string; grupo: string; cells: { v: string; tip: string }[] };

const SR = "Sin registro";
const masComun = (l: Acceso[], f: (r: Acceso) => string | undefined) => [...agrupar(l, f)].sort((a, b) => b[1].length - a[1].length)[0]?.[0];
const datos = (r: Acceso) => [{ t: `Entrada: ${hm(r.inM)}`, col: "#16A34A" }, { t: `Salida: ${r.outM === null ? NADA : hm(r.outM)}`, col: "#192A4E" }, { t: `Estatus: ${ST[r.s].l}`, col: ST[r.s].ic }];

export const personasCal = (x: Ctx, ag: Agrupa | null, orden: 1 | -1) => {
  // Con un estatus elegido se deja la fila completa de esa persona y se atenúan los demás días
  const con = new Set(x.R.map(r => r.per)), l = x.F.st.length ? x.base.filter(r => con.has(r.per) && pasa(x, r, "st")) : x.R, m = agrupar(l, r => r.per);
  const gr = (rs: Acceso[]): string => {
    const g = !ag ? "" : ag === "t" ? TIPOS.find(t => t[0] === rs[0].t)![1] : ag === "veh" ? masComun(rs, r => r.veh?.tipo) : ag === "host" || ag === "hp" ? masComun(rs, r => r[ag]) : rs[0][ag];
    return g && g !== NADA ? g : SR;
  };
  const pos = (g: string) => (g === SR ? 99 : ag === "t" ? TIPOS.findIndex(t => t[1] === g) : 0);
  return [...m].map(([per, rs]) => ({ per, rs, n: rs[0].n, g: gr(rs) })).sort((a, b) => (ag ? pos(a.g) - pos(b.g) || porNombre(a.g, b.g) : 0) || orden * porNombre(a.n, b.n));
};
export type PersonaCal = ReturnType<typeof personasCal>[number];

// pagina: personas que se ven; todas: para contar cuántas hay por grupo y día
export const filasCal = (x: Ctx, pagina: PersonaCal[], todas: PersonaCal[], ag: Agrupa | null): { cols: Columna[]; filas: FilaCal[] } => {
  const cols = columnas(x), filas: FilaCal[] = [];
  let ult: string | null = null;
  pagina.forEach(o => {
    if (ag && o.g !== ult) {
      ult = o.g;
      const ps = cols.map(() => new Set<string>());
      todas.filter(q => q.g === o.g).forEach(q => q.rs.forEach(r => ps[colDe(x, r)]?.add(q.per)));
      filas.push({ key: `g|${o.g}`, grupo: o.g, cells: ps.map((s, i) => ({ v: s.size ? n(s.size) : "", tip: s.size ? `${personasT(s.size)} · ${cols[i].head}` : "" })) });
    }
    const cells: Acceso[][] = cols.map(() => []);
    o.rs.forEach(r => cells[colDe(x, r)]?.push(r));
    filas.push({
      key: o.per, n: o.n, sub: quienC(x, o.rs[0]),
      cells: cells.map((c, i): Celda => {
        if (!c.length) return null;
        const r = [...c].sort(reciente)[0];
        const l = [...datos(r), ...(c.length > 1 ? [{ t: `Accesos: ${n(c.length)}`, col: "#CBD5E1" }] : []), ...(x.por === "C" ? [{ t: `Horas: ${hf(c.reduce((a, q) => a + trabajado(x, q), 0))}`, col: "#CBD5E1" }] : [])];
        return { r, t: cols[i].t, opaca: !x.F.st.length || c.some(q => x.F.st.includes(q.s)), tip: { h: o.n, s: `${cols[i].head} · ${accesosT(c.length)}`, ic: "calendario", l } };
      }),
    });
  });
  return { cols, filas };
};

// Un día: cada persona en la hora de su última entrada
export const horasCal = (x: Ctx) => {
  const ps = [...agrupar(x.R, r => r.per).values()].map(l => ({ l, r: [...l].sort(reciente)[0] })).sort((a, b) => a.r.inM - b.r.inM), hs = new Map<number, typeof ps>();
  for (let h = 6; h < 22; h++) hs.set(h, []);
  ps.forEach(o => { const h = Math.floor(o.r.inM / 60); hs.set(h, [...(hs.get(h) ?? []), o]); });
  return [...hs].sort((a, b) => a[0] - b[0]).map(([h, l]) => ({
    l: hm(h * 60),
    cards: l.map(({ r, l: todos }) => ({
      r, sub: quienC(x, r), st: `${r.s === "OK" ? `Afuera · ${hm(r.outM!)}` : ST[r.s].l}${todos.length > 1 ? ` · ${todos.length} accesos` : ""}`,
      tip: {
        h: r.n, s: `${r.t === "E" ? r.dep : r.emp} · ${r.cas}`, ic: "persona" as const,
        l: [...datos(r), ...(todos.length > 1 ? [{ t: `Accesos del día: ${n(todos.length)}`, col: "#CBD5E1" }] : []), ...(r.veh ? [{ t: `Vehículo: ${vehT(r.veh)}` }] : []), ...(r.eq ? [{ t: `Equipo: ${eqT(r.eq)}` }] : [])],
      },
    })),
  }));
};
