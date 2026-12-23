"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useQueryClient } from "@tanstack/react-query";
import { NuevoAccesoTransportistaModal } from "@/components/modals/nuevo-acceso-transportista-modal";
import { RegistrarLlegadaPaseModal } from "@/components/modals/registrar-llegada-pase-modal";
import {
  Plus,
  Calendar,
  User,
  Package,
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  LayoutDashboard,
  LayoutList,
  LayoutGrid,
  Sheet,
  QrCode,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/PageHeader";
import { cn } from "@/lib/utils";
import { useGetBitacoraTransportistaRecords, BitacoraTransportistaRecord } from "@/hooks/useGetBitacoraTransportistaRecords";
import { SeleccionAndenModal } from "@/components/modals/SeleccionAndenModal";
import { saveBitacoraTransportistaRecord } from "@/services/endpoints";
import { toast } from "sonner";
import { Pencil, X } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { ConfirmModal } from "@/components/confirm-modal";
import { PhotoGridView } from "@/components/Bitacoras/PhotoGrid/PhotoGridView";
import PhotoListView from "@/components/Bitacoras/PhotoList/PhotoListView";
import { formatPhotoRecord, formatListRecord } from "@/utils/formatRecords";
import { FiltersPanel } from "@/components/Bitacoras/PhotoGrid/PhotoGridFiltersPanel";
import { FloatingFiltersDrawer } from "@/components/Bitacoras/PhotoGrid/FloatingFiltersDrawer";
import TransportistasTable from "@/components/table/transportistas/table";
import PaginationTransportistas from "@/components/pages/transportistas/PaginationTransportistas";
import { useTransportistaFilters } from "@/hooks/transportistas/useTransportistaFilters";
import { FacetSearch, SearchCandidate, SearchFacet } from "@/components/common/FacetSearch";
import { useFacetSection } from "@/hooks/common/useFacetSection";
import { runScript } from "@/lib/facet-search";
import { useConfigFlujoTransportista } from "@/hooks/transportistas/useConfigFlujoTransportista";
import useAuthStore from "@/store/useAuthStore";
import { useBoothStore } from "@/store/useBoothStore";
import { useSelectedLocationsStore } from "@/store/useSelectedLocationsStore";
import { useGetShift } from "@/hooks/useGetShift";

// ─── Columnas del kanban ────────────────────────────────────────────────────

const COLUMNAS = [
  { key: "arribo",             label: "Arribo",             color: "bg-blue-500",    light: "bg-blue-50",    border: "border-blue-200",    text: "text-blue-700"    },
  { key: "inspeccion_entrada", label: "Inspección entrada", color: "bg-violet-500",  light: "bg-violet-50",  border: "border-violet-200",  text: "text-violet-700"  },
  { key: "carga_/_descarga",   label: "Carga / Descarga",   color: "bg-emerald-500", light: "bg-emerald-50", border: "border-emerald-200", text: "text-emerald-700" },
  { key: "inspeccion_salida",  label: "Inspección salida",  color: "bg-orange-500",  light: "bg-orange-50",  border: "border-orange-200",  text: "text-orange-700"  },
  { key: "terminado",          label: "Terminado",          color: "bg-green-500",   light: "bg-green-50",   border: "border-green-200",   text: "text-green-700"   },
] as const;

// ─── Helpers ────────────────────────────────────────────────────────────────

function initials(name: string | null): string {
  if (!name) return "?";
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

const AVATAR_COLORS = [
  "bg-blue-500","bg-violet-500","bg-emerald-500",
  "bg-orange-500","bg-rose-500","bg-cyan-500","bg-amber-500",
];
function avatarColor(str: string | null): string {
  if (!str) return AVATAR_COLORS[0];
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

const fechaMs = (dt: string | null) => (dt ? new Date(dt.replace(" ", "T")).getTime() : 0);

const minutosTranscurridos = (dt: string | null, fin: number) => (dt ? Math.floor((fin - fechaMs(dt)) / 60000) : 0);

function tiempoLabel(mins: number): { label: string; color: string; dot: string } {
  if (mins < 30) return { label: `${mins} min`, color: "text-green-600 bg-green-50", dot: "bg-green-500" };
  if (mins < 60) return { label: `${mins} min`, color: "text-amber-600 bg-amber-50", dot: "bg-amber-500" };
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return { label: h > 0 ? `${h}h ${m}m` : `${mins} min`, color: "text-red-600 bg-red-50", dot: "bg-red-500" };
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isHoy(fechaHora: string | null): boolean {
  if (!fechaHora) return false;
  return fechaHora.slice(0, 10) === todayIso();
}

function formatFechaDisplay(iso: string): string {
  if (iso === todayIso()) return "Hoy";
  const [y, m, d] = iso.split("-");
  const months = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
  return `${parseInt(d, 10)} ${months[parseInt(m, 10) - 1]} ${y}`;
}

// ─── Orden de columnas ──────────────────────────────────────────────────────

type Orden = "asc" | "desc";

// Ordena en el cliente por fecha_hora_ingreso, que en Programados es la hora
// programada y en las demás columnas es de donde sale el contador de la tarjeta.
// En Programados "asc" = más temprano primero; en las demás, "asc" = menos
// tiempo primero (ingreso más reciente). Los que no tienen fecha van al final.
function ordenarRegistros(
  records: BitacoraTransportistaRecord[],
  orden: Orden | undefined,
  porHora: boolean,
): BitacoraTransportistaRecord[] {
  if (!orden) return records;
  const dir = (orden === "asc") === porHora ? 1 : -1;
  return [...records].sort((a, b) => {
    const fa = a.fecha_hora_ingreso;
    const fb = b.fecha_hora_ingreso;
    if (!fa || !fb) return fa ? -1 : fb ? 1 : 0;
    return fa < fb ? -dir : fa > fb ? dir : 0;
  });
}

function BotonOrden({
  orden, porHora, onToggle, className,
}: {
  orden: Orden | undefined;
  porHora: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const Icon = orden === "asc" ? ArrowUp : orden === "desc" ? ArrowDown : ArrowUpDown;
  const criterio = porHora ? "hora programada" : "tiempo en etapa";
  const estado = !orden ? "" : orden === "asc"
    ? (porHora ? " · más temprano primero" : " · menos tiempo primero")
    : (porHora ? " · más tarde primero" : " · más tiempo primero");
  return (
    <Tooltip content={<span className="text-xs text-gray-600">{`Ordenar por ${criterio}${estado}`}</span>} className="shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-label={`Ordenar por ${criterio}`}
        className={cn("w-5 h-5 flex items-center justify-center rounded hover:bg-white/80 transition-colors", className, !orden && "opacity-50")}>
        <Icon className="w-3 h-3" />
      </button>
    </Tooltip>
  );
}

// ─── Tarjeta ────────────────────────────────────────────────────────────────

function KanbanCard({ record, now }: { record: BitacoraTransportistaRecord; now: number }) {
  const isEntrega = record.tipo_de_operacion === "entrega";
  // Al terminar, el cronómetro se queda en la hora de salida.
  const fin = record.estatus === "terminado" ? fechaMs(record.fecha_hora_terminado) : now;
  const tiempo = record.fecha_hora_ingreso && fin ? tiempoLabel(minutosTranscurridos(record.fecha_hora_ingreso, fin)) : null;
  const queryClient = useQueryClient();

  const LOCKED_ESTATUS = ["inspeccion_salida", "terminado"];
  const andenLocked = LOCKED_ESTATUS.includes(record.estatus);

  const [localAnden, setLocalAnden] = useState<string | null>(record.anden_asignado ?? null);
  const [showAndenModal, setShowAndenModal] = useState(false);
  const [savingAnden, setSavingAnden] = useState(false);

  const puedeDescartar = !["terminado", "descartado"].includes(record.estatus);
  const [showDescartarConfirm, setShowDescartarConfirm] = useState(false);
  const [descartando, setDescartando] = useState(false);

  const handleDescartarConfirm = async () => {
    setDescartando(true);
    try {
      await saveBitacoraTransportistaRecord(record._id, "estatus", { estatus: "descartado" });
      queryClient.invalidateQueries({ queryKey: ["bitacoraTransportistaRecords"] });
      toast.success("Registro descartado");
      setShowDescartarConfirm(false);
    } catch (err) {
      toast.error((err instanceof Error && err.message) || "Error al descartar el registro");
    } finally {
      setDescartando(false);
    }
  };

  const handleAndenConfirm = async (anden: string | null) => {
    setShowAndenModal(false);
    const prev = localAnden;
    setLocalAnden(anden);
    setSavingAnden(true);
    try {
      await saveBitacoraTransportistaRecord(record._id, "estatus", { anden: anden ?? "" });
      queryClient.invalidateQueries({ queryKey: ["bitacoraTransportistaRecords"] });
      toast.success("Andén actualizado");
    } catch {
      setLocalAnden(prev);
      toast.error("Error al actualizar el andén");
    } finally {
      setSavingAnden(false);
    }
  };

  return (
    <>
      <Link href={`/dashboard/accesos/transportista/${record._id}`} className="relative block bg-white rounded-xl border border-gray-100 shadow-sm p-3.5 space-y-2.5 hover:shadow-md hover:border-blue-100 transition-all cursor-pointer">
        {puedeDescartar && (
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowDescartarConfirm(true); }}
            className="absolute top-2 right-2 w-5 h-5 rounded-full flex items-center justify-center text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors"
            title="Descartar registro">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <div className="flex items-start justify-between gap-2 pr-5">
          <span className="flex items-center gap-1 text-[10px] font-bold text-gray-400 tracking-wide">
            {record.folio}
            {record.num_de_pase && <QrCode className="w-3 h-3 text-blue-500" aria-label="Con pase" />}
          </span>
          {tiempo && (
            <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1", tiempo.color)}>
              <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", tiempo.dot)} />
              {tiempo.label}
            </span>
          )}
        </div>
        <p className="text-sm font-bold text-gray-800 leading-tight">{record.placas ?? "—"}</p>
        {record.proveedor_cliente && (
          <div className="flex items-center gap-1.5">
            <div className={cn("w-5 h-5 rounded-md flex items-center justify-center text-[9px] font-bold text-white shrink-0", avatarColor(record.proveedor_cliente))}>
              {initials(record.proveedor_cliente)}
            </div>
            <span className="text-xs text-gray-600 truncate">{record.proveedor_cliente}</span>
          </div>
        )}
        {record.conductor && (
          <div className="flex items-center gap-1.5 text-gray-500">
            <User className="w-3 h-3 shrink-0" />
            <span className="text-xs truncate">{record.conductor}</span>
          </div>
        )}
        {record.material && (
          <div className="flex items-center gap-1.5 text-gray-500">
            <Package className="w-3 h-3 shrink-0" />
            <span className="text-xs truncate">{record.material}</span>
          </div>
        )}
        <div className="flex items-center gap-2 pt-0.5 flex-wrap">
          <span className={cn(
            "inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full",
            isEntrega ? "bg-blue-50 text-blue-600" : "bg-amber-50 text-amber-600"
          )}>
            {isEntrega ? <ArrowDownToLine className="w-3 h-3" /> : <ArrowUpFromLine className="w-3 h-3" />}
            {isEntrega ? "Entrega" : "Recolección"}
          </span>
          {localAnden && (
            <div className="flex items-center gap-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[10px] font-bold text-blue-700">
                {savingAnden
                  ? <span className="w-2.5 h-2.5 border border-blue-400 border-t-transparent rounded-full animate-spin" />
                  : null}
                {localAnden}
              </span>
              {!andenLocked && (
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowAndenModal(true); }}
                  className="w-5 h-5 rounded flex items-center justify-center text-gray-300 hover:text-blue-500 transition-colors">
                  <Pencil className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>
      </Link>
      {showAndenModal && (
        <SeleccionAndenModal
          folio={record.folio}
          placa={record.placas}
          confirmLabel="Confirmar andén"
          saving={savingAnden}
          onClose={() => setShowAndenModal(false)}
          onConfirm={handleAndenConfirm}
        />
      )}
      <ConfirmModal
        open={showDescartarConfirm}
        onClose={() => setShowDescartarConfirm(false)}
        onConfirm={handleDescartarConfirm}
        title="¿Descartar este registro?"
        description="El registro pasará a estatus Descartado y saldrá del Kanban. Podrás seguir viéndolo en Lista, Cuadrícula o Tabla."
        confirmText="Descartar"
        isLoading={descartando}
      />
    </>
  );
}

// ─── Columna Programados (especial) ─────────────────────────────────────────

function ProgramadosColumn({
  records, fecha, now, onChangeDay, orden, onToggleOrden,
}: {
  records: BitacoraTransportistaRecord[];
  fecha: string;
  now: number;
  onChangeDay: (delta: number) => void;
  orden: Orden | undefined;
  onToggleOrden: () => void;
}) {
  const ordenados = ordenarRegistros(records, orden, true);
  return (
    <div className="flex flex-col flex-1 min-w-0 h-full">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2.5 rounded-t-xl bg-gray-100 border border-gray-200">
        <span className="w-2 h-2 rounded-full bg-gray-400 shrink-0" />
        <span className="text-xs font-bold text-gray-500 flex-1">Programados</span>
        <span className="text-xs font-semibold text-gray-500 bg-white border border-gray-200 px-1.5 py-0.5 rounded-md">{records.length}</span>
        <BotonOrden orden={orden} porHora onToggle={onToggleOrden} className="text-gray-400" />
      </div>
      {/* Body */}
      <div className="flex-1 border border-t-0 border-gray-200 bg-gray-50 rounded-b-xl flex flex-col overflow-hidden">
        {/* Selector de fecha */}
        <div className="flex items-center gap-1 px-2 py-2.5 border-b border-gray-200 shrink-0">
          <button type="button" onClick={() => onChangeDay(-1)}
            className="w-6 h-6 flex items-center justify-center rounded-lg hover:bg-gray-200 transition-colors text-gray-400 shrink-0">
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center gap-1.5 flex-1 justify-center bg-white rounded-lg px-2 py-1 border border-gray-200 shadow-sm">
            <Calendar className="w-3 h-3 text-gray-400 shrink-0" />
            <span className="text-xs font-semibold text-gray-600 whitespace-nowrap">{formatFechaDisplay(fecha)}</span>
          </div>
          <button type="button" onClick={() => onChangeDay(1)}
            className="w-6 h-6 flex items-center justify-center rounded-lg hover:bg-gray-200 transition-colors text-gray-400 shrink-0">
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-2" style={{ scrollbarWidth: "none" }}>
          {records.length === 0 ? (
            <div className="flex items-center justify-center h-16 text-xs text-gray-300 font-medium">Sin registros</div>
          ) : (
            ordenados.map((r) => <KanbanCard key={r._id} record={r} now={now} />)
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Columna estándar ────────────────────────────────────────────────────────

function KanbanColumn({
  col, records, now, orden, onToggleOrden,
}: {
  col: typeof COLUMNAS[number];
  records: BitacoraTransportistaRecord[];
  now: number;
  orden: Orden | undefined;
  onToggleOrden: () => void;
}) {
  const ordenados = ordenarRegistros(records, orden, false);
  return (
    <div className="flex flex-col flex-1 min-w-0 h-full">
      {/* Header */}
      <div className={cn("flex items-center gap-2 px-3 py-2.5 rounded-t-xl border", col.border, col.light)}>
        <span className={cn("w-2 h-2 rounded-full shrink-0", col.color)} />
        <span className={cn("text-xs font-bold flex-1 truncate", col.text)}>
          {col.label}
          {col.key === "terminado" && (
            <span className="font-normal text-[10px] opacity-70 ml-1">(solo de hoy)</span>
          )}
        </span>
        <span className={cn("text-xs font-semibold px-1.5 py-0.5 rounded-md bg-white border shrink-0", col.border, col.text)}>{records.length}</span>
        <BotonOrden orden={orden} porHora={false} onToggle={onToggleOrden} className={col.text} />
      </div>
      {/* Body */}
      <div className={cn("flex-1 border border-t-0 rounded-b-xl overflow-y-auto p-2 space-y-2", col.border, col.light)} style={{ scrollbarWidth: "none" }}>
        {records.length === 0 ? (
          <div className="flex items-center justify-center h-16 text-xs text-gray-300 font-medium">Sin registros</div>
        ) : (
          ordenados.map((r) => <KanbanCard key={r._id} record={r} now={now} />)
        )}
      </div>
    </div>
  );
}

// ─── Página principal ────────────────────────────────────────────────────────

type ViewMode = "kanban" | "list" | "grid" | "table";

// Vista, página, día, buscador y fecha del panel, para que "Volver al control" desde el detalle
// (router.back) regrese a donde estaba el usuario y no al Kanban del día.
// Vive a nivel de módulo a propósito: sobrevive a la navegación del cliente
// pero no a un recargo, así el primer render del cliente coincide con el del
// servidor y no hay hydration mismatch (sessionStorage sí lo provocaría).
const savedView: {
  viewMode: ViewMode;
  skip: number;
  limit: number;
  fecha: string;
  savedOn: string;
  facets: SearchFacet[];
  dateFilter: string;
  date1: Date | "";
  date2: Date | "";
  orden: Record<string, Orden>;
} = {
  viewMode: "kanban",
  skip: 0,
  limit: 25,
  fecha: todayIso(),
  savedOn: todayIso(),
  facets: [],
  dateFilter: "",
  date1: "",
  date2: "",
  orden: {},
};

// El día elegido solo se conserva el mismo día; si la pestaña queda abierta de
// un día para otro, el Kanban vuelve a "Hoy".
const initialFecha = () => (savedView.savedOn === todayIso() ? savedView.fecha : todayIso());

export default function BitacorasTransportistasPage() {
  const [fecha, setFecha] = useState(initialFecha);
  const [now, setNow] = useState(() => Date.now());
  const [modalNuevoOpen, setModalNuevoOpen] = useState(false);
  const [modalLlegadaOpen, setModalLlegadaOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() => savedView.viewMode);
  const [skip, setSkip] = useState(() => savedView.skip);
  const [limit, setLimit] = useState(() => savedView.limit);
  // Orden por columna del Kanban (clave = estatus). Vive en la página para que
  // sobreviva a los refetch y al cambio de día, que desmontan las columnas.
  const [ordenColumnas, setOrdenColumnas] = useState<Record<string, Orden>>(() => savedView.orden);
  const toggleOrden = useCallback((key: string) => {
    setOrdenColumnas((prev) => ({ ...prev, [key]: prev[key] === "asc" ? "desc" : "asc" }));
  }, []);

  const { isAuth } = useAuthStore();
  const { area, location, extra_locations } = useBoothStore();
  const { selectedLocations } = useSelectedLocationsStore();
  // Ubicaciones del header; si no hay ninguna elegida, las del turno (nunca todas).
  const locations = useMemo(
    () => (selectedLocations.length > 0 ? selectedLocations : [location, ...(extra_locations ?? [])].filter((l): l is string => Boolean(l))),
    [selectedLocations, location, extra_locations],
  );
  const { isLoading: loadingShift, turno } = useGetShift(area, location);

  const {
    externalFilters,
    onExternalFiltersChange,
    filtersConfig,
    activeFiltersCount,
    isSidebarOpen,
    setIsSidebarOpen,
    dateRange,
  } = useTransportistaFilters({
    dateFilter: savedView.dateFilter,
    date1: savedView.date1,
    date2: savedView.date2,
  });

  // Buscador avanzado: panel y chips comparten filtro y todo se resuelve en el
  // back, también en el Kanban (ver transportistas_search_fields). La fecha es
  // el rango que ya resuelve el panel (dateRange), por eso los conteos van aparte.
  const section = useFacetSection({
    scriptName: "transportistas_sdk.py",
    panel: { externalFilters, onExternalFiltersChange, activeFiltersCount },
    status: "",
    locations,
    initialFacets: savedView.facets,
  });

  const { dateFilter, date1, date2 } = externalFilters;
  useEffect(() => {
    Object.assign(savedView, {
      viewMode, skip, limit, fecha, savedOn: todayIso(),
      facets: section.facets,
      dateFilter: dateFilter ?? "",
      date1: date1 ?? "",
      date2: date2 ?? "",
      orden: ordenColumnas,
    });
  }, [viewMode, skip, limit, fecha, section.facets, dateFilter, date1, date2, ordenColumnas]);
  const fetchCounts = useCallback(
    async (facets: SearchFacet[], candidates: SearchCandidate[]) => {
      const res = await runScript("transportistas_sdk.py", {
        option: "get_search_counts",
        date_from: dateRange.date_from,
        date_to: dateRange.date_to,
        facets,
        candidates,
        locations,
      });
      return (res?.response?.data ?? []) as number[];
    },
    [dateRange.date_from, dateRange.date_to, locations],
  );

  // Actualiza el reloj cada minuto para refrescar los tiempos en etapa
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Bloquea el scroll global solo en vista kanban.
  // Depende también de isSidebarOpen para re-aplicar "hidden" después de que
  // FloatingFiltersDrawer libere el scroll al cerrarse (ambos tocan el mismo estilo).
  useEffect(() => {
    if (viewMode !== "kanban") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [viewMode, isSidebarOpen]);

  const isKanban = viewMode === "kanban";

  const { data: records, pagination, isLoading } = useGetBitacoraTransportistaRecords({
    date_from: dateRange.date_from,
    date_to: dateRange.date_to,
    facets: section.facets,
    locations,
    // El Kanban no pagina porque agrupa/cuenta TODOS los registros por estatus;
    // Tabla/Lista/Grid sí paginan. En los dos, el filtrado es en el servidor.
    ...(isKanban ? {} : { pagination: true, skip, limit }),
  }, locations.length > 0);

  // Oculta del kanban las columnas de etapas desactivadas para esta cuenta, y las que
  // la cuenta desmarcó en "Kanban View" (puramente visual — no afecta el flujo real).
  // Los value reales de las opciones en Linkaform no siempre coinciden con el key de
  // la columna (que es el valor real de `estatus`): "inspeccion_de_entrada" en vez de
  // "inspeccion_entrada", "terminados" (plural) en vez de "terminado".
  const { data: configFlujo } = useConfigFlujoTransportista();
  const COL_KEY_A_KANBAN_VIEW_SLUG: Record<string, string> = {
    arribo: "arribo",
    inspeccion_entrada: "inspeccion_de_entrada",
    "carga_/_descarga": "carga_/_descarga",
    inspeccion_salida: "inspeccion_salida",
    terminado: "terminados",
  };
  const columnasVisibles = COLUMNAS.filter((col) => {
    if (!configFlujo.kanbanView.includes(COL_KEY_A_KANBAN_VIEW_SLUG[col.key])) return false;
    if (col.key === "arribo" || col.key === "terminado") return true;
    const slug = col.key === "inspeccion_entrada" ? "inspeccion_de_entrada" : col.key;
    return configFlujo.etapasActivas.includes(slug);
  });
  const mostrarProgramados = configFlujo.kanbanView.includes("programados");

  // Resetea a la primera página cuando cambian fecha/filtros/búsqueda/vista,
  // para no quedar "colgado" en una página fuera de rango. Compara contra la
  // clave anterior en vez de correr en el mount: así no pisa la página
  // restaurada al volver del detalle.
  const resetKey = JSON.stringify([fecha, dateRange.date_from, dateRange.date_to, section.facets, viewMode, locations]);
  const prevResetKey = useRef(resetKey);
  useEffect(() => {
    if (prevResetKey.current === resetKey) return;
    prevResetKey.current = resetKey;
    setSkip(0);
  }, [resetKey]);

  const handlePageChange = (newSkip: number, newLimit: number) => {
    setSkip(newSkip);
    setLimit(newLimit);
  };

  // `records` ya viene filtrado desde el servidor (y paginado fuera del Kanban).
  const filtered = records;

  const byEstatus = (key: string) => filtered.filter((r) => r.estatus === key);
  // El día elegido solo aplica a Programados; las demás columnas incluyen los camiones
  // atorados de días anteriores.
  const programadosDelDia = byEstatus("programado").filter((r) => !r.fecha_hora_ingreso || r.fecha_hora_ingreso.startsWith(fecha));

  const gridRecords = filtered.map((r) => formatPhotoRecord(r, "bitacora_transportista"));
  const listRecords = filtered.map((r) => formatListRecord(r, "bitacora_transportista"));

  const changeDay = (delta: number) => {
    const d = new Date(fecha + "T12:00:00");
    d.setDate(d.getDate() + delta);
    setFecha(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  };

  // Igual que en accesos/page.tsx: sin turno abierto no se puede operar esta pantalla.
  if (!turno && isAuth && !loadingShift) {
    return (
      <div className="flex justify-center items-center overflow-hidden mt-32">
        <div className="flex items-center flex-col gap-2">
          <Image src="/guardia1.png" alt="Next.js img" width={300} height={300} priority />
          <div className="text-2xl font-bold">Inicia turno para comenzar...</div>
          <p className="text-gray-500">Activa tus funciones registrando el inicio de turno.</p>
          <Link href="/dashboard/turnos">
            <Button
              className="w-40 h-9 mt-5 px-3 border border-blue-500 bg-blue-500 rounded-md text-sm text-white font-medium hover:bg-blue-600"
              variant="default">
              Turnos
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col", viewMode === "kanban" ? "overflow-hidden" : "overflow-y-auto")} style={{ height: "calc(100vh - 57px)" }}>
      <div className="px-6 border-b border-gray-100 shrink-0">
        <PageHeader viewKey="bitacoras_transportistas"
          title="Bitácoras Transportistas"
          totalRecords={isKanban ? records.length : pagination.total_records}
          search={
            <FacetSearch
              fields={section.fields}
              facets={section.facets}
              onChange={section.setFacets}
              fetchCounts={fetchCounts}
              placeholder="Buscar por folio, placas, conductor..."
            />
          }
        >
          {/* Leyenda tiempo en etapa — solo en kanban */}
          {viewMode === "kanban" && (
            <div className="hidden xl:flex items-center gap-3 text-xs text-gray-500 border border-gray-200 rounded-full px-4 py-1.5 bg-white shrink-0">
              <span className="text-gray-400">Tiempo En Etapa</span>
              <span className="w-px h-3 bg-gray-200" />
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-green-500" />A tiempo</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" />Empieza a demorarse</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-500" />Demora</span>
            </div>
          )}

          <Button
            onClick={() => setModalNuevoOpen(true)}
            className="bg-green-600 hover:bg-green-700 text-white gap-2 shrink-0"
          >
            <Plus size={16} />
            Nuevo Acceso Transportista
          </Button>

          <Button
            variant="outline"
            size="icon"
            onClick={() => setModalLlegadaOpen(true)}
            title="Registrar llegada de pase"
            aria-label="Registrar llegada de pase"
            className="border-blue-200 text-blue-700 hover:bg-blue-50 shrink-0"
          >
            <QrCode size={16} />
          </Button>

          {/* Switcher de vistas */}
          <div className="flex items-center bg-slate-100/50 h-9 border border-slate-300 rounded-lg divide-x divide-slate-300 overflow-hidden shadow-sm shrink-0">
            <Button variant="ghost" size="icon"
              className={cn("h-full w-9 rounded-none hover:bg-slate-200/50", viewMode === "kanban" ? "bg-blue-600 text-white hover:bg-blue-700" : "text-slate-500")}
              onClick={() => setViewMode("kanban")}>
              <LayoutDashboard size={16} />
            </Button>
            <Button variant="ghost" size="icon"
              className={cn("h-full w-9 rounded-none hover:bg-slate-200/50", viewMode === "list" ? "bg-blue-600 text-white hover:bg-blue-700" : "text-slate-500")}
              onClick={() => setViewMode("list")}>
              <LayoutList size={16} />
            </Button>
            <Button variant="ghost" size="icon"
              className={cn("h-full w-9 rounded-none hover:bg-slate-200/50", viewMode === "grid" ? "bg-blue-600 text-white hover:bg-blue-700" : "text-slate-500")}
              onClick={() => setViewMode("grid")}>
              <LayoutGrid size={16} />
            </Button>
            <Button variant="ghost" size="icon"
              className={cn("h-full w-9 rounded-none hover:bg-slate-200/50", viewMode === "table" ? "bg-blue-600 text-white hover:bg-blue-700" : "text-slate-500")}
              onClick={() => setViewMode("table")}>
              <Sheet size={16} />
            </Button>
          </div>
        </PageHeader>
      </div>

      {/* Drawer de filtros — fuera del estado de carga para que no se desmonte al refetchear */}
      {(viewMode === "kanban" || viewMode === "table") && (
        <FloatingFiltersDrawer
          isOpen={isSidebarOpen}
          onOpenChange={setIsSidebarOpen}
          activeFiltersCount={section.activeFiltersCount}
          filters={section.filtersView}
          onFiltersChange={section.onFiltersChange}
          filtersConfig={filtersConfig}
          filtroUbicacion={false}
        />
      )}

      {/* ── Contenido ── */}
      {isLoading ? (
        <div className="flex items-center justify-center flex-1 text-sm text-gray-400">
          Cargando registros...
        </div>
      ) : viewMode === "kanban" ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          <div className="flex gap-3 p-4 h-full w-full">
            {mostrarProgramados && (
              <ProgramadosColumn
                records={programadosDelDia}
                fecha={fecha}
                now={now}
                onChangeDay={changeDay}
                orden={ordenColumnas.programado}
                onToggleOrden={() => toggleOrden("programado")}
              />
            )}
            {columnasVisibles.map((col) => (
              <KanbanColumn
                key={col.key}
                col={col}
                records={col.key === "terminado" ? byEstatus(col.key).filter((r) => isHoy(r.fecha_hora_terminado || r.fecha_hora_ingreso)) : byEstatus(col.key)}
                now={now}
                orden={ordenColumnas[col.key]}
                onToggleOrden={() => toggleOrden(col.key)}
              />
            ))}
          </div>
        </div>
      ) : viewMode === "table" ? (
        <div className="p-4">
          <TransportistasTable
            data={filtered}
            isLoading={isLoading}
          />
          <PaginationTransportistas
            actual_page={pagination.actual_page}
            records_on_page={pagination.records_on_page}
            total_pages={pagination.total_pages}
            total_records={pagination.total_records}
            limit={limit}
            onPageChange={handlePageChange}
          />
        </div>
      ) : (
        <div className="flex gap-4 items-start p-4">
          <aside className="w-72 shrink-0 hidden lg:block border border-slate-200 rounded-lg bg-white p-6 sticky top-[72px] shadow-sm max-h-[calc(100vh-100px)] overflow-y-auto">
            <FiltersPanel
              filters={section.filtersView}
              onFiltersChange={section.onFiltersChange}
              filtersConfig={filtersConfig}
              filtroUbicacion={false}
            />
          </aside>

          <div className="flex-1 min-w-0">
            {viewMode === "list" ? (
              <PhotoListView
                isLoading={isLoading}
                records={listRecords as any}
                externalFilters={section.filtersView}
                onExternalFiltersChange={section.onFiltersChange}
                modalActions={(record) => {
                  if (!record) return null;
                  return (
                    <Link
                      href={`/dashboard/accesos/transportista/${record.id}`}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors"
                    >
                      Ver detalle
                    </Link>
                  );
                }}
              />
            ) : (
              <PhotoGridView
                isLoading={isLoading}
                records={gridRecords}
                externalFilters={section.filtersView}
                onExternalFiltersChange={section.onFiltersChange}
                modalActions={(record) => {
                  if (!record) return null;
                  return (
                    <Link
                      href={`/dashboard/accesos/transportista/${record.id}`}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors"
                    >
                      Ver detalle
                    </Link>
                  );
                }}
              />
            )}
            <PaginationTransportistas
              actual_page={pagination.actual_page}
              records_on_page={pagination.records_on_page}
              total_pages={pagination.total_pages}
              total_records={pagination.total_records}
              limit={limit}
              onPageChange={handlePageChange}
            />
          </div>
        </div>
      )}

      <NuevoAccesoTransportistaModal
        open={modalNuevoOpen}
        onClose={() => setModalNuevoOpen(false)}
      />
      <RegistrarLlegadaPaseModal
        open={modalLlegadaOpen}
        onClose={() => setModalLlegadaOpen(false)}
      />
    </div>
  );
}
