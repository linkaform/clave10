"use client";

import React from "react";
import { ClockAlert } from "lucide-react";
import { useTooltip } from "../shared/graficas/useTooltip";
import { n } from "../../reporte_accesos/lib/core";
import type { PanelRef } from "../../reporte_accesos/lib/paneles";
import { CL, Clave, Pill, Tablero as Datos, Tarjeta } from "../../reporte_accesos/lib/tablero";
import { BotonConteo, Limpiar, TRAZO, Trazo } from "./piezas";

const SIN = <span className="text-[13px] text-c10-meta">No se encontraron registros</span>;

const Pastilla = ({ p, onGo }: { p: Pill; onGo: (r: PanelRef) => void }) => (
  <div
    role="button" tabIndex={0} title={p.tip} onClick={() => onGo(p.go)}
    onKeyDown={e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onGo(p.go); } }}
    className={`inline-flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-c10-line pl-2.5 pr-[3px] text-[13px] text-c10-label transition-colors hover:border-button-primary ${p.total ? "bg-c10-sunken font-semibold" : "bg-c10-surface font-medium"} ${p.vacia ? "opacity-50" : ""}`}
  >
    {p.l}
    <span className="inline-flex gap-[3px]">
      {p.chips.map((c, i) => {
        const col = c.k && CL[c.k], cls = "inline-flex h-[22px] items-center gap-1 rounded-full pl-1.5 pr-2 text-[11px] font-semibold tabular-nums", go = c.go;
        return col && go
          ? <button key={i} type="button" title={c.tip} onClick={e => { e.stopPropagation(); onGo(go); }} className={`${cls} hover:brightness-95`} style={{ background: col.bg, color: col.txt ?? col.fg }}><Trazo d={TRAZO[c.k as Clave]} />{c.v}</button>
          : <span key={i} className={`${cls} bg-c10-sunken pl-2 text-c10-meta`}>{c.v}</span>;
      })}
    </span>
  </div>
);

const Barra = ({ t, bind }: { t: Tarjeta; bind: ReturnType<typeof useTooltip>["bind"] }) => (
  <div className="flex min-w-0 items-center gap-2">
    <div className="flex min-w-0 flex-1 gap-[3px]">
      {t.barra.map((b, i) => <span key={i} {...bind(b.tip)} className="h-1.5 min-w-[3px] rounded-full" style={{ flex: `${b.v} 1 0px`, background: b.col }} />)}
    </div>
    <b className="min-w-6 flex-none text-right text-[13px] font-semibold tabular-nums text-c10-title">{t.tot}</b>
  </div>
);

export const Tablero = ({ t, activos, onActivos, onGo }: { t: Datos; activos: string[]; onActivos: (l: string[]) => void; onGo: (r: PanelRef) => void }) => {
  const { bind, node } = useTooltip();
  const tarjeta = (c: Tarjeta, varias: boolean, i: number) => (
    <div key={c.l} className={`flex min-w-0 flex-col ${varias ? `gap-1.5 border-b border-c10-sunken py-2.5 ${i % 2 ? "lg:pl-6" : "lg:pr-6"}` : "gap-3"}`}>
      {varias && <span title={c.l} className="truncate text-[13px] font-semibold text-c10-title">{c.l}</span>}
      <div className="flex flex-wrap gap-1">{c.pills.map(p => <Pastilla key={p.l} p={p} onGo={onGo} />)}</div>
      <div className="mt-auto pt-0.5"><Barra t={c} bind={bind} /></div>
    </div>
  );
  // Dos columnas con una línea al centro
  const rejilla = (l: Tarjeta[]) => <div className="grid grid-cols-1 lg:grid-cols-2 lg:bg-[linear-gradient(var(--c10-line),var(--c10-line))] lg:bg-[length:1px_100%] lg:bg-center lg:bg-no-repeat">{l.map((c, i) => tarjeta(c, true, i))}</div>;
  const una = t.global.length === 1;
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {t.conteos.map(c => <BotonConteo key={c.k} l={CL[c.k].l} v={n(c.v)} d={TRAZO[c.k]} bg={CL[c.k].bg} fg={CL[c.k].fg} on={activos.includes(c.k)} apagado={c.apagado} onClick={() => onActivos(activos.includes(c.k) ? activos.filter(k => k !== c.k) : [...activos, c.k])} />)}
        {activos.length > 0 && <Limpiar onClick={() => onActivos([])} />}
      </div>
      {t.exceden > 0 && (
        <div className="flex w-fit max-w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-red-200 bg-red-100 px-3 py-2 text-[13px] font-medium text-red-700">
          <span className="inline-flex items-center gap-2"><ClockAlert size={16} className="flex-none" aria-hidden="true" />{t.aviso}</span>
          <button type="button" onClick={() => onGo({ tipo: "L", c: "ex" })} className="font-semibold hover:underline">Ver Personas</button>
        </div>
      )}
      {t.global.length > 0 && (una ? tarjeta(t.global[0], false, 0) : <div className="-mx-4 border-t border-c10-line px-4">{rejilla(t.global)}</div>)}
      {t.perfil.length > 0 && (
        <div className="-mx-4 border-t border-c10-line px-4">
          {t.perfil.every(u => !u.tarjetas.length) ? <div className="pt-3">{SIN}</div> : t.perfil.map(u => (
            <section key={u.l}>
              {t.perfil.length > 1 && <h3 className="m-0 border-b border-c10-line pb-1.5 pt-3.5 text-[15px] font-semibold text-c10-title">{u.l}</h3>}
              {u.tarjetas.length ? rejilla(u.tarjetas) : <div className="py-2.5">{SIN}</div>}
            </section>
          ))}
        </div>
      )}
      {node}
    </div>
  );
};
