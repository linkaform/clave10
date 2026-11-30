// Piezas de lectura de los datos de una empresa: bloque con ícono, campo etiquetado,
// valor con copiar y marcadores de vacío / cargando. Las usan los Generales del
// contrato (ME-10) y los de una empresa (R-05; ME-01 cuando se construya).
import type { ReactNode } from "react";
import { BotonCopiar } from "@/components/contratistas/ui";
import { cn } from "@/lib/utils";

export function Bloque({
  icono, titulo, extra, children, className,
}: { icono: ReactNode; titulo: string; extra?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3.5 rounded-xl p-4 shadow-[0_0_0_1px_var(--c10-line)]", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-c10-acc-l text-c10-acc [&_svg]:size-4" aria-hidden>
          {icono}
        </span>
        <h3 className="m-0 truncate text-sm font-semibold text-c10-title">{titulo}</h3>
        {extra}
      </div>
      {children}
    </div>
  );
}

export function CampoDato({
  nombre, children, completo, className,
}: { nombre: string; children: ReactNode; completo?: boolean; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", completo && "col-span-full", className)}>
      <span className="text-[11px] font-semibold uppercase tracking-[.04em] text-c10-meta">{nombre}</span>
      <div className="min-w-0 text-sm text-c10-title [text-wrap:pretty]">{children}</div>
    </div>
  );
}

export const Vacio = () => <span className="text-c10-faint">---</span>;

export const Cargando = () => <span className="inline-block h-4 w-24 animate-pulse rounded bg-c10-skeleton align-middle" />;

export function ConCopiar({ valor, etiqueta }: { valor?: string | null; etiqueta: string }) {
  if (!valor) return <Vacio />;
  return (
    <span className="flex items-center gap-1 tabular-nums">
      {valor}
      <BotonCopiar valor={valor} etiqueta={etiqueta} />
    </span>
  );
}
