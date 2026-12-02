"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IncidenciaDetalleConAcciones } from "@/components/incidencias/incidencia-detalle-acciones";
import { useIncidenciaById } from "@/hooks/Rondines/useIncidenciaById";
import Image from "next/image";
import dynamic from "next/dynamic";
import { ChevronRight, Search } from "lucide-react";
import GaleriaFotosModal, { type FotoGaleria } from "@/components/modals/galeria-fotos-modal";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ResizableLogSheet } from "@/components/ScriptLogs/ResizableLogSheet";
import { CopyableId } from "@/components/ScriptLogs/CopyableId";
import { ChipList, DetailField, DetailPanelHeader, DetailSection, DetailTabs } from "@/components/common/DetailPanel";
import { NO_IMAGE, PANEL_KEEP_OPEN_SELECTOR } from "@/components/common/SlideCarousel";
import { MapItem } from "@/components/table/rondines/recorridos/table";
import { useCrearIncidenciaDesdeRondin } from "@/hooks/Rondines/useCrearIncidenciaDesdeRondin";
import {
  AreaDetailPanel,
  ComentarioDetailPanel,
  ComentarioListItem,
  IncidenciaDetailPanel,
  IncidenciaListItem,
} from "./RondinPanelParts";

const MapView = dynamic(() => import("@/components/map-v2"), { ssr: false });

/** Atributo de las acciones que abren el panel: cambiar de rondin no lo cierra. */
export const RONDIN_PANEL_OPENER = "[data-rondin-eye]";
const EMPTY_MAP: MapItem[] = [];
const KEEP_OPEN_SELECTOR = `${RONDIN_PANEL_OPENER},${PANEL_KEEP_OPEN_SELECTOR}`;

const ESTATUS_BADGE: Record<string, { label: string; className: string }> = {
  realizado: { label: "Realizado", className: "bg-green-100 text-green-700 border-green-200 hover:bg-green-100" },
  en_proceso: { label: "En proceso", className: "bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-100" },
  programado: { label: "Programado", className: "bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-100" },
  cerrado: { label: "Cerrado", className: "bg-slate-50 text-slate-500 border-slate-200 ring-1 ring-slate-300/50 hover:bg-slate-50" },
  cancelado: { label: "Cancelado", className: "bg-red-100 text-red-700 border-red-200 hover:bg-red-100" },
};

// Datos fijos del rondin, en el orden en que se muestran (la etiqueta del backend se compara en mayusculas).
const DETAIL_FIELDS = [
  { label: "Ubicación", match: ["UBICACIÓN", "UBICACION"] },
  { label: "Realizado por", match: ["REALIZADO"] },
  { label: "Inicio", match: ["INICIO"] },
  { label: "Finalización", match: ["FINALIZACIÓN", "FINALIZACION"] },
  { label: "Duración", match: ["DURACIÓN", "DURACION"] },
  { label: "Áreas inspeccionadas", match: ["ÁREAS INSPECCIONADAS", "AREAS INSPECCIONADAS"] },
];
// Etiquetas que ya se pintan arriba y no deben repetirse como "extras".
const EXCLUDED_EXTRAS = [...DETAIL_FIELDS.flatMap((f) => f.match), "TIPO", "ÁREA", "AREA"];

const hasValue = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== "");
const labelOf = (item: any) => String(item?.label ?? "").toUpperCase();
const asList = (...candidates: unknown[]) => {
  const found = candidates.find((c) => Array.isArray(c) && c.length > 0);
  return (found as any[]) ?? [];
};

type MainTab = "generales" | "areas" | "imagenes";

interface Props {
  record: any | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mapData?: MapItem[];
  /** Acciones extra del encabezado (ej. imprimir); recibe el registro si es funcion. */
  action?: React.ReactNode | ((record: any) => React.ReactNode);
  /** Panel al lado (p. ej. lista de rondines a la izquierda): ancho fijo de este panel y su callback de arrastre. */
  sideWidth?: number | null;
  onSideResize?: (width: number) => void;
  /** Avisa cuando la incidencia se abre al lado (pantalla en 3), para que el panel de la izquierda se aparte. */
  onSplitChange?: (dividido: boolean) => void;
  /** Con la incidencia al lado, anchos (px) del rondin y de la incidencia, para que otro panel a la izquierda ocupe el resto. */
  onSplitWidths?: (rondin: number, incidencia: number) => void;
}

// Panel lateral con el detalle de una bitacora de rondin. Igual que el de usuarios:
// ResizableLogSheet + DetailPanelHeader + secciones; el contenido se remonta por registro.
const tercioPantalla = () => (typeof window === "undefined" ? 0 : Math.max(420, Math.round(window.innerWidth / 3)));

export function RondinPanel({ record, open, onOpenChange, mapData, action, sideWidth = null, onSideResize, onSplitChange, onSplitWidths }: Props) {
  // Con la incidencia abierta al lado la pantalla se divide: tabla | rondin | incidencia.
  // Cada panel arranca en 1/3 y se redimensiona arrastrando su borde izquierdo.
  const [dividido, setDividido] = useState(false);
  const [anchoRondin, setAnchoRondin] = useState(0);
  const [anchoInc, setAnchoInc] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);
  // Estable: el efecto del contenido depende de esta funcion y, si cambiara en cada render,
  // reiniciaria los anchos a 1/3 en cada movimiento del arrastre (no dejaba redimensionar).
  const alDividir = useCallback((d: boolean) => {
    if (d) {
      setAnchoRondin(tercioPantalla());
      setAnchoInc(tercioPantalla());
    }
    setDividido(d);
    onSplitChange?.(d);
  }, [onSplitChange]);
  useEffect(() => {
    if (dividido) onSplitWidths?.(anchoRondin, anchoInc);
  }, [dividido, anchoRondin, anchoInc, onSplitWidths]);
  return (
    <ResizableLogSheet
      open={open && !!record}
      onOpenChange={(o) => { if (!o) { setDividido(false); onSplitChange?.(false); } onOpenChange(o); }}
      title="Detalle del rondín"
      keepOpenSelector={KEEP_OPEN_SELECTOR}
      forcedWidth={dividido ? anchoRondin : sideWidth}
      rightOffset={dividido ? anchoInc : 0}
      onForcedResize={dividido ? setAnchoRondin : (onSideResize ?? setAnchoRondin)}
      onDraggingChange={setArrastrando}
      suspendTransition={arrastrando}
    >
      {record && (
        <RondinPanelContent
          key={record.id ?? record.folio}
          record={record}
          mapData={mapData ?? EMPTY_MAP}
          onDividido={alDividir}
          anchoInc={anchoInc}
          onAnchoInc={setAnchoInc}
          onArrastrando={setArrastrando}
          action={typeof action === "function" ? action(record) : action}
        />
      )}
    </ResizableLogSheet>
  );
}

function RondinPanelContent({
  record,
  mapData,
  action,
  onDividido,
  anchoInc,
  onAnchoInc,
  onArrastrando,
}: {
  record: any;
  mapData: MapItem[];
  action?: React.ReactNode;
  anchoInc: number;
  onAnchoInc: (w: number) => void;
  onArrastrando: (d: boolean) => void;
  /** Avisa al contenedor que la incidencia esta abierta al lado (pantalla en 3). */
  onDividido: (dividido: boolean) => void;
}) {
  // Una sola pagina larga: los tabs son anclas. mainTab solo marca la seccion visible.
  const [mainTab, setMainTab] = useState<MainTab>("generales");
  const scrollRef = useRef<HTMLDivElement>(null);
  const secRefs = useRef<Record<MainTab, HTMLElement | null>>({ generales: null, areas: null, imagenes: null });
  const areaDetailRef = useRef<HTMLDivElement>(null);
  // Alto visible del scroll: la ultima seccion (corta) lo usa como altura minima para que su
  // ancla pueda llegar al borde superior.
  const [viewH, setViewH] = useState(0);
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const measure = () => setViewH(Math.max(0, box.clientHeight - 32));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  const scrollToSection = (t: MainTab) => {
    setMainTab(t);
    secRefs.current[t]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const onScrollSections = () => {
    const box = scrollRef.current;
    if (!box) return;
    const top = box.getBoundingClientRect().top + 24;
    let current: MainTab = "generales";
    (["generales", "areas", "imagenes"] as MainTab[]).forEach((t) => {
      const el = secRefs.current[t];
      if (el && el.getBoundingClientRect().top <= top) current = t;
    });
    // Al llegar al fondo, la ultima seccion cuenta aunque sea corta.
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4) current = "imagenes";
    setMainTab((prev) => (prev === current ? prev : current));
  };
  const [activeTab, setActiveTab] = useState<"incidencias" | "comentarios">("comentarios");
  const [areaSearch, setAreaSearch] = useState("");
  const [selectedAreaIdx, setSelectedAreaIdx] = useState(0);
  const [selectedIncidencia, setSelectedIncidencia] = useState<any>(null);
  const [selectedComentario, setSelectedComentario] = useState<any>(null);
  // Evidencias que se abren en el visor (lightbox); vacio = cerrado.
  const [gallery, setGallery] = useState<{ fotos: FotoGaleria[]; index: number } | null>(null);

  const raw = record.rawData ?? {};
  const detailsList: any[] = record.modalDetailsList || [];
  // Url de la incidencia creada desde este panel, por posicion en el rondin (hasta que se refresque el detalle).
  const [vinculadas, setVinculadas] = useState<Record<number, string>>({});
  const crearIncidencia = useCrearIncidenciaDesdeRondin();
  // Panel de la incidencia creada (la misma vista del listado de Incidencias).
  const [incidenciaVerId, setIncidenciaVerId] = useState("");
  const incidenciaVer = useIncidenciaById(incidenciaVerId);
  // Con la incidencia abierta la pantalla se divide en 3: tabla | incidencia | rondin.
  const incidenciaAbierta = !!incidenciaVerId && !!incidenciaVer.data;
  const tercio = tercioPantalla();
  useEffect(() => { onDividido(incidenciaAbierta); }, [incidenciaAbierta, onDividido]);
  const abrirIncidenciaCreada = (url: string) => setIncidenciaVerId(url.split("/").filter(Boolean).pop() || "");
  const incidencias = asList(raw.incidencias, record.incidencias).map((it: any, i: number) => ({
    ...it,
    __index: i,
    url_incidencia_bitacora: vinculadas[i] ?? it?.url_incidencia_bitacora,
  }));
  const comentarios = asList(raw.comentarios_generales, record.comentarios_generales);
  const areaDeIncidencia = (it: any): string =>
    String(
      (Array.isArray(it?.area_incidente) ? it.area_incidente[0] : it?.area_incidente) ||
        (Array.isArray(it?.nombre_area_salida) ? it.nombre_area_salida[0] : it?.nombre_area_salida) ||
        "",
    ).trim();
  // Incidencias agrupadas por area; las que no traen area son de nivel rondin.
  const incidenciasPorArea = incidencias.reduce((acc: Record<string, any[]>, it: any) => {
    const key = areaDeIncidencia(it);
    (acc[key] = acc[key] || []).push(it);
    return acc;
  }, {});

  const areas = (raw.areas || record.areas || []).map((a: any) => ({
    nombre: a?.area || a?.detalle?.area || a?.rondin_area || "",
    hora: a?.detalle?.hora_de_check || "",
    img: a?.foto_default_area?.file_url || a?.detalle?.fotos?.[0]?.file_url || a?.foto_area?.[0]?.file_url || "/sin_imagen.png",
    fotos: a?.detalle?.fotos || a?.foto_area || [],
    foto_default_area: a?.foto_default_area || null,
    // Las incidencias del rondin que son de esta area tienen prioridad (traen el boton de crear/ver);
    // si no hay, las del detalle del check.
    incidencias: (() => {
      const nombre = String(a?.area || a?.detalle?.area || a?.rondin_area || "").trim();
      const delRondin = nombre ? incidenciasPorArea[nombre] || [] : [];
      return delRondin.length ? delRondin : a?.detalle?.incidencias || [];
    })(),
    comentarios: a?.detalle?.comentarios || a?.comentario_check || "",
    url_inspeccion: a?.detalle?.url_inspeccion || "",
    tiempo_traslado: a?.detalle?.tiempo_traslado ?? "",
    checks_data: a?.checks_data ?? [],
    raw: a,
  }));
  const inspected = areas.filter((a: any) => a.hora).length;
  const progress = areas.length > 0 ? Math.round((inspected / areas.length) * 100) : 0;
  const filteredAreas = areas
    .map((a: any, idx: number) => ({ a, idx }))
    .filter(({ a }: any) => a.nombre?.toLowerCase().includes(areaSearch.toLowerCase()));
  const currentArea = areas[selectedAreaIdx] ?? null;

  // Fotos de todo el rondin, cada una con el indice de su area (pestaña Imágenes).
  const allPhotos = areas.flatMap((a: any, idx: number) =>
    (a.fotos || [])
      .filter((f: any) => f?.file_url?.startsWith("https://"))
      .map((f: any) => ({ url: f.file_url as string, name: (f.file_name || "Foto") as string, area: a.nombre as string, idx })),
  );

  // Mapa 1: recorrido diseñado (todas las areas con coordenadas).
  const designedMap = useMemo(() => mapData, [mapData]);
  // Mapa 2: recorrido realizado = donde se hizo cada check (geolocalizacion del
  // registro del check, tomada del dispositivo), en el orden en que se inspeccionaron.
  // Si el check no guardo ubicacion, no se pinta (no se usa la del area).
  const executedMap = useMemo(() => {
    const byName = new Map(mapData.map((m: any) => [m.nombre_area, m]));
    return areas
      .filter((a: any) => a.hora && a.raw?.geolocation_check)
      .sort((x: any, y: any) => String(x.hora).localeCompare(String(y.hora)))
      .map((a: any) => ({
        ...((byName.get(a.nombre) as any) ?? { id: a.nombre, nombre_area: a.nombre }),
        id: a.nombre,
        geolocation_area: a.raw.geolocation_check,
        foto_area: [{ file_name: "", file_url: a.fotos?.[0]?.file_url || NO_IMAGE }],
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapData, record]);

  const estatus = ESTATUS_BADGE[raw.estatus_recorrido ?? ""];
  const folio = record.folio ?? raw.folio ?? "";
  const findDetail = (match: string[]) => detailsList.find((d) => match.some((m) => labelOf(d).includes(m)))?.value;
  const extras = detailsList.filter(
    (d) => hasValue(d.value) && !EXCLUDED_EXTRAS.some((m) => labelOf(d).includes(m)),
  );

  const resetDetail = () => {
    setSelectedIncidencia(null);
    setSelectedComentario(null);
  };
  const goToArea = (idx: number) => {
    setSelectedAreaIdx(idx);
    resetDetail();
    // Lleva al detalle del area elegida (se monta tras el cambio de estado).
    setTimeout(() => areaDetailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  // Clic en un punto del mapa realizado: galeria con las fotos de esa area; sin fotos, la va a su pestaña.
  const openAreaFromMap = (id: string | number) => {
    const idx = areas.findIndex((a: any) => a.nombre === id);
    if (idx < 0) return;
    const urls = (areas[idx].fotos || []).map((f: any) => f.file_url).filter(Boolean);
    if (urls.length > 0) showImages(urls);
    else goToArea(idx);
  };
  // Cualquier foto abre la galeria con TODAS las fotos del recorrido (cada una con su area
  // de marca de agua), posicionada en la que se pidio. Las evidencias que no son fotos de
  // area (p. ej. de incidencias) se agregan al final.
  const showImages = (urls: string[], index = 0) => {
    const target = urls[index];
    const base: FotoGaleria[] = allPhotos.map((p: any) => {
      const a = areas[p.idx];
      return {
        file_url: p.url,
        file_name: p.name,
        grupo: p.area,
        info: a && {
          campos: [
            { label: "Área", value: a.nombre },
            { label: "Hora del check", value: a.hora },
            { label: "Tiempo de traslado", value: a.tiempo_traslado !== "" ? `${a.tiempo_traslado} min` : "" },
            { label: "Realizado por", value: raw.asignado_a || "Guardia en turno" },
          ],
          comentarios: a.comentarios,
          incidencias: (a.incidencias || []).length,
        },
      };
    });
    const known = new Set(base.map((f) => f.file_url));
    const extras: FotoGaleria[] = urls
      .filter((u) => u && !known.has(u))
      .map((u, i) => ({ file_url: u, file_name: `Evidencia ${i + 1}`, grupo: "Incidencias" }));
    const fotos = [...base, ...extras];
    const start = fotos.findIndex((f) => f.file_url === target);
    setGallery({ fotos, index: Math.max(start, 0) });
  };
  const areaForPanel = currentArea && {
    ...currentArea,
    asignado_a: raw.asignado_a || "Guardia en turno",
    estatus_recorrido: raw.estatus_recorrido || "",
    folio_rondin: folio,
  };

  return (
    <div className="flex flex-col h-full">
      <DetailPanelHeader
        title={record.title}
        subtitle={["Detalle del rondín", record.visit_type].filter(Boolean).join(" · ")}
        ids={folio ? <CopyableId id={String(folio)} label="Folio" /> : null}
        badges={
          <>
            {estatus && <Badge className={estatus.className}>{estatus.label}</Badge>}
            <Badge
              className={
                incidencias.length > 0
                  ? "bg-red-100 text-red-700 border-red-200 hover:bg-red-100"
                  : "bg-green-100 text-green-700 border-green-200 hover:bg-green-100"
              }
            >
              {incidencias.length > 0
                ? `${incidencias.length} incidencia${incidencias.length > 1 ? "s" : ""}`
                : "Sin incidencias"}
            </Badge>
          </>
        }
        badgeActions={action}
        tabs={
      <DetailTabs
        tabs={[
          { key: "generales", label: "Generales" },
          { key: "areas", label: "Áreas Inspeccionadas", count: areas.length },
          { key: "imagenes", label: "Imágenes", count: allPhotos.length },
        ]}
        value={mainTab}
        onChange={scrollToSection}
      />
        }
      />

      <div ref={scrollRef} onScroll={onScrollSections} className="flex-1 overflow-auto p-4 space-y-4 bg-slate-100">

        {/* Generales */}
        <section ref={(el) => { secRefs.current.generales = el; }} className="space-y-4 scroll-mt-2">
            <DetailSection title="Datos del rondín">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DETAIL_FIELDS.map(({ label, match }) => (
                  <DetailField
                    key={label}
                    label={label}
                    value={
                      (label === "Realizado por"
                        ? findDetail(match) || raw.asignado_a
                        : findDetail(match)) as React.ReactNode
                    }
                  />
                ))}
                {extras.map((item, i) => (
                  <DetailField
                    key={i}
                    label={item.label}
                    className={Array.isArray(item.value) ? "sm:col-span-2" : undefined}
                    value={Array.isArray(item.value) ? <ChipList values={item.value} /> : item.value}
                  />
                ))}
              </dl>
            </DetailSection>

            <DetailSection title="Mapas del recorrido">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <MapCard title="Recorrido diseñado" count={designedMap.length}>
                  <MapView map_data={designedMap} areas={record.areas || []} spread numbered />
                </MapCard>
                <MapCard
                  title="Rondín realizado"
                  count={executedMap.length}
                  empty="Aún no hay áreas inspeccionadas con ubicación"
                >
                  <MapView map_data={executedMap} areas={record.areas || []} spread numbered onMarkerClick={openAreaFromMap} />
                </MapCard>
              </div>
              <MissingGeoNotice mapData={mapData} />
            </DetailSection>

        {selectedIncidencia ? (
          <DetailBlock>
            <IncidenciaDetailPanel
              item={incidencias[selectedIncidencia.__index] ?? selectedIncidencia}
              creando={crearIncidencia.isPending}
              onVerIncidencia={abrirIncidenciaCreada}
              onCrear={
                record.id
                  ? () =>
                      crearIncidencia.mutate(
                        {
                          recordId: String(record.id),
                          index: selectedIncidencia.__index,
                          fecha: selectedIncidencia.fecha_hora_incidente ?? selectedIncidencia.fecha_hora_incidente_bitacora ?? "",
                          comentario: selectedIncidencia.comentarios ?? selectedIncidencia.comentario_incidente_bitacora ?? "",
                        },
                        { onSuccess: (url) => setVinculadas((v) => ({ ...v, [selectedIncidencia.__index]: url })) },
                      )
                  : undefined
              }
              onBack={() => resetDetail()}
              onSetImage={(url) => showImages([url])}
            />
          </DetailBlock>
        ) : selectedComentario ? (
          <DetailBlock>
            <ComentarioDetailPanel item={selectedComentario} onBack={() => resetDetail()} />
          </DetailBlock>
        ) : (
          <DetailSection title="Seguimiento">
            <DetailTabs
              tabs={[
                { key: "comentarios", label: "Comentarios", count: comentarios.length },
                { key: "incidencias", label: "Incidencias", count: incidencias.length },
              ]}
              value={activeTab}
              onChange={setActiveTab}
            />
            <div className="pt-3">
              {activeTab === "incidencias" ? (
                incidencias.length === 0 ? (
                  <EmptyText>Sin incidencias registradas</EmptyText>
                ) : (
                  [
                    ...(incidenciasPorArea[""]?.length ? [""] : []),
                    ...areas.map((a: any) => a.nombre).filter((n: string) => incidenciasPorArea[n]?.length),
                    ...Object.keys(incidenciasPorArea).filter(
                      (n) => n && !areas.some((a: any) => a.nombre === n),
                    ),
                  ].map((nombreArea: string) => (
                    <div key={nombreArea || "__rondin"} className="mb-4 last:mb-0">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-2">
                        {nombreArea || "Nivel rondín"}
                        <span className="ml-1 text-slate-400">({incidenciasPorArea[nombreArea].length})</span>
                      </p>
                      {incidenciasPorArea[nombreArea].map((item: any, i: number) => (
                        <IncidenciaListItem
                          key={item.id || `${nombreArea}-${i}`}
                          item={item}
                          onClick={() => setSelectedIncidencia(item)}
                        />
                      ))}
                    </div>
                  ))
                )
              ) : comentarios.length === 0 ? (
                <EmptyText>Sin comentarios registrados</EmptyText>
              ) : (
                comentarios.map((item: any, i: number) => (
                  <button key={i} type="button" className="block w-full text-left mb-3 last:mb-0" onClick={() => setSelectedComentario(item)}>
                    <ComentarioListItem item={item} />
                  </button>
                ))
              )}
            </div>
          </DetailSection>
        )}
        </section>

        {/* Áreas inspeccionadas */}
        <section ref={(el) => { secRefs.current.areas = el; }} className="space-y-4 scroll-mt-2">
            <DetailSection title={`Áreas inspeccionadas ${inspected}/${areas.length}`}>
              <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden mb-3">
                <div className="h-full bg-blue-500 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
              </div>
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 mb-3">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  placeholder="Buscar área..."
                  value={areaSearch}
                  onChange={(e) => setAreaSearch(e.target.value)}
                  className="text-xs bg-transparent outline-none text-slate-700 placeholder:text-slate-400 w-full"
                />
              </div>
              {filteredAreas.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-3">Sin áreas registradas</p>
              ) : (
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredAreas.map(({ a, idx }: any) => (
                    <AreaItem key={idx} area={a} selected={idx === selectedAreaIdx} onClick={() => goToArea(idx)} />
                  ))}
                </ul>
              )}
            </DetailSection>

            {areaForPanel && (
              <>
                <div ref={areaDetailRef} className="scroll-mt-2">
                <DetailBlock>
                  <AreaDetailPanel
                    key={`${selectedAreaIdx}-${areaForPanel.nombre}`}
                    area={areaForPanel}
                    onSetImage={(url) => showImages([url])}
                    onSelectIncidencia={(inc) => setSelectedIncidencia(inc)}
                    rondinId={record.id ? String(record.id) : undefined}
                    onVerIncidencia={abrirIncidenciaCreada}
                    onCrearIncidencia={
                      record.id
                        ? (inc: any) =>
                            crearIncidencia.mutate(
                              {
                                recordId: String(record.id),
                                index: inc.__index,
                                fecha: inc.fecha_hora_incidente ?? inc.fecha_hora_incidente_bitacora ?? "",
                                comentario: inc.comentarios ?? inc.comentario_incidente_bitacora ?? "",
                              },
                              { onSuccess: (url) => setVinculadas((v) => ({ ...v, [inc.__index]: url })) },
                            )
                        : undefined
                    }
                    creandoIncidencia={crearIncidencia.isPending ? (crearIncidencia.variables?.index ?? null) : null}
                  />
                </DetailBlock>
                </div>
                <DetailSection title={`Fotos de la inspección (${currentArea.fotos.length})`}>
                  {currentArea.fotos.length === 0 ? (
                    <EmptyText>Esta área no tiene fotos</EmptyText>
                  ) : (
                    <PhotoGrid
                      photos={currentArea.fotos.map((f: any) => ({ url: f.file_url, name: f.file_name || "Foto" }))}
                      onClick={(_, i) => showImages(currentArea.fotos.map((f: any) => f.file_url), i)}
                    />
                  )}
                </DetailSection>
              </>
            )}
        </section>

        {/* Imágenes */}
        <section ref={(el) => { secRefs.current.imagenes = el; }} className="space-y-4 scroll-mt-2 pt-2" style={{ minHeight: viewH }}>
          <DetailSection title={`Imágenes del recorrido (${allPhotos.length})`}>
            {allPhotos.length === 0 ? (
              <EmptyText>Este rondín no tiene imágenes</EmptyText>
            ) : (
              <PhotoGrid
                photos={allPhotos.map((p: any) => ({ url: p.url, name: p.name, caption: p.area }))}
                onClick={(_, i) => showImages(allPhotos.map((p: any) => p.url), i)}
              />
            )}
          </DetailSection>
        </section>
      </div>

      <IncidenciaDetalleConAcciones
        incidencia={incidenciaVer.data ?? null}
        open={incidenciaAbierta}
        onOpenChange={(o) => { if (!o) setIncidenciaVerId(""); }}
        lateral={{ rightOffset: 0, width: anchoInc || tercio, onResize: onAnchoInc, onDraggingChange: onArrastrando }}
      />

      <GaleriaFotosModal
        open={!!gallery}
        onClose={() => setGallery(null)}
        fotos={gallery?.fotos ?? []}
        initialIndex={gallery?.index}
      />
    </div>
  );
}

function AreaItem({ area, onClick, selected }: { area: any; onClick: () => void; selected?: boolean }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "w-full flex items-center gap-2.5 rounded-md border bg-white p-2 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors",
          selected ? "border-blue-500 ring-1 ring-blue-500 bg-blue-50/40" : "border-slate-200",
        )}
      >
        <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 bg-slate-200 relative">
          <Image
            src={area.img}
            alt={area.nombre}
            fill
            className="object-cover"
            onError={(e) => ((e.target as HTMLImageElement).src = NO_IMAGE)}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-700 truncate">{area.nombre}</p>
          {area.hora ? (
            <p className="text-[10px] text-slate-500">{area.hora}</p>
          ) : (
            <p className="text-[10px] text-red-500 font-bold">Sin inspección</p>
          )}
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
      </button>
    </li>
  );
}

function MissingGeoNotice({ mapData }: { mapData: MapItem[] }) {
  const missing = mapData.filter(
    (item: any) =>
      !item.geolocation_area || (item.geolocation_area.latitude === 0 && item.geolocation_area.longitude === 0),
  );
  if (missing.length === 0) return null;
  return (
    <div className="mt-3 px-2 py-1.5 bg-red-50 border border-red-100 rounded-lg">
      <p className="text-[10px] font-bold text-red-500 uppercase tracking-wide mb-0.5">⚠ Geolocalización no disponible</p>
      <p className="text-[10px] text-red-400 leading-snug">
        {missing.map((a: any) => a.nombre_area || a.nombre || "Área sin nombre").join(", ")}
      </p>
    </div>
  );
}

const DetailBlock = ({ children }: { children: React.ReactNode }) => (
  <section className="rounded-md border border-slate-200 bg-white overflow-hidden">{children}</section>
);

const EmptyText = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm text-slate-400 italic text-center py-6">{children}</p>
);

function MapCard({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-slate-600">
        {title} <span className="font-normal text-slate-400">· {count} punto{count === 1 ? "" : "s"}</span>
      </p>
      <div className="h-64 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
        {count === 0 ? (
          <div className="h-full flex items-center justify-center px-4 text-center text-xs text-slate-400">
            {empty ?? "Sin ubicaciones para mostrar"}
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function PhotoGrid({
  photos,
  onClick,
}: {
  photos: { url: string; name: string; caption?: string }[];
  onClick: (photo: { url: string; name: string }, index: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
      {photos.map((p, i) => (
        <button
          key={`${p.url}-${i}`}
          type="button"
          onClick={() => onClick(p, i)}
          className="group relative aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-100 hover:ring-2 hover:ring-blue-400 transition-all"
        >
          <Image
            src={p.url}
            alt={p.name}
            fill
            className="object-cover"
            onError={(e) => ((e.target as HTMLImageElement).src = NO_IMAGE)}
          />
          {p.caption && (
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 py-1 text-left text-[10px] font-semibold text-white truncate">
              {p.caption}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
