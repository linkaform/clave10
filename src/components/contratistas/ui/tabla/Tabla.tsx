"use client";
// F0-05 · Tabla. Spec: contratistas_ui_spec.md §4. Diseño: plataforma.dc.html, dcVTable
// (~2749, Documentos), ctTab (~2770, Contratos: dos columnas fijas) y rqRzDown (~1867,
// ancho ajustable).
//
// Solo pinta: el orden, la página y la selección viven en useTabla, que comparten los
// tres modos de vista. Las columnas son ColumnDef de @tanstack/react-table; la principal
// (nombre) lleva meta: { principal: true }.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { flexRender, type Header, type Table } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Casilla } from "../Campo";

const MIN = 160;
const MAX = 640;

/** Ancho de la columna principal, arrastrable y guardado por tabla en el navegador. */
function useAnchoPrincipal(clave: string | undefined, inicial: number) {
  const llave = clave ? `c10-col-${clave}` : null;
  const [ancho, setAncho] = useState(inicial);
  useLayoutEffect(() => {
    if (!llave) return;
    try {
      const w = Number(localStorage.getItem(llave));
      if (w >= MIN && w <= MAX) setAncho(w);
    } catch {
      /* sin almacenamiento */
    }
  }, [llave]);
  const arrastrar = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    const w0 = ancho;
    let ultimo = w0;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const mover = (ev: PointerEvent) => {
      ultimo = Math.max(MIN, Math.min(MAX, Math.round(w0 + ev.clientX - x0)));
      setAncho(ultimo);
    };
    const soltar = () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      try {
        if (llave) localStorage.setItem(llave, String(ultimo));
      } catch {
        /* sin almacenamiento */
      }
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  };
  return { ancho, arrastrar };
}

export interface TablaProps<T> {
  tabla: Table<T>;
  /** Botones de la columna ACCIONES (el ojo primero). */
  acciones?: (fila: T) => ReactNode;
  /** Checkbox por fila y "Seleccionar todos" en el encabezado. */
  seleccion?: boolean;
  /** Tablas anchas (Contratos): la columna principal también queda fija. */
  fijarPrincipal?: boolean;
  /** Si viene, el ancho arrastrado de la columna principal se recuerda con esta clave. */
  claveAncho?: string;
  anchoPrincipal?: number;
  /** Para el title del checkbox: "Seleccionar Ternium México". */
  nombreFila?: (fila: T) => string;
  /** id de la fila con el panel de detalle abierto: se resalta. */
  filaActiva?: string | null;
  /** ids recién ligados o creados: se resaltan un momento (useResaltados de F0-15). */
  resaltadas?: readonly string[];
  /** ids que acaban de pasar a inactivos: ámbar que se desvanece (c10-inv-row, 2400 ms). */
  inactivadas?: readonly string[];
  /**
   * Alto máximo del cuerpo (p. ej. "calc(100vh - 260px)"): la tabla hace scroll adentro y
   * la cabecera se queda fija arriba. Sin él, crece con la página.
   */
  altoMaximo?: string;
  cargando?: boolean;
  /** Lo que se ve cuando no hay filas (un <EstadoVacio>). */
  vacio?: ReactNode;
}

// Cabecera gris del diseño (Inicio.dc.html, [data-tblh]): #E8ECF1, MAYÚSCULAS 12/600 #64748B, .06em.
const TH = "whitespace-nowrap bg-c10-thead px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[.06em] text-c10-meta";
const SOMBRA_FIJA = "10px 0 12px -6px rgba(15,23,42,.22)";

/**
 * Flechas ‹ › de la cabecera (c10-tbl.js): clic = 2 columnas; mantener presionado = recorre
 * de corrido. Se ocultan si todo cabe y se apagan en los extremos.
 */
function useNavColumnas(caja: RefObject<HTMLDivElement | null>) {
  const [estado, setEstado] = useState({ desborda: false, inicio: true, fin: true, desplazada: false });
  const medir = useCallback(() => {
    const el = caja.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEstado({ desborda: max > 1, inicio: el.scrollLeft <= 1, fin: el.scrollLeft >= max - 1, desplazada: el.scrollLeft > 1 });
  }, [caja]);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener("scroll", medir, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", medir);
    };
  }, [caja, medir]);

  /** Avanza o retrocede dos columnas, contando desde lo que tapan las fijas. */
  const saltar = (dir: 1 | -1, fijas: number) => {
    const el = caja.current;
    if (!el) return;
    const fila = el.querySelector("thead tr");
    if (!fila) return;
    const x0 = fila.getBoundingClientRect().left;
    // Todas las celdas de la cabecera son sticky (arriba); las fijas a la izquierda son las que tienen left.
    const fijaIzq = (c: Element) => {
      const cs = getComputedStyle(c);
      return cs.position === "sticky" && cs.left !== "auto";
    };
    const xs = [...fila.children].filter((c) => !fijaIzq(c)).map((c) => c.getBoundingClientRect().left - x0);
    const v = el.scrollLeft + fijas;
    let i = xs.findIndex((x) => x >= v - 2);
    if (i < 0) i = xs.length - 1;
    const k = dir > 0 ? Math.min(xs.length - 1, i + 2) : Math.max(0, (xs[i] > v + 2 ? i - 1 : i) - 2);
    const destino = dir < 0 && k === 0 ? 0 : xs[k] - fijas;
    el.scrollTo({ left: Math.max(0, destino), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  /** Mantener presionado: recorre a 0.6 px/ms hasta soltar. */
  const recorrer = (dir: 1 | -1) => {
    const el = caja.current;
    if (!el) return () => {};
    let raf = 0;
    let t0 = performance.now();
    const paso = (t: number) => {
      el.scrollLeft += dir * Math.min(48, t - t0) * 0.6;
      t0 = t;
      const max = el.scrollWidth - el.clientWidth;
      // En el extremo el botón queda deshabilitado y puede no recibir el pointerup: se para aquí.
      if (dir > 0 ? el.scrollLeft >= max - 1 : el.scrollLeft <= 0) return;
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  };
  return { ...estado, saltar, recorrer };
}

function FlechaColumnas({ dir, deshabilitada, onSaltar, onRecorrer }: {
  dir: 1 | -1;
  deshabilitada: boolean;
  onSaltar: () => void;
  onRecorrer: () => () => void;
}) {
  const sostener = useRef<{ t?: ReturnType<typeof setTimeout>; parar?: () => void; largo?: boolean }>({});
  const soltar = () => {
    clearTimeout(sostener.current.t);
    sostener.current.parar?.();
    sostener.current.parar = undefined;
  };
  useEffect(() => soltar, []);
  const t = dir < 0 ? "Columnas anteriores" : "Columnas siguientes";
  const Icono = dir < 0 ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      disabled={deshabilitada}
      title={`${t} (mantén presionado para recorrer)`}
      aria-label={t}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        sostener.current.largo = false;
        sostener.current.t = setTimeout(() => {
          sostener.current.largo = true;
          sostener.current.parar = onRecorrer();
        }, 320);
      }}
      onPointerUp={soltar}
      onPointerLeave={soltar}
      onPointerCancel={soltar}
      onClick={(e) => {
        e.stopPropagation();
        if (sostener.current.largo) return;
        onSaltar();
      }}
      className="flex size-6 touch-none select-none items-center justify-center rounded-full text-c10-secondary transition-[background-color,color,opacity] duration-150 enabled:hover:bg-c10-thead-line enabled:hover:text-c10-title disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icono className="size-4" aria-hidden />
    </button>
  );
}

function Encabezado<T>({ h }: { h: Header<T, unknown> }) {
  const etiqueta = flexRender(h.column.columnDef.header, h.getContext());
  if (!h.column.getCanSort()) return <>{etiqueta}</>;
  const dir = h.column.getIsSorted();
  const Icono = dir === "asc" ? ArrowUp : dir === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <button
      type="button"
      onClick={h.column.getToggleSortingHandler()}
      title="Ordenar"
      className={cn("inline-flex items-center gap-1.5 uppercase tracking-[.06em] transition-colors duration-150 hover:text-c10-title", dir && "text-c10-title")}
    >
      {etiqueta}
      <Icono className={cn("size-3.5 shrink-0", !dir && "opacity-40")} aria-hidden />
    </button>
  );
}

export function Tabla<T>({
  tabla, acciones, seleccion, fijarPrincipal, claveAncho, anchoPrincipal = 280, nombreFila, filaActiva, resaltadas, inactivadas, altoMaximo,
  cargando, vacio,
}: TablaProps<T>) {
  const conAcciones = !!acciones || !!seleccion;
  const { ancho, arrastrar } = useAnchoPrincipal(claveAncho, anchoPrincipal);

  // La principal fija va justo después de ACCIONES: se mide su ancho real
  const thAcc = useRef<HTMLTableCellElement>(null);
  const [anchoAcc, setAnchoAcc] = useState(0);
  useLayoutEffect(() => {
    const el = thAcc.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAnchoAcc(el.offsetWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [conAcciones]);

  const caja = useRef<HTMLDivElement>(null);
  const nav = useNavColumnas(caja);
  // Lo que tapan las columnas fijas al recorrer: acciones y, si va fija, la principal.
  const fijas = anchoAcc + (fijarPrincipal ? ancho : 0);
  // La sombra va junto a la última columna fija, solo si ya hay columnas recorridas.
  const sombra = (base: string) => (nav.desplazada ? { boxShadow: `${base}, ${SOMBRA_FIJA}`, clipPath: "inset(0 -24px 0 0)" } : { boxShadow: base });

  const filas = tabla.getRowModel().rows;
  const columnas = tabla.getVisibleLeafColumns().length + (conAcciones ? 1 : 0);
  const fijaPrincipal = (principal?: boolean) => !!(principal && fijarPrincipal);

  return (
    <div className="overflow-hidden rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line)]">
      <div ref={caja} className={altoMaximo ? "overflow-auto [scrollbar-width:thin]" : "overflow-x-auto"} style={{ maxHeight: altoMaximo }}>
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            {tabla.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {conAcciones && (
                  <th
                    ref={thAcc}
                    scope="col"
                    aria-label={seleccion ? "Selección y acciones" : "Acciones"}
                    className={cn(TH, "sticky left-0 top-0 z-[4] w-px py-0.5")}
                    style={!fijarPrincipal ? sombra("1px 0 0 transparent") : undefined}
                  >
                    {/* Sin título: el diseño deja vacía la cabecera de acciones (spec §4). */}
                    <span className="flex min-h-8 items-center gap-1.5">
                      {seleccion && (
                        <span className="flex size-8 items-center justify-center">
                          <Casilla
                            titulo="Seleccionar todos"
                            marcada={tabla.getIsAllPageRowsSelected()}
                            mixto={tabla.getIsSomePageRowsSelected()}
                            onCambio={(v) => tabla.toggleAllPageRowsSelected(v)}
                            deshabilitada={!filas.length}
                          />
                        </span>
                      )}
                    </span>
                  </th>
                )}
                {g.headers.map((h, i) => {
                  const m = h.column.columnDef.meta;
                  const dir = h.column.getIsSorted();
                  // Las flechas van en la columna principal (o en la primera si no hay principal).
                  const conFlechas = nav.desborda && (m?.principal || (i === 0 && !g.headers.some((x) => x.column.columnDef.meta?.principal)));
                  const fija = fijaPrincipal(m?.principal);
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                      style={{
                        ...(m?.principal ? { width: ancho, minWidth: ancho, maxWidth: ancho, left: fijarPrincipal ? anchoAcc : undefined } : { minWidth: m?.minimo }),
                        ...(fija ? sombra("1px 0 0 var(--c10-thead-line)") : {}),
                      }}
                      className={cn(
                        TH,
                        "sticky top-0 z-[2]",
                        m?.derecha && "text-right",
                        fija && "z-[4]",
                        conFlechas && "pr-[70px]",
                      )}
                    >
                      <Encabezado h={h} />
                      {conFlechas && (
                        <span className="absolute right-1.5 top-1/2 z-[5] flex -translate-y-1/2 items-center gap-0.5 normal-case tracking-normal">
                          <FlechaColumnas dir={-1} deshabilitada={nav.inicio} onSaltar={() => nav.saltar(-1, fijas)} onRecorrer={() => nav.recorrer(-1)} />
                          <FlechaColumnas dir={1} deshabilitada={nav.fin} onSaltar={() => nav.saltar(1, fijas)} onRecorrer={() => nav.recorrer(1)} />
                        </span>
                      )}
                      {m?.principal && (
                        <span
                          aria-hidden
                          title="Arrastra para ajustar el ancho"
                          onPointerDown={arrastrar}
                          className="absolute -right-1 bottom-0 top-0 z-[4] w-2 cursor-col-resize hover:bg-slate-500/20"
                        />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {cargando
              ? Array.from({ length: 5 }, (_, i) => (
                  <tr key={i}>
                    {Array.from({ length: columnas }, (_, j) => (
                      <td key={j} className="h-12 border-t border-c10-sunken px-3">
                        <span className="block h-3.5 w-3/4 rounded c10-sk" />
                      </td>
                    ))}
                  </tr>
                ))
              : filas.map((r) => {
                  // Recién ligada o creada: el fondo del acento se desvanece solo (c10-new-row, 2600 ms).
                  const fondo = r.getIsSelected() || filaActiva === r.id
                    ? "bg-c10-acc-s"
                    : resaltadas?.includes(r.id)
                      ? "c10-new-row bg-c10-surface"
                      : inactivadas?.includes(r.id)
                        ? "c10-inv-row bg-c10-surface"
                        : "bg-c10-surface group-hover:bg-c10-panel";
                  return (
                    <tr key={r.id} className={cn("group transition-colors duration-150", fondo)}>
                      {conAcciones && (
                        <td
                          className={cn("sticky left-0 z-[1] whitespace-nowrap border-t border-c10-sunken px-3 py-2", fondo)}
                          style={!fijarPrincipal ? sombra("1px 0 0 transparent") : undefined}
                        >
                          <span className="flex items-center gap-1.5">
                            {seleccion && (
                              <span className="flex size-8 items-center justify-center">
                                <Casilla
                                  titulo={`Seleccionar ${nombreFila?.(r.original) ?? "registro"}`}
                                  marcada={r.getIsSelected()}
                                  onCambio={(v) => r.toggleSelected(v)}
                                />
                              </span>
                            )}
                            {acciones?.(r.original)}
                          </span>
                        </td>
                      )}
                      {r.getVisibleCells().map((c) => {
                        const m = c.column.columnDef.meta;
                        return (
                          <td
                            key={c.id}
                            style={{
                              ...(m?.principal ? { width: ancho, maxWidth: ancho, left: fijarPrincipal ? anchoAcc : undefined } : {}),
                              ...(fijaPrincipal(m?.principal) ? sombra("1px 0 0 var(--c10-line)") : {}),
                            }}
                            className={cn(
                              "border-t border-c10-sunken px-3 py-2 align-middle text-c10-text",
                              m?.derecha && "text-right tabular-nums",
                              fijaPrincipal(m?.principal) && cn("sticky z-[1] transition-shadow duration-150", fondo),
                            )}
                          >
                            {flexRender(c.column.columnDef.cell, c.getContext())}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
      {!cargando && !filas.length && vacio && <div className="border-t border-c10-sunken">{vacio}</div>}
    </div>
  );
}
