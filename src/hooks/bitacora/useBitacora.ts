import { useState, useEffect } from "react";
import {
  useBitacoraFilters,
  useBitacoraFiltersExtra,
} from "./useBitacoraFilters";
import { useBitacoraModals } from "./useBitacoraModals";
import { desgloseDePestana, useBitacoraData } from "./useBitacoraData";
import { useBitacoraActions } from "./useBitacoraActions";
import { useBitacoraSearch } from "./useBitacoraSearch";

export const useBitacora = () => {
  const [viewMode, setViewMode] = useState<"table" | "photos" | "list">(
    "photos",
  );

  const filters = useBitacoraFilters();
  const modals = useBitacoraModals();

  // Manejo de Tabs desde la URL
  const initialTab = filters.queryParams.tab?.[0] || "personal";
  const [selectedTab, setSelectedTab] = useState(initialTab);

  // Sincronizar el estado de la pestaña si cambia en la URL
  useEffect(() => {
    if (filters.queryParams.tab?.[0]) {
      setSelectedTab(filters.queryParams.tab[0]);
    } else {
      setSelectedTab("personal");
    }
  }, [filters.queryParams.tab]);

  // Cada pestaña pagina sus propias filas: al cambiar se vuelve a la primera página.
  const { setPagination } = filters;
  useEffect(() => {
    setPagination((p) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 }));
  }, [selectedTab, setPagination]);

  const data = useBitacoraData({
    ...filters,
    selectedTab,
  });
  const actions = useBitacoraActions();
  const search = useBitacoraSearch({
    ...filters,
    desglose: desgloseDePestana(selectedTab),
  });

  // Lógica extra para el Drawer de filtros externos
  const extraFilters = useBitacoraFiltersExtra(filters);

  // Mapeamos para mantener nombres limpios
  return {
    ...filters,
    ...modals,
    ...data,
    ...actions,
    ...extraFilters,
    ...search,

    // Vista local
    viewMode,
    setViewMode,

    // Tabs
    selectedTab,
    setSelectedTab,

    hasPeopleInside: (data.stats?.personas_dentro ?? 0) > 0,

    // Acciones específicas mapeadas
    handleAgregarBadge: modals.openAddBadgeModal,
    handleRegresarGafete: modals.openReturnGafeteModal,
    handleSalida: modals.openDoOutModal,
  };
};
