// Contenido de los paneles del reporte de fallas: el resumen de la pestaña y el detalle que se
// abre al hacer clic. Datos puros; los pinta components/shared/drawer/Panel.tsx.
import type * as T from "../../components/shared/drawer/tipos";
import type { Avance, Barra, Dato } from "../../components/shared/drawer/tipos";
import { HORA, dur, f1, lapso, money, n, pct, plural, suma } from "../../components/shared/formato";
import { C, EC, NADA, TX, calDe, costoTxt, fallas, porArea, tonoCal } from "./cards";
import { Corte, Ctx, F0, Falla, FKey, Filtros, Inspeccion, PREV_TXT, Tab, anterior, conEst, corte, estatus, fecha, grupoS, inspeccionesDe, ymdh } from "./core";
import { RANGOS, areasConocidas, inspeccionadas, perfil } from "./tabs";

// Qué detalle se abre. lista: arg = "alcance|dimensión|valor" (el `sel` de las gráficas)
export type PanelRef = { tipo: "lista" | "insp" | "falla"; arg: string };
export const refDe = (sel: string): PanelRef => (sel.startsWith("insp|") ? { tipo: "insp", arg: sel.slice(5) } : { tipo: "lista", arg: sel });

// "Ver Todos": filtros con los que se abre la tabla de fallas
export type VerTodos = Partial<Omit<Filtros, "f">> & { f: Filtros["f"] };

export type { Barra };
export type Renglon = T.Renglon<PanelRef>;
export type Item = T.Item<PanelRef>;
export type Seccion = T.Seccion<PanelRef, VerTodos>;
export type PanelSpec = T.PanelSpec<PanelRef, VerTodos>;

// Pestañas que abren con su resumen a la derecha
export const RESUMEN: Partial<Record<Tab, string>> = { resumen: "Resumen de fallas", inspecciones: "Resumen de inspecciones", costo: "Resumen de costos" };

const signo = (d: number) => (d > 0 ? "+" : d < 0 ? "−" : "±");
const top5 = (todos: { k: string; v: unknown[] }[]): Barra[] => {
  const tot = suma(todos, g => g.v.length), max = Math.max(1, ...todos.map(g => g.v.length));
  return todos.slice(0, 5).map(g => ({ l: g.k, v: n(g.v.length), w: (g.v.length / max) * 100, p: `${pct((g.v.length / tot) * 100)} del total` }));
};

// ───── resumen de la pestaña ─────
export const resumenSpec = (x: Ctx): PanelSpec | null => {
  const tit = RESUMEN[x.tab];
  if (!tit) return null;
  const { p, F, ubics, multi } = x, c = corte(x), pa = anterior(p), secs: Seccion[] = [];
  // Renglón "Vs. periodo anterior": en rojo si empeoró. sube = subir es bueno
  const vs = (s: string, cur: number, prev: number | null, fmt: (v: number) => string, sube = false): Renglon[] => {
    if (prev === null) return [];
    const d = cur - prev;
    return [{ t: `Vs. ${PREV_TXT[p.v]}`, v: signo(d) + fmt(Math.abs(d)), s, col: d ? (d > 0 === sube ? TX.green : TX.red) : undefined }];
  };
  const H = conEst(c.hechos, c, F.est), ca = pa && corte(x, { p: pa }), HA = ca && conEst(ca.hechos, ca, F.est);

  if (x.tab === "inspecciones") {
    const I = inspeccionesDe(x, p), tot = areasConocidas(x).length, ok = inspeccionadas(I), cal = calDe(I), nf = suma(I, i => i.fallas), pts = suma(I, i => i.puntos);
    const hay = I.length > 0 && tot > 0, orden = [...I].sort((a, b) => b.cal - a.cal), mx = orden[0], mn = orden[orden.length - 1];
    const nom = (r: { area: string; ubicacion: string }) => r.area + (multi ? ` · ${r.ubicacion}` : "");
    secs.push({ k: "dona", title: "Avance de inspecciones", donut: { ctr: hay ? pct((ok / tot) * 100) : NADA, ctrSub: "Áreas inspeccionadas", partes: [{ t: "Inspeccionadas", col: C.GREEN, v: ok }, { t: "Sin inspeccionar", col: "#E2E8F0", v: hay ? tot - ok : 0 }] } });
    secs.push({
      k: "datos", rows: [
        ...(cal === null ? [] : vs("Calificación promedio", cal, pa && calDe(inspeccionesDe(x, pa)), v => `${f1(v)} pts`, true)),
        { t: "Calificación promedio", v: cal === null ? NADA : pct(cal) }, { t: "Inspecciones", v: n(I.length) },
        { t: "Puntos revisados", v: n(pts), s: `${n(pts - nf)} aciertos` }, { t: "Fallas detectadas", v: n(nf), col: nf ? TX.red : undefined },
        { t: "Calificación máxima", v: mx ? pct(mx.cal) : NADA, ...(mx && { col: TX.green, s: nom(mx), go: { tipo: "insp" as const, arg: mx.id } }) },
        { t: "Calificación mínima", v: mn ? pct(mn.cal) : NADA, ...(mn && { col: TX.red, s: nom(mn), go: { tipo: "insp" as const, arg: mn.id } }) },
      ],
    });
    const A = porArea(I), peor = A[0], mejor = [...A].sort((a, b) => b.cal - a.cal)[0], go = (g: typeof peor) => refDe(multi ? `he|area_ubicacion|${g.k}` : `he|area|${g.area}`);
    if (mejor) secs.push({ k: "top", title: "Lo más destacado", rows: [{ t: "Mejor área", v: pct(mejor.cal), col: TX.green, s: nom(mejor), go: go(mejor) }, ...(peor !== mejor ? [{ t: "Área con mayor índice de fallas", v: pct(peor.idx), col: TX.red, s: nom(peor), go: go(peor) }] : [])] });
  } else if (x.tab === "costo") {
    const m = (l: Falla[]) => suma(l, r => r.costo ?? 0), A = H.filter(r => r.costo), mayor = [...A].sort((a, b) => (b.costo ?? 0) - (a.costo ?? 0))[0];
    const K = grupoS(A, r => r.categoria || "Sin categoría").map(g => ({ t: g.k, v: m(g.v) })).sort((a, b) => b.v - a.v), PAL = [C.BLUE, C.NAVY, "#93C5FD", C.AMBAR, C.RED, "#94A3B8"];
    const partes = [...K.slice(0, 5), ...(K.length > 5 ? [{ t: "Otras", v: suma(K.slice(5), k => k.v) }] : [])].map((k, i) => ({ ...k, col: PAL[i] }));
    secs.push({ k: "dona", title: "Costo por categoría", donut: { ctr: costoTxt(H), ctrSub: "Costo", fmt: money, partes } });
    secs.push({
      k: "datos", rows: [
        ...(A.length ? vs("Costo de reparación", m(A), HA && m(HA), money) : []),
        { t: "Fallas con costo", v: n(A.length), s: H.length ? `${pct((A.length / H.length) * 100)} del total` : undefined },
        { t: "Promedio por falla", v: A.length ? money(m(A) / A.length) : NADA },
        { t: "Mayor costo", v: mayor ? money(mayor.costo ?? 0) : NADA, col: mayor && TX.red, s: mayor?.objeto },
      ],
    });
  } else {
    const ce = H.filter(c.cerro), AB = conEst(c.abiertos, c, F.est), na = AB.length, nc = conEst(c.cerrados, c, F.est).length;
    secs.push({ k: "dona", title: "Estado de las fallas", donut: { ctr: n(na + nc), ctrSub: "Fallas", partes: [{ t: c.fin >= p.ahora ? "Abiertas actualmente" : "Abiertas al cierre del periodo", col: C.RED, v: na }, { t: "Resueltas en el periodo", col: C.GREEN, v: nc }] } });
    secs.push({ k: "datos", rows: [...vs("Fallas", H.length, HA && HA.length, n), { t: "Tiempo promedio de resolución", v: ce.length ? dur(suma(ce, r => r.hrs) / ce.length) : NADA }, { t: "Costo de reparación", v: costoTxt(H) }] });
    const A = grupoS(H, r => r.area)[0], O = grupoS(H, r => r.objeto)[0], R = grupoS(AB, r => r.responsable)[0];
    const rows: Renglon[] = [
      ...(A ? [{ t: "Área con más fallas", v: fallas(A.v.length), s: A.k, go: refDe(`he|area|${A.k}`) }] : []),
      ...(O ? [{ t: "Objeto con más fallas", v: fallas(O.v.length), s: O.k, go: refDe(`he|objeto|${O.k}`) }] : []),
      ...(R ? [{ t: "Responsable con más fallas abiertas", v: plural(R.v.length, "abierta", "abiertas"), s: R.k, go: refDe(`ab|responsable|${R.k}`) }] : []),
    ];
    if (rows.length) secs.push({ k: "top", title: "Lo más destacado", rows });
  }
  const donde = ubics.length === 1 ? ubics[0] : ubics.length ? `${n(ubics.length)} ubicaciones` : "";
  return { id: `eco|${x.tab}`, tit, sub: [donde, p.label].filter(Boolean), desc: x.tab === "costo" ? "Lo que costó reparar las fallas del periodo." : undefined, chips: [], secs };
};

// ───── detalle ─────
const DIM: Record<string, string> = {
  tramo: "Ubicación", vig: "Tiempo abiertas", area_categoria: "Área y categoría", area_ubicacion: "Área y ubicación", categoria: "Categoría", objeto: "Objeto",
  tipo: "Tipo de falla", area: "Área", ubicacion: "Ubicación", reporta: "Reportó", responsable: "Responsable", empresa: "Empresa",
};
const ALCANCE: Record<string, string> = { he: "Fallas", ab: "Fallas abiertas", af: "Fallas con costo de reparación" };
// Filtros del reporte que equivalen a una dimensión y su valor
const filtrosDim = (dim: string, v: string[]): Partial<Record<FKey, string[]>> | null =>
  dim === "area_categoria" ? { area: [v[0]], categoria: [v[1]] } : dim === "area_ubicacion" ? { area: [v[0]], ubicacion: [v[1]] } : dim in F0.f ? { [dim]: [v[0]] } : null;

const lista = (x: Ctx, arg: string): PanelSpec => {
  const [sc, dim, ...resto] = arg.split("|"), val = resto.join("|"), v = val.split("¦");
  const { p, F, multi } = x, c = corte(x), fd = filtrosDim(dim, v), secs: Seccion[] = [];
  const pasa = (r: Falla) => {
    if (dim === "tramo") return r.ubicacion === v[0] && r.t >= +v[1] && r.t < +v[2];
    if (dim === "vig") { const h = (c.fin - r.t) / HORA, [, a, b] = RANGOS[+val]; return h >= a && h < b; }
    return !!fd && (Object.keys(fd) as FKey[]).every(k => fd[k]!.includes(r[k] ?? ""));
  };
  const de = (cc: Corte) => conEst((sc === "ab" ? cc.abiertos : sc === "af" ? cc.hechos.filter(r => r.costo) : cc.hechos).filter(pasa), cc, F.est);
  const l = de(c).sort((a, b) => b.t - a.t), ab = l.filter(r => !c.cerro(r)), ce = l.filter(c.cerro);
  const pa = fd ? anterior(p) : null, la = pa && de(corte(x, { p: pa })), m = (q: Falla[]) => suma(q, r => r.costo ?? 0);
  const stats: Dato[] = [];
  if (la) {
    const d = sc === "af" ? m(l) - m(la) : l.length - la.length;
    stats.push({ t: `Vs. ${PREV_TXT[p.v]}`, v: signo(d) + (sc === "af" ? money : n)(Math.abs(d)), col: d > 0 ? TX.red : d < 0 ? TX.green : undefined });
  }
  stats.push({ t: "Fallas", v: n(l.length) }, { t: "Abiertas", v: n(ab.length), col: ab.length ? TX.red : undefined }, { t: "Resueltas", v: n(ce.length) }, { t: "Costo de reparación", v: costoTxt(l) });
  secs.push({ k: "res", title: "Generales", stats });

  if (x.tab === "inspecciones" && ["area", "area_ubicacion", "ubicacion"].includes(dim)) {
    const I = inspeccionesDe(x, p).filter(i => (Object.keys(fd!) as ("area" | "ubicacion")[]).every(k => fd![k]!.includes(i[k]))).sort((a, b) => b.t - a.t);
    if (I.length) secs.push({ k: "ins", title: "Inspecciones", cnt: I.length, desc: "Las 5 más recientes.", items: I.slice(0, 5).map(i => ({ a: ymdh(i.t) + (dim === "ubicacion" ? ` · ${i.area}` : ""), pill: { ...tonoCal(i.cal), t: pct(i.cal) }, go: { tipo: "insp", arg: i.id }, lines: [`Inspector: ${i.inspector} · ${n(i.puntos)} puntos · ${fallas(i.fallas)}`] })) });
  }
  const base = fd ? { ...F0.f, ...fd } : F.f;
  ([["abi", ab], ["cer", ce]] as const).forEach(([k, q]) => {
    if (q.length) secs.push({
      k, title: EC[k].tt, cnt: q.length, desc: "Las 5 más recientes.", ver: { f: base, est: k, costo: sc === "af" ? "con" : "" },
      items: q.slice(0, 5).map(r => ({ a: r.objeto, go: { tipo: "falla", arg: r.id }, lines: [[r.folio, ymdh(r.t), r.area, multi && r.ubicacion].filter(Boolean).join(" · "), [`Reportó ${r.reporta}`, `Responsable: ${r.responsable}`, r.costo && money(r.costo)].filter(Boolean).join(" · ")] })),
    });
  });
  const barras = (k: string, title: string, desc: string, f: (r: Falla) => string) => { const g = grupoS(l, f); secs.push({ k, title, cnt: g.length, desc, bars: top5(g) }); };
  if (l.length && multi && !["ubicacion", "area_ubicacion", "tramo"].includes(dim)) barras("ubi", "Ubicaciones", "Cómo se reparten entre ubicaciones.", r => r.ubicacion);
  if (l.length && !["area", "area_categoria", "area_ubicacion"].includes(dim)) barras("area", "Áreas", "Las 5 áreas con más fallas.", r => r.area);
  if (l.length && dim !== "objeto") barras("objeto", "Objetos", "Los 5 objetos con más fallas.", r => r.objeto);
  if (!l.length) secs.push({ k: "nada", txt: "No se encontraron registros" });

  const tit = dim === "tramo" ? `${v[0]} · ${v[3]}` : dim === "vig" ? `${RANGOS[+val][0]} abiertas` : v.join(" · ");
  const quien = dim === "responsable" && l[0] ? perfil(l[0]) : "";
  return { id: arg, tit, sub: [quien || (dim === "vig" ? DIM[dim] : `${DIM[dim]} · ${ALCANCE[sc]}`), p.label, fallas(l.length)], avatar: dim === "responsable" ? val : undefined, chips: [], secs };
};

const deInspeccion = (x: Ctx, i: Inspeccion): PanelSpec => {
  const l = x.fallas.filter(r => i.folios.includes(r.folio)).sort((a, b) => b.t - a.t), c = corte(x);
  const fotos = [...l.flatMap(r => r.evidencia.map(src => ({ src, cap: r.objeto }))), ...(i.evidencia ?? []).map((src, k) => ({ src, cap: `Vista general ${k + 1}` }))], coms = l.filter(r => r.comentarios);
  return {
    id: `insp|${i.id}`, tit: i.area + (x.multi ? ` · ${i.ubicacion}` : ""), sub: ["Inspección de área", ymdh(i.t), fallas(i.fallas)], chips: [{ t: `Calificación ${pct(i.cal)}`, ...tonoCal(i.cal) }],
    secs: [
      { k: "res", title: "Generales", stats: [{ t: "Fecha", v: ymdh(i.t) }, { t: "Inspector", v: i.inspector }, { t: "Encargado del área", v: i.encargado }, { t: "Puntos revisados", v: n(i.puntos) }, { t: "Aciertos", v: n(i.puntos - i.fallas), col: TX.green }, { t: "Fallas", v: n(i.fallas), col: i.fallas ? TX.red : undefined }] },
      l.length
        ? { k: "fal", title: "Fallas", desc: l.length > 5 ? `Las 5 más recientes de ${n(l.length)}.` : "Las fallas de esta inspección.", items: l.slice(0, 5).map(r => { const e = EC[estatus(r, c)]; return { a: r.objeto, pill: e, go: { tipo: "falla" as const, arg: r.id }, lines: [[r.folio, r.categoria].filter(Boolean).join(" · "), [`Responsable: ${r.responsable}`, r.costo && money(r.costo)].filter(Boolean).join(" · ")] }; }) }
        : { k: "fal", title: "Fallas", txt: i.fallas ? "No se encontraron registros" : "Todos los puntos revisados salieron bien." },
      ...(fotos.length ? [{ k: "evi", title: "Fotografías", cnt: fotos.length, fotos }] : []),
      ...(coms.length ? [{ k: "com", title: "Comentarios", cnt: coms.length, coms: coms.map(r => ({ ti: r.objeto, t: r.comentarios, who: i.inspector, cuando: ymdh(r.t) })) }] : []),
    ],
  };
};

// Avances de la falla y su cierre, del más reciente al más antiguo; los que no traen fecha van al final
const seguimiento = (r: Falla): Avance[] => {
  const pasos: { t: number | null; a: Avance }[] = (r.seguimientos ?? []).map(s => ({
    t: fecha(s.fecha),
    a: { tit: "Avance", cuando: "Sin fecha", t: s.accion, involucrados: s.involucrados.split(/[,;\n]/).map(q => q.trim()).filter(Boolean), fotos: s.evidencia.map(src => ({ src })), archivos: s.documentos },
  }));
  if (r.fin !== null) pasos.push({ t: r.fin, a: { tit: "Cierre", cuando: "", estado: { ...EC.cer, antes: "Se marcó la falla como" } } });
  pasos.sort((p, q) => (p.t ?? 0) - (q.t ?? 0));
  let previo = r.t, desde = "el reporte";
  return pasos.map(({ t, a }) => {
    if (t === null) return a;
    const aprox = !!a.estado && r.fecha_solucion_aproximada, ms = t - previo;
    const paso: Avance = { ...a, cuando: ymdh(t) + (aprox ? " (fecha aproximada)" : ""), lapso: ms >= 6e4 && !aprox ? { t: `+${lapso(ms)}`, desde } : undefined };
    previo = t; desde = "el avance anterior";
    return paso;
  }).reverse();
};

const deFalla = (x: Ctx, r: Falla): PanelSpec => {
  // Aquí se enseña cómo está hoy, no al final del periodo
  const e = EC[r.fin !== null ? "cer" : "abi"], i = x.insp.find(q => q.folios.includes(r.folio)), docs = r.documentos ?? [], nEvi = r.evidencia.length + docs.length;
  const partes: Seccion[] = [
    {
      k: "det", title: "Detalle de la falla", ic: "detalle", stats: [
        ...(r.categoria ? [{ t: "Categoría", v: r.categoria }] : []), { t: "Tipo de falla", v: r.tipo }, { t: "Elemento afectado", v: r.objeto }, { t: "Atiende", v: r.responsable },
        ...(r.fin !== null ? [{ t: r.fecha_solucion_aproximada ? "Resuelta (fecha aproximada)" : "Resuelta", v: ymdh(r.fin) }, { t: "Tiempo de resolución", v: dur(r.hrs) }] : []), ...(r.costo ? [{ t: "Costo de reparación", v: money(r.costo) }] : []),
      ],
    },
    { k: "evi", title: "Evidencia", ic: "evidencia", ...(nEvi ? { cnt: nEvi, fotos: r.evidencia.map(src => ({ src })), archivos: docs } : { txt: "Sin evidencia" }) },
    ...(i ? [{ k: "insp", title: "Inspección", ic: "inspeccion" as const, rows: [{ t: "Calificación", v: pct(i.cal), col: tonoCal(i.cal).fg, s: ymdh(i.t) }, { t: "Inspector", v: i.inspector }, { t: "Inspección completa", v: "", s: "Ver fallas, fotografías y comentarios", go: { tipo: "insp" as const, arg: i.id } }] }] : []),
  ];
  const secs: Seccion[] = [{
    k: "res", title: "Generales", partes, nota: { t: "Descripción", v: r.comentarios || "Sin descripción" },
    stats: [{ t: "Ubicación", v: r.ubicacion }, { t: "Área", v: r.area }, { t: "Reportó", v: r.reporta }, { t: "Fecha de reporte", v: ymdh(r.t) }],
  }];
  if (r.seguimientos) {
    const avances = seguimiento(r);
    secs.push({ k: "seg", title: "Seguimiento", ic: "seguimiento", cnt: avances.length, ...(avances.length ? { avances } : { txt: "Aquí se verá lo que se va haciendo para resolver la falla." }) });
  }
  return { id: `falla|${r.id}`, tit: r.objeto, sub: [r.categoria ?? "", ymdh(r.t)].filter(Boolean), chips: [{ t: r.folio }, e], desdeTabs: 2, secs };
};

export const panelSpec = (x: Ctx, { tipo, arg }: PanelRef): PanelSpec | null => {
  if (tipo === "lista") return lista(x, arg);
  if (tipo === "insp") { const i = x.insp.find(q => q.id === arg); return i ? deInspeccion(x, i) : null; }
  const r = x.fallas.find(q => q.id === arg);
  return r ? deFalla(x, r) : null;
};
