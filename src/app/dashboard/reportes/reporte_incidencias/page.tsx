"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BarChart3, ChevronLeft, FileDown, Loader2, RefreshCw, Search, Table2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useSelectedLocationsStore } from "@/store/useSelectedLocationsStore";
import { KpiChip, SegTabs } from "../components/shared/ui";
import { AvisoDesactualizado, BarraSeleccion, ErrorCarga, PAGINAS, Vacio, useAncha, useEncabezado } from "../components/shared/pagina";
import { ReportSkeleton } from "../components/ReportSkeleton";
import { FechaPicker } from "../components/shared/periodo/FechaPicker";
import { PeriodNav } from "../components/shared/periodo/PeriodNav";
import { VISTAS, Vista, paso, periodo } from "../components/shared/periodo/historial";
import { ChartCard } from "../components/shared/graficas/Charts";
import { ChartSkeleton } from "../components/shared/graficas/ChartSkeleton";
import { AREA_IMPRESION, EstiloImpresion, imprimirGrafica, imprimirTodas } from "../components/shared/graficas/imprimir";
import { ReportTable } from "../components/shared/tabla/ReportTable";
import type { TableSpec } from "../components/shared/tabla/tipos";
import { descargarExcel } from "../components/shared/excel";
import { addDias, sod, uniq } from "../components/shared/formato";
import { MultiCombo } from "../components/shared/filtros/MultiCombo";
import { Seccion } from "../components/shared/filtros/Seccion";
import { QuickFilters, QuickPill } from "../components/shared/filtros/QuickFilters";
import { PanelAnim } from "../components/shared/filtros/PanelAnim";
import { BotonFiltros } from "../components/shared/filtros/BotonFiltros";
import { RailResumen } from "../components/shared/drawer/RailResumen";
import { PanelResumen } from "../components/shared/drawer/PanelResumen";
import { PanelesDetalle } from "../components/shared/drawer/PanelesDetalle";
import { useReporteIncidencias } from "./lib/api";
import { Ctx, F0, FDEF, FKey, Filtros, GRAV, ROLES, SIN_GRAV, Tab, campo, conEst, corte, enriquecer, estatus, filtrosDe } from "./lib/core";
import { GC } from "./lib/cards";
import { calcular } from "./lib/tabs";
import { PanelRef, RESUMEN, VerTodos, panelSpec, refDe, resumenSpec } from "./lib/paneles";

type Modo = "graficas" | "tablas";

const TABS: { value: Tab; label: string }[] = [
  { value: "resumen", label: "Resumen" }, { value: "areas", label: "Áreas" }, { value: "incidentes", label: "Tipos de incidente" },
  { value: "involucrados", label: "Involucrados" }, { value: "afectacion", label: "Afectación patrimonial" },
];
const VISTA0 = Object.fromEntries(TABS.map(t => [t.value, "mes"])) as Record<Tab, Vista>;

// Ícono de cada gravedad en los filtros rápidos
const PUNTO = (col: string) => <span aria-hidden="true" className="inline-block h-[18px] w-[18px] flex-none rounded-full border-[5px] border-white" style={{ background: col }} />;

const ReporteIncidenciasPage = () => {
  const ancha = useAncha(), { ref: cab, top } = useEncabezado();
  const [ahora, setAhora] = useState(() => Date.now());
  const [tab, setTab] = useState<Tab>("resumen");
  const [modo, setModo] = useState<Modo>("graficas");
  const [vistas, setVistas] = useState(VISTA0);
  const [ref, setRef] = useState(() => sod(ahora));
  const [F, setF] = useState<Filtros>(F0);
  const [porEmpresa, setPorEmpresa] = useState(false);
  const [tablaSel, setTablaSel] = useState<Partial<Record<Tab, string>>>({});
  const [elegidas, setElegidas] = useState<number[]>([]);
  const graficas = modo === "graficas", vista = vistas[tab];

  // ───── datos ─────
  const { selectedLocations } = useSelectedLocationsStore();
  const { data, isFetching, error, refetch } = useReporteIncidencias(selectedLocations);
  const hayDatos = data !== undefined, actualizando = hayDatos && isFetching;
  const recargar = () => { setAhora(Date.now()); refetch(); };

  const base = useMemo(() => {
    const todas = enriquecer(data ?? []), incidencias = selectedLocations.length ? todas.filter(r => selectedLocations.includes(r.ubicacion)) : todas;
    const ubics = selectedLocations.length ? selectedLocations : uniq(incidencias.map(r => r.ubicacion)).sort((a, b) => a.localeCompare(b));
    const d0 = incidencias.reduce((m, r) => Math.min(m, r.t), addDias(sod(ahora), -365));
    // Gravedades y roles que aparecen en los datos, en el orden de la forma
    const gravs = [...GRAV, SIN_GRAV].filter(g => incidencias.some(r => r.grav === g));
    const roles = ROLES.filter(rl => incidencias.some(r => r.inv.some(i => i.rol === rl)));
    return { incidencias, ubics, multi: ubics.length > 1, d0: sod(d0), gravs, roles };
  }, [data, selectedLocations, ahora]);

  const p = useMemo(() => periodo(vista, ref, ahora, base.d0), [vista, ref, ahora, base.d0]);
  const x: Ctx = useMemo(() => ({ ...base, tab, p, F, porEmpresa }), [base, tab, p, F, porEmpresa]);
  const R = useMemo(() => calcular(x), [x]);
  const eco = useMemo(() => resumenSpec(x), [x]);

  // ───── filtros y resumen: nunca abiertos los dos ─────
  // Al entrar a una pestaña de gráficas se abre su resumen o, si no tiene, los filtros; en tablas,
  // ninguno. Al cerrar el resumen se abren los filtros, salvo que la persona ya los haya cerrado.
  const [filtrosOn, setFiltrosOn] = useState(false);
  const [resumenOn, setResumenOn] = useState(true);
  const cerroFiltros = useRef(false);
  useEffect(() => {
    if (ancha === null) return;
    setFiltrosOn(ancha && graficas && !RESUMEN[tab]);
    setResumenOn(ancha);
    cerroFiltros.current = false;
  }, [ancha, graficas, tab]);
  const abrirFiltros = () => { setFiltrosOn(true); setResumenOn(false); cerroFiltros.current = false; };
  const cerrarFiltros = () => { setFiltrosOn(false); cerroFiltros.current = true; };
  const abrirResumen = () => { setResumenOn(true); setFiltrosOn(false); };
  const cerrarResumen = () => { setResumenOn(false); if (ancha && !cerroFiltros.current) setFiltrosOn(true); };

  // ───── paneles de detalle (hasta dos) ─────
  const [paneles, setPaneles] = useState<PanelRef[]>([]);
  useEffect(() => setPaneles([]), [tab, modo]);
  const specs = useMemo(() => paneles.map(r => panelSpec(x, r)).filter(s => s !== null), [x, paneles]);
  // Desde una lista se reemplaza el primer panel; lo demás se abre al lado
  const irDesde = (i: number, r: PanelRef) => setPaneles(l => (i === 0 && r.tipo === "lista" ? [r] : [l[i], r]));
  const cerrarPanel = useCallback((i: number) => setPaneles(l => l.filter((_, k) => k !== i)), []);
  const verTodos = (v: VerTodos) => {
    setF({ ...F0, ...v });
    setVistas(s => ({ ...s, resumen: vista }));
    setTab("resumen");
    setModo("tablas");
    window.scrollTo({ top: 0 });
  };

  // ───── tablas ─────
  const tAct = R.tab.find(t => t.id === tablaSel[tab]) ?? R.tab[0];
  const resetKey = `${tab}|${p.ini}|${vista}|${JSON.stringify(F)}|${porEmpresa}`;
  useEffect(() => setElegidas([]), [resetKey, tAct?.id, data]);
  const descargar = (tablas: TableSpec[]) => {
    const t = TABS.find(q => q.value === tab)?.label ?? "", una = tablas.length === 1 ? ` - ${tablas[0].title}` : "";
    descargarExcel(tablas, `Reporte de incidencias - ${t}${una} - ${p.label}`);
    toast.success(una ? `Se descargó la tabla ${tablas[0].title}` : `Se descargaron ${tablas.length} tablas`);
  };

  // ───── panel de filtros ─────
  const ir = (t: number) => setRef(Math.max(base.d0, Math.min(sod(ahora), t)));
  const setVista = (v: Vista) => { setVistas(s => ({ ...s, [tab]: v })); setRef(sod(ahora)); };
  const usa = filtrosDe(base.multi);
  const poner = (o: Partial<Filtros>) => setF(s => ({ ...s, ...o }));
  const activos = usa.reduce((a, k) => a + F.f[k].length, 0) + +!!F.est + +F.soloPeriodo + (tab === "afectacion" ? 0 : +!!F.afe);

  const cuentas = useMemo(() => {
    const c = corte(x), ab = conEst(corte(x, { todas: true }).abiertos, c, F.est), sa = corte(x, { omit: "afe" }).hechos;
    const est = (k: string) => c.hechos.filter(r => estatus(r, c) === k).length, con = sa.filter(r => r.afe > 0).length;
    const cg = corte(x, { omit: "grav" }), hg = conEst(cg.hechos, cg, F.est);
    const grav = base.gravs.map(g => ({ key: g, label: g, count: hg.filter(r => r.grav === g).length, icon: PUNTO(GC[g].dot) }));
    const combos = filtrosDe(base.multi).map(k => {
      const conteo: Record<string, number> = {};
      corte(x, { omit: k }).hechos.forEach(r => uniq(campo(r, k)).forEach(v => { if (v) conteo[v] = (conteo[v] ?? 0) + 1; }));
      return { k, conteo, opciones: Object.keys(conteo).filter(v => !F.f[k].includes(v)).sort((a, b) => a.localeCompare(b)) };
    });
    const inv = (f: (i: { n: string; emp: string }) => string) => uniq(c.hechos.flatMap(r => r.inv.map(f))).length;
    return { abi: est("abi"), cer: est("cer"), acum: ab.length, rep: ab.filter(r => r.t >= c.ini).length, con, sin: sa.length - con, personas: inv(i => i.n), empresas: uniq(c.hechos.flatMap(r => campo(r, "empresa"))).length, grav, combos };
  }, [x, F, base]);

  const pildoras = (titulo: string, cnt: number, pills: QuickPill[], active: string, onToggle: (k: string) => void) => (
    <Seccion titulo={titulo} cnt={cnt}><QuickFilters pildora claro todos pills={pills} active={[active]} onToggle={onToggle} /></Seccion>
  );
  const toggleGrav = (g: string) => poner({ grav: F.grav.includes(g) ? F.grav.filter(q => q !== g) : [...F.grav, g] });

  const filterPanel = (
    <aside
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
        <button type="button" onClick={() => setF(s => ({ ...F0, q: s.q, grav: s.grav }))} className="h-7 rounded-md px-2 text-sm font-semibold text-button-primary hover:bg-c10-blue-subtle">Limpiar</button>
      </div>
      <div className="-mt-px [&>*:first-child]:border-t-0">
        {graficas && (
          <Seccion titulo="Periodo">
            <div role="group" aria-label="Periodo" className="flex flex-wrap gap-1.5">
              {VISTAS.map(v => (
                <button key={v.value} type="button" aria-pressed={vista === v.value} onClick={() => setVista(v.value)} className={`h-[30px] flex-none whitespace-nowrap rounded-full px-3 text-[13px] transition-colors ${vista === v.value ? "bg-c10-blue-light font-semibold text-button-primary-hover" : "bg-c10-sunken font-medium text-c10-label hover:bg-c10-line"}`}>{v.label}</button>
              ))}
            </div>
          </Seccion>
        )}
        {graficas && vista !== "historico" && (
          <Seccion titulo="Fecha"><FechaPicker view={vista} date={new Date(ref)} label={p.label} onPick={d => ir(sod(d.getTime()))} /></Seccion>
        )}
        {pildoras("Incidencias abiertas", +F.soloPeriodo, [{ key: "acum", label: "Acumuladas", count: cuentas.acum }, { key: "rep", label: "Reportadas en el periodo", count: cuentas.rep }], F.soloPeriodo ? "rep" : "acum", k => poner({ soloPeriodo: k === "rep" }))}
        {graficas && tab === "involucrados" && pildoras("Ver por", 0, [{ key: "persona", label: "Persona", count: cuentas.personas }, { key: "empresa", label: "Empresa", count: cuentas.empresas }], porEmpresa ? "empresa" : "persona", k => setPorEmpresa(k === "empresa"))}
        {pildoras("Estatus", +!!F.est, [{ key: "abi", label: "Abiertas", count: cuentas.abi }, { key: "cer", label: "Cerradas", count: cuentas.cer }], F.est, k => poner({ est: F.est === k ? "" : (k as Filtros["est"]) }))}
        {tab !== "afectacion" && pildoras("Afectación patrimonial", +!!F.afe, [{ key: "con", label: "Con afectación", count: cuentas.con }, { key: "sin", label: "Sin afectación", count: cuentas.sin }], F.afe, k => poner({ afe: F.afe === k ? "" : (k as Filtros["afe"]) }))}
        {cuentas.combos.map(({ k, conteo, opciones }) => (
          <div key={k} className="border-t border-c10-sunken py-3.5">
            <MultiCombo claro simple conteo={conteo} label={FDEF[k].t} placeholder={FDEF[k].ph} options={opciones} value={F.f[k]} onChange={v => setF(s => ({ ...s, f: { ...s.f, [k]: v } as Record<FKey, string[]> }))} />
          </div>
        ))}
      </div>
    </aside>
  );

  const toolbar = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {vista !== "historico" ? (
          <PeriodNav sinFuturo view={vista} date={new Date(ref)} label={p.label} isCurrent={p.fin > ahora} onPrev={() => ir(paso(vista, ref, -1))} onNext={() => ir(paso(vista, ref, 1))} onToday={() => setRef(sod(ahora))} onPick={d => ir(sod(d.getTime()))} />
        ) : <strong className="px-1 text-xl font-semibold leading-10 tracking-[-.02em] text-c10-title">{p.label}</strong>}
        <button type="button" title="Descargar Excel" aria-label="Descargar Excel" onClick={() => descargar(R.tab)} className="ml-auto inline-flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-green-600 text-white transition-colors hover:bg-green-700">
          <FileDown size={18} />
        </button>
        <SegTabs<Vista> label="Periodo" variant="outline" value={vista} onChange={setVista} options={VISTAS} />
      </div>
      {/* Filtros rápidos de gravedad: solo en la vista de tabla, como en el diseño */}
      <div role="toolbar" aria-label="Filtros rápidos de gravedad" className="flex flex-wrap items-center gap-2">
        <QuickFilters pills={cuentas.grav} active={F.grav} onToggle={toggleGrav} />
        {F.grav.length > 0 && <button type="button" onClick={() => poner({ grav: [] })} className="h-7 rounded-md px-2 text-[13px] font-semibold text-button-primary hover:bg-c10-blue-subtle">Limpiar</button>}
      </div>
    </div>
  );

  return (
    <div className={`${AREA_IMPRESION} flex min-h-[calc(100vh-64px)] w-full flex-col bg-c10-canvas text-sm text-c10-text`}>
      <EstiloImpresion />
      {/* Cabecera */}
      <div ref={cab} className="sticky top-[var(--c10-header-h,65px)] z-30 bg-c10-canvas px-6 pb-3 pt-6 print:static max-md:px-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 title="Reporte de incidencias" className="m-0 truncate text-2xl font-semibold leading-tight tracking-[-.02em] text-c10-title">Reporte de incidencias</h1>
            {hayDatos ? <KpiChip>{R.chip}</KpiChip> : !error && <Skeleton className="h-[22px] w-20 rounded-full" />}
            <button type="button" title="Actualizar registros" aria-label="Actualizar registros" disabled={isFetching} onClick={recargar} className="inline-flex h-7 w-7 flex-none items-center justify-center rounded-full text-c10-faint transition-colors hover:bg-c10-blue-subtle hover:text-button-primary print:hidden">
              <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
            </button>
          </div>
          <div className="ml-auto flex min-w-0 flex-[1_1_auto] flex-wrap items-center justify-end gap-2 print:hidden">
            {graficas ? (
              <button type="button" title="Descargar gráficas en PDF" aria-label="Descargar gráficas en PDF" disabled={!hayDatos} onClick={imprimirTodas} className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-red-600 text-white transition-colors hover:bg-red-700 disabled:opacity-50">
                <FileDown size={20} />
              </button>
            ) : (
              <label className="flex h-10 min-w-[160px] max-w-[320px] flex-[1_1_220px] items-center gap-2 rounded-lg border border-c10-line bg-c10-surface px-3 text-c10-faint focus-within:border-button-primary focus-within:shadow-[0_0_0_3px_rgba(59,130,246,.15)]">
                <Search size={16} className="flex-none" aria-hidden="true" />
                <input type="search" aria-label="Buscar" placeholder="Buscar folio, tipo, área o persona" value={F.q} onChange={e => poner({ q: e.target.value })} className="h-full min-w-0 flex-1 text-ellipsis bg-transparent text-sm text-c10-title outline-none placeholder:text-c10-faint" />
              </label>
            )}
            <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
              <SegTabs<Tab> label="Secciones del reporte" value={tab} onChange={setTab} options={TABS} />
            </div>
            <div role="group" aria-label="Tipo de vista" className="inline-flex h-10 flex-none overflow-hidden rounded-lg border border-c10-line bg-c10-surface">
              {([["graficas", "Vista gráfica", BarChart3], ["tablas", "Vista de tabla", Table2]] as const).map(([m, l, Ic]) => (
                <button key={m} type="button" title={l} aria-label={l} aria-pressed={modo === m} onClick={() => { setModo(m); if (m === "graficas") poner({ q: "", grav: [] }); }} className={`inline-flex w-[42px] items-center justify-center border-l border-c10-line transition-colors first:border-l-0 ${modo === m ? "bg-button-primary text-white" : "text-c10-secondary hover:bg-c10-sunken"}`}>
                  <Ic size={18} />
                </button>
              ))}
            </div>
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
            error && !isFetching ? (
              <ErrorCarga mensaje={error.message} onReintentar={recargar} />
            ) : (
              <>
                <p role="status" className="m-0 inline-flex items-center gap-2 text-[13px] text-c10-meta"><Loader2 size={15} className="animate-spin" aria-hidden="true" />Cargando incidencias…</p>
                {graficas ? <ChartSkeleton cards={R.graf} /> : <ReportSkeleton variant="table" />}
              </>
            )
          ) : graficas ? (
            <div className={`flex flex-col gap-4 leading-[1.43] transition-opacity ${actualizando ? "opacity-60" : ""}`}>
              {R.graf.map(cd => <ChartCard key={cd.title} card={cd} act={[]} quick={[]} onSelect={sel => setPaneles([refDe(sel)])} onPdf={imprimirGrafica} />)}
            </div>
          ) : (
            <div className={`flex min-w-0 flex-col transition-opacity ${actualizando ? "opacity-60" : ""}`}>
              <ReportTable tablas={R.tab} activa={tAct} onActiva={id => setTablaSel(s => ({ ...s, [tab]: id }))} toolbar={toolbar} resetKey={resetKey} sel={elegidas} onSel={setElegidas} sizes={PAGINAS} flechas natural vacio={<Vacio />} />
            </div>
          )}
        </main>

        {graficas && hayDatos && eco && (resumenOn
          ? <PanelResumen key={tab} spec={eco} top={top} wide={ancha !== false} onGo={r => setPaneles([r])} onClose={cerrarResumen} />
          : <div className="sticky flex-none" style={{ top: `calc${top}` }}><RailResumen titulo={eco.tit} onOpen={abrirResumen} /></div>)}
      </div>

      {specs.length > 0 && <PanelesDetalle specs={specs} onGo={irDesde} onVer={verTodos} onClose={cerrarPanel} />}

      {elegidas.length > 0 && tAct && (
        <BarraSeleccion cuantos={elegidas.length} onQuitar={() => setElegidas([])} onDescargar={() => { const q = new Set(elegidas); descargar([{ ...tAct, grp: undefined, rows: tAct.rows.filter((_, i) => q.has(i)) }]); }} />
      )}
    </div>
  );
};

export default ReporteIncidenciasPage;
