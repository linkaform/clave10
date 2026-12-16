import React from "react";
import { money, pct } from "../formato";

export type Parte = { t: string; col: string; v: number };

// Dona con su total al centro y cada parte a la derecha: "porcentaje (valor)".
// fmt: formato del valor (dinero por defecto). todas: enseña también las partes en 0.
export const Dona = ({ partes, ctr, ctrSub, fmt = money, todas = false }: { partes: Parte[]; ctr: string; ctrSub: string; fmt?: (v: number) => string; todas?: boolean }) => {
  const tot = partes.reduce((a, p) => a + p.v, 0);
  let acc = 0;
  const cg = tot
    ? partes.filter(p => p.v > 0).map(p => { const a = acc; acc += (p.v / tot) * 100; return `${p.col} ${a.toFixed(2)}% ${acc.toFixed(2)}%`; }).join(", ")
    : "var(--c10-sunken) 0% 100%";
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="relative h-[150px] w-[150px] flex-none rounded-full" style={{ background: `conic-gradient(${cg})` }}>
        <div className="absolute inset-[22px] flex flex-col items-center justify-center rounded-full bg-c10-surface text-center">
          <span className="text-[11px] text-c10-meta">{ctrSub}</span>
          <strong className="text-[17px] font-bold tabular-nums text-c10-title">{ctr}</strong>
        </div>
      </div>
      <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-2.5">
        {partes.filter(p => todas || p.v > 0 || !tot).map(p => (
          <div key={p.t} className="grid grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-2 text-[13px]">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.col }} />
            <span title={p.t} className="truncate text-c10-label">{p.t}</span>
            <b className="whitespace-nowrap tabular-nums text-c10-title">{pct(tot ? (p.v / tot) * 100 : 0)} <span className="font-normal text-c10-meta">({fmt(p.v)})</span></b>
          </div>
        ))}
      </div>
    </div>
  );
};
