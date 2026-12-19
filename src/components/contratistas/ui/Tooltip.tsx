"use client";
// Tooltip de guía (spec CLAUDE.md del prototipo §3.7, look de "Registra tu asistencia"):
// tarjeta blanca radio 14 con flecha, ícono en cuadro gris, título, texto, botón opcional
// y "x". Los botones de ícono y "Seleccionar todos" siguen con el title nativo.
//
//   <Tooltip abierto={ver} onCerrar={() => setVer(false)} titulo="Registra tu asistencia"
//     texto="Marca tu entrada antes de iniciar." icono={<Clock />}>
//     <Boton>Asistencia</Boton>
//   </Tooltip>
import type { ReactElement, ReactNode } from "react";
import * as P from "@radix-ui/react-popover";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAcentoPortal } from "./acento";

export function Tooltip({
  abierto, onCerrar, titulo, texto, icono, accion, lado = "bottom", children, className,
}: {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  texto?: ReactNode;
  icono?: ReactNode;
  /** Botón de 32px dentro del tooltip. */
  accion?: { etiqueta: string; onClick: () => void };
  lado?: "top" | "bottom" | "left" | "right";
  /** El elemento al que apunta. */
  children: ReactElement;
  className?: string;
}) {
  const { ancla, acento } = useAcentoPortal(abierto);
  return (
    <P.Root open={abierto} onOpenChange={(v) => !v && onCerrar()}>
      <P.Anchor asChild>{children}</P.Anchor>
      {ancla}
      <P.Portal>
        <P.Content
          side={lado}
          sideOffset={10}
          collisionPadding={12}
          data-c10-acc={acento}
          aria-label={titulo}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={cn(
            "c10-menu-in z-[2000] flex w-[300px] max-w-[calc(100vw-24px)] gap-3 rounded-[14px] bg-c10-surface py-3.5 pl-4 pr-3.5 font-[Arial,Helvetica,sans-serif] shadow-[0_12px_32px_rgba(15,23,42,.16)] outline-none",
            className,
          )}
        >
          {icono && (
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-c10-sunken text-c10-meta [&_svg]:size-4">{icono}</span>
          )}
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-semibold text-c10-title">{titulo}</span>
            {texto && <span className="text-[13px] leading-[1.45] text-c10-meta">{texto}</span>}
            {accion && (
              <button
                type="button"
                onClick={accion.onClick}
                className="mt-1.5 h-8 w-fit rounded-lg bg-c10-acc px-3 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-c10-acc-h"
              >
                {accion.etiqueta}
              </button>
            )}
          </span>
          <button
            type="button"
            onClick={onCerrar}
            title="Cerrar"
            aria-label="Cerrar"
            className="-mr-1 -mt-1 flex size-6 shrink-0 items-center justify-center rounded-md text-c10-faint transition-colors duration-150 hover:text-c10-title"
          >
            <X className="size-4" aria-hidden />
          </button>
          {/* Flecha: cuadro de 12px rotado 45°. */}
          <P.Arrow asChild width={12} height={6}>
            <span className="block size-3 -translate-y-1.5 rotate-45 bg-c10-surface" />
          </P.Arrow>
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
