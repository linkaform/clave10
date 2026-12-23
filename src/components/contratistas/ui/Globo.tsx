"use client";
// Globo que explica un elemento al pasar el cursor o enfocarlo: tarjeta blanca radio 14 con
// flecha (spec CLAUDE.md del prototipo §3.7). Uno solo para toda la sección. Va en un portal
// con posición fija para que el scroll de una tabla o de un modal no lo corte; solo aparece
// tras una interacción, así que en el servidor nunca se intenta.
import { useState, type FocusEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Ev = MouseEvent<HTMLElement> | FocusEvent<HTMLElement>;

/** `props` van en el elemento que lo abre; `globo` se pinta junto a él. */
export function useGlobo(contenido: ReactNode) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const mostrar = (e: Ev) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPos({ x: r.left + r.width / 2, y: r.top });
  };
  const ocultar = () => setPos(null);
  return {
    props: { tabIndex: 0, onMouseEnter: mostrar, onMouseLeave: ocultar, onFocus: mostrar, onBlur: ocultar },
    globo: pos && createPortal(
      <div
        role="tooltip"
        style={{ left: pos.x, top: pos.y }}
        className="pointer-events-none fixed z-[120] flex w-max max-w-[300px] -translate-x-1/2 -translate-y-[calc(100%+10px)] flex-col gap-2 rounded-[14px] bg-c10-surface px-3.5 py-3 font-[Arial,Helvetica,sans-serif] shadow-[0_0_0_1px_var(--c10-line-card),0_12px_32px_rgba(15,23,42,.16)] animate-in fade-in duration-150"
      >
        {contenido}
        <span className="absolute -bottom-1.5 left-1/2 -ml-1.5 size-3 rotate-45 bg-c10-surface shadow-[1px_1px_0_var(--c10-line-card)]" />
      </div>,
      document.body,
    ),
  };
}
