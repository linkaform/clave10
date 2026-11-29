"use client";

import Image from "next/image";
import { useState } from "react";
import { useInspeccion } from "@/hooks/Rondines/useInspeccion";
import { ArrowLeft, Calendar, Camera, ChevronRight, ExternalLink, FilePlus2, FileText, Link2, Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** Boton "Volver" de los detalles del panel: pill azul, bien visible. */
export function BackButton({ onClick, label = "Volver", className }: { onClick: () => void; label?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 shadow-sm transition-colors ${className ?? ""}`}
    >
      <ArrowLeft className="w-4 h-4" />
      {label}
    </button>
  );
}

export function IncidenciaListItem({ item, onClick, onImageClick }: { 
  item: any; 
  onClick: () => void;
  onImageClick?: (url: string) => void;
}) {
  const img = item.evidencias?.[0]?.file_url || item.incidente_evidencia?.[0]?.file_url || "/sin_imagen.png";
  const incidente = item.incidente || item.incidente_open || "Sin incidente";
  const fecha = item.fecha_hora_incidente || item.fecha_hora_incidente_bitacora || "";  

  return (
    <div
      onClick={onClick}
      className="flex items-center gap-3 py-3 px-3 mb-2 last:mb-0 bg-slate-100 border border-slate-100 rounded-xl cursor-pointer hover:bg-slate-200 transition-colors"
    >
      <div 
        className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-200 relative"
        onClick={onImageClick ? (e) => { e.stopPropagation(); onImageClick(img); } : undefined}
      >
        <Image 
          src={img} 
          alt={incidente} 
          fill 
          className="object-cover"
          onError={(e) => { (e.target as HTMLImageElement).src = "/sin_imagen.png"; }}
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-800 leading-tight">{incidente}</p>
        {(Array.isArray(item.url_incidencia_bitacora) ? item.url_incidencia_bitacora[0] : item.url_incidencia_bitacora) && (
          <p className="text-[11px] font-semibold text-emerald-600 mt-0.5">Incidencia vinculada</p>
        )}
        {fecha && (  
          <p className="text-xs text-slate-400 mt-0.5">{fecha}</p>
        )}
      </div>
      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
    </div>
  );
}
export function IncidenciaDetailPanel({ item, onBack, onSetImage, onCrear, creando, onVerIncidencia }: { 
  item: any; 
  onBack: () => void;
  onSetImage?: (url: string) => void;
  /** Crea en Bitacora de Incidencias la incidencia (cuando el recorrido no las crea en automatico) y la vincula. */
  onCrear?: () => void;
  creando?: boolean;
  /** Abre el panel de la incidencia creada (recibe la url del registro). Sin esto se abre el registro en otra pestaña. */
  onVerIncidencia?: (url: string) => void;
}) {
  const urlIncidencia: string = (Array.isArray(item.url_incidencia_bitacora) ? item.url_incidencia_bitacora[0] : item.url_incidencia_bitacora) || "";
  const evidencias: any[] = item.evidencias || item.incidente_evidencia || [];
  const documentos: any[] = item.documentos || item.incidente_documento || [];
  const subcategoria = item.subcategoria || item.sub_categoria || "-";
  const incidente = item.incidente || item.incidente_open || "Sin incidente";
  const comentarios = item.comentarios || item.comentario_incidente_bitacora || "-";
  const accionTomada = item.accion_tomada || item.incidente_accion || "-";
  const fechaHora = item.fecha_hora_incidente || item.fecha_hora_incidente_bitacora || "-";
  const area = item.area_incidente || item.nombre_area_salida || "-";
  const categoria = item.categoria || "-";

  return (
    <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-background animate-in fade-in slide-in-from-right-4 duration-200">
      <div className="px-6 pt-4 pb-0 shrink-0">
        <BackButton onClick={onBack} className="mb-4" />

        <div className="flex items-start justify-between gap-3 mb-5">
          <h3 className="text-2xl font-extrabold text-slate-800 leading-tight">{incidente}</h3>
          <div className="flex gap-2 shrink-0 flex-wrap justify-end">
            {subcategoria && subcategoria !== "-" && (
              <span className="text-[13px] font-bold px-3 py-1 rounded-full bg-red-100 text-red-600 border border-red-200">
                {subcategoria}
              </span>
            )}
            {categoria && categoria !== "-" && (
              <span className="text-[13px] font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                {categoria}
              </span>
            )}
          </div>
        </div>

        {urlIncidencia ? (
          <a
            href={urlIncidencia}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onVerIncidencia ? (e) => { e.preventDefault(); onVerIncidencia(urlIncidencia); } : undefined}
            className="mb-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 shadow-sm transition-colors"
          >
            <Link2 className="w-4 h-4" />
            Ver incidencia creada
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        ) : onCrear ? (
          <button
            type="button"
            onClick={onCrear}
            disabled={creando}
            className="mb-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed shadow-sm transition-colors"
          >
            <FilePlus2 className="w-4 h-4" />
            {creando ? "Creando incidencia..." : "Crear incidencia"}
          </button>
        ) : null}

        <div className="border-b border-slate-100 mb-4" />
      </div>

      <div className="flex-1 overflow-y-auto px-6 no-scrollbar space-y-4 pb-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Área</p>
          <p className="text-sm font-medium text-slate-800">{area}</p>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Fecha y hora</p>
          <p className="text-sm font-medium text-slate-800">{fechaHora}</p>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Comentarios</p>
          <p className="text-sm text-slate-700 leading-relaxed">{comentarios}</p>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Acción tomada</p>
          <p className="text-sm text-slate-700 leading-relaxed">{accionTomada}</p>
        </div>

        {/* Evidencias — solo en carrusel central, thumbnails clickeables */}
        {evidencias.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Camera className="w-3.5 h-3.5 text-slate-400" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Evidencias ({evidencias.length})
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {evidencias.map((ev: any, i: number) => {
                const url = typeof ev === "string" ? ev : ev.file_url;
                return (
                  <div
                    key={i}
                    className="relative w-full rounded-xl overflow-hidden border border-slate-100 bg-slate-100 cursor-pointer hover:ring-2 hover:ring-blue-400 transition-all"
                    style={{ height: "90px" }}
                    onClick={() => onSetImage?.(url)}
                  >
                    <Image
                      src={url}
                      alt={`Evidencia ${i + 1}`}
                      fill
                      className="object-cover"
                      onError={(e) => { (e.target as HTMLImageElement).src = "/sin_imagen.png"; }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Documentos */}
        {documentos.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Documentos ({documentos.length})
              </p>
            </div>
            <div className={`space-y-2 ${documentos.length > 5 ? "max-h-[220px] overflow-y-auto pr-1" : ""}`}>
              {documentos.map((doc: any, i: number) => {
                const url = typeof doc === "string" ? doc : doc.file_url;
                const name = typeof doc === "string"
                  ? `Documento ${i + 1}`
                  : (doc.file_name || `Documento ${i + 1}`);
                const kind = fileKind({ file_name: typeof doc === "string" ? url : doc.file_name, file_url: url });
                if (kind === "audio" || kind === "video") {
                  return (
                    <div key={i} className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
                      {kind === "audio" ? (
                        <audio controls src={url} className="w-full" />
                      ) : (
                        <video controls src={url} className="w-full rounded-lg max-h-64" />
                      )}
                      <a href={url} target="_blank" rel="noreferrer" className="block text-xs text-blue-600 mt-1 truncate">
                        {name}
                      </a>
                    </div>
                  );
                }
                return (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:bg-blue-50 hover:border-blue-200 transition-colors group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-red-500" />
                    </div>
                    <p className="text-xs font-medium text-slate-700 group-hover:text-blue-600 truncate flex-1">
                      {name}
                    </p>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500 shrink-0" />
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ComentarioListItem({ item }: { item: any }) {
  const texto = item.grupo_comentarios_generales_texto || "";
  const fecha = item.grupo_comentarios_generales_fecha || "";
  const autor = item.grupo_comentarios_generales_autor || item.autor || "Guardia en turno";

  return (
    <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 mb-3 last:mb-0">
      <div className="flex items-center justify-between mb-1.5">
        <p className="text-sm font-semibold text-slate-800">{autor}</p>
        {fecha && <p className="text-[13px] text-slate-500">{fecha}</p>}
      </div>
      <p className="text-sm text-slate-600 leading-relaxed">{texto}</p>
    </div>
  );
}

const asFiles = (v: any): { file_name?: string; file_url: string }[] =>
  (Array.isArray(v) ? v : []).filter((f) => f && typeof f === "object" && f.file_url);

const fileKind = (f: { file_name?: string; file_url: string }) => {
  const name = (f.file_name || f.file_url || "").split("?")[0].toLowerCase();
  if (/\.(m4a|mp3|wav|aac|ogg|opus|amr)$/.test(name)) return "audio";
  if (/\.(mp4|mov|webm|m4v|3gp)$/.test(name)) return "video";
  if (/\.(jpe?g|png|gif|webp|heic)$/.test(name)) return "image";
  return "file";
};

export function ComentarioDetailPanel({ item, onBack }: { item: any; onBack: () => void }) {
  const texto = item.grupo_comentarios_generales_texto || "";
  const fecha = item.grupo_comentarios_generales_fecha || "";
  const evidencia = asFiles(item.grupo_comentarios_generales_evidencia);
  const documentos = asFiles(item.grupo_comentarios_generales_documento);

  return (
    <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-background animate-in fade-in slide-in-from-right-4 duration-200">
      <div className="px-6 pt-5 pb-4 shrink-0 border-b border-slate-100 flex items-center gap-3">
        <BackButton onClick={onBack} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Detalle de comentario</p>
          <h3 className="text-base font-extrabold text-blue-600 leading-tight truncate">Comentario general</h3>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4 no-scrollbar space-y-5">
        {fecha && (
          <div className="bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100">
            <div className="flex items-center gap-1 mb-0.5">
              <Calendar className="w-3 h-3 text-slate-400" />
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Fecha y hora</p>
            </div>
            <p className="text-xs font-semibold text-slate-700">{fecha}</p>
          </div>
        )}

        {texto && (
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Comentario</p>
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
              <p className="text-sm text-slate-600 leading-relaxed">{texto}</p>
            </div>
          </div>
        )}

        {evidencia.length > 0 && (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Evidencia ({evidencia.length})</p>
            <div className="flex flex-wrap gap-2">
              {evidencia.map((f, i) => (
                <a key={i} href={f.file_url} target="_blank" rel="noreferrer" className="block w-28 h-28 rounded-xl overflow-hidden bg-slate-100 border border-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.file_url} alt={f.file_name || "Evidencia"} className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).src = "/sin_imagen.png"; }} />
                </a>
              ))}
            </div>
          </div>
        )}

        {documentos.length > 0 && (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Documentos ({documentos.length})</p>
            <div className="space-y-3">
              {documentos.map((f, i) => {
                const kind = fileKind(f);
                return (
                  <div key={i} className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
                    {kind === "audio" && <audio controls src={f.file_url} className="w-full" />}
                    {kind === "video" && <video controls src={f.file_url} className="w-full rounded-lg max-h-64" />}
                    {kind === "image" && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={f.file_url} alt={f.file_name || "Documento"} className="max-h-48 rounded-lg" />
                    )}
                    <a href={f.file_url} target="_blank" rel="noreferrer" className="block text-xs text-blue-600 mt-1 truncate">
                      {f.file_name || f.file_url}
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AreaDetailPanel({ area, onBack, onSetImage, onSelectIncidencia, rondinId, onCrearIncidencia, creandoIncidencia, onVerIncidencia }: { 
  area: any; 
  /** Sin onBack no se pinta "Volver" (ej. dentro de la pestaña Áreas, que navega por la lista). */
  onBack?: () => void;
  onSetImage?: (url: string) => void;
  /** Abre el detalle de una incidencia (con evidencias y boton Crear/Ver incidencia). */
  onSelectIncidencia?: (inc: any) => void;
  /** _id del rondin (bitacora): respaldo para armar las preguntas de la inspeccion. */
  rondinId?: string;
  /** Crea y vincula la incidencia (mismo flujo que el detalle de la incidencia del rondin). */
  onCrearIncidencia?: (inc: any) => void;
  /** __index de la incidencia que se esta creando (para el spinner). */
  creandoIncidencia?: number | null;
  /** Abre el panel de la incidencia creada (recibe la url del registro). */
  onVerIncidencia?: (url: string) => void;
}) {
  const [areaTab, setAreaTab] = useState<"generales" | "checklist" | "incidencias">("generales");
  const [selectedCheck, setSelectedCheck] = useState<any>(null);  
  // const fotos: { file_name: string; file_url: string }[] = area.fotos || [];
  // const fotoDefault = area.foto_default_area?.file_url ? area.foto_default_area : null;
  const checksData: any[] = [];
  const incidenciasArea: any[] = area.incidencias || [];
  const comentarios: string = area.comentarios || "";
  const tiempoTraslado = area.tiempo_traslado !== "" ? area.tiempo_traslado : null;
  const urlInspeccion: string = (Array.isArray(area.url_inspeccion) ? area.url_inspeccion[0] : area.url_inspeccion) || "";
  const inspeccionId = urlInspeccion.split("/").filter(Boolean).pop() || "";
  const [soloNo, setSoloNo] = useState(false);
  const [preguntaSearch, setPreguntaSearch] = useState("");
  const inspeccion = useInspeccion(inspeccionId, areaTab === "checklist", rondinId);
  const horaCheck = area.hora || "";
  // const ubicacion = area.ubicacion || area.ubicacion_rondin || "-";
  // const recorrido = area.nombre_recorrido || "-";
  const realizadoPor = area.asignado_a || "-";
  if (selectedCheck) {
    return (
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-background animate-in fade-in slide-in-from-right-4 duration-200">
        <div className="px-6 pt-4 pb-0 shrink-0">
          <BackButton onClick={() => setSelectedCheck(null)} className="mb-4" />
          <h3 className="text-2xl font-extrabold text-slate-800 leading-tight mb-0.5">Detalle del check</h3>
          <div className="border-b border-slate-100 mb-4 mt-4" />
        </div>
        <div className="flex-1 overflow-y-auto px-6 no-scrollbar space-y-4 pb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Fecha y hora</p>
            <p className="text-sm font-medium text-slate-800">{selectedCheck.fecha_check || "-"}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Comentarios</p>
            <p className="text-sm text-slate-700 leading-relaxed">{selectedCheck.comentarios_check || "Sin comentarios"}</p>
          </div>
          {selectedCheck.evidencias_check?.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Camera className="w-3.5 h-3.5 text-slate-400" />
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Evidencias ({selectedCheck.evidencias_check.length})
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {selectedCheck.evidencias_check.map((ev: any, i: number) => (
                  <div
                    key={i}
                    className="relative w-full rounded-xl overflow-hidden border border-slate-100 bg-slate-100 cursor-pointer hover:ring-2 hover:ring-blue-400 transition-all"
                    style={{ height: "90px" }}
                    onClick={() => onSetImage?.(ev.file_url)}
                  >
                    <Image
                      src={ev.file_url}
                      alt={`Evidencia ${i + 1}`}
                      fill
                      className="object-cover"
                      onError={(e) => { (e.target as HTMLImageElement).src = "/sin_imagen.png"; }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-background animate-in fade-in slide-in-from-right-4 duration-200">
      <div className="px-6 pt-4 pb-0 shrink-0">
 
      <div className="flex gap-2 justify-end mb-3">
        {area.folio_rondin && (
          <span className="text-[13px] font-bold  px-3 py-1 rounded-full bg-blue-50 text-blue-600 border border-blue-100">
            {area.folio_rondin}
          </span>
        )}
        {(() => {
          const estatus = area.estatus_recorrido || "";
          const statusMap: Record<string, { label: string; class: string }> = {
            realizado: { label: "Realizado", class: "bg-green-100 text-green-600 border-green-200" },
            en_proceso: { label: "En proceso", class: "bg-blue-100 text-blue-600 border-blue-200" },
            programado: { label: "Programado", class: "bg-purple-100 text-purple-600 border-purple-200" },
            cancelado: { label: "Cancelado", class: "bg-red-100 text-red-600 border-red-200" },
          };
          const s = statusMap[estatus] ?? { label: estatus || "Sin estatus", class: "bg-slate-100 text-slate-500 border-slate-200" };
          return (
            <span className={cn("text-[13px] font-bold  px-3 py-1 rounded-full border", s.class)}>
              {s.label}
            </span>
          );
        })()}
       {checksData.length > 0 && (
          <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-green-50 text-green-600 border border-green-100">
            {checksData.length} Checklist
          </span>
        )}
        {incidenciasArea.length > 0 && (
          <span className="text-[11px] font-bold  px-3 py-1 rounded-full bg-red-50 text-red-600 border border-red-100">
            {incidenciasArea.length} incidencia{incidenciasArea.length > 1 ? "s" : ""}
          </span>
        )}
      </div>
       {/* Volver */}
        {onBack && (
          <BackButton onClick={onBack} label="Volver al rondín" className="mb-4" />
        )}

        {/* Título */}
        <h3 className="text-2xl font-extrabold text-slate-800 leading-tight mb-0.5">{area.nombre}</h3>
        <p className="text-xs mb-4">
          {area.hora ? (
            <span className="text-slate-400">Área inspeccionada</span>
          ) : (
            <span className="text-red-500 font-bold">Sin inspección</span>
          )}
        </p>

        {/* Tabs */}
        <div className="flex gap-0 border-b border-slate-200">
          {(["generales", "checklist", "incidencias"] as const).filter((tab) => tab !== "checklist" || !!urlInspeccion).map((tab) => (
            <button
              key={tab}
              onClick={() => setAreaTab(tab)}
              className={cn(
                "px-4 pb-2 pt-1 text-sm font-medium border-b-2 transition-colors capitalize",
                areaTab === tab
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              )}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              {(() => {
                const n = tab === "incidencias" ? incidenciasArea.length : 0;
                return n > 0 ? (
                  <span className="ml-1.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-slate-100 text-slate-500 text-[9px] font-bold">
                    {n}
                  </span>
                ) : null;
              })()}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-6 py-4 no-scrollbar">

      {/* TAB: GENERALES */}
      {areaTab === "generales" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            {/* <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Ubicación</p>
              <p className="text-sm font-medium text-slate-800">{ubicacion|| "-"}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Recorrido</p>
              <p className="text-sm font-medium text-slate-800">{recorrido|| "-"}</p>
            </div> */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Realizado por</p>
              <p className="text-sm font-medium text-slate-800">{realizadoPor || "Guardia en turno"}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Fecha de inspección</p>
              <p className="text-sm font-medium text-slate-800">{horaCheck || "-"}</p>
            </div>
            {tiempoTraslado !== null && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Tiempo traslado</p>
                <p className="text-sm font-medium text-slate-800">{tiempoTraslado|| "0"} min</p>
              </div>
            )}
          </div>

          {urlInspeccion && (
            <a
              href={urlInspeccion}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline"
            >
              <ExternalLink className="w-4 h-4" />
              Ver inspección
            </a>
          )}

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Comentarios</p>
            {comentarios ? (
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{comentarios}</p>
            ) : (
              <p className="text-sm text-slate-400 italic">Sin comentarios</p>
            )}
          </div>
        </div>
      )}
      {/* TAB: CHECKLIST */}
      {areaTab === "checklist" && (
        <div>
          {urlInspeccion && checksData.length === 0 ? (
            inspeccion.isLoading ? (
              <p className="text-sm text-slate-400 italic text-center py-6">Cargando inspección…</p>
            ) : inspeccion.isError || !inspeccion.data?.items?.length ? (
              <div className="text-center py-6">
                <p className="text-sm text-slate-400 italic">No se pudo cargar el checklist</p>
                <a href={urlInspeccion} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 mt-2 text-sm font-semibold text-blue-600 hover:underline">
                  <ExternalLink className="w-4 h-4" />
                  Ver inspección
                </a>
              </div>
            ) : (
              <div className="space-y-3">
                {(() => {
                  const isNo = (r: any) => (Array.isArray(r) ? r : [r]).some((x) => String(x ?? "").trim().toLowerCase() === "no");
                  const totalNo = inspeccion.data.items.filter((it) => isNo(it.respuesta)).length;
                  return (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 flex-1 min-w-[180px]">
                        <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <input
                          type="text"
                          placeholder="Buscar pregunta..."
                          value={preguntaSearch}
                          onChange={(e) => setPreguntaSearch(e.target.value)}
                          className="text-xs bg-transparent outline-none text-slate-700 placeholder:text-slate-400 w-full"
                        />
                      </div>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                        {([["Todos", false], [`Solo NO (${totalNo})`, true]] as const).map(([label, val]) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() => setSoloNo(val)}
                            className={cn(
                              "text-xs font-semibold px-3 py-1 rounded-md transition-colors",
                              soloNo === val ? (val ? "bg-red-500 text-white" : "bg-blue-600 text-white") : "text-slate-500 hover:bg-slate-100",
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                {(() => {
                  const q = preguntaSearch.trim().toLowerCase();
                  const lista = inspeccion.data.items.filter((it) => {
                    const r = Array.isArray(it.respuesta) ? it.respuesta : [it.respuesta];
                    if (soloNo && !r.some((x) => String(x ?? "").trim().toLowerCase() === "no")) return false;
                    return !q || it.pregunta.toLowerCase().includes(q);
                  });
                  return lista.length === 0 ? (
                    <p className="text-sm text-slate-400 italic text-center py-6">Sin preguntas para este filtro</p>
                  ) : null;
                })()}
                {inspeccion.data.items.filter((it) => {
                  const r = Array.isArray(it.respuesta) ? it.respuesta : [it.respuesta];
                  if (soloNo && !r.some((x) => String(x ?? "").trim().toLowerCase() === "no")) return false;
                  const q = preguntaSearch.trim().toLowerCase();
                  return !q || it.pregunta.toLowerCase().includes(q);
                }).map((it, i) => {
                  const resp = Array.isArray(it.respuesta) ? it.respuesta.join(", ") : it.respuesta;
                  return (
                    <div key={i} className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-slate-800 leading-tight">{it.pregunta}</p>
                        {resp !== "" && resp != null && (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full border bg-white text-slate-700 border-slate-200 whitespace-nowrap">
                            {String(resp)}
                          </span>
                        )}
                      </div>
                      {it.comentarios.map((c, j) => (
                        <p key={j} className="text-xs text-slate-600 mt-2 bg-white border border-slate-100 rounded-lg px-2.5 py-1.5">{c}</p>
                      ))}
                      {it.fotos.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2">
                          {it.fotos.map((f, j) => (
                            <button key={j} type="button" onClick={() => onSetImage?.(f.file_url)} className="w-20 h-20 rounded-lg overflow-hidden bg-slate-200 border border-slate-100">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={f.file_url} alt={f.file_name || "Foto"} className="w-full h-full object-cover"
                                onError={(e) => { (e.target as HTMLImageElement).src = "/sin_imagen.png"; }} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                <a href={urlInspeccion} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline">
                  <ExternalLink className="w-4 h-4" />
                  Ver inspección
                </a>
              </div>
            )
          ) : checksData.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-sm text-slate-400 italic">Sin checklist registrado</p>
              {urlInspeccion && (
                <a href={urlInspeccion} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 mt-2 text-sm font-semibold text-blue-600 hover:underline">
                  <ExternalLink className="w-4 h-4" />
                  Ver inspección
                </a>
              )}
            </div>
          ) : (
            <div>
              {checksData.map((check: any, i: number) => {
                const comentario = check.comentarios_check || "Sin comentarios";
                const fecha = check.fecha_check || "";
                const evidencia =
                  check.evidencias_check?.[0]?.file_url ||
                  "/sin_imagen.png";

                // Valor del checklist
                const respuesta = check.respuesta_check; // "SI" | "NO" | "N/A"

                const badgeStyles = {
                  SI: "bg-green-100 text-green-700 border-green-200",
                  NO: "bg-red-100 text-red-700 border-red-200",
                  "N/A": "bg-slate-100 text-slate-600 border-slate-200",
                };

                return (
                  <div
                    key={i}
                    onClick={() => setSelectedCheck(check)}
                    className="flex items-center gap-3 py-3 px-3 mb-2 last:mb-0 bg-slate-100 border border-slate-100 rounded-xl cursor-pointer hover:bg-slate-200 transition-colors"
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-200 relative">
                      {evidencia ? (
                        <Image
                          src={evidencia}
                          alt={`Check ${i + 1}`}
                          fill
                          className="object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src =
                              "/sin_imagen.png";
                          }}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Camera className="w-4 h-4 text-slate-300" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800 leading-tight">
                          {comentario}
                        </p>

                        {respuesta && (
                          <span
                            className={`text-[10px] font-bold px-2 py-1 rounded-full border whitespace-nowrap ${
                              badgeStyles[
                                respuesta as keyof typeof badgeStyles
                              ]
                            }`}
                          >
                            {respuesta}
                          </span>
                        )}
                      </div>

                      {fecha && (
                        <p className="text-xs text-slate-400 mt-0.5">{fecha}</p>
                      )}
                    </div>

                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {/* TAB: INCIDENCIAS */}
      {areaTab === "incidencias" && (
        <div>
          {incidenciasArea.length === 0 ? (
            <p className="text-sm text-slate-400 italic text-center py-6">Sin incidencias en esta área</p>
          ) : (
            <div className="space-y-0">
              {incidenciasArea.map((inc: any, i: number) => {
                const img = inc.evidencias?.[0]?.file_url || inc.incidente_evidencia?.[0]?.file_url || "/sin_imagen.png";
                const fecha = inc.fecha_hora_incidente || inc.fecha_hora || "";
                const subcategoria = inc.subcategoria || inc.sub_categoria || "";
                const incidente = inc.incidente || "Sin incidente";
                const accion = inc.accion_tomada || inc.incidente_accion || "";
                const comentarioInc = inc.comentarios || inc.comentario_incidente_bitacora || "";

                return (
                  <div
                    key={i}
                    onClick={onSelectIncidencia ? () => onSelectIncidencia(inc) : undefined}
                    className={cn("py-3 border-b border-slate-100 last:border-0", onSelectIncidencia && "cursor-pointer hover:bg-slate-50 rounded-lg px-1")}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-100 relative">
                        <Image
                          src={img}
                          alt={incidente}
                          fill
                          className="object-cover"
                          onError={(e) => { (e.target as HTMLImageElement).src = "/sin_imagen.png"; }}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-800 leading-tight">{incidente}</p>
                        {fecha && <p className="text-[10px] text-slate-400 mt-0.5">{fecha}</p>}
                        {subcategoria && (
                          <span className="inline-block mt-1 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                            {subcategoria}
                          </span>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0 mt-1" />
                    </div>
                    {comentarioInc && (
                      <div className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 mt-2 ml-15">
                        <p className="text-[10px] font-bold uppercase text-slate-400 mb-0.5">Comentario</p>
                        <p className="text-xs text-slate-600">{comentarioInc}</p>
                      </div>
                    )}
                    {accion && (
                      <div className="bg-green-50 border border-green-100 rounded-lg px-3 py-2 mt-2">
                        <p className="text-[10px] font-bold uppercase text-green-600 mb-0.5">Acción tomada</p>
                        <p className="text-xs text-green-700">{accion}</p>
                      </div>
                    )}
                    {(inc.evidencias || inc.incidente_evidencia || []).filter((f: any) => f?.file_url).length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {(inc.evidencias || inc.incidente_evidencia || []).filter((f: any) => f?.file_url).map((f: any, j: number) => (
                          <button
                            key={j}
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onSetImage?.(f.file_url); }}
                            className="w-24 h-24 rounded-lg overflow-hidden bg-slate-200 border border-slate-100"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={f.file_url} alt={f.file_name || "Evidencia"} className="w-full h-full object-cover"
                              onError={(e) => { (e.target as HTMLImageElement).src = "/sin_imagen.png"; }} />
                          </button>
                        ))}
                      </div>
                    )}
                    {(() => {
                      const urlInc = (Array.isArray(inc.url_incidencia_bitacora) ? inc.url_incidencia_bitacora[0] : inc.url_incidencia_bitacora) || "";
                      if (urlInc) {
                        return (
                          <a
                            href={urlInc}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onVerIncidencia) { e.preventDefault(); onVerIncidencia(urlInc); }
                            }}
                            className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            Ver incidencia creada
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        );
                      }
                      if (!onCrearIncidencia || inc.__index == null) return null;
                      const creando = creandoIncidencia === inc.__index;
                      return (
                        <button
                          type="button"
                          disabled={creando || creandoIncidencia != null}
                          onClick={(e) => { e.stopPropagation(); onCrearIncidencia(inc); }}
                          className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          {creando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus2 className="w-3.5 h-3.5" />}
                          Crear incidencia
                        </button>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
