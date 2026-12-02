"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Tabs as TabsOuter, TabsList, TabsTrigger } from "@/components/ui/tabs";
import IncidenciasTable from "@/components/table/incidencias/table";
import FallasTable from "@/components/table/incidencias/fallas/table";
import { useGetFallas } from "@/hooks/useGetFallas";
import { AddFallaModal } from "@/components/modals/add-falla";
import { AddIncidenciaModal } from "@/components/modals/add-incidencia";
import { useInciencias } from "@/hooks/Incidencias/useIncidencias";
import { catalogoFechas, dateToString, ViewMode } from "@/lib/utils";
import { useShiftStore } from "@/store/useShiftStore";
import { useSelectedLocationsStore } from "@/store/useSelectedLocationsStore";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Download, LayoutGrid, LayoutList, Loader2, Plus, Sheet } from "lucide-react";
import { toast } from "sonner";
import { descargarExcelIncidencias } from "@/lib/incidencias-excel";
import { ConfirmarExcelIncidenciasModal, FiltroResumen } from "@/components/modals/confirmar-excel-incidencias-modal";
import { FloatingFiltersDrawer } from "@/components/Bitacoras/PhotoGrid/FloatingFiltersDrawer";
import { useIncidenciasFilters } from "@/hooks/Incidencias/useIncidenciasFilters";
import { useFallasFilters } from "@/hooks/Fallas/useFallasFIlter";
import { FacetSearch } from "@/components/common/FacetSearch";
import { useFacetSection } from "@/hooks/common/useFacetSection";
import PaginationPases from "@/components/pages/pases/PaginationPases";

const IncidenciasPage = () => {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [isSuccess, setIsSuccess] = useState(false);
  const { filter, from, setFrom, tab } = useShiftStore();
  // Selector de ubicaciones del header; useBoothStore().location es el puesto
  // activo y no cambia con el dropdown.
  const { selectedLocations } = useSelectedLocationsStore();
  const [areaSeleccionada] = useState("todas");
  const [isSuccessIncidencia, setIsSuccessIncidencia] = useState(false);

  const {
    externalFilters: incidenciasFilters,
    onExternalFiltersChange: onIncidenciasFiltersChange,
    filtersConfig: incidenciasFiltersConfig,
    activeFiltersCount: incidenciasFiltersCount,
    isSidebarOpen: incidenciasSidebarOpen,
    setIsSidebarOpen: setIncidenciasSidebarOpen,
  } = useIncidenciasFilters();

  const {
    externalFilters: fallasFilters,
    onExternalFiltersChange: onFallasFiltersChange,
    filtersConfig: fallasFiltersConfig,
    activeFiltersCount: fallasFiltersCount,
    isSidebarOpen: fallasSidebarOpen,
    setIsSidebarOpen: setFallasSidebarOpen,
  } = useFallasFilters();

  const [selectedTab, setSelectedTab] = useState<string>(tab || "Incidencias");
  const [incidenciasEstatus, setIncidenciasEstatus] = useState<string>("");
  const [fallasStatus, setFallasStatus] = useState<string>(filter || "");
  const [date1, setDate1] = useState<Date | "">("");
  const [date2, setDate2] = useState<Date | "">("");
  // Fechas viejas de la tabla: las tablas aún piden Filter/resetTableFilters,
  // pero la fecha que va al back es la del panel (useFacetSection).
  const [, setDatePrimera] = useState<string>("");
  const [, setDateSegunda] = useState<string>("");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("photos");
  const [modalEliminarMultiAbierto, setModalEliminarMultiAbierto] = useState(false);
  const [modalData] = useState<any>(null);
  const [selectedFallas, setSelectedFallas] = useState<string[]>([]);
  const [selectedIncidencias, setSelectedIncidencias] = useState<string[]>([]);

  useEffect(() => {
    const action = searchParams.get("action");
    const tabParam = searchParams.get("tab");
    const statusParam = searchParams.get("status");

    if (action === "nueva_incidencia") setIsSuccessIncidencia(true);
    if (action === "nueva_falla") setIsSuccess(true);

    if (tabParam) {
      if (tabParam.toLowerCase() === "incidencia") setSelectedTab("Incidencias");
      else if (tabParam.toLowerCase() === "falla") setSelectedTab("Fallas");
    }

    if (statusParam) {
      setIncidenciasEstatus(statusParam);
      setFallasStatus(statusParam);
    } else {
      setIncidenciasEstatus("");
      setFallasStatus("");
    }
  }, [searchParams]);

  const handleOpenIncidenciaChange = (open: boolean) => {
    if (!open) {
      setIsSuccessIncidencia(false);
      const params = new URLSearchParams(searchParams.toString());
      params.delete("action");
      router.replace(`?${params.toString()}`);
    } else {
      setIsSuccessIncidencia(true);
    }
  };

  const handleOpenFallaChange = (open: boolean) => {
    if (!open) {
      setIsSuccess(false);
      const params = new URLSearchParams(searchParams.toString());
      params.delete("action");
      router.replace(`?${params.toString()}`);
    } else {
      setIsSuccess(true);
    }
  };

  // Buscador avanzado por pestaña: chips + panel comparten filtro y todo se
  // resuelve en el back, paginado (ver useFacetSection).
  const inc = useFacetSection({
    scriptName: "incidencias_sdk.py",
    panel: {
      externalFilters: incidenciasFilters,
      onExternalFiltersChange: onIncidenciasFiltersChange,
      activeFiltersCount: incidenciasFiltersCount,
    },
    status: incidenciasEstatus,
    locations: selectedLocations,
  });
  const fal = useFacetSection({
    scriptName: "fallas.py",
    panel: {
      externalFilters: fallasFilters,
      onExternalFiltersChange: onFallasFiltersChange,
      activeFiltersCount: fallasFiltersCount,
    },
    status: fallasStatus,
    locations: selectedLocations,
  });

  const area = areaSeleccionada == "todas" ? "" : areaSeleccionada;
  // Fallas solo se pide en su pestaña y con ubicaciones (sin ubicación el back
  // traería las de todas las ubicaciones).
  const { data: dataFallas, isLoading: isLoadingFallas } = useGetFallas(
    selectedLocations, area, fallasStatus,
    fal.dateFrom, fal.dateTo, fal.filterDate, fal.paging,
    selectedTab === "Fallas" && selectedLocations.length > 0,
  );

  const { listIncidencias, isLoadingListIncidencias } = useInciencias(
    selectedLocations, area, [],
    inc.dateFrom, inc.dateTo, inc.filterDate,
    incidenciasEstatus, inc.paging,
  );

  useEffect(() => {
    if ((dataFallas?.records?.length ?? 0) > 0 && from === "turnos") {
      setFallasStatus(filter);
      setSelectedTab(tab);
      setFrom("");
    }
  }, [dataFallas, fallasStatus, filter, from, selectedTab, setFrom, tab]);

  const current = selectedTab === "Incidencias"
    ? { section: inc, list: listIncidencias, loading: isLoadingListIncidencias }
    : { section: fal, list: dataFallas, loading: isLoadingFallas };

  const Filter = () => {
    setDatePrimera(dateToString(new Date(date1)));
    setDateSegunda(dateToString(new Date(date2)));
  };

  const resetTableFilters = () => {
    setDatePrimera("");
    setDateSegunda("");
    setDate1("");
    setDate2("");
    setDateFilter("");
    setFallasStatus("");
  };

  const titulo = selectedTab === "Incidencias" ? "Incidencias" : "Fallas";

  // Excel con todas las incidencias de los filtros actuales (no solo la página).
  const [descargando, setDescargando] = useState(false);
  const [confirmarExcel, setConfirmarExcel] = useState(false);

  // Resumen de filtros activos para el modal de confirmación.
  const filtrosExcel: FiltroResumen[] = [];
  if (inc.filterDate === "range") {
    filtrosExcel.push({ label: "Fecha", value: `${inc.dateFrom || "…"} a ${inc.dateTo || "…"}` });
  } else if (inc.filterDate) {
    const f = catalogoFechas().find((o: any) => o.key === inc.filterDate);
    filtrosExcel.push({ label: "Fecha", value: f?.label ?? inc.filterDate });
  }
  if (incidenciasEstatus) filtrosExcel.push({ label: "Estatus", value: incidenciasEstatus.charAt(0).toUpperCase() + incidenciasEstatus.slice(1) });
  inc.facets.forEach((f) => {
    if (!f.values.length) return;
    const campo = inc.fields.find((c) => c.key === f.key);
    const valores = f.values.map((v) => campo?.options?.find((o: any) => o.value === v)?.label ?? v).join(", ");
    filtrosExcel.push({ label: campo?.label ?? f.key, value: f.exact ? valores : `contiene "${valores}"` });
  });

  const descargarExcel = async () => {
    if (descargando) return;
    setDescargando(true);
    try {
      const total = await descargarExcelIncidencias({
        locations: selectedLocations, area,
        dateFrom: inc.dateFrom, dateTo: inc.dateTo, filterDate: inc.filterDate,
        estatus: incidenciasEstatus, paging: inc.paging,
      });
      if (!total) toast.info("No hay incidencias con los filtros actuales.");
      setConfirmarExcel(false);
    } catch (e: any) {
      toast.error(e?.message || "No se pudo descargar el Excel.");
    } finally {
      setDescargando(false);
    }
  };

  return (
    <div className="w-full relative">
      {/* FloatingFiltersDrawer solo en tabla e incidencias */}
      {viewMode === "table" && selectedTab === "Incidencias" && (
        <FloatingFiltersDrawer
          isOpen={incidenciasSidebarOpen}
          onOpenChange={setIncidenciasSidebarOpen}
          activeFiltersCount={inc.activeFiltersCount}
          filters={inc.filtersView}
          onFiltersChange={inc.onFiltersChange}
          filtersConfig={incidenciasFiltersConfig}
          filtroUbicacion={false}
        />
      )}
      {viewMode === "table" && selectedTab === "Fallas" && (
        <FloatingFiltersDrawer
          isOpen={fallasSidebarOpen}
          onOpenChange={setFallasSidebarOpen}
          activeFiltersCount={fal.activeFiltersCount}
          filters={fal.filtersView}
          onFiltersChange={fal.onFiltersChange}
          filtersConfig={fallasFiltersConfig}
          filtroUbicacion={false}
        />
      )}
      <div className="flex flex-col">
        <div className="p-3 w-full mx-auto">
          <PageHeader viewKey={`incidencias-${selectedTab}`}
            title={titulo}
            totalRecords={current.list?.total_records ?? 0}
            isLoadingTotal={current.loading}
            search={
              <FacetSearch
                // key: cada pestaña tiene su propio estado de texto/menú.
                key={selectedTab}
                fields={current.section.fields}
                facets={current.section.facets}
                onChange={current.section.setFacets}
                fetchCounts={current.section.fetchCounts}
                placeholder={selectedTab === "Incidencias" ? "Buscar por folio, incidente, lugar..." : "Buscar por folio, falla, lugar..."}
              />
            }>

            {selectedTab === "Incidencias" && (
              <Button
                variant="outline"
                className="gap-2 border-slate-300"
                disabled={descargando || !selectedLocations.length || !(listIncidencias?.total_records > 0)}
                onClick={() => setConfirmarExcel(true)}>
                {descargando ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                Descargar Excel
              </Button>
            )}

            {selectedTab === "Fallas" && (
              <Button
                className="bg-green-600 hover:bg-green-700 text-white gap-2"
                onClick={() => setIsSuccess(true)}>
                <Plus size={16} />
                Nueva Falla
              </Button>
            )}

            <TabsOuter
              value={selectedTab}
              onValueChange={(val) => {
                setSelectedTab(val);
                router.replace(`/dashboard/incidencias?tab=${val.toLowerCase()}`);
              }}
              className="w-auto">
              <TabsList className="bg-slate-100/50 h-10 p-0 border border-slate-300 divide-x divide-slate-300 rounded-lg overflow-hidden shadow-sm">
                <TabsTrigger
                  value="Incidencias"
                  className="data-[state=active]:bg-blue-600 data-[state=active]:text-white px-6 h-full font-medium transition-all rounded-none shadow-none text-slate-600 hover:bg-slate-200/50">
                  Incidencias
                </TabsTrigger>
                <TabsTrigger
                  value="Fallas"
                  className="data-[state=active]:bg-blue-600 data-[state=active]:text-white px-6 h-full font-medium transition-all rounded-none shadow-none text-slate-600 hover:bg-slate-200/50">
                  Fallas
                </TabsTrigger>
              </TabsList>
            </TabsOuter>

            <div className="flex items-center bg-slate-100/50 h-9 border border-slate-300 rounded-lg divide-x divide-slate-300 overflow-hidden shadow-sm">
              <Button variant="ghost" size="icon"
                className={`h-full w-9 rounded-none hover:bg-slate-200/50 ${viewMode === "list" ? "bg-blue-600 text-white hover:bg-blue-700" : "text-slate-500"}`}
                onClick={() => setViewMode("list")}>
                <LayoutList size={16} />
              </Button>
              <Button variant="ghost" size="icon"
                className={`h-full w-9 rounded-none hover:bg-slate-200/50 ${viewMode === "photos" ? "bg-blue-600 text-white hover:bg-blue-700" : "text-slate-500"}`}
                onClick={() => setViewMode("photos")}>
                <LayoutGrid size={16} />
              </Button>
              <Button variant="ghost" size="icon"
                className={`h-full w-9 rounded-none hover:bg-slate-200/50 ${viewMode === "table" ? "bg-blue-600 text-white hover:bg-blue-700" : "text-slate-500"}`}
                onClick={() => setViewMode("table")}>
                <Sheet size={16} />
              </Button>
            </div>
          </PageHeader>

          <div>
            <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
              <TabsContent value="Incidencias">
                <IncidenciasTable
                  setModalEliminarMultiAbierto={setModalEliminarMultiAbierto}
                  modalEliminarMultiAbierto={modalEliminarMultiAbierto}
                  viewMode={viewMode}
                  data={listIncidencias?.records ?? []}
                  isLoading={isLoadingListIncidencias}
                  openModal={() => setIsSuccessIncidencia(true)}
                  setSelectedIncidencias={setSelectedIncidencias}
                  selectedIncidencias={selectedIncidencias}
                  dateFilter={dateFilter}
                  setDateFilter={setDateFilter}
                  Filter={Filter}
                  resetTableFilters={resetTableFilters}
                  externalFilters={inc.filtersView}
                  onExternalFiltersChange={inc.onFiltersChange}
                  filtersConfig={incidenciasFiltersConfig}
                />
                <SectionPagination list={listIncidencias} loading={isLoadingListIncidencias} section={inc} />
              </TabsContent>
              <TabsContent value="Fallas">
                <FallasTable
                  viewMode={viewMode}
                  data={dataFallas?.records ?? []}
                  isLoading={isLoadingFallas}
                  openModal={() => setIsSuccess(true)}
                  setSelectedFallas={setSelectedFallas}
                  selectedFallas={selectedFallas}
                  date1={date1}
                  date2={date2}
                  setDate1={setDate1}
                  setDate2={setDate2}
                  dateFilter={dateFilter}
                  setDateFilter={setDateFilter}
                  Filter={Filter}
                  resetTableFilters={resetTableFilters}
                  externalFilters={fal.filtersView}
                  onExternalFiltersChange={fal.onFiltersChange}
                  filtersConfig={fallasFiltersConfig}
                />
                <SectionPagination list={dataFallas} loading={isLoadingFallas} section={fal} />
              </TabsContent>
            </Tabs>
          </div>

          <ConfirmarExcelIncidenciasModal
            open={confirmarExcel}
            onOpenChange={setConfirmarExcel}
            total={listIncidencias?.total_records ?? 0}
            ubicaciones={selectedLocations}
            filtros={filtrosExcel}
            descargando={descargando}
            onConfirm={descargarExcel}
          />
          <AddFallaModal
            title="Crear falla"
            data={modalData}
            isSuccess={isSuccess}
            setIsSuccess={setIsSuccess}
            externalOpen={isSuccess}
            onExternalOpenChange={handleOpenFallaChange}
            onClose={() => setIsSuccess(false)}
          />
          <AddIncidenciaModal
            title="Nueva incidencia"
            isSuccess={isSuccessIncidencia}
            setIsSuccess={setIsSuccessIncidencia}
            externalOpen={isSuccessIncidencia}
            onExternalOpenChange={handleOpenIncidenciaChange}
            onClose={() => setIsSuccessIncidencia(false)}
          />

          <button
            type="button"
            onClick={() => setIsSuccessIncidencia(true)}
            title="Nueva incidencia"
            aria-label="Nueva incidencia"
            className="group fixed bottom-10 right-10 z-40 flex h-14 min-w-14 items-center justify-center gap-0 rounded-full bg-green-600 px-[18px] text-white shadow-lg shadow-green-600/30 transition-all duration-200 hover:gap-2 hover:bg-green-700 hover:pr-6">
            <Plus className="h-5 w-5 shrink-0" />
            <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold transition-all duration-200 group-hover:max-w-[160px]">
              Nueva incidencia
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

// Paginación de una pestaña con el formato paginado del back.
const SectionPagination = ({
  list,
  loading,
  section,
}: {
  list: any;
  loading: boolean;
  section: { paging: { limit: number }; onPageChange: (skip: number, limit: number) => void };
}) => {
  if (loading || !list) return null;
  return (
    <PaginationPases
      actual_page={list.actual_page ?? 1}
      records_on_page={list.records_on_page ?? 0}
      total_pages={list.total_pages ?? 1}
      total_records={list.total_records ?? 0}
      limit={section.paging.limit}
      onPageChange={section.onPageChange}
    />
  );
};

const IncidenciasPageWrapper = () => (
  <Suspense fallback={<div className="p-6 text-slate-400 text-sm">Cargando...</div>}>
    <IncidenciasPage />
  </Suspense>
);

export default IncidenciasPageWrapper;