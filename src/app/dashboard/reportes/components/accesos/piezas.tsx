"use client";

import React, { useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { initials, useOutside } from "../shared/ui";
import { Estatus, colorDe } from "../../reporte_accesos/lib/core";
import type { Clave } from "../../reporte_accesos/lib/tablero";

// Trazos del diseño: estatus de un acceso y botones del tablero
const CAL = "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2";
const AD = "M11 20H2M11 4.562v16.157a1 1 0 0 0 1.242.97L19 20V5.562a2 2 0 0 0-1.515-1.94l-4-1A2 2 0 0 0 11 4.561zM11 4H8a2 2 0 0 0-2 2v14M14 12h.01M22 20h-3";
const OK = "M10 12h.01M18 20V6a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14M2 20h20", SS = "M4 12h9M10 8.5l3.5 3.5-3.5 3.5M18 6v12";
export const TRAZO: Record<Estatus | Clave, string> = {
  AD, OK, SS, in: AD, out: OK, ss: SS,
  pe: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
  en: "M12 3v12M7 10l5 5 5-5M5 21h14", re: "M12 21V9M7 14l5-5 5 5M5 3h14",
  pg: `${CAL}M9 16l2 2 4-4`, np: `${CAL}M10 14l4 4M14 14l-4 4`,
  rj: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M4.9 4.9l14.2 14.2",
};
export const Trazo = ({ d, size = 12 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none"><path d={d} /></svg>
);

// Iniciales con el color de la persona (el mismo del panel de detalle)
export const Iniciales = ({ n, size }: { n: string; size: number }) => (
  <span aria-hidden="true" className="inline-flex flex-none items-center justify-center rounded-full text-[11px] font-semibold text-white" style={{ width: size, height: size, background: colorDe(n) }}>{initials(n)}</span>
);

// Botón de conteo con ícono
export const BotonConteo = ({ l, v, d, bg, fg, on, apagado, title, onClick }: { l: string; v: string; d: string; bg: string; fg: string; on: boolean; apagado?: boolean; title?: string; onClick: () => void }) => (
  <button type="button" title={title} aria-pressed={on} disabled={apagado} onClick={onClick} className={`inline-flex h-[30px] items-center gap-1.5 rounded-full pl-[5px] pr-2 text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? "bg-c10-blue-light font-semibold text-button-primary-hover" : "font-medium text-c10-label hover:bg-c10-sunken"}`}>
    <span className="flex h-5 w-5 items-center justify-center rounded-[5px]" style={{ background: bg, color: fg }}><Trazo d={d} /></span>
    {l}
    <span className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px] text-[11px] font-semibold tabular-nums ${on ? "bg-button-primary text-white" : "bg-c10-blue-light text-button-primary-hover"}`}>{v}</span>
  </button>
);
export const Limpiar = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="h-[30px] px-1.5 text-[13px] font-semibold text-button-primary hover:underline">Limpiar</button>
);

// Lista desplegable de una opción. `texto`: sin borde, como va en la barra del calendario
export const Desplegable = <K extends string>({ label, opciones, valor, onChange, texto = false, activo = false, disabled }: { label: string; opciones: [K, string][]; valor: K; onChange: (k: K) => void; texto?: boolean; activo?: boolean; disabled?: boolean }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, open, () => setOpen(false));
  const l = opciones.find(o => o[0] === valor)?.[1] ?? "";
  return (
    <div ref={ref} className="relative" onKeyDown={e => { if (open && e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setOpen(false); } }}>
      <button
        type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => setOpen(o => !o)}
        className={texto
          ? `inline-flex h-[30px] items-center gap-1.5 rounded-lg pl-2 pr-1.5 text-sm font-semibold hover:bg-c10-sunken disabled:cursor-not-allowed disabled:hover:bg-transparent ${activo ? "text-button-primary" : "text-c10-label"}`
          : `flex h-10 w-full items-center gap-2 rounded-lg border bg-c10-surface px-3 text-left text-sm text-c10-title ${open ? "border-button-primary shadow-[0_0_0_3px_rgba(59,130,246,.15)]" : "border-c10-line"}`}
      >
        <span title={l} className={texto ? "" : "min-w-0 flex-1 truncate"}>{l}</span>
        <ChevronDown size={16} aria-hidden="true" className={`flex-none transition-transform duration-200 ${open ? "rotate-180" : ""} ${open || (texto && activo) ? "text-button-primary" : "text-c10-faint"}`} />
      </button>
      {open && (
        <ul role="listbox" aria-label={label} className={`absolute z-30 m-0 max-h-60 list-none animate-[c10-menu-in_200ms_ease-in-out] overflow-y-auto rounded-xl bg-c10-surface p-1 shadow-[0_0_0_1px_var(--c10-line),0_12px_28px_rgba(15,23,42,.12)] ${texto ? "right-0 top-[34px] min-w-[180px]" : "left-0 right-0 top-[46px]"}`}>
          {opciones.map(([k, t]) => {
            const on = k === valor;
            return (
              <li key={k} role="option" aria-selected={on}>
                <button type="button" onClick={() => { onChange(k); setOpen(false); }} className={`flex min-h-[34px] w-full items-center justify-between gap-2.5 rounded-lg px-2.5 text-left text-sm ${on ? "bg-c10-blue-subtle font-semibold text-button-primary" : "text-c10-title hover:bg-c10-sunken"}`}>
                  <span className="min-w-0 flex-1 truncate">{t}</span>{on && <Check size={16} aria-hidden="true" className="flex-none" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
