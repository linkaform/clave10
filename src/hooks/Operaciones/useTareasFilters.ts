"use client";

import { useCallback, useMemo, useState } from "react";
import { SearchFieldConfig } from "@/components/common/FacetSearch";
import { FilterConfig } from "@/types/bitacoras";

// Etiquetas fijas de estatus, prioridad y tipo (las mismas opciones del form Tareas).
export const TAREA_STATUS_LABELS: Record<string, string> = {
  asignada: "Asignada",
  en_progreso: "En progreso",
  en_espera: "En espera",
  completada: "Completada",
  descartada: "Descartada",
};

export const TAREA_PRIORITY_LABELS: Record<string, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica",
};

export const TAREA_TYPE_LABELS: Record<string, string> = {
  tarea: "Tarea",
  correctiva: "Correctiva",
  preventiva: "Preventiva",
  // Solicitudes de apoyo (spec 013): cada cuenta habilita las que usa en Configuración de Tareas.
  investigacion: "Investigación",
  otro: "Otro",
  analisis_zona: "Análisis de zona",
  analisis_carretero: "Análisis carretero",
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

// Campos con muchas opciones (los empleados, las áreas en uso, que en una cuenta con
// muchas ubicaciones son decenas, y los 32 estados de las solicitudes): van en select
// desplegable con buscador y selección múltiple (como en Scripts) en vez de la lista de
// botones. Tipo, ubicación, especialidad y los demás tienen pocas opciones y se quedan
// como botones.
const MULTISELECT_KEYS = new Set(["responsible", "area", "state"]);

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
