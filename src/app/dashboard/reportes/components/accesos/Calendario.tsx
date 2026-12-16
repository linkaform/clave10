"use client";

import React, { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";
import { ScrollBox } from "../shared/tabla/ScrollBox";
import { FlechasColumnas } from "../shared/tabla/FlechasColumnas";
import { Pager, usePaged } from "../shared/tabla/Pager";
import { PAGINAS } from "../shared/pagina";
import { useTooltip } from "../shared/graficas/useTooltip";
import { DIAS_3 } from "../shared/periodo/period";
import { Ctx, ST, hm } from "../../reporte_accesos/lib/core";
import { Agrupa, filasCal, horasCal, personasCal } from "../../reporte_accesos/lib/calendario";
import { Iniciales, TRAZO, Trazo } from "./piezas";

const VACIO = <div className="border-t border-c10-line p-8 text-center text-sm text-c10-meta">No se encontraron registros</div>;
type Abrir = (persona: string, dia: number) => void;

// Interruptor "Agrupar" de la barra
export const Interruptor = ({ on, title, disabled, onClick }: { on: boolean; title: string; disabled: boolean; onClick: () => void }) => (
  <button type="button" role="switch" aria-checked={on} aria-label="Agrupar" title={title} disabled={disabled} onClick={onClick} className="inline-flex disabled:cursor-not-allowed">
    <span className={`relative h-4 w-7 flex-none rounded-full transition-colors ${on ? "bg-button-primary" : "bg-slate-300"}`}><span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,.2)] transition-[left] ${on ? "left-3.5" : "left-0.5"}`} /></span>
  </button>
);

// Semana, quincena o mes: una fila por persona. barra: va arriba, dentro del mismo recuadro
export const CalendarioPeriodo = ({ x, ag, resetKey, barra, onAbrir, onPersona }: { x: Ctx; ag: Agrupa | null; resetKey: string; barra: React.ReactNode; onAbrir: Abrir; onPersona: (n: string) => void }) => {
  const [orden, setOrden] = useState<1 | -1>(1);
  const { bind, node } = useTooltip();
  const todas = useMemo(() => personasCal(x, ag, orden), [x, ag, orden]);
  const pg = usePaged(todas, `${resetKey}|${ag}|${orden}`, PAGINAS[0]);
  const { cols, filas } = useMemo(() => filasCal(x, pg.slice, todas, ag), [x, pg.slice, todas, ag]);
  const fija = "sticky left-0 z-[2] shadow-[inset_-1px_0_0_var(--c10-line)]";
  return (
    <>
      <div className="flex min-w-0 flex-col rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line),0_6px_20px_rgba(15,23,42,.04)]">
        {barra}
        {!todas.length ? VACIO : (
          <ScrollBox className="rounded-b-xl border-t border-c10-line">
            <table className="w-full table-fixed border-separate border-spacing-0 text-sm" style={{ minWidth: 220 + cols.length * 36 }}>
              <colgroup><col style={{ width: cols.length > 16 ? 250 : 280 }} />{cols.map(k => <col key={k.t} />)}</colgroup>
              <thead>
                <tr>
                  <th className={`${fija} z-[3] bg-c10-surface px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[.05em] text-c10-secondary`}>
                    Persona
                    <button type="button" aria-label="Ordenar" title={orden === 1 ? "Ordenar de Z a A" : "Ordenar de A a Z"} onClick={() => setOrden(o => (o === 1 ? -1 : 1))} className="ml-1 inline-flex h-[22px] w-[22px] items-center justify-center rounded-md align-middle text-c10-faint hover:bg-c10-blue-light hover:text-button-primary"><ArrowUpDown size={14} /></button>
                    <FlechasColumnas />
                  </th>
                  {cols.map(k => (
                    <th key={k.t} title={k.head} className={`px-0.5 py-1.5 text-center font-bold ${k.hoy ? "shadow-[inset_0_-2px_0_var(--button-primary)]" : ""}`}>
                      <span className={`block h-3 text-[10px] leading-3 tracking-[.03em] ${k.hoy ? "text-button-primary" : "text-c10-faint"}`}>{k.wk}</span>
                      <span className={`mt-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-[5px] text-xs tabular-nums ${k.hoy ? "bg-button-primary text-white" : k.fut ? "text-c10-faint" : "text-c10-title"}`}>{k.lab}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map(f => "grupo" in f ? (
                  <tr key={f.key}>
                    <td className={`${fija} border-t border-c10-line bg-c10-sunken px-3 py-2`}><span title={f.grupo} className="block truncate font-semibold text-c10-title">{f.grupo}</span></td>
                    {f.cells.map((c, i) => <td key={i} title={c.tip} className="border-t border-c10-line bg-c10-sunken text-center text-xs font-semibold tabular-nums text-c10-secondary">{c.v}</td>)}
                  </tr>
                ) : (
                  <tr key={f.key}>
                    <td className={`${fija} border-t border-c10-line bg-c10-surface px-3 py-1.5 leading-tight`}>
                      <button type="button" title={`Filtrar por ${f.n}`} onClick={() => onPersona(f.n)} className="group flex max-w-full items-center gap-2.5 text-left">
                        <Iniciales n={f.n} size={28} />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate font-bold text-c10-title group-hover:text-button-primary group-hover:underline">{f.n}</span>
                          <span title={f.sub} className="truncate text-xs text-c10-meta">{f.sub}</span>
                        </span>
                      </button>
                    </td>
                    {f.cells.map((c, i) => (
                      <td key={i} className={`border-t border-c10-line px-0.5 py-1.5 text-center align-middle ${cols[i].hoy ? "bg-c10-panel" : ""}`}>
                        {c ? (
                          <button type="button" aria-label={`${f.n} · ${cols[i].head} · ${ST[c.r.s].l}`} {...bind(c.tip)} onClick={() => onAbrir(f.key, c.t)} className={`inline-flex h-7 w-7 items-center justify-center rounded-[7px] align-middle hover:shadow-[0_0_0_2px_var(--button-primary)] ${c.opaca ? "" : "opacity-30"}`} style={{ background: ST[c.r.s].bg, color: ST[c.r.s].ic }}>
                            <Trazo d={TRAZO[c.r.s]} size={16} />
                          </button>
                        ) : <span className="text-[13px] text-slate-300">–</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollBox>
        )}
      </div>
      <Pager suelto {...pg} sizes={PAGINAS} />
      {node}
    </>
  );
};

// Un día: horas hacia abajo y una tarjeta por persona
export const CalendarioDia = ({ x, barra, onAbrir }: { x: Ctx; barra: React.ReactNode; onAbrir: Abrir }) => {
  const { bind, node } = useTooltip();
  const horas = useMemo(() => horasCal(x), [x]), d = new Date(x.p.a), hoy = x.p.esHoy;
  return (
    <div className="flex min-w-0 flex-col rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line),0_6px_20px_rgba(15,23,42,.04)]">
      {barra}
      <div className="flex flex-col border-t border-c10-line">
        <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-3 px-4 pb-1.5 pt-2">
          <span />
          <div className="flex flex-col items-center gap-0.5">
            <span className={`text-[11px] font-semibold uppercase tracking-[.05em] ${hoy ? "text-button-primary" : "text-c10-meta"}`}>{DIAS_3[d.getDay()]}</span>
            <span className={`flex h-10 w-10 items-center justify-center rounded-full text-xl font-medium tabular-nums ${hoy ? "bg-button-primary text-white" : "text-c10-title"}`}>{d.getDate()}</span>
          </div>
        </div>
        {horas.map(h => (
          <div key={h.l} className="grid min-h-12 grid-cols-[72px_minmax(0,1fr)] gap-3 border-t border-c10-sunken px-4">
            <span className="pt-1.5 text-[11px] tabular-nums text-c10-meta">{h.l}</span>
            {h.cards.length > 0 && (
              <div className="flex flex-wrap gap-2 py-2">
                {h.cards.map(({ r, sub, st, tip }) => (
                  <button key={r.id} type="button" {...bind(tip)} onClick={() => onAbrir(r.per, r.d)} className="flex w-[260px] max-w-full flex-none items-start gap-2.5 rounded-xl bg-c10-sunken px-3 py-2.5 text-left transition-colors hover:bg-c10-line">
                    <Iniciales n={r.n} size={32} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex min-w-0 items-baseline gap-2"><b className="min-w-0 flex-1 truncate text-[13px] font-semibold text-c10-title">{r.n}</b><b className="flex-none text-xs font-semibold tabular-nums text-c10-title">{hm(r.inM)}</b></span>
                      <span className="line-clamp-2 text-xs leading-[1.35] text-c10-secondary">{sub}</span>
                      <span className="inline-flex h-[22px] items-center gap-1.5 self-start rounded-full px-[9px] text-[11px] font-semibold" style={{ background: ST[r.s].bg, color: ST[r.s].fg }}><i className="h-1.5 w-1.5 rounded-full" style={{ background: ST[r.s].ic }} />{st}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {!x.R.length && VACIO}
      {node}
    </div>
  );
};
