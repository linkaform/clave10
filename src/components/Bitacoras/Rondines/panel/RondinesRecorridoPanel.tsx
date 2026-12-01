"use client";

import { useState } from "react";
import { AlertTriangle, ChevronRight, Clock, ExternalLink, Loader2, MapPin } from "lucide-react";
import { ResizableLogSheet } from "@/components/ScriptLogs/ResizableLogSheet";
import { DetailPanelHeader, DetailSection } from "@/components/common/DetailPanel";
import { Badge } from "@/components/ui/badge";
import { useGetListRondines } from "@/hooks/Rondines/useGetListRecorridos";
import { useSelectedLocationsStore } from "@/store/useSelectedLocationsStore";
import { mapRondinBitacoraList } from "@/mappers/rondin.bitacora.list.mapper";
import { RondinPanel } from "./RondinPanel";
import { ImprimirRondinButton } from "./ImprimirRondinButton";
import { BackButton } from "./RondinPanelParts";

/** Cuantos rondines recientes se piden al abrir el panel. */
export const RONDINES_PANEL_LIMITE = 25;

const ESTATUS_STYLE: Record<string, string> = {
  realizado: "bg-green-50 text-green-700 border-green-200",
  en_proceso: "bg-blue-50 text-blue-700 border-blue-200",
  programado: "bg-purple-50 text-purple-700 border-purple-200",
  cancelado: "bg-red-50 text-red-700 border-red-200",
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nombre del recorrido del que se listan los rondines. */
  recorrido: string;
}

/**
 * Panel lateral con los ultimos rondines de un recorrido. Al elegir uno se abre el panel de
 * detalle del rondin (RondinPanel); desde ahi se puede volver a la lista. El boton del
 * encabezado abre la pantalla completa de Rondines en una pestaña nueva.
 */
const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Resumen del rondin con los datos que ya trae la lista (sin pedir nada mas al back). */
function ChipsRondin({ r }: { r: any }) {
  // El back guarda "3/3" (inspeccionadas/total); en registros viejos puede venir solo el numero.
  const par = String(r.cantidad_areas_inspeccionadas ?? "").match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);
  const hechas = par ? Number(par[1]) : num(r.cantidad_areas_inspeccionadas);
  const total = par ? Number(par[2]) : Array.isArray(r.areas) ? r.areas.length : 0;
  const incidencias = Array.isArray(r.incidencias) ? r.incidencias.length : 0;
  const avance = String(r.porcentaje_avance ?? "").replace("%", "");
  const chip = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className={`${chip} bg-slate-50 text-slate-600 border-slate-200`}>
        <MapPin className="w-3 h-3" />
        Áreas {hechas}{total ? `/${total}` : ""}
      </span>
      {avance !== "" && (
        <span className={`${chip} bg-blue-50 text-blue-600 border-blue-100`}>{num(avance)}% avance</span>
      )}
      {r.duracion_rondin ? (
        <span className={`${chip} bg-slate-50 text-slate-600 border-slate-200`}>
          <Clock className="w-3 h-3" />
          {r.duracion_rondin} min
        </span>
      ) : null}
      <span
        className={`${chip} ${incidencias ? "bg-red-50 text-red-600 border-red-100" : "bg-green-50 text-green-600 border-green-100"}`}
      >
        <AlertTriangle className="w-3 h-3" />
        {incidencias ? `${incidencias} incidencia${incidencias > 1 ? "s" : ""}` : "Sin incidencias"}
      </span>
    </div>
  );
}

export function RondinesRecorridoPanel({ open, onOpenChange, recorrido }: Props) {
  const { selectedLocations } = useSelectedLocationsStore();
  const [seleccionado, setSeleccionado] = useState<any | null>(null);
  // Con un rondin abierto la pantalla se divide: lista (izquierda) | rondin (derecha).
  const [anchoRondin, setAnchoRondin] = useState(0);
  const [anchoLista, setAnchoLista] = useState(0);
  const [incidenciaAbierta, setIncidenciaAbierta] = useState(false);
  // Con la incidencia abierta son 3 paneles: lista | rondin | incidencia; la lista ocupa lo que queda.
  const [anchosSplit, setAnchosSplit] = useState({ rondin: 0, inc: 0 });
  const [arrastrando, setArrastrando] = useState(false);

  const { listRondines, totalRondines, isLoadingListRondines } = useGetListRondines(
    open || !!seleccionado,
    "",
    "",
    RONDINES_PANEL_LIMITE,
    0,
    selectedLocations,
    [{ key: "nombre_recorrido", values: [recorrido], exact: true }],
  );
  const rondines = listRondines ?? [];

  const abrirPantalla = () =>
    window.open(
      `/dashboard/rondines?tab=rondines&recorrido=${encodeURIComponent(recorrido)}`,
      "_blank",
      "noopener",
    );

  const ver = (r: any) => {
    if (!seleccionado) {
      const w = window.innerWidth;
      const lista = Math.max(420, Math.round(w * 0.36));
      setAnchoLista(lista);
      setAnchoRondin(Math.max(420, w - lista));
    }
    setSeleccionado(mapRondinBitacoraList(r, { id: r.id, folio: r.folio }));
  };
  const cerrarDetalle = () => {
    setSeleccionado(null);
    setIncidenciaAbierta(false);
  };

  return (
    <>
      <ResizableLogSheet
        open={open}
        onOpenChange={onOpenChange}
        title="Rondines del recorrido"
        keepOpenSelector="[data-rondines-opener]"
        forcedWidth={
          seleccionado
            ? incidenciaAbierta
              ? Math.max(280, window.innerWidth - anchosSplit.rondin - anchosSplit.inc)
              : anchoLista
            : null
        }
        rightOffset={seleccionado ? (incidenciaAbierta ? anchosSplit.rondin + anchosSplit.inc : anchoRondin) : 0}
        onForcedResize={incidenciaAbierta ? () => {} : setAnchoLista}
        onDraggingChange={setArrastrando}
        suspendTransition={arrastrando}
      >
        <div className="flex flex-col h-full">
          <DetailPanelHeader
            title={recorrido || "Rondines"}
            subtitle={`Últimos ${RONDINES_PANEL_LIMITE} rondines del recorrido`}
            badgeActions={
              <button
                type="button"
                onClick={abrirPantalla}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-all shadow-sm"
              >
                <ExternalLink className="w-4 h-4" />
                Abrir en pantalla de Rondines
              </button>
            }
            badges={<Badge variant="outline">{isLoadingListRondines ? "…" : `${rondines.length} mostrados`}</Badge>}
          />
          <div className="flex-1 overflow-auto p-4 space-y-4 bg-slate-100">
            <DetailSection title={`Rondines${totalRondines > rondines.length ? ` (${rondines.length} de ${totalRondines})` : ""}`}>
              {isLoadingListRondines ? (
                <div className="flex items-center justify-center py-8 text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : rondines.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">Este recorrido aún no tiene rondines</p>
              ) : (
                <ul className="space-y-2">
                  {rondines.map((r: any) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => ver(r)}
                        className={`w-full flex flex-col gap-2 rounded-md border bg-white p-3 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors ${seleccionado?.id === r.id ? "border-blue-500 ring-1 ring-blue-500 bg-blue-50/40" : "border-slate-200"}`}
                      >
                        <div className="flex w-full items-center gap-3">
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 text-xs font-bold border border-blue-100 shrink-0">
                              {r.folio}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-slate-700 truncate">
                                {r.fecha_hora_inicio || r.fecha_hora_programada_inicio || "Sin fecha"}
                              </p>
                              <p className="text-xs text-slate-400 truncate">{r.asignado_a || "Responsable en turno"}</p>
                            </div>
                            <span
                              className={`inline-flex items-center px-2.5 rounded-full text-xs font-semibold border capitalize shrink-0 ${
                                ESTATUS_STYLE[String(r.estatus_recorrido).toLowerCase()] ?? "bg-slate-50 text-slate-500 border-slate-200"
                              }`}
                            >
                              {String(r.estatus_recorrido ?? "").replace(/_/g, " ")}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                        </div>
                        <ChipsRondin r={r} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </DetailSection>
          </div>
        </div>
      </ResizableLogSheet>

      <RondinPanel
        record={seleccionado}
        open={!!seleccionado}
        onOpenChange={(o) => {
          // Cierra solo el detalle; la lista se queda abierta.
          if (!o) cerrarDetalle();
        }}
        sideWidth={anchoRondin}
        onSideResize={(w) => {
          // Arrastrar el borde del rondin reparte el espacio con la lista.
          setAnchoRondin(w);
          setAnchoLista(Math.max(420, window.innerWidth - w));
        }}
        onSplitChange={setIncidenciaAbierta}
        onSplitWidths={(r, i) => setAnchosSplit((a) => (a.rondin === r && a.inc === i ? a : { rondin: r, inc: i }))}
        action={
          <>
            <ImprimirRondinButton rondin={seleccionado} />
            <BackButton onClick={cerrarDetalle} label="Volver a la lista" />
          </>
        }
        mapData={
          seleccionado?.rawData?.map_data ??
          seleccionado?.areas?.flatMap((a: any) =>
            a.detalle?.fotos?.length > 0
              ? [{ id: a.area, nombre_area: a.area, geolocation_area: { latitude: 0, longitude: 0 } }]
              : [],
          ) ??
          []
        }
      />
    </>
  );
}
