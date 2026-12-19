"use client";
// Progreso de una subida con IA: anillo con el % mientras sube, "Analizando con IA" con sus
// pasos mientras lee y check al terminar. Diseño: Inicio.dc.html, nomLoad (~4985) y cmLoad
// (~5025): tarjeta de 380px centrada, sin cabecera, con el archivo en un chip y Cancelar.
// Lo usan el uploader individual, la carga masiva y el acuse.
import type { ReactNode } from "react";
import * as D from "@radix-ui/react-dialog";
import { Check, FileText, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnalizandoIA, Boton } from "@/components/contratistas/ui";
import { useAcentoPortal } from "@/components/contratistas/ui/acento";

/**
 * Anillo de progreso con el porcentaje en medio (conic-gradient del acento sobre la línea).
 * Chico (24px, rqEEjLoad ~3982) va sin texto; `centro` es el color del hueco.
 */
export function AnilloProgreso({
  pct, tamano = 72, grosor = 6, conTexto = tamano >= 48, centro = "bg-c10-surface", className,
}: {
  pct: number;
  tamano?: number;
  grosor?: number;
  conTexto?: boolean;
  centro?: string;
  className?: string;
}) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <span
      role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label="Progreso de la subida"
      className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full", className)}
      style={{ width: tamano, height: tamano, background: `conic-gradient(var(--c10-acc) ${p}%, var(--c10-line) 0)` }}
    >
      <span className={cn("absolute rounded-full", centro)} style={{ inset: grosor }} aria-hidden />
      {conTexto && <span className="relative text-base font-semibold tabular-nums text-c10-title">{p}%</span>}
    </span>
  );
}

export type FaseProgreso = "subiendo" | "analizando" | "listo" | "falla";

/** Modal de progreso: no se cierra con Esc ni con clic fuera; solo con Cancelar. */
export function ModalProgreso({
  abierto, fase, pct = 0, titulo, subtitulo, pasos, archivo, onCancelar, acciones,
}: {
  abierto: boolean;
  fase: FaseProgreso;
  pct?: number;
  titulo: string;
  subtitulo?: ReactNode;
  /** Pasos de "Analizando con IA". */
  pasos: string[];
  /** Nombre del archivo o "N documentos". */
  archivo?: string;
  /** Mientras sube o analiza. */
  onCancelar?: () => void;
  /** Botones al fallar (Reintentar / Capturar Manualmente). */
  acciones?: ReactNode;
}) {
  const { ancla, acento } = useAcentoPortal(abierto);
  const ocupado = fase === "subiendo" || fase === "analizando";
  return (
    <D.Root open={abierto}>
      {ancla}
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[100] bg-slate-900/45 duration-200 data-[state=open]:animate-in data-[state=open]:fade-in" />
        <div data-c10-acc={acento} className="pointer-events-none fixed inset-0 z-[101] flex items-center justify-center p-6 font-[Arial,Helvetica,sans-serif]">
          <D.Content
            aria-describedby={undefined}
            onEscapeKeyDown={(e) => e.preventDefault()}
            onInteractOutside={(e) => e.preventDefault()}
            className="c10-msg pointer-events-auto flex w-full max-w-[380px] flex-col items-center gap-4 rounded-2xl bg-c10-surface px-7 pb-6 pt-8 text-center shadow-[0_20px_40px_rgba(15,23,42,.25)] outline-none"
          >
            {fase === "analizando" ? (
              <>
                <D.Title className="sr-only">{titulo}</D.Title>
                <AnalizandoIA pasos={pasos} titulo={titulo} className="self-stretch text-left" />
                {subtitulo && <span className="-mt-1 text-[13px] leading-[1.45] text-c10-meta [text-wrap:pretty]">{subtitulo}</span>}
              </>
            ) : (
              <>
                {fase === "subiendo" && <AnilloProgreso pct={pct} />}
                {fase === "listo" && (
                  <span className="c10-ai-check flex size-[72px] items-center justify-center rounded-full bg-c10-acc text-white" aria-hidden>
                    <Check className="size-8" />
                  </span>
                )}
                {fase === "falla" && (
                  <span className="flex size-[72px] items-center justify-center rounded-full bg-c10-red-subtle text-red-600" aria-hidden>
                    <X className="size-8" />
                  </span>
                )}
                <div className="flex w-full min-w-0 flex-col gap-1">
                  <D.Title className="m-0 text-lg font-semibold text-c10-title">{titulo}</D.Title>
                  {subtitulo && <span className="text-[13px] leading-[1.45] text-c10-meta [text-wrap:pretty]">{subtitulo}</span>}
                </div>
              </>
            )}
            {archivo && (
              <span className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-c10-sunken px-3 text-xs font-medium text-c10-secondary" title={archivo}>
                <FileText className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate tabular-nums">{archivo}</span>
              </span>
            )}
            {ocupado && onCancelar && (
              <Boton variante="cancelar" className="mt-1 w-full" onClick={onCancelar}>
                Cancelar
              </Boton>
            )}
            {fase === "falla" && acciones && <div className="flex w-full gap-2">{acciones}</div>}
          </D.Content>
        </div>
      </D.Portal>
    </D.Root>
  );
}
