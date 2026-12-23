// Vista de tabla. Contratistas y transportistas: una fila por empresa que se despliega en sus
// personas. Los demás perfiles: en un día, una fila por acceso; en periodos más largos, una por
// persona o por empresa.
import type { Cell, TableSpec } from "../../components/shared/tabla/tipos";
import { Acceso, Ctx, ETAPAS, GRIS, NADA, OP, ST, TL, agrupar, cuantos, deEst, dur, enCurso, enEtapa, enPatio, hf, hm, juntar, n, palabras, porNombre, promEtapa, promedio, reciente, salidaT, trabajado, ultimo, uniq, ymd } from "./core";

const c = (t: string, o: Partial<Cell> = {}): Cell => ({ t, ...o });
const raya: Cell = { t: NADA, col: GRIS };
const txt = (t: string | null | undefined, o: Partial<Cell> = {}) => (t && t !== NADA ? c(t, o) : raya);
const num = (v: number, col?: string): Cell => (v ? c(n(v), { v, col, fw: 700 }) : raya);
const AZUL = "#1E6FDB", TITULO = "#0F172A", SEC = "#475569";
const fechaH = (r: Acceso) => c(`${ymd(r.d)} · ${hm(r.inM)}`);
const salidas = (l: Acceso[]) => l.filter(r => r.outM !== null).length;

type Col<T> = [boolean, string, boolean, (x: T) => Cell]; // se muestra, título, a la derecha, celda
const armar = <T,>(id: string, clave: string, cols: Col<T>[], filas: { n: string; x: T; g?: boolean }[]): TableSpec => {
  const ver = cols.filter(k => k[0]), grupos = filas.some(f => f.g);
  return {
    id, title: clave, short: clave,
    cols: [{ t: clave }, ...ver.map(k => ({ t: k[1], r: k[2] }))],
    rows: filas.map(f => [c(f.n, { fw: f.g ? 700 : 600, col: TITULO }), ...ver.map(k => k[3](f.x))]),
    ...(grupos ? { grp: filas.map(f => !!f.g) } : {}),
  };
};

export const tabla = (x: Ctx): TableSpec => {
  const { R, RJ, por, p, multi, porPersona } = x, G = por === "G", T = por === "T", w = palabras(por);

  // ───── contratistas y transportistas: empresa → personas ─────
  if (por === "C" || T) {
    type F = { l: Acceso[]; g: boolean; rj: number };
    const ult = (f: (r: Acceso) => string) => (o: F): Cell => (o.g ? c("") : txt(f(ultimo(o.l)), { col: SEC }));
    const unidad = (o: F): Cell => {
      if (o.g) return c("");
      const u = [...agrupar(o.l, r => r.veh?.tipo)].sort((a, b) => b[1].length - a[1].length);
      return u.length ? c(u[0][0], { chip: { mas: u.length - 1, tip: u.map(([t, l]) => `${t}: ${l.length === 1 ? "1 entrada" : `${n(l.length)} entradas`}`).join("\n") } }) : raya;
    };
    const cols: Col<F>[] = [
      [multi, "Ubicación", false, o => txt(uniq(o.l.map(r => r.loc)).join(", "), { col: o.g ? undefined : SEC })],
      [true, "Personas", true, o => (o.g ? num(cuantos(o.l, r => r.per), TITULO) : c(""))],
      [!p.dia, "Días con acceso", true, o => num(cuantos(o.l, r => `${r.per}|${r.d}`), TITULO)],
      [true, "Área visitada", false, ult(r => r.host)],
      [true, "Persona visitada", false, ult(r => r.hp)],
      [T, "Tipo de unidad", false, unidad],
      [true, "Entradas", true, o => num(o.l.length, "#15803D")],
      [true, "Salidas", true, o => num(salidas(o.l), AZUL)],
      [true, "Sin salida", true, o => num(deEst(o.l, "SS"), "#C2410C")],
      [T, "Entregas", true, o => num(o.l.filter(r => r.op === "E").length, "#0F766E")],
      [T, "Recolecciones", true, o => num(o.l.filter(r => r.op === "R").length, "#6D28D9")],
      [!T, "Accesos rechazados", true, o => num(o.rj, "#9F1239")],
      [!T, "Horas trabajadas", true, o => { const m = o.l.reduce((a, r) => a + trabajado(x, r), 0); return c(hf(m), { v: Math.round(m / 6) / 10, col: TITULO, fw: 700 }); }],
      [T, "Estancia promedio", true, o => txt(promedio(o.l) ? dur(promedio(o.l)) : "")],
      ...ETAPAS.map(([k, t]): Col<F> => [T, `${t} (promedio)`, true, o => { const m = promEtapa(o.l, k); return txt(m === null ? "" : dur(m)); }]),
      [true, "Último acceso", true, o => fechaH(ultimo(o.l))],
    ];
    const filas = [...agrupar(R, r => (r.emp === NADA ? `Sin ${w.e}` : r.emp))].sort((a, b) => porNombre(a[0], b[0])).flatMap(([e, l]) => [
      { n: e, g: true, x: { l, g: true, rj: RJ.filter(j => j.emp === l[0].emp).length } },
      ...[...agrupar(l, r => r.per)].sort((a, b) => porNombre(a[1][0].n, b[1][0].n)).map(([per, m]) => ({ n: m[0].n, x: { l: m, g: false, rj: RJ.filter(j => j.per === per).length } })),
    ]);
    return { ...armar(`g${por}`, w.E, cols, filas), ...(T ? { title: "Accesos", short: "Accesos" } : {}) };
  }

  // ───── un día: cada acceso ─────
  if (p.dia) {
    const V = por === "V", cols: Col<Acceso>[] = [
      [G, "Perfil", false, r => c(TL[r.t])],
      [true, "Rol", false, r => txt(r.perf)],
      [por !== "E", "Empresa", false, r => txt(r.emp)],
      [multi, "Ubicación", false, r => txt(r.loc)],
      [true, "Entrada", true, r => c(hm(r.inM), { col: "#15803D", fw: 700 })],
      [true, "Salida", true, r => txt(r.outM === null ? "" : hm(r.outM))],
      [true, "Estancia", true, r => txt(r.outM === null ? "" : dur(r.outM - r.inM))],
      [true, "Caseta", false, r => txt(r.cas)],
      [por !== "E", "Área visitada", false, r => txt(r.host)],
      [por !== "E", "Persona visitada", false, r => txt(r.hp)],
      [true, "Vehículo", false, r => txt(r.veh && juntar(r.veh.tipo, r.veh.placas))],
      [true, "Equipo", false, r => txt(r.eq?.tipo)],
      [V, "Visita", false, r => (r.prog === null ? raya : r.prog ? c("Programada", { col: "#BE185D", fw: 600 }) : c("Sin programar", { col: "#B45309", fw: 600 }))],
      [true, "Pase", false, r => (r.f ? c(r.f, { col: AZUL, fw: 600 }) : r.t === "E" || r.gafete ? c("Gafete", { col: SEC }) : raya)],
      [true, "Estatus", false, r => c(ST[r.s].l, { col: ST[r.s].fg, pill: { bg: ST[r.s].bg, dot: ST[r.s].ic } })],
    ];
    return armar("dia", "Persona", cols, [...R].sort((a, b) => porNombre(a.n, b.n) || a.inM - b.inM).map(r => ({ n: r.n, x: r })));
  }

  // ───── periodo: por persona o por empresa ─────
  type L = Acceso[];
  const comunes: Col<L>[] = [
    [true, "Entradas", true, l => num(l.length, "#15803D")],
    [true, "Salidas", true, l => num(salidas(l), AZUL)],
    [true, "Sin salida", true, l => num(deEst(l, "SS"), "#C2410C")],
    [true, "Estancia promedio", true, l => txt(promedio(l) ? dur(promedio(l)) : "")],
    [true, "Último acceso", true, l => fechaH(ultimo(l))],
  ];
  const ubic: Col<L> = [multi, "Ubicación", false, l => txt(uniq(l.map(r => r.loc)).join(", "))];
  const perfil: Col<L> = [G, "Perfil", false, l => c(uniq(l.map(r => TL[r.t])).join(", "))];
  if (porPersona) return armar("per", "Persona", [perfil, [true, "Rol", false, l => txt(l[0].perf)], [por !== "E", "Empresa", false, l => txt(l[0].emp)], ubic, ...comunes],
    [...agrupar(R, r => r.per).values()].sort((a, b) => porNombre(a[0].n, b[0].n)).map(l => ({ n: l[0].n, x: l })));
  return armar("emp", "Empresa", [perfil, ubic, [true, "Personas", true, l => num(cuantos(l, r => r.per), TITULO)], ...comunes],
    [...agrupar(R, r => (r.emp === NADA ? "Sin empresa" : r.emp))].sort((a, b) => porNombre(a[0], b[0])).map(([e, l]) => ({ n: e, x: l })));
};

// Control de patio de transportistas: una fila por vehículo con su tiempo en cada etapa
export const patio = (x: Ctx): TableSpec => {
  const R = x.R.filter(r => r.et.length).sort(reciente), AZ = { col: "#2F80ED", fw: 600 }, sigue = c("Sigue en patio", AZ);
  const cols: Col<Acceso>[] = [
    [true, "Tipo de unidad", false, r => txt(r.veh?.tipo)],
    [true, "Llegada", false, r => (x.p.dia ? c(hm(r.inM)) : fechaH(r))],
    [true, "Línea", false, r => txt(r.emp)],
    [true, "Operador", false, r => c(r.n)],
    [true, "Operación", false, r => txt(r.op && OP[r.op].l)],
    ...ETAPAS.map(([k, t]): Col<Acceso> => [true, t, true, r => { const m = enEtapa(r, k); return m === null ? raya : enCurso(r, k) ? c(`${dur(m)} · en curso`, AZ) : c(dur(m)); }]),
    [true, "Total en patio", true, r => (r.s === "AD" ? sigue : c(dur(enPatio(r)), { fw: 600 }))],
    [true, "Salida", false, r => (r.outM !== null ? c(salidaT(r)) : r.s === "AD" ? sigue : c("Sin salida", { col: "#B91C1C", fw: 600 }))],
  ];
  return { ...armar("patio", "Placas", cols, R.map(r => ({ n: r.veh?.placas || NADA, x: r }))), title: "Control de patio", short: "Control de patio", ids: R.map(r => r.id) };
};

// Solo los encabezados de empresa, como se descarga la tabla completa
export const soloGrupos = (t: TableSpec): TableSpec => (t.grp ? { ...t, grp: undefined, rows: t.rows.filter((_, i) => t.grp?.[i]) } : t);

// Corte de quincena de contratistas: días asistidos y horas trabajadas de cada persona
export const nomina = (x: Ctx): TableSpec => {
  const filas = [...agrupar(x.R, r => (r.emp === NADA ? "Sin empresa" : r.emp))].sort((a, b) => porNombre(a[0], b[0]))
    .flatMap(([e, l]) => [...agrupar(l, r => r.per).values()].sort((a, b) => porNombre(a[0].n, b[0].n)).map(m => ({ e, m })));
  return {
    id: "nomina", title: "Nómina", short: "Nómina", cols: ["EMPRESA", "PERSONA", "ROL", "DÍAS ASISTIDOS", "HORAS TRABAJADAS"].map(t => ({ t })),
    rows: filas.map(({ e, m }) => { const d = cuantos(m, r => r.d), h = m.reduce((a, r) => a + trabajado(x, r), 0); return [c(e), c(m[0].n), c(m[0].perf), c(n(d), { v: d }), c(hf(h), { v: Math.round(h / 6) / 10 })]; }),
  };
};
