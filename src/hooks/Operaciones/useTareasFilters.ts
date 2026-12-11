"use client";

import { useCallback, useMemo, useState } from "react";
import { SearchFieldConfig } from "@/components/common/FacetSearch";
import { FilterConfig } from "@/types/bitacoras";

// Etiquetas fijas de estatus y prioridad (las mismas opciones del form Tareas).
export const TAREA_STATUS_LABELS: Record<string, string> = {
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  completada: "Completada",
  cancelada: "Cancelada",
};

export const TAREA_PRIORITY_LABELS: Record<string, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica",
};

// Estado del panel lateral de filtros (FloatingFiltersDrawer), mismo patrón que
// useAreasFilters. Los filtros del panel y los chips del buscador viven juntos
// como facets en useFacetSection (scriptName tareas_sdk.py, con
// get_search_fields / get_search_counts); aquí solo queda la fecha del panel,
// que el backend aplica sobre la Fecha compromiso.
export type TareasExternalFilters = {
  dynamic: Record<string, any>;
  dateFilter?: string;
  date1?: Date | "";
  date2?: Date | "";
};

export function useTareasFilters() {
  const [dateFilter, setDateFilter] = useState<string>("");
  const [date1, setDate1] = useState<Date | "">("");
  const [date2, setDate2] = useState<Date | "">("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const externalFilters: TareasExternalFilters = useMemo(
    () => ({ dynamic: {}, dateFilter, date1, date2 }),
    [dateFilter, date1, date2],
  );

  const onExternalFiltersChange = useCallback((f: TareasExternalFilters) => {
    if (f?.dateFilter !== undefined) setDateFilter(f.dateFilter);
    if (f?.date1 !== undefined) setDate1(f.date1);
    if (f?.date2 !== undefined) setDate2(f.date2);
  }, []);

  const activeFiltersCount = dateFilter && dateFilter !== "all_records" ? 1 : 0;

  return {
    externalFilters,
    onExternalFiltersChange,
    activeFiltersCount,
    isSidebarOpen,
    setIsSidebarOpen,
  };
}

// Campos con muchas opciones: van en select desplegable con buscador y
// selección múltiple (como en Scripts) en vez de lista de checkboxes.
const MULTISELECT_KEYS = new Set(["responsible"]);

/** Campos enum del buscador como configuración del panel lateral (selección múltiple). */
export const panelConfigFromFields = (fields: SearchFieldConfig[]): FilterConfig[] =>
  fields
    .filter((f) => f.type === "enum" && (f.options?.length ?? 0) > 0)
    .map((f) => ({
      key: f.key,
      label: f.label,
      type: MULTISELECT_KEYS.has(f.key) ? ("multiselect" as const) : ("multiple" as const),
      options: (f.options ?? []).map((o) => ({ value: o.value, label: o.label })),
    }));
