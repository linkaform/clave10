"use client";

import React, { useEffect, useRef, useState } from "react";
import { PanelCuerpo } from "./Panel";
import type { PanelSpec } from "./tipos";

// Uno o dos paneles de detalle pegados a la derecha, sin oscurecer la página: desde el primero se
// abre el segundo a su lado. Cada uno recuerda su ancho (480–1440px). El primero usa la misma
// llave que los demás paneles de detalle de los reportes (DrawerShell). z-50 como el encabezado y
// el visor de fotos: gana el que va después en el documento (encabezado < panel < visor).
const LLAVES = ["c10-detail-w", "c10-detail-w2"], MIN = 480, MAX = 1440;
const leer = (k: string) => { try { const w = Number(localStorage.getItem(k)); return w >= MIN && w <= MAX ? w : 640; } catch { return 640; } };

// Si los dos no caben, cede el que no se está ajustando; si ni así, se achican parejo
const ajustar = ([a, b]: number[], ultimo: number, ancho: number) => {
  const av = Math.max(640, ancho - 40);
  if (a + b <= av) return [a, b];
  if (av < MIN * 2) { const k = av / (a + b); return [Math.floor(a * k), Math.floor(b * k)]; }
  if (ultimo === 0) { const x = Math.min(a, av - MIN); return [x, av - x]; }
  const y = Math.min(b, av - MIN);
  return [av - y, y];
};

// velo: oscurece un poco la página de atrás. aparte: ver PanelCuerpo; recibe también qué panel es.
export const PanelesDetalle = <R, V>({ specs, onGo, onVer, onClose, velo = false, desdeTabs, verTitulo, aparte }: {
  specs: PanelSpec<R, V>[]; // 1 o 2
  onGo: (desde: number, r: R) => void;
  onVer: (v: V) => void;
  onClose: (cual: number) => void;
  velo?: boolean;
  desdeTabs?: number;
  verTitulo?: string;
  aparte?: (cual: string, panel: number) => React.ReactNode;
}) => {
  const [anchos, setAnchos] = useState(() => LLAVES.map(leer));
  const [ultimo, setUltimo] = useState(1);
  const [full, setFull] = useState<number | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const dos = specs.length > 1, w = dos ? ajustar(anchos, ultimo, window.innerWidth) : anchos;
  useEffect(() => setFull(null), [specs.length]);

  // Clic fuera (que no sea en algo que ya hace otra cosa) o Esc: cierra el panel de encima
  useEffect(() => {
    const cerrar = () => (full !== null ? setFull(null) : onClose(specs.length - 1));
    const down = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!caja.current?.contains(t) && !t.closest?.('button,[role="button"],[role="dialog"],a,input,select')) onClose(0);
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) cerrar(); }; // defaultPrevented: ya cerró el visor de fotos
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); window.removeEventListener("keydown", key); };
  }, [full, onClose, specs.length]);

  const arrastrar = (i: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    setUltimo(i);
    const off = i === 0 && dos ? w[1] : 0, otro = w[1 - i];
    let last = w[i];
    const mv = (ev: MouseEvent) => {
      last = Math.round(Math.max(MIN, Math.min(MAX, window.innerWidth - off - ev.clientX)));
      setAnchos(i ? [otro, last] : [last, otro]);
    };
    const up = () => {
      window.removeEventListener("mousemove", mv);
      window.removeEventListener("mouseup", up);
      try { localStorage.setItem(LLAVES[i], String(last)); } catch { /* sin almacenamiento */ }
    };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", up);
  };

  return (
    <div ref={caja} className="print:hidden">
      {velo && <div onClick={() => onClose(0)} className="fixed inset-0 z-50 animate-in fade-in bg-[rgba(15,23,42,.2)] duration-200" />}
      {specs.map((s, i) => (
        <aside
          key={i}
          aria-label="Detalle"
          className={`fixed bottom-0 top-0 z-50 flex max-w-full animate-in slide-in-from-right flex-col bg-c10-surface shadow-[-12px_0_32px_rgba(15,23,42,.12)] transition-[right] duration-300 ${full !== null && full !== i ? "invisible" : ""}`}
          style={full === i ? { left: 0, right: 0 } : { width: w[i], right: i === 0 && dos ? w[1] : 0 }}
        >
          {full !== i && (
            <div onMouseDown={arrastrar(i)} title="Arrastra para ajustar el ancho" className="absolute -left-1 bottom-0 top-0 z-[2] flex w-2 cursor-col-resize items-center justify-center transition-colors hover:bg-[rgba(47,128,237,.12)] max-md:hidden">
              <span className="h-10 w-1 rounded-full bg-c10-line-strong" />
            </div>
          )}
          <PanelCuerpo spec={s} full={full === i} onFull={() => setFull(f => (f === i ? null : i))} onClose={() => onClose(i)} onGo={r => onGo(i, r)} onVer={onVer} desdeTabs={desdeTabs} verTitulo={verTitulo} aparte={aparte && (c => aparte(c, i))} />
        </aside>
      ))}
    </div>
  );
};
