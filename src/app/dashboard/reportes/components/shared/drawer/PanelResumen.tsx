"use client";

import React from "react";
import { PanelCuerpo } from "./Panel";
import type { PanelSpec } from "./tipos";

// Resumen de la pestaña, a la derecha de las gráficas. top = alto de lo que queda fijo arriba (CSS).
// En pantalla angosta se abre encima de las gráficas.
// angosto: 360px. ocultar: ver PanelCuerpo.
export const PanelResumen = <R, V>({ spec, top, wide, onGo, onClose, angosto = false, ocultar }: { spec: PanelSpec<R, V>; top: string; wide: boolean; onGo: (r: R) => void; onClose: () => void; angosto?: boolean; ocultar?: boolean }) => {
  const pos = wide
    ? `sticky ${angosto ? "w-[360px]" : "w-[min(520px,40vw)]"} flex-none rounded-xl shadow-[0_0_0_1px_var(--c10-line-card),0_1px_2px_rgba(15,23,42,.06),0_4px_10px_rgba(15,23,42,.06)]`
    : "fixed bottom-0 right-0 top-0 z-50 w-[min(520px,100%)] shadow-[0_20px_40px_rgba(15,23,42,.25)]";
  return (
    <aside aria-label={spec.tit} className={`flex animate-in fade-in slide-in-from-right-6 flex-col overflow-hidden bg-c10-surface duration-[250ms] ${pos}`} style={wide ? { top: `calc${top}`, height: `calc(100vh - ${top} - 16px)` } : undefined}>
      <PanelCuerpo spec={spec} conTabs={false} ocultar={ocultar} onClose={onClose} onGo={onGo} />
    </aside>
  );
};
