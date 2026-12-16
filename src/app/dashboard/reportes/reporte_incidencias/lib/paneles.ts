// Contenido de los paneles del reporte de incidencias: el resumen de la pestaña y el detalle que se
// abre al hacer clic. Datos puros; los pinta components/shared/drawer/Panel.tsx.
import type * as T from "../../components/shared/drawer/tipos";
import type { Barra, Dato } from "../../components/shared/drawer/tipos";
import { HORA, dur, money, n, pct, plural, suma } from "../../components/shared/formato";
import { PREV_TXT, anterior, grupoS, ymd, ymdh } from "../../components/shared/periodo/historial";
import { C, EC, GC, NADA, TX, incidencias, rolC } from "./cards";
import { Corte, Ctx, F0, FKey, Filtros, Incidencia, SIN_EMPRESA, Tab, campo, conEst, corte } from "./core";
import { RANGOS, porInvolucrado } from "./tabs";

// Qué detalle se abre. lista: arg = "alcance|dimensión|valor" (el `sel` de las gráficas)
export type PanelRef = { tipo: "lista" | "inc"; arg: string };
export const refDe = (sel: string): PanelRef => ({ tipo: "lista", arg: sel });

// "Ver todos": filtros con los que se abre la tabla de incidencias
export type VerTodos = Partial<Omit<Filtros, "f">> & { f: Filtros["f"] };

export type Renglon = T.Renglon<PanelRef>;
export type Seccion = T.Seccion<PanelRef, VerTodos>;
export type PanelSpec = T.PanelSpec<PanelRef, VerTodos>;

// Pestañas que abren con su resumen a la derecha
export const RESUMEN: Partial<Record<Tab, string>> = { resumen: "Resumen de incidencias", afectacion: "Resumen de afectación patrimonial" };

const signo = (d: number) => (d > 0 ? "+" : d < 0 ? "−" : "±");
const top5 = (todos: { k: string; v: unknown[] }[]): Barra[] => {
  const tot = suma(todos, g => g.v.length), max = Math.max(1, ...todos.map(g => g.v.length));
  return todos.slice(0, 5).map(g => ({ l: g.k, v: n(g.v.length), w: (g.v.length / max) * 100, p: `${pct((g.v.length / tot) * 100)} del total` }));
};
const donaGrav = (x: Ctx, l: Incidencia[]) => ({ ctr: n(l.length), ctrSub: "Incidencias", fmt: n, partes: x.gravs.map(g => ({ t: g, col: GC[g].bar, v: l.filter(r => r.grav === g).length })).filter(p => p.v) });

// ───── resumen de la pestaña ─────
export const resumenSpec = (x: Ctx): PanelSpec | null => {
  const tit = RESUMEN[x.tab];
  if (!tit) return null;
  const { p, F, ubics, roles } = x, c = corte(x), pa = anterior(p), secs: Seccion[] = [];
  // Renglón "Vs. periodo anterior": en rojo si subió
  const vs = (s: string, cur: number, prev: number | null, fmt: (v: number) => string): Renglon[] => {
    if (prev === null) return [];
    const d = cur - prev;
    return [{ t: `Vs. ${PREV_TXT[p.v]}`, v: signo(d) + fmt(Math.abs(d)), s, col: d > 0 ? TX.red : d < 0 ? TX.green : undefined }];
  };
  const H = conEst(c.hechos, c, F.est), ca = pa && corte(x, { p: pa }), HA = ca && conEst(ca.hechos, ca, F.est);

  if (x.tab === "afectacion") {
    const A = H.filter(r => r.afe > 0), m = suma(A, r => r.afe), mayor = [...A].sort((a, b) => b.afe - a.afe)[0];
    const K = grupoS(A, r => r.categoria).map(g => ({ t: g.k, v: suma(g.v, r => r.afe) })).sort((a, b) => b.v - a.v), PAL = [C.BLUE, C.NAVY, "#93C5FD", C.AMBAR, C.RED, "#94A3B8"];
    const partes = [...K.slice(0, 5), ...(K.length > 5 ? [{ t: "Otras", v: suma(K.slice(5), k => k.v) }] : [])].map((k, i) => ({ ...k, col: PAL[i] }));
    secs.push({ k: "dona", title: "Afectación por categoría", donut: { ctr: money(m), ctrSub: "Afectación", fmt: money, partes } });
    secs.push({
      k: "datos", rows: [
        ...vs("Afectación patrimonial", m, HA && suma(HA, r => r.afe), money),
        { t: "Incidencias con afectación", v: n(A.length), s: H.length ? `${pct((A.length / H.length) * 100)} del total` : undefined },
        { t: "Promedio por incidencia", v: A.length ? money(m / A.length) : NADA },
        { t: "Mayor afectación", v: mayor ? money(mayor.afe) : NADA, col: mayor && TX.red, s: mayor?.incidente, go: mayor && { tipo: "inc" as const, arg: mayor.id } },
      ],
    });
  } else {
    const ce = H.filter(c.cerro), na = conEst(c.abiertos, c, F.est).length, nc = conEst(c.cerrados, c, F.est).length;
    secs.push({ k: "est", title: "Estado de las incidencias", donut: { ctr: n(na + nc), ctrSub: "Incidencias", fmt: n, partes: [{ t: c.fin >= p.ahora ? "Abiertas actualmente" : "Abiertas al cierre del periodo", col: C.RED, v: na }, { t: "Cerradas en el periodo", col: C.GREEN, v: nc }] } });
    if (H.length) secs.push({ k: "dona", title: "Incidencias por gravedad", donut: donaGrav(x, H) });
    // Último accidente antes del fin del periodo, en la ubicación del reporte (sin los demás filtros)
    const AC = H.filter(r => r.acc), ult = x.incidencias.filter(r => r.acc && r.t < c.fin).reduce((m, r) => Math.max(m, r.t), 0);
    secs.push({
      k: "datos", rows: [
        ...vs("Incidencias", H.length, HA && HA.length, n),
        { t: "Accidentes", v: n(AC.length), col: AC.length ? TX.red : undefined },
        { t: "Días sin accidentes", v: ult ? n(Math.floor((Math.min(c.fin, p.ahora) - ult) / (24 * HORA))) : NADA, s: ult ? `Último: ${ymd(ult)}` : undefined },
        { t: "Tiempo promedio de cierre", v: ce.length ? dur(suma(ce, r => r.hrs) / ce.length) : NADA },
        { t: "Afectación patrimonial", v: money(suma(H, r => r.afe)) },
      ],
    });
    const A = grupoS(H, r => r.area)[0], E = porInvolucrado(H, roles, true)[0], P = porInvolucrado(H, roles, false)[0];
    const rows: Renglon[] = [
      ...(A ? [{ t: "Área más insegura", v: incidencias(A.v.length), s: A.k, go: refDe(`he|area|${A.k}`) }] : []),
      ...(E ? [{ t: "Empresa más insegura", v: incidencias(E.inc), s: E.k, go: refDe(`he|empresa|${E.k}`) }] : []),
      ...(P ? [{ t: "Persona con más reportes", v: incidencias(P.inc), s: P.k, go: refDe(`he|persona|${P.k}`) }] : []),
    ];
    if (rows.length) secs.push({ k: "top", title: "Lo más destacado", rows });
  }
  const donde = ubics.length === 1 ? ubics[0] : ubics.length ? `${n(ubics.length)} ubicaciones` : "";
  return { id: `eco|${x.tab}`, tit, sub: [donde, p.label].filter(Boolean), desc: x.tab === "afectacion" ? "Lo que se perdió en las incidencias del periodo." : undefined, chips: [], secs };
};

// ───── detalle de una lista ─────
const DIM: Record<string, string> = {
  tramo: "Ubicación", vig: "Tiempo abiertas", area_categoria: "Área y categoría", categoria: "Categoría", grav: "Gravedad", incidente: "Tipo de incidente",
  area: "Área", ubicacion: "Ubicación", origen: "Origen", reporta: "Reportó", persona: "Persona", empresa: "Empresa",
};
const ALCANCE: Record<string, string> = { he: "Incidencias", ab: "Incidencias abiertas", rs: "Como responsable", af: "Con afectación patrimonial" };
// Filtros del reporte que equivalen a una dimensión y su valor
const filtrosDim = (dim: string, v: string[]): Partial<Record<FKey, string[]>> | null =>
  dim === "area_categoria" ? { area: [v[0]], categoria: [v[1]] } : dim in F0.f ? { [dim]: [v[0]] } : null;

const lista = (x: Ctx, arg: string): PanelSpec => {
  const [sc, dim, ...resto] = arg.split("|"), val = resto.join("|"), v = val.split("¦");
  const { p, F, multi, roles } = x, c = corte(x), fd = filtrosDim(dim, v), secs: Seccion[] = [];
  const esP = dim === "persona", esE = dim === "empresa";
  // Sus apariciones en la incidencia, si la lista es de una persona o empresa
  const suyos = (r: Incidencia) => r.inv.filter(i => (esP ? i.n === val : i.emp === val));
  const pasa = (r: Incidencia) => {
    if (dim === "tramo") return r.ubicacion === v[0] && r.t >= +v[1] && r.t < +v[2];
    if (dim === "vig") { const h = (c.fin - r.t) / HORA, [, a, b] = RANGOS[+val]; return h >= a && h < b; }
    if (dim === "grav") return r.grav === val;
    if (sc === "rs") return suyos(r).some(i => i.rol === "Responsable");
    return !!fd && (Object.keys(fd) as FKey[]).every(k => campo(r, k).some(q => fd[k]!.includes(q)));
  };
  const de = (cc: Corte) => conEst((sc === "ab" ? cc.abiertos : sc === "af" ? cc.hechos.filter(r => r.afe > 0) : cc.hechos).filter(pasa), cc, F.est);
  const l = de(c).sort((a, b) => b.t - a.t), ab = l.filter(r => !c.cerro(r)), ce = l.filter(c.cerro);
  const pa = fd || dim === "grav" ? anterior(p) : null, la = pa && de(corte(x, { p: pa })), m = (q: Incidencia[]) => suma(q, r => r.afe);
  const stats: Dato[] = [];
  if (la) {
    const d = sc === "af" ? m(l) - m(la) : l.length - la.length;
    stats.push({ t: `Vs. ${PREV_TXT[p.v]}`, v: signo(d) + (sc === "af" ? money : n)(Math.abs(d)), col: d > 0 ? TX.red : d < 0 ? TX.green : undefined });
  }
  stats.push({ t: "Incidencias", v: n(l.length) }, { t: "Abiertas", v: n(ab.length), col: ab.length ? TX.red : undefined }, { t: "Cerradas", v: n(ce.length) }, { t: "Afectación patrimonial", v: money(m(l)) });
  secs.push({ k: "res", title: "Generales", stats });
  if ((esP || esE) && l.length) {
    const part = roles.map(rl => ({ t: rl, v: n(l.filter(r => suyos(r).some(i => i.rol === rl)).length), col: rolC(rl).fg })).filter(d => d.v !== "0");
    if (part.length) secs.push({ k: "part", title: "Participación", desc: "Incidencias en las que aparece con cada rol.", stats: part });
  }
  if (l.length) secs.push({ k: "grav", title: "Gravedad", donut: donaGrav(x, l) });

  const base = fd ? { ...F0.f, ...fd } : F.f;
  ([["abi", ab], ["cer", ce]] as const).forEach(([k, q]) => {
    if (q.length) secs.push({
      k, title: EC[k].tt, cnt: q.length, desc: "Las 5 más recientes.", ver: { f: base, est: k, afe: sc === "af" ? "con" : "" },
      items: q.slice(0, 5).map(r => {
        const rol = esP ? suyos(r)[0]?.rol : undefined, pc = rol ? rolC(rol) : GC[r.grav];
        return {
          a: r.incidente, go: { tipo: "inc", arg: r.id }, pill: { t: rol ?? r.grav, bg: pc.bg, fg: pc.fg, dot: pc.dot },
          lines: [
            [r.folio, ymdh(r.t), r.area, multi && r.ubicacion].filter(Boolean).join(" · "),
            [rol && `Gravedad ${r.grav.toLowerCase()}`, `Reportó ${r.reporta}`, r.afe && money(r.afe)].filter(Boolean).join(" · "),
            ...(esE ? [`Involucrados: ${suyos(r).map(i => `${i.n} (${i.rol.toLowerCase()})`).join(", ")}`] : []),
          ],
        };
      }),
    });
  });
  const barras = (k: string, title: string, desc: string, f: (r: Incidencia) => string) => { const g = grupoS(l, f); secs.push({ k, title, cnt: g.length, desc, bars: top5(g) }); };
  if (l.length && multi && !["ubicacion", "tramo"].includes(dim)) barras("ubi", "Ubicaciones", "Cómo se reparten entre ubicaciones.", r => r.ubicacion);
  if (l.length && !["area", "area_categoria"].includes(dim)) barras("area", "Áreas", "Las 5 áreas con más incidencias.", r => r.area);
  if (l.length && dim !== "incidente") barras("inc", "Tipos de incidente", "Los 5 tipos de incidente más frecuentes.", r => r.incidente);
  if (!l.length) secs.push({ k: "nada", txt: "No se encontraron registros" });

  const tit = dim === "tramo" ? `${v[0]} · ${v[3]}` : dim === "vig" ? `${RANGOS[+val][0]} abiertas` : v.join(" · ");
  const quien = esP && l[0] ? [suyos(l[0])[0]?.emp, suyos(l[0])[0]?.tipo].filter(e => e && e !== SIN_EMPRESA).join(" · ") : "";
  return { id: arg, tit, sub: [quien || (dim === "vig" ? DIM[dim] : `${DIM[dim]} · ${ALCANCE[sc]}`), p.label, incidencias(l.length)], avatar: esP ? val : undefined, chips: [], secs };
};

// ───── detalle de una incidencia ─────
const RECUPERACION: Record<string, { t: string; bg: string; fg: string; dot: string }> = {
  recuperacion_total: { t: "Recuperada", bg: "#DCFCE7", fg: "#15803D", dot: "#16A34A" },
  recuperacion_parcial: { t: "Recuperación parcial", bg: "rgba(245,158,11,.14)", fg: "#B45309", dot: "#F59E0B" },
  perdido: { t: "Perdida", bg: "#FEE2E2", fg: "#B91C1C", dot: "#DC2626" },
};

const deIncidencia = (x: Ctx, r: Incidencia): PanelSpec => {
  // Aquí se enseña cómo está hoy, no al final del periodo
  const k = r.fin !== null ? "cer" : "abi", e = EC[k], g = GC[r.grav];
  return {
    id: `inc|${r.id}`, tit: r.incidente, sub: [r.categoria, `${ymdh(r.t)} · ${r.folio}`], chips: [e, { t: r.grav, bg: g.bg, fg: g.fg, dot: g.dot }],
    secs: [
      {
        k: "res", title: "Generales", stats: [
          ...(x.multi ? [{ t: "Ubicación", v: r.ubicacion }] : []), { t: "Área", v: r.area }, { t: "Origen", v: r.origen }, { t: "Reportado por", v: r.reporta },
          { t: "Accidente", v: r.acc ? "Sí" : "No", col: r.acc ? TX.red : undefined },
          { t: r.fecha_cierre_aproximada ? "Cierre (fecha aproximada)" : "Cierre", v: r.fin !== null ? ymdh(r.fin) : NADA },
          { t: "Tiempo al cierre", v: r.fin !== null ? dur(r.hrs) : NADA },
        ],
      },
      { k: "com", title: "Descripción", ...(r.comentario ? { coms: [{ t: r.comentario, who: `${r.reporta} · ${ymdh(r.t)}` }] } : { txt: "Sin descripción" }) },
      {
        k: "inv", title: "Personas involucradas", cnt: r.inv.length,
        ...(r.inv.length
          ? { items: r.inv.map(i => { const rc = rolC(i.rol); return { a: i.n, pill: { t: i.rol, bg: rc.bg, fg: rc.fg, dot: rc.dot }, lines: [[i.emp === SIN_EMPRESA ? "" : i.emp, i.tipo].filter(Boolean).join(" · ") || "Sin empresa ni tipo de persona"] }; }) }
          : { txt: "No se registraron personas involucradas." }),
      },
      {
        k: "afe", title: "Afectación patrimonial", cnt: r.afectaciones.length,
        ...(r.afectaciones.length
          ? {
            stats: [{ t: "Monto estimado", v: money(r.afe) }, { t: "Afectaciones", v: n(r.afectaciones.length) }],
            items: r.afectaciones.map(a => { const st = RECUPERACION[a.estatus]; return { a: a.tipo || "Sin tipo", ...(st && { pill: st }), lines: [money(a.monto)] }; }),
          }
          : { txt: "No se agregaron afectaciones patrimoniales." }),
      },
      { k: "seg", title: "Seguimiento", stats: [{ t: "Seguimientos", v: n(r.seguimientos) }, { t: "Tareas", v: n(r.tareas) }, { t: "Evidencia", v: plural(r.evidencia, "archivo", "archivos") }] },
    ],
  };
};

export const panelSpec = (x: Ctx, { tipo, arg }: PanelRef): PanelSpec | null => {
  if (tipo === "lista") return lista(x, arg);
  const r = x.incidencias.find(q => q.id === arg);
  return r ? deIncidencia(x, r) : null;
};
