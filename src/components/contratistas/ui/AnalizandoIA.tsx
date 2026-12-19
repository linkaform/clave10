"use client";
// "Analizando con IA". Diseño: Inicio.dc.html ~2612 (y 2849, 3983, 4226, 4470, 4906,
// 5107): borde con degradado que corre (c10-ai-borde, 1.6s), chispa que late, texto con
// brillo y pasos que se van marcando con check escalonado (0 / 600 / 1200 ms, check
// 350 ms después de cada paso).
//
//   <AnalizandoIA pasos={["Identificando tipo de documento", "Extrayendo folio y vigencia", "Validando titular"]} />
//
// Con `actual` los pasos los marca el proceso real en lugar del tiempo.
import { Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const PASO_MS = 600;
const CHECK_MS = 350;

export function AnalizandoIA({
  pasos, actual, titulo = "Analizando con IA", className,
}: {
  pasos: string[];
  /** Índice del paso en curso: los anteriores van con check, los siguientes apagados. */
  actual?: number;
  titulo?: string;
  className?: string;
}) {
  const porTiempo = actual == null;
  return (
    <div role="status" aria-live="polite" className={cn("c10-ai-borde flex flex-col gap-2.5 rounded-[10px] p-3", className)}>
      <span className="flex items-center gap-2">
        {/* eslint-disable-next-line no-restricted-syntax -- violeta de la marca de IA, igual en ambos temas */}
        <Sparkles className="c10-ai-chispa size-4 shrink-0 text-[#7C3AED]" aria-hidden />
        <span className="c10-ai-texto text-[13px] font-semibold">{titulo}</span>
      </span>
      <ol className="flex flex-col gap-1.5 pl-0.5">
        {pasos.map((p, i) => {
          const hecho = porTiempo || i < (actual ?? 0);
          const pendiente = !porTiempo && i > (actual ?? 0);
          return (
            <li
              key={p}
              className={cn("flex items-center gap-2 text-xs text-c10-label", porTiempo ? "c10-ai-paso" : pendiente && "opacity-35")}
              style={porTiempo ? { animationDelay: `${i * PASO_MS}ms` } : undefined}
            >
              <span className="relative flex size-4 shrink-0 items-center justify-center rounded-full bg-c10-line">
                {hecho && (
                  <span
                    className="c10-ai-check absolute inset-0 flex items-center justify-center rounded-full bg-c10-acc text-white"
                    style={porTiempo ? { animationDelay: `${i * PASO_MS + CHECK_MS}ms` } : undefined}
                  >
                    <Check className="size-2.5" strokeWidth={3} aria-hidden />
                  </span>
                )}
                {!porTiempo && i === actual && <span className="size-2 animate-pulse rounded-full bg-c10-acc" aria-hidden />}
              </span>
              {p}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Anillo de carga de 72px con el borde superior del acento (modal "Analizando…"). */
export function AnilloCarga({ className, tamano = 72 }: { className?: string; tamano?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: tamano, height: tamano }}
      className={cn("inline-block shrink-0 animate-spin rounded-full border-4 border-c10-acc-l border-t-c10-acc [animation-duration:900ms]", className)}
    />
  );
}
