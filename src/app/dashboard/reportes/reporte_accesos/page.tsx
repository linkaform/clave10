"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BarChart3, CalendarDays, ChevronLeft, FileDown, FileSpreadsheet, LayoutDashboard, Loader2, RefreshCw, Search, Table2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetVisitTransportista } from "@/hooks/useGetVisitTransportista";
import { useSelectedLocationsStore } from "@/store/useSelectedLocationsStore";
import { KpiChip, SegTabs } from "../components/shared/ui";
import { AvisoDesactualizado, BOTON_BARRA, BarraSeleccion, ErrorCarga, PAGINAS, Vacio, useAncha, useEncabezado } from "../components/shared/pagina";
import { ReportSkeleton } from "../components/ReportSkeleton";
import { FechaPicker } from "../components/shared/periodo/FechaPicker";
import { PeriodNav } from "../components/shared/periodo/PeriodNav";
import { PERIOD_VIEWS, PeriodView, shiftPeriod } from "../components/shared/periodo/period";
import { ChartCard } from "../components/shared/graficas/Charts";
import { ChartSkeleton } from "../components/shared/graficas/ChartSkeleton";
import { AREA_IMPRESION, EstiloImpresion, imprimirGrafica, imprimirTodas } from "../components/shared/graficas/imprimir";
import { ReportTable } from "../components/shared/tabla/ReportTable";
import { descargarExcel } from "../components/shared/excel";
import { plural, sod } from "../components/shared/formato";
import { MultiCombo } from "../components/shared/filtros/MultiCombo";
import { Seccion } from "../components/shared/filtros/Seccion";
import { QuickFilters, QuickPill } from "../components/shared/filtros/QuickFilters";
import { PanelAnim } from "../components/shared/filtros/PanelAnim";
import { BotonFiltros } from "../components/shared/filtros/BotonFiltros";
import { RailResumen } from "../components/shared/drawer/RailResumen";
import { PanelResumen } from "../components/shared/drawer/PanelResumen";
import { PanelesDetalle } from "../components/shared/drawer/PanelesDetalle";
import { Aviso } from "../components/accesos/Aviso";
import { CalendarioDia, CalendarioPeriodo, Interruptor } from "../components/accesos/Calendario";
import { Corregir } from "../components/accesos/Corregir";
import { Inspeccion, Materiales } from "../components/accesos/Inspecciones";
import { PaseEntrada } from "../components/accesos/PaseEntrada";
import { Tablero } from "../components/accesos/Tablero";
import { BotonConteo, Desplegable, Limpiar, TRAZO } from "../components/accesos/piezas";
import { useDetalleAcceso, useReporteAccesos } from "./lib/api";
import { Entrada, Estatus, F0, FDEF, FKey, FV, Filtros, NADA, OP, Por, ST, Vista, contexto, cuantos, enriquecer, enriquecerRechazos, filtrosDe, n, palabras, pasa, periodo, personasT, porNombre, rangoDe, uniq } from "./lib/core";
import { tablero } from "./lib/tablero";
import { AGRUPA, Agrupa } from "./lib/calendario";
import { nomina, patio, soloGrupos, tabla } from "./lib/tabla";
import { graficas, refDe } from "./lib/cards";
import { PanelRef, camposPase, panelSpec, registrosDe, resumenSpec } from "./lib/paneles";

const POR: { value: Por; label: string }[] = [
  { value: "G", label: "Global" }, { value: "V", label: "Visita" }, { value: "C", label: "Contratista" }, { value: "T", label: "Transportista" }, { value: "E", label: "Empleado" },
];
const VISTAS: [Vista, string, typeof BarChart3][] = [["tablero", "Vista de tablero", LayoutDashboard], ["calendario", "Vista de calendario", CalendarDays], ["tabla", "Vista de tabla", Table2], ["graficas", "Vista de gráficas", BarChart3]];
const EST_V: Estatus[] = ["AD", "OK", "SS"];
const periodosDe = (v: Vista) => PERIOD_VIEWS.filter(o => (v === "tablero" ? ["dia", "semana", "mes"].includes(o.value) : v !== "calendario" || o.value !== "anio"));
const alternar = <T,>(l: T[], k: T) => (l.includes(k) ? l.filter(q => q !== k) : [...l, k]);

const ReporteAccesosPage = () => {
  const router = useRouter();
  const ancha = useAncha(), { ref: cab, top } = useEncabezado();
  const [ahora, setAhora] = useState(() => Date.now());
  const [por, setPor] = useState<Por>("G");
  const [vista, setVista] = useState<Vista>("calendario");
  const [per, setPer] = useState<PeriodView>("semana");
  const [ref, setRef] = useState(() => sod(Date.now()));
  const [F, setF] = useState<Filtros>(F0);
  const [grp, setGrp] = useState<"P" | "E">("P");
  const [rap, setRap] = useState<string[]>([]);
  const [agPor, setAgPor] = useState<Partial<Record<Por, { on: boolean; k: Agrupa }>>>({});
  const [elegidas, setElegidas] = useState<number[]>([]);
  const esTablero = vista === "tablero", esCal = vista === "calendario", esTabla = vista === "tabla", esGraf = vista === "graficas";
  const hoy = sod(ahora);

  // ───── datos ─────
  const { selectedLocations } = useSelectedLocationsStore();
  const p = useMemo(() => periodo(per, ref, hoy), [per, ref, hoy]);
  const rango = rangoDe(p, vista, hoy);
  const { data, dataUpdatedAt, isFetching, error, refetch } = useReporteAccesos(selectedLocations, rango.desde, rango.hasta);
  const hayDatos = data !== undefined, actualizando = hayDatos && isFetching;
  // Quién sigue adentro y cuánto lleva se cuenta a la hora en que llegaron los datos
  useEffect(() => { if (dataUpdatedAt) setAhora(Date.now()); }, [dataUpdatedAt]);
  const recargar = async () => { const r = await refetch(); setAhora(Date.now()); if (!r.error) toast.success("Se actualizaron los registros"); };

  const base = useMemo(() => {
    const de = <T extends { loc: string }>(l: T[]) => (selectedLocations.length ? l.filter(r => selectedLocations.includes(r.loc)) : l);
    const todos = de(enriquecer(data?.accesos ?? [], ahora)), rechazos = de(enriquecerRechazos(data?.rechazados ?? []));
    return { todos, rechazos, ubics: selectedLocations.length ? selectedLocations : uniq([...todos, ...rechazos].map(r => r.loc)).sort(porNombre) };
  }, [data, selectedLocations, ahora]);
  const ent: Entrada = useMemo(() => ({ ...base, por, vista, p, ahora, F, grp, rap }), [base, por, vista, p, ahora, F, grp, rap]);
  const x = useMemo(() => contexto(ent), [ent]);
  const w = palabras(por), multi = x.multi;

  const tab = useMemo(() => (esTablero ? tablero(x) : null), [x, esTablero]);
  // Transportistas trae dos tablas: accesos y control de patio
  const tablas = useMemo(() => (!esTabla ? [] : x.por === "T" ? [tabla(x), patio(x)] : [tabla(x)]), [x, esTabla]);
  const [tablaId, setTablaId] = useState("");
  const spec = tablas.find(t => t.id === tablaId) ?? tablas[0];
  const cards = useMemo(() => (esGraf ? graficas(x) : []), [x, esGraf]);
  const resumen = useMemo(() => (esGraf ? resumenSpec(x) : null), [x, esGraf]);

  // ───── cambios de pestaña, vista y periodo ─────
  const poner = (o: Partial<Filtros>) => setF(s => ({ ...s, ...o }));
  const cambiarPor = (k: Por) => {
    setPor(k);
    setGrp(k === "C" || k === "T" ? "E" : "P");
    setRap([]);
    setF(s => ({ ...s, op: [], f: { ...s.f, perf: [], host: [] } }));
  };
  const cambiarPer = (k: PeriodView) => { setPer(k); if (esGraf && k !== "dia") poner({ st: [] }); };
  const cambiarVista = (k: Vista) => {
    if (k === vista) return;
    const v: PeriodView = k === "tablero" ? "dia" : esTablero ? "semana" : k === "calendario" && per === "anio" ? "mes" : per;
    setVista(k);
    setPer(v);
    setRap([]);
    if (k === "tabla" || k === "tablero" || (k === "graficas" && v !== "dia")) poner({ st: [] });
    if (k === "graficas") poner({ q: "" });
  };
  const ir = (d: Date) => setRef(Math.min(hoy, sod(d.getTime())));
  const navegar = { view: per, date: new Date(ref), label: p.label, onPick: ir };

  // ───── filtros y resumen: nunca abiertos los dos ─────
  // El tablero abre con los filtros y las gráficas con el resumen; calendario y tabla, sin ninguno.
  const [filtrosOn, setFiltrosOn] = useState(false);
  const [resumenOn, setResumenOn] = useState(true);
  const cerroFiltros = useRef(false), cajaFiltros = useRef<HTMLElement>(null);
  useEffect(() => {
    if (ancha === null) return;
    setFiltrosOn(ancha && esTablero);
    setResumenOn(ancha);
    cerroFiltros.current = false;
  }, [ancha, esTablero, vista]);
  useEffect(() => { if (ancha && esGraf) { setResumenOn(true); setFiltrosOn(false); } }, [por, ancha, esGraf]);
  const abrirFiltros = () => { setFiltrosOn(true); setResumenOn(false); cerroFiltros.current = false; };
  const cerrarFiltros = () => { setFiltrosOn(false); cerroFiltros.current = true; };
  const abrirResumen = () => { setResumenOn(true); setFiltrosOn(false); };
  const cerrarResumen = () => { setResumenOn(false); if (ancha && !cerroFiltros.current) setFiltrosOn(true); };
  // En calendario y tabla el panel se cierra al hacer clic fuera
  useEffect(() => {
    if (!filtrosOn || !(esCal || esTabla)) return;
    const fuera = (e: MouseEvent) => { if (!cajaFiltros.current?.contains(e.target as Node)) setFiltrosOn(false); };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [filtrosOn, esCal, esTabla]);

  // ───── paneles de detalle (hasta dos) ─────
  const [paneles, setPaneles] = useState<PanelRef[]>([]);
  useEffect(() => setPaneles([]), [por, vista, per, ref]);
  const abrir = useCallback((r: PanelRef) => setPaneles([r]), []);
  const irDesde = (i: number, r: PanelRef) => setPaneles(l => [l[i], r]);
  const cerrarPanel = useCallback((i: number) => setPaneles(l => l.filter((_, k) => k !== i)), []);
  // Registro de la visita de cada panel de transportistas
  const idVisita = (i: number) => { const r = paneles[i]; return (r?.tipo === "r" || r?.tipo === "insp") && x.todos.some(q => q.id === r.id && q.origen === "transportista") ? r.id : ""; };
  const v0 = useGetVisitTransportista(idVisita(0)), v1 = useGetVisitTransportista(idVisita(1));
  const visita0 = v0.isLoading ? undefined : v0.data, visita1 = v1.isLoading ? undefined : v1.data;
  const abiertos = useMemo(() => paneles.map((r, i) => panelSpec(x, r, i ? visita1 : visita0)).filter(s => s !== null), [x, paneles, visita0, visita1]);
  // Fotos, correcciones y permiso para corregir del acceso de cada panel (los de transportistas no tienen)
  const idDe = (i: number) => { const r = abiertos[i]?.accesos?.[0]; return r?.origen === "acceso" ? r.id : undefined; };
  const detalles = [useDetalleAcceso(idDe(0)), useDetalleAcceso(idDe(1))];
  const specs = abiertos.map((s, i) => {
    const d = detalles[i].data;
    return {
      ...s, secs: s.secs.filter(q => q.k !== "corregir" || d?.puede_corregir),
      chips: d?.correcciones.length && s.accesos?.length === 1 && s.id.startsWith("r") ? [...s.chips, { t: "Corregido", bg: "rgba(245,158,11,.14)", fg: "#B45309" }] : s.chips,
    };
  });
  const aparte = (cual: string, i: number) => {
    const v = i ? visita1 : visita0;
    if (v && paneles[i]?.tipo === "insp") return cual === "materiales" ? <Materiales materiales={v.materiales} /> : <Inspeccion key={v.id} registros={registrosDe(v, cual)} />;
    const l = abiertos[i]?.accesos ?? [];
    if (!l.length) return null;
    return cual === "corregir"
      ? <Corregir key={abiertos[i].id} x={x} accesos={l.filter(r => r.origen === "acceso")} />
      : <PaseEntrada campos={camposPase(x, l[0], abiertos[i].id.startsWith("r"))} detalle={detalles[i].data} cargando={detalles[i].isLoading} />;
  };

  // ───── tabla y descargas ─────
  const resetKey = `${por}|${spec?.id}|${vista}|${per}|${p.a}|${grp}|${JSON.stringify(F)}`;
  useEffect(() => setElegidas([]), [resetKey, data]);
  const descargar = (filas?: number[]) => {
    if (!spec) return;
    const q = new Set(filas);
    descargarExcel([filas ? { ...spec, grp: undefined, rows: spec.rows.filter((_, i) => q.has(i)) } : soloGrupos(spec)], `Reporte de accesos - ${spec.ids ? spec.title : !filas && spec.grp ? w.Es : spec.id === "emp" ? "Empresas" : "Personas"} - ${p.label}`);
    setElegidas([]);
    toast.success("Se descargaron los registros");
  };

  // ───── avisos flotantes ─────
  const [alerta, setAlerta] = useState(true);
  useEffect(() => setAlerta(true), [vista]);
  const corte = por === "C" && per === "quincena" && (esCal || esTabla);
  const [cortesVistos, setCortesVistos] = useState<number[]>([]);
  const exportarNomina = () => { descargarExcel([nomina(x)], `Nómina de contratistas - ${p.label}`); toast.success("Se exportó la nómina de la quincena"); };

  // ───── panel de filtros ─────
  const usa = filtrosDe(por, multi);
  const activos = F.st.length + F.ves.length + F.op.length + usa.reduce((a, k) => a + F.f[k].length, 0);
  const cuentas = useMemo(() => {
    const de = (salvo: Parameters<typeof pasa>[2]) => x.base.filter(r => pasa(ent, r, salvo));
    const st = de("st"), ves = de("ves"), op = de("op");
    const combos = filtrosDe(por, multi).map(k => {
      const conteo: Record<string, number> = {};
      de(k).forEach(r => { const v = FV[k](r); if (v && v !== NADA) conteo[v] = (conteo[v] ?? 0) + 1; });
      return { k, conteo, opciones: Object.keys(conteo).sort(porNombre) };
    });
    return {
      combos, personas: cuantos(x.R, r => r.per), empresas: cuantos(x.R, r => r.emp),
      st: EST_V.map(k => ({ key: k, label: ST[k].l, count: st.filter(r => r.s === k).length })),
      ves: [{ key: "VEH", label: "Con vehículo", count: ves.filter(r => r.veh).length }, { key: "EQ", label: "Con equipo", count: ves.filter(r => r.eq).length }],
      op: (["E", "R"] as const).map(k => ({ key: k, label: OP[k].ls, count: op.filter(r => r.op === k).length })),
    };
  }, [x, ent, por, multi]);
  const pildoras = (titulo: string, cnt: number, pills: QuickPill[], active: string[], onToggle: (k: string) => void) => (
    <Seccion titulo={titulo} cnt={cnt}><QuickFilters pildora claro todos pills={pills} active={active} onToggle={onToggle} /></Seccion>
  );
  const verPor = por !== "E" && (esGraf || (esTabla && !p.dia && por !== "C" && por !== "T"));

  const filterPanel = (
    <aside
      ref={cajaFiltros}
      aria-label="Filtros"
      className={`flex w-[280px] flex-none flex-col overflow-y-auto bg-c10-surface px-[18px] pb-[18px] shadow-[0_1px_2px_rgba(15,23,42,.04),0_6px_20px_rgba(15,23,42,.04)] ${ancha ? "sticky rounded-2xl" : "fixed bottom-0 left-0 top-0 z-50"}`}
      style={ancha ? { top: `calc${top}`, maxHeight: `calc(100vh - ${top} - 16px)` } : undefined}
    >
      <div className="sticky top-0 z-[4] -mx-[18px] flex items-center justify-between border-b border-c10-sunken bg-c10-surface px-[18px] pb-3 pt-4">
        <span className="flex items-center gap-2">
          <button type="button" title="Ocultar filtros" aria-label="Ocultar filtros" onClick={cerrarFiltros} className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-c10-sunken text-c10-secondary transition-colors hover:bg-c10-blue-light hover:text-button-primary">
            <ChevronLeft size={16} />
          </button>
          <h2 className="m-0 text-base font-semibold text-c10-title">Filtros</h2>
          {activos > 0 && <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-button-primary px-[5px] text-[11px] font-bold text-white">{activos}</span>}
        </span>
        <button type="button" onClick={() => setF(s => ({ ...F0, q: s.q }))} className="h-7 rounded-md px-2 text-sm font-semibold text-button-primary hover:bg-c10-blue-subtle">Limpiar</button>
      </div>
      <div className="-mt-px [&>*:first-child]:border-t-0">
        {esGraf && (
          <>
            <Seccion titulo="Período">
              <div role="group" aria-label="Período" className="flex flex-wrap gap-1.5">
                {periodosDe(vista).map(v => (
                  <button key={v.value} type="button" aria-pressed={per === v.value} onClick={() => cambiarPer(v.value)} className={`h-[30px] flex-none whitespace-nowrap rounded-full px-3 text-[13px] transition-colors ${per === v.value ? "bg-c10-blue-light font-semibold text-button-primary-hover" : "bg-c10-sunken font-medium text-c10-label hover:bg-c10-line"}`}>{v.label}</button>
                ))}
              </div>
            </Seccion>
            <Seccion titulo="Fecha"><FechaPicker {...navegar} /></Seccion>
            {p.dia && pildoras("Estatus", 0, cuentas.st, F.st, k => poner({ st: alternar(F.st, k as Estatus) }))}
            {por === "T" && pildoras("Operación", 0, cuentas.op, F.op, k => poner({ op: alternar(F.op, k as "E" | "R") }))}
          </>
        )}
        {verPor && pildoras("Ver por", 0, [{ key: "P", label: "Persona", count: cuentas.personas }, { key: "E", label: w.E, count: cuentas.empresas }], [grp], k => setGrp(k as "P" | "E"))}
        {cuentas.combos.map(({ k, conteo, opciones }) => {
          const linea = k === "emp" && por === "T";
          return (
            <div key={k} className="border-t border-c10-sunken py-3.5">
              <MultiCombo claro simple conteo={conteo} label={linea ? "Línea" : FDEF[k].t} placeholder={linea ? "Buscar línea" : FDEF[k].ph} options={opciones} value={F.f[k]} onChange={v => setF(s => ({ ...s, f: { ...s.f, [k]: v } as Record<FKey, string[]> }))} />
            </div>
          );
        })}
        {pildoras("Vehículos y equipos", F.ves.length, cuentas.ves, F.ves, k => poner({ ves: alternar(F.ves, k as "VEH" | "EQ") }))}
      </div>
    </aside>
  );

  // ───── barra de tablero, calendario y tabla ─────
  const opAg = AGRUPA[por], ag = agPor[por] ?? { on: por === "C", k: opAg[0][0] }, agL = opAg.find(o => o[0] === ag.k)?.[1].toLowerCase();
  const barra = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <PeriodNav sinFuturo {...navegar} isCurrent={p.b >= hoy} onPrev={() => ir(shiftPeriod(per, new Date(ref), -1))} onNext={() => ir(shiftPeriod(per, new Date(ref), 1))} onToday={() => setRef(hoy)} />
      <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
        {esTabla && (
          <button type="button" title="Descargar Excel" aria-label="Descargar Excel" disabled={!spec?.rows.length} onClick={() => descargar()} className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-green-600 text-white transition-colors hover:bg-green-700 disabled:opacity-50">
            <FileDown size={18} />
          </button>
        )}
        {esCal && (
          <div className={`flex items-center gap-2 ${p.dia ? "opacity-50" : ""}`}>
            <Interruptor on={ag.on && !p.dia} disabled={p.dia} title={p.dia ? "Disponible en semana, quincena y mes" : ag.on ? "Quitar agrupación" : `Agrupar por ${agL}`} onClick={() => setAgPor(s => ({ ...s, [por]: { ...ag, on: !ag.on } }))} />
            <Desplegable texto label="Agrupar por" disabled={p.dia} activo={ag.on && !p.dia} opciones={opAg} valor={ag.k} onChange={k => setAgPor(s => ({ ...s, [por]: { on: true, k } }))} />
          </div>
        )}
        <SegTabs<PeriodView> label="Período" variant="outline" value={per} onChange={cambiarPer} options={periodosDe(vista)} />
      </div>
    </div>
  );
  const barraCal = (
    <div className="flex flex-col gap-3 px-4 py-3">
      {barra}
      <div className="flex flex-wrap items-center gap-1.5">
        {cuentas.st.map(({ key: k, label, count }) => <BotonConteo key={k} l={label} title={ST[k].desc} v={n(count)} d={TRAZO[k]} bg={ST[k].bg} fg={ST[k].ic} on={F.st.includes(k)} onClick={() => poner({ st: alternar(F.st, k) })} />)}
        {F.st.length > 0 && <Limpiar onClick={() => poner({ st: [] })} />}
      </div>
    </div>
  );
  const abrirDia = useCallback((key: string, dia: number) => abrir({ tipo: "p", key, dia }), [abrir]);

  const contenido = () => {
    if (tab) return (
      <div className="flex min-w-0 flex-col rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line),0_6px_20px_rgba(15,23,42,.04)]">
        <div className="px-4 py-3">{barra}</div>
        <Tablero t={tab} activos={rap} onActivos={setRap} onGo={abrir} />
      </div>
    );
    if (esCal) return p.dia
      ? <CalendarioDia x={x} barra={barraCal} onAbrir={abrirDia} />
      : <CalendarioPeriodo x={x} ag={ag.on ? ag.k : null} resetKey={resetKey} barra={barraCal} onAbrir={abrirDia} onPersona={nom => setF(s => ({ ...s, f: { ...s.f, per: [nom] } }))} />;
    if (esTabla && spec) return <ReportTable key={tablas[0].id} tablas={tablas} activa={spec} onActiva={setTablaId} onFila={spec.ids && (i => abrir({ tipo: "r", id: spec.ids![i] }))} toolbar={barra} resetKey={resetKey} sel={elegidas} onSel={setElegidas} sizes={PAGINAS} flechas natural vacio={<Vacio />} />;
    return cards.map(cd => <ChartCard key={cd.title} card={cd} act={[]} quick={[]} onSelect={s => abrir(refDe(s))} onPdf={imprimirGrafica} />);
  };
  // Las donas de transportistas van juntas en un renglón
  const donas = cards.filter(c => c.kind === "dona"), resto = cards.filter(c => c.kind !== "dona");

  return (
    <div className={`${AREA_IMPRESION} flex min-h-[calc(100vh-64px)] w-full flex-col bg-c10-canvas text-sm text-c10-text`}>
      <EstiloImpresion />
      {/* Cabecera */}
      <div ref={cab} className="sticky top-[var(--c10-header-h,65px)] z-30 flex flex-wrap items-center gap-x-3 gap-y-2.5 bg-c10-canvas px-6 pb-3 pt-6 print:static max-md:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 title="Reporte de accesos" className="m-0 truncate text-xl font-semibold leading-tight tracking-[-.02em] text-c10-title">Reporte de accesos</h1>
          {hayDatos ? <KpiChip>{plural(x.R.length, "registro", "registros")}</KpiChip> : !error && <Skeleton className="h-[22px] w-20 rounded-full" />}
          <button type="button" title="Actualizar registros" aria-label="Actualizar registros" disabled={isFetching} onClick={recargar} className="inline-flex h-7 w-7 flex-none items-center justify-center rounded-full text-c10-faint transition-colors hover:bg-c10-blue-subtle hover:text-button-primary print:hidden">
            <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
          </button>
        </div>
        <div className="ml-auto flex min-w-0 flex-[1_1_auto] flex-wrap items-center justify-end gap-2 print:hidden">
          {esGraf ? (
            <button type="button" title="Descargar gráficas en PDF" aria-label="Descargar gráficas en PDF" disabled={!hayDatos} onClick={imprimirTodas} className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-red-600 text-white transition-colors hover:bg-red-700 disabled:opacity-50">
              <FileDown size={20} />
            </button>
          ) : (
            <label className="flex h-10 min-w-[160px] max-w-[320px] flex-[1_1_220px] items-center gap-2 rounded-lg border border-c10-line bg-c10-surface px-3 text-c10-faint focus-within:border-button-primary focus-within:shadow-[0_0_0_3px_rgba(59,130,246,.15)]">
              <Search size={16} className="flex-none" aria-hidden="true" />
              <input type="search" aria-label="Buscar" placeholder="Buscar persona, empresa o placas" value={F.q} onChange={e => poner({ q: e.target.value })} className="h-full min-w-0 flex-1 text-ellipsis bg-transparent text-sm text-c10-title outline-none placeholder:text-c10-faint" />
            </label>
          )}
          <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
            <SegTabs<Por> label="Tipo de acceso" value={por} onChange={cambiarPor} options={POR} />
          </div>
          <div role="group" aria-label="Tipo de vista" className="inline-flex h-10 flex-none overflow-hidden rounded-lg border border-c10-line bg-c10-surface">
            {VISTAS.map(([k, l, Ic]) => (
              <button key={k} type="button" title={l} aria-label={l} aria-pressed={vista === k} onClick={() => cambiarVista(k)} className={`inline-flex w-12 items-center justify-center border-l border-c10-line transition-colors first:border-l-0 ${vista === k ? "bg-button-primary text-white" : "text-c10-secondary hover:bg-c10-sunken"}`}>
                <Ic size={18} />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-start gap-4 px-6 pb-24 pt-4 max-md:px-4">
        {filtrosOn && !ancha && <div className="fixed inset-0 z-50 bg-white/70" onClick={cerrarFiltros} />}
        <PanelAnim open={filtrosOn}>{filterPanel}</PanelAnim>
        {!filtrosOn && <div className="contents print:hidden"><BotonFiltros activos={activos} onOpen={abrirFiltros} /></div>}

        <main className="flex min-w-0 flex-1 flex-col gap-4">
          {error && hayDatos && !isFetching && <AvisoDesactualizado onReintentar={recargar} />}
          {!hayDatos ? (
            error && !isFetching ? <ErrorCarga mensaje={error.message} onReintentar={recargar} /> : (
              <>
                <p role="status" className="m-0 inline-flex items-center gap-2 text-[13px] text-c10-meta"><Loader2 size={15} className="animate-spin" aria-hidden="true" />Cargando accesos…</p>
                {esGraf ? <ChartSkeleton cards={cards} /> : <ReportSkeleton variant={esTablero ? "cards" : esCal ? "grid" : "table"} />}
              </>
            )
          ) : (
            <div className={`flex min-w-0 flex-col gap-4 transition-opacity ${esGraf ? "leading-[1.43]" : ""} ${actualizando ? "opacity-60" : ""}`}>
              {esGraf && donas.length ? (
                <>
                  <div className="flex flex-wrap gap-4 [&>*]:flex-[1_1_300px]">{donas.map(cd => <ChartCard key={cd.title} card={cd} act={[]} quick={[]} onSelect={s => abrir(refDe(s))} onPdf={imprimirGrafica} />)}</div>
                  {resto.map(cd => <ChartCard key={cd.title} card={cd} act={[]} quick={[]} onSelect={s => abrir(refDe(s))} onPdf={imprimirGrafica} />)}
                </>
              ) : contenido()}
            </div>
          )}
        </main>

        {resumen && hayDatos && (resumenOn
          ? <PanelResumen angosto ocultar spec={resumen} top={top} wide={ancha !== false} onGo={abrir} onClose={cerrarResumen} />
          : <div className="sticky flex-none" style={{ top: `calc${top}` }}><RailResumen titulo={resumen.tit} onOpen={abrirResumen} /></div>)}
      </div>

      {specs.length > 0 && <PanelesDetalle specs={specs} onGo={irDesde} onVer={() => router.push("/dashboard/bitacoras")} onClose={cerrarPanel} velo={esTablero || esCal} desdeTabs={2} verTitulo="Ver todos en la bitácora de accesos" aparte={aparte} />}

      {elegidas.length > 0 && spec && (
        <BarraSeleccion cuantos={elegidas.length} onQuitar={() => setElegidas([])} onDescargar={() => descargar(elegidas)}>
          {corte && <button type="button" onClick={exportarNomina} className={`${BOTON_BARRA} bg-white/15 text-white hover:bg-white/25`}><FileSpreadsheet size={16} aria-hidden="true" />Exportar Nómina</button>}
        </BarraSeleccion>
      )}

      {tab && hayDatos && alerta && p.esHoy && tab.exceden > 0 && !specs.length && (
        <Aviso rojo dura={14000} titulo={personasT(tab.exceden)} lineas={[`${tab.exceden === 1 ? "Excede" : "Exceden"} su tiempo permitido.`]} boton="Ver Personas" onBoton={() => { setAlerta(false); abrir({ tipo: "L", c: "ex" }); }} onClose={() => setAlerta(false)} />
      )}
      {corte && hayDatos && !cortesVistos.includes(p.a) && !specs.length && !elegidas.length && (
        <Aviso titulo={p.b >= hoy ? "Quincena en curso" : "Quincena terminada"} lineas={[`Corte de nómina ${p.label}.`, "Revisa las horas antes de exportarla."]} boton="Exportar Nómina" onBoton={exportarNomina} onClose={() => setCortesVistos(l => [...l, p.a])} />
      )}
    </div>
  );
};

export default ReporteAccesosPage;
