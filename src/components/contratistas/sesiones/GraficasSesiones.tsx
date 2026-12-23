"use client";
// CF-03 · Configuraciones › Sesiones › Gráficas: periodo (Mes / Año con Hoy y flechas), KPIs con
// cambio contra el periodo anterior, cumplimiento de sesiones, mapa de calor de asistencia,
// sesiones por tipo, ranking por asistencia y responsables. Solo divs y CSS, sin librería.
// Diseño: Inicio.dc.html, ssnIsGraf. Cálculos en metricasSesiones.ts.
import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, BadgeCheck, CalendarCheck, ChevronLeft, ChevronRight, ClipboardCheck, Flame, ListChecks, ChartPie, Trophy, UserCheck, UserRound, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { BotonIcono } from "@/components/contratistas/ui";
import { MESES } from "@/components/contratistas/vigencia";
import type { Sesion } from "@/types/contratistas";
import { ICONO_TIPO } from "./piezas";
import { COLOR_TIPO } from "./sesiones";
import {
  CUMPLIMIENTO_SESION, DIAS_CALOR, FRANJAS, NOMBRE_DIA, cumplimiento, enPeriodo, mapaCalor, metricas, pct, periodo, porTipo, ranking, responsables,
  type ModoPeriodo,
} from "./metricasSesiones";

const hoyIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const num = (n: number) => n.toLocaleString("es-MX");
const COLOR_CUMPLIMIENTO: Record<(typeof CUMPLIMIENTO_SESION)[number], string> = {
  Completa: "bg-green-600",
  "No aprobada": "bg-amber-500",
  "No tomada": "bg-red-600",
  Programada: "bg-slate-400",
};

export function GraficasSesiones({ sesiones, cargando }: { sesiones: Sesion[]; cargando?: boolean }) {
  const [modo, setModo] = useState<ModoPeriodo>("mes");
  const [ref, setRef] = useState(hoyIso);
  const [rk, setRk] = useState<"mayor" | "menor">("mayor");

  const rango = periodo(modo, ref);
  const previo = periodo(modo, ref, -1);
  const del = useMemo(() => sesiones.filter((s) => enPeriodo(s, rango)), [sesiones, rango[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const ant = useMemo(() => sesiones.filter((s) => enPeriodo(s, previo)), [sesiones, previo[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const M = metricas(del);
  const P = metricas(ant);
  const textoPeriodo = modo === "anio" ? ref.slice(0, 4) : `${MESES[Number(rango[0].slice(5, 7)) - 1]} ${rango[0].slice(0, 4)}`;
  const mover = (n: number) => setRef(periodo(modo, ref, n)[0]);

  const kpis: { icono: ReactNode; titulo: string; valor: string; unidad?: string; sub: string; delta: number | null; sufijo: string }[] = [
    { icono: <CalendarCheck />, titulo: "Sesiones realizadas", valor: num(M.realizadas), sub: `${M.programadas} ${M.programadas === 1 ? "programada" : "programadas"} · ${M.canceladas} ${M.canceladas === 1 ? "cancelada" : "canceladas"}`, delta: M.realizadas - P.realizadas, sufijo: "" },
    { icono: <Users />, titulo: "Personas capacitadas", valor: num(M.personas), sub: `${num(M.inscripciones)} inscripciones en sesiones realizadas`, delta: M.personas - P.personas, sufijo: "" },
    { icono: <UserCheck />, titulo: "Asistencia promedio", valor: `${pct(M.asistieron, M.inscripciones)}%`, sub: `${num(M.asistieron)} de ${num(M.inscripciones)} inscritos asistieron`, delta: P.inscripciones ? pct(M.asistieron, M.inscripciones) - pct(P.asistieron, P.inscripciones) : null, sufijo: " pts" },
    { icono: <BadgeCheck />, titulo: "Acreditación", valor: `${pct(M.acreditaron, M.inscripciones)}%`, sub: `${num(M.acreditaron)} personas acreditaron`, delta: P.inscripciones ? pct(M.acreditaron, M.inscripciones) - pct(P.acreditaron, P.inscripciones) : null, sufijo: " pts" },
    { icono: <ClipboardCheck />, titulo: "Calificación promedio", valor: M.promedio == null ? "---" : String(M.promedio), unidad: M.promedio == null ? undefined : "/100", sub: M.examenes ? `${M.examenes} exámenes · ${pct(M.aprobados, M.examenes)}% aprobados` : "Sin exámenes en el periodo", delta: M.promedio != null && P.promedio != null ? M.promedio - P.promedio : null, sufijo: " pts" },
  ];

  const cum = cumplimiento(del);
  const totalCum = Object.values(cum).reduce((a, b) => a + b, 0);
  const calor = mapaCalor(del);
  const mejor = (() => {
    let best: { i: number; j: number; v: number } | null = null;
    calor.forEach((f, i) => f.forEach((v, j) => { if (v != null && (!best || v > best.v)) best = { i, j, v }; }));
    return best as { i: number; j: number; v: number } | null;
  })();
  const rank = ranking(del);
  const filasRank = (rk === "mayor" ? rank : [...rank].reverse()).slice(0, 5);
  const tipos = porTipo(del);
  const resp = responsables(del);

  return (
    <div className={cn("flex flex-col gap-4 transition-opacity", cargando && "opacity-50")}>
      {/* Periodo */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-c10-surface px-4 py-3 shadow-[0_0_0_1px_var(--c10-line)]">
        <button type="button" onClick={() => setRef(hoyIso())} className="h-9 rounded-lg border border-c10-line px-3 text-sm font-medium text-c10-label hover:border-c10-acc hover:text-c10-acc">Hoy</button>
        <BotonIcono titulo="Periodo anterior" icono={<ChevronLeft />} onClick={() => mover(-1)} />
        <span className="min-w-[140px] text-center text-base font-semibold text-c10-title">{textoPeriodo}</span>
        <BotonIcono titulo="Periodo siguiente" icono={<ChevronRight />} onClick={() => mover(1)} />
        <span className="text-[13px] text-c10-meta">Comparado con el periodo anterior</span>
        <div role="tablist" aria-label="Periodo" className="ml-auto flex overflow-hidden rounded-lg ring-1 ring-c10-line">
          {(["mes", "anio"] as const).map((k, i) => (
            <button
              key={k} type="button" role="tab" aria-selected={modo === k} onClick={() => setModo(k)}
              className={cn("h-9 px-4 text-sm transition-colors", i > 0 && "border-l border-c10-line", modo === k ? "bg-c10-acc font-semibold text-white" : "font-medium text-c10-secondary hover:bg-c10-sunken")}
            >
              {k === "mes" ? "Mes" : "Año"}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
        {kpis.map((k) => (
          <div key={k.titulo} className="flex flex-col gap-1.5 rounded-xl bg-c10-surface p-4 shadow-[0_0_0_1px_var(--c10-line)]">
            <span className="flex items-center gap-2 text-[13px] font-medium text-c10-secondary">
              <span className="flex size-7 items-center justify-center rounded-lg bg-c10-acc-l text-c10-acc [&_svg]:size-4">{k.icono}</span>
              {k.titulo}
            </span>
            <span className="flex items-baseline gap-1 tabular-nums">
              <span className="text-2xl font-semibold text-c10-title">{k.valor}</span>
              {k.unidad && <span className="text-xs text-c10-meta">{k.unidad}</span>}
            </span>
            <span className="text-xs text-c10-meta">{k.sub}</span>
            {k.delta != null && k.delta !== 0 && (
              <span className={cn("inline-flex items-center gap-1 text-xs font-semibold tabular-nums [&_svg]:size-3", k.delta > 0 ? "text-green-700" : "text-red-600")}>
                {k.delta > 0 ? <ArrowUp /> : <ArrowDown />}
                {Math.abs(k.delta)}{k.sufijo} vs. periodo anterior
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Cumplimiento de sesiones */}
      <Seccion icono={<ListChecks />} titulo="Cumplimiento de sesiones" sub={`¿El personal inscrito completó cada sesión? · ${num(totalCum)} inscripciones en el periodo`}>
        {totalCum ? (
          <>
            <div className="flex h-3 overflow-hidden rounded-full bg-c10-sunken">
              {CUMPLIMIENTO_SESION.map((k) => cum[k] > 0 && (
                <span key={k} title={`${k}: ${cum[k]} (${pct(cum[k], totalCum)}%)`} className={COLOR_CUMPLIMIENTO[k]} style={{ width: `${pct(cum[k], totalCum)}%` }} />
              ))}
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
              {CUMPLIMIENTO_SESION.map((k) => (
                <div key={k} className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 text-[13px] text-c10-secondary"><span className={cn("size-2 rounded-full", COLOR_CUMPLIMIENTO[k])} />{k}</span>
                  <span className="text-lg font-semibold tabular-nums text-c10-title">{pct(cum[k], totalCum)}%</span>
                  <span className="text-xs tabular-nums text-c10-meta">{num(cum[k])} inscripciones</span>
                </div>
              ))}
            </div>
          </>
        ) : <Nada>No hay inscripciones en el periodo</Nada>}
      </Seccion>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Mapa de calor */}
        <Seccion icono={<Flame />} titulo="Mapa de calor de asistencia" sub="Día y horario de inicio · % de inscritos que asistieron">
          <div className="grid gap-1" style={{ gridTemplateColumns: `40px repeat(${FRANJAS.length}, minmax(0, 1fr))` }}>
            <span />
            {FRANJAS.map(([, , l]) => <span key={l} className="text-center text-[11px] tabular-nums text-c10-meta">{l}</span>)}
            {DIAS_CALOR.map((d, i) => (
              <div key={d} className="contents">
                <span className="flex items-center text-xs font-medium text-c10-secondary">{NOMBRE_DIA[d]}</span>
                {calor[i].map((v, j) => (
                  <span
                    key={j} title={v == null ? "Sin sesiones" : `${NOMBRE_DIA[d]} ${FRANJAS[j][2]} · ${v}% de asistencia`}
                    className={cn("flex h-9 items-center justify-center rounded-md text-xs font-semibold tabular-nums", v == null ? "bg-c10-sunken text-c10-faint" : v >= 80 ? "text-white" : "text-c10-title")}
                    style={v == null ? undefined : { backgroundColor: `color-mix(in srgb, var(--c10-acc) ${Math.max(12, v)}%, var(--c10-surface))` }}
                  >
                    {v == null ? "·" : `${v}%`}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <span className="text-xs text-c10-meta">
            {mejor ? `Mejor horario: ${NOMBRE_DIA[DIAS_CALOR[mejor.i]]} ${FRANJAS[mejor.j][2]} (${mejor.v}%)` : "Sin sesiones realizadas con horario en el periodo"}
          </span>
        </Seccion>

        {/* Por tipo */}
        <Seccion icono={<ChartPie />} titulo="Sesiones creadas vs. con inscritos" sub="Por tipo de sesión, sin canceladas">
          <div className="flex flex-col gap-3">
            {tipos.map((t) => {
              const Icono = ICONO_TIPO[t.tipo];
              return (
                <div key={t.tipo} className="grid grid-cols-[130px_minmax(0,1fr)_64px] items-center gap-3">
                  <span className="flex items-center gap-2 text-[13px] text-c10-label">
                    <span className={cn("flex size-5 items-center justify-center rounded-full [&_svg]:size-3", COLOR_TIPO[t.tipo].chip)}><Icono aria-hidden /></span>
                    {t.tipo}
                  </span>
                  <span className="h-2 overflow-hidden rounded-full bg-c10-sunken" title={`${t.conInscritos} de ${t.total}`}>
                    <span className={cn("block h-full rounded-full", COLOR_TIPO[t.tipo].punto)} style={{ width: `${pct(t.conInscritos, t.total)}%` }} />
                  </span>
                  <span className="text-right text-xs tabular-nums text-c10-meta">{t.conInscritos} · {t.total}</span>
                </div>
              );
            })}
          </div>
        </Seccion>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Ranking */}
        <Seccion
          icono={<Trophy />} titulo="Ranking de sesiones" sub={`Por % de asistencia · ${textoPeriodo}`}
          extra={
            <div role="tablist" aria-label="Orden" className="flex overflow-hidden rounded-lg ring-1 ring-c10-line">
              {(["mayor", "menor"] as const).map((k, i) => (
                <button
                  key={k} type="button" role="tab" aria-selected={rk === k} onClick={() => setRk(k)}
                  className={cn("h-8 px-3 text-[13px] transition-colors", i > 0 && "border-l border-c10-line", rk === k ? "bg-c10-acc font-semibold text-white" : "font-medium text-c10-secondary hover:bg-c10-sunken")}
                >
                  {k === "mayor" ? "Mayor asistencia" : "Menor asistencia"}
                </button>
              ))}
            </div>
          }
        >
          {filasRank.length ? (
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {filasRank.map((r, i) => (
                <li key={r.s.id} className="grid grid-cols-[20px_minmax(0,1fr)_44px] items-center gap-3" title={`${r.asis} de ${r.ins} inscritos asistieron`}>
                  <span className="text-xs font-semibold tabular-nums text-c10-meta">{i + 1}</span>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="truncate text-[13px] font-medium text-c10-title">{r.s.nombre}</span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-c10-sunken"><span className="block h-full rounded-full bg-c10-acc" style={{ width: `${r.p}%` }} /></span>
                    <span className="text-xs text-c10-meta">{r.s.tipo} · {r.asis} de {r.ins} inscritos</span>
                  </span>
                  <span className="text-right text-sm font-semibold tabular-nums text-c10-title">{r.p}%</span>
                </li>
              ))}
            </ol>
          ) : <Nada>No hay sesiones realizadas en el periodo</Nada>}
        </Seccion>

        {/* Responsables */}
        <Seccion icono={<UserRound />} titulo="Responsables de sesión" sub={`Sesiones impartidas, asistencia y calificación · ${textoPeriodo}`}>
          {resp.length ? (
            <div className="flex flex-col">
              <div className="grid grid-cols-[minmax(0,1fr)_72px_110px_64px] gap-3 border-b border-c10-line pb-2 text-[11px] font-semibold uppercase tracking-[.05em] text-c10-secondary">
                <span>Responsable</span><span className="text-right">Sesiones</span><span>Asistencia</span><span className="text-right">Examen</span>
              </div>
              {resp.map((r) => (
                <div key={r.nombre} className="grid grid-cols-[minmax(0,1fr)_72px_110px_64px] items-center gap-3 border-b border-c10-sunken py-2.5 text-[13px] last:border-0">
                  <span className="flex min-w-0 flex-col"><span className="truncate font-medium text-c10-title">{r.nombre}</span><span className="truncate text-xs text-c10-meta">{r.tipos}</span></span>
                  <span className="text-right tabular-nums">{r.sesiones}</span>
                  <span className="flex items-center gap-2 tabular-nums">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-c10-sunken"><span className="block h-full rounded-full bg-c10-acc" style={{ width: `${r.asistencia}%` }} /></span>
                    {r.asistencia}%
                  </span>
                  <span className="text-right tabular-nums">{r.promedio ?? "---"}</span>
                </div>
              ))}
            </div>
          ) : <Nada>No hay sesiones realizadas en el periodo</Nada>}
        </Seccion>
      </div>
    </div>
  );
}

function Seccion({ icono, titulo, sub, extra, children }: { icono: ReactNode; titulo: string; sub: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line)]">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-c10-acc-l text-c10-acc [&_svg]:size-4">{icono}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-base font-semibold text-c10-title">{titulo}</span>
          <span className="text-[13px] text-c10-meta">{sub}</span>
        </span>
        {extra}
      </div>
      {children}
    </section>
  );
}

const Nada = ({ children }: { children: ReactNode }) => <div className="py-6 text-center text-sm text-c10-meta">{children}</div>;
