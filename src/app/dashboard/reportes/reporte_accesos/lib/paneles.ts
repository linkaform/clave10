// Contenido del resumen y de los paneles de detalle del reporte de accesos. Datos puros; los pinta
// components/shared/drawer/Panel.tsx. Las secciones "pase" y "corregir" las pinta
// components/accesos/ (necesitan pedir datos del acceso).
import type { MaterialVisita, VisitaTransportista } from "@/hooks/useGetVisitTransportista";
import type * as T from "../../components/shared/drawer/tipos";
import type { Dato, Item as ItemBase, Pildora } from "../../components/shared/drawer/tipos";
import { plural } from "../../components/shared/formato";
import { Acceso, Ctx, EST, ETAPAS, GRIS, NADA, OP, ST, TIPOS, TL, Tipo, accesosT, agrupar, colorDe, cuantos, deEst, dur, enCurso, enEtapa, enPatio, eqT, excede, fechaA, fechaL, finDe, folioT, hm, juntar, lugar, n, palabras, personasT, porNombre, promedio, quienL, reciente, salidaT, uniq, vehRem, vehT, vencido, ymd } from "./core";
import { CL, Clave, cumple, grupoDe, porGrupos } from "./tablero";

type Dim = "t" | "emp" | "dep" | "perf" | "vr";
// Lista del tablero: ubicación, dos dimensiones (p. ej. empresa y rol) y qué se quiere ver
export type Lista = { tipo: "L"; loc?: string; dim?: Dim; g?: string; dim2?: Dim; g2?: string; c?: Clave | "ex" };
export type PanelRef =
  | Lista
  | { tipo: "grp"; dim: "t" | "perf" | "cas" | "host" | "dep" | "loc"; key: string }
  | { tipo: "op"; modo: "op" | "vt" | "rm" | "p" | "e" | "vr"; key: string } // operaciones de transportistas
  | { tipo: "insp"; id: string; i: number } // inspecciones de un transportista hasta la etapa i
  | { tipo: "r"; id: string } | { tipo: "e"; key: string } | { tipo: "p"; key: string; dia?: number };
export type Seccion = T.Seccion<PanelRef>;
export type PanelSpec = T.PanelSpec<PanelRef> & { accesos?: Acceso[] }; // accesos que se pueden corregir
type Item = ItemBase<PanelRef>;

const AZUL = { bg: "#DBEAFE", fg: "#1E6FDB" }, GRISES = { bg: "#F1F5F9", fg: "#334155" };
export const VERDE = { bg: "#DCFCE7", fg: "#15803D" }, ROJO = { bg: "#FEE2E2", fg: "#B91C1C" }, AMBAR = { bg: "rgba(245,158,11,.14)", fg: "#B45309" };
const VACIO = "No se encontraron registros";
const pill = (r: Acceso): Pildora => ({ t: ST[r.s].l, bg: ST[r.s].bg, fg: ST[r.s].fg, dot: ST[r.s].ic });
const pillOp = (o: "E" | "R"): Pildora => ({ t: OP[o].l, bg: OP[o].bg, fg: OP[o].fg, dot: OP[o].fg });
const pillAzul = (t: string): Pildora => ({ t, ...AZUL, dot: "#2F80ED" });
const dato = (t: string, v: string | null | undefined): Dato => { const x = v || NADA; return { t, v: x, col: x === NADA ? GRIS : undefined }; };
const tags = (r: Acceso): Item["tags"] => [...(r.veh ? [{ t: vehT(r.veh), ic: "vehiculo" as const }] : []), ...(r.eq ? [{ t: eqT(r.eq), ic: "equipo" as const }] : [])];
const exced = (x: Ctx, l: Acceso[]) => l.filter(r => r.s !== "SS" && excede(x, r) > 0);
const est = (l: Acceso[]) => (promedio(l) ? dur(promedio(l)) : NADA);
const sec = (k: string, title: string, cnt: number, desc: string, items: Item[], o: Partial<Seccion> = {}): Seccion => ({ k, title, cnt, desc: items.length ? desc : undefined, txt: items.length ? undefined : VACIO, items, ...o });
const generales = (stats: Dato[]): Seccion => ({ k: "gen", title: "Generales", tres: true, stats });
const nombreT = (t: string) => TIPOS.find(x => x[0] === t)?.[1] ?? t;

// ───── resumen de las gráficas ─────
export const resumenSpec = (x: Ctx): PanelSpec => {
  const { R, p, por } = x, locs = uniq(R.map(r => r.loc)), css = uniq(R.map(r => r.cas)), PAL = ["#192A4E", "#2F80ED", "#93C5FD", "#0E7490", "#64748B", "#CBD5E1"];
  const dim = p.dia ? "estatus" : locs.length > 1 ? "ubicación" : css.length > 1 ? "caseta" : por === "G" ? "perfil" : "rol";
  const partes = p.dia ? EST.map(s => ({ t: ST[s].l, col: ST[s].ic, v: deEst(R, s) }))
    : [...agrupar(R, r => (dim === "ubicación" ? r.loc : dim === "caseta" ? r.cas : dim === "perfil" ? nombreT(r.t) : r.perf))].sort((a, b) => b[1].length - a[1].length).map(([t, l], i) => ({ t, col: PAL[i % PAL.length], v: l.length }));
  const hp = [...agrupar(R, r => `${Math.floor(r.inM / 60)}`)].sort((a, b) => b[1].length - a[1].length || +a[0] - +b[0])[0], h = hp ? +hp[0] * 60 : 0;
  const ss = deEst(R, "SS"), pv = R.filter(r => vencido(x, r)).length, ex = R.filter(r => excede(x, r) > 0).length;
  return {
    id: "resumen", tit: "Resumen de accesos", sub: [p.dia ? "Accesos del periodo y en qué estatus quedaron." : "Distribución de las entradas del periodo.", p.label], chips: [],
    secs: [
      { k: "dona", title: `Accesos por ${dim}`, fija: true, donut: { ctr: n(R.length), ctrSub: "Accesos", partes } },
      {
        k: "datos", rows: [
          { t: "Personas", v: n(cuantos(R, r => r.per)) }, { t: "Estancia promedio", v: est(R) },
          { t: "Sin salida", v: ss ? accesosT(ss) : NADA, col: ss ? "#C2410C" : undefined }, { t: "Pases vencidos", v: pv ? n(pv) : NADA, col: pv ? ROJO.fg : undefined },
          { t: "Hora pico", v: hp ? `${hm(h)} – ${hm(h + 60)}` : NADA }, { t: "Exceden su tiempo", v: ex ? accesosT(ex) : NADA, col: ex ? ROJO.fg : undefined },
        ],
      },
    ],
  };
};

// ───── lista del tablero ─────
const DIM: Record<Dim, (r: Acceso) => string> = { t: r => r.t, emp: r => r.emp, dep: r => r.dep, perf: r => r.perf, vr: vehRem };
const lista = (x: Ctx, q: Lista): PanelSpec => {
  const { p } = x, rf = x.rap as Clave[], enL = (r: Acceso) => (!q.loc || r.loc === q.loc) && (q.g === undefined || DIM[q.dim!](r) === q.g) && (q.g2 === undefined || DIM[q.dim2!](r) === q.g2);
  const base = x.RR.filter(enL), c0 = q.c;
  const sinN = (g: string) => (g === NADA ? (q.dim === "dep" ? "Sin departamento" : "Sin empresa") : g);
  const tit = (q.g === undefined ? (c0 ? (c0 === "ex" ? "Exceden su tiempo" : CL[c0].l) : "Total") : `${juntar(q.dim === "t" ? nombreT(q.g) : sinN(q.g), q.g2)}${c0 && c0 !== "pe" && c0 !== "ex" ? ` · ${CL[c0].l}` : ""}`) + (q.loc ? ` · ${q.loc}` : "");
  const alFin = (a: Acceso, b: Acceso) => (b.d + (b.outM ?? b.inM) * 6e4) - (a.d + (a.outM ?? a.inM) * 6e4);

  const accesos = (k: string, t: string, l: Acceso[], ss = false): Seccion => {
    const ex = k === "ex", o = [...l].sort(ex ? (a, b) => excede(x, b) - excede(x, a) : alFin);
    return sec(k, t, o.length, ex ? "Los 5 con más tiempo excedido." : "Los 5 más recientes.", o.slice(0, 5).map(r => {
      const e = r.s === "SS" ? 0 : excede(x, r);
      return {
        a: r.n, sub: quienL(x, r), pill: pill(r), folio: folioT(r), tags: tags(r), go: { tipo: "r", id: r.id }, alerta: e ? `Excedió ${dur(e)}` : undefined,
        lines: [juntar(ss && ymd(r.d), lugar(x, r), `Entrada ${hm(r.inM)}`, r.outM !== null && `Salida ${hm(r.outM)}`, r.lim !== null && `Salida límite ${hm(r.lim)}`)],
      };
    }), { ver: o.length ? true : undefined });
  };
  const rechazos = (): Seccion => {
    const J = x.RJ.filter(j => (!q.loc || j.loc === q.loc) && (q.g === undefined || q.dim === "vr" || j[q.dim!] === q.g) && (q.g2 === undefined || q.dim2 === "vr" || j[q.dim2!] === q.g2)).sort((a, b) => b.d - a.d || b.inM - a.inM);
    return { ...sec("rj", "Accesos rechazados", J.length, "Los 5 más recientes.", J.slice(0, 5).map(j => ({ a: j.n, sub: quienL(x, j), pill: { t: "Rechazado", bg: "#FCE7EB", fg: "#9F1239", dot: "#9F1239" }, lines: [juntar(j.mot, `${ymd(j.d)} ${hm(j.inM)}`, lugar(x, j))], go: { tipo: "p", key: j.per } }))), ...(J.length ? {} : { txt: "No se encontraron registros" }) };
  };

  // Qué secciones salen: lo que se pidió o, si no, los botones de conteo activos (cruzados entre grupos)
  const ks = rf.filter((k): k is Exclude<Clave, "pe" | "rj"> => k !== "pe" && k !== "rj");
  let secs: Seccion[];
  if (c0 === "rj" || (!c0 && rf.includes("rj"))) secs = [rechazos()];
  else if (c0 === "ex") secs = [accesos("ex", "Exceden su tiempo", base.filter(r => r.s !== "SS" && excede(x, r) > 0))];
  else if (ks.length > 1 && (!c0 || ks.some(k => k === c0))) {
    const gs = porGrupos(ks), div: Clave[] = c0 ? [c0] : [...gs].reverse().find(g => g.length > 1) ?? [];
    const otros = div.length ? ks.filter(k => grupoDe(k) !== grupoDe(div[0])) : ks;
    secs = (div.length ? div : [null]).map(k => accesos(k ?? "x", (k ? [k, ...otros] : otros).map(o => CL[o].l).join(" · "), base.filter(r => (!k || cumple(r, [k])) && cumple(r, otros)), k === "ss"));
  } else secs = (c0 ? [c0] : rf.length ? rf : (["in", "out"] as Clave[]).filter(k => k !== "in" || p.esHoy)).map(k => accesos(k, CL[k].l, k === "pe" ? base : base.filter(r => cumple(r, [k])), k === "ss"));
  const con = secs.filter(s => s.items?.length);
  secs = con.length ? con : secs.slice(0, 1);

  // En periodos de varios días se listan personas en lugar de accesos
  if (!p.dia && c0 !== "rj" && ((!c0 && !ks.length && !rf.includes("rj")) || c0 === "pe")) {
    const L = [...agrupar(base, r => r.per).values()].map(l => [...l].sort(reciente)).sort((a, b) => b.length - a.length || porNombre(a[0].n, b[0].n));
    secs = [sec("pe", "Personas", L.length, "Las 5 personas con más entradas.", L.slice(0, 5).map(l => {
      const ss = deEst(l, "SS");
      return { a: l[0].n, sub: quienL(x, l[0]), pill: pillAzul(plural(cuantos(l, r => r.d), "día", "días")), lines: [`${accesosT(l.length)} · Última entrada ${ymd(l[0].d)} ${hm(l[0].inM)}`], alerta: ss ? plural(ss, "acceso sin salida", "accesos sin salida") : undefined, go: { tipo: "p", key: l[0].per } };
    }), { ver: L.length ? true : undefined })];
    const ss = base.filter(r => r.s === "SS");
    if (!c0 && ss.length) secs.push(accesos("ss", "Sin salida", ss, true));
  }
  return { id: JSON.stringify(q), tit, sub: [personasT(cuantos(c0 === "ex" ? base.filter(r => r.s !== "SS" && excede(x, r) > 0) : base, r => r.per)), p.label], chips: [], secs };
};

// ───── un perfil, rol, caseta, área, departamento o ubicación ─────
const GRP = { t: "Perfil", perf: "Rol", cas: "Caseta", host: "Área visitada", dep: "Departamento", loc: "Ubicación" };
const barras = (k: string, title: string, desc: string, l: Acceso[], f: (r: Acceso) => string, nom: (k: string, l: Acceso[]) => string = g => g, go?: (g: string) => PanelRef): Seccion => {
  const L = [...agrupar(l, f)].sort((a, b) => b[1].length - a[1].length || porNombre(a[0], b[0]));
  return sec(k, title, L.length, desc, L.slice(0, 5).map(([g, m]) => { const pc = (m.length / Math.max(1, l.length)) * 100; return { a: nom(g, m), sub: `${pc.toFixed(1)}% del total`, barra: { v: n(m.length), w: Math.max(2, Math.round(pc)) }, lines: [], go: go?.(g) }; }));
};
const grupo = (x: Ctx, q: Extract<PanelRef, { tipo: "grp" }>): PanelSpec => {
  const { por, p, multi } = x, l = x.R.filter(r => r[q.dim] === q.key), w = palabras(por), ex = cuantos(exced(x, l), r => r.per), ss = deEst(l, "SS"), secs: Seccion[] = [];
  secs.push(generales([
    dato("Personas", n(cuantos(l, r => r.per))), ...(por === "E" ? [] : [dato(w.Es, n(agrupar(l, r => r.emp).size))]), dato("Estancia promedio", est(l)),
    dato("Exceden su tiempo", ex ? personasT(ex) : ""), dato("Sin salida", ss ? accesosT(ss) : ""),
  ]));
  if (q.dim !== "t" && por === "G") secs.push(barras("t", "Tipos de acceso", "Accesos de cada tipo.", l, r => r.t, nombreT));
  if (q.dim !== "perf" && por !== "G") secs.push(barras("perf", "Roles", "Los 5 roles con más accesos.", l, r => r.perf));
  secs.push(barras("per", "Personas", "Las 5 personas con más accesos.", l, r => r.per, (_, m) => m[0].n, g => ({ tipo: "p", key: g })));
  if (por !== "E") secs.push(barras("emp", w.Es, `Las 5 ${w.es} con más accesos.`, l, r => r.emp, undefined, g => ({ tipo: "e", key: g })));
  if (q.dim !== "host") secs.push(barras("host", "Áreas visitadas", "Las 5 áreas más visitadas.", l, r => r.host));
  if (q.dim !== "cas" && cuantos(l, r => r.cas) > 1) secs.push(barras("cas", "Casetas", "Las 5 casetas con más entradas.", l, r => (multi ? `${r.loc} · ${r.cas}` : r.cas)));
  secs.push(barras("hora", "Horarios", "Las 5 horas con más entradas.", l, r => `${hm(Math.floor(r.inM / 60) * 60)} – ${hm(Math.floor(r.inM / 60) * 60 + 60)}`));
  return { id: JSON.stringify(q), tit: q.dim === "t" ? nombreT(q.key) : q.key, sub: [`${GRP[q.dim]} · ${accesosT(l.length)}`, p.label], chips: [], secs };
};

// ───── operaciones de transportistas ─────
const operaciones = (x: Ctx, q: Extract<PanelRef, { tipo: "op" }>): PanelSpec => {
  const { p } = x, O = x.R.filter(r => r.op), k = q.key, md = q.modo;
  const l = O.filter(r => (md === "op" ? r.op : md === "vt" ? r.veh?.tipo : md === "rm" ? r.rem : md === "p" ? r.per : md === "e" ? r.emp : vehRem(r)) === k).sort(reciente);
  const nE = l.filter(r => r.op === "E").length, nR = l.length - nE, ex = l.filter(r => excede(x, r) > 0).length, ops = (v: number) => plural(v, "operación", "operaciones");
  const fin = (r: Acceso) => (r.outM === null ? "Sin salida" : `Estancia ${dur(r.outM - r.inM)}`), unidades = dato("Unidades distintas", n(agrupar(l, r => r.veh?.placas).size));
  const comun = [dato("Estancia promedio", est(l)), dato("Excedieron su tiempo", ex ? ops(ex) : "")], folio = (r: Acceso) => r.f || undefined;
  const linea = (r: Acceso) => juntar(`${ymd(r.d)} ${hm(r.inM)}`, lugar(x, r), fin(r));
  if (md === "op") {
    const E = k === "E", ls = OP[k as "E" | "R"].ls.toLowerCase(), uno = OP[k as "E" | "R"].l.toLowerCase();
    return {
      id: JSON.stringify(q), tit: OP[k as "E" | "R"].ls, sub: [`${O.length ? Math.round((l.length / O.length) * 100) : 0}% de las operaciones · ${plural(l.length, uno, ls)}`, p.label], chips: [],
      secs: [
        generales([dato("Líneas", n(agrupar(l, r => r.emp).size)), dato("Personas", n(cuantos(l, r => r.per))), unidades, ...comun]),
        barras("emp", `Las 5 líneas con más ${ls}`, `Cuántas ${ls} hizo cada línea.`, l, r => r.emp, undefined, g => ({ tipo: "op", modo: "e", key: g })),
        sec("rec", E ? "Entregas recientes" : "Recolecciones recientes", l.length, "Las 5 más recientes.", l.slice(0, 5).map(r => ({ a: r.n, sub: `${r.emp} · ${vehRem(r)}`, lines: [linea(r)], pill: pillOp(r.op!), folio: folio(r), go: { tipo: "r", id: r.id } })), { ver: l.length > 5 || undefined }),
      ],
    };
  }
  const uni = md === "vt" || md === "rm" || md === "vr", nom = md === "p" ? l[0]?.n ?? "" : k;
  const gen = md === "p" ? [dato("Línea", l[0]?.emp)] : md === "e" ? [dato("Personas", n(cuantos(l, r => r.per)))] : [dato("Líneas", n(agrupar(l, r => r.emp).size)), dato("Personas", n(cuantos(l, r => r.per)))];
  return {
    id: JSON.stringify(q), tit: nom, sub: [`${plural(nE, "entrega", "entregas")} · ${plural(nR, "recolección", "recolecciones")}`, p.label], chips: [], avatar: uni ? undefined : nom, avatarCol: colorDe(nom),
    secs: [
      generales([...gen, ...(md === "vt" || md === "rm" ? [] : [dato("Entregas", n(nE)), dato("Recolecciones", n(nR))]), ...comun, ...(md === "vr" ? [] : [unidades])]),
      sec("rec", "Operaciones recientes", l.length, "Las 5 más recientes.", l.slice(0, 5).map(r => ({ a: `${OP[r.op!].l} · ${vehRem(r)}`, sub: `${r.n} · ${r.emp}`, lines: [linea(r)], pill: pillOp(r.op!), folio: folio(r), go: { tipo: "r", id: r.id } })), { ver: l.length > 5 || undefined }),
    ],
  };
};

// ───── pase de entrada (los campos; las fotos las pide components/accesos/PaseEntrada.tsx) ─────
export const camposPase = (x: Ctx, r: Acceso, corto: boolean): Dato[] => {
  const E = r.t === "E", fecha = (s: string) => { const m = /^\d\d(\d\d-\d\d-\d\d)(?: (\d\d:\d\d))?/.exec(s); return m ? { d: m[1], h: m[2] } : null; }, a = fecha(r.desdeT), b = fecha(r.hastaT);
  // Un pase de un solo día va como fecha y horas; uno de varios, de fecha a fecha
  const vig = E ? "Permanente" : !b ? NADA : r.lim !== null ? `${ymd(r.d)}\n${hm(r.inM)} – ${hm(r.lim)}` : !a || a.d === b.d ? b.d : `${a.d}\na ${b.d}`;
  const ic = (t: string, v: string, i: "vehiculo" | "equipo"): Dato => ({ ...dato(t, v), ...(v ? { ic: i } : {}) });
  return [
    dato("Tipo de pase", E ? "Gafete de empleado" : TL[r.t]), dato("Vigencia", vig), ...(E || corto ? [] : [dato("Área visitada", r.host)]),
    dato("Tiempo permitido", E ? "Sin límite" : r.lim !== null ? dur(r.lim - r.inM) : ""), ...(corto ? [] : [dato("Caseta de entrada", lugar(x, r))]),
    ic("Vehículo", vehT(r.veh), "vehiculo"), ic("Equipo", eqT(r.eq), "equipo"),
  ];
};
const SEC_PASE = (r: Acceso): Seccion => ({ k: "pase", title: "Pase de entrada", fija: true, tag: { t: folioT(r), ...AZUL }, aparte: "pase" });
const SEC_CORREGIR: Seccion = { k: "corregir", title: "Corregir entrada y salida", tab: "Corregir", fija: true, tag: { t: "Administrador", ...GRISES }, aparte: "corregir" };
const corregibles = (l: Acceso[]) => l.filter(r => r.origen === "acceso");

// ───── unidad de transportistas: control de patio e inspecciones ─────
export const cantidad = (v: string | null | undefined) => (v ? (isNaN(+v) ? v : n(+v)) : NADA);
export const conDiferencias = (m: MaterialVisita) => Number(m.cantidad_danada) > 0 || Number(m.cantidad_faltante) > 0;
const revisados = (v: VisitaTransportista) => v.materiales.filter(m => m.cantidad_fisica);
// i: etapa (ETAPAS) en la que se hace. es: qué registros de la visita son de esa inspección
const INSPECCIONES: { k: string; t: string; tab: string; i: number; es: (tipo: string) => boolean }[] = [
  { k: "entrada", t: "Inspección de entrada", tab: "Entrada", i: 1, es: t => !/^(salida_|sello)/.test(t) },
  { k: "sello", t: "Inspección de sello", tab: "Sello", i: 1, es: t => t.startsWith("sello") },
  { k: "materiales", t: "Inspección de materiales", tab: "Materiales", i: 2, es: () => false },
  { k: "salida", t: "Inspección de salida", tab: "Salida", i: 3, es: t => t.startsWith("salida_") },
];
export const registrosDe = (v: VisitaTransportista, k: string) => v.inspecciones.filter(q => q.url && INSPECCIONES.find(o => o.k === k)?.es(q.tipo));
const hecha = (v: VisitaTransportista, k: string) => (k === "materiales" ? revisados(v) : registrosDe(v, k)).length > 0;
const nomEtapa = (r: Acceso, i: number) => (i === 2 && r.op ? (r.op === "R" ? "Carga" : "Descarga") : ETAPAS[i][1]);

// v: registro completo de la visita. undefined: se está pidiendo; null: no se pudo leer
const unidad = (x: Ctx, r: Acceso, v?: VisitaTransportista | null): PanelSpec => {
  const pide = (t: string, s?: string | null) => dato(t, v === undefined ? "Cargando…" : s), hora = (s: string) => s.slice(11, 16), desc = v?.fecha_hora_descarga;
  const foto = v?.documentos_adicionales?.find(d => ["identificacion", "identificacion_chofer", "LICENCIA CONDUCIR"].includes(d.tipo ?? ""));
  return {
    id: `r${r.id}`, tit: r.n, sub: [r.emp, `${fechaA(r.d)} · ${hm(r.inM)}`], avatar: r.n, avatarCol: colorDe(r.n),
    chips: [{ t: TL.T, ...AZUL }, r.outM === null ? { t: "Entrada", ...VERDE } : { t: "Salida", ...GRISES }],
    secs: [
      {
        ...generales([
          pide("Folio", v?.folio), dato("Línea", r.emp), dato("Placas", r.veh?.placas), dato("Tipo de operación", r.op && OP[r.op].l), pide("Celular", v?.conductor?.celular), pide("No. de licencia", v?.conductor?.no_licencia),
          dato("Fecha y hora de ingreso", `${ymd(r.d)} · ${hm(r.inM)}`), r.s === "AD" ? { t: "Total en patio", v: "Sigue en patio", col: "#2F80ED" } : dato("Total en patio", r.et.length ? dur(enPatio(r)) : ""), dato("Tipo de remolque", r.rem),
        ]),
        fotos: foto && [{ src: foto.file_url, cap: "Identificación" }],
        partes: [
          { k: "carga", title: "Material / carga", tres: true, stats: [pide("Proveedor / cliente", v?.embarque?.proveedor_cliente), pide("Factura / orden de compra", v?.embarque?.no_orden_compra), pide("Procedencia", v?.vehiculo?.procedencia)] },
          { k: "lugar", title: "Lugar de entrega / recepción", tres: true, stats: [dato("Ubicación", r.loc), dato("Área", r.cas), dato("Andén", r.host), pide(`Fecha y hora de ${r.op === "R" ? "carga" : "descarga"}`, desc && `${desc.slice(2, 10)} · ${hora(desc)}`)] },
        ],
      },
      sec("etapas", "Tiempo en cada etapa", ETAPAS.length, "", ETAPAS.map(([k, , col], i) => {
        const l = r.et.filter(e => e.etapa === k), m = enEtapa(r, k), fin = l[l.length - 1]?.fin, num = v && m !== null ? INSPECCIONES.filter(q => q.i <= i && hecha(v, q.k)).length : 0;
        return {
          a: nomEtapa(r, i), pill: m === null ? { t: NADA, ...GRISES } : { t: dur(m), bg: `${col}1F`, fg: col, dot: col }, go: num ? { tipo: "insp", id: r.id, i } : undefined, lines: num ? [plural(num, "inspección", "inspecciones")] : [],
          sub: !l.length ? (r.outM === null ? "Todavía no empieza" : "Sin registro") : enCurso(r, k) || !fin ? `Empezó a las ${hora(l[0].inicio)} · en curso` : `${hora(l[0].inicio)} a ${hora(fin)}`,
        };
      }), { cnt: undefined, desc: undefined }),
    ],
  };
};

const inspecciones = (r: Acceso, i: number, v?: VisitaTransportista | null): PanelSpec => ({
  id: `insp${r.id}|${i}`, tit: "Inspecciones", sub: [`Hasta ${nomEtapa(r, i)}`, ...(v?.folio ? [`Folio ${v.folio}`] : [])], chips: [],
  secs: INSPECCIONES.filter(q => q.i <= i).map(q => {
    const base = { k: q.k, title: q.t, tab: q.tab };
    if (!v) return { ...base, txt: v === undefined ? "Cargando…" : "No se pudo cargar la visita." };
    if (!hecha(v, q.k)) return { ...base, txt: enCurso(r, ETAPAS[q.i][0]) ? "Se está haciendo en este momento." : "No se registró esta inspección." };
    return { ...base, aparte: q.k, tag: q.k !== "materiales" ? undefined : revisados(v).some(conDiferencias) ? { t: "Con diferencias", ...AMBAR } : { t: "Completa", ...VERDE } };
  }),
});

const registro = (x: Ctx, id: string, v?: VisitaTransportista | null): PanelSpec | null => {
  const r = x.todos.find(q => q.id === id);
  if (!r) return null;
  if (r.origen === "transportista") return unidad(x, r, v);
  const E = r.t === "E", e = finDe(x, r), ex = excede(x, r), ed = corregibles([r]);
  return {
    id: `r${id}`, tit: r.n, sub: [juntar(r.perf, r.emp !== NADA ? r.emp : r.dep), `${fechaA(r.d)} · ${hm(r.inM)}`], avatar: r.n, avatarCol: colorDe(r.n), accesos: [r],
    chips: [{ t: ST[r.s].l, bg: ST[r.s].bg, fg: ST[r.s].fg }, { t: TL[r.t], ...GRISES }, { t: folioT(r), ...AZUL }, ...(ex ? [{ t: `Excedió ${dur(ex)}`, ...ROJO }] : [])],
    secs: [
      generales([
        dato("Perfil", TL[r.t]), dato("Rol", r.perf), dato(palabras(x.por).E, r.emp), dato("Ubicación", r.loc), dato("Caseta", r.cas), dato(E ? "Departamento" : "Área visitada", E ? r.dep : r.host),
        dato("Entrada", `${ymd(r.d)} · ${hm(r.inM)}`), dato("Salida", salidaT(r)), dato("Tiempo dentro", e !== null ? dur(e - r.inM) : ""), dato("Gafete", r.gafete),
        ...(E ? [] : [dato("Persona visitada", r.hp)]), ...(r.t === "V" ? [dato("Visita", r.prog === null ? "" : r.prog ? "Programada" : "Sin programar")] : []),
      ]),
      SEC_PASE(r), ...(ed.length ? [SEC_CORREGIR] : []),
    ],
  };
};

const empresa = (x: Ctx, k: string): PanelSpec => {
  const l = x.base.filter(r => r.emp === k && (x.por === "G" || r.t === x.por)).sort(reciente), ex = l.filter(r => excede(x, r) > 0).length;
  return {
    id: `e${k}`, tit: k, sub: [juntar(palabras(x.por).E, l[0] && TL[l[0].t]), x.p.label], chips: [], avatar: k, avatarCol: colorDe(k),
    secs: [
      generales([dato("Personas", n(cuantos(l, r => r.per))), dato("Accesos", n(l.length)), dato("Estancia promedio", est(l)), dato("Exceden su tiempo", ex ? accesosT(ex) : "")]),
      sec("rec", "Accesos recientes", l.length, "Los 5 más recientes.", l.slice(0, 5).map(r => ({ a: r.n, sub: juntar(ymd(r.d), hm(r.inM) + (r.outM !== null ? ` – ${hm(r.outM)}` : ""), lugar(x, r)), lines: [], pill: pill(r), folio: folioT(r), tags: tags(r), go: { tipo: "r", id: r.id } })), { ver: l.length ? true : undefined }),
    ],
  };
};

const persona = (x: Ctx, k: string, dia?: number): PanelSpec | null => {
  const l = x.base.filter(r => r.per === k).sort(reciente), q = l[0] ?? x.RJ.find(j => j.per === k);
  if (!q) return null;
  const E = q.t === "E", area = (r: Acceso) => juntar(lugar(x, r), !E && r.host && `Área visitada: ${r.host}`), D = dia === undefined ? [] : l.filter(r => r.d === dia).sort((a, b) => a.inM - b.inM), ed = corregibles(D);
  const gen = generales([dato(E ? "Departamento" : palabras(x.por).E, E ? q.dep : q.emp), dato("Accesos", n(l.length)), dato("Estancia promedio", est(l))]);
  const it = (r: Acceso, a: string, lines: string[]): Item => ({ a, sub: area(r), lines, pill: pill(r), folio: folioT(r), tags: tags(r), go: { tipo: "r", id: r.id } });
  return {
    id: `p${k}|${dia ?? ""}`, tit: q.n, sub: [juntar(q.perf, (E ? q.dep : q.emp) !== NADA && (E ? q.dep : q.emp)), dia === undefined ? x.p.label : fechaA(dia)], avatar: q.n, avatarCol: colorDe(q.n), chips: [{ t: TL[q.t as Tipo], ...GRISES }], accesos: D,
    secs: dia === undefined || !D.length
      ? [gen, sec("rec", "Accesos recientes", l.length, "Los 5 más recientes.", l.slice(0, 5).map(r => it(r, `${ymd(r.d)} · ${hm(r.inM)}${r.outM !== null ? ` – ${hm(r.outM)}` : ""}`, [])), { ver: l.length ? true : undefined })]
      : [gen, SEC_PASE(D[0]), sec("dia", "Accesos", D.length, `${fechaL(dia)} · cada entrada con su salida, en orden.`, D.map(r => it(r, `Entrada ${hm(r.inM)} · ${r.outM !== null ? `Salida ${hm(r.outM)}` : "Sin salida"}`, r.outM !== null ? [`Estancia ${dur(r.outM - r.inM)}`] : []))), ...(ed.length ? [SEC_CORREGIR] : [])],
  };
};

const verInspecciones = (x: Ctx, q: Extract<PanelRef, { tipo: "insp" }>, v?: VisitaTransportista | null) => { const r = x.todos.find(o => o.id === q.id); return r ? inspecciones(r, q.i, v) : null; };

// v: registro de la visita, solo para los paneles de transportistas
export const panelSpec = (x: Ctx, r: PanelRef, v?: VisitaTransportista | null): PanelSpec | null =>
  r.tipo === "L" ? lista(x, r) : r.tipo === "grp" ? grupo(x, r) : r.tipo === "op" ? operaciones(x, r) : r.tipo === "insp" ? verInspecciones(x, r, v) : r.tipo === "r" ? registro(x, r.id, v) : r.tipo === "e" ? empresa(x, r.key) : persona(x, r.key, r.dia);
