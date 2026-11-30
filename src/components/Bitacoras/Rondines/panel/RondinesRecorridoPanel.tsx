"use client";

import { useState } from "react";
import { ChevronRight, ExternalLink, Loader2 } from "lucide-react";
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
export function RondinesRecorridoPanel({ open, onOpenChange, recorrido }: Props) {
  const { selectedLocations } = useSelectedLocationsStore();
  const [seleccionado, setSeleccionado] = useState<any | null>(null);
  // Con un rondin abierto la pantalla se divide: lista (izquierda) | rondin (derecha).
  const [anchoRondin, setAnchoRondin] = useState(0);
  const [anchoLista, setAnchoLista] = useState(0);
  const [incidenciaAbierta, setIncidenciaAbierta] = useState(false);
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
        open={open && !(seleccionado && incidenciaAbierta)}
        onOpenChange={onOpenChange}
        title="Rondines del recorrido"
        keepOpenSelector="[data-rondines-opener]"
        forcedWidth={seleccionado ? anchoLista : null}
        rightOffset={seleccionado ? anchoRondin : 0}
        onForcedResize={setAnchoLista}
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
                        className={`w-full flex items-center gap-3 rounded-md border bg-white p-3 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors ${seleccionado?.id === r.id ? "border-blue-500 ring-1 ring-blue-500 bg-blue-50/40" : "border-slate-200"}`}
                      >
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
