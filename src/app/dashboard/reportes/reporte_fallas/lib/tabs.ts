// Gráficas y tablas de cada pestaña del reporte de fallas.
// `sel` de cada fila = "alcance|dimensión|valor" (ver lib/paneles.ts): alcance he = fallas del
// periodo, ab = abiertas, af = con costo.
import type { Card, HCard, LCard, MatrixCard } from "../../components/shared/graficas/tipos";
import type { Cell, TableSpec } from "../../components/shared/tabla/tipos";
import { HORA, dur, money, n, pct, plural, suma, uniq } from "../../components/shared/formato";
import { AreaInsp, B, C, NADA, SERIES, calDe, calPill, cell, costoCell, escala, estPill, fallas, filaEst, nota10, num, porArea, rojo, serie, tipL } from "./cards";
import { Corte, Ctx, Falla, SIN_EMPRESA, conEst, corte, grupoS, inspeccionesDe, tramos, ymd, ymdh } from "./core";

export type Calc = { graf: Card[]; tab: TableSpec[]; chip: string };

const prom = (l: Falla[]) => (l.length ? suma(l, r => r.hrs) / l.length : null);
const durCell = (h: number | null) => (h === null ? cell(NADA) : cell(dur(h), { v: h }));
const datos = (x: Ctx) => { const c = corte(x); return { c, H: conEst(c.hechos, c, x.F.est), chip: fallas(c.hechos.length) }; };
export const RANGOS: [string, number, number][] = [["Menos de 1 día", 0, 24], ["1 a 3 días", 24, 72], ["3 a 7 días", 72, 168], ["Más de 7 días", 168, Infinity]];

// ───── Resumen ─────
const resumen = (x: Ctx): Calc => {
  const { c, H, chip } = datos(x), { p, multi, F } = x, { L, u } = tramos(p);
  const AB = conEst(c.abiertos, c, F.est), ahora = p.end >= p.ahora, sinAb = "No hay fallas abiertas";
  // Las resueltas de cada día no dependen del filtro de abiertas
  const CER = c.cerrados, graf: Card[] = [];
  const filas = L.map(b => ({ b, re: H.filter(r => r.t >= b.a && r.t < b.b), ce: CER.filter(r => r.fin! >= b.a && r.fin! < b.b) }));
  graf.push({
    kind: "l", title: `Fallas por ${u}`, cap: `Fallas reportadas contra resueltas de cada ${u}.`, fmt: n,
    series: [...serie("rep", "Reportadas"), ...serie("res", "Resueltas", C.GREEN)],
    pts: filas.map(({ b, re, ce }) => ({ x: b.x, wk: b.wk, v: re.length, vs: [re.length, ce.length], tip: { h: b.h, l: [tipL(`Reportadas: ${n(re.length)}`, C.BLUE), tipL(`Resueltas: ${n(ce.length)}`, C.GREEN)] } })),
    empty: !H.length && !CER.length,
  });
  if (multi) {
    const M = x.ubics.map(l => ({ l, v: filas.map(d => d.re.filter(r => r.ubicacion === l).length) })).sort((a, b) => suma(b.v, k => k) - suma(a.v, k => k) || a.l.localeCompare(b.l));
    const e = escala(Math.max(1, ...M.flatMap(m => m.v)));
    graf.push({
      kind: "matrix", compacta: true, title: "Fallas por ubicación", cap: `Fallas reportadas en cada ubicación por ${u}.`,
      cols: L.map((b, i) => (i % (L.length > 16 ? 2 : 1) ? "" : b.x)), legend: e.legend, legendT: `Fallas en ${u === "hora" ? "esa" : "ese"} ${u}:`,
      rows: M.map(m => ({ l: m.l, cells: m.v.map((k, i) => ({ ...e.celda(k), tip: { h: m.l, s: L[i].h, l: [tipL(k ? fallas(k) : "Sin fallas", e.tono(k))] }, sel: k ? `he|tramo|${m.l}¦${L[i].a}¦${L[i].b}¦${L[i].h}` : undefined })) })),
      empty: !H.length,
    });
  }
  const T = grupoS(AB, r => r.tipo), cierre = ahora ? "" : " al cierre del periodo";
  graf.push({ kind: "h", title: T.length > 10 ? `Los 10 tipos de fallas con más casos abiertos${cierre}` : `Tipos de fallas con casos abiertos${cierre}`, cap: "Fallas que siguen abiertas; cada tipo de falla agrupa varias categorías.", series: SERIES, lw: 260, rows: T.slice(0, 10).map(g => filaEst(c, g.k, g.v, `ab|tipo|${g.k}`)), nota: nota10(T.length, "tipos de falla"), empty: !AB.length, emptyT: sinAb });
  graf.push({ kind: "h", title: "Tiempo abiertas", cap: "Cuánto tiempo llevan sin resolverse.", series: SERIES, lw: 140, rows: RANGOS.map(([l, a, b], i) => filaEst(c, l, AB.filter(r => { const h = (c.fin - r.t) / HORA; return h >= a && h < b; }), `ab|vig|${i}`)), empty: !AB.length, emptyT: sinAb });
  const K = grupoS(H, r => r.categoria);
  graf.push({ kind: "h", title: "Las 10 categorías con más fallas", cap: "Fallas de cada categoría de objeto.", series: SERIES, lw: 240, rows: K.slice(0, 10).map(g => filaEst(c, g.k, g.v, `he|categoria|${g.k}`)), nota: nota10(K.length, "categorías"), empty: !K.length });
  return { graf, chip, tab: [todas(x, c, H)] };
};

const todas = ({ multi }: Ctx, c: Corte, H: Falla[]): TableSpec => ({
  id: "todas", title: "Fallas", short: "Todas",
  cols: [{ t: "Folio" }, { t: "Objeto" }, { t: "Categoría" }, { t: "Tipo de falla" }, { t: "Estatus" }, { t: "Fecha" }, { t: "Resolución" }, ...(multi ? [{ t: "Ubicación" }] : []), { t: "Área" }, { t: "Reportado por" }, { t: "Responsable" }, { t: "Costo de reparación", r: true }],
  rows: [...H].sort((a, b) => b.t - a.t).map(r => [
    cell(r.folio, B), cell(r.objeto), cell(r.categoria || NADA), cell(r.tipo), estPill(r, c), cell(ymdh(r.t)), cell(c.cerro(r) ? ymdh(r.fin!) : NADA),
    ...(multi ? [cell(r.ubicacion)] : []), cell(r.area), cell(r.reporta), cell(r.responsable), costoCell([r]),
  ]),
});

// ───── Áreas ─────
const TPAL = ["#2F80ED", "#192A4E", "#0369A1", "#B45309", "#BE185D", "#4D7C0F", "#9F1239", "#475569", "#1E40AF", "#A16207", "#C2410C", "#0E7490", "#7C2D12", "#365314", "#831843", "#3730A3", "#64748B", "#854D0E", "#155E75", "#9D174D"];

const areas = (x: Ctx): Calc => {
  const { c, H, chip } = datos(x), { multi } = x, L = grupoS(H, r => r.area), graf: Card[] = [];
  graf.push({
    kind: "tree", title: "Fallas por área", cap: "Fallas de cada área.", empty: !L.length,
    items: L.map((g, i) => { const col = TPAL[i % TPAL.length]; return { l: g.k, v: g.v.length, col, tip: { h: g.k, s: `${pct((g.v.length / H.length) * 100)} del total`, l: [tipL(fallas(g.v.length), col)] }, sel: `he|area|${g.k}` }; }),
  });
  const K = grupoS(H, r => r.categoria).slice(0, 7).map(g => g.k), M = L.map(g => K.map(k => g.v.filter(r => r.categoria === k).length)), e = escala(Math.max(1, ...M.flat()));
  graf.push({
    kind: "matrix", title: "Fallas por área y categoría", cap: "Cuántas fallas hubo en cada área, en las 7 categorías con más fallas.", cols: K, legend: e.legend, empty: !K.length,
    rows: L.map((g, i) => ({ l: g.k, cells: M[i].map((k, j) => ({ ...e.celda(k), ...(k ? { tip: { h: g.k, s: K[j], l: [tipL(fallas(k), e.tono(k))] }, sel: `he|area_categoria|${g.k}¦${K[j]}` } : {}) })) })),
  });
  if (multi) {
    const U = grupoS(H, r => r.ubicacion);
    graf.push({ kind: "h", title: "Las 10 ubicaciones con más fallas", cap: "Fallas de cada ubicación.", series: SERIES, lw: 210, rows: U.slice(0, 10).map(g => filaEst(c, g.k, g.v, `he|ubicacion|${g.k}`)), nota: nota10(U.length, "ubicaciones"), empty: !H.length });
  }
  // Con varias ubicaciones se agrupa ubicación → área; con una, área → categoría
  const rows: Cell[][] = [], grp: boolean[] = [];
  const fila = (k: string, l: Falla[], o = {}) => { const ce = l.filter(c.cerro).length; return [cell(k, o), num(l.length, o), rojo(l.length - ce), num(ce), costoCell(l)]; };
  grupoS(H, r => (multi ? r.ubicacion : r.area)).forEach(g => {
    rows.push(fila(g.k, g.v, B)); grp.push(true);
    grupoS(g.v, r => (multi ? r.area : r.categoria)).forEach(h => { rows.push(fila(h.k, h.v)); grp.push(false); });
  });
  return {
    graf, chip,
    tab: [{ id: "area", title: multi ? "Fallas por ubicación y área" : "Fallas por área", short: "Área", grp, rows, cols: [{ t: multi ? "Ubicación / área" : "Área / categoría" }, { t: "Reportadas", r: true }, { t: "Abiertas", r: true }, { t: "Resueltas", r: true }, { t: "Costo de reparación", r: true }] }],
  };
};

// ───── Objetos ─────
const objetos = (x: Ctx): Calc => {
  const { c, H, chip } = datos(x), O = grupoS(H, r => r.objeto), CE = H.filter(c.cerro);
  const T = grupoS(CE, r => r.categoria).map(g => ({ ...g, h: prom(g.v)! })).sort((a, b) => b.h - a.h);
  const rows: Cell[][] = [], grp: boolean[] = [];
  const fila = (k: string, l: Falla[], cat: string, o = {}) => { const ce = l.filter(c.cerro); return [cell(k, o), cell(cat), num(l.length, o), rojo(l.length - ce.length), num(ce.length), durCell(prom(ce)), costoCell(l)]; };
  grupoS(H, r => r.tipo).forEach(g => {
    rows.push(fila(g.k, g.v, "", B)); grp.push(true);
    grupoS(g.v, r => r.objeto).forEach(h => { rows.push(fila(h.k, h.v, h.v[0].categoria || NADA)); grp.push(false); });
  });
  return {
    chip,
    graf: [
      { kind: "h", title: "Los 10 objetos con más fallas", cap: "Veces que se reportó una falla en cada objeto.", series: SERIES, lw: 280, rows: O.slice(0, 10).map(g => filaEst(c, g.k, g.v, `he|objeto|${g.k}`, g.v[0].categoria)), nota: nota10(O.length, "objetos"), empty: !H.length },
      {
        kind: "h", title: "Las 10 categorías que más tardan en resolverse", cap: "Cuánto tarda en resolverse una falla de cada categoría.", series: serie("prom", "Tiempo promedio"), fmt: dur, lw: 240, nota: nota10(T.length, "categorías"),
        rows: T.slice(0, 10).map(g => ({ l: g.k, vals: [g.h], sel: `he|categoria|${g.k}`, tip: { h: g.k, s: plural(g.v.length, "resuelta", "resueltas"), l: [tipL(`Tiempo promedio: ${dur(g.h)}`, C.BLUE), tipL(`Más rápida: ${dur(Math.min(...g.v.map(r => r.hrs)))}`), tipL(`Más lenta: ${dur(Math.max(...g.v.map(r => r.hrs)))}`)] } })),
        empty: !T.length, emptyT: CE.length ? undefined : "No se resolvieron fallas en el periodo",
      },
    ],
    tab: [{ id: "objeto", title: "Fallas por tipo y objeto", short: "Tipo y objeto", grp, rows, cols: [{ t: "Tipo de falla / objeto" }, { t: "Categoría" }, { t: "Reportadas", r: true }, { t: "Abiertas", r: true }, { t: "Resueltas", r: true }, { t: "Tiempo promedio de resolución", r: true }, { t: "Costo de reparación", r: true }] }],
  };
};

// ───── Inspecciones ─────
// Áreas conocidas (de fallas e inspecciones) que entran en los filtros: contra ellas se mide el avance
export const areasConocidas = ({ fallas, insp, F, multi }: Ctx) =>
  uniq([...fallas, ...insp].filter(r => (!multi || !F.f.ubicacion.length || F.f.ubicacion.includes(r.ubicacion)) && (!F.f.area.length || F.f.area.includes(r.area))).map(r => `${r.ubicacion}¦${r.area}`));
export const inspeccionadas = (I: { ubicacion: string; area: string }[]) => uniq(I.map(i => `${i.ubicacion}¦${i.area}`)).length;

const inspecciones = (x: Ctx): Calc => {
  const { p, multi } = x, I = inspeccionesDe(x, p), todasA = areasConocidas(x), { L, u } = tramos(p), graf: Card[] = [];
  // Sin ninguna inspección cargada no se puede afirmar que "no hubo": queda el mensaje general
  const vacia = { empty: !I.length, emptyT: x.insp.length ? "No hubo inspecciones en el periodo" : undefined };
  const BL = L.filter(b => b.a < p.ahora), acum = u === "hora" || u === "día", fp = (v: number) => `${Math.round(v)}%`;
  const en = (b: { a: number; b: number }, ub?: string) => I.filter(i => (!ub || i.ubicacion === ub) && i.t >= (acum ? p.ini : b.a) && i.t < b.b);
  const avance = (b: { a: number; b: number }, ub?: string) => {
    const tot = todasA.filter(k => !ub || k.startsWith(`${ub}¦`)).length;
    return tot ? (inspeccionadas(en(b, ub)) / tot) * 100 : 0;
  };
  if (multi) {
    const U = x.ubics.filter(k => !x.F.f.ubicacion.length || x.F.f.ubicacion.includes(k));
    const tono = (v: number | null) => (v === null ? C.GRIS : v >= 90 ? "#DCFCE7" : v >= 75 ? "rgba(245,158,11,.14)" : "#FEE2E2");
    const tinta = (v: number) => (v >= 90 ? "#166534" : v >= 75 ? "#92400E" : "#991B1B");
    const matriz = (title: string, cap: string, lab: string, val: (b: { a: number; b: number }, ub: string) => number | null, abre: boolean): MatrixCard => ({
      kind: "matrix", compacta: true, title, cap, ...vacia, cols: BL.map((b, i) => (i % (BL.length > 16 ? 2 : 1) ? "" : b.x)), legendT: `${lab}:`,
      legend: [{ t: "Sin inspección", col: C.GRIS }, { t: "90–100%", col: tono(90) }, { t: "75–89%", col: tono(75) }, { t: "Menos de 75%", col: tono(0) }],
      rows: U.map(ub => { const vs = BL.map(b => val(b, ub)), ok = vs.filter((v): v is number => v !== null); return { ub, vs, m: ok.length ? suma(ok, v => v) / ok.length : 101 }; })
        .sort((a, b) => a.m - b.m || a.ub.localeCompare(b.ub))
        .map(({ ub, vs }) => ({ l: ub, cells: vs.map((v, i) => { const ult = abre && v !== null ? en(BL[i], ub).sort((a, b) => b.t - a.t)[0] : undefined; return { bg: tono(v), ...(v === null ? {} : { v: Math.round(v), fg: tinta(v) }), tip: { h: ub, s: BL[i].h, l: [tipL(v === null ? "Sin inspecciones" : `${lab}: ${pct(v)}`, tono(v))] }, sel: ult && `insp|${ult.id}` }; }) })),
    });
    graf.push(matriz("Calificación de inspecciones por ubicación", `Calificación promedio de las inspecciones de cada ubicación por ${u}.`, "Calificación", (b, ub) => calDe(en(b, ub)), true));
    graf.push(matriz("Avance de inspecciones por ubicación", "Porcentaje de áreas inspeccionadas en cada ubicación.", "Áreas inspeccionadas", avance, false));
  } else {
    const linea = (title: string, cap: string, s: LCard["series"], pts: LCard["pts"]): LCard => ({ kind: "l", title, cap, fmt: fp, series: s, pts, ...vacia });
    const con = BL.map(b => ({ b, k: I.filter(i => i.t >= b.a && i.t < b.b).length })).filter(d => d.k);
    graf.push(linea("Calificación de inspecciones", `Calificación promedio de las inspecciones por ${u}.`, serie("cal", "Calificación"), con.map(({ b, k }) => { const v = calDe(en(b)) ?? 0; return { x: b.x, wk: b.wk, v, tip: { h: b.h, s: plural(k, "inspección", "inspecciones"), l: [tipL(`Calificación: ${pct(v)}`, C.BLUE)] } }; })));
    graf.push(linea("Avance de inspecciones", `Porcentaje de áreas inspeccionadas, ${acum ? "acumulado desde el inicio del periodo" : `de cada ${u}`}.`, serie("av", "Áreas inspeccionadas", C.GREEN), BL.map(b => { const v = avance(b); return { x: b.x, wk: b.wk, v, tip: { h: b.h, l: [tipL(`Áreas inspeccionadas: ${pct(v)}`, C.GREEN)] } }; })));
  }
  const A = porArea(I), sub = (g: AreaInsp) => (multi ? g.ubicacion : undefined);
  graf.push({
    kind: "h", title: "Las 10 áreas con mayor índice de fallas", cap: "Fallas detectadas por cada 100 puntos revisados.", series: serie("idx", "Índice de fallas", C.RED), fmt: pct, lw: 220, nota: nota10(A.length, "áreas"), ...vacia,
    rows: A.slice(0, 10).map(g => ({ l: g.area, sub: sub(g), vals: [g.idx], sel: multi ? `he|area_ubicacion|${g.k}` : `he|area|${g.area}`, tip: { h: g.area, s: sub(g), tt: plural(g.v.length, "inspección", "inspecciones"), l: [tipL(`Índice de fallas: ${pct(g.idx)}`, C.RED), tipL(`Calificación promedio: ${pct(g.cal)}`), tipL(`Fallas detectadas: ${n(g.nf)}`)] } })),
  });
  const ub = multi ? [{ t: "Ubicación" }] : [], r = true;
  return {
    graf, chip: plural(I.length, "inspección", "inspecciones"),
    tab: [
      {
        id: "insp", title: "Inspecciones", short: "Inspecciones",
        cols: [{ t: "Fecha" }, ...ub, { t: "Área" }, { t: "Encargado del área" }, { t: "Inspector" }, { t: "Puntos revisados", r }, { t: "Aciertos", r }, { t: "Fallas", r }, { t: "Calificación", r }],
        rows: [...I].sort((a, b) => b.t - a.t).map(i => [cell(ymdh(i.t), B), ...(multi ? [cell(i.ubicacion)] : []), cell(i.area), cell(i.encargado), cell(i.inspector), num(i.puntos), num(i.puntos - i.fallas), rojo(i.fallas), calPill(i.cal)]),
      },
      {
        id: "insp_area", title: "Calificación por área", short: "Área",
        cols: [{ t: "Área" }, ...ub, { t: "Inspecciones", r }, { t: "Puntos revisados", r }, { t: "Fallas", r }, { t: "Índice de fallas", r }, { t: "Calificación promedio", r }, { t: "Máxima", r }, { t: "Mínima", r }, { t: "Última inspección" }],
        rows: A.map(g => {
          const cs = g.v.map(i => i.cal), mx = Math.max(...cs), mn = Math.min(...cs);
          return [cell(g.area, B), ...(multi ? [cell(g.ubicacion)] : []), num(g.v.length), num(g.pts), rojo(g.nf), cell(pct(g.idx), { v: g.idx }), calPill(g.cal), cell(pct(mx), { v: mx }), cell(pct(mn), { v: mn }), cell(ymd(Math.max(...g.v.map(i => i.t))))];
        }),
      },
    ],
  };
};

// ───── Responsables ─────
// Fallas por responsable o por empresa, con cuántas resolvió y cuánto tarda
const porResp = (H: Falla[], c: Corte, porEmpresa: boolean) =>
  grupoS(H, r => (porEmpresa ? r.empresa : r.responsable)).map(g => {
    const ce = g.v.filter(c.cerro), personas = uniq(g.v.map(r => r.responsable)).length;
    return { ...g, personas, cer: ce.length, pen: g.v.length - ce.length, h: prom(ce), sub: porEmpresa ? plural(personas, "responsable", "responsables") : perfil(g.v[0]) };
  });
// "Empresa · departamento" de quien atiende; la empresa solo si está registrada
export const perfil = (r: Falla) => [r.empresa === SIN_EMPRESA ? "" : r.empresa, r.responsable_departamento].filter(Boolean).join(" · ");

const responsables = (x: Ctx): Calc => {
  const { c, H, chip } = datos(x), emp = x.porEmpresa, L = porResp(H, c, emp), dim = emp ? "empresa" : "responsable", quien = emp ? "empresas" : "responsables";
  const T = L.filter(e => e.h !== null).sort((a, b) => b.h! - a.h!), R = grupoS(H, r => r.reporta);
  const rows: Cell[][] = [], grp: boolean[] = [];
  const fila = (e: (typeof L)[number], k: string, s: string, o = {}) => [cell(k, o), cell(s), num(e.v.length, o), rojo(e.pen), num(e.cer), durCell(e.h), costoCell(e.v)];
  porResp(H, c, true).forEach(e => {
    rows.push(fila(e, `${e.k} · ${e.sub}`, "", B)); grp.push(true);
    porResp(e.v, c, false).forEach(q => { rows.push(fila(q, q.k, q.v[0].responsable_departamento || NADA)); grp.push(false); });
  });
  const asignadas: HCard = {
    kind: "h", title: emp ? "Las 10 empresas con más fallas asignadas" : "Los 10 responsables con más fallas asignadas", cap: "Fallas que tiene asignadas para atender.", series: SERIES, lw: 220,
    rows: L.slice(0, 10).map(e => filaEst(c, e.k, e.v, `he|${dim}|${e.k}`, e.sub)), nota: nota10(L.length, quien), empty: !L.length,
  };
  return {
    chip,
    graf: [
      asignadas,
      {
        kind: "h", title: T.length > 10 ? (emp ? "Las 10 empresas que más tardan en resolver" : "Los 10 responsables que más tardan en resolver") : `Tiempo promedio de resolución por ${dim}`, cap: "Cuánto tarda en resolver las fallas que tiene asignadas.", series: serie("prom", "Tiempo promedio"), fmt: dur, lw: 220, nota: nota10(T.length, quien),
        rows: T.slice(0, 10).map(e => ({ l: e.k, sub: e.sub, vals: [e.h!], sel: `he|${dim}|${e.k}`, tip: { h: e.k, s: plural(e.cer, "resuelta", "resueltas"), l: [tipL(`Tiempo promedio: ${dur(e.h!)}`, C.BLUE)] } })),
        empty: !T.length, emptyT: "No se resolvieron fallas en el periodo",
      },
      {
        kind: "h", title: "Las 10 personas que más reportan", cap: "Fallas que registró cada persona.", series: serie("rep", "Reportadas"), lw: 210, nota: nota10(R.length, "personas"), empty: !H.length,
        rows: R.slice(0, 10).map(g => { const s = g.v[0].reporta_departamento || undefined; return { l: g.k, sub: s, vals: [g.v.length], sel: `he|reporta|${g.k}`, tip: { h: g.k, s, tt: fallas(g.v.length), l: [tipL(`Abiertas: ${n(g.v.filter(r => !c.cerro(r)).length)}`)] } }; }),
      },
    ],
    tab: [
      { id: "resp", title: "Fallas por empresa y responsable", short: "Responsables", grp, rows, cols: [{ t: "Empresa / responsable" }, { t: "Perfil" }, { t: "Asignadas", r: true }, { t: "Abiertas", r: true }, { t: "Resueltas", r: true }, { t: "Tiempo promedio de resolución", r: true }, { t: "Costo de reparación", r: true }] },
      { id: "reporta", title: "Quién reporta", short: "Quién reporta", cols: [{ t: "Reportado por" }, { t: "Reportadas", r: true }, { t: "Abiertas", r: true }, { t: "Resueltas", r: true }], rows: R.map(g => { const ce = g.v.filter(c.cerro).length; return [cell(g.k, B), num(g.v.length, B), rojo(g.v.length - ce), num(ce)]; }) },
    ],
  };
};

// ───── Costo de reparación ─────
const costo = (x: Ctx): Calc => {
  const { c, H, chip } = datos(x), { multi } = x, A = H.filter(r => r.costo), { L, u } = tramos(x.p), r = true;
  const por = (f: (r: Falla) => string | undefined) => grupoS(A, f).map(g => ({ ...g, m: suma(g.v, q => q.costo ?? 0) })).sort((a, b) => b.m - a.m);
  const barras = (title: string, cap: string, G: ReturnType<typeof por>, quien: string, dim: string): HCard => ({
    kind: "h", title, cap, series: serie("costo", "Costo"), fmt: money, lw: 240, nota: nota10(G.length, quien), empty: !G.length, emptyT: "Sin costos de reparación en el periodo",
    rows: G.slice(0, 10).map(g => ({ l: g.k, vals: [g.m], sel: `af|${dim}|${g.k}`, tip: { h: g.k, s: fallas(g.v.length), l: [tipL(`Costo: ${money(g.m)}`, C.BLUE), tipL(`Promedio por falla: ${money(g.m / g.v.length)}`)] } })),
  });
  const K = por(q => q.categoria), graf: Card[] = [
    {
      kind: "l", title: `Costo de reparación por ${u}`, cap: `Lo que costó reparar las fallas de cada ${u}.`, series: serie("costo", "Costo"), fmt: v => (v >= 1e3 ? `$${Math.round(v / 1e3)} mil` : money(v)), empty: !A.length,
      pts: L.map(b => { const l = A.filter(q => q.t >= b.a && q.t < b.b), v = suma(l, q => q.costo ?? 0); return { x: b.x, wk: b.wk, v, tip: { h: b.h, l: [tipL(`Costo: ${money(v)}`, C.BLUE), tipL(`Fallas con costo: ${n(l.length)}`)] } }; }),
    },
    barras("Las 10 categorías con mayor costo", "Lo que costó reparar las fallas de cada categoría.", K, "categorías", "categoria"),
    barras("Los 10 objetos con mayor costo", "Lo que costó reparar cada objeto.", por(q => q.objeto), "objetos", "objeto"),
    barras("Las 10 áreas con mayor costo", "Lo que costó reparar las fallas de cada área.", por(q => q.area), "áreas", "area"),
  ];
  if (multi) graf.push(barras("Las 10 ubicaciones con mayor costo", "Lo que costó reparar las fallas de cada ubicación.", por(q => q.ubicacion), "ubicaciones", "ubicacion"));
  const mon = (v: number, o = {}) => cell(money(v), { ...o, v });
  return {
    graf, chip,
    tab: [
      { id: "costo_cat", title: "Costo de reparación por categoría", short: "Categoría", cols: [{ t: "Categoría" }, { t: "Fallas con costo", r }, { t: "Costo de reparación", r }, { t: "Promedio por falla", r }, { t: "Mayor costo", r }], rows: K.map(g => [cell(g.k, B), num(g.v.length, B), mon(g.m, B), mon(g.m / g.v.length), mon(Math.max(...g.v.map(q => q.costo ?? 0)))]) },
      {
        id: "costo_falla", title: "Fallas con costo", short: "Con costo", cols: [{ t: "Folio" }, { t: "Objeto" }, { t: "Categoría" }, { t: "Fecha" }, { t: "Área" }, ...(multi ? [{ t: "Ubicación" }] : []), { t: "Responsable" }, { t: "Estatus" }, { t: "Costo de reparación", r }],
        rows: [...A].sort((a, b) => (b.costo ?? 0) - (a.costo ?? 0)).map(q => [cell(q.folio, B), cell(q.objeto), cell(q.categoria || NADA), cell(ymdh(q.t)), cell(q.area), ...(multi ? [cell(q.ubicacion)] : []), cell(q.responsable), estPill(q, c), mon(q.costo ?? 0)]),
      },
    ],
  };
};

const TABS = { resumen, areas, objetos, inspecciones, responsables, costo };
export const calcular = (x: Ctx): Calc => TABS[x.tab](x);
