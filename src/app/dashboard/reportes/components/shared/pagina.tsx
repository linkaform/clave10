"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AlertTriangle, Download, RotateCw, X } from "lucide-react";
import { plural } from "./formato";

// Piezas de página de los reportes de fallas y accesos

// Opciones de "Mostrar" de las tablas
export const PAGINAS = [20, 40, 80, 120, 200, 300, 400, 500];

// Pantalla ancha: los filtros y el resumen caben junto al contenido. null = aún no se sabe
export const useAncha = () => {
  const [ancha, setAncha] = useState<boolean | null>(null);
  useEffect(() => {
    const q = window.matchMedia("(min-width: 1024px)");
    const on = () => setAncha(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return ancha;
};

// Encabezado pegado arriba: su ref y la posición (para calc) de lo que se pega debajo
export const useEncabezado = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [alto, setAlto] = useState(76);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(() => setAlto(ref.current?.offsetHeight ?? 76));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, top: `(var(--c10-header-h, 65px) + ${alto}px)` };
};

// Tabla sin registros
export const Vacio = () => (
  <div className="flex min-h-[360px] flex-col items-center justify-center gap-1 p-6 text-center">
    <Image src="/image/sin_registros.png" alt="" width={140} height={140} className="mb-2" />
    <b className="text-base font-semibold text-c10-title">No existen registros</b>
    <span className="text-[13px] text-c10-meta">No hay información registrada con los filtros y el periodo elegidos.</span>
  </div>
);

export const ErrorCarga = ({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) => (
  <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-c10-line-card bg-c10-surface px-6 py-12 text-center">
    <AlertTriangle size={28} className="text-amber-600" aria-hidden="true" />
    <div>
      <b className="block text-base font-semibold text-c10-title">No se pudo cargar el reporte</b>
      <span className="mt-1 block text-[13px] text-c10-meta">{mensaje}</span>
    </div>
    <button type="button" onClick={onReintentar} className="inline-flex h-9 items-center gap-2 rounded-lg bg-button-primary px-4 text-[13px] font-semibold text-white hover:bg-button-primary-hover">
      <RotateCw size={15} aria-hidden="true" />Reintentar
    </button>
  </div>
);

// Falló la actualización pero hay datos de antes
export const AvisoDesactualizado = ({ onReintentar }: { onReintentar: () => void }) => (
  <div role="alert" className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900 print:hidden">
    <AlertTriangle size={16} className="flex-none" aria-hidden="true" />
    <span className="min-w-0 flex-auto">No se pudo actualizar el reporte; se muestran los datos anteriores.</span>
    <button type="button" onClick={onReintentar} className="flex-none font-semibold text-button-primary hover:underline">Reintentar</button>
  </div>
);

// Barra azul con los renglones elegidos en la tabla. children: más botones (clase BOTON_BARRA)
export const BOTON_BARRA = "inline-flex h-[34px] items-center gap-2 whitespace-nowrap rounded-[7px] px-3.5 text-sm font-semibold";
export const BarraSeleccion = ({ cuantos, onQuitar, onDescargar, children }: { cuantos: number; onQuitar: () => void; onDescargar: () => void; children?: React.ReactNode }) => (
  <div role="region" aria-label="Registros seleccionados" className="fixed bottom-6 left-1/2 z-40 flex max-w-[calc(100vw-32px)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-[10px] bg-button-primary p-1.5 shadow-[0_10px_30px_rgba(15,23,42,.2)]">
    <span className="inline-flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[7px] bg-c10-surface pl-3 pr-2 text-[13px] font-semibold text-button-primary">
      {plural(cuantos, "registro seleccionado", "registros seleccionados")}
      <button type="button" title="Quitar selección" aria-label="Quitar selección" onClick={onQuitar} className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-full hover:bg-c10-blue-light"><X size={14} /></button>
    </span>
    <button type="button" onClick={onDescargar} className={`${BOTON_BARRA} bg-c10-surface text-button-primary hover:bg-c10-blue-light`}>
      <Download size={16} aria-hidden="true" />Descargar Registros
    </button>
    {children}
  </div>
);
