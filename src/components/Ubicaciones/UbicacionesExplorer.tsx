"use client";
// Contenido de la página /dashboard/ubicaciones (lo reusa la pestaña Ubicaciones de Mi empresa, ME-02).

import React, { useCallback, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LayoutGrid, LayoutList, Plus, Sheet } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { FacetSearch } from "@/components/common/FacetSearch";
import { Button } from "@/components/ui/button";
import { AreasUbicacionesTabs } from "@/components/common/AreasUbicacionesTabs";
import { useUbicacionesCatalog } from "@/hooks/Ubicaciones/useUbicacionesCatalog";
import { useUbicacionesFilters } from "@/hooks/Ubicaciones/useUbicacionesFilters";
import { useFacetSection } from "@/hooks/common/useFacetSection";
import { FloatingFiltersDrawer } from "@/components/Bitacoras/PhotoGrid/FloatingFiltersDrawer";
import { UbicacionesExplorerTable } from "@/components/table/ubicaciones-explorer/table";
import { UbicacionFormModal } from "@/components/Ubicaciones/UbicacionFormModal";
import { ViewMode } from "@/lib/utils";
import PaginationPases from "@/components/pages/pases/PaginationPases";

const TODAS_LAS_UBICACIONES: string[] = [];

export interface UbicacionesExplorerProps {
  /**
   * Selector Ubicaciones / Áreas. Por defecto navega entre /dashboard/ubicaciones y
   * /dashboard/areas; Contratistas (ME-02) pasa uno que cambia de vista sin salir de Mi empresa.
   */
  alternar?: React.ReactNode;
  /** Dentro de otra pantalla (Contratistas): sin el padding de página. */
  embebido?: boolean;
}

export function UbicacionesExplorer({ alternar, embebido }: UbicacionesExplorerProps = {}) {
  const router = useRouter();
  // Ruta actual: la página propia o Contratistas (conserva ?tab= al cambiar ?id= / ?action=).
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id");

  const [viewMode, setViewMode] = React.useState<ViewMode>("table");
  const [selectedUbicacionId, setSelectedUbicacionId] = React.useState<string | null>(idParam);
  const [isNuevaUbicacionOpen, setIsNuevaUbicacionOpen] = React.useState(false);

  useEffect(() => {
    setSelectedUbicacionId(idParam);
  }, [idParam]);

  // /ubicaciones?action=nueva_ubicacion (ítem "+ Nueva Ubicación" del menú)
  // abre el modal de crear, mismo patrón que notas?action=nueva_nota.
  const actionParam = searchParams.get("action");
  useEffect(() => {
    if (actionParam === "nueva_ubicacion") setIsNuevaUbicacionOpen(true);
  }, [actionParam]);

  const handleUbicacionFormOpenChange = (open: boolean) => {
    if (open) return;
    setIsNuevaUbicacionOpen(false);
    if (actionParam === "nueva_ubicacion") {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("action");
      router.replace(`${pathname}${params.toString() ? `?${params.toString()}` : ""}`);
    }
  };

  const handleUbicacionIdChange = useCallback(
    (id: string | null) => {
      setSelectedUbicacionId(id);
      const params = new URLSearchParams(searchParams.toString());
      if (id) {
        params.set("id", id);
      } else {
        params.delete("id");
      }
      // Al abrir el panel de una recién creada desde el menú, que no se quede
      // ?action=nueva_ubicacion y el modal se vuelva a abrir al recargar.
      params.delete("action");
      router.replace(`${pathname}${params.toString() ? `?${params.toString()}` : ""}`);
    },
    [router, searchParams, pathname],
  );

  const {
    externalFilters,
    onExternalFiltersChange,
    activeFiltersCount,
    isSidebarOpen,
    setIsSidebarOpen,
    filtersConfig,
  } = useUbicacionesFilters();

  // Buscador avanzado (igual que Áreas e Incidencias): chips + panel comparten
  // filtro y todo se resuelve en el back, paginado (ver useFacetSection).
  const sec = useFacetSection({
    scriptName: "location_sdk.py",
    optionSuffix: "_ubicaciones",
    panel: { externalFilters, onExternalFiltersChange, activeFiltersCount },
    status: "",
    // Catálogo completo de la cuenta, sin depender del selector de ubicaciones
    // del top-nav: así salen también las recién creadas o sin usuarios asignados.
    locations: TODAS_LAS_UBICACIONES,
  });

  const { ubicacionesCatalog, isLoading } = useUbicacionesCatalog(
    TODAS_LAS_UBICACIONES,
    [],
    sec.paging.limit,
    sec.paging.skip,
    sec.facets,
  );
  const {
    records: ubicaciones = [],
    actual_page: actualPage = 1,
    records_on_page: recordsOnPage = 0,
    total_pages: totalPages = 1,
    total_records: totalRecords = 0,
  } = ubicacionesCatalog ?? {};

  const btnClass = (mode: ViewMode) =>
    `h-full w-10 transition-all rounded-none hover:bg-slate-200/50 border-x border-slate-300/50 ${
      viewMode === mode ? "bg-blue-600 text-white hover:bg-blue-700" : "text-slate-500"
    }`;

  return (
    <div className="w-full relative">
      {viewMode === "table" && (
        <FloatingFiltersDrawer
          isOpen={isSidebarOpen}
          onOpenChange={setIsSidebarOpen}
          activeFiltersCount={sec.activeFiltersCount}
          filters={sec.filtersView}
          onFiltersChange={sec.onFiltersChange}
          filtersConfig={filtersConfig}
          hideFecha
        />
      )}
      <div className={embebido ? "w-full space-y-4" : "p-6 space-y-4 pt-3 w-full"}>
        <PageHeader
          title="Ubicaciones"
          totalRecords={totalRecords}
          isLoadingTotal={isLoading}
          search={
            <FacetSearch
              fields={sec.fields}
              facets={sec.facets}
              onChange={sec.setFacets}
              fetchCounts={sec.fetchCounts}
              placeholder="Buscar por nombre, dirección, ciudad..."
            />
          }
        >
          <Button
            onClick={() => setIsNuevaUbicacionOpen(true)}
            className="gap-2 bg-green-600 hover:bg-green-700 text-white"
          >
            <Plus size={16} />
            Nueva ubicación
          </Button>

          {alternar ?? <AreasUbicacionesTabs active="ubicaciones" />}

          <div className="flex items-center bg-slate-100/50 h-10 border border-slate-300 rounded-lg divide-x divide-slate-300 overflow-hidden shadow-sm">
            <Button variant="ghost" size="icon" className={btnClass("table")} onClick={() => setViewMode("table")}>
              <Sheet size={18} />
            </Button>
            <Button variant="ghost" size="icon" className={btnClass("photos")} onClick={() => setViewMode("photos")}>
              <LayoutGrid size={18} />
            </Button>
            <Button variant="ghost" size="icon" className={btnClass("list")} onClick={() => setViewMode("list")}>
              <LayoutList size={18} />
            </Button>
          </div>
        </PageHeader>

        <UbicacionesExplorerTable
          ubicaciones={ubicaciones}
          isLoading={isLoading}
          viewMode={viewMode}
          filtersConfig={filtersConfig}
          externalFilters={sec.filtersView}
          onExternalFiltersChange={sec.onFiltersChange}
          selectedUbicacionId={selectedUbicacionId}
          onSelectedUbicacionIdChange={handleUbicacionIdChange}
        />
        {!isLoading && (
          <PaginationPases
            actual_page={actualPage}
            records_on_page={recordsOnPage}
            total_pages={totalPages}
            total_records={totalRecords}
            limit={sec.paging.limit}
            onPageChange={sec.onPageChange}
          />
        )}
      </div>

      <UbicacionFormModal
        open={isNuevaUbicacionOpen}
        onOpenChange={handleUbicacionFormOpenChange}
        onCreated={handleUbicacionIdChange}
      />
    </div>
  );
}
