// Vista de tablero: botones de conteo (se combinan entre sí), cuántos hay adentro y afuera por tipo
// de acceso y, dentro de un perfil, por empresa o departamento. Datos puros; los pinta
// components/accesos/Tablero.tsx.
import { plural } from "../../components/shared/formato";
import type { Tip } from "../../components/shared/graficas/tipos";
import { Acceso, Ctx, NADA, Rechazo, ST, TIPOS, cuantos, excede, n, personasT, porNombre, vehRem } from "./core";
import type { Lista } from "./paneles";

// in adentro · out afuera · ss sin salida · pe personas · en entregas · re recolecciones ·
// pg programadas · np sin programar · rj accesos rechazados
export type Clave = "in" | "out" | "ss" | "pe" | "en" | "re" | "pg" | "np" | "rj";
export const CL: Record<Clave, { l: string; uno: string; varios: string; bg: string; fg: string; txt?: string }> = {
  in: { l: "Adentro", uno: "adentro", varios: "adentro", bg: ST.AD.bg, fg: ST.AD.ic, txt: ST.AD.fg },
  out: { l: "Afuera", uno: "afuera", varios: "afuera", bg: ST.OK.bg, fg: ST.OK.ic, txt: ST.OK.fg },
  ss: { l: "Sin salida", uno: "sin salida", varios: "sin salida", bg: ST.SS.bg, fg: ST.SS.ic, txt: ST.SS.fg },
  pe: { l: "Personas", uno: "entrada", varios: "entradas", bg: "#E0E7FF", fg: "#4338CA" },
  en: { l: "Entregas", uno: "entrega", varios: "entregas", bg: "#CCFBF1", fg: "#0F766E" },
  re: { l: "Recolecciones", uno: "recolección", varios: "recolecciones", bg: "#EDE9FE", fg: "#6D28D9" },
  pg: { l: "Programadas", uno: "programada", varios: "programadas", bg: "#FCE7F3", fg: "#BE185D" },
  np: { l: "Sin programar", uno: "sin programar", varios: "sin programar", bg: "#FEF3C7", fg: "#B45309" },
  rj: { l: "Accesos rechazados", uno: "acceso rechazado", varios: "accesos rechazados", bg: "#FCE7EB", fg: "#9F1239" },
};
export const FN: Record<Exclude<Clave, "rj">, (r: Acceso) => boolean> = {
  in: r => r.s !== "OK", out: r => r.outM !== null, ss: r => r.s === "SS", pe: () => true,
  en: r => r.op === "E", re: r => r.op === "R", pg: r => r.prog === true, np: r => r.prog === false,
};
// Los del mismo grupo se suman (adentro o afuera); los de grupos distintos se cruzan (afuera y entrega)
export const grupoDe = (k: Clave) => (({ in: "st", out: "st", ss: "st", en: "op", re: "op", pg: "vi", np: "vi" }) as Partial<Record<Clave, string>>)[k] ?? k;
export const porGrupos = (ks: Clave[]) => { const m = new Map<string, Clave[]>(); ks.forEach(k => { const g = grupoDe(k); m.set(g, [...(m.get(g) ?? []), k]); }); return [...m.values()]; };
export const cumple = (r: Acceso, ks: Clave[]) => porGrupos(ks.filter(k => k !== "rj")).every(g => g.some(k => FN[k as Exclude<Clave, "rj">](r)));

export type Chip = { k: Clave | null; v: string; tip: string; go?: Lista };
export type Pill = { l: string; total: boolean; chips: Chip[]; tip: string; vacia: boolean; go: Lista };
export type Tramo = { v: number; col: string; tip?: Tip };
export type Tarjeta = { l: string; pills: Pill[]; barra: Tramo[]; tot: string };
export type Tablero = {
  conteos: { k: Clave; v: number; apagado: boolean }[];
  exceden: number; aviso: string;
  global: Tarjeta[]; // una por ubicación
  perfil: { l: string; tarjetas: Tarjeta[] }[]; // por ubicación → empresa o departamento
};

const RESTO = "#E2E8F0", VACIO = "#F1F5F9";
const orden = (k: Clave) => (k === "pe" ? 0 : 1);

export const tablero = (x: Ctx): Tablero => {
  const { RR, RJ, p, por, ubics } = x, rf = x.rap as Clave[], vivo = p.esHoy, dia = p.dia;
  const act = rf.filter((k): k is Exclude<Clave, "rj"> => k !== "rj"), rj = rf.includes("rj");
  const num = (k: Exclude<Clave, "rj">, l: Acceso[]) => { const m = l.filter(FN[k]); return k === "pe" ? cuantos(m, r => r.per) : m.length; };

  // ───── botones ─────
  const claves: Clave[] = dia ? [...(vivo ? ["in" as const] : []), "out", "ss"] : ["pe", "ss"];
  if (por === "T") claves.push("en", "re");
  if (por === "V") claves.push("pg", "np");
  if (por === "C") claves.push("rj");
  const conteos = claves.filter(k => (k === "rj" ? RJ.length : num(k, RR)) || rf.includes(k)).map(k => {
    if (k === "rj") return { k, v: RJ.length, apagado: false };
    const otros = act.filter(o => grupoDe(o) !== grupoDe(k) && o !== "pe"), v = num(k, RR.filter(r => cumple(r, otros)));
    return { k, v, apagado: !v && !rf.includes(k) };
  });

  // ───── chips de cada pastilla ─────
  const chips = (l: Acceso[], rechazos: Rechazo[], go: (c: Clave | null) => Lista, global: boolean): Chip[] => {
    const cero: Chip[] = [{ k: null, v: "0", tip: "" }];
    if (rj) return rechazos.length ? [{ k: "rj", v: n(rechazos.length), tip: "Ver accesos rechazados", go: go("rj") }] : cero;
    const ks = act.length > 1 ? act.filter(k => k !== "pe") : act;
    if (!ks.length || global) {
      const ver: Exclude<Clave, "rj">[] = dia ? [...(vivo ? ["in" as const] : []), "out", ...(act.includes("ss") ? ["ss" as const] : [])] : ["pe", "ss"];
      const c = ver.filter(k => (!act.length || act.includes(k)) && num(k, l)).map(k => ({ k, v: n(num(k, l)), tip: k === "pe" ? "Ver personas" : `Ver solo ${CL[k].varios}`, go: go(k) }));
      return c.length ? c : cero;
    }
    // Si hay varios del mismo grupo, una pastilla por cada uno, cruzada con los demás
    const gs = porGrupos(ks), div = [...gs].reverse().find(g => g.length > 1) ?? [], otros = ks.filter(k => !div.includes(k)), ultimo = otros[otros.length - 1];
    return (div.length ? div : [ultimo]).sort((a, b) => orden(a) - orden(b)).map(k => {
      const m = l.filter(r => cumple(r, [k]) && cumple(r, otros)), v = k === "pe" ? cuantos(m, r => r.per) : m.length;
      return { k: v ? k : null, v: n(v), tip: `Ver ${(div.length ? [k, ...otros] : otros).map(o => CL[o].varios).join(" · ")}`, go: go(div.length ? k : otros.length === 1 ? otros[0] : null) };
    });
  };

  // ───── barra de cada tarjeta ─────
  const tip = (h: string, t: Tramo[], textos: string[]): Tramo[] => { const tp: Tip = { h, l: textos.map((s, i) => ({ t: s, col: t[i].col })) }; return t.map(y => ({ ...y, tip: tp })); };
  const mayus = (s: string) => s[0].toUpperCase() + s.slice(1);
  const barra = (titulo: string, l: Acceso[], rechazos: Rechazo[]): Pick<Tarjeta, "barra" | "tot"> => {
    if (rj) {
      const t = [{ v: rechazos.length, col: CL.rj.fg, s: `Accesos rechazados: ${n(rechazos.length)}` }, { v: l.length, col: RESTO, s: `Accesos permitidos: ${n(l.length)}` }].filter(y => y.v);
      return t.length ? { barra: tip(titulo, t, t.map(y => y.s)), tot: `${n(rechazos.length)} de ${n(rechazos.length + l.length)}` } : { barra: [{ v: 1, col: VACIO }], tot: "0" };
    }
    if (!l.length) return { barra: [{ v: 1, col: VACIO }], tot: "0" };
    const ks = act.length > 1 ? act.filter(k => k !== "pe") : act;
    if (ks.length === 1 && ks[0] === "pe") { const np = cuantos(l, r => r.per); return { barra: tip(titulo, [{ v: l.length, col: CL.pe.fg }], [`Entradas: ${n(l.length)}`]), tot: personasT(np) }; }
    if (ks.length) {
      const div = [...porGrupos(ks)].reverse().find(g => g.length > 1) ?? [], otros = ks.filter(k => !div.includes(k)), usados = new Set<Acceso>();
      const t = (div.length ? div : [otros[otros.length - 1]]).map(k => {
        const m = l.filter(r => !usados.has(r) && cumple(r, [k]) && cumple(r, otros));
        m.forEach(r => usados.add(r));
        return { v: m.length, col: CL[k].fg, s: `${mayus((div.length ? [k, ...otros] : otros).map(o => CL[o].varios).join(" · "))}: ${n(m.length)}` };
      }).filter(y => y.v);
      const resto = l.length - usados.size;
      if (resto) t.push({ v: resto, col: RESTO, s: `Otros accesos: ${n(resto)}` });
      return { barra: tip(titulo, t, t.map(y => y.s)), tot: `${n(usados.size)} de ${n(l.length)}` };
    }
    const sal = l.filter(r => r.outM !== null).length, ss = l.filter(r => r.s === "SS").length, ad = l.length - sal - ss;
    const t = [{ v: ad, col: ST.AD.ic, s: `Adentro: ${n(ad)}` }, { v: sal, col: ST.OK.ic, s: `${dia ? "Afuera" : "Salieron"}: ${n(sal)}` }, { v: ss, col: ST.SS.ic, s: `Sin salida: ${n(ss)}` }].filter(y => y.v);
    return { barra: tip(titulo, t, t.map(y => y.s)), tot: n(l.length) };
  };

  const unico = (): Clave | null => (rj ? "rj" : rf.length === 1 ? rf[0] : null);
  const pill = (l: string, total: boolean, a: Acceso[], j: Rechazo[], go: (c: Clave | null) => Lista, global: boolean, donde: string): Pill => ({
    l, total, chips: chips(a, j, go, global), vacia: !a.length && !j.length, go: go(global ? null : unico()),
    tip: `${donde} · ${[...(vivo ? ["in" as const] : []), "out" as const].map(k => `${n(num(k, a))} ${CL[k].varios}`).join(" · ")}`,
  });

  // ───── global: una tarjeta por ubicación con los cuatro tipos ─────
  const global = por !== "G" ? [] : ubics.map(loc => {
    const a = RR.filter(r => r.loc === loc), j = RJ.filter(r => r.loc === loc);
    const go = (t: string | null) => (c: Clave | null): Lista => ({ tipo: "L", loc, dim: t === null ? undefined : "t", g: t ?? undefined, c: c ?? undefined });
    return { l: loc, pills: [...TIPOS.map(([k, l]) => pill(l, false, a.filter(r => r.t === k), j.filter(r => r.t === k), go(k), true, `${loc} · ${l}`)), pill("Total", true, a, j, go(null), true, loc)], ...barra(loc, a, j) };
  });

  // ───── un perfil: tarjetas por empresa (departamento en empleados) y pastillas por rol o unidad ─────
  const dim = por === "E" ? "dep" as const : "emp" as const, dim2 = por === "T" ? "vr" as const : "perf" as const;
  const g1 = (r: Acceso | Rechazo) => r[dim], g2 = (r: Acceso | Rechazo) => (dim2 === "vr" ? ("veh" in r ? vehRem(r) : "Sin vehículo") : r.perf);
  const perfil = por === "G" ? [] : ubics.map(loc => {
    const A = RR.filter(r => r.loc === loc), J = RJ.filter(r => r.loc === loc);
    const tarjetas = [...new Set([...A.map(g1), ...(rj ? J.map(g1) : [])])].map(g => {
      const a = A.filter(r => g1(r) === g), j = J.filter(r => g1(r) === g);
      const go = (h: string | null) => (c: Clave | null): Lista => ({ tipo: "L", loc, dim, g, dim2: h === null ? undefined : dim2, g2: h ?? undefined, c: c ?? undefined });
      const subs = [...new Set([...a.map(g2), ...(rj ? j.map(g2) : [])])].sort((u, v) => +(u === "Sin vehículo") - +(v === "Sin vehículo") || porNombre(u, v));
      const nom = g === NADA ? (por === "E" ? "Sin departamento" : "Sin empresa") : g;
      return { np: cuantos(a, r => r.per), l: nom, pills: [...subs.map(h => pill(h, false, a.filter(r => g2(r) === h), j.filter(r => g2(r) === h), go(h), false, `${nom} · ${h}`)), pill("Total", true, a, j, go(null), false, nom)], ...barra(nom, a, j) };
    }).sort((u, v) => v.np - u.np || porNombre(u.l, v.l));
    return { l: loc, tarjetas };
  });

  const exceden = cuantos(RR.filter(r => r.s !== "SS" && excede(x, r) > 0), r => r.per);
  const aviso = dia ? `${plural(exceden, "persona excede", "personas exceden")} su tiempo permitido` : `${plural(exceden, "persona excedió", "personas excedieron")} su tiempo permitido`;
  return { conteos, exceden, aviso, global, perfil };
};
