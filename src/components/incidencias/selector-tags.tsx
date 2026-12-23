"use client";

import { Check } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getTagsIncidencias } from "@/lib/incidencias";
import { cn } from "@/lib/utils";

// Tags de la incidencia (2612-1908): se eligen de la lista que configuró la
// cuenta. Sin lista no se pinta nada y los tags guardados se conservan.
export function SelectorTags({
  enabled,
  value,
  onChange,
  className,
}: {
  enabled: boolean;
  value: string[];
  onChange: (tags: string[]) => void;
  className?: string;
}) {
  const { data: configurados = [], isError } = useQuery({
    queryKey: ["tagsIncidencias"],
    queryFn: getTagsIncidencias,
    enabled,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  if (isError && configurados.length === 0) {
    return (
      <p className={cn("text-sm text-gray-500", className)}>
        No se pudieron cargar los tags. Cierra y vuelve a abrir para reintentar.
      </p>
    );
  }
  if (configurados.length === 0) return null;

  // Los guardados que ya no están en la lista se muestran para poder quitarlos.
  const opciones = [...configurados, ...value.filter((t) => !configurados.includes(t))];

  return (
    <div className={className}>
      <p className="text-[11px] font-bold uppercase tracking-wide text-gray-600">Tags</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {opciones.map((tag) => {
          const activo = value.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={activo}
              onClick={() => onChange(activo ? value.filter((t) => t !== tag) : [...value, tag])}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors",
                activo
                  ? "border-blue-500 bg-blue-50 font-medium text-blue-700"
                  : "border-gray-200 text-gray-700 hover:bg-gray-50",
              )}>
              {activo && <Check className="h-3.5 w-3.5" />}
              {tag}
            </button>
          );
        })}
      </div>
    </div>
  );
}
