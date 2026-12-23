// Vista de gráficas: datos de cada gráfica, en el orden en que se ven. Datos puros; los pinta
// ChartCard. `sel` guarda qué panel abre cada renglón (ver PanelRef en paneles.ts).
import { DIAS_3 } from "../../components/shared/periodo/period";
import type { Card, HCard, HRow, TipLine } from "../../components/shared/graficas/tipos";
import { Acceso, Ctx, EST, ETAPAS, EXM, NADA, OP, ST, TIPOS, TL, accesosT, agrupar, colDe, colSalida, columnas, cuantos, deEst, dur, enCurso, enEtapa, enPatio, excede, finDe, hm, lineasEst, n, palabras, personasT, porNombre, promEtapa, reciente } from "./core";
import type { PanelRef } from "./paneles";

const AZUL = "#2F80ED", VERDE = "#16A34A", VINO = "#9F1239", GRIS = "#CBD5E1";
const TONOS = ["#192A4E", "#2F80ED", "#60A5FA", "#93C5FD", "#64748B", "#94A3B8", "#CBD5E1", "#E2E8F0"];
const TCOL = { E: "#192A4E", C: "#0E7490", T: "#93C5FD", V: "#2F80ED" } as const;
const SIN = "No se encontraron registros";
const sel = (r: PanelRef) => JSON.stringify(r);
export const refDe = (s: string): PanelRef => JSON.parse(s);
const tope = (v: number) => { const s = v <= 10 ? 2 : v <= 50 ? 10 : v <= 100 ? 20 : v <= 500 ? 50 : 100; return v <= 4 ? 4 : Math.ceil(v / s) * s; };
const pers = (l: Acceso[]) => personasT(cuantos(l, r => r.per));
const ordenar = <K extends string>(m: Map<K, Acceso[]>) => [...m].map(([k, l]) => ({ k, l })).sort((a, b) => b.l.length - a.l.length || porNombre(a.k, b.k));

const SER_EST = EST.map(s => ({ k: s, t: ST[s].l, col: ST[s].ic }));
const SER_UNA = [{ k: "e", t: "Entradas", col: AZUL }];
const SER_OP = [{ k: "E", t: "Entregas", col: OP.E.fg }, { k: "R", t: "Recolecciones", col: OP.R.fg }];

export const graficas = (x: Ctx): Card[] => {
  const { R, RJ, p, por, multi, porPersona, F } = x, dia = p.dia, G = por === "G", w = palabras(por);
  // Un día se divide por estatus; en periodos más largos solo se cuentan las entradas
  const series = dia ? SER_EST : SER_UNA, vals = (l: Acceso[]) => (dia ? EST.map(s => deEst(l, s)) : [l.length]);
  const lineas = (l: Acceso[]): TipLine[] => (dia ? lineasEst(l) : [{ t: `Entradas: ${n(l.length)}`, col: AZUL }]);
  const fila = (l: string, sub: string, a: Acceso[], ref?: PanelRef): HRow => ({ l, sub, vals: vals(a), tip: { h: l, s: `${sub} · ${accesosT(a.length)}`, l: lineas(a) }, sel: ref && sel(ref) });
  const barras = (title: string, cap: string, rows: HRow[], nota?: string, emptyT = SIN): HCard => ({ kind: "h", amplia: true, title, cap, series, rows, nota: rows.length ? nota : undefined, empty: !rows.length, emptyT });
  const pie = (tot: number, uno: string, varios: string, todas = "todas") => `Mostrando ${Math.min(10, tot)} de ${n(tot)} ${tot === 1 ? uno : varios}${tot > 10 ? ` · en Tablas están ${todas}.` : "."}`;
  const una = porPersona ? ["persona", "personas"] : [w.e, w.es];
  const abre = (k: string): PanelRef => (porPersona ? { tipo: "p", key: k } : { tipo: "e", key: k });
  const G0 = ordenar(agrupar(R, r => (porPersona ? r.per : r.emp))), nom = (k: string, l: Acceso[]) => (porPersona ? l[0].n : k);
  const subDe = (l: Acceso[]) => (porPersona ? (G ? `${TL[l[0].t]} · ${l[0].perf}` : `${l[0].t === "E" ? l[0].dep : l[0].emp} · ${l[0].perf}`) : `${G ? `${TL[l[0].t]} · ` : ""}${pers(l)}`);
  const out: Card[] = [];

  // ───── transportistas: entregas y recolecciones ─────
  if (por === "T") {
    const O = R.filter(r => r.op), ops: [string, string] = ["operación", "operaciones"], op1 = F.op.length === 1 ? F.op[0] : null;
    const txt = op1 === "E" ? "entregas" : op1 === "R" ? "recolecciones" : "entregas y recolecciones", Txt = txt[0].toUpperCase() + txt.slice(1);
    const dona = (title: string, cap: string, f: (r: Acceso) => string | undefined, modo: "vt" | "rm"): Card => {
      const L = ordenar(agrupar(O, f));
      return { kind: "dona", title, cap, unidad: ops, partes: L.map((g, i) => ({ l: g.k, v: g.l.length, col: TONOS[i % TONOS.length], sel: sel({ tipo: "op", modo, key: g.k }) })), empty: !L.length, emptyT: SIN };
    };
    out.push(
      { kind: "dona", title: "Entregas y recolecciones", cap: "Total de operaciones de todas las líneas en el periodo.", unidad: ops, partes: (["E", "R"] as const).map(k => ({ l: OP[k].ls, v: O.filter(r => r.op === k).length, col: OP[k].fg, sel: sel({ tipo: "op", modo: "op", key: k }) })), empty: !O.length, emptyT: SIN },
      dona("Operaciones por tipo de vehículo", `${Txt} de cada tipo de vehículo en el periodo.`, r => r.veh?.tipo, "vt"),
      dona("Operaciones por tipo de remolque", `${Txt} con remolque, que solo jalan los tractocamiones.`, r => r.rem, "rm"),
    );
    const L = ordenar(agrupar(O, r => (porPersona ? r.per : r.emp))), cu = (l: Acceso[], k: "E" | "R") => l.filter(r => r.op === k).length;
    out.push({
      kind: "h", amplia: true, title: `Las 10 ${porPersona ? "personas" : "líneas"} con más ${txt}`, cap: porPersona ? "Entradas de cada persona según si viene a entregar o a recolectar." : "Entradas de cada transportista según si vienen a entregar o a recolectar.", series: SER_OP,
      rows: L.slice(0, 10).map(({ k, l }) => ({ l: nom(k, l), sub: porPersona ? l[0].emp : undefined, vals: [cu(l, "E"), cu(l, "R")], sel: sel({ tipo: "op", modo: porPersona ? "p" : "e", key: k }), tip: { h: nom(k, l), s: `${porPersona ? `${l[0].emp} · ` : ""}${accesosT(l.length)}`, l: [{ t: `Entregas: ${n(cu(l, "E"))}`, col: OP.E.fg }, { t: `Recolecciones: ${n(cu(l, "R"))}`, col: OP.R.fg }] } })),
      nota: L.length ? pie(L.length, una[0], una[1]) : undefined, empty: !L.length, emptyT: SIN,
    });

    // Tiempo en patio, por etapa
    const U = R.filter(r => r.et.length).sort(reciente), fuera = U.filter(r => r.outM !== null), fmt = (v: number) => dur(Math.round(v));
    if (dia) out.push({
      kind: "h", amplia: true, title: "Tiempo en patio de los 10 vehículos más recientes", cap: "Cuánto tardó cada vehículo en cada etapa del control de patio.", fmt, series: ETAPAS.map(([k, t, col]) => ({ k, t, col })),
      rows: U.slice(0, 10).map(r => ({
        l: r.veh?.placas || NADA, sub: `${r.emp} · ${hm(r.inM)}`, vals: ETAPAS.map(([k]) => enEtapa(r, k) ?? 0), sel: sel({ tipo: "r", id: r.id }),
        tip: { h: r.veh?.placas || NADA, s: `${r.emp} · ${dur(enPatio(r))}${r.s === "AD" ? " · Sigue en patio" : ""}`, l: ETAPAS.map(([k, t, col]) => { const m = enEtapa(r, k); return { t: `${t}: ${m === null ? NADA : dur(m)}${enCurso(r, k) ? " · en curso" : ""}`, col }; }) },
      })),
      nota: U.length ? pie(U.length, "vehículo", "vehículos", "todos") : undefined, empty: !U.length, emptyT: SIN,
    });
    out.push({
      kind: "h", amplia: true, title: "Tiempo promedio en cada etapa", cap: "Promedio de los vehículos que ya salieron en el periodo.", fmt, series: [{ k: "m", t: "Tiempo promedio", col: AZUL }],
      rows: ETAPAS.flatMap(([k, t, col]) => { const m = promEtapa(fuera, k); return m === null ? [] : [{ l: t, vals: [m], cols: [col] }]; }), empty: !fuera.length, emptyT: SIN,
    });
  }

  // ───── personas por día o mes; entradas y salidas por hora ─────
  const cols = columnas(x), ent = cols.map(() => [] as Acceso[]), sal = cols.map(() => 0);
  R.forEach(r => { ent[colDe(x, r)]?.push(r); const s = colSalida(x, r); if (s >= 0) sal[s]++; });
  const pico = Math.max(1, ...ent.map((l, i) => (dia ? Math.max(l.length, sal[i]) : cuantos(l, r => r.per))));
  out.push({
    kind: "l", max: tope(pico), title: dia ? "Entradas y salidas por hora" : p.v === "anio" ? "Personas por mes" : "Personas por día",
    cap: dia ? "Personas que entraron y salieron en cada hora, de 06:00 a 22:00." : `Personas distintas que entraron cada ${p.v === "anio" ? "mes" : "día"}.`,
    fmt: n, series: dia ? [{ k: "in", t: "Entradas", col: VERDE }, { k: "out", t: "Salidas", col: AZUL }] : [{ k: "p", t: "Personas", col: AZUL }], empty: false,
    pts: cols.map((k, i) => {
      const np = cuantos(ent[i], r => r.per), ss = deEst(ent[i], "SS");
      const l: TipLine[] = dia ? [{ t: `Entradas: ${n(ent[i].length)}`, col: VERDE }, { t: `Salidas: ${n(sal[i])}`, col: AZUL }, ...(ss ? [{ t: `Sin salida: ${n(ss)}`, col: ST.SS.ic }] : [])] : [{ t: `Personas: ${n(np)}`, col: AZUL }, { t: `Entradas: ${n(ent[i].length)}`, col: GRIS }];
      return { v: np, vs: dia ? [ent[i].length, sal[i]] : [np], x: k.lab, wk: k.wk, fut: k.fut, col: k.fut ? GRIS : k.hoy ? AZUL : undefined, tip: k.fut ? undefined : { h: k.head, l } };
    }),
  });

  // ───── mapa de calor ─────
  if (!dia && R.length) {
    const hrs = Array.from({ length: 16 }, (_, i) => i + 6), sem = p.v === "semana", T4 = ["#DBEAFE", "#93C5FD", "#3B82F6", "#1D4ED8"];
    const filas = sem ? cols.map(k => ({ l: `${DIAS_3[new Date(k.t).getDay()]} ${k.lab}`, f: (r: Acceso) => r.d === k.t })) : [1, 2, 3, 4, 5, 6, 0].map(d => ({ l: DIAS_3[d], f: (r: Acceso) => new Date(r.d).getDay() === d }));
    const cel = filas.map(q => { const m = agrupar(R.filter(q.f), r => `${Math.floor(r.inM / 60)}`); return hrs.map(h => m.get(`${h}`) ?? []); });
    const max = Math.max(1, ...cel.flat().map(l => l.length)), p4 = Math.ceil(max / 4), nivel = (v: number) => Math.min(3, Math.floor((v - 1) / p4));
    out.push({
      kind: "heat", title: "Entradas por día y hora", cap: sem ? "Entradas por día y hora de la semana." : "Suma de entradas del periodo por día de la semana y hora.", legendT: "Entradas en esa hora:", punto: ST.SS.ic, empty: false,
      legend: [...[0, 1, 2, 3].map(i => [i * p4 + 1, Math.min(max, (i + 1) * p4), i]).filter(([a, b]) => a <= b).map(([a, b, i]) => ({ t: `${a === b ? a : `${a}–${b}`} ${b === 1 ? "entrada" : "entradas"}`, col: T4[i] })), { t: "Hubo salida sin registrar", col: ST.SS.ic, round: true }],
      hrs: hrs.map((h, i) => (i % 2 ? "" : hm(h * 60))),
      rows: filas.map((q, i) => ({
        l: q.l, cells: cel[i].map((l, j) => {
          const v = l.length, k = v ? nivel(v) : -1, ss = deEst(l, "SS");
          return { v, bg: T4[k] ?? "", fg: k >= 2 ? "#FFFFFF" : "#1D4ED8", dot: ss > 0, tip: { h: `${q.l} · ${hm(hrs[j] * 60)} – ${hm(hrs[j] * 60 + 60)}`, ic: "calendario", l: [{ t: `Entradas: ${n(v)}`, col: T4[k] ?? "#F1F5F9" }, ...(ss ? [{ t: `Sin salida registrada: ${n(ss)}`, col: ST.SS.ic }] : [])] } };
        }),
      })),
    });
  }

  // ───── por ubicación (un día, varias ubicaciones), por perfil o rol, y por área o departamento ─────
  if (dia && multi) out.push(barras("Accesos por ubicación", "Comparación de entradas entre las ubicaciones seleccionadas, por estatus.", R.length ? x.ubics.map(u => { const l = R.filter(r => r.loc === u); return { ...fila(u, [...new Set(l.map(r => r.cas))].join(" · "), l, { tipo: "grp", dim: "loc", key: u }) }; }) : []));
  const perf = G ? TIPOS.map(([k, t]) => ({ k, t, l: R.filter(r => r.t === k) })).filter(o => o.l.length) : ordenar(agrupar(R, r => r.perf)).map(o => ({ k: o.k, t: o.k, l: o.l }));
  out.push(barras(G ? "Accesos por perfil" : "Accesos por rol", G ? "Entradas de visitas, contratistas, transportistas y empleados en el periodo." : `Entradas de cada rol de ${TIPOS.find(t => t[0] === por)![1].toLowerCase()} en el periodo.`, perf.map(o => fila(o.t, pers(o.l), o.l, { tipo: "grp", dim: G ? "t" : "perf", key: o.k }))));
  if (!G) {
    const E = por === "E", L = ordenar(agrupar(R, r => (E ? r.dep : r.host)));
    out.push(barras(E ? "Los 10 departamentos con más accesos" : "Las 10 áreas más visitadas", E ? "Entradas del personal de cada departamento." : por === "V" ? "Entradas de visitantes según el área a la que vienen." : "Entradas según el área a la que vienen.",
      L.slice(0, 10).map(o => fila(o.k, pers(o.l), o.l, { tipo: "grp", dim: E ? "dep" : "host", key: o.k })), E ? pie(L.length, "departamento", "departamentos", "todos") : pie(L.length, "área", "áreas")));
  }

  // ───── distribución del tiempo dentro ─────
  const med = R.flatMap(r => { const e = finDe(x, r); return e !== null && e >= r.inM ? [{ d: e - r.inM, t: r.t }] : []; }), bt = { kind: "hist" as const, title: "Distribución del tiempo dentro", cap: "Cuántos accesos duraron cada rango de tiempo dentro de la planta." };
  if (!med.length) out.push({ ...bt, cap: "", stats: [], bins: [], promedio: 0, franja: [0, 0], empty: true, emptyT: SIN });
  else {
    const ds = med.map(o => o.d).sort((a, b) => a - b), N = ds.length, mx = ds[N - 1];
    // Rangos de 15, 30 o 60 min; con estancias de varios días se ensanchan para no pasar de 24
    const bw = mx <= 240 ? 15 : mx <= 480 ? 30 : Math.max(60, Math.ceil((mx + 1) / 24 / 60) * 60), nb = Math.max(8, Math.ceil((mx + 1) / bw)), rango = nb * bw, paso = Math.max(1, Math.ceil(nb / 12));
    const mu = ds.reduce((a, v) => a + v, 0) / N, q = (f: number) => ds[Math.min(N - 1, Math.floor(f * (N - 1) + 0.5))], lo = q(0.25), hi = q(0.75), r5 = (v: number) => Math.round(v / 5) * 5;
    const et = (m: number) => (m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : `${m / 60} h`);
    const bins = Array.from({ length: nb }, () => ({ V: 0, C: 0, T: 0, E: 0 }));
    med.forEach(o => bins[Math.min(nb - 1, Math.floor(o.d / bw))][o.t]++);
    out.push({
      ...bt, empty: false, max: tope(Math.max(...bins.map(b => b.V + b.C + b.T + b.E))), promedio: (mu / rango) * 100, franja: [(lo / rango) * 100, (hi / rango) * 100],
      stats: [{ t: "Accesos medidos", v: n(N) }, { t: "Promedio", v: dur(Math.round(mu)) }, { t: "La mitad dura entre", v: `${dur(r5(lo))} y ${dur(r5(hi))}` }],
      bins: bins.map((b, i) => {
        const v = b.V + b.C + b.T + b.E;
        return {
          x: i % paso ? "" : et(i * bw), bars: G ? (["E", "C", "T", "V"] as const).filter(k => b[k]).map(k => ({ k, v: b[k], col: TCOL[k] })) : v ? [{ k: "a", v, col: "#93C5FD" }] : [],
          tip: { h: `${dur(i * bw)} – ${dur((i + 1) * bw)}`, s: `${accesosT(v)} (${Math.round((v / N) * 100)}% del total)`, ic: "reloj" as const, l: G ? (["V", "C", "T", "E"] as const).filter(k => b[k]).map(k => ({ t: `${TL[k]}: ${n(b[k])}`, col: TCOL[k] })) : [] },
        };
      }),
    });
  }

  // ───── quién se pasa de su tiempo (solo con pases que traen hora de salida) ─────
  if (!dia && por !== "E") {
    const L = ordenar(agrupar(R.filter(r => r.t !== "E" && r.outM !== null && r.lim !== null), r => (porPersona ? r.per : r.emp))).map(({ k, l }) => {
      const avg = Math.round(l.reduce((a, r) => a + r.outM! - r.inM, 0) / l.length), lim = Math.round(l.reduce((a, r) => a + r.lim! - r.inM, 0) / l.length);
      return { k, l, avg, lim, over: avg - lim, ex: l.filter(r => excede(x, r) > 0).length };
    }).sort((a, b) => b.over - a.over || b.ex - a.ex);
    if (L.length) out.push({
      kind: "h", amplia: true, title: `Las 10 ${una[1]} que más exceden su tiempo`, cap: "Estancia promedio contra el tiempo autorizado (línea roja).", series: [{ k: "avg", t: "Estancia promedio", col: AZUL }], fmt: v => dur(Math.round(v)), empty: false, nota: pie(L.length, una[0], una[1]),
      rows: L.slice(0, 10).map(o => ({
        l: nom(o.k, o.l), sub: porPersona ? subDe(o.l) : `${pers(o.l)} · ${accesosT(o.l.length)}`, vals: [o.avg], mk: o.lim, tc: o.over > EXM ? "#B91C1C" : undefined, sel: sel(abre(o.k)),
        tip: { h: nom(o.k, o.l), s: o.over > 0 ? "En promedio se pasa de su tiempo" : "En promedio sale a tiempo", ic: "reloj" as const, l: [{ t: `Estancia promedio: ${dur(o.avg)}`, col: AZUL }, { t: `Tiempo autorizado: ${dur(o.lim)}`, col: "#DC2626" }, { t: `${o.over > 0 ? "Se pasa" : "Le sobran"}: ${dur(Math.abs(o.over))}` }] },
      })),
    });
  }

  if (por === "C") {
    const L = [...agrupar(RJ, r => r.emp)].map(([k, l]) => ({ k, l })).sort((a, b) => b.l.length - a.l.length || porNombre(a.k, b.k));
    out.push({
      ...barras("Las 10 empresas con más accesos rechazados", "Intentos de entrada que se rechazaron en caseta.", L.slice(0, 10).map(({ k, l }) => ({ l: k, sub: personasT(cuantos(l, r => r.per)), vals: [l.length], sel: sel({ tipo: "L", dim: "emp", g: k, c: "rj" }), tip: { h: k, l: [...agrupar(l, r => r.mot)].sort((a, b) => b[1].length - a[1].length).map(([m, q]) => ({ t: `${m}: ${n(q.length)}`, col: VINO })) } })), pie(L.length, "empresa", "empresas")),
      series: [{ k: "rj", t: "Accesos rechazados", col: VINO }],
    });
  }
  if (!dia && por !== "T" && por !== "E") out.push(barras(`Las 10 ${una[1]} con más accesos`, "Ordenadas por número de entradas en el periodo.", G0.slice(0, 10).map(({ k, l }) => fila(nom(k, l), subDe(l), l, abre(k))), pie(G0.length, una[0], una[1])));
  if (dia) {
    const L = ordenar(agrupar(R, r => r.cas));
    if (L.length > 1) out.push(barras("Accesos por caseta", "Entradas de cada caseta, por estatus.", L.map(({ k, l }) => fila(k, `${multi ? `${l[0].loc} · ` : ""}${pers(l)}`, l, { tipo: "grp", dim: "cas", key: k }))));
  }
  return out;
};
