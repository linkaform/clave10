import React from "react";
import { ChevronLeft, PieChart } from "lucide-react";

// Pestaña vertical para volver a abrir el panel de resumen: ícono, título en vertical y flecha.
// Toda la pestaña abre el panel; al pasar el mouse la flecha se pinta azul.
// gris: la flecha va en un círculo gris sin contorno, como los demás botones de ícono.
export const RailResumen = ({ titulo, onOpen, className = "", gris = false }: { titulo: string; onOpen: () => void; className?: string; gris?: boolean }) => (
  <button
    type="button"
    title={`Ver ${titulo.toLowerCase()}`}
    aria-label={`Ver ${titulo.toLowerCase()}`}
    onClick={onOpen}
    className={`group sticky top-[84px] flex w-9 flex-none flex-col items-center gap-2.5 rounded-[10px] border border-c10-line bg-c10-surface py-2.5 shadow-sm print:hidden ${className}`}
  >
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-c10-blue-light text-button-primary"><PieChart size={14} /></span>
    <span className="whitespace-nowrap text-[10px] font-bold uppercase tracking-[.08em] text-c10-meta [writing-mode:vertical-rl]">{titulo}</span>
    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full border text-c10-secondary transition-colors group-hover:border-transparent group-hover:bg-c10-blue-light group-hover:text-button-primary ${gris ? "border-transparent bg-c10-sunken" : "border-c10-line bg-c10-surface"}`}>
      <ChevronLeft size={14} strokeWidth={2.4} />
    </span>
  </button>
);
