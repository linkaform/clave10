"use client";

import React from "react";
import { Plus, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/PageHeader";
import { FacetSearch } from "@/components/common/FacetSearch";
import { TareasTable } from "@/components/Operaciones/TareasTable";
import { TareaPanel } from "@/components/Operaciones/TareaPanel";
import { TareaFormModal } from "@/components/Operaciones/TareaFormModal";
import { useTareaOptions, useTareas } from "@/hooks/Operaciones/useTareas";
import {
  panelConfigFromFields,
  useTareasFilters,
} from "@/hooks/Operaciones/useTareasFilters";
import { useFacetSection } from "@/hooks/common/useFacetSection";
import { useTareasMenuParams } from "@/hooks/Operaciones/useTareasMenu";
import { FloatingFiltersDrawer } from "@/components/Bitacoras/PhotoGrid/FloatingFiltersDrawer";
import { FiltersPanel } from "@/components/Bitacoras/PhotoGrid/PhotoGridFiltersPanel";
import { TareaFiltersState } from "@/lib/tareas-sdk";
import { useSelectedLocationsStore } from "@/store/useSelectedLocationsStore";

// Operaciones > Tareas (specs operaciones-001 y 002). Se ven las tareas que el
// usuario creó, de las que es responsable y, si supervisa, las de sus
// ubicaciones: el filtro lo aplica el backend. La lista y los conteos del
// buscador respetan las ubicaciones elegidas en el header.
export default function TareasPage() {
  // Precarga las opciones (responsables, ubicaciones, especialidades) que usan el modal y el panel.
  useTareaOptions();
  const { selectedLocations } = useSelectedLocationsStore();
  const {
    externalFilters,
    onExternalFiltersChange,
    activeFiltersCount,
    isSidebarOpen,
    setIsSidebarOpen,
  } = useTareasFilters();
  // Buscador avanzado (igual que Incidencias y Áreas): chips + panel lateral
  // comparten facets y todo se resuelve en el back (tareas_sdk.py).
  const sec = useFacetSection({
    scriptName: "tareas_sdk.py",
    panel: { externalFilters, onExternalFiltersChange, activeFiltersCount },
    status: "",
    locations: selectedLocations,
  });
  const filtersConfig = React.useMemo(() => panelConfigFromFields(sec.fields), [sec.fields]);
  const queryFilters: TareaFiltersState = React.useMemo(
    () => ({
      facets: sec.facets,
      dateFrom: sec.dateFrom,
      dateTo: sec.dateTo,
      filterDate: sec.filterDate,
      locations: selectedLocations,
    }),
    [sec.facets, sec.dateFrom, sec.dateTo, sec.filterDate, selectedLocations],
  );
  // Paginación en el servidor, de 20 en 20.
  const [pagination, setPagination] = React.useState({
    pageIndex: 0,
    pageSize: 20,
  });
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editId, setEditId] = React.useState<string | null>(null);
  // Los elementos de menú "+ Nueva Tarea", "Abiertas" y "Cerradas" llegan por la URL.
  const openCreate = React.useCallback(() => setCreateOpen(true), []);
  const { clearAction } = useTareasMenuParams({
    createAction: "nueva_tarea",
    openCreate,
    setFacets: sec.setFacets,
  });
  // Nuevo diseño: en lg+ los filtros van acoplados a la izquierda de la tabla
  // (se colapsan con "<"); debajo de lg sigue el drawer flotante.
  const [isDockOpen, setIsDockOpen] = React.useState(true);

  const { tareas, isLoading, refetch } = useTareas(
    queryFilters,
    pagination.pageIndex + 1,
    pagination.pageSize,
  );
  const selectedRow = tareas.rows.find((r) => r.id === selectedId) ?? null;

  // Cambiar los filtros regresa a la página 1.
  React.useEffect(() => {
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }, [queryFilters]);

  const onSelect = React.useCallback((id: string) => setSelectedId(id), []);
  const onEdit = React.useCallback((id: string) => setEditId(id), []);

  return (
    <div className="w-full relative">
      <FloatingFiltersDrawer
        isOpen={isSidebarOpen}
        onOpenChange={setIsSidebarOpen}
        activeFiltersCount={sec.activeFiltersCount}
        filters={sec.filtersView}
        onFiltersChange={sec.onFiltersChange}
        filtersConfig={filtersConfig}
        onlyBelowLg
      />
      <div className="p-6 space-y-4 pt-3 w-full">
        <PageHeader
          viewKey="tareas"
          title="Tareas"
          totalRecords={tareas.total}
          isLoadingTotal={isLoading}
          onRefresh={() => refetch()}
          isRefreshing={isLoading}
          search={
            <FacetSearch
              fields={sec.fields}
              facets={sec.facets}
              onChange={sec.setFacets}
              fetchCounts={sec.fetchCounts}
              placeholder="Buscar por folio, título, responsable, tipo, ubicación, especialidad..."
            />
          }
        >
          {!isDockOpen && (
            <Button
              variant="outline"
              className="hidden lg:inline-flex gap-2 relative"
              onClick={() => setIsDockOpen(true)}
            >
              <SlidersHorizontal size={16} />
              Filtros
              {sec.activeFiltersCount > 0 && (
                <span className="flex h-5 min-w-5 px-1 items-center justify-center rounded-full bg-[#2A7EFF] text-[10px] font-bold text-white">
                  {sec.activeFiltersCount}
                </span>
              )}
            </Button>
          )}
          <Button
            className="bg-green-600 hover:bg-green-700 text-white gap-2"
            onClick={() => setCreateOpen(true)}
          >
            <Plus size={16} />
            Nueva tarea
          </Button>
        </PageHeader>

        <div className="flex gap-4 items-start">
          {isDockOpen && (
            <aside className="w-72 shrink-0 hidden lg:block rounded-xl border border-slate-200 bg-white p-5 shadow-sm sticky top-[140px] max-h-[calc(100vh-160px)] overflow-y-auto custom-scrollbar">
              <FiltersPanel
                filters={sec.filtersView}
                onFiltersChange={sec.onFiltersChange}
                filtersConfig={filtersConfig}
                onCollapse={() => setIsDockOpen(false)}
              />
            </aside>
          )}
          <div className="flex-1 min-w-0">
            <TareasTable
              rows={tareas.rows}
              isLoading={isLoading}
              total={tareas.total}
              pagination={pagination}
              setPagination={setPagination}
              selectedId={selectedId}
              onSelect={onSelect}
              onEdit={onEdit}
            />
          </div>
        </div>
      </div>

      <TareaFormModal
        open={createOpen || !!editId}
        tareaId={editId}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditId(null);
            clearAction();
          }
        }}
      />
      <TareaPanel
        row={selectedRow}
        onOpenChange={(open) => !open && setSelectedId(null)}
        onEdit={onEdit}
      />
    </div>
  );
}
