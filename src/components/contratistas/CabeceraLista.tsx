"use client";
// Cabecera de sección en una sola fila (UI spec §2 "Cabecera de sección"; diseño:
// Inicio.dc.html, cabecera de Mi empresa / Contratistas ~2470–2478): a la izquierda título
// (28px) + chip "N registros" + Actualizar (el ícono gira mientras recarga); a la derecha
// filtros → buscador → pestañas → modos de vista.
//
// El shell (ContratistasShell) pone el título y las tabs y deja huecos; cada lista manda lo
// suyo a esos huecos con <CabeceraLista>. Fuera del shell (el ui-kit) la lista pinta su
// propia fila, como antes.
import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RefreshCw } from "lucide-react";
import { ChipKpi } from "@/components/contratistas/ui";
import { cn } from "@/lib/utils";

export interface HuecosCabecera {
  /** Antes del título (p. ej. "Volver a la vista general"). */
  antes: HTMLElement | null;
  /** Junto al título: chip KPI y recargar. */
  kpi: HTMLElement | null;
  /** A la izquierda de las tabs: filtros, buscador, acciones. */
  acciones: HTMLElement | null;
  /** A la derecha de las tabs: selector de vista. */
  vista: HTMLElement | null;
}

const HuecosCtx = createContext<HuecosCabecera | null>(null);
export const ProveedorCabecera = HuecosCtx.Provider;

const esPromesa = (x: unknown): x is PromiseLike<unknown> => !!x && typeof (x as PromiseLike<unknown>).then === "function";

/** Botón Actualizar (32px, sin fondo): si onRecargar regresa una promesa, el ícono gira hasta que termina. */
function Actualizar({ onRecargar, recargando }: { onRecargar: () => unknown; recargando?: boolean }) {
  const [girando, setGirando] = useState(false);
  const activo = girando || !!recargando;
  const recargar = () => {
    if (activo) return;
    const r = onRecargar();
    if (!esPromesa(r)) return;
    setGirando(true);
    Promise.resolve(r).finally(() => setGirando(false));
  };
  return (
    <button
      type="button" onClick={recargar} title="Actualizar" aria-label="Actualizar" aria-busy={activo}
      className="flex size-8 shrink-0 items-center justify-center rounded-full text-c10-faint transition-colors duration-150 hover:text-c10-acc"
    >
      <RefreshCw className={cn("size-4", activo && "animate-spin [animation-duration:900ms] motion-reduce:animate-none")} aria-hidden />
    </button>
  );
}

export function CabeceraLista({
  titulo, kpi, onRecargar, recargando, cargando, antes, vista, children,
}: {
  /** Solo se ve fuera del shell; dentro, el título es el de la pestaña. */
  titulo: string;
  kpi: number;
  /** Botón Actualizar junto al KPI. Si regresa una promesa (p. ej. `() => q.refetch()`), el ícono gira hasta que termina. */
  onRecargar?: () => unknown;
  /** Fuerza el giro del ícono (p. ej. mientras `isFetching`). */
  recargando?: boolean;
  /** Primera carga: skeleton en lugar del chip "N registros". */
  cargando?: boolean;
  antes?: ReactNode;
  /** Selector de vista (cards / lista / tabla). */
  vista?: ReactNode;
  /** Filtros, buscador y demás controles de la derecha. */
  children?: ReactNode;
}) {
  const huecos = useContext(HuecosCtx);
  const chip = (
    <>
      {cargando ? <span aria-hidden className="c10-sk h-[22px] w-[84px] shrink-0 rounded-full" /> : <ChipKpi n={kpi} />}
      {onRecargar && <Actualizar onRecargar={onRecargar} recargando={recargando} />}
    </>
  );

  if (huecos) {
    // Hasta que el shell monta sus huecos no se pinta nada (un render). Sin hueco "antes"
    // (detalle, contrato, Mi empresa) lo de `antes` va al inicio de las acciones.
    const destinoAntes = huecos.antes ?? huecos.acciones;
    return (
      <>
        {destinoAntes && antes && createPortal(antes, destinoAntes)}
        {huecos.kpi && createPortal(chip, huecos.kpi)}
        {huecos.acciones && children && createPortal(children, huecos.acciones)}
        {huecos.vista && vista && createPortal(vista, huecos.vista)}
      </>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {antes}
        <h2 className="m-0 truncate text-2xl font-semibold leading-tight tracking-[-0.025em] text-c10-title min-[1080px]:text-[28px]">{titulo}</h2>
        {chip}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {vista}
      </div>
    </div>
  );
}
