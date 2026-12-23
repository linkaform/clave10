"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Images, MapPin, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

export interface FotoGaleria {
  file_url: string;
  file_name?: string;
  tipo?: string;
  comentario?: string;
  /** Grupo de la foto (p. ej. el area): va de marca de agua y separa la tira de miniaturas. */
  grupo?: string;
  /** Datos del check del area de la foto: se muestran en el espacio libre a la izquierda del visor. */
  info?: InfoCheckFoto;
}

export interface InfoCheckFoto {
  /** Encabezado de los datos; por defecto "Datos del check". */
  titulo?: string;
  campos: { label: string; value?: string | number | null }[];
  comentarios?: string;
  incidencias?: number;
}

const humanizeTipo = (tipo?: string) =>
  tipo ? tipo.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : undefined;

const IMAGE_EXTENSION_REGEX = /\.(jpg|jpeg|png|gif|webp)$/i;

// Los thumbnails cargan mucho más rápido que el original — se usan en todo
// lo que sea una miniatura (grid, tira de navegación); la foto grande del
// visor sí usa el archivo original para verse con detalle.
export const toThumbnailUrl = (url: string) => url.replace(IMAGE_EXTENSION_REGEX, ".thumbnail");

const NO_IMAGE = "/sin_imagen.png";

// Miniatura con respaldo: si el .thumbnail no existe carga el original y, si
// tampoco carga, la imagen de "sin imagen".
function Thumb({ url, alt, className }: { url: string; alt: string; className?: string }) {
  const [src, setSrc] = useState(toThumbnailUrl(url));
  const [step, setStep] = useState(0);
  return (
    <Image
      src={src}
      fill
      className={className ?? "object-cover"}
      alt={alt}
      unoptimized
      onError={() => {
        if (step === 0 && src !== url) { setSrc(url); setStep(1); }
        else if (src !== NO_IMAGE) { setSrc(NO_IMAGE); setStep(2); }
      }}
    />
  );
}

export function GaleriaFotosModal({
  open,
  onClose,
  fotos,
  initialIndex,
}: {
  open: boolean;
  onClose: () => void;
  fotos: FotoGaleria[];
  /** Si se indica, abre directo el visor en esa foto (la flecha de atras vuelve a la cuadricula). */
  initialIndex?: number;
}) {
  const [mode, setMode] = useState<"grid" | "viewer">("grid");
  const [current, setCurrent] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  useBodyScrollLock(open);

  // Tamaño del visor, para ubicar la marca de agua sobre la imagen (object-contain).
  useEffect(() => {
    const el = boxRef.current;
    if (!el || mode !== "viewer") return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [mode, open]);
  useEffect(() => { setNatural(null); }, [current, open]);

  // Al abrir: directo al visor si hay foto inicial; si no, cuadricula.
  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setPosition({ x: 0, y: 0 });
    if (initialIndex !== undefined && fotos.length > 0) {
      setCurrent(Math.min(Math.max(initialIndex, 0), fotos.length - 1));
      setMode("viewer");
    } else {
      setMode("grid");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialIndex]);

  // Teclado: ← → cambian de foto, Esc cierra. Va en captura para que Esc no cierre
  // tambien el panel/dialogo que esta debajo.
  const total = fotos.length;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (total > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.stopPropagation();
        setCurrent((c) => (c + (e.key === "ArrowRight" ? 1 : -1) + total) % total);
        setZoom(1);
        setPosition({ x: 0, y: 0 });
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, total, onClose]);

  if (!open) return null;

  const resetZoom = () => { setZoom(1); setPosition({ x: 0, y: 0 }); };
  const openViewer = (i: number) => { setCurrent(i); setMode("viewer"); resetZoom(); };
  const backToGrid = () => { setMode("grid"); resetZoom(); };
  const prev = () => { setCurrent((c) => (c - 1 + fotos.length) % fotos.length); resetZoom(); };
  const next = () => { setCurrent((c) => (c + 1) % fotos.length); resetZoom(); };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.min(Math.max(z - e.deltaY * 0.001, 1), 4));
  };
  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1) return;
    setDragging(true);
    dragStart.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    setPosition({ x: e.clientX - dragStart.current.x, y: e.clientY - dragStart.current.y });
  };
  const handleMouseUp = () => setDragging(false);

  const marca = fotos[current]?.grupo;
  const infoActual = fotos[current]?.info;
  // Tira de miniaturas: bloques consecutivos por grupo (area).
  const hayGrupos = fotos.some((f) => f.grupo);
  const thumbGroups = fotos.reduce<{ nombre?: string; items: { foto: FotoGaleria; i: number }[] }[]>((acc, foto, i) => {
    const last = acc[acc.length - 1];
    if (last && (!hayGrupos || last.nombre === foto.grupo)) last.items.push({ foto, i });
    else acc.push({ nombre: foto.grupo, items: [{ foto, i }] });
    return acc;
  }, []);
  const fitted = (() => {
    if (!natural || !box.w || !box.h) return null;
    const k = Math.min(box.w / natural.w, box.h / natural.h);
    const w = natural.w * k;
    const h = natural.h * k;
    return { left: (box.w - w) / 2, top: (box.h - h) / 2, w, h };
  })();

  const handleClose = () => {
    onClose();
    setMode("grid");
    resetZoom();
  };

  return createPortal(
    <div data-panel-keep className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleClose} />
      <div
        className={cn(
          "relative bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden",
          mode === "viewer" ? "max-w-[98vw] h-[95vh]" : "max-w-5xl max-h-[90vh]",
        )}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === "viewer" && (
              <button
                type="button"
                onClick={backToGrid}
                className="w-7 h-7 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-colors shrink-0">
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <Images className="w-4 h-4 text-gray-400 shrink-0" />
            <span className="text-sm font-bold text-gray-800 truncate">
              {mode === "grid" ? `Galería de fotos · ${fotos.length}` : fotos[current]?.file_name || `Foto ${current + 1}`}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {mode === "viewer" && (
              <>
                {fotos.length > 1 && (
                  <span className="text-xs text-gray-400">{current + 1} / {fotos.length}</span>
                )}
                <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
                  <button
                    onClick={() => setZoom((z) => Math.max(z - 0.25, 1))}
                    className="p-1 rounded hover:bg-white transition-colors text-gray-500 hover:text-gray-800">
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs text-gray-500 px-1 min-w-[3rem] text-center">{Math.round(zoom * 100)}%</span>
                  <button
                    onClick={() => setZoom((z) => Math.min(z + 0.25, 4))}
                    className="p-1 rounded hover:bg-white transition-colors text-gray-500 hover:text-gray-800">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={resetZoom}
                    className="p-1 rounded hover:bg-white transition-colors text-gray-500 hover:text-gray-800">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="w-7 h-7 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {fotos.length === 0 ? (
          <div className="flex-1 flex items-center justify-center py-16 text-sm text-gray-300">
            Sin fotos registradas
          </div>
        ) : mode === "grid" ? (
          <div className="flex-1 overflow-y-auto p-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {fotos.map((foto, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => openViewer(i)}
                  className="relative aspect-square rounded-xl overflow-hidden border border-gray-100 hover:border-blue-300 hover:opacity-90 transition-all">
                  <Thumb url={foto.file_url} alt={foto.file_name ?? `foto-${i}`} />
                  {(foto.tipo || foto.grupo) && (
                    <span className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[10px] font-semibold text-center py-1 truncate px-1.5">
                      {foto.grupo ?? humanizeTipo(foto.tipo)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-1 min-h-0">
            {infoActual && (
              <aside className="hidden lg:flex flex-col gap-3 w-72 xl:w-80 shrink-0 overflow-y-auto p-4 bg-gray-50 border-r border-gray-100">
                <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">{infoActual.titulo ?? "Datos del check"}</p>
                  <dl className="space-y-2.5">
                    {infoActual.campos
                      .filter((c) => c.value !== undefined && c.value !== null && c.value !== "")
                      .map((c) => (
                        <div key={c.label}>
                          <dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">{c.label}</dt>
                          <dd className="text-sm font-medium text-gray-800 break-words">{c.value}</dd>
                        </div>
                      ))}
                    {infoActual.incidencias !== undefined && (
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">Incidencias</dt>
                        <dd className={cn("text-sm font-semibold", infoActual.incidencias > 0 ? "text-red-600" : "text-green-600")}>
                          {infoActual.incidencias > 0 ? infoActual.incidencias : "Sin incidencias"}
                        </dd>
                      </div>
                    )}
                  </dl>
                </section>
                <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-2">Comentarios</p>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">
                    {infoActual.comentarios || <span className="text-gray-300">Sin comentarios</span>}
                  </p>
                </section>
              </aside>
            )}
            <div
              ref={boxRef}
              className="relative flex-1 min-w-0 overflow-hidden bg-gray-50"
              style={{ cursor: zoom > 1 ? (dragging ? "grabbing" : "grab") : "default" }}
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}>
              <div
                style={{
                  transform: `scale(${zoom}) translate(${position.x / zoom}px, ${position.y / zoom}px)`,
                  transition: dragging ? "none" : "transform 0.15s ease",
                  width: "100%",
                  height: "100%",
                  position: "relative",
                }}>
                <Image
                  src={fotos[current]?.file_url}
                  alt={fotos[current]?.file_name ?? `foto-${current}`}
                  fill
                  className="object-contain"
                  draggable={false}
                  unoptimized
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    if (img.naturalWidth) setNatural({ w: img.naturalWidth, h: img.naturalHeight });
                  }}
                />
                {marca && fitted && (
                  <div
                    className="absolute pointer-events-none select-none flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-white/90 backdrop-blur-[1px]"
                    style={{ left: fitted.left + 12, top: fitted.top + fitted.h - 12, transform: "translateY(-100%)", maxWidth: fitted.w - 24 }}>
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-xs font-semibold truncate [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]">{marca}</span>
                  </div>
                )}
              </div>

              {fotos.length > 1 && (
                <>
                  <button
                    onClick={prev}
                    className="absolute left-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 hover:bg-white text-gray-600 hover:text-gray-900 shadow-lg transition-all z-10">
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    onClick={next}
                    className="absolute right-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 hover:bg-white text-gray-600 hover:text-gray-900 shadow-lg transition-all z-10">
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {zoom > 1 && (
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-xs text-gray-400 bg-white/80 px-2 py-1 rounded-full">
                  Arrastra para mover
                </span>
              )}
            </div>
            </div>

            {fotos[current]?.comentario && (
              <div className="px-5 py-3 border-t border-gray-100 shrink-0 bg-gray-50">
                <p className="text-xs font-semibold text-gray-500 mb-0.5">Comentario</p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">{fotos[current]?.comentario}</p>
              </div>
            )}

            {fotos.length > 1 && (
              <div className="flex items-end gap-3 px-5 py-3 overflow-x-auto border-t border-gray-100 shrink-0">
                {thumbGroups.map((g, gi) => (
                  <div key={gi} className={cn("flex flex-col gap-1 shrink-0", gi > 0 && "pl-3 border-l-2 border-gray-200")}>
                    {hayGrupos && (
                      <span
                        className={cn(
                          "text-[10px] font-bold uppercase tracking-wide truncate max-w-[16rem]",
                          g.items.some((it) => it.i === current) ? "text-blue-600" : "text-gray-400",
                        )}>
                        {g.nombre || "Sin área"} · {g.items.length}
                      </span>
                    )}
                    <div className="flex gap-2">
                      {g.items.map(({ foto, i }) => (
                        <button
                          key={i}
                          onClick={() => { setCurrent(i); resetZoom(); }}
                          className={cn(
                            "relative shrink-0 w-16 h-16 rounded-xl overflow-hidden transition-all",
                            i === current ? "ring-2 ring-blue-500" : "opacity-50 hover:opacity-100",
                          )}>
                          <Thumb url={foto.file_url} alt={`thumb-${i}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

export default GaleriaFotosModal;
