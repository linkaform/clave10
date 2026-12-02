"use client";
// Cabecera de sección en una sola fila (UI spec §2 "Cabecera de sección"; diseño:
// plataforma.dc.html ~2437–2446): a la izquierda título + chip KPI; a la derecha filtros →
// buscador → tabs de subnavegación → tabs de vista.
//
// El shell (ContratistasShell) pone el título y las tabs y deja huecos; cada lista manda lo
// suyo a esos huecos con <CabeceraLista>. Donde el shell no deja huecos (otros modos, el
// ui-kit) la lista pinta su propia fila, como antes.
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RotateCw } from "lucide-react";
import { BotonIcono, ChipKpi } from "@/components/contratistas/ui";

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

export function CabeceraLista({
  titulo, kpi, onRecargar, antes, vista, children,
}: {
  /** Solo se ve fuera del shell; dentro, el título es el de la pestaña. */
  titulo: string;
  kpi: number;
  /** Botón recargar junto al KPI (diseño: ícono junto a "27 registros"). */
  onRecargar?: () => void;
  antes?: ReactNode;
  /** Selector de vista (cards / lista / tabla). */
  vista?: ReactNode;
  /** Filtros, buscador y demás controles de la derecha. */
  children?: ReactNode;
}) {
  const huecos = useContext(HuecosCtx);
  const chip = (
    <>
      <ChipKpi n={kpi} />
      {onRecargar && <BotonIcono titulo="Recargar" icono={<RotateCw />} sinFondo onClick={onRecargar} />}
    </>
  );

  if (huecos) {
    // Hasta que el shell monta sus huecos no se pinta nada (un render).
    return (
      <>
        {huecos.antes && antes && createPortal(antes, huecos.antes)}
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
        <h2 className="m-0 truncate text-xl font-semibold tracking-[-0.02em] text-c10-title">{titulo}</h2>
        {chip}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {vista}
      </div>
    </div>
  );
}
