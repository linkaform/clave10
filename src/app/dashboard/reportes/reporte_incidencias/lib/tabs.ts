// Gráficas y tablas de cada pestaña del reporte de incidencias.
// `sel` de cada fila = "alcance|dimensión|valor" (ver lib/paneles.ts): alcance he = incidencias del
// periodo, ab = abiertas, rs = como responsable, af = con afectación patrimonial.
import type { Card, HCard } from "../../components/shared/graficas/tipos";
import type { Cell, TableSpec } from "../../components/shared/tabla/tipos";
import { HORA, dur, money, n, pct, plural, suma } from "../../components/shared/formato";
import { grupoS, tramos, ymdh } from "../../components/shared/periodo/historial";
import { B, C, GC, NADA, SERIES, cell, escala, estPill, filaEst, filaGrav, gravPill, incidencias, mon, monoNada, nota10, num, rojo, serGrav, serie, tipL } from "./cards";
import { Corte, Ctx, Incidencia, SIN_EMPRESA, conEst, corte } from "./core";

export type Calc = { graf: Card[]; tab: TableSpec[]; chip: string };

const prom = (l: Incidencia[]) => (l.length ? suma(l, r => r.hrs) / l.length : null);
const durCell = (h: number | null) => (h === null ? cell(NADA) : cell(dur(h), { v: h }));
// Gravedades que se pintan: las de los datos o, con filtro rápido, solo las elegidas
const gravsDe = (x: Ctx) => (x.F.grav.length ? x.gravs.filter(g => x.F.grav.includes(g)) : x.gravs);
const datos = (x: Ctx) => { const c = corte(x); return { c, H: conEst(c.hechos, c, x.F.est), chip: incidencias(c.hechos.length), G: gravsDe(x) }; };
export const RANGOS: [string, number, number][] = [["Menos de 1 día", 0, 24], ["1 a 3 días", 24, 72], ["3 a 7 días", 72, 168], ["Más de 7 días", 168, Infinity]];

// Barras por gravedad
const barrasGrav = (G: string[], o: Omit<HCard, "kind" | "series">): HCard => ({ kind: "h", series: serGrav(G), ...o });

// ───── Resumen ─────
const resumen = (x: Ctx): Calc => {
  const { c, H, chip, G } = datos(x), { p, multi, F } = x, { L, u } = tramos(p);
  const AB = conEst(c.abiertos, c, F.est), ahora = p.end >= p.ahora, sinAb = "No hay incidencias abiertas";
  // Las cerradas de cada tramo no dependen del filtro de abiertas
  const CER = conEst(corte(x, { todas: true }).cerrados, c, F.est), graf: Card[] = [];
  const filas = L.map(b => ({ b, re: H.filter(r => r.t >= b.a && r.t < b.b), ce: CER.filter(r => r.fin! >= b.a && r.fin! < b.b) }));
  graf.push({
    kind: "l", title: `Incidencias por ${u}`, cap: `Incidencias reportadas contra cerradas de cada ${u}.`, fmt: n,
    series: [...serie("rep", "Reportadas"), ...serie("cer", "Cerradas", C.GREEN)],
    pts: filas.map(({ b, re, ce }) => ({ x: b.x, wk: b.wk, v: re.length, vs: [re.length, ce.length], tip: { h: b.h, l: [tipL(`Reportadas: ${n(re.length)}`, C.BLUE), tipL(`Cerradas: ${n(ce.length)}`, C.GREEN)] } })),
    empty: !H.length && !CER.length,
  });
  const AC = H.filter(r => r.acc);
  graf.push({
    kind: "l", title: `Accidentes por ${u}`, cap: `Incidencias de la categoría Accidentes en cada ${u}.`, fmt: n, empty: !AC.length, emptyT: "No hubo accidentes en el periodo",
    pts: filas.map(({ b, re }) => { const k = re.filter(r => r.acc).length; return { x: b.x, wk: b.wk, v: k, tip: { h: b.h, l: [tipL(`Accidentes: ${n(k)}`, C.RED)] } }; }),
  });
  if (multi) {
    const M = x.ubics.map(l => ({ l, v: filas.map(d => d.re.filter(r => r.ubicacion === l).length) })).sort((a, b) => suma(b.v, k => k) - suma(a.v, k => k) || a.l.localeCompare(b.l));
    const e = escala(Math.max(1, ...M.flatMap(m => m.v)));
    graf.push({
      kind: "matrix", compacta: true, title: "Incidencias por ubicación", cap: `Incidencias reportadas en cada ubicación por ${u}.`,
      cols: L.map((b, i) => (i % (L.length > 16 ? 2 : 1) ? "" : b.x)), legend: e.legend, legendT: `Incidencias en ${u === "hora" ? "esa" : "ese"} ${u}:`,
      rows: M.map(m => ({ l: m.l, cells: m.v.map((k, i) => ({ ...e.celda(k), tip: { h: m.l, s: L[i].h, l: [tipL(k ? incidencias(k) : "Sin incidencias", e.tono(k))] }, sel: k ? `he|tramo|${m.l}¦${L[i].a}¦${L[i].b}¦${L[i].h}` : undefined })) })),
      empty: !H.length,
    });
  }
  const K = grupoS(AB, r => r.categoria);
  graf.push(barrasGrav(G, { title: ahora ? "Las 10 categorías con más incidencias abiertas" : "Las 10 categorías con más incidencias abiertas al cierre del periodo", cap: "Lo que sigue abierto, según su gravedad.", lw: 220, rows: K.slice(0, 10).map(g => filaGrav(G, g.k, g.v, `ab|categoria|${g.k}`)), nota: nota10(K.length, "categorías"), empty: !AB.length, emptyT: sinAb }));
  graf.push(barrasGrav(G, { title: "Tiempo abiertas", cap: "Cuánto tiempo llevan abiertas, según su gravedad.", lw: 140, rows: RANGOS.map(([l, a, b], i) => filaGrav(G, l, AB.filter(r => { const h = (c.fin - r.t) / HORA; return h >= a && h < b; }), `ab|vig|${i}`)), empty: !AB.length, emptyT: sinAb }));
  graf.push({ kind: "h", title: "Incidencias por gravedad y estatus", cap: "Cuántas incidencias hubo de cada gravedad y cuántas siguen abiertas o ya se cerraron.", series: SERIES, lw: 140, rows: [...G].reverse().map(g => filaEst(c, g, H.filter(r => r.grav === g), `he|grav|${g}`)), empty: !H.length });
  const T = grupoS(H, r => r.categoria);
  graf.push(barrasGrav(G, { title: "Las 10 categorías con más incidencias", cap: "Incidencias según su gravedad.", lw: 220, rows: T.slice(0, 10).map(g => filaGrav(G, g.k, g.v, `he|categoria|${g.k}`)), nota: nota10(T.length, "categorías"), empty: !H.length }));
  return { graf, chip, tab: [todas(x, c, H)] };
};

// Personas involucradas en una celda: la primera y "+N" con todas al pasar el mouse
const invCell = (r: Incidencia): Cell => {
  if (!r.inv.length) return cell(NADA);
  const todas = r.inv.map(i => `${i.n} (${i.rol.toLowerCase()})`).join(", ");
  return cell(r.inv[0].n, { v: todas, ...(r.inv.length > 1 ? { chip: { mas: r.inv.length - 1, tip: todas } } : {}) });
};

export const todas = ({ multi }: Ctx, c: Corte, H: Incidencia[]): TableSpec => ({
  id: "todas", title: "Incidencias", short: "Todas",
  cap: "Las incidencias abiertas y las reportadas o cerradas en el periodo, de la más reciente a la más antigua.",
  cols: [{ t: "Folio" }, { t: "Tipo de incidente" }, { t: "Categoría" }, { t: "Gravedad" }, { t: "Accidente" }, { t: "Estatus" }, { t: "Fecha" }, { t: "Cierre" }, ...(multi ? [{ t: "Ubicación" }] : []), { t: "Área" }, { t: "Origen" }, { t: "Reportado por" }, { t: "Personas involucradas" }, { t: "Afectación", r: true }],
  rows: [...H].sort((a, b) => b.t - a.t).map(r => [
    cell(r.folio, B), cell(r.incidente), cell(r.categoria), gravPill(r.grav), r.acc ? cell("Sí", { fw: 600 }) : cell("No", { col: "#64748B" }), estPill(r, c), cell(ymdh(r.t)), cell(c.cerro(r) ? ymdh(r.fin!) : NADA),
    ...(multi ? [cell(r.ubicacion)] : []), cell(r.area), cell(r.origen), cell(r.reporta), invCell(r), monoNada(r.afe),
  ]),
});

// ───── Áreas ─────
const TPAL = ["#2F80ED", "#192A4E", "#0369A1", "#B45309", "#BE185D", "#4D7C0F", "#9F1239", "#475569", "#1E40AF", "#A16207", "#C2410C", "#0E7490", "#7C2D12", "#365314", "#831843", "#3730A3", "#64748B", "#854D0E", "#155E75", "#9D174D"];

const areas = (x: Ctx): Calc => {
  const { c, H, chip, G } = datos(x), { multi } = x, L = grupoS(H, r => r.area), graf: Card[] = [];
  graf.push(barrasGrav(G, { title: "Las 10 áreas con más incidencias", cap: "Incidencias de cada área, según su gravedad.", lw: 210, rows: L.slice(0, 10).map(g => filaGrav(G, g.k, g.v, `he|area|${g.k}`)), nota: nota10(L.length, "áreas"), empty: !H.length }));
  graf.push({
    kind: "tree", title: "Incidencias por área", cap: "Incidencias de cada área.", empty: !L.length,
    items: L.map((g, i) => { const col = TPAL[i % TPAL.length]; return { l: g.k, v: g.v.length, col, tip: { h: g.k, s: `${pct((g.v.length / H.length) * 100)} del total`, l: [tipL(incidencias(g.v.length), col)] }, sel: `he|area|${g.k}` }; }),
  });
  const K = grupoS(H, r => r.categoria).slice(0, 7).map(g => g.k), M = L.map(g => K.map(k => g.v.filter(r => r.categoria === k).length)), e = escala(Math.max(1, ...M.flat()));
  graf.push({
    kind: "matrix", title: "Incidencias por área y categoría", cap: "Cuántas incidencias de cada categoría hubo en cada área, en las 7 categorías con más incidencias.", cols: K, legend: e.legend, empty: !K.length,
    rows: L.map((g, i) => ({ l: g.k, cells: M[i].map((k, j) => ({ ...e.celda(k), ...(k ? { tip: { h: g.k, s: K[j], l: [tipL(incidencias(k), e.tono(k))] }, sel: `he|area_categoria|${g.k}¦${K[j]}` } : {}) })) })),
  });
  // Con varias ubicaciones se agrupa ubicación → área; con una, área → categoría
  const rows: Cell[][] = [], grp: boolean[] = [];
  const fila = (k: string, l: Incidencia[], o = {}) => { const ce = l.filter(c.cerro).length; return [cell(k, o), num(l.length, o), rojo(l.length - ce), num(ce), rojo(l.filter(r => r.grav === "Crítica").length), mon(suma(l, r => r.afe))]; };
  grupoS(H, r => (multi ? r.ubicacion : r.area)).forEach(g => {
    rows.push(fila(g.k, g.v, B)); grp.push(true);
    grupoS(g.v, r => (multi ? r.area : r.categoria)).forEach(h => { rows.push(fila(h.k, h.v)); grp.push(false); });
  });
  return {
    graf, chip,
    tab: [{ id: "area", title: multi ? "Incidencias por ubicación y área" : "Incidencias por área", short: "Área", cap: multi ? "Abre una ubicación para ver sus áreas." : "Abre un área para ver sus categorías.", grp, rows, cols: [{ t: multi ? "Ubicación / área" : "Área / categoría" }, { t: "Reportadas", r: true }, { t: "Abiertas", r: true }, { t: "Cerradas", r: true }, { t: "Críticas", r: true }, { t: "Afectación", r: true }] }],
  };
};

// ───── Tipos de incidente ─────
const incidentes = (x: Ctx): Calc => {
  const { c, H, chip, G } = datos(x), I = grupoS(H, r => r.incidente), O = grupoS(H, r => r.origen), CE = H.filter(c.cerro);
  const T = grupoS(CE, r => r.categoria).map(g => ({ ...g, h: prom(g.v)! })).sort((a, b) => b.h - a.h);
  const rows: Cell[][] = [], grp: boolean[] = [];
  const fila = (k: string, l: Incidencia[], o = {}) => { const ce = l.filter(c.cerro); return [cell(k, o), num(l.length, o), rojo(l.length - ce.length), num(ce.length), durCell(prom(ce)), mon(suma(l, r => r.afe))]; };
  grupoS(H, r => r.categoria).forEach(g => {
    rows.push(fila(g.k, g.v, B)); grp.push(true);
    grupoS(g.v, r => r.incidente).forEach(h => { rows.push(fila(h.k, h.v)); grp.push(false); });
  });
  return {
    chip,
    graf: [
      barrasGrav(G, { title: "Los 10 tipos de incidente más frecuentes", cap: "Veces que se reportó cada tipo, según su gravedad.", lw: 260, rows: I.slice(0, 10).map(g => filaGrav(G, g.k, g.v, `he|incidente|${g.k}`, g.v[0].categoria)), nota: nota10(I.length, "tipos de incidente"), empty: !H.length }),
      barrasGrav(G, { title: "Incidencias por origen", cap: "Dónde se registró cada incidencia, según su gravedad.", lw: 160, rows: O.map(g => filaGrav(G, g.k, g.v, `he|origen|${g.k}`)), empty: !O.length }),
      {
        kind: "h", title: "Las 10 categorías que más tardan en cerrarse", cap: "Cuánto tarda en cerrarse una incidencia de cada categoría.", series: serie("prom", "Tiempo promedio"), fmt: dur, lw: 220, nota: nota10(T.length, "categorías"),
        rows: T.slice(0, 10).map(g => ({ l: g.k, vals: [g.h], sel: `he|categoria|${g.k}`, tip: { h: g.k, s: plural(g.v.length, "cerrada", "cerradas"), l: [tipL(`Tiempo promedio: ${dur(g.h)}`, C.BLUE), tipL(`Más rápida: ${dur(Math.min(...g.v.map(r => r.hrs)))}`), tipL(`Más lenta: ${dur(Math.max(...g.v.map(r => r.hrs)))}`)] } })),
        empty: !T.length, emptyT: CE.length ? undefined : "No se cerraron incidencias en el periodo",
      },
    ],
    tab: [{ id: "incidente", title: "Incidencias por categoría y tipo", short: "Categoría", cap: "Abre una categoría para ver sus tipos de incidente.", grp, rows, cols: [{ t: "Categoría / tipo de incidente" }, { t: "Reportadas", r: true }, { t: "Abiertas", r: true }, { t: "Cerradas", r: true }, { t: "Tiempo promedio de cierre", r: true }, { t: "Afectación", r: true }] }],
  };
};

// ───── Involucrados ─────
// Por persona o por empresa: incidencias distintas, veces en cada rol y afectación como responsable
export type Agregado = { k: string; ids: Set<string>; ppl: Set<string>; tipo: string; emp: string; inc: number; rv: number[]; afe: number; v: Incidencia[] };
export const porInvolucrado = (H: Incidencia[], roles: string[], porEmpresa: boolean): Agregado[] => {
  const m = new Map<string, { k: string; o: { r: Incidencia; rol: string }[]; ids: Set<string>; ppl: Set<string>; tipo: string; emp: string }>();
  H.forEach(r => r.inv.forEach(i => {
    const k = porEmpresa ? i.emp : i.n;
    if (porEmpresa && k === SIN_EMPRESA) return;
    const e = m.get(k) ?? { k, o: [], ids: new Set<string>(), ppl: new Set<string>(), tipo: i.tipo, emp: i.emp };
    e.o.push({ r, rol: i.rol }); e.ids.add(r.id); e.ppl.add(i.n); m.set(k, e);
  }));
  return [...m.values()].map(e => {
    const v = H.filter(r => e.ids.has(r.id)), resp = new Set(e.o.filter(z => z.rol === "Responsable").map(z => z.r.id));
    return { ...e, v, inc: e.ids.size, rv: roles.map(rl => e.o.filter(z => z.rol === rl).length), afe: suma(v.filter(r => resp.has(r.id)), r => r.afe) };
  }).sort((a, b) => b.inc - a.inc || a.k.localeCompare(b.k));
};
export const subInv = (e: Agregado, porEmpresa: boolean) => (porEmpresa ? plural(e.ppl.size, "persona", "personas") : [e.emp === SIN_EMPRESA ? "" : e.emp, e.tipo].filter(Boolean).join(" · "));

const involucrados = (x: Ctx): Calc => {
  const { c, H, chip, G } = datos(x), emp = x.porEmpresa, { roles } = x, L = porInvolucrado(H, roles, emp), dim = emp ? "empresa" : "persona", quien = emp ? "empresas" : "personas";
  const LA = L.filter(e => e.afe > 0).sort((a, b) => b.afe - a.afe), R = grupoS(H, r => r.reporta), iR = roles.indexOf("Responsable");
  const rolTip = (e: Agregado) => roles.map((rl, i) => [rl, e.rv[i]] as const).filter(([, v]) => v).map(([rl, v]) => tipL(`${rl}: ${n(v)}`));
  const rows: Cell[][] = [], grp: boolean[] = [], PE = porInvolucrado(H, roles, false);
  const fila = (e: Agregado, k: string, s: string, o = {}) => [cell(k, o), cell(s), num(e.inc, o), ...e.rv.map((v, i) => (roles[i] === "Responsable" ? rojo(v) : num(v))), monoNada(e.afe)];
  porInvolucrado(H, roles, true).forEach(e => {
    rows.push(fila(e, `${e.k} · ${plural(e.ppl.size, "persona", "personas")}`, "", B)); grp.push(true);
    PE.filter(q => q.emp === e.k).forEach(q => { rows.push(fila(q, q.k, q.tipo)); grp.push(false); });
  });
  // Personas sin empresa registrada, en su propio grupo al final
  const sinE = PE.filter(q => q.emp === SIN_EMPRESA);
  if (sinE.length) {
    const tot = porInvolucrado(H.filter(r => r.inv.some(i => i.emp === SIN_EMPRESA)), roles, false).filter(q => q.emp === SIN_EMPRESA);
    const ids = new Set(tot.flatMap(q => [...q.ids])), v = H.filter(r => ids.has(r.id));
    const agg: Agregado = { k: SIN_EMPRESA, ids, ppl: new Set(tot.map(q => q.k)), tipo: "", emp: SIN_EMPRESA, inc: ids.size, v, rv: roles.map((_, i) => suma(tot, q => q.rv[i])), afe: suma(tot, q => q.afe) };
    rows.push(fila(agg, `${SIN_EMPRESA} · ${plural(agg.ppl.size, "persona", "personas")}`, "", B)); grp.push(true);
    sinE.forEach(q => { rows.push(fila(q, q.k, q.tipo)); grp.push(false); });
  }
  return {
    chip,
    graf: [
      {
        kind: "h", title: emp ? "Las 10 empresas con más incidencias" : "Las 10 personas con más incidencias", cap: `Incidencias en las que aparece, con cualquier rol.`, series: serie("inc", "Incidencias"), lw: 210,
        rows: L.slice(0, 10).map(e => ({ l: e.k, sub: subInv(e, emp), vals: [e.inc], sel: `he|${dim}|${e.k}`, tip: { h: e.k, s: subInv(e, emp), tt: incidencias(e.inc), l: rolTip(e) } })),
        nota: nota10(L.length, quien), empty: !L.length, emptyT: H.length ? "No se registraron personas involucradas" : undefined,
      },
      {
        kind: "h", title: emp ? "Las 10 empresas con más afectación patrimonial" : "Las 10 personas con más afectación patrimonial", cap: "Afectación de las incidencias donde aparece como responsable.", series: serie("afe", "Afectación"), fmt: money, lw: 210, nota: nota10(LA.length, quien),
        rows: LA.slice(0, 10).map(e => ({ l: e.k, sub: subInv(e, emp), vals: [e.afe], sel: `rs|${dim}|${e.k}`, tip: { h: e.k, s: subInv(e, emp), l: [tipL(`Afectación: ${money(e.afe)}`, C.BLUE), tipL(`Veces como responsable: ${n(iR < 0 ? 0 : e.rv[iR])}`)] } })),
        empty: !LA.length, emptyT: "Sin afectación patrimonial en el periodo",
      },
      {
        kind: "h", title: "Las 10 personas que más reportan", cap: "Incidencias que registró cada persona.", series: serie("rep", "Reportadas"), lw: 210, nota: nota10(R.length, "personas"), empty: !H.length,
        rows: R.slice(0, 10).map(g => ({ l: g.k, vals: [g.v.length], sel: `he|reporta|${g.k}`, tip: { h: g.k, tt: incidencias(g.v.length), l: [tipL(`Abiertas: ${n(g.v.filter(r => !c.cerro(r)).length)}`), tipL(`Críticas: ${n(g.v.filter(r => r.grav === "Crítica").length)}`)] } })),
      },
    ],
    tab: [
      { id: "inv", title: "Incidencias por empresa y persona", short: "Involucrados", cap: "Abre una empresa para ver a sus personas.", grp, rows, cols: [{ t: "Empresa / persona" }, { t: "Tipo de persona" }, { t: "Incidencias", r: true }, ...roles.map(t => ({ t, r: true })), { t: "Afectación como responsable", r: true }] },
      { id: "reporta", title: "Quién reporta", short: "Quién reporta", cap: "Incidencias que registró cada persona.", cols: [{ t: "Reportado por" }, { t: "Incidencias", r: true }, { t: "Abiertas", r: true }, ...G.map(t => ({ t, r: true }))], rows: R.map(g => [cell(g.k, B), num(g.v.length, B), rojo(g.v.filter(r => !c.cerro(r)).length), ...G.map(gr => num(g.v.filter(r => r.grav === gr).length))]) },
    ],
  };
};

// ───── Afectación patrimonial ─────
const afectacion = (x: Ctx): Calc => {
  const { c, H, chip } = datos(x), { multi } = x, A = H.filter(r => r.afe > 0), { L, u } = tramos(x.p);
  const por = (f: (r: Incidencia) => string | undefined) => grupoS(A, f).map(g => ({ ...g, m: suma(g.v, q => q.afe) })).sort((a, b) => b.m - a.m);
  const barras = (title: string, cap: string, Q: ReturnType<typeof por>, quien: string, dim: string): HCard => ({
    kind: "h", title, cap, series: serie("afe", "Afectación"), fmt: money, lw: 220, nota: nota10(Q.length, quien), empty: !Q.length, emptyT: "Sin afectación patrimonial en el periodo",
    rows: Q.slice(0, 10).map(g => ({ l: g.k, vals: [g.m], sel: `af|${dim}|${g.k}`, tip: { h: g.k, s: incidencias(g.v.length), l: [tipL(`Afectación: ${money(g.m)}`, C.BLUE), tipL(`Promedio por incidencia: ${money(g.m / g.v.length)}`)] } })),
  });
  const K = por(q => q.categoria), graf: Card[] = [
    {
      kind: "l", title: `Afectación patrimonial por ${u}`, cap: `Lo que se perdió en las incidencias de cada ${u}.`, series: serie("afe", "Afectación"), fmt: v => (v >= 1e3 ? `$${Math.round(v / 1e3)} mil` : money(v)), empty: !A.length,
      pts: L.map(b => { const l = A.filter(q => q.t >= b.a && q.t < b.b), v = suma(l, q => q.afe); return { x: b.x, wk: b.wk, v, tip: { h: b.h, l: [tipL(`Afectación: ${money(v)}`, C.BLUE), tipL(`Incidencias con afectación: ${n(l.length)}`)] } }; }),
    },
    barras("Las 10 categorías con más afectación patrimonial", "Lo que se perdió en cada categoría.", K, "categorías", "categoria"),
    barras("Las 10 áreas con más afectación patrimonial", "Lo que se perdió en cada área.", por(q => q.area), "áreas", "area"),
  ];
  if (multi) graf.push(barras("Las 10 ubicaciones con más afectación patrimonial", "Lo que se perdió en cada ubicación.", por(q => q.ubicacion), "ubicaciones", "ubicacion"));
  const r = true;
  return {
    graf, chip,
    tab: [
      { id: "afe_cat", title: "Afectación patrimonial por categoría", short: "Categoría", cap: "Lo que se perdió en cada categoría.", cols: [{ t: "Categoría" }, { t: "Incidencias con afectación", r }, { t: "Afectación", r }, { t: "Promedio", r }, { t: "Mayor afectación", r }], rows: K.map(g => [cell(g.k, B), num(g.v.length, B), mon(g.m, B), mon(g.m / g.v.length), mon(Math.max(...g.v.map(q => q.afe)))]) },
      {
        id: "afe_inc", title: "Incidencias con afectación", short: "Con afectación", cols: [{ t: "Folio" }, { t: "Tipo de incidente" }, { t: "Categoría" }, { t: "Gravedad" }, { t: "Fecha" }, { t: "Área" }, ...(multi ? [{ t: "Ubicación" }] : []), { t: "Estatus" }, { t: "Afectación", r }],
        rows: [...A].sort((a, b) => b.afe - a.afe).map(q => [cell(q.folio, B), cell(q.incidente), cell(q.categoria), cell(q.grav, { col: GC[q.grav]?.fg, fw: 600 }), cell(ymdh(q.t)), cell(q.area), ...(multi ? [cell(q.ubicacion)] : []), estPill(q, c), mon(q.afe)]),
      },
    ],
  };
};

const TABS = { resumen, areas, incidentes, involucrados, afectacion };
export const calcular = (x: Ctx): Calc => TABS[x.tab](x);
