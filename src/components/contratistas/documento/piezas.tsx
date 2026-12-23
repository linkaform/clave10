// F0-13 · Piezas internas de las tarjetas del documento (encabezado con ícono y contador).
import type { ReactNode } from "react";
import { FolderCheck, Hourglass } from "lucide-react";
import { cn } from "@/lib/utils";

/** Tarjeta blanca del cuerpo del panel del documento. */
export function TarjetaDocumento({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("flex flex-col gap-4 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)]", className)}>
      {children}
    </section>
  );
}

/** Ícono + título + lo que vaya a la derecha (contador, botón). */
export function EncabezadoTarjeta({ icono, titulo, children }: { icono: ReactNode; titulo: string; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="flex size-4 shrink-0 text-c10-acc [&_svg]:size-4" aria-hidden>{icono}</span>
      <h3 className="m-0 text-sm font-semibold text-c10-title">{titulo}</h3>
      {children}
    </div>
  );
}

export function Contador({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-[22px] items-center rounded-full bg-c10-acc-l px-[9px] text-[11px] font-semibold tabular-nums text-c10-acc-h">
      {children}
    </span>
  );
}

/**
 * Panel de pendientes sin nada que subir. "Expediente completo" solo si de verdad no falta
 * nada; si el % no llega a 100, dice qué lo detiene.
 */
export function SinPendientes({ pct, titulo, faltan }: { pct: number | null | undefined; titulo: string; faltan: string[] }) {
  // El % llega redondeado: con algo pendiente, 99.6 también se ve como 100.
  const completo = pct === 100 && !faltan.length;
  return (
    <div className="flex flex-col items-center gap-2 py-4 text-center">
      <span
        className={cn("flex size-10 items-center justify-center rounded-full [&_svg]:size-5", completo ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700")}
        aria-hidden
      >
        {completo ? <FolderCheck /> : <Hourglass />}
      </span>
      <span className="text-sm font-semibold text-c10-title">{completo ? "Expediente completo" : titulo}</span>
      <span className="text-xs leading-normal text-c10-meta [text-wrap:pretty]">
        {completo
          ? "Si vence un documento o se asigna un empleado nuevo, los pendientes aparecerán aquí otra vez."
          : pct == null
            ? "Todavía no hay requerimientos que apliquen."
            : faltan.length
              ? `Para llegar al 100% falta: ${faltan.join(", ")}.`
              : "El cumplimiento todavía no llega al 100%. Revisa el detalle en Cumplimiento."}
      </span>
    </div>
  );
}
