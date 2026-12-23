"use client";
// F0-12 · Motor de matriz (variante de estados). Fila × columna con estados,
// columna de cumplimiento, chips con contador, pie de %, popover de celda,
// selección con Descargar Registros y Notificar Incumplimientos. MX-04 la usa sin
// selección, con ojo por fila y la campana habilitada con cualquier pendiente.
//
// Qué no hace (lo pone la pantalla): qué filas/columnas entran, el periodo
// (pasa <SelectorPeriodo> en `barra`), las acciones del popover, la
// paginación y el estado vacío de F0-05 (`paginacion`, `vacio`).
import { useCallback, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowDown01, ArrowDown10, ArrowDownAZ, ArrowDownZA, ArrowUpDown, Bell, Download, Eye } from "lucide-react";
import { useMatriz } from "@/hooks/Contratistas/useMatriz";
import {
  ESTADOS, colorAvatar, colorPct, csvMatriz, descargarCsv, esIncumplimiento, estadosDe, fmtPct, iniciales, nombreCortoDoc, posicionPopover,
} from "@/lib/contratistas/matriz";
import type {
  ContenidoPopover, EstadoCelda, MatrizCelda, MatrizColumna, MatrizFila, OrdenDir,
} from "@/types/contratistas/matriz";
import { BarraFlotante, BotonBarra, Casilla, CeldaEstado, ChipsEstado, IconoTodas } from "./piezas";
import { PopoverCelda } from "./PopoverCelda";

export interface MatrizProps {
  filas: MatrizFila[];
  columnas: MatrizColumna[];
  /** Estado de cada celda. Memoizar con useCallback: se usa en cálculos. */
  celda: (fila: MatrizFila, columna: MatrizColumna) => MatrizCelda | undefined;
  /** "Contratista", "Empleado", "Obligación"… (encabezado y CSV). */
  etiquetaFila: string;
  /** "Cumplimiento por obligación". */
  etiquetaPie: string;
  /** Para el tooltip del pie: "x de y <unidad> cumplieron". */
  unidadPie: string;
  /** Chips de filtro; por defecto los 7 del diseño. */
  estadosChips?: EstadoCelda[];
  /** Lado izquierdo de la barra superior (selector de periodo, volver…). */
  barra?: ReactNode;
  /** Fila propia encima de la de chips (ME-07: ejercicio, descarga y pestañas de periodicidad). */
  encabezado?: ReactNode;
  /** Chips pegados a la izquierda en vez de a la derecha (ME-07). */
  chipsIzquierda?: boolean;
  /** Después de los chips (ME-07: filtro Con acuse / Sin acuse). */
  trasChips?: ReactNode;
  /** Contenido del popover; null = la celda no abre popover. */
  popover?: (fila: MatrizFila, columna: MatrizColumna, celda: MatrizCelda, cerrar: () => void) => ContenidoPopover | null;
  /** Campana por fila y "Notificar Incumplimientos". Sin esto no hay campana (Asignación). */
  onNotificar?: (filaIds: string[]) => void;
  /**
   * Cuándo se habilita la campana de una fila. Por defecto, con algún incumplimiento
   * (Rechazado, Vencido, No entregado); MX-04 la habilita con cualquier celda no aceptada.
   */
  notificable?: (celdas: (MatrizCelda | undefined)[]) => boolean;
  /** Tooltips de la campana habilitada y deshabilitada. */
  textosCampana?: { activa: string; inactiva: string };
  /** Casillas por fila y barra con Descargar Registros (por defecto sí; MX-04 no lleva). */
  seleccion?: boolean;
  /** Ojo por fila en Acciones (MX-04: Ver empleado). */
  onVer?: (fila: MatrizFila) => void;
  tituloVer?: string;
  onFilaClick?: (fila: MatrizFila) => void;
  /** Nombre del CSV sin extensión. */
  nombreCsv: string;
  /** Paginación controlada (F0-05). Sin esto se muestran todas las filas. */
  pagina?: number;
  porPagina?: number;
  /**
   * Debajo de la matriz: paginación de F0-05. Recibe el total de filas visibles y la
   * página que se muestra (la pedida, recortada a las que hay tras filtrar con los chips).
   */
  paginacion?: (total: number, pagina: number) => ReactNode;
  /** Estado vacío (F0-05). Por defecto, un texto simple. */
  vacio?: ReactNode;
  /** Offset del encabezado pegajoso (alto del header de la app). */
  stickyTop?: number;
  /**
   * Barra superior (periodo, chips) y encabezado fijos juntos debajo de la cabecera de la
   * pantalla (diseño: ccTab, sticky en ccHdTop). Sin stickyTop se pegan en
   * --c10-header-h + --c10-shell-h (los pone ContratistasShell).
   */
  fija?: boolean;
  /** Primera carga: skeleton en lugar de las filas (la barra sigue visible). */
  cargando?: boolean;
  /**
   * Celda que acaba de cambiar o a la que se llegó desde otra pantalla: anillo y fondo que se
   * desvanece (c10-cell-hi). Cambia `vez` para repetir la animación en la misma celda.
   */
  resaltada?: { filaId: string; columnaId: string; vez?: number } | null;
  anchoNombre?: number;
}

const IcOrden = ({ d, num }: { d: OrdenDir; num?: boolean }) => {
  const I = d === "asc" ? (num ? ArrowDown01 : ArrowDownAZ) : d === "desc" ? (num ? ArrowDown10 : ArrowDownZA) : ArrowUpDown;
  return <I className="size-3.5" style={{ color: d ? "var(--c10-acc,#2F80ED)" : "var(--c10-faint)" }} />;
};

const BOTON_FILA =
  "grid size-8 shrink-0 place-items-center rounded-lg bg-[#F1F5F9] text-[#475569] transition-colors duration-150 hover:bg-[#E2E8F0] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40";

const th = "flex items-center px-3 py-2.5 text-xs font-semibold uppercase tracking-[.05em] text-[#475569] whitespace-nowrap";

export function Matriz(p: MatrizProps) {
  const m = useMatriz({ filas: p.filas, columnas: p.columnas, celda: p.celda, estadosChips: p.estadosChips, anchoNombre: p.anchoNombre });
  const a = m.acciones;
  const hdRef = useRef<HTMLDivElement>(null);
  const conCampana = !!p.onNotificar;
  const conSeleccion = p.seleccion !== false;
  // Botones de 32px separados 4px con 12px a cada lado; la casilla deja 52 de base (diseño: 92 con campana).
  const botones = (conCampana ? 1 : 0) + (p.onVer ? 1 : 0);
  const anchoAcc = conSeleccion ? 52 + 40 * botones : Math.max(52, 24 + 36 * botones - 4);
  const notificable = p.notificable ?? ((cs: (MatrizCelda | undefined)[]) => cs.some((c) => estadosDe(c).some(esIncumplimiento)));
  const campana = p.textosCampana ?? { activa: "Notificar Incumplimientos", inactiva: "Sin incumplimientos" };
  const nCols = Math.max(1, m.columnasVisibles.length);
  const grid = `${anchoAcc}px ${m.ancho}px 128px repeat(${nCols}, minmax(120px, 1fr))`;
  const minW = anchoAcc + m.ancho + 128 + nCols * 120;

  const total = m.visibles.length;
  const pagina = p.porPagina ? Math.min(Math.max(1, p.pagina ?? 1), Math.max(1, Math.ceil(total / p.porPagina))) : 1;
  const filasPagina = p.porPagina ? m.visibles.slice((pagina - 1) * p.porPagina, pagina * p.porPagina) : m.visibles;

  const redimensionar = (ev: React.MouseEvent<HTMLSpanElement>) => {
    ev.preventDefault(); ev.stopPropagation();
    const x0 = ev.clientX, w0 = m.ancho;
    const mover = (e: MouseEvent) => a.setAncho(w0 + e.clientX - x0);
    const soltar = () => {
      window.removeEventListener("mousemove", mover); window.removeEventListener("mouseup", soltar);
      document.body.style.cursor = "";
    };
    document.body.style.cursor = "col-resize";
    window.addEventListener("mousemove", mover); window.addEventListener("mouseup", soltar);
  };

  const descargar = () => {
    const sel = m.seleccionadas;
    descargarCsv(csvMatriz(sel.map((x) => x.fila), p.columnas, p.celda, p.etiquetaFila), p.nombreCsv);
    a.limpiarSeleccion();
    toast.success(sel.length === 1 ? "Se descargó 1 registro" : `Se descargaron ${sel.length} registros`);
  };

  // La misma regla que la campana de cada fila (por defecto: algún incumplimiento).
  const conIncumplimiento = m.seleccionadas.filter((x) => notificable(x.celdas)).map((x) => x.fila.id);

  // Popover abierto
  const po = m.popover;
  const poFila = po && p.filas.find((f) => f.id === po.filaId);
  const poCol = po && p.columnas.find((c) => c.id === po.columnaId);
  const poCelda = poFila && poCol ? p.celda(poFila, poCol) : undefined;
  const cerrar = a.cerrarPopover;
  const poContenido = poFila && poCol && poCelda && p.popover ? p.popover(poFila, poCol, poCelda, cerrar) : null;

  const topFija = p.stickyTop != null ? `${p.stickyTop}px` : "calc(var(--c10-header-h, 65px) + var(--c10-shell-h, 0px))";
  const bordeX = "border-x border-c10-line bg-c10-surface";

  const barra = (
    <div className="flex flex-col gap-3 rounded-t-xl border border-b-0 border-c10-line bg-c10-surface px-4 py-3">
      {p.encabezado}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {p.barra}
        <ChipsEstado chips={m.chips} onAlternar={a.alternarChip} onLimpiar={a.limpiarFiltro} izquierda={p.chipsIzquierda} />
        {p.trasChips}
      </div>
    </div>
  );

  const sincronizar = useCallback((ev: React.UIEvent<HTMLDivElement>) => {
    if (hdRef.current) hdRef.current.scrollLeft = ev.currentTarget.scrollLeft;
  }, []);

  return (
    <section className="relative flex min-w-0 flex-col">
      {/* Barra superior: periodo (de la pantalla) + chips. Con `fija` va pegada junto con el encabezado. */}
      {!p.fija && barra}

      <div className={p.fija ? "" : bordeX}>
        {/* Encabezado pegajoso con scroll horizontal sincronizado */}
        <div className={p.fija ? "sticky z-[5] bg-c10-canvas" : "sticky z-[4] bg-c10-surface"} style={{ top: p.fija ? topFija : p.stickyTop ?? 0 }}>
          {p.fija && barra}
          <div ref={hdRef} className={`overflow-hidden bg-c10-thead ${p.fija ? "border-x border-c10-line" : ""}`}>
            <div style={{ minWidth: minW }}>
              <div className="grid min-h-[52px] bg-c10-thead" style={{ gridTemplateColumns: grid }}>
                <span className={`sticky left-0 z-[2] bg-c10-thead ${conSeleccion ? "flex items-center px-3" : th}`}>
                  {conSeleccion ? (
                    <Casilla marcada={m.todasSeleccionadas} mixto={!m.todasSeleccionadas && m.seleccionadas.length > 0}
                      titulo="Seleccionar todos" onClick={a.alternarTodas} deshabilitada={!total} />
                  ) : "Acciones"}
                </span>
                <span className={`${th} sticky z-[2] bg-c10-thead shadow-[1px_0_0_var(--c10-thead-line)]`} style={{ left: anchoAcc }}>
                  <button type="button" onClick={a.ordenarNombre} className="flex items-center gap-1.5 uppercase"
                    title={m.ordenNombre === "asc" ? "Orden Z-A" : m.ordenNombre === "desc" ? "Quitar orden" : "Ordenar A-Z"}>
                    {p.etiquetaFila}<IcOrden d={m.ordenNombre} />
                  </button>
                  <span onMouseDown={redimensionar} title="Arrastra para ajustar el ancho"
                    className="absolute -right-1 top-0 z-[3] h-full w-2 cursor-col-resize transition-colors hover:bg-[var(--c10-acc-m,#93C5FD)]" />
                </span>
                <span className={th}>
                  <button type="button" onClick={a.ordenarPct} className="flex items-center gap-1.5 uppercase"
                    title={m.ordenPct === "asc" ? "Menor cumplimiento primero" : m.ordenPct === "desc" ? "Mayor cumplimiento primero" : "Ordenar por cumplimiento"}>
                    Cumplimiento<IcOrden d={m.ordenPct} num />
                  </button>
                </span>
                {m.columnasVisibles.map(({ columna: c }) => (
                  <span key={c.id} title={c.titulo} className="flex min-w-0 items-center justify-center px-1.5 py-2 text-center text-xs font-semibold uppercase leading-[1.25] tracking-[.05em] text-[#475569]">
                    {c.onClick
                      ? (
                        <button type="button" onClick={c.onClick} aria-expanded={c.activa}
                          className={`uppercase hover:text-[var(--c10-acc,#2F80ED)] hover:underline ${c.activa ? "text-[var(--c10-acc,#2F80ED)] underline" : ""}`}>
                          {c.etiqueta}
                        </button>
                      )
                      : c.etiqueta}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Cuerpo */}
        {p.cargando ? (
          <div aria-busy="true" aria-label="Cargando información" className={`flex flex-col ${p.fija ? bordeX : ""}`}>
            {Array.from({ length: 6 }, (_, k) => (
              <div key={k} className="flex items-center gap-3 border-t border-c10-sunken px-3 py-3">
                <span className="c10-sk size-9 shrink-0 rounded-full" />
                <span className="c10-sk h-3.5 w-[180px] max-w-[30%] rounded-full" />
                <span className="c10-sk ml-6 h-3.5 w-[96px] rounded-full" />
                <span className="c10-sk ml-auto h-[30px] w-[40%] rounded-lg" />
              </div>
            ))}
          </div>
        ) : (
        <div className={`overflow-x-auto ${p.fija ? bordeX : ""}`} onScroll={sincronizar}>
          <div style={{ minWidth: minW }}>
            {filasPagina.map((x) => {
              const f = x.fila, sel = conSeleccion && m.seleccion.has(f.id), puede = conCampana && notificable(x.celdas);
              const cp = x.cumplimiento;
              return (
                <div key={f.id} className="grid items-center border-t border-[#F1F5F9] transition-colors duration-150"
                  style={{ gridTemplateColumns: grid, background: sel ? "var(--c10-acc-s,#EFF6FF)" : "#FFFFFF" }}>
                  <div className="sticky left-0 z-[2] flex items-center gap-1 self-stretch bg-inherit px-3 py-2">
                    {conSeleccion && <Casilla marcada={sel} titulo="Seleccionar" onClick={() => a.alternarFila(f.id)} />}
                    {p.onVer && (
                      <button type="button" onClick={() => p.onVer!(f)} title={p.tituloVer ?? "Ver detalle"} aria-label={p.tituloVer ?? "Ver detalle"}
                        className={BOTON_FILA}>
                        <Eye className="size-4" />
                      </button>
                    )}
                    {conCampana && (
                      <button type="button" onClick={() => puede && p.onNotificar!([f.id])} disabled={!puede}
                        title={puede ? campana.activa : campana.inactiva} aria-label={campana.activa}
                        className={BOTON_FILA}>
                        <Bell className="size-4" />
                      </button>
                    )}
                  </div>
                  <div onClick={p.onFilaClick ? () => p.onFilaClick!(f) : undefined} title={p.onFilaClick ? "Ver detalle" : undefined}
                    className={`sticky z-[2] flex min-w-0 items-center gap-2.5 self-stretch bg-inherit px-3 py-2 shadow-[1px_0_0_#E2E8F0] ${p.onFilaClick ? "cursor-pointer" : ""}`}
                    style={{ left: anchoAcc }}>
                    <span className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: colorAvatar(f.nombre) }}>
                      {f.iniciales ?? iniciales(f.nombre)}
                    </span>
                    <span className="flex min-w-0 flex-col gap-px">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span title={f.nombre} className="line-clamp-2 text-sm font-semibold leading-[1.3] text-[#0F172A] [overflow-wrap:anywhere]">{nombreCortoDoc(f.nombre)}</span>
                        {f.punto && <span title={f.punto.titulo} className="size-2 shrink-0 rounded-full" style={{ background: f.punto.color }} />}
                      </span>
                      {(f.subtitulo || f.marca) && (
                        <span className="flex items-center gap-1.5 whitespace-nowrap text-xs tabular-nums text-c10-faint">{f.subtitulo}{f.marca}</span>
                      )}
                    </span>
                  </div>
                  <span className="flex min-w-0 flex-col gap-1 px-3 py-2"
                    title={cp.pct == null ? "Nada que contar todavía" : `${cp.cumplidas} de ${cp.aplican} cumplidas${x.incumplimientos ? ` · ${x.incumplimientos} sin cumplir` : ""}`}>
                    <span className="flex items-baseline justify-between gap-1.5">
                      <span className="text-[13px] font-semibold leading-none tabular-nums" style={{ color: colorPct(cp.pct) }}>{fmtPct(cp.pct)}</span>
                      <span className="whitespace-nowrap text-xs tabular-nums text-c10-faint">{cp.cumplidas} de {cp.aplican}</span>
                    </span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-[#E2E8F0]">
                      <span className="block h-full rounded-full" style={{ width: `${cp.pct ?? 0}%`, background: colorPct(cp.pct) }} />
                    </span>
                  </span>
                  {m.columnasVisibles.map(({ columna: c, i }) => {
                    const cel = x.celdas[i];
                    if (!cel) return <span key={c.id} />;
                    const activa = !!po && po.filaId === f.id && po.columnaId === c.id;
                    const hi = p.resaltada?.filaId === f.id && p.resaltada.columnaId === c.id;
                    return (
                      <span key={hi ? `${c.id}-hi-${p.resaltada?.vez ?? 0}` : c.id}
                        className={`flex items-center justify-center self-stretch px-1.5 py-2 ${hi ? "c10-cell-hi" : ""}`}>
                        <CeldaEstado celda={cel} activa={activa || hi} atenuada={m.hayFiltro && !m.coincide(cel)}
                          titulo={cel.titulo ?? `${c.etiqueta}: ${ESTADOS[cel.estado].etiqueta}`}
                          onClick={p.popover ? (ev) => a.abrirPopover({
                            filaId: f.id, columnaId: c.id,
                            ...posicionPopover(ev.currentTarget.getBoundingClientRect(), window.innerWidth, window.innerHeight),
                          }) : undefined} />
                      </span>
                    );
                  })}
                </div>
              );
            })}

            {total > 0 && (
              <div className="grid items-center border-t border-[#E2E8F0] bg-[#F8FAFC]" style={{ gridTemplateColumns: grid }}>
                <span className="sticky left-0 z-[2] self-stretch bg-[#F8FAFC]" />
                <span className="sticky z-[2] flex items-center self-stretch bg-[#F8FAFC] p-3 text-[13px] font-semibold text-[#334155] shadow-[1px_0_0_#E2E8F0]" style={{ left: anchoAcc }}>
                  {p.etiquetaPie}
                </span>
                <span className="p-3 text-[13px] font-semibold tabular-nums" style={{ color: colorPct(m.pie.total.pct) }}
                  title={m.pie.total.pct == null ? "Nada que contar todavía" : `${m.pie.total.cumplidas} de ${m.pie.total.aplican} cumplidas`}>
                  {fmtPct(m.pie.total.pct)}
                </span>
                {m.columnasVisibles.map(({ columna: c }, k) => {
                  const cp = m.pie.porColumna[k];
                  return (
                    <span key={c.id} className="px-1.5 py-3 text-center text-[13px] font-semibold tabular-nums" style={{ color: colorPct(cp.pct) }}
                      title={cp.pct == null ? `${c.etiqueta}: nada que contar en este periodo` : `${c.etiqueta}: ${cp.cumplidas} de ${cp.aplican} ${cp.porPeriodos ? "periodos" : p.unidadPie} cumplieron`}>
                      {fmtPct(cp.pct)}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        )}

        {!p.cargando && total === 0 && (
          <div className={p.fija ? bordeX : ""}>
            {p.vacio ?? (
              <div className="flex min-h-[240px] items-center justify-center border-t border-[#F1F5F9] text-sm text-[#64748B]">
                {m.hayFiltro ? "No se encontraron resultados" : "No existen registros"}
              </div>
            )}
          </div>
        )}
      </div>

      <div className={`rounded-b-xl border border-[#E2E8F0] border-t-[#F1F5F9] bg-white ${p.paginacion ? "px-4 py-3" : "h-3"}`}>
        {p.paginacion?.(total, pagina)}
      </div>

      {conSeleccion && m.seleccionadas.length > 0 && (
        <BarraFlotante etiqueta={m.seleccionadas.length === 1 ? "1 seleccionado" : `${m.seleccionadas.length} seleccionados`} onQuitar={a.limpiarSeleccion}>
          <BotonBarra onClick={a.alternarTodas}>
            <IconoTodas todas={m.todasSeleccionadas} />{m.todasSeleccionadas ? "Quitar selección" : `Seleccionar todos (${total})`}
          </BotonBarra>
          <BotonBarra onClick={descargar}><Download />Descargar Registros</BotonBarra>
          {conCampana && (
            <BotonBarra blanco onClick={() => p.onNotificar!(conIncumplimiento)} deshabilitado={!conIncumplimiento.length}
              titulo={conIncumplimiento.length ? undefined : "Ninguno de los seleccionados tiene incumplimientos"}>
              <Bell />Notificar Incumplimientos
            </BotonBarra>
          )}
        </BarraFlotante>
      )}

      {po && poCelda && poContenido && (
        <PopoverCelda pos={po} estado={poCelda.estado} contenido={poContenido} onCerrar={cerrar} />
      )}
    </section>
  );
}
