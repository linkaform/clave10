"use client";
// F0-05 · Campos de formulario. Spec: contratistas_ui_spec.md §3.3, §3.4 y §3.9.
// <Campo> pone la etiqueta (con * si es obligatorio) y el error debajo; el control
// de adentro toma solo el id y el estado de error, sin pasárselos a mano:
//
//   <Campo etiqueta="Nombre" obligatorio error={err.nombre}>
//     <Entrada value={nombre} onChange={...} placeholder="Nombre del contrato" />
//   </Campo>
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Check, Info, Minus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { CONTROL, CampoCtx, borde, useCampo } from "./control";

// El dropdown vive en Selectores.tsx; se reexporta aquí por los imports directos de "../Campo".
export { Selector, SelectorMultiple, type Opcion } from "./Selectores";


/** Etiqueta de campo: uppercase 11px, semibold. */
export function Etiqueta({ children, obligatorio, htmlFor }: { children: ReactNode; obligatorio?: boolean; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="text-[11px] font-semibold uppercase tracking-[.04em] text-c10-label">
      {children}
      {obligatorio && <span className="text-red-600"> *</span>}
    </label>
  );
}

export function Campo({
  etiqueta, obligatorio, error, ayuda, extra, className, children,
}: {
  etiqueta?: ReactNode;
  obligatorio?: boolean;
  /** Mensaje bajo el campo ("Selecciona el tipo"). Si viene, el control se pinta en rojo. */
  error?: string | false | null;
  /** Texto de ayuda gris bajo el campo (cuando no hay error). */
  ayuda?: ReactNode;
  /** Algo a la derecha de la etiqueta, p. ej. un chip "3 seleccionados". */
  extra?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      {(etiqueta || extra) && (
        <div className="flex items-center justify-between gap-2">
          {etiqueta && <Etiqueta htmlFor={id} obligatorio={obligatorio}>{etiqueta}</Etiqueta>}
          {extra}
        </div>
      )}
      <CampoCtx.Provider value={{ id, errorId: error ? errorId : undefined, invalido: !!error }}>{children}</CampoCtx.Provider>
      {error ? (
        <span id={errorId} data-campo-error className="text-xs text-red-600">{error}</span>
      ) : (
        ayuda && <span className="text-xs text-c10-faint">{ayuda}</span>
      )}
    </div>
  );
}


type EntradaProps = InputHTMLAttributes<HTMLInputElement> & { invalido?: boolean };

/** Input de 40px. */
export const Entrada = forwardRef<HTMLInputElement, EntradaProps>(function Entrada({ invalido, id, className, ...props }, ref) {
  const { inv, ...a } = useCampo(id, invalido);
  return <input ref={ref} {...a} className={cn(CONTROL, "h-10 rounded-lg px-3", borde(inv), className)} {...props} />;
});

type AreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { invalido?: boolean };

/** Textarea con radio 12 y alto mínimo de 3 renglones. */
export const AreaTexto = forwardRef<HTMLTextAreaElement, AreaProps>(function AreaTexto({ invalido, id, className, rows = 3, ...props }, ref) {
  const { inv, ...a } = useCampo(id, invalido);
  return (
    <textarea
      ref={ref}
      rows={rows}
      {...a}
      className={cn(CONTROL, "min-h-[84px] resize-y rounded-xl px-3 py-2.5 leading-[1.45]", borde(inv), className)}
      {...props}
    />
  );
});

/** Buscador: ícono a la izquierda, 40px. */
export const Buscador = forwardRef<HTMLInputElement, EntradaProps>(function Buscador({ className, placeholder = "Buscar", ...props }, ref) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-c10-faint" aria-hidden />
      <Entrada ref={ref} type="search" placeholder={placeholder} aria-label={placeholder} className="pl-9" {...props} />
    </div>
  );
});

/** Checkbox de 20px. `mixto` = algunos marcados (encabezado "Seleccionar todos"). */
export function Casilla({
  marcada, mixto, onCambio, titulo, deshabilitada, className,
}: {
  marcada: boolean;
  mixto?: boolean;
  onCambio: (marcada: boolean) => void;
  /** title y aria-label: "Seleccionar todos", "Seleccionar D-123". */
  titulo: string;
  deshabilitada?: boolean;
  className?: string;
}) {
  const on = marcada || mixto;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixto ? "mixed" : marcada}
      title={titulo}
      aria-label={titulo}
      disabled={deshabilitada}
      onClick={(e) => {
        e.stopPropagation(); // dentro de una card o fila no abre el detalle
        onCambio(!marcada);
      }}
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] border-[1.5px] text-white outline-none transition-colors duration-150",
        "focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--c10-acc)_20%,transparent)] disabled:cursor-not-allowed disabled:opacity-40",
        on ? "border-c10-acc bg-c10-acc" : "border-c10-line-strong bg-c10-surface",
        className,
      )}
    >
      {mixto ? <Minus className="size-[13px]" strokeWidth={3} /> : marcada ? <Check className="size-[13px]" strokeWidth={3} /> : null}
    </button>
  );
}

/**
 * Label de consejo azul: mide lo que ocupa su texto, no todo el ancho. Siempre azul
 * informativo, nunca el color de la sección: en naranja se leería como advertencia.
 */
export function Consejo({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex w-fit max-w-full items-start gap-2 rounded-lg bg-c10-blue-subtle px-3 py-2.5 text-[13px] leading-[1.45] text-blue-700 shadow-[inset_0_0_0_1px_var(--c10-blue-border)]",
        className,
      )}
    >
      <Info className="mt-px size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </div>
  );
}
