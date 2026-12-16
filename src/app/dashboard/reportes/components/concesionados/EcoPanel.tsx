"use client";

import React, { useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { C, Eco, SER } from "../../reporte_concesionados/lib/cards";
import { money, n } from "../../reporte_concesionados/lib/core";
import { Dona } from "../shared/graficas/Dona";
import { RailResumen } from "../shared/drawer/RailResumen";

// Tarjeta plegable: el título y la flecha la abren o la cierran
const Tarjeta = ({ titulo, desc, children }: { titulo: string; desc: string; children: React.ReactNode }) => {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)]">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <h3 className="m-0 text-sm font-semibold text-c10-title">{titulo}</h3>
        <ChevronDown size={16} strokeWidth={2.4} aria-hidden="true" className={`flex-none text-c10-secondary transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <>
          <p className="m-0 mb-2.5 mt-0.5 text-xs text-c10-meta">{desc}</p>
          {children}
        </>
      )}
    </div>
  );
};

export const EcoPanel = ({ eco, label, onClose }: { eco: Eco; label: string; onClose: () => void }) => {
  const enPlazo = eco.vCalle - eco.vVenc;
  return (
    <aside aria-label="Resumen económico" className="sticky top-[84px] flex h-[calc(100vh-100px)] w-[min(520px,40vw)] flex-none flex-col overflow-hidden rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card),0_1px_2px_rgba(15,23,42,.06),0_4px_10px_rgba(15,23,42,.06)] max-lg:hidden">
      <div className="flex items-start justify-between gap-3 px-6 py-5">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className="m-0 text-xl font-semibold tracking-[-.02em] text-c10-title">Resumen económico</h2>
          <span className="text-[13px] text-c10-meta">{label}</span>
          <span className="truncate text-xs text-c10-meta">Lo que está fuera y qué pasó con lo que se prestó en el periodo.</span>
        </div>
        <button type="button" title="Cerrar" aria-label="Cerrar resumen económico" onClick={onClose} className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-full bg-c10-sunken text-c10-secondary transition-colors hover:bg-c10-blue-light hover:text-button-primary">
          <X size={16} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto border-t border-c10-line bg-c10-panel px-6 py-5">
        <Tarjeta titulo="Lo que se prestó en el periodo" desc="Valor de lo que salió en el periodo y qué pasó con él.">
          <Dona ctr={money(eco.prestado)} ctrSub="Prestado" partes={eco.partes.map(p => ({ t: SER[p.k][0], col: SER[p.k][1], v: p.v }))} />
        </Tarjeta>
        <Tarjeta titulo="Fuera" desc="Todo lo que sigue sin devolverse, sin importar cuándo salió.">
          <div className="mb-4 grid grid-cols-2 gap-x-3 gap-y-4">
            <div>
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-[.05em] text-c10-faint">Artículos fuera</span>
              <b className="block text-sm font-medium tabular-nums text-c10-title">{n(eco.nCalle)}</b>
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-[.05em] text-c10-faint">Artículos vencidos</span>
              <b className="block text-sm font-medium tabular-nums" style={{ color: eco.nVenc ? "#B45309" : undefined }}>{n(eco.nVenc)}</b>
            </div>
          </div>
          <Dona ctr={money(eco.vCalle)} ctrSub="Valor fuera" partes={[{ t: "En plazo", col: C.CLARO, v: enPlazo }, { t: "Vencido", col: C.AMBAR, v: eco.vVenc }]} />
        </Tarjeta>
      </div>
    </aside>
  );
};

// Pestaña vertical para volver a abrir el resumen
export const EcoRail = ({ onOpen }: { onOpen: () => void }) => <RailResumen titulo="Resumen económico" onOpen={onOpen} className="max-lg:hidden" />;
