"use client";

import React, { useEffect, useRef } from "react";
import { AlertTriangle, Info, X } from "lucide-react";

// Aviso flotante abajo a la derecha. dura (opcional): se quita solo después de esos ms; con el mouse
// encima se queda. rojo: urgente; si no, azul.
export const Aviso = ({ titulo, lineas, boton, onBoton, onClose, dura, rojo = false }: { titulo: string; lineas: string[]; boton: string; onBoton: () => void; onClose: () => void; dura?: number; rojo?: boolean }) => {
  const t = useRef<ReturnType<typeof setTimeout>>(), cerrar = useRef(onClose);
  cerrar.current = onClose;
  const armar = (ms?: number) => { clearTimeout(t.current); if (ms) t.current = setTimeout(() => cerrar.current(), ms); };
  useEffect(() => { armar(dura); return () => clearTimeout(t.current); }, [dura]);
  const Ic = rojo ? AlertTriangle : Info;
  return (
    <div role="alert" onMouseEnter={() => clearTimeout(t.current)} onMouseLeave={() => armar(dura && 4000)} className={`fixed bottom-6 right-6 z-40 flex w-[360px] max-w-[calc(100vw-48px)] animate-[c10-menu-in_200ms_ease-in-out] items-start gap-2.5 rounded-xl py-3 pl-3.5 pr-3 text-[13px] leading-[1.4] text-white shadow-[0_10px_15px_-3px_rgba(15,23,42,.18),0_4px_6px_-4px_rgba(15,23,42,.12)] print:hidden ${rojo ? "bg-red-600" : "bg-button-primary"}`}>
      <Ic size={18} className="mt-px flex-none" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <b>{titulo}</b>
        {lineas.map(l => <span key={l} className="font-medium tabular-nums">{l}</span>)}
        <button type="button" onClick={onBoton} className={`mt-1.5 h-7 self-start rounded-[7px] bg-white px-2.5 text-xs font-semibold hover:bg-slate-100 ${rojo ? "text-red-700" : "text-button-primary"}`}>{boton}</button>
      </div>
      <button type="button" title="Cerrar" aria-label="Cerrar aviso" onClick={onClose} className="inline-flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full hover:bg-white/20"><X size={14} /></button>
    </div>
  );
};
