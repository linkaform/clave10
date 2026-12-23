"use client";

// Piezas visuales del kiosco facial (diseño "Anuncios del kiosco facial Clave 10").
import React from "react";
import { AlertTriangle, VolumeX, X } from "lucide-react";
import { cn } from "@/lib/utils";

export const TARJETA =
  "rounded-[20px] border border-c10-line-card bg-c10-surface shadow-[0_1px_2px_rgba(15,23,42,.04),0_6px_20px_rgba(15,23,42,.04)]";
export const BTN = "h-10 rounded-lg px-[18px] text-sm font-semibold";
export const BTN_PRIMARIO = `${BTN} bg-button-primary text-white hover:bg-button-primary-hover`;
export const BTN_CANCELAR = `${BTN} bg-c10-sunken font-medium text-c10-label hover:bg-c10-line`;
export const BTN_PELIGRO = `${BTN} bg-red-600 text-white hover:bg-red-700`;

/** 8:02 a.m. */
export const horaCorta = (d: Date) => d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit", hour12: true });

export type ChipTono = "verde" | "azul" | "ambar" | "gris" | "rojo";
const CHIP: Record<ChipTono, [string, string]> = {
  verde: ["bg-green-100 text-green-700", "bg-green-600"],
  azul: ["bg-c10-blue-light text-blue-600", "bg-button-primary"],
  ambar: ["bg-amber-100 text-amber-700", "bg-amber-500"],
  gris: ["bg-c10-sunken text-c10-secondary", "bg-c10-faint"],
  rojo: ["bg-red-100 text-red-700", "bg-red-600"],
};

export function Chip({ tono, punto = true, children }: { tono: ChipTono; punto?: boolean; children: React.ReactNode }) {
  const [caja, bolita] = CHIP[tono];
  return (
    <span className={`inline-flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-[9px] text-[11px] font-semibold ${caja}`}>
      {punto && <span className={`h-1.5 w-1.5 rounded-full ${bolita}`} />}
      {children}
    </span>
  );
}

/** Indicación de arriba mientras se ve la cámara. */
export function Encabezado({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[110px] shrink-0 flex-col items-center justify-center gap-2 border-b border-c10-line-card bg-c10-surface px-6 py-4 text-center md:min-h-[150px]"
    >
      <h1 className="text-3xl font-semibold leading-tight text-[var(--c10-navy)] md:text-5xl">{titulo}</h1>
      <div className="text-lg text-c10-secondary md:text-[26px] md:leading-tight">{detalle}</div>
    </div>
  );
}

/** Barra de abajo: caseta, aviso de sonido, hora y salir. */
export function Pie({ caseta, hora, sinSonido, onSalir }: { caseta: string; hora: string; sinSonido: boolean; onSalir: () => void }) {
  return (
    <div className="relative flex h-14 shrink-0 items-center justify-between gap-3 border-t border-c10-line-card bg-c10-surface px-4 text-base text-c10-secondary md:px-8 md:text-lg">
      <span className="min-w-0 flex-1 truncate">{caseta}</span>
      {sinSonido && (
        <span className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full bg-amber-100 px-4 py-1.5 text-sm font-bold text-amber-700 md:px-5 md:text-lg">
          <VolumeX className="h-5 w-5" />
          <span className="hidden sm:inline">Toca la pantalla para activar el sonido</span>
          <span className="sm:hidden">Activar sonido</span>
        </span>
      )}
      <span className="flex flex-1 items-center justify-end gap-3">
        <span className="whitespace-nowrap font-bold tabular-nums text-[var(--c10-navy)]">{hora}</span>
        {/* Salir: discreto para que no lo toquen por accidente */}
        <button
          type="button"
          onClick={onSalir}
          aria-label="Salir del kiosco"
          className="rounded-full p-1.5 text-c10-faint hover:bg-c10-sunken hover:text-c10-secondary"
        >
          <X className="h-5 w-5" />
        </button>
      </span>
    </div>
  );
}

/** Franja roja sobre la cámara (cámara o servicio con falla). */
export function BarraError({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="absolute inset-x-4 bottom-4 z-10 flex items-center gap-4 rounded-xl bg-red-600 px-5 py-4 text-lg font-bold text-white md:inset-x-6 md:bottom-6 md:px-7 md:text-2xl"
    >
      <AlertTriangle className="h-8 w-8 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Cuatro esquinas del marco; llena a su contenedor. `color` es una clase border-*. */
export function Esquinas({ color, className }: { color: string; className?: string }) {
  // El halo blanco es para que el marco se note sobre un video oscuro.
  const base = cn("absolute h-16 max-h-[30%] w-16 max-w-[30%] drop-shadow-[0_0_1px_rgba(255,255,255,.9)]", color);
  return (
    <div className={cn("pointer-events-none absolute inset-0", className)}>
      <span className={`${base} left-0 top-0 rounded-tl-2xl border-l-[6px] border-t-[6px]`} />
      <span className={`${base} right-0 top-0 rounded-tr-2xl border-r-[6px] border-t-[6px]`} />
      <span className={`${base} bottom-0 left-0 rounded-bl-2xl border-b-[6px] border-l-[6px]`} />
      <span className={`${base} bottom-0 right-0 rounded-br-2xl border-b-[6px] border-r-[6px]`} />
    </div>
  );
}
