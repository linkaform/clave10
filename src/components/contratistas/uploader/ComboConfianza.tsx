"use client";
// Selector con buscador y chip de confianza de la IA ("96%" o "Manual"). Diseño:
// Inicio.dc.html, nomRows (~7190): chip de 18px a la derecha de la etiqueta (o arriba del
// campo dentro de una tabla); hasta 85% va en ámbar, arriba de eso en el acento de la sección.
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Selector } from "@/components/contratistas/ui";
import type { OpcionCombo } from "@/types/contratistas/uploader";

/** "96%", "Manual" o "" (sin chip: la IA no propuso nada). */
export function ChipConfianza({ confianza, titulo = "Confianza de la IA" }: { confianza: string; titulo?: string }) {
  if (!confianza) return null;
  const manual = confianza === "Manual";
  const baja = !manual && parseInt(confianza, 10) <= 85;
  return (
    <span
      title={manual ? "Elegido manualmente" : titulo}
      className={cn(
        "inline-flex h-[18px] shrink-0 items-center gap-[3px] rounded-full pl-1 pr-1.5 text-[10px] font-bold normal-case tracking-[.02em] tabular-nums",
        manual ? "bg-c10-sunken pl-1.5 text-c10-secondary" : baja ? "bg-amber-100 text-amber-800" : "bg-c10-acc-l text-c10-acc-h",
      )}
    >
      {!manual && <Sparkles className="size-[11px]" aria-hidden />}
      {confianza}
    </span>
  );
}

interface Props {
  etiqueta: string;
  placeholder: string;
  opciones: OpcionCombo[];
  valor: string | null;
  confianza: string;
  error?: boolean;
  /** Dentro de una tabla: sin etiqueta visible, el chip va arriba del campo. */
  enTabla?: boolean;
  onChange: (id: string) => void;
}

export function ComboConfianza({ etiqueta, placeholder, opciones, valor, confianza, error, enTabla, onChange }: Props) {
  const selector = (
    <Selector
      etiqueta={etiqueta} placeholder={placeholder} valor={valor} invalido={error} onCambio={onChange}
      opciones={opciones.map((o) => ({ valor: o.id, etiqueta: o.nombre, detalle: o.sub }))}
    />
  );
  if (enTabla) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex h-[18px] items-center">
          <ChipConfianza confianza={confianza} />
        </div>
        {selector}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="flex min-h-[18px] items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.04em] text-c10-label">
        {etiqueta}
        <span className="flex-1" />
        <ChipConfianza confianza={confianza} />
      </span>
      {selector}
    </div>
  );
}
