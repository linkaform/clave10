"use client";
// Contenido de la página /dashboard/areas (lo reusa la pestaña Ubicaciones de Mi empresa, ME-02).

import React, { useCallback, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LayoutGrid, LayoutList, Plus, QrCode, Sheet } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { FacetSearch } from "@/components/common/FacetSearch";
import { Button } from "@/components/ui/button";
import { AreasUbicacionesTabs } from "@/components/common/AreasUbicacionesTabs";
import { FloatingFiltersDrawer } from "@/components/Bitacoras/PhotoGrid/FloatingFiltersDrawer";
import { useSelectedLocationsStore } from "@/store/useSelectedLocationsStore";
import { useLocationOptions } from "@/hooks/useLocationOptions";
import { useAreasCatalog } from "@/hooks/Areas/useAreasCatalog";
import { useAreasFilters } from "@/hooks/Areas/useAreasFilters";
import { useFacetSection } from "@/hooks/common/useFacetSection";
import { AreasExplorerTable } from "@/components/table/areas-explorer/table";
import { ViewMode } from "@/lib/utils";
import PaginationPases from "@/components/pages/pases/PaginationPases";
import { NuevaAreaModal } from "@/components/Areas/NuevaAreaModal";
import { ImprimirPlantillaQrModal } from "@/components/Areas/ImprimirPlantillaQrModal";

export interface AreasExplorerProps {
  /**
   * Selector Ubicaciones / Áreas. Por defecto navega entre /dashboard/ubicaciones y
   * /dashboard/areas; Contratistas (ME-02) pasa uno que cambia de vista sin salir de Mi empresa.
   */
  alternar?: React.ReactNode;
  /** Dentro de otra pantalla (Contratistas): sin el padding de página. */
  embebido?: boolean;
}

export function AreasExplorer({ alternar, embebido }: AreasExplorerProps = {}) {
  const router = useRouter();
  // Ruta actual: la página propia o Contratistas (conserva ?tab= al cambiar ?id= / ?action=).
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status");
  const idParam = searchParams.get("id");

  const { selectedLocations } = useSelectedLocationsStore();
  // Sin ubicación seleccionada en el header se muestran las áreas de todas las
  // ubicaciones del usuario (el back exige al menos una).
  const locationOptions = useLocationOptions();
  const locations = selectedLocations.length > 0 ? selectedLocations : locationOptions;
  const [viewMode, setViewMode] = React.useState<ViewMode>("photos");
  const [selectedAreaId, setSelectedAreaId] = React.useState<string | null>(idParam);
  const [nuevaAreaOpen, setNuevaAreaOpen] = React.useState(false);
  const [plantillaQrOpen, setPlantillaQrOpen] = React.useState(false);

  useEffect(() => {
    setSelectedAreaId(idParam);
  }, [idParam]);

  const actionParam = searchParams.get("action");
  useEffect(() => {
    if (actionParam === "nueva_area") setNuevaAreaOpen(true);
  }, [actionParam]);

  const handleNuevaAreaOpenChange = (open: boolean) => {
    setNuevaAreaOpen(open);
    if (!open && actionParam === "nueva_area") {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("action");
      router.replace(`${pathname}${params.toString() ? `?${params.toString()}` : ""}`);
    }
  };

  const handleAreaIdChange = useCallback(
    (id: string | null) => {
      setSelectedAreaId(id);
      const params = new URLSearchParams(searchParams.toString());
      if (id) {
        params.set("id", id);
      } else {
        params.delete("id");
      }
      router.replace(`${pathname}${params.toString() ? `?${params.toString()}` : ""}`);
    },
    [router, searchParams, pathname],
  );

  const {
    externalFilters,
    onExternalFiltersChange,
    activeFiltersCount,
    searchTags,
    isSidebarOpen,
    setIsSidebarOpen,
    filtersConfig,
  } = useAreasFilters({
    ...(statusParam === "disponible" ? { disponibilidad: ["disponible"] } : {}),
  });

  // Buscador avanzado (igual que Incidencias): chips + panel comparten filtro
  // y todo se resuelve en el back, paginado (ver useFacetSection).
  const sec = useFacetSection({
    scriptName: "rondines_sdk.py",
    optionSuffix: "_areas",
    panel: { externalFilters, onExternalFiltersChange, activeFiltersCount },
    status: "",
    locations,
  });

  // Los filtros iniciales del panel (Estatus "activa", y Disponibilidad con
  // ?status=disponible) se pasan una vez a facets, que es lo que aplica el
  // back. Hasta entonces no se pide el catálogo, para no hacerlo dos veces.
  const [filtrosIniciales, setFiltrosIniciales] = React.useState(false);
  useEffect(() => {
    sec.onFiltersChange(externalFilters);
    setFiltrosIniciales(true);
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { areasCatalog, isLoading } = useAreasCatalog(
    locations,
    [],
    sec.paging.limit,
    sec.paging.skip,
    sec.facets,
    filtrosIniciales,
  );
  const {
    records: areas = [],
    actual_page: actualPageAreas = 1,
    records_on_page: recordsOnPageAreas = 0,
    total_pages: totalPagesAreas = 1,
    total_records: totalRecordsAreas = 0,
  } = areasCatalog ?? {};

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
          title={statusParam === "disponible" ? "Áreas disponibles" : "Áreas"}
          totalRecords={totalRecordsAreas}
          isLoadingTotal={isLoading}
          search={
            <FacetSearch
              fields={sec.fields}
              facets={sec.facets}
              onChange={sec.setFacets}
              fetchCounts={sec.fetchCounts}
              placeholder="Buscar por folio, nombre, tipo..."
            />
          }
        >
          <Button
            onClick={() => setNuevaAreaOpen(true)}
            className="gap-2 bg-green-600 hover:bg-green-700 text-white"
          >
            <Plus size={16} />
            Nueva área
          </Button>

          <Button
            onClick={() => setPlantillaQrOpen(true)}
            className="gap-2 bg-blue-500 hover:bg-blue-600 text-white"
          >
            <QrCode size={16} />
            Imprimir plantilla QR
          </Button>

          {alternar ?? <AreasUbicacionesTabs active="areas" />}

          <div className="flex items-center bg-slate-100/50 h-10 border border-slate-300 rounded-lg divide-x divide-slate-300 overflow-hidden shadow-sm">
            <Button variant="ghost" size="icon" className={btnClass("photos")} onClick={() => setViewMode("photos")}>
              <LayoutGrid size={18} />
            </Button>
            <Button variant="ghost" size="icon" className={btnClass("list")} onClick={() => setViewMode("list")}>
              <LayoutList size={18} />
            </Button>
            <Button variant="ghost" size="icon" className={btnClass("table")} onClick={() => setViewMode("table")}>
              <Sheet size={18} />
            </Button>
          </div>
        </PageHeader>

        <AreasExplorerTable
          areas={areas}
          isLoading={isLoading}
          viewMode={viewMode}
          searchTags={searchTags}
          filtersConfig={filtersConfig}
          externalFilters={sec.filtersView}
          onExternalFiltersChange={sec.onFiltersChange}
          selectedAreaId={selectedAreaId}
          onSelectedAreaIdChange={handleAreaIdChange}
        />
        {!isLoading && (
          <PaginationPases
            actual_page={actualPageAreas}
            records_on_page={recordsOnPageAreas}
            total_pages={totalPagesAreas}
            total_records={totalRecordsAreas}
            limit={sec.paging.limit}
            onPageChange={sec.onPageChange}
          />
        )}
      </div>

      <NuevaAreaModal open={nuevaAreaOpen} onOpenChange={handleNuevaAreaOpenChange} />
      <ImprimirPlantillaQrModal open={plantillaQrOpen} onOpenChange={setPlantillaQrOpen} />
    </div>
  );
}
