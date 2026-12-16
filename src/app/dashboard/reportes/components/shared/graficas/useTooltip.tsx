"use client";

import React, { useCallback, useState } from "react";
import { BarChart3, Calendar, Clock, Truck, User } from "lucide-react";
import type { Tip } from "./tipos";

type TipPos = Tip & { x: number; y: number };
const ICONO = { barras: BarChart3, calendario: Calendar, reloj: Clock, unidad: Truck, persona: User };

// Tooltip que sigue al mouse: {...bind(tip)} en el elemento y {node} una vez en la página
export const useTooltip = () => {
  const [tip, setTip] = useState<TipPos | null>(null);
  const bind = useCallback((t?: Tip) => {
    if (!t) return {};
    const move = (e: React.MouseEvent) => {
      const W = window.innerWidth, H = window.innerHeight, h = 64 + t.l.length * 22;
      let x = e.clientX + 16, y = e.clientY + 16;
      if (x + 300 > W) x = Math.max(8, e.clientX - 316);
      if (y + h > H) y = Math.max(8, e.clientY - h - 12);
      setTip({ ...t, x, y });
    };
    return { onMouseEnter: move, onMouseMove: move, onMouseLeave: () => setTip(null) };
  }, []);
  const Ic = ICONO[tip?.ic ?? "barras"];
  const node = tip && (
    <div role="tooltip" className="pointer-events-none fixed z-50 flex min-w-[230px] max-w-[300px] gap-3 rounded-[14px] bg-c10-surface py-3.5 pl-4 pr-3.5 text-[13px] shadow-[0_12px_32px_rgba(15,23,42,.16)]" style={{ left: tip.x, top: tip.y }}>
      <span className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-[10px] bg-c10-sunken text-c10-meta"><Ic size={16} /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <b className="text-sm font-semibold text-c10-title">{tip.h}</b>
        {tip.s && <span className="mb-0.5 text-c10-meta">{tip.s}</span>}
        {tip.tt && <span className="-mt-0.5 mb-1 text-c10-meta">{tip.tt}</span>}
        {tip.l.map((i, k) => {
          const p = i.t.indexOf(": ");
          return (
            <span key={k} className="flex items-start gap-2 text-c10-text">
              {i.col ? <i className="mt-1 h-2.5 w-2.5 flex-none rounded-sm" style={{ background: i.col }} /> : <i className="mt-[7px] h-[5px] w-[5px] flex-none rounded-full bg-c10-faint mx-[2.5px]" />}
              <span>{p >= 0 ? <>{i.t.slice(0, p)}: <b className="tabular-nums">{i.t.slice(p + 2)}</b></> : i.t}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
  return { bind, node };
};
