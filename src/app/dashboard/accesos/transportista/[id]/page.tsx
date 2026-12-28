"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import useAuthStore from "@/store/useAuthStore";
import { useBoothStore } from "@/store/useBoothStore";
import { useAreasLocationStore } from "@/store/useGetAreaLocationByUser";
import { useGetShift } from "@/hooks/useGetShift";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  LogIn,
  Camera,
  FileText,
  Truck,
  CheckCircle2,
  Plus,
  Trash2,
  Shield,
  Lock,
  ClipboardCheck,
  Clock,
  X,
  Package,
  Pencil,
  Save,
  HelpCircle,
  Check,
  Sparkles,
  IdCard,
  Images,
  Mail,
  AlertTriangle,
} from "lucide-react";
import { cn, capitalizeOnlyFirstLetter } from "@/lib/utils";
import { GaleriaFotosModal, toThumbnailUrl } from "@/components/modals/galeria-fotos-modal";
import { RegistrarLlegadaPaseModal } from "@/components/modals/registrar-llegada-pase-modal";
import { useGetVisitTransportista } from "@/hooks/useGetVisitTransportista";
import { useGetFotografiasTransportista, buildRegistrosFotografias } from "@/hooks/useGetFotografiasTransportista";
import {
  useInspeccionPuntosTransportista,
  type MedidasLabels,
  type SelloClasificacionOption,
  type SelloVvttPunto,
  type SelloFieldIds,
  type PuntoConId,
  type ContenedorFormResuelta,
} from "@/hooks/transportistas/useInspeccionPuntosTransportista";
import { useConfigFlujoTransportista } from "@/hooks/transportistas/useConfigFlujoTransportista";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { PendingChangesFooter } from "@/components/common/PendingChangesFooter";
import { getAndenes, getLocationData, saveBitacoraTransportistaRecord, saveInspeccionesTransportista, saveInspeccionesSelloTransportista, ocrAccesoTransportista, sendAvisoCorreoTransportista } from "@/services/endpoints";
import { uploadImage } from "@/lib/get-upload-image";
import { toast } from "sonner";
import {
  type UnidadConfig,
  type MaterialCarga,
  type UnidadItem,
  emptyMaterial,
  emptyRemolqueData,
  emptyContenedorData,
  emptyVehiculoData,
  materialesDeUnidad,
  refDeUnidad,
  labelDeUnidad,
  resolveColorSwatch,
  SelectorColorVehiculo,
  AgregarUnidadModal,
  serializeUnidades,
  seccionInspeccionUnidad,
  type InspeccionesConfiguradas,
  subtipoInspeccionUnidad,
  nombreInspeccionUnidad,
  type OrigenSello,
  ORIGEN_SELLO_LABEL,
  origenAlTeclear,
} from "@/components/transportista/agregar-unidad-modal";
import { LineaDeTiempo } from "@/components/Operaciones/TareaHistorial";
import { formatPausa } from "@/components/Operaciones/tareas-columns";
import { ESTATUS_LABELS } from "@/mappers/transportista.bitacora.list.mapper";
import { SeleccionAndenModal } from "@/components/modals/SeleccionAndenModal";
import { ConfirmModal } from "@/components/confirm-modal";
import { InspeccionRecordModal, InspeccionRecordContent, tipoLabelCorto } from "@/components/transportista/InspeccionRecordModal";
import { DesgloseMaterialesModal } from "@/components/transportista/desglose-materiales-modal";
import {
  IDENTIFICACION_CHOFER_LABEL,
  FOTO_CAJA_VACIA_LABEL,
  TIPOS_DOCUMENTO_SUBIDA,
  tipoRequeridoSlug,
  labelDeTipoRequerido,
} from "@/config/documentos-transportista";
import { SelectorTipoVehiculo, resolverTipoVehiculo } from "@/components/transportista/selector-tipo-vehiculo";
import { CapturaFotosDocumentos, type FotoDocumento, type OpcionFoto } from "@/components/transportista/captura-fotos-documentos";

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Cantidades de material: se capturan como texto libre y pueden traer la
// unidad pegada ("360 EA", "12 pza") o separador de miles ("1,200"). Para
// contar solo importan las unidades: "12 EA" y "12" son lo mismo. Devuelve
// NaN si no hay ningún número, para que el llamador decida qué hacer.
function cantidadUnidades(v: string | number | null | undefined): number {
  if (v === null || v === undefined) return NaN;
  const s = String(v).trim();
  if (!s) return NaN;
  const m = s.match(/-?\d[\d,]*(?:\.\d+)?/);
  if (!m) return NaN;
  // "1,200" → miles; "1,5" → decimal con coma.
  const raw = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(m[0]) ? m[0].replace(/,/g, "") : m[0].replace(",", ".");
  return parseFloat(raw);
}
const cantidadOCero = (v: string | number | null | undefined) => {
  const n = cantidadUnidades(v);
  return Number.isFinite(n) ? n : 0;
};
// Valor a guardar: solo el número si se pudo leer, si no el texto tal cual.
const cantidadNormalizada = (v: string) => {
  const n = cantidadUnidades(v);
  return Number.isFinite(n) ? String(n) : v.trim();
};

// Orden estable para listar/pestañear inspecciones: Tractor / Cabezal primero
// (sin número de unidad), luego Contenedor · Unidad 1, 2, 3... ascendente —
// en vez del orden de captura real (`data.inspecciones`), que no es fiable.
function numeroDeUnidad(tipo: string): number {
  const m = tipo.match(/_(\d+)$/);
  return m ? parseInt(m[1], 10) : -1;
}
function ordenarPorUnidad<T extends { tipo: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => numeroDeUnidad(a.tipo) - numeroDeUnidad(b.tipo));
}

// Secciones de la inspección de entrada o de salida: tractor, y contenedor o
// remolque de cada unidad (los sellos van aparte).
const esSeccionEntrada = (i: { tipo: string }) => /^(tractor|(contenedor|remolque)_\d+)$/.test(i.tipo);
const esSeccionSalida = (i: { tipo: string }) => /^salida_(tractor|(contenedor|remolque)_\d+)$/.test(i.tipo);

/** Compara dos objetos planos de strings campo por campo. */
function mismosCampos<T extends Record<string, string>>(a: T, b: T): boolean {
  return (Object.keys(a) as (keyof T)[]).every((k) => a[k] === b[k]);
}

const tiempoEtapa = (minutos: number) => (minutos ? formatPausa(minutos * 60) : "menos de 1 min");

function formatTimestamp(ts: string | number): string {
  const d = typeof ts === "number" ? new Date(ts * 1000) : new Date(ts);
  const months = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ];
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  const s = String(d.getSeconds()).padStart(2, "0");
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} · ${h}:${m}:${s} hrs`;
}


function Field({
  label,
  value,
  mono,
  icon: Icon,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
  icon?: React.ElementType;
}) {
  return (
    <div>
      <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">
        {label}
      </p>
      <p
        className={cn(
          "text-xs text-gray-700 leading-snug flex items-center gap-1",
          mono && "font-mono",
          !value && "text-gray-300 italic",
        )}>
        {Icon && <Icon className="w-3 h-3 text-gray-400 shrink-0" />}
        {value || "Sin información"}
      </p>
    </div>
  );
}

// Campo editable del panel izquierdo (2612-1872): misma etiqueta que Field y
// el mismo estilo de input que la tarjeta de Material.
const inputCampoCls =
  "w-full h-8 rounded-lg border border-gray-200 px-2.5 text-xs bg-white focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:opacity-60";

function InputCampo({ label, value, onChange, disabled, mono, inputMode }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  mono?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  return (
    <div>
      <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">{label}</p>
      <input
        className={cn(inputCampoCls, mono && "font-mono")}
        value={value}
        disabled={disabled}
        aria-label={label}
        inputMode={inputMode}
        placeholder="Sin información"
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

// Select de catálogo. Si el valor guardado ya no está en el catálogo se
// conserva como opción para no perderlo al abrir el detalle.
function SelectCampo({ label, value, options, onChange, disabled, loading, placeholder }: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  disabled?: boolean;
  loading?: boolean;
  placeholder?: string;
}) {
  // Sin repetidos: el catálogo de ubicaciones puede traer el mismo nombre dos
  // veces y React exige keys únicas.
  const opciones = [...new Set(value ? [value, ...options] : options)];
  return (
    <div>
      <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">{label}</p>
      <select
        className={cn(inputCampoCls, !value && "text-gray-400")}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}>
        <option value="">{loading ? "Cargando..." : placeholder ?? "Sin información"}</option>
        {opciones.map((o) => (
          <option key={o} value={o} className="text-gray-700">{o}</option>
        ))}
      </select>
    </div>
  );
}


// ─── Inspección de Entrada Modal ──────────────────────────────────────────────

type SiNoVal = "sí" | "no" | null;
type EvidenciaImg = { file_url: string; file_name?: string };
interface PuntoInsp { value: SiNoVal; comentario: string; fotos: EvidenciaImg[]; }
// "todos" o el value de una columna (opción del checkbox de la fila).
type FilaOpcion = string;
type FilaCelda = "sí" | "no" | null;
// Celda por value de columna: en la CTPAT default suciedad / plagas / fauna.
type FilaCont = Record<string, FilaCelda>;
interface ContenedorInspSection {
  evidencia: EvidenciaImg[];
  altura: string; ancho: string; longitud: string;
  // Modo "filas" (ej. CTPAT default): una columna por opción del checkbox.
  filas: FilaCont[];
  // Modo "puntos" (ej. BASC, custom): radio Sí/No + comentario + evidencia
  // propios por punto, igual que tractor — cuál de los dos aplica lo decide
  // el `modo` de la forma resuelta para el subtipo de esta unidad.
  puntos: PuntoInsp[];
  // Comentario general — solo se usa/muestra cuando la forma de contenedor es custom.
  comentarioGeneral: string;
}
interface UnitInspData {
  contenedor: ContenedorInspSection | null; // null para solo_remolque
}
type InspTabDef =
  | { kind: "tractor" }
  | { kind: "unidad"; seccion: "contenedor" | "remolque"; unitIdx: number; label: string };

interface InspeccionEntradaModalProps {
  recordId: string;
  unidades: UnidadItem[];
  inspeccionesDone: { tipo: string; unidad?: number; url?: string }[];
  placaVehiculo?: string | null;
  placaTarjetaCirculacion?: string | null;
  documentosAdicionales?: { file_url: string; file_name: string; tipo?: string }[];
  tipoPrefix?: string;
  ubicacion?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}

function InspeccionEntradaModal(props: InspeccionEntradaModalProps) {
  const { data: puntos, isLoading, error } = useInspeccionPuntosTransportista(props.ubicacion);

  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 flex flex-col items-center gap-3 text-center">
          <p className="text-xs text-gray-600">No se pudieron cargar los puntos de inspección.</p>
          <button
            type="button"
            onClick={props.onClose}
            className="h-9 px-4 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    );
  }

  if (isLoading || !puntos) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-8 flex flex-col items-center gap-3">
          <span className="w-6 h-6 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-gray-500">Cargando puntos de inspección…</p>
        </div>
      </div>
    );
  }

  return (
    <InspeccionEntradaModalContent
      {...props}
      puntosTractor={puntos.puntosTractor}
      tractorFormId={puntos.tractorFormId}
      tractorComentarioFieldId={puntos.tractorComentarioFieldId}
      tractorEvidenciaFieldId={puntos.tractorEvidenciaFieldId}
      tractorAdmiteEvidenciaGeneral={puntos.tractorAdmiteEvidenciaGeneral}
      contenedorPorSubtipo={puntos.contenedorPorSubtipo}
      remolque={puntos.remolque}
      configuradas={puntos.configuradas}
      avisosConfig={puntos.avisos}
    />
  );
}

// Problemas de la configuración de inspecciones de la ubicación (ej. filas
// duplicadas): se muestran en vez de resolverse en silencio.
function AvisosConfigInspeccion({ avisos, className = "mx-5 mt-4" }: { avisos: string[]; className?: string }) {
  if (!avisos.length) return null;
  return (
    <div className={cn("flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2", className)}>
      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
      <div className="text-[11px] text-amber-700 space-y-0.5">
        {avisos.map((a, i) => <p key={i}>{a}</p>)}
      </div>
    </div>
  );
}

// Encabezado de bloque de la forma (campo `description`, ej. "Trailer") antes
// del primer punto de ese bloque.
function SeccionDePuntos({ titulo }: { titulo: string }) {
  return (
    <p className="pt-3 pb-1 text-[10px] font-bold text-gray-400 uppercase tracking-widest border-b border-gray-100">
      {titulo}
    </p>
  );
}

// Marca la forma de inspección como vieja tras un error al guardar (el back
// rechaza un form_id que ya no está configurado): al volver a abrir el modal se
// pide la configuración de nuevo. No se refresca mientras el modal está abierto
// porque el estado capturado depende de los puntos actuales.
function marcarFormasInspeccionViejas(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["inspeccionPuntosTransportista"], refetchType: "none" });
}

function InspeccionEntradaModalContent({
  recordId,
  unidades,
  inspeccionesDone,
  tipoPrefix,
  onClose,
  onSaved,
  puntosTractor,
  tractorFormId,
  tractorComentarioFieldId,
  tractorEvidenciaFieldId,
  tractorAdmiteEvidenciaGeneral,
  contenedorPorSubtipo,
  remolque,
  configuradas,
  avisosConfig,
}: InspeccionEntradaModalProps & {
  puntosTractor: PuntoConId[];
  tractorFormId: string;
  tractorComentarioFieldId: string | null;
  tractorEvidenciaFieldId: string | null;
  tractorAdmiteEvidenciaGeneral: boolean;
  contenedorPorSubtipo: Record<"caja_seca" | "refrigerado", ContenedorFormResuelta>;
  remolque: ContenedorFormResuelta | null;
  configuradas: InspeccionesConfiguradas;
  avisosConfig: string[];
}) {
  const queryClient = useQueryClient();
  const seccionDe = (u: UnidadItem) => seccionInspeccionUnidad(u, configuradas);
  const nombreDe = (u: UnidadItem) => nombreInspeccionUnidad(u, configuradas);
  // Forma resuelta para la unidad: la de remolque o la de contenedor según su
  // subtipo real (ver subtipoInspeccionUnidad) — cada unidad puede usar una
  // distinta. El remolque se captura en la misma sección que el contenedor.
  const contenedorCfg = (u: UnidadItem): ContenedorFormResuelta =>
    seccionDe(u) === "remolque" && remolque
      ? remolque
      : contenedorPorSubtipo[subtipoInspeccionUnidad(u, configuradas)];
  useBodyScrollLock(true);
  const withPrefix = (tipo: string) => tipoPrefix ? `${tipoPrefix}_${tipo}` : tipo;
  const buildTipoKey = (tipo: string, unidad?: number) =>
    unidad !== undefined ? `${withPrefix(tipo)}_${unidad}` : withPrefix(tipo);
  const isDone = (tipo: string, unidad?: number) =>
    inspeccionesDone.some((i) => i.tipo === buildTipoKey(tipo, unidad));
  const [activeTab, setActiveTab] = useState(0);
  const [tractorEvidencia, setTractorEvidencia] = useState<EvidenciaImg[]>([]);
  const [uploadingSection, setUploadingSection] = useState<string | null>(null);
  const [draggingSection, setDraggingSection] = useState<string | null>(null);
  const dragCounterRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Subida directa de un documento ligado (ej. foto de placa / tarjeta de
  // circulación) desde esta misma pantalla — se guarda igual que desde el
  // panel de Documentos, así que aparece de inmediato en ambos lugares.
  const [, setUploadingPlacaDoc] = useState<string | null>(null);
  const placaDocInputRef = useRef<HTMLInputElement>(null);
  const pendingPlacaSlugRef = useRef<string | null>(null);

  const handlePlacaDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const slug = pendingPlacaSlugRef.current;
    e.target.value = "";
    pendingPlacaSlugRef.current = null;
    if (!file || !slug) return;
    setUploadingPlacaDoc(slug);
    try {
      const res = await uploadImage(file);
      if (!res?.file) throw new Error("upload failed");
      await saveBitacoraTransportistaRecord(recordId, "documentos", {
        documentos_adicionales: { file_url: res.file, file_name: res.file_name ?? file.name, tipo: slug, index: null },
      });
      onSaved?.();
      toast.success("Documento guardado");
    } catch {
      toast.error("Error al subir el documento");
    } finally {
      setUploadingPlacaDoc(null);
    }
  };
  const pendingSectionRef = useRef<string | null>(null);
  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const checkTabsScroll = () => {
    const el = tabsScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 0);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  };
  const scrollTabs = (dir: "left" | "right") => {
    tabsScrollRef.current?.scrollBy({ left: dir === "left" ? -120 : 120, behavior: "smooth" });
  };
  const emptyPunto = (): PuntoInsp => ({ value: null, comentario: "", fotos: [] });
  const emptyContenedorSection = (cfg: ContenedorFormResuelta): ContenedorInspSection => ({
    evidencia: [], altura: "", ancho: "", longitud: "", comentarioGeneral: "",
    filas: (cfg.modo === "filas" ? cfg.filas : []).map((fila) =>
      Object.fromEntries(fila.opciones.map((o) => [o.value, null as FilaCelda]))),
    puntos: (cfg.modo === "puntos" ? cfg.puntos : []).map(emptyPunto),
  });
  const celdasDeFila = (f: FilaCont): FilaCelda[] => Object.values(f);
  const [tractorPuntos, setTractorPuntos] = useState<PuntoInsp[]>(puntosTractor.map(emptyPunto));
  // Comentario general de tractor — solo se usa/muestra cuando la forma es custom.
  const [comentarioGeneralTractor, setComentarioGeneralTractor] = useState("");
  const [unitsData, setUnitsData] = useState<UnitInspData[]>(() =>
    unidades.map((u) => ({
      contenedor: seccionDe(u) ? emptyContenedorSection(contenedorCfg(u)) : null,
    }))
  );

  // Tab list: Tractor siempre primero; cada unidad agrega pestaña solo si lleva
  // inspección (ver seccionInspeccionUnidad).
  const inspTabs: InspTabDef[] = [
    { kind: "tractor" },
    ...unidades.flatMap((u, i): InspTabDef[] => {
      const seccion = seccionDe(u);
      return seccion ? [{ kind: "unidad", seccion, unitIdx: i, label: `Unidad ${i + 1} · ${nombreDe(u)}` }] : [];
    }),
  ];
  useEffect(() => { checkTabsScroll(); }, [inspTabs.length]);

  const tractorEval = tractorPuntos.filter((p) => p.value !== null).length;

  const contenedorEval = (d: UnitInspData, cfg: ContenedorFormResuelta) =>
    cfg.modo === "puntos"
      ? (d.contenedor?.puntos ?? []).filter((p) => p.value !== null).length
      : (d.contenedor?.filas ?? []).filter((f) => celdasDeFila(f).some((v) => v !== null)).length;


  const setTractorPunto = (i: number, val: SiNoVal) =>
    setTractorPuntos((p) =>
      p.map((pt, idx) => idx !== i ? pt : { ...pt, value: pt.value === val ? null : val, comentario: pt.value === val ? "" : pt.comentario })
    );

  const setTractorComentario = (i: number, text: string) =>
    setTractorPuntos((p) => p.map((pt, idx) => idx !== i ? pt : { ...pt, comentario: text }));

  // Contenedor en modo "puntos" (ej. BASC) — mismo patrón que tractor, pero
  // por unidad.
  const setContenedorPunto = (ui: number, i: number, val: SiNoVal) =>
    setUnitsData((p) => p.map((u, idx) => {
      if (idx !== ui || !u.contenedor) return u;
      return {
        ...u,
        contenedor: {
          ...u.contenedor,
          puntos: u.contenedor.puntos.map((pt, pidx) =>
            pidx !== i ? pt : { ...pt, value: pt.value === val ? null : val, comentario: pt.value === val ? "" : pt.comentario }
          ),
        },
      };
    }));

  const setContenedorPuntoComentario = (ui: number, i: number, text: string) =>
    setUnitsData((p) => p.map((u, idx) => {
      if (idx !== ui || !u.contenedor) return u;
      return {
        ...u,
        contenedor: { ...u.contenedor, puntos: u.contenedor.puntos.map((pt, pidx) => pidx !== i ? pt : { ...pt, comentario: text }) },
      };
    }));

  const cycleCelda = (v: FilaCelda): FilaCelda => (v === null ? "sí" : v === "sí" ? "no" : null);
  const setFilaVal = (ui: number, fi: number, opcion: FilaOpcion) =>
    setUnitsData((p) =>
      p.map((u, i) => {
        if (i !== ui || !u.contenedor) return u;
        return {
          ...u,
          contenedor: {
            ...u.contenedor,
            filas: u.contenedor.filas.map((f, j) => {
              if (j !== fi) return f;
              if (opcion === "todos") {
                const allSi = celdasDeFila(f).every((v) => v === "sí");
                const next: FilaCelda = allSi ? null : "sí";
                return Object.fromEntries(Object.keys(f).map((col) => [col, next]));
              }
              return { ...f, [opcion]: cycleCelda(f[opcion] ?? null) };
            }),
          },
        };
      })
    );

  const setContenedorMeasure = (ui: number, field: "altura" | "ancho" | "longitud", val: string) =>
    setUnitsData((p) =>
      p.map((u, i) => {
        if (i !== ui || !u.contenedor) return u;
        return { ...u, contenedor: { ...u.contenedor, [field]: val } };
      })
    );

  const setContenedorComentarioGeneral = (ui: number, val: string) =>
    setUnitsData((p) =>
      p.map((u, i) => {
        if (i !== ui || !u.contenedor) return u;
        return { ...u, contenedor: { ...u.contenedor, comentarioGeneral: val } };
      })
    );

  const [saving, setSaving] = useState(false);

  // El value real de "Sí"/"No" en Linkaform no siempre es el string "sí"/"no"
  // (ver PuntoConId.siValue/noValue) — se resuelve por punto, no por texto fijo.
  const resolverResultado = (valor: SiNoVal, punto: PuntoConId): string | null => {
    if (valor === "sí") return punto.siValue ?? valor;
    if (valor === "no") return punto.noValue ?? valor;
    return null;
  };

  // Un punto solo se exige (comentario/evidencia requeridos en Linkaform) si el
  // usuario YA lo contestó (value !== null) — un punto sin tocar nunca bloquea
  // el guardado de los demás. Linkaform rechaza el POST completo de la sección
  // si algún punto tocado le falta un campo requerido (ver "Answer N was
  // rejected" en la respuesta), así que hay que detectarlo antes de mandar.
  const validarPuntosRequeridos = (puntos: PuntoConId[], respuestas: PuntoInsp[], seccion: string): string[] => {
    const faltantes: string[] = [];
    puntos.forEach((punto, i) => {
      const r = respuestas[i];
      if (!r || r.value === null) return;
      if (punto.evidenciaRequired && r.fotos.length === 0) {
        faltantes.push(`${seccion} · "${punto.label}": falta subir evidencia`);
      }
      if (punto.comentarioRequired && !r.comentario.trim()) {
        faltantes.push(`${seccion} · "${punto.label}": falta el comentario`);
      }
    });
    return faltantes;
  };

  const buildPayload = () => {
    const inspecciones: unknown[] = [];

    // Tractor — siempre por field_id (ver extractPuntos: detecta comentario/
    // evidencia por adyacencia, funciona igual para la forma default o una custom).
    inspecciones.push({
      tipo: withPrefix("tractor"),
      form_id: tractorFormId,
      puntos: puntosTractor.map((punto, i) => ({
        field_id: punto.field_id,
        resultado: resolverResultado(tractorPuntos[i].value, punto),
        comentario_field_id: punto.comentarioFieldId,
        comentario: punto.comentarioFieldId ? tractorPuntos[i].comentario : undefined,
        evidencia_field_id: punto.evidenciaFieldId,
        fotos: punto.evidenciaFieldId ? tractorPuntos[i].fotos : undefined,
      })),
      comentario_general_field_id: tractorComentarioFieldId,
      comentario_general: comentarioGeneralTractor,
      evidencia_general_field_id: tractorEvidenciaFieldId,
      evidencias: tractorAdmiteEvidenciaGeneral ? tractorEvidencia : [],
    });

    // Unidades
    unidades.forEach((u, i) => {
      const d = unitsData[i];
      if (!d) return;

      // Contenedor o remolque (solo si aplica)
      const seccion = seccionDe(u);
      if (seccion && d.contenedor) {
        const sec = d.contenedor;
        const cfg = contenedorCfg(u);
        inspecciones.push({
          tipo: withPrefix(seccion),
          unidad: i + 1,
          form_id: cfg.formId,
          ...(cfg.modo === "puntos"
            ? {
                puntos: cfg.puntos.map((punto, pi) => ({
                  field_id: punto.field_id,
                  resultado: resolverResultado(sec.puntos[pi].value, punto),
                  comentario_field_id: punto.comentarioFieldId,
                  comentario: punto.comentarioFieldId ? sec.puntos[pi].comentario : undefined,
                  evidencia_field_id: punto.evidenciaFieldId,
                  fotos: punto.evidenciaFieldId ? sec.puntos[pi].fotos : undefined,
                })),
              }
            : {
                medidas: {
                  altura: sec.altura,
                  ancho: sec.ancho,
                  longitud: sec.longitud,
                },
                filas: cfg.filas.map((punto, fi) => {
                  const f = sec.filas[fi] ?? {};
                  return {
                    field_id: punto.field_id,
                    // Values reales de las opciones marcadas con "sí".
                    valores: punto.opciones.map((o) => o.value).filter((col) => f[col] === "sí"),
                  };
                }),
              }),
          comentario_general_field_id: cfg.comentarioGeneralFieldId,
          comentario_general: sec.comentarioGeneral,
          evidencia_general_field_id: cfg.evidenciaGeneralFieldId,
          evidencias: cfg.admiteEvidenciaGeneral ? sec.evidencia : [],
        });
      }
    });

    return inspecciones;
  };

  const handleGuardar = async () => {
    const faltantes: string[] = [
      ...validarPuntosRequeridos(puntosTractor, tractorPuntos, "Tractor / Cabezal"),
      ...unidades.flatMap((u, i) => {
        const d = unitsData[i];
        if (!d?.contenedor) return [];
        const cfg = contenedorCfg(u);
        if (cfg.modo !== "puntos") return [];
        return validarPuntosRequeridos(cfg.puntos, d.contenedor.puntos, `Unidad ${i + 1} · ${nombreDe(u)}`);
      }),
    ];
    if (faltantes.length > 0) {
      toast.error(faltantes.length === 1 ? faltantes[0] : `${faltantes[0]} (+${faltantes.length - 1} más)`);
      return;
    }
    setSaving(true);
    try {
      await saveInspeccionesTransportista(recordId, buildPayload());
      toast.success("Inspección guardada");
      onSaved?.();
      onClose();
    } catch {
      marcarFormasInspeccionViejas(queryClient);
      toast.error("Error al guardar la inspección");
    } finally {
      setSaving(false);
    }
  };

  // Upload target keys:
  //   "ev:tractor"         → evidencia de sección tractor
  //   "ev:contenedor:N"    → evidencia de sección contenedor unidad N
  //   "pt:tractor:I"       → foto del punto I de tractor

  const triggerUpload = (key: string) => {
    pendingSectionRef.current = key;
    fileInputRef.current?.click();
  };

  const addImg = (key: string, img: EvidenciaImg) => {
    const parts = key.split(":");
    if (parts[0] === "ev") {
      const [, kind, uiStr] = parts;
      if (kind === "tractor") {
        setTractorEvidencia((p) => [...p, img]);
      } else {
        const ui = parseInt(uiStr);
        setUnitsData((p) => p.map((u, i) => {
          if (i !== ui || !u.contenedor) return u;
          return { ...u, contenedor: { ...u.contenedor, evidencia: [...u.contenedor.evidencia, img] } };
        }));
      }
    } else {
      // "pt:tractor:I" o "pt:contenedor:U:I"
      const [, kind, a, b] = parts;
      if (kind === "tractor") {
        const pi = parseInt(a);
        setTractorPuntos((p) => p.map((pt, i) => i !== pi ? pt : { ...pt, fotos: [...pt.fotos, img] }));
      } else {
        const ui = parseInt(a);
        const pi = parseInt(b);
        setUnitsData((p) => p.map((u, idx) => {
          if (idx !== ui || !u.contenedor) return u;
          return {
            ...u,
            contenedor: {
              ...u.contenedor,
              puntos: u.contenedor.puntos.map((pt, pidx) => pidx !== pi ? pt : { ...pt, fotos: [...pt.fotos, img] }),
            },
          };
        }));
      }
    }
  };

  const removeImg = (key: string, imgIdx: number) => {
    const parts = key.split(":");
    if (parts[0] === "ev") {
      const [, kind, uiStr] = parts;
      if (kind === "tractor") {
        setTractorEvidencia((p) => p.filter((_, i) => i !== imgIdx));
      } else {
        const ui = parseInt(uiStr);
        setUnitsData((p) => p.map((u, i) => {
          if (i !== ui || !u.contenedor) return u;
          return { ...u, contenedor: { ...u.contenedor, evidencia: u.contenedor.evidencia.filter((_, j) => j !== imgIdx) } };
        }));
      }
    } else {
      const [, kind, a, b] = parts;
      if (kind === "tractor") {
        const pi = parseInt(a);
        setTractorPuntos((p) => p.map((pt, i) => i !== pi ? pt : { ...pt, fotos: pt.fotos.filter((_, j) => j !== imgIdx) }));
      } else {
        const ui = parseInt(a);
        const pi = parseInt(b);
        setUnitsData((p) => p.map((u, idx) => {
          if (idx !== ui || !u.contenedor) return u;
          return {
            ...u,
            contenedor: {
              ...u.contenedor,
              puntos: u.contenedor.puntos.map((pt, pidx) => pidx !== pi ? pt : { ...pt, fotos: pt.fotos.filter((_, j) => j !== imgIdx) }),
            },
          };
        }));
      }
    }
  };

  const uploadEvidenciaFiles = async (key: string, files: File[]) => {
    if (!files.length) return;
    setUploadingSection(key);
    try {
      await Promise.all(
        files.map(async (file) => {
          const res = await uploadImage(file);
          if (res?.file) addImg(key, { file_url: res.file, file_name: res.file_name });
        }),
      );
    } catch {
      toast.error("Error al subir la evidencia");
    } finally {
      setUploadingSection(null);
    }
  };

  const handleEvidenciaFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    const key = pendingSectionRef.current;
    e.target.value = "";
    pendingSectionRef.current = null;
    if (!files.length || !key) return;
    await uploadEvidenciaFiles(key, files);
  };

  const Spinner = ({ className }: { className?: string }) => (
    <svg className={cn("animate-spin", className)} viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
    </svg>
  );

  const renderEvidence = (sectionLabel: string, evKey: string, evidencias: EvidenciaImg[], sugeridas?: string) => {
    const loading = uploadingSection === evKey;
    const hasImgs = evidencias.length > 0;
    const isDragging = draggingSection === evKey;
    const dragHandlers = {
      onDragEnter: (e: React.DragEvent) => {
        e.preventDefault();
        dragCounterRef.current++;
        setDraggingSection(evKey);
      },
      onDragOver: (e: React.DragEvent) => e.preventDefault(),
      onDragLeave: () => {
        dragCounterRef.current--;
        if (dragCounterRef.current === 0) setDraggingSection(null);
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        dragCounterRef.current = 0;
        setDraggingSection(null);
        uploadEvidenciaFiles(evKey, Array.from(e.dataTransfer.files));
      },
    };
    return (
      <div className="space-y-2">
        <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5" /> {sectionLabel}
        </p>
        {!hasImgs ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => triggerUpload(evKey)}
            {...dragHandlers}
            className={cn(
              "w-full rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center gap-1.5 py-6 disabled:opacity-60",
              isDragging ? "border-blue-400 bg-blue-50/60" : "border-gray-200 bg-gray-50/40 hover:border-blue-300 hover:bg-blue-50/40",
            )}>
            {loading
              ? <span className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
              : <Camera className={cn("w-5 h-5", isDragging ? "text-blue-400" : "text-gray-300")} />}
            <span className="text-sm text-gray-400 font-medium">{isDragging ? "Suelta aquí" : "Subir fotografías"}</span>
            <span className="text-[11px] text-gray-300">Puedes seleccionar múltiples fotos</span>
          </button>
        ) : (
          <div className="flex flex-wrap gap-2" {...dragHandlers}>
            {evidencias.map((img, i) => (
              <div key={i} className="relative w-16 h-16 shrink-0">
                <Image src={img.file_url} fill className="object-cover rounded-lg border border-gray-200" alt="" unoptimized />
                <button
                  type="button"
                  onClick={() => removeImg(evKey, i)}
                  className="absolute -top-1 -right-1 z-10 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center shadow">
                  <X className="w-2.5 h-2.5 text-white" />
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={loading}
              onClick={() => triggerUpload(evKey)}
              className={cn(
                "w-16 h-16 rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center gap-1 disabled:opacity-60 shrink-0",
                isDragging ? "border-blue-400 bg-blue-50/60 text-blue-400" : "border-gray-200 hover:border-blue-300 hover:bg-blue-50/40 text-gray-300",
              )}>
              {loading
                ? <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                : <Camera className="w-4 h-4" />}
              {!loading && <span className="text-[10px]">{isDragging ? "Suelta" : "Agregar"}</span>}
            </button>
          </div>
        )}
        {sugeridas && (
          <p className="text-[11px] text-gray-500 leading-relaxed">
            <span className="font-semibold">Fotos sugeridas:</span> {sugeridas}
          </p>
        )}
      </div>
    );
  };

  const renderSiNoRow = (
    label: string,
    idx: number,
    punto: PuntoInsp,
    onSet: (v: SiNoVal) => void,
    onComentario: (text: string) => void,
    ptKey: string,
    locked: boolean = false,
    // Formas custom: solo se guarda el resultado por punto — comentario y foto
    // pasan a ser generales para toda la inspección (ver "Comentario general").
    ocultarComentarioYFoto: boolean = false,
  ) => {
    const uploadingFoto = uploadingSection === ptKey;
    return (
      <div key={idx} className={cn("border-b border-gray-50 last:border-0", locked && "opacity-40")}>
        <div className="flex items-center gap-2 py-2.5">
          <span className="text-[11px] text-gray-400 w-5 text-right shrink-0">{idx + 1}.</span>
          <span className="text-xs text-gray-700 flex-1 leading-snug">{label}</span>
          {locked
            ? <Lock className="w-3.5 h-3.5 text-gray-300 shrink-0" />
            : <HelpCircle className="w-3.5 h-3.5 text-gray-200 shrink-0" />
          }
          <button
            type="button"
            onClick={() => onSet("sí")}
            disabled={locked}
            className={cn(
              "h-7 w-9 rounded-full text-[11px] font-bold transition-colors shrink-0",
              locked && "cursor-not-allowed",
              punto.value === "sí" ? "bg-blue-600 text-white" : "border border-gray-200 text-gray-400 hover:border-blue-300"
            )}
          >
            Sí
          </button>
          <button
            type="button"
            onClick={() => onSet("no")}
            disabled={locked}
            className={cn(
              "h-7 w-9 rounded-full text-[11px] font-bold transition-colors shrink-0",
              locked && "cursor-not-allowed",
              punto.value === "no" ? "bg-red-500 text-white border-red-500" : "border border-gray-200 text-gray-400 hover:border-red-300"
            )}
          >
            No
          </button>
          {!ocultarComentarioYFoto && (
            <button
              type="button"
              onClick={() => triggerUpload(ptKey)}
              disabled={uploadingFoto || locked}
              className={cn(
                "relative w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors",
                locked && "cursor-not-allowed",
                punto.fotos.length > 0
                  ? "border-blue-400 bg-blue-50 text-blue-500"
                  : "border-gray-200 hover:border-blue-300 text-gray-300"
              )}
            >
              {uploadingFoto
                ? <Spinner className="w-3.5 h-3.5 text-blue-400" />
                : <Camera className="w-3.5 h-3.5" />
              }
              {punto.fotos.length > 0 && !uploadingFoto && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                  {punto.fotos.length}
                </span>
              )}
            </button>
          )}
        </div>
        {!ocultarComentarioYFoto && punto.fotos.length > 0 && (
          <div className="pb-2.5 pl-6 flex gap-2 flex-wrap">
            {punto.fotos.map((img, fi) => (
              <div key={fi} className="relative w-12 h-12 rounded-lg overflow-hidden border border-gray-200 shrink-0">
                <Image src={img.file_url} fill className="object-cover" alt="" unoptimized />
                <button
                  type="button"
                  onClick={() => removeImg(ptKey, fi)}
                  className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center shadow"
                >
                  <X className="w-2.5 h-2.5 text-white" />
                </button>
              </div>
            ))}
          </div>
        )}
        {!ocultarComentarioYFoto && punto.value === "no" && (
          <div className="pb-2.5 pl-6">
            <textarea
              rows={2}
              disabled={locked}
              placeholder="Añadir comentario u observación…"
              value={punto.comentario}
              onChange={(e) => onComentario(e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:border-red-300 resize-none disabled:cursor-not-allowed"
            />
          </div>
        )}
      </div>
    );
  };

  const renderDoneBanner = (tipo: string, unidad?: number) => {
    const key = buildTipoKey(tipo, unidad);
    const rec = inspeccionesDone.find((i) => i.tipo === key);
    if (!rec) return null;
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-xl px-4 py-3">
          <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-green-700">Inspección ya realizada</p>
            <p className="text-[11px] text-green-600">Esta sección fue inspeccionada anteriormente.</p>
          </div>
        </div>
        {rec.url && <InspeccionRecordContent url={rec.url} tipo={key} />}
      </div>
    );
  };

  // Puntos con el título de su bloque de la forma antes del primero de cada uno.
  const renderPuntosConSecciones = (puntos: PuntoConId[], renderPunto: (punto: PuntoConId, i: number) => React.ReactNode) =>
    puntos.map((punto, i) => (
      <React.Fragment key={punto.field_id}>
        {punto.seccion && punto.seccion !== puntos[i - 1]?.seccion && <SeccionDePuntos titulo={punto.seccion} />}
        {renderPunto(punto, i)}
      </React.Fragment>
    ));

  const renderTractorTab = () => {
    const done = isDone("tractor");
    return (
      <div className="p-5 space-y-4">
        {renderDoneBanner("tractor")}
        {!done && (
          <>
            {/* Sin campo libre para fotos generales (ej. BASC, donde cada punto
                trae su evidencia) no se ofrece: antes caían en el punto 1. */}
            {tractorAdmiteEvidenciaGeneral && renderEvidence("Fotografías", "ev:tractor", tractorEvidencia, "Placa del vehículo · Tarjeta de circulación · Vista frontal · Vista lateral · Vista trasera")}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-1.5">
                Inspección de {puntosTractor.length} puntos
                <HelpCircle className="w-3.5 h-3.5 text-gray-300" />
              </span>
              <span className="text-[11px] font-bold text-orange-500 bg-orange-50 px-2.5 py-0.5 rounded-full">
                {tractorEval} / {puntosTractor.length} evaluados
              </span>
            </div>
            <div>
              {renderPuntosConSecciones(puntosTractor, (punto, i) =>
                renderSiNoRow(
                  punto.label, i, tractorPuntos[i],
                  (val) => setTractorPunto(i, val), (text) => setTractorComentario(i, text),
                  `pt:tractor:${i}`,
                  i > 0 && tractorPuntos[i - 1].value === null,
                  !punto.comentarioFieldId && !punto.evidenciaFieldId,
                )
              )}
            </div>
            {tractorComentarioFieldId && (
              <div>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Comentario general</p>
                <textarea
                  rows={3}
                  placeholder="Añadir comentario u observación de toda la inspección…"
                  value={comentarioGeneralTractor}
                  onChange={(e) => setComentarioGeneralTractor(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:border-blue-300 resize-none"
                />
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const renderMeasures = (
    section: ContenedorInspSection,
    onMeasure: (field: "altura" | "ancho" | "longitud", val: string) => void,
    labels: MedidasLabels,
  ) => (
    <div className="grid grid-cols-3 gap-3">
      {(["altura", "ancho", "longitud"] as const).map((field) => (
        <div key={field}>
          <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">
            {labels[field]}
          </p>
          <input
            className="w-full h-8 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400"
            placeholder={field === "longitud" ? "ej. 16.1m" : "ej. 2.4m"}
            value={section[field]}
            onChange={(e) => onMeasure(field, e.target.value)}
          />
        </div>
      ))}
    </div>
  );

  const renderUnidadTab = (seccion: "contenedor" | "remolque", unitIdx: number) => {
    const u = unidades[unitIdx];
    const d = unitsData[unitIdx];
    const sec = d?.contenedor;
    if (!sec || !u) return null;
    const cfg = contenedorCfg(u);
    const done = isDone(seccion, unitIdx + 1);
    const eval_ = contenedorEval(d, cfg);

    // Modo "puntos" (ej. BASC, custom): mismo render que Tractor — radio
    // Sí/No + comentario + evidencia propios por punto.
    if (cfg.modo === "puntos") {
      return (
        <div className="p-5 space-y-4">
          {renderDoneBanner(seccion, unitIdx + 1)}
          {!done && <>
          {cfg.admiteEvidenciaGeneral && renderEvidence(`EVIDENCIA · ${nombreDe(u).toUpperCase()} · ENTRADA`, `ev:contenedor:${unitIdx}`, sec.evidencia)}
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-1.5">
              Unidad {unitIdx + 1} · {nombreDe(u)} · Inspección de {cfg.puntos.length} puntos
              <HelpCircle className="w-3.5 h-3.5 text-gray-300" />
            </span>
            <span className="text-[11px] font-bold text-orange-500 bg-orange-50 px-2.5 py-0.5 rounded-full">
              {eval_} / {cfg.puntos.length} evaluados
            </span>
          </div>
          <div>
            {renderPuntosConSecciones(cfg.puntos, (punto, i) =>
              renderSiNoRow(
                punto.label, i, sec.puntos[i],
                (val) => setContenedorPunto(unitIdx, i, val), (text) => setContenedorPuntoComentario(unitIdx, i, text),
                `pt:contenedor:${unitIdx}:${i}`,
                i > 0 && sec.puntos[i - 1].value === null,
                !punto.comentarioFieldId && !punto.evidenciaFieldId,
              )
            )}
          </div>
          {cfg.comentarioGeneralFieldId && (
            <div>
              <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Comentario general</p>
              <textarea
                rows={3}
                placeholder="Añadir comentario u observación de toda la inspección…"
                value={sec.comentarioGeneral}
                onChange={(e) => setContenedorComentarioGeneral(unitIdx, e.target.value)}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:border-blue-300 resize-none"
              />
            </div>
          )}
          </>}
        </div>
      );
    }

    // Modo "filas" (ej. forma CTPAT default): una columna por opción de los
    // checkbox de la forma (en la default: suciedad / plagas / fauna).
    return (
      <div className="p-5 space-y-4">
        {renderDoneBanner(seccion, unitIdx + 1)}
        {!done && <>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-1.5">
            Unidad {unitIdx + 1} · {nombreDe(u)}
            <HelpCircle className="w-3.5 h-3.5 text-gray-300" />
          </span>
          <span className="text-[11px] font-bold text-orange-500 bg-orange-50 px-2.5 py-0.5 rounded-full">
            {eval_} / {cfg.filas.length} evaluados
          </span>
        </div>
        {cfg.admiteEvidenciaGeneral && renderEvidence(`EVIDENCIA · ${nombreDe(u).toUpperCase()} · ENTRADA`, `ev:contenedor:${unitIdx}`, sec.evidencia)}
        {renderMeasures(sec, (field, val) => setContenedorMeasure(unitIdx, field, val), cfg.medidasLabelsContenedor)}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr>
                <th className="text-[9px] font-bold text-gray-400 uppercase tracking-widest text-left pb-2 pr-3">
                  Punto de inspección
                </th>
                {[{ value: "todos", label: "Todos" }, ...cfg.columnas].map((c) => (
                  <th key={c.value} className="text-[9px] font-bold text-gray-400 uppercase tracking-widest pb-2 px-1.5 text-center w-14">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sec.filas.map((fila, fi) => {
                const celdas = celdasDeFila(fila);
                const allSi = celdas.length > 0 && celdas.every((v) => v === "sí");
                const anyEval = celdas.some((v) => v !== null);
                const hasNo = celdas.some((v) => v === "no");
                return (
                  <tr key={fi} className={cn("border-t border-gray-50", hasNo && "bg-red-50/30", !hasNo && anyEval && "bg-green-50/30")}>
                    <td className="py-2 pr-3 text-xs text-gray-700 leading-snug">{cfg.filas[fi]?.label}</td>
                    <td className="py-2 px-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => setFilaVal(unitIdx, fi, "todos")}
                        className={cn(
                          "w-5 h-5 rounded border-2 flex items-center justify-center mx-auto transition-colors",
                          allSi ? "bg-green-500 border-green-500" : "border-gray-200 hover:border-green-400"
                        )}
                      >
                        {allSi && <Check className="w-3 h-3 text-white" />}
                      </button>
                    </td>
                    {cfg.columnas.map(({ value: col }) => {
                      // La fila no tiene esa opción en la forma: celda vacía.
                      if (!(col in fila)) return <td key={col} />;
                      const v = fila[col];
                      return (
                        <td key={col} className="py-2 px-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => setFilaVal(unitIdx, fi, col)}
                            className={cn(
                              "w-5 h-5 rounded border-2 flex items-center justify-center mx-auto transition-colors",
                              v === "sí" ? "bg-green-500 border-green-500" :
                              v === "no" ? "bg-red-500 border-red-500" :
                              "border-gray-200 hover:border-gray-400"
                            )}
                          >
                            {v === "sí" && <Check className="w-3 h-3 text-white" />}
                            {v === "no" && <X className="w-3 h-3 text-white" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {cfg.comentarioGeneralFieldId && (
          <div>
            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Comentario general</p>
            <textarea
              rows={3}
              placeholder="Añadir comentario u observación de toda la inspección…"
              value={sec.comentarioGeneral}
              onChange={(e) => setContenedorComentarioGeneral(unitIdx, e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:border-blue-300 resize-none"
            />
          </div>
        )}
        </>}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-4.5 h-4.5 text-blue-600" />
          </div>
          <p className="text-sm font-bold text-gray-800 flex-1">{tipoPrefix === "salida" ? "Inspección De Salida" : "Inspección De Entrada"}</p>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        {/* Tabs con scroll por flechas */}
        <div className="relative border-b border-gray-100 shrink-0">
          {canScrollLeft && (
            <>
              <div className="absolute left-0 top-0 bottom-0 w-10 bg-gradient-to-r from-white to-transparent z-10 pointer-events-none" />
              <button type="button" onClick={() => scrollTabs("left")}
                className="absolute left-0 top-1/2 -translate-y-1/2 z-20 w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-700 transition-colors">
                <ChevronLeft className="w-4 h-4" />
              </button>
            </>
          )}
          {canScrollRight && (
            <>
              <div className="absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-white to-transparent z-10 pointer-events-none" />
              <button type="button" onClick={() => scrollTabs("right")}
                className="absolute right-0 top-1/2 -translate-y-1/2 z-20 w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-700 transition-colors">
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
          <div
            ref={tabsScrollRef}
            onScroll={checkTabsScroll}
            className="flex overflow-x-auto px-5 gap-0"
            style={{ scrollbarWidth: "none" }}
          >
            {inspTabs.map((tab, i) => {
              const label = tab.kind === "tractor" ? "Tractor / Cabezal" : tab.label;
              const done = tab.kind === "tractor"
                ? isDone("tractor")
                : isDone(tab.seccion, tab.unitIdx + 1);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => { setActiveTab(i); setTimeout(checkTabsScroll, 50); }}
                  className={cn(
                    "py-2.5 px-1 mr-5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5",
                    activeTab === i
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-gray-400 hover:text-gray-600"
                  )}
                >
                  {label}
                  {done && <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          <AvisosConfigInspeccion avisos={avisosConfig} />
          {(() => {
            const tab = inspTabs[activeTab];
            if (!tab) return null;
            if (tab.kind === "tractor") return renderTractorTab();
            return renderUnidadTab(tab.seccion, tab.unitIdx);
          })()}
        </div>

        {/* Hidden file input for evidence uploads */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png"
          multiple
          className="hidden"
          onChange={handleEvidenciaFileChange}
        />
        <input
          ref={placaDocInputRef}
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={handlePlacaDocFileChange}
        />

        {/* Footer */}
        <div className="flex items-center gap-3 px-5 py-4 border-t border-gray-100 bg-gray-50/60 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
          >
            Cancelar
          </button>
          {activeTab < inspTabs.length - 1 && (
            <button
              type="button"
              onClick={handleGuardar}
              disabled={saving}
              className="h-9 px-4 rounded-xl border border-blue-200 text-blue-600 hover:bg-blue-50 disabled:opacity-60 text-xs font-semibold transition-colors flex items-center justify-center gap-2 shrink-0"
            >
              {saving ? "Guardando…" : "Guardar"}
            </button>
          )}
          {activeTab < inspTabs.length - 1 ? (() => {
            const nextTab = inspTabs[activeTab + 1];
            const nextLabel = nextTab.kind === "tractor" ? "Tractor / Cabezal" : nextTab.label;
            return (
              <button
                type="button"
                onClick={() => { setActiveTab(activeTab + 1); setTimeout(checkTabsScroll, 50); }}
                className="flex-1 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2"
              >
                Siguiente · {nextLabel}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            );
          })() : (
            <button
              type="button"
              onClick={handleGuardar}
              disabled={saving}
              className="flex-1 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2"
            >
              {saving && (
                <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                </svg>
              )}
              {saving ? "Guardando…" : "Guardar"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Inspección de Sello ──────────────────────────────────────────────────────

// Acción verificada por value de la opción (en la default: view/verify/tug/twist).
type SelloVVTT = Record<string, boolean>;
type SelloClasificacion = string;
interface SelloUnitData {
  noAplica: boolean;
  noSelloRevisado: string;
  clasificacion: SelloClasificacion | null;
  vvtt: SelloVVTT;
  evidencias: Record<string, EvidenciaImg | null>;
  comentario: string;
}

// Las acciones VVTT son las opciones del checkbox de la forma de sello resuelta
// (su value es la clave que se guarda). Los 5 slots de evidencia son
// estructurales; la forma resuelta dice cuáles tiene y con qué label.
const FALLBACK_VVTT_PUNTOS: SelloVvttPunto[] = [
  { key: "view",   sigla: "V", label: "View",   descripcion: "Verificar visualmente el sello" },
  { key: "verify", sigla: "V", label: "Verify", descripcion: "Confirmar que el número coincide con documentos y sistemas" },
  { key: "tug",    sigla: "T", label: "Tug",    descripcion: "Jalar el sello para confirmar que está asegurado" },
  { key: "twist",  sigla: "T", label: "Twist",  descripcion: "Girar para detectar manipulación" },
];

function resolveVvttPuntos(dynamic: SelloVvttPunto[]): SelloVvttPunto[] {
  return dynamic.length ? dynamic : FALLBACK_VVTT_PUNTOS;
}

const SELLO_EVIDENCIA_DEFAULTS: { key: string; label: string; icon: React.ElementType }[] = [
  { key: "foto_sello",              label: "Foto del sello",                 icon: Lock },
  { key: "sello_puertas",           label: "Sello colocado en las puertas",  icon: FileText },
  { key: "puertas_completas",       label: "Puertas completas del remolque", icon: FileText },
  { key: "placas_economico",        label: "Placas o económico",             icon: Truck },
  { key: "identificacion_operador", label: "Identificación del operador",    icon: IdCard },
];

// Solo los slots que la forma de sello resuelta tiene (labels trae uno por slot).
function resolveEvidenciaSlots(labels: Record<string, string>): { key: string; label: string; icon: React.ElementType }[] {
  return SELLO_EVIDENCIA_DEFAULTS
    .filter((s) => s.key in labels)
    .map((s) => ({ ...s, label: labels[s.key] ?? s.label }));
}

interface InspeccionSelloModalProps {
  recordId: string;
  unidades: UnidadItem[];
  inspeccionesDone: { tipo: string; unidad?: number; url?: string }[];
  documentosAdicionales?: { file_url: string; file_name: string; tipo?: string }[];
  tipoPrefix?: string;
  ubicacion?: string | null;
  onClose: () => void;
  onSaved?: () => void;
  onViewRecord?: (url: string, tipo: string) => void;
  // Lápiz del sello esperado: guarda el nuevo no_sello de la unidad (origen Manual).
  onEditarSelloEsperado?: (unidadId: string, sello: string) => Promise<void>;
}

// Se compara sin espacios y sin distinguir mayúsculas: "ab 123" = "AB123".
const normalizarSello = (s: string) => s.replace(/\s+/g, "").toUpperCase();

const ORIGEN_SELLO_CLASS: Record<OrigenSello, string> = {
  ia:        "bg-violet-50 text-violet-700 border-violet-200",
  logistica: "bg-blue-50 text-blue-700 border-blue-200",
  manual:    "bg-gray-100 text-gray-600 border-gray-200",
};

function InspeccionSelloModal(props: InspeccionSelloModalProps) {
  const { data: puntos, isLoading, error } = useInspeccionPuntosTransportista(props.ubicacion);

  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 flex flex-col items-center gap-3 text-center">
          <p className="text-xs text-gray-600">No se pudieron cargar los datos de la inspección de sello.</p>
          <button
            type="button"
            onClick={props.onClose}
            className="h-9 px-4 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    );
  }

  if (isLoading || !puntos) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-8 flex flex-col items-center gap-3">
          <span className="w-6 h-6 border-2 border-teal-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-gray-500">Cargando datos de inspección…</p>
        </div>
      </div>
    );
  }

  return (
    <InspeccionSelloModalContent
      {...props}
      selloFormId={puntos.selloFormId}
      selloFieldIds={puntos.selloFieldIds}
      selloFaltantes={puntos.selloFaltantes}
      avisosConfig={puntos.avisos}
      selloClasificaciones={puntos.selloClasificaciones}
      selloVvttPuntos={resolveVvttPuntos(puntos.selloVvttPuntos)}
      selloEvidenciaSlots={resolveEvidenciaSlots(puntos.selloEvidenciaLabels)}
    />
  );
}

function InspeccionSelloModalContent({
  recordId,
  unidades,
  inspeccionesDone,
  documentosAdicionales,
  tipoPrefix,
  onClose,
  onSaved,
  onViewRecord,
  onEditarSelloEsperado,
  selloFormId,
  selloFieldIds,
  selloFaltantes,
  avisosConfig,
  selloClasificaciones,
  selloVvttPuntos,
  selloEvidenciaSlots,
}: InspeccionSelloModalProps & {
  selloFormId: string;
  selloFieldIds: SelloFieldIds;
  selloFaltantes: string[];
  avisosConfig: string[];
  selloClasificaciones: SelloClasificacionOption[];
  selloVvttPuntos: SelloVvttPunto[];
  selloEvidenciaSlots: { key: string; label: string; icon: React.ElementType }[];
}) {
  useBodyScrollLock(true);
  const queryClient = useQueryClient();
  const withPrefix = (tipo: string) => tipoPrefix ? `${tipoPrefix}_${tipo}` : tipo;
  const getDone = (unidad: number) => inspeccionesDone.find((i) => i.tipo === withPrefix(`sello_${unidad}`));
  const isDone = (unidad: number) => !!getDone(unidad);

  const fotoPlaca = documentosAdicionales?.find((d) => d.tipo === "foto_placa_vehiculo" || d.tipo === "FOTO PLACA");
  const fotoIdentificacion = documentosAdicionales?.find((d) => d.tipo === "identificacion" || d.tipo === "identificacion_chofer" || d.tipo === "LICENCIA CONDUCIR");

  const emptySelloUnit = (): SelloUnitData => ({
    noAplica: false,
    noSelloRevisado: "",
    clasificacion: null,
    vvtt: Object.fromEntries(selloVvttPuntos.map((v) => [v.key, false])),
    evidencias: Object.fromEntries(selloEvidenciaSlots.map((s) => {
      if (s.key === "placas_economico" && fotoPlaca)
        return [s.key, { file_url: fotoPlaca.file_url, file_name: fotoPlaca.file_name }];
      if (s.key === "identificacion_operador" && fotoIdentificacion)
        return [s.key, { file_url: fotoIdentificacion.file_url, file_name: fotoIdentificacion.file_name }];
      return [s.key, null];
    })),
    comentario: "",
  });

  // Recolección solo con tractor (HLmando): sin remolques igual se inspecciona
  // el sello de salida — una sola pestaña, con captura opcional de la caja.
  const sinCaja = unidades.length === 0;
  const totalTabs = Math.max(unidades.length, 1);
  const [cajaLibre, setCajaLibre] = useState({ tipo: "", noCaja: "", placas: "" });
  const [activeTab, setActiveTab] = useState(0);
  const [unitsData, setUnitsData] = useState<SelloUnitData[]>(() =>
    Array.from({ length: totalTabs }, emptySelloUnit));
  const [uploadingSlots, setUploadingSlots] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  // Edición del sello esperado con el lápiz (null = no se está editando).
  const [esperadoDraft, setEsperadoDraft] = useState<string | null>(null);
  const [savingEsperado, setSavingEsperado] = useState(false);
  // La edición es de la pestaña activa: al cambiar de unidad se descarta.
  useEffect(() => { setEsperadoDraft(null); }, [activeTab]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingSlotRef = useRef<string | null>(null);

  // Con contenedor, el sello esperado es el del contenedor.
  const refUnidad = (u?: UnidadItem): { noCaja: string; noSello: string; origenSello?: OrigenSello } =>
    !u ? { noCaja: cajaLibre.noCaja, noSello: "" }
    : u.config === "remolque_contenedor"
      ? { noCaja: u.contenedor.noContenedor || u.contenedor.noCaja, noSello: u.contenedor.noSello, origenSello: u.contenedor.origenSello }
      : { noCaja: u.remolque.noCaja, noSello: u.remolque.noSello, origenSello: u.remolque.origenSello };

  const guardarEsperado = async () => {
    const u = unidades[activeTab];
    if (!u || esperadoDraft === null || !onEditarSelloEsperado) return;
    const sello = esperadoDraft.trim();
    if (sello === refUnidad(u).noSello.trim()) { setEsperadoDraft(null); return; }
    setSavingEsperado(true);
    try {
      await onEditarSelloEsperado(u.id, sello);
      toast.success("Sello esperado actualizado");
      setEsperadoDraft(null);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "No se pudo actualizar el sello esperado");
    } finally {
      setSavingEsperado(false);
    }
  };

  const updateUnit = (ui: number, patch: Partial<SelloUnitData>) =>
    setUnitsData((p) => p.map((d, i) => i !== ui ? d : { ...d, ...patch }));

  const toggleVVTT = (ui: number, key: string) =>
    setUnitsData((p) => p.map((d, i) => i !== ui ? d : { ...d, vvtt: { ...d.vvtt, [key]: !d.vvtt[key] } }));

  const triggerSlotUpload = (ui: number, slotKey: string) => {
    pendingSlotRef.current = `${ui}:${slotKey}`;
    fileInputRef.current?.click();
  };

  const handleSlotFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = pendingSlotRef.current;
    e.target.value = "";
    // Se limpia de inmediato, antes del upload asíncrono — si se dejara para
    // el "finally" de más abajo, y el usuario dispara la subida de OTRO slot
    // mientras esta sigue en curso, ese "finally" borraría el target del
    // nuevo slot y su subida nunca se ejecutaría (bug reportado: "paso al
    // siguiente campo y no carga").
    pendingSlotRef.current = null;
    if (!file || !target) return;
    const [uiStr, slotKey] = target.split(":");
    const ui = parseInt(uiStr);
    setUploadingSlots((p) => new Set(p).add(target));
    try {
      const res = await uploadImage(file);
      if (!res?.file) throw new Error("upload failed");
      setUnitsData((p) => p.map((d, i) => i !== ui ? d : {
        ...d,
        evidencias: { ...d.evidencias, [slotKey]: { file_url: res.file, file_name: res.file_name } },
      }));
    } catch {
      toast.error("Error al subir la evidencia");
    } finally {
      setUploadingSlots((p) => {
        const next = new Set(p);
        next.delete(target);
        return next;
      });
    }
  };

  const removeSlotFoto = (ui: number, slotKey: string) =>
    setUnitsData((p) => p.map((d, i) => i !== ui ? d : { ...d, evidencias: { ...d.evidencias, [slotKey]: null } }));

  const buildPayload = () =>
    unitsData.map((d, i) => {
      const { noCaja, noSello } = refUnidad(unidades[i]);
      const hayCaja = sinCaja && !!(cajaLibre.tipo || cajaLibre.noCaja || cajaLibre.placas);
      return {
        tipo: withPrefix("sello"),
        unidad: i + 1,
        // Forma de sello de la ubicación y el field_id de cada dato en ella
        // (save_inspecciones_sello los usa si la forma es custom).
        form_id: selloFormId,
        field_ids: selloFieldIds,
        no_aplica: d.noAplica,
        ...(hayCaja ? { caja: { tipo: cajaLibre.tipo, no_caja: cajaLibre.noCaja, placas: cajaLibre.placas } } : {}),
        no_caja: noCaja,
        no_sello_sistema: noSello,
        // Con N/A no se manda nada del sello: el registro queda con aplica_sello + comentario.
        no_sello_revisado: d.noAplica ? "" : d.noSelloRevisado,
        clasificacion_iso: d.noAplica ? null : d.clasificacion,
        vvtt: d.noAplica ? [] : selloVvttPuntos.map((v) => ({ punto: v.label, valor: v.key, verificado: !!d.vvtt[v.key] })),
        evidencias: d.noAplica ? [] : selloEvidenciaSlots
          .filter((s) => d.evidencias[s.key])
          .map((s) => ({ slot: s.key, ...(d.evidencias[s.key] as EvidenciaImg) })),
        comentario: d.comentario,
      };
    })
    // Las unidades con sello ya guardado no se reenvían: se duplicaría su inspección.
    .filter(({ unidad }) => !isDone(unidad));

  const handleGuardar = async () => {
    setSaving(true);
    try {
      await saveInspeccionesSelloTransportista(recordId, buildPayload());
      toast.success("Inspección de sello guardada");
      onSaved?.();
      onClose();
    } catch {
      marcarFormasInspeccionViejas(queryClient);
      toast.error("Error al guardar la inspección");
    } finally {
      setSaving(false);
    }
  };

  const d = unitsData[activeTab];
  const u = unidades[activeTab];
  if (!d || (!u && !sinCaja)) return null;
  const { noCaja, noSello, origenSello } = refUnidad(u);
  const selloFisico = d.noSelloRevisado.trim();
  const coincide = !!noSello.trim() && !!selloFisico && normalizarSello(noSello) === normalizarSello(selloFisico);
  const vvttCompletos = selloVvttPuntos.filter((v) => d.vvtt[v.key]).length;
  const todasUnidadesDone = Array.from({ length: totalTabs }).every((_, i) => isDone(i + 1));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
            <Shield className="w-4.5 h-4.5 text-teal-600" />
          </div>
          <p className="text-sm font-bold text-gray-800 flex-1">{tipoPrefix === "salida" ? "Inspección Del Sello · Salida" : "Inspección Del Sello"}</p>
          <button type="button" onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        {unidades.length > 1 && (
          <div className="flex border-b border-gray-100 px-5 shrink-0 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
            {unidades.map((_, i) => {
              const done = isDone(i + 1);
              return (
                <button key={i} type="button" onClick={() => setActiveTab(i)}
                  className={cn("py-2.5 px-1 mr-5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5",
                    activeTab === i ? "border-teal-600 text-teal-600" : "border-transparent text-gray-400 hover:text-gray-600")}>
                  {i === 0 ? "Remolque principal" : `Remolque #${i + 1}`}
                  {done && <CheckCircle2 className="w-3 h-3 text-green-500" />}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <AvisosConfigInspeccion
            className=""
            avisos={[
              ...avisosConfig,
              ...(selloFaltantes.length
                ? [`La forma de sello configurada no tiene dónde guardar: ${selloFaltantes.join(", ")}. Eso no se guardará.`]
                : []),
            ]}
          />
          <div className="rounded-lg bg-gray-50 px-3 py-2">
            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
              {sinCaja ? "Sin caja registrada" : activeTab === 0 ? "Remolque principal" : `Remolque #${activeTab + 1}`}
              {noCaja ? ` · ${noCaja}` : ""}
            </p>
          </div>

          {isDone(activeTab + 1) ? (
            <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-xl px-4 py-3">
              <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-green-700">Inspección ya realizada</p>
                <p className="text-[11px] text-green-600">Esta unidad ya fue inspeccionada.</p>
              </div>
              {getDone(activeTab + 1)?.url && (
                <button
                  type="button"
                  onClick={() => {
                    const done = getDone(activeTab + 1);
                    if (done?.url) {
                      onClose();
                      onViewRecord?.(done.url, withPrefix(`sello_${activeTab + 1}`));
                    }
                  }}
                  className="text-[11px] font-semibold text-green-700 hover:text-green-800 underline shrink-0"
                >
                  Ver registro
                </button>
              )}
            </div>
          ) : (
            <>
              {sinCaja && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 space-y-2">
                  <p className="text-[11px] text-amber-700 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Esta bitácora no tiene caja registrada. Captúrala si aplica (opcional).
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {([["tipo", "Tipo de caja"], ["noCaja", "No. de caja"], ["placas", "Placas"]] as const).map(([k, label]) => (
                      <input
                        key={k}
                        placeholder={label}
                        value={cajaLibre[k]}
                        onChange={(e) => setCajaLibre((p) => ({ ...p, [k]: e.target.value }))}
                        className="h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:border-teal-400"
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Mismo estilo que los renglones de la matriz VVTT */}
              <button type="button" role="checkbox" aria-checked={d.noAplica}
                onClick={() => updateUnit(activeTab, { noAplica: !d.noAplica })}
                className={cn(
                  "w-full flex items-center gap-3 rounded-xl px-3 py-2.5 border transition-colors text-left",
                  d.noAplica ? "bg-teal-50 border-teal-200" : "bg-white border-gray-100 hover:border-gray-200",
                )}>
                <span className={cn(
                  "w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0",
                  d.noAplica ? "bg-teal-600 text-white" : "bg-gray-100 text-gray-400",
                )}>N/A</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-gray-800">No aplica</p>
                  <p className="text-[11px] text-gray-400 leading-snug">No hay sello que inspeccionar</p>
                </div>
                <span className={cn(
                  "w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors",
                  d.noAplica ? "bg-teal-600 border-teal-600" : "border-gray-300",
                )}>
                  {d.noAplica && <Check className="w-3 h-3 text-white" />}
                </span>
              </button>

              {!d.noAplica && (<>
              {/* Número de sello: el esperado (bitácora) contra el físico (el que ve el guardia) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-end justify-between gap-1 mb-1 h-5">
                    <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest leading-tight">Sello esperado</p>
                    {origenSello && noSello.trim() && esperadoDraft === null && (
                      <span className={cn("text-[9px] font-bold leading-none px-1.5 py-0.5 rounded-full border shrink-0", ORIGEN_SELLO_CLASS[origenSello])}>
                        {ORIGEN_SELLO_LABEL[origenSello]}
                      </span>
                    )}
                  </div>
                  {esperadoDraft === null ? (
                    <div className="h-9 rounded-lg border border-gray-200 bg-gray-50 px-2.5 flex items-center gap-1.5 text-xs text-gray-700">
                      <Lock className="w-3 h-3 text-gray-400 shrink-0" />
                      <span className="flex-1 truncate">{noSello || "Sin información"}</span>
                      {u && onEditarSelloEsperado && (
                        <button type="button" title="Editar sello esperado" aria-label="Editar sello esperado"
                          onClick={() => setEsperadoDraft(noSello)}
                          className="w-6 h-6 -mr-1 rounded-md flex items-center justify-center text-gray-400 hover:text-teal-700 hover:bg-white transition-colors shrink-0">
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="h-9 rounded-lg border border-teal-400 bg-white pl-2.5 pr-1 flex items-center gap-1">
                      <input
                        autoFocus
                        aria-label="Nuevo sello esperado"
                        className="flex-1 min-w-0 h-full text-xs focus:outline-none bg-transparent"
                        placeholder="Sello esperado"
                        value={esperadoDraft}
                        disabled={savingEsperado}
                        onChange={(e) => setEsperadoDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); guardarEsperado(); }
                          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setEsperadoDraft(null); }
                        }}
                      />
                      <button type="button" title="Guardar sello esperado" aria-label="Guardar sello esperado"
                        onClick={guardarEsperado} disabled={savingEsperado}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-teal-700 hover:bg-teal-50 disabled:opacity-50 shrink-0">
                        {savingEsperado
                          ? <span className="w-3 h-3 border-2 border-teal-400 border-t-transparent rounded-full animate-spin" />
                          : <Check className="w-3.5 h-3.5" />}
                      </button>
                      <button type="button" title="Cancelar" aria-label="Cancelar edición del sello esperado"
                        onClick={() => setEsperadoDraft(null)} disabled={savingEsperado}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-gray-400 hover:bg-gray-100 disabled:opacity-50 shrink-0">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1 leading-tight h-5 flex items-end">Sello físico</p>
                  <input
                    className="w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-teal-400"
                    placeholder="El que ves en la unidad"
                    value={d.noSelloRevisado}
                    onChange={(e) => updateUnit(activeTab, { noSelloRevisado: e.target.value })}
                  />
                </div>
              </div>
              {selloFisico && (
                noSello.trim() ? (
                  <p role="status" className={cn(
                    "-mt-1 rounded-lg border px-3 py-2 text-[11px] font-semibold flex items-center gap-1.5",
                    coincide ? "border-green-200 bg-green-50 text-green-700" : "border-amber-200 bg-amber-50 text-amber-700",
                  )}>
                    {coincide
                      ? <><CheckCircle2 className="w-3.5 h-3.5 shrink-0" />El sello físico coincide con el esperado.</>
                      : <><AlertTriangle className="w-3.5 h-3.5 shrink-0" />El sello físico no coincide con el esperado ({noSello}).</>}
                  </p>
                ) : (
                  <p className="-mt-1 text-[11px] text-gray-400">Sin sello esperado para comparar.</p>
                )
              )}

              {/* Clasificación ISO */}
              <div>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Tipo de sello (clasificación ISO 17712)</p>
                <div className="grid grid-cols-3 gap-2">
                  {selloClasificaciones.map((c) => (
                    <button key={c.value} type="button"
                      onClick={() => updateUnit(activeTab, { clasificacion: d.clasificacion === c.value ? null : c.value })}
                      className={cn(
                        "h-9 rounded-lg border-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors",
                        d.clasificacion === c.value
                          ? "border-teal-400 bg-teal-50 text-teal-700"
                          : "border-gray-200 text-gray-500 hover:border-teal-200",
                      )}>
                      <span className={cn(
                        "w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0",
                        d.clasificacion === c.value ? "bg-teal-600 text-white" : "bg-gray-100 text-gray-400",
                      )}>{c.sigla}</span>
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Matriz VVTT */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Matriz VVTT — marca cada acción verificada</p>
                  <span className="text-[10px] font-bold text-teal-600 bg-teal-50 px-2 py-0.5 rounded-full">{vvttCompletos} / {selloVvttPuntos.length}</span>
                </div>
                <div className="space-y-1.5">
                  {selloVvttPuntos.map((v) => {
                    const checked = d.vvtt[v.key];
                    return (
                      <button key={v.key} type="button" onClick={() => toggleVVTT(activeTab, v.key)}
                        className={cn(
                          "w-full flex items-center gap-3 rounded-xl px-3 py-2.5 border transition-colors text-left",
                          checked ? "bg-teal-50 border-teal-200" : "bg-white border-gray-100 hover:border-gray-200",
                        )}>
                        <span className={cn(
                          "w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0",
                          checked ? "bg-teal-600 text-white" : "bg-gray-100 text-gray-400",
                        )}>{v.sigla}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-gray-800">{v.label}</p>
                          <p className="text-[11px] text-gray-400 leading-snug">{v.descripcion}</p>
                        </div>
                        <span className={cn(
                          "w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors",
                          checked ? "bg-teal-600 border-teal-600" : "border-gray-300",
                        )}>
                          {checked && <Check className="w-3 h-3 text-white" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Evidencia fotográfica */}
              <div>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Evidencia fotográfica</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {selloEvidenciaSlots.map((slot, si) => {
                    const foto = d.evidencias[slot.key];
                    const slotId = `${activeTab}:${slot.key}`;
                    const loading = uploadingSlots.has(slotId);
                    const Icon = slot.icon;
                    return (
                      <div key={slot.key} className="rounded-xl border border-gray-100 p-2.5 space-y-1.5">
                        <p className="text-[10px] font-semibold text-gray-600 flex items-center gap-1.5 leading-snug">
                          <Icon className="w-3 h-3 text-gray-400 shrink-0" />
                          {si + 1}. {slot.label}
                        </p>
                        {foto ? (
                          <div className="relative w-full h-16 rounded-lg overflow-hidden border border-gray-200">
                            <Image src={foto.file_url} fill className="object-cover" alt="" unoptimized />
                            <button type="button" onClick={() => removeSlotFoto(activeTab, slot.key)}
                              className="absolute top-1 right-1 w-5 h-5 bg-black/50 rounded-full flex items-center justify-center hover:bg-black/70 transition-colors">
                              <X className="w-3 h-3 text-white" />
                            </button>
                          </div>
                        ) : (
                          <button type="button" disabled={loading} onClick={() => triggerSlotUpload(activeTab, slot.key)}
                            className="w-full h-16 rounded-lg border-2 border-dashed border-gray-200 hover:border-teal-300 hover:bg-teal-50/40 flex items-center justify-center transition-colors">
                            {loading
                              ? <span className="w-4 h-4 border-2 border-teal-400 border-t-transparent rounded-full animate-spin" />
                              : <Camera className="w-4 h-4 text-gray-300" />}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              </>)}

              {/* Comentarios — siempre visible, también con N/A */}
              <div>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Comentarios</p>
                <textarea
                  rows={3}
                  placeholder="Observaciones de la inspección del sello…"
                  value={d.comentario}
                  onChange={(e) => updateUnit(activeTab, { comentario: e.target.value })}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:border-teal-400 resize-none"
                />
              </div>
            </>
          )}
        </div>

        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleSlotFileChange} />

        {/* Footer */}
        <div className="flex items-center gap-3 px-5 py-4 border-t border-gray-100 bg-gray-50/60 shrink-0">
          <button type="button" onClick={onClose}
            className="h-9 px-4 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors">
            Cancelar
          </button>
          {activeTab < totalTabs - 1 && (
            <button type="button" onClick={handleGuardar} disabled={saving || todasUnidadesDone}
              title={todasUnidadesDone ? "Todas las unidades ya fueron inspeccionadas" : undefined}
              className="h-9 px-4 rounded-xl border border-teal-200 text-teal-700 hover:bg-teal-50 disabled:opacity-60 disabled:cursor-not-allowed text-xs font-semibold transition-colors flex items-center justify-center gap-2 shrink-0">
              {saving ? "Guardando…" : "Guardar"}
            </button>
          )}
          {activeTab < totalTabs - 1 ? (
            <button type="button" onClick={() => setActiveTab(activeTab + 1)}
              className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2">
              Siguiente · Remolque #{activeTab + 2}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button type="button" onClick={handleGuardar} disabled={saving || todasUnidadesDone}
              title={todasUnidadesDone ? "Todas las unidades ya fueron inspeccionadas" : undefined}
              className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2">
              {saving && (
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              )}
              {saving ? "Guardando…" : "Guardar"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Progress bar ─────────────────────────────────────────────────────────────

function ProgressBar({
  programadoDone,
  arriboDone,
  entradaDone,
  cargaDone,
  salidaDone,
  etapasActivas,
}: {
  programadoDone: boolean;
  arriboDone: boolean;
  entradaDone: boolean;
  cargaDone: boolean;
  salidaDone: boolean;
  etapasActivas: string[];
}) {
  const BLUE = "#2F80ED";
  const AMBER = "#F5A623";
  const GRAY = "#E2E8F0";

  // Los keys de las etapas opcionales deben coincidir con los value reales de las
  // opciones del checkbox `etapas_activas` en Linkaform (no con el valor de `estatus`).
  const defs = [
    { key: "programado", label: "Programado", done: programadoDone },
    { key: "arribo", label: "Arribo", done: arriboDone },
    { key: "inspeccion_de_entrada", label: "Insp. entrada", done: entradaDone },
    { key: "carga_/_descarga", label: "Carga / Descarga", done: cargaDone },
    { key: "inspeccion_salida", label: "Insp. salida", done: salidaDone },
    { key: "terminado", label: "Terminado", done: false },
  ].filter((d) => d.key === "programado" || d.key === "arribo" || d.key === "terminado" || etapasActivas.includes(d.key));
  const activeIdx = defs.findIndex((d) => !d.done);

  const NODE_SIZE = 28;

  return (
    <div className="w-full max-w-5xl mx-auto">
      <div className="flex items-start">
        {defs.map((d, i) => {
          const isActive = i === activeIdx;
          const connColor =
            i === 0
              ? ""
              : defs[i - 1].done && d.done
                ? BLUE
                : defs[i - 1].done && isActive
                  ? AMBER
                  : GRAY;
          const labelColor = d.done ? BLUE : isActive ? AMBER : GRAY;
          return (
            <React.Fragment key={i}>
              {i > 0 && (
                <div
                  style={{
                    background: connColor,
                    height: "3px",
                    borderRadius: "3px",
                    marginTop: NODE_SIZE / 2 - 1.5,
                  }}
                  className="flex-1"
                />
              )}
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                {/* fixed-size wrapper so all nodes have the same height for connector alignment */}
                <div style={{ width: NODE_SIZE, height: NODE_SIZE, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {d.done ? (
                    <div
                      style={{
                        width: NODE_SIZE, height: NODE_SIZE, borderRadius: "50%",
                        background: BLUE, display: "flex",
                        alignItems: "center", justifyContent: "center",
                        boxShadow: "0 3px 8px -2px rgba(47,128,237,.5)",
                      }}>
                      <CheckCircle2 style={{ width: 15, height: 15, color: "#fff" }} />
                    </div>
                  ) : isActive ? (
                    <div
                      style={{
                        width: NODE_SIZE, height: NODE_SIZE, borderRadius: "50%",
                        background: "#fff", border: `3px solid ${AMBER}`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        boxShadow: `0 0 0 5px rgba(245,166,35,.18)`,
                      }}>
                      <div style={{ width: 10, height: 10, borderRadius: "50%", background: AMBER }} />
                    </div>
                  ) : (
                    <div
                      style={{
                        width: 16, height: 16, borderRadius: "50%",
                        background: "#fff", border: `2px solid ${GRAY}`,
                      }}
                    />
                  )}
                </div>
                <span style={{ color: labelColor }} className="text-[10px] font-bold leading-none whitespace-nowrap">
                  {d.label}
                </span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}


// ─── Inspección de la carga ────────────────────────────────────────────────────

interface FilaCarga {
  producto: string;
  lote: string;
  cantidad_esperada: string;
  no_referencia: string;
  cantidad_buena: string;
  cantidad_danada: string;
  cantidad_faltante: string;
  comentario: string;
  evidencia: { file_url: string; file_name?: string }[];
  desglose: import("@/hooks/useGetVisitTransportista").DesgloseRenglonVisita[];
}

function InspeccionCargaModal({
  materiales,
  recordId,
  readOnly,
  onClose,
  onSaved,
  noAplica = false,
  onNoAplicaChange,
}: {
  materiales: import("@/hooks/useGetVisitTransportista").MaterialVisita[];
  recordId: string;
  readOnly?: boolean;
  onClose: () => void;
  onSaved: () => void;
  // Casilla "No aplica" (mismo patrón que la inspección del sello): al guardar
  // marcada, no se manda nada al back y se deja finalizar carga/descarga sin
  // cantidades capturadas. Sin este callback la casilla no se muestra.
  noAplica?: boolean;
  onNoAplicaChange?: (noAplica: boolean) => void;
}) {
  useBodyScrollLock(true);
  const initFilas = (): FilaCarga[] =>
    materiales.map((m) => ({
      producto:          m.producto ?? "",
      lote:              m.lote ?? "",
      cantidad_esperada: m.cantidad ?? "",
      no_referencia:     m.no_referencia ?? "",
      cantidad_buena:    m.cantidad_buena ?? "",
      cantidad_danada:   m.cantidad_danada ?? "",
      cantidad_faltante: m.cantidad_faltante ?? "",
      comentario:        m.comentario ?? "",
      evidencia:         m.evidencia ?? [],
      desglose:          m.desglose ?? [],
    }));
  const [filas, setFilas] = useState<FilaCarga[]>(initFilas);
  // Snapshot de lo último guardado — comparado contra `filas` para saber si
  // hay cambios reales. Se actualiza tras cada guardado exitoso, así que se
  // puede volver a editar y guardar cuantas veces se quiera en la misma
  // sesión, pero "Guardar" queda deshabilitado hasta que se toque algo de nuevo.
  const [lastSaved, setLastSaved] = useState<FilaCarga[]>(initFilas);
  const [saving, setSaving] = useState(false);
  const [uploadingRow, setUploadingRow] = useState<number | null>(null);
  const evidenciaInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const [noAplicaDraft, setNoAplicaDraft] = useState(noAplica);

  const hasChanges = useMemo(
    () => noAplicaDraft !== noAplica || (!noAplicaDraft && JSON.stringify(filas) !== JSON.stringify(lastSaved)),
    [filas, lastSaved, noAplicaDraft, noAplica],
  );

  const setFila = (i: number, patch: Partial<FilaCarga>) =>
    setFilas((p) => p.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));

  // La física no se captura a mano: es lo que se recibió, y solo cuenta como
  // recibido lo que llegó en buen estado — las buenas. Dañadas y faltantes
  // quedan fuera, así que cualquiera de ellas deja la física por debajo de
  // "Esperada" y la diferencia se ve en vez de quedar oculta (29 buenas +
  // 1 dañada contra 30 esperadas es 29, no 30). Con algo capturado pero sin
  // buenas es "0", no vacío, para que el material cuente como inspeccionado.
  const fisicaCalculada = (f: FilaCarga) => {
    if (!f.cantidad_buena.trim() && !f.cantidad_danada.trim() && !f.cantidad_faltante.trim()) return "";
    return String(cantidadOCero(f.cantidad_buena));
  };

  const handleEvidenciaFileChange = async (i: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingRow(i);
    try {
      const res = await uploadImage(file);
      if (!res?.file) throw new Error("upload failed");
      setFilas((p) => p.map((f, idx) => idx === i
        ? { ...f, evidencia: [...f.evidencia, { file_url: res.file, file_name: res.file_name ?? file.name }] }
        : f));
    } catch {
      toast.error("Error al subir la evidencia");
    } finally {
      setUploadingRow(null);
    }
  };

  const removeEvidencia = (i: number, evIdx: number) =>
    setFilas((p) => p.map((f, idx) => idx === i
      ? { ...f, evidencia: f.evidencia.filter((_, j) => j !== evIdx) }
      : f));

  const handleGuardar = async () => {
    if (noAplicaDraft) {
      onNoAplicaChange?.(true);
      toast.success("Inspección de material marcada como no aplica");
      onClose();
      return;
    }
    setSaving(true);
    try {
      const payload = {
        materiales: filas.map((f, i) => {
          const buena = f.cantidad_buena.trim();
          const danada = f.cantidad_danada.trim();
          const faltante = f.cantidad_faltante.trim();
          const resultado =
            !buena && !danada && !faltante ? "pendiente"
            : cantidadOCero(danada) > 0 || cantidadOCero(faltante) > 0 ? "con_diferencia"
            : cantidadOCero(buena) === cantidadOCero(f.cantidad_esperada) ? "correcto"
            : "con_diferencia";
          return {
            index:         i,
            ref:           materiales[i]?.no_referencia ?? null,
            producto:      f.producto,
            lote:          f.lote,
            cant_esperada: f.cantidad_esperada,
            cant_fisica:   fisicaCalculada(f),
            cant_buena:    cantidadNormalizada(f.cantidad_buena),
            cant_danada:   cantidadNormalizada(f.cantidad_danada),
            cant_faltante: cantidadNormalizada(f.cantidad_faltante),
            peso:          materiales[i]?.peso ?? null,
            volumen:       materiales[i]?.volumen ?? null,
            resultado,
            comentario:    f.comentario,
            evidencia:     f.evidencia,
          };
        }),
      };
      await saveBitacoraTransportistaRecord(recordId, "remolques", payload);
      toast.success("Inspección de material guardada");
      onNoAplicaChange?.(false);
      setLastSaved(filas);
      onSaved();
      onClose();
    } catch {
      toast.error("Error al guardar la inspección");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-100 flex items-center justify-center shrink-0">
              <svg className="w-5 h-5 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
              </svg>
            </div>
            <p className="text-sm font-bold text-gray-900">Inspección De Material</p>
          </div>
          <button type="button" onClick={onClose} className="text-gray-300 hover:text-gray-500 transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Instructivo */}
        <div className="mx-6 mt-4 shrink-0 flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs font-semibold text-amber-700">
          <span className="text-amber-500 shrink-0">ⓘ Instructivo:</span>
          <span>Captura cuántas unidades llegaron en buen estado, cuántas dañadas y cuántas faltantes por cada producto.</span>
        </div>

        {/* Materiales */}
        <div className="flex-1 overflow-y-auto px-6 pb-4 mt-4 space-y-3">
          {/* Mismo patrón que "No aplica" de la inspección del sello */}
          {onNoAplicaChange && !readOnly && (
            <button type="button" role="checkbox" aria-checked={noAplicaDraft}
              onClick={() => setNoAplicaDraft((v) => !v)}
              className={cn(
                "w-full flex items-center gap-3 rounded-xl px-3 py-2.5 border transition-colors text-left",
                noAplicaDraft ? "bg-orange-50 border-orange-200" : "bg-white border-gray-100 hover:border-gray-200",
              )}>
              <span className={cn(
                "w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0",
                noAplicaDraft ? "bg-orange-500 text-white" : "bg-gray-100 text-gray-400",
              )}>N/A</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-gray-800">No aplica</p>
                <p className="text-[11px] text-gray-400 leading-snug">No hay material que inspeccionar</p>
              </div>
              <span className={cn(
                "w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors",
                noAplicaDraft ? "bg-orange-500 border-orange-500" : "border-gray-300",
              )}>
                {noAplicaDraft && <Check className="w-3 h-3 text-white" />}
              </span>
            </button>
          )}
          {!noAplicaDraft && filas.length === 0 && (
            <p className="py-8 text-center text-gray-300 text-xs">Sin materiales registrados</p>
          )}
          {!noAplicaDraft && filas.map((f, i) => (
            <div key={i} className="rounded-xl bg-gray-50 px-4 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm text-gray-800">{f.producto || "—"}</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {[f.lote, f.no_referencia].filter(Boolean).join(" · ") || "—"}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[10px] text-gray-400">Esperada</p>
                  <p className="text-sm font-semibold text-gray-800 mt-0.5">{f.cantidad_esperada || "—"}</p>
                </div>
              </div>

              {f.desglose.length > 0 && (
                <div className="flex items-center gap-1.5 mt-2.5 px-2.5 py-2 bg-white rounded-lg text-[11px] text-gray-500">
                  <Package className="w-3.5 h-3.5 shrink-0 text-gray-300" />
                  <span className="flex-1 flex items-center gap-1 flex-wrap">
                    {f.desglose.map((d, di) => (
                      <span key={di}>
                        {di > 0 && " → "}
                        {d.cantidad} {d.tipo_unidad_empaque}
                      </span>
                    ))}
                  </span>
                  {f.desglose[f.desglose.length - 1]?.cantidad_acumulada && (
                    <span className="font-semibold text-gray-700 shrink-0">
                      {f.desglose[f.desglose.length - 1].cantidad_acumulada} total
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-4 gap-2 mt-3">
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Cant. física</label>
                  {(() => {
                    const fisica = fisicaCalculada(f);
                    const coincide = fisica !== "" && Number(fisica) === cantidadOCero(f.cantidad_esperada);
                    return (
                      <span className={cn(
                        "flex items-center justify-center gap-1 text-center text-xs font-semibold h-9 rounded-lg border",
                        fisica === "" ? "text-gray-700 bg-white border-gray-100"
                          : coincide ? "text-green-700 bg-green-50 border-green-200"
                          : "text-red-700 bg-red-50 border-red-200",
                      )}>
                        {fisica !== "" && (coincide
                          ? <CheckCircle2 className="w-3 h-3 shrink-0" />
                          : <AlertTriangle className="w-3 h-3 shrink-0" />)}
                        {fisica || "—"}
                      </span>
                    );
                  })()}
                </div>
                <div>
                  <label className="text-[10px] text-blue-500 block mb-1">Buenas</label>
                  {readOnly ? (
                    <span className="block text-center text-xs font-semibold text-blue-700 h-9 flex items-center justify-center">{f.cantidad_buena || "—"}</span>
                  ) : (
                    <input
                      type="text"
                      inputMode="numeric"
                      value={f.cantidad_buena}
                      onChange={(e) => setFila(i, { cantidad_buena: e.target.value })}
                      placeholder="—"
                      className="w-full h-9 text-center text-xs border border-blue-200 rounded-lg px-2 focus:outline-none focus:border-blue-400 bg-blue-50/50"
                    />
                  )}
                </div>
                <div>
                  <label className="text-[10px] text-red-500 block mb-1">Dañadas</label>
                  {readOnly ? (
                    <span className="block text-center text-xs font-semibold text-red-700 h-9 flex items-center justify-center">{f.cantidad_danada || "—"}</span>
                  ) : (
                    <input
                      type="text"
                      inputMode="numeric"
                      value={f.cantidad_danada}
                      onChange={(e) => setFila(i, { cantidad_danada: e.target.value })}
                      placeholder="—"
                      className="w-full h-9 text-center text-xs border border-red-200 rounded-lg px-2 focus:outline-none focus:border-red-400 bg-red-50/50"
                    />
                  )}
                </div>
                <div>
                  <label className="text-[10px] text-amber-500 block mb-1">Faltantes</label>
                  {readOnly ? (
                    <span className="block text-center text-xs font-semibold text-amber-700 h-9 flex items-center justify-center">{f.cantidad_faltante || "—"}</span>
                  ) : (
                    <input
                      type="text"
                      inputMode="numeric"
                      value={f.cantidad_faltante}
                      onChange={(e) => setFila(i, { cantidad_faltante: e.target.value })}
                      placeholder="—"
                      className="w-full h-9 text-center text-xs border border-amber-200 rounded-lg px-2 focus:outline-none focus:border-amber-400 bg-amber-50/50"
                    />
                  )}
                </div>
              </div>

              {cantidadOCero(f.cantidad_danada) > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                  <p className="text-[10px] font-bold text-red-500 uppercase tracking-widest">
                    Evidencia y comentario · Dañadas
                  </p>
                  {readOnly ? (
                    <p className="text-xs text-gray-600 leading-relaxed">{f.comentario || "Sin comentario"}</p>
                  ) : (
                    <textarea
                      value={f.comentario}
                      onChange={(e) => setFila(i, { comentario: e.target.value })}
                      placeholder="Describe el daño encontrado..."
                      rows={2}
                      className="w-full text-xs border border-gray-200 rounded-lg px-2.5 py-2 focus:outline-none focus:border-red-400 resize-none"
                    />
                  )}
                  <div className="flex flex-wrap gap-2">
                    {f.evidencia.map((ev, evIdx) => (
                      <div key={evIdx} className="relative w-14 h-14 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 shrink-0">
                        <Image src={ev.file_url} fill className="object-cover" alt="" unoptimized />
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => removeEvidencia(i, evIdx)}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 transition-colors">
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    {!readOnly && (
                      <label className="cursor-pointer flex-shrink-0">
                        <input
                          ref={(el) => { evidenciaInputRefs.current[i] = el; }}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleEvidenciaFileChange(i, e)}
                        />
                        <div className="w-14 h-14 rounded-lg border-2 border-dashed border-gray-200 hover:border-red-300 hover:bg-red-50/40 transition-all flex items-center justify-center">
                          {uploadingRow === i
                            ? <span className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                            : <Camera className="w-4 h-4 text-gray-300" />}
                        </div>
                      </label>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-gray-100 shrink-0">
          {readOnly ? (
            <button type="button" onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
              Cerrar
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose}
                className="flex-1 h-11 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                Cancelar
              </button>
              <button type="button" onClick={handleGuardar} disabled={saving || !hasChanges}
                title={!hasChanges ? "No hay cambios por guardar" : undefined}
                className="flex-1 h-11 rounded-xl text-xs font-semibold bg-orange-500 hover:bg-orange-600 text-white transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed">
                {saving && <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                {saving ? "Guardando..." : "Guardar"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

/** Marca una sección con cambios pendientes del footer global (mismo estilo que Menús). */
function SinGuardarBadge() {
  return (
    <span className="inline-flex h-[18px] shrink-0 items-center rounded-full bg-[rgba(245,158,11,.14)] px-[7px] text-[11px] font-semibold text-amber-700">
      Sin guardar
    </span>
  );
}

function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse bg-gray-100 rounded-lg", className)} />
  );
}

const ESTATUS_CON_DOCS_COLAPSADOS = ["carga_/_descarga", "inspeccion_salida", "terminado"];

// ─── Aviso por correo ───────────────────────────────────────────────────────────

function AvisoCorreoCard({ recordId }: { recordId: string }) {
  const [correos, setCorreos] = useState("");
  const [sending, setSending] = useState(false);

  const handleEnviar = async () => {
    const emails = correos.split(",").map((e) => e.trim()).filter(Boolean);
    if (!emails.length) {
      toast.error("Escribe al menos un correo");
      return;
    }
    setSending(true);
    try {
      await sendAvisoCorreoTransportista(recordId, emails);
      toast.success("Aviso enviado");
      setCorreos("");
    } catch {
      toast.error("Error al enviar el aviso");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Mail className="w-4 h-4 text-blue-600" />
        <span className="text-sm font-bold text-gray-800">Enviar aviso por correo</span>
      </div>
      <p className="text-[11px] text-gray-400 leading-relaxed">
        Escribe uno o varios correos (separados por coma) para avisar que el proceso terminó.
      </p>
      <input
        type="text"
        placeholder="correo1@ejemplo.com, correo2@ejemplo.com"
        value={correos}
        onChange={(e) => setCorreos(e.target.value)}
        className="w-full h-9 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-blue-400"
      />
      <button
        type="button"
        disabled={sending}
        onClick={handleEnviar}
        className="w-full h-9 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2"
      >
        {sending && <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
        {sending ? "Enviando…" : "Enviar aviso"}
      </button>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DetalleTransportistaPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, isLoading, error, refetch } = useGetVisitTransportista(id);
  // Recolección: la unidad llega vacía y sale cargada, así que el precinto se
  // coloca hasta la salida — se requiere sello completo en ambos momentos y
  // evidencia de que la caja/contenedor llegó vacía. Entrega solo lo necesita
  // a la entrada, salvo que la cuenta active el de salida (ver pideSelloSalida).
  const esRecoleccion = !!data?.tipo_operacion?.toLowerCase().includes("recolec");
  const queryClient = useQueryClient();
  const { isAuth } = useAuthStore();
  const { area, location } = useBoothStore();
  const { isLoading: loadingShift, turno } = useGetShift(area, location);
  // Precarga los puntos de inspección desde que se abre el detalle, en paralelo
  // con el registro, para que el modal de inspección abra sin spinner propio.
  // Espera a que cargue la ubicación del registro; las formas (custom o default
  // de la cuenta) las resuelve el back.
  const { data: inspeccionPuntos, isLoading: cargandoPuntos } = useInspeccionPuntosTransportista(data?.ubicacion);
  const { data: configFlujo } = useConfigFlujoTransportista();

  // La galería de fotos solo aplica una vez terminado el acceso.
  const registrosFotografias = useMemo(
    () => (data?.estatus === "terminado" ? buildRegistrosFotografias(id, data.inspecciones ?? []) : []),
    [id, data?.estatus, data?.inspecciones],
  );
  const { fotos, isLoading: isLoadingGaleria } = useGetFotografiasTransportista(registrosFotografias);
  // Mismo visor que rondines: la foto con sus datos a la izquierda.
  const galeriaFotos = useMemo(
    () => fotos.map(({ punto, comentario, ...foto }) => ({
      ...foto,
      grupo: foto.tipo,
      info: {
        titulo: "Datos de la foto",
        campos: [
          { label: "Sección", value: foto.tipo },
          { label: "Punto de inspección", value: capitalizeOnlyFirstLetter(punto ?? "") },
          { label: "Folio", value: data?.folio },
          { label: "Placas", value: data?.vehiculo?.placa },
          { label: "Tipo de vehículo", value: data?.vehiculo?.tipo_vehiculo },
          { label: "Transportista", value: data?.vehiculo?.transportista },
          { label: "Conductor", value: data?.conductor?.nombre },
          { label: "Andén", value: data?.embarque?.anden_asignado },
        ],
        comentarios: comentario,
      },
    })),
    [fotos, data],
  );

  const unidadesInitialized = useRef(false);
  // Unidades tal como están en el servidor; "Descartar" regresa a esto.
  const unidadesGuardadasRef = useRef<UnidadItem[]>([]);

  useEffect(() => {
    if (!data || unidadesInitialized.current) return;
    const materialesVehiculo = (data.materiales ?? []).filter((m) => m.lugar === "vehiculo");
    if (!data.remolques.length && !materialesVehiculo.length) return;
    unidadesInitialized.current = true;

    type RV = import("@/hooks/useGetVisitTransportista").RemolqueVisita;
    type MV = import("@/hooks/useGetVisitTransportista").MaterialVisita;

    const toMaterial = (m: MV, matIdx: number): MaterialCarga => ({
      id:           Math.random().toString(36).slice(2),
      apiIndex:     matIdx,
      producto:     m.producto        ?? "",
      lote:         m.lote            ?? "",
      cantEsperada: m.cantidad        ?? "",
      cantFisica:   m.cantidad_fisica ?? "",
      peso:         m.peso            ?? "",
      volumen:      m.volumen         ?? "",
    });

    // El array completo representa el grupo combinado — la posición de cada item ES su índice real
    const allRaw = data.remolques;
    const baseRemolques = allRaw.filter((r) => !r.no_referencia_remolque);
    const rawContenedores = allRaw.filter((r) => !!r.no_referencia_remolque);

    let contenedorSeq = 0;

    const mapped: UnidadItem[] = baseRemolques.map((r: RV, baseIdx) => {
      const remolqueRef  = `remolque_${baseIdx + 1}`;
      const rawCont = rawContenedores.find((c) => c.no_referencia_remolque === remolqueRef) ?? null;

      // Índice real = posición en el array combinado completo
      const remolqueGlobalIdx   = allRaw.indexOf(r);
      const contenedorGlobalIdx = rawCont ? allRaw.indexOf(rawCont) : null;

      const currentContenedorSeq = rawCont ? ++contenedorSeq : 0;
      const contenedorRef = rawCont ? `contenedor_${currentContenedorSeq}` : "";

      const remMats = (data.materiales ?? [])
        .map((m, i) => ({ m, i }))
        .filter(({ m }) => m.no_referencia === remolqueRef)
        .map(({ m, i }) => toMaterial(m, i));

      const conMats = rawCont
        ? (data.materiales ?? [])
            .map((m, i) => ({ m, i }))
            .filter(({ m }) => m.no_referencia === contenedorRef)
            .map(({ m, i }) => toMaterial(m, i))
        : [];

      const config: UnidadConfig = rawCont ? "remolque_contenedor" : "solo_remolque";

      return {
        id: Math.random().toString(36).slice(2),
        config,
        remolqueApiIndex:   remolqueGlobalIdx,
        contenedorApiIndex: contenedorGlobalIdx,
        remolque: {
          tipo:        r.tipo_remolque ?? "",
          noSello:     r.no_sello      ?? "",
          origenSello: r.origen_sello  ?? undefined,
          noCaja:      r.no_caja       ?? "",
          placas:      r.placas_caja   ?? "",
          color:       r.color         ?? "",
          comentarios: r.comentarios   ?? "",
          materiales:  remMats.length ? remMats : [emptyMaterial()],
        },
        contenedor: rawCont ? {
          tipo:          rawCont.tipo_remolque ?? "",
          noSello:       rawCont.no_sello      ?? "",
          origenSello:   rawCont.origen_sello  ?? undefined,
          // La forma tiene una sola columna (num_caja_contenedor) y el back
          // guarda ahí no_contenedor si viene, si no no_caja; al leerla la
          // regresa como no_caja. Para un contenedor es su número.
          noContenedor:  rawCont.no_caja       ?? "",
          noCaja:        "",
          color:         rawCont.color         ?? "",
          comentarios:   rawCont.comentarios   ?? "",
          materiales:    conMats.length ? conMats : [emptyMaterial()],
        } : emptyContenedorData(),
        vehiculo: emptyVehiculoData(),
      };
    });

    // Materiales capturados directo sobre el vehículo (sin remolque/contenedor,
    // lugar_material === "vehiculo") no tienen fila propia en grupo_remolques —
    // se agrupan en una unidad sintética "solo_vehiculo" para poder editarlos.
    const vehiculoMats = (data.materiales ?? [])
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => m.lugar === "vehiculo")
      .map(({ m, i }) => toMaterial(m, i));

    const finalUnidades = vehiculoMats.length
      ? [...mapped, {
          id: Math.random().toString(36).slice(2),
          config: "solo_vehiculo" as UnidadConfig,
          remolqueApiIndex: null,
          contenedorApiIndex: null,
          remolque: emptyRemolqueData(),
          contenedor: emptyContenedorData(),
          vehiculo: { materiales: vehiculoMats },
        }]
      : mapped;

    unidadesGuardadasRef.current = finalUnidades;
    setUnidades(finalUnidades);
    setExpandedUnits(new Set(finalUnidades.map((u) => u.id)));
  }, [data]);

  const [unidades, setUnidades] = useState<UnidadItem[]>([]);
  const [showAgregarUnidad, setShowAgregarUnidad] = useState(false);
  const [agregarUnidadDefaultConfig, setAgregarUnidadDefaultConfig] = useState<UnidadConfig | undefined>(undefined);
  const [editingUnit, setEditingUnit] = useState<UnidadItem | null>(null);
  const [pickingUnidadMaterial, setPickingUnidadMaterial] = useState(false);
  const [showInspeccion, setShowInspeccion] = useState(false);
  const [showInspeccionSalida, setShowInspeccionSalida] = useState(false);
  const [showInspeccionCarga, setShowInspeccionCarga] = useState<false | "edit" | "readonly">(false);
  const [showDesgloseMateriales, setShowDesgloseMateriales] = useState(false);
  // "No aplica" en la inspección de material: deja finalizar carga/descarga sin
  // capturar cantidades. Solo vive mientras la página siga abierta (no se
  // persiste — al recargar hay que volver a marcarlo).
  const [inspeccionMaterialesNoAplica, setInspeccionMaterialesNoAplica] = useState(false);
  const [viewingInspeccion, setViewingInspeccion] = useState<{ url: string; tipo: string }[] | null>(null);
  const [showInspeccionSello, setShowInspeccionSello] = useState(false);
  const [showInspeccionSelloSalida, setShowInspeccionSelloSalida] = useState(false);
  const [showGaleria, setShowGaleria] = useState(false);
  const [showAndenModal, setShowAndenModal] = useState(false);
  const [showRegistrarLlegada, setShowRegistrarLlegada] = useState(false);
  const [vehicleExpanded, setVehicleExpanded] = useState(true);
  const [expandedUnits, setExpandedUnits] = useState<Set<string>>(new Set());

  // ── Edición directa con footer global ──────────────────────────────────────
  // Cada sección guarda su draft; `null` = sin tocar y el campo muestra lo
  // guardado. Así un refetch nunca pisa lo que el usuario está escribiendo y
  // "Descartar" solo regresa los drafts a null. Todo se guarda desde el
  // footer (handleSaveAll) en una sola petición.
  type VehicleDraft = { tipo_vehiculo: string; placa: string; no_economico: string; marca: string; modelo: string; color: string };
  type MaterialDraft = { proveedor_cliente: string; no_orden_compra: string; procedencia: string };

  const savedVehicle = useMemo<VehicleDraft>(() => ({
    tipo_vehiculo: data?.vehiculo?.tipo_vehiculo ?? "",
    placa:         data?.vehiculo?.placa ?? "",
    no_economico:  data?.vehiculo?.no_economico ?? "",
    marca:         data?.vehiculo?.marca ?? "",
    modelo:        data?.vehiculo?.modelo ?? "",
    color:         data?.vehiculo?.color ?? "",
  }), [data]);
  const [vehicleDraft, setVehicleDraft] = useState<VehicleDraft | null>(null);
  const vehicleValue = vehicleDraft ?? savedVehicle;
  const vehicleDirty = !!vehicleDraft && !mismosCampos(vehicleDraft, savedVehicle);
  const setVehicleField = (key: keyof VehicleDraft, value: string) =>
    setVehicleDraft((p) => ({ ...(p ?? savedVehicle), [key]: value }));

  const savedMaterial = useMemo<MaterialDraft>(() => ({
    proveedor_cliente: data?.embarque?.proveedor_cliente ?? "",
    no_orden_compra:   data?.embarque?.no_orden_compra   ?? "",
    procedencia:       data?.vehiculo?.procedencia       ?? "",
  }), [data]);
  const [materialDraft, setMaterialDraft] = useState<MaterialDraft | null>(null);
  const materialValue = materialDraft ?? savedMaterial;
  const materialDirty = !!materialDraft && !mismosCampos(materialDraft, savedMaterial);
  const setMaterialField = (key: keyof MaterialDraft, value: string) =>
    setMaterialDraft((p) => ({ ...(p ?? savedMaterial), [key]: value }));

  // Chofer y lugar de entrega (2612-1872): mismo esquema de draft que Material.
  type ChoferDraft = { linea: string; celular: string; no_licencia: string };
  type LugarDraft = { ubicacion: string; area: string; anden: string };

  const savedChofer = useMemo<ChoferDraft>(() => ({
    linea:       data?.vehiculo?.transportista ?? "",
    celular:     data?.conductor?.celular ?? "",
    no_licencia: data?.conductor?.no_licencia ?? "",
  }), [data]);
  const [choferDraft, setChoferDraft] = useState<ChoferDraft | null>(null);
  const choferValue = choferDraft ?? savedChofer;
  const choferDirty = !!choferDraft && !mismosCampos(choferDraft, savedChofer);
  const setChoferField = (key: keyof ChoferDraft, value: string) =>
    setChoferDraft((p) => ({ ...(p ?? savedChofer), [key]: value }));

  const savedLugar = useMemo<LugarDraft>(() => ({
    ubicacion: data?.ubicacion ?? "",
    area:      data?.area ?? "",
    anden:     data?.embarque?.anden_asignado ?? "",
  }), [data]);
  const [lugarDraft, setLugarDraft] = useState<LugarDraft | null>(null);
  const lugarValue = lugarDraft ?? savedLugar;
  const lugarDirty = !!lugarDraft && !mismosCampos(lugarDraft, savedLugar);
  // Cambiar la ubicación limpia el área: cada ubicación tiene sus propias áreas.
  const setLugarField = (key: keyof LugarDraft, value: string) =>
    setLugarDraft((p) => {
      const base = p ?? savedLugar;
      return key === "ubicacion" ? { ...base, ubicacion: value, area: "" } : { ...base, [key]: value };
    });
  const ubicacionCambiada = !!lugarDraft && lugarDraft.ubicacion !== savedLugar.ubicacion;

  // Catálogos del lugar: ubicaciones del usuario, áreas de la ubicación elegida
  // y andenes (mismas fuentes que el alta del pase y el modal de andén).
  const { locations: ubicacionesCatalogo, fetchLocations } = useAreasLocationStore();
  useEffect(() => {
    if (!ubicacionesCatalogo.length) fetchLocations();
  }, [ubicacionesCatalogo.length, fetchLocations]);
  const { data: areasData, isFetching: cargandoAreas } = useQuery({
    queryKey: ["getLocationData", lugarValue.ubicacion],
    queryFn: () => getLocationData(lugarValue.ubicacion),
    enabled: !!lugarValue.ubicacion,
    refetchOnWindowFocus: false,
    staleTime: 1000 * 60 * 30,
  });
  const areasCatalogo: string[] = areasData?.response?.data?.areas ?? [];
  const { data: andenesData, isLoading: cargandoAndenes } = useQuery({
    queryKey: ["getAndenes"],
    queryFn: getAndenes,
    refetchOnWindowFocus: false,
    staleTime: 1000 * 60 * 30,
  });
  const andenesCatalogo: string[] = andenesData?.response?.data ?? [];

  const aplicarChoferEnCache = (draft: ChoferDraft) =>
    queryClient.setQueryData(["visitaTransportista", id], (old: import("@/hooks/useGetVisitTransportista").VisitaTransportista | null) => {
      if (!old) return old;
      return {
        ...old,
        vehiculo: old.vehiculo ? { ...old.vehiculo, transportista: draft.linea } : old.vehiculo,
        conductor: old.conductor ? { ...old.conductor, celular: draft.celular, no_licencia: draft.no_licencia } : old.conductor,
      };
    });

  const aplicarLugarEnCache = (draft: LugarDraft) =>
    queryClient.setQueryData(["visitaTransportista", id], (old: import("@/hooks/useGetVisitTransportista").VisitaTransportista | null) => {
      if (!old) return old;
      return {
        ...old,
        ubicacion: draft.ubicacion,
        area: draft.area,
        embarque: old.embarque ? { ...old.embarque, anden_asignado: draft.anden || old.embarque.anden_asignado } : old.embarque,
      };
    });

  // Tras el guardado único del footer: refleja en cache lo que se mandó para
  // que el campo no parpadee al valor viejo mientras llega el refetch.
  const aplicarMaterialEnCache = (draft: MaterialDraft) =>
    queryClient.setQueryData(["visitaTransportista", id], (old: import("@/hooks/useGetVisitTransportista").VisitaTransportista | null) => {
      if (!old) return old;
      return {
        ...old,
        embarque: { proveedor_cliente: draft.proveedor_cliente, no_orden_compra: draft.no_orden_compra },
        vehiculo: old.vehiculo ? { ...old.vehiculo, procedencia: draft.procedencia } : old.vehiculo,
      };
    });

  const aplicarVehiculoEnCache = (draft: VehicleDraft) =>
    queryClient.setQueryData(["visitaTransportista", id], (old: import("@/hooks/useGetVisitTransportista").VisitaTransportista | null) => {
      if (!old) return old;
      return { ...old, vehiculo: { ...old.vehiculo, ...draft } };
    });

  interface Deletions {
    delete_remolques:    number[];
    delete_contenedores: number[];
    delete_materiales:   number[];
  }

  const emptyDeletions = (): Deletions => ({
    delete_remolques: [], delete_contenedores: [], delete_materiales: [],
  });

  const deletionsFromUnit = (u: UnidadItem): Deletions => {
    const mats = materialesDeUnidad(u);
    return {
      delete_remolques:    u.remolqueApiIndex   !== null ? [u.remolqueApiIndex]   : [],
      delete_contenedores: u.config === "remolque_contenedor" && u.contenedorApiIndex !== null
        ? [u.contenedorApiIndex] : [],
      delete_materiales:   mats.filter((m) => m.apiIndex !== null).map((m) => m.apiIndex as number),
    };
  };

  const deletionsFromMaterialDiff = (oldUnit: UnidadItem, updated: UnidadItem): Deletions => {
    const oldMats = materialesDeUnidad(oldUnit);
    const newMats = materialesDeUnidad(updated);
    const kept = new Set(newMats.map((m) => m.id));
    return {
      ...emptyDeletions(),
      delete_materiales: oldMats.filter((m) => !kept.has(m.id) && m.apiIndex !== null).map((m) => m.apiIndex as number),
    };
  };

  // Unidades siguen el mismo esquema que las demás secciones: agregar, editar
  // o borrar solo cambia el estado local y acumula los índices a borrar; todo
  // se manda desde el footer (handleSaveAll).
  const [unidadesDirty, setUnidadesDirty] = useState(false);
  const [unidadesDeletions, setUnidadesDeletions] = useState<Deletions>(emptyDeletions);

  const mergeDeletions = (a: Deletions, b: Deletions): Deletions => ({
    delete_remolques:    [...new Set([...a.delete_remolques,    ...b.delete_remolques])],
    delete_contenedores: [...new Set([...a.delete_contenedores, ...b.delete_contenedores])],
    delete_materiales:   [...new Set([...a.delete_materiales,   ...b.delete_materiales])],
  });

  const stageUnidades = (list: UnidadItem[], deletions?: Deletions) => {
    setUnidades(list);
    setUnidadesDirty(true);
    if (deletions) setUnidadesDeletions((p) => mergeDeletions(p, deletions));
  };

  // El back reescribe completa cada fila de material: se reenvía lo ya
  // inspeccionado, leído de `data` porque las unidades locales no lo guardan.
  const conInspeccion = <T extends { index: number | null }>(material: T) => {
    const guardado = material.index !== null ? data?.materiales?.[material.index] : undefined;
    if (!guardado) return material;
    return {
      ...material,
      cant_fisica:   guardado.cantidad_fisica ?? "",
      cant_buena:    guardado.cantidad_buena ?? "",
      cant_danada:   guardado.cantidad_danada ?? "",
      cant_faltante: guardado.cantidad_faltante ?? "",
      comentario:    guardado.comentario ?? "",
      evidencia:     guardado.evidencia,
    };
  };

  const payloadUnidades = (list: UnidadItem[], deletions: Deletions) => {
    const unidadesSerializadas = serializeUnidades(list);
    return {
      ...unidadesSerializadas,
      materiales: unidadesSerializadas.materiales.map(conInspeccion),
      ...(deletions.delete_remolques.length    && { delete_remolques:    deletions.delete_remolques }),
      ...(deletions.delete_contenedores.length && { delete_contenedores: deletions.delete_contenedores }),
      ...(deletions.delete_materiales.length   && { delete_materiales:   deletions.delete_materiales }),
    };
  };

  // Guardado inmediato de unidades, solo para "Analizar con IA". Al terminar
  // se re-inicializan las unidades con los índices reales del servidor.
  const saveUnidades = async (list: UnidadItem[], deletions: Deletions) => {
    await saveBitacoraTransportistaRecord(id, "remolques", payloadUnidades(list, deletions));
    setUnidadesDirty(false);
    setUnidadesDeletions(emptyDeletions());
    unidadesInitialized.current = false;
  };

  // Lápiz del sello esperado (inspección de sello): cambia el no_sello de la
  // unidad y su origen pasa a Manual. Se guarda sobre lo ya guardado, no sobre
  // el estado local, para no mandar de paso ediciones pendientes de unidades.
  const editarSelloEsperado = async (unidadId: string, sello: string) => {
    const conSello = (list: UnidadItem[]) => list.map((u) => {
      if (u.id !== unidadId) return u;
      return u.config === "remolque_contenedor"
        ? { ...u, contenedor: { ...u.contenedor, noSello: sello, origenSello: origenAlTeclear(sello) } }
        : { ...u, remolque: { ...u.remolque, noSello: sello, origenSello: origenAlTeclear(sello) } };
    });
    const guardadas = unidadesGuardadasRef.current;
    if (!guardadas.some((u) => u.id === unidadId)) {
      throw new Error("Guarda primero los cambios de remolques para editar su sello.");
    }
    const actualizadas = conSello(guardadas);
    await saveBitacoraTransportistaRecord(id, "remolques", payloadUnidades(actualizadas, emptyDeletions()));
    unidadesGuardadasRef.current = actualizadas;
    setUnidades((prev) => conSello(prev));
  };

  const toggleUnit = (id: string) =>
    setExpandedUnits((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

  // "Tomar foto a otro documento" abre la captura (mismo componente que
  // Nuevo acceso transportista) dentro de la tarjeta de Documentos.
  const [capturandoDocs, setCapturandoDocs] = useState(false);
  const [docsExpanded, setDocsExpanded] = useState(true);
  const docsExpandedInitialized = useRef(false);
  useEffect(() => {
    if (!data || docsExpandedInitialized.current) return;
    docsExpandedInitialized.current = true;
    if (ESTATUS_CON_DOCS_COLAPSADOS.includes(data.estatus ?? "")) setDocsExpanded(false);
  }, [data]);
  const [fotoPicker, setFotoPicker] = useState<"foto_conductor" | "foto_licencia" | null>(null);
  const [uploadingFotoConductor, setUploadingFotoConductor] = useState(false);
  const fotoInputRef = useRef<HTMLInputElement>(null);

  // Documentos ya guardados: tipo y archivo editables en línea. El draft va
  // por índice (el backend actualiza por `index`) y solo existe para los que
  // el usuario o la IA tocaron. "Reemplazar" sube al storage al momento, pero
  // a la bitácora solo llega al guardar desde el footer.
  type DocDraft = { tipo: string; file_url: string; file_name: string };
  const [docDrafts, setDocDrafts] = useState<Record<number, DocDraft>>({});
  const [uploadingDocIdx, setUploadingDocIdx] = useState<number | null>(null);
  const replacingDocIdx = useRef<number | null>(null);
  const editDocInputRef = useRef<HTMLInputElement>(null);

  const savedDoc = (idx: number): DocDraft | null => {
    const doc = data?.documentos_adicionales?.[idx];
    return doc ? { tipo: doc.tipo ?? "", file_url: doc.file_url, file_name: doc.file_name } : null;
  };
  const docValue = (idx: number): DocDraft | null => docDrafts[idx] ?? savedDoc(idx);
  const setDocField = (idx: number, patch: Partial<DocDraft>) =>
    setDocDrafts((p) => {
      const base = p[idx] ?? savedDoc(idx);
      return base ? { ...p, [idx]: { ...base, ...patch } } : p;
    });

  const docsCambiados = Object.entries(docDrafts)
    .map(([k, draft]) => [Number(k), draft] as const)
    .filter(([idx, draft]) => {
      const saved = savedDoc(idx);
      return saved && !mismosCampos(draft, saved);
    });
  const docsDirty = docsCambiados.length > 0;

  // Varios documentos cambiados se mandan uno por uno (mismo registro). Cada
  // uno que se guarda deja de estar pendiente; si uno falla se lanza el error
  // y los que faltan conservan su draft.
  const aplicarDocsEnCache = (cambios: (readonly [number, DocDraft])[]) =>
    queryClient.setQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(
      ["visitaTransportista", id],
      (old) => old ? { ...old, documentos_adicionales: old.documentos_adicionales?.map((d, i) => {
        const cambio = cambios.find(([idx]) => idx === i);
        return cambio ? { ...d, ...cambio[1] } : d;
      }) } : old
    );

  const startReplaceDoc = (idx: number) => {
    replacingDocIdx.current = idx;
    editDocInputRef.current?.click();
  };

  const handleEditDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const idx = replacingDocIdx.current;
    e.target.value = "";
    if (!file || idx === null) return;
    const anterior = docValue(idx);
    if (!anterior) return;
    setUploadingDocIdx(idx);
    const localUrl = URL.createObjectURL(file);
    setDocField(idx, { file_url: localUrl, file_name: file.name });
    try {
      const res = await uploadImage(file);
      setDocField(idx, { file_url: res.file, file_name: res.file_name });
    } catch {
      setDocField(idx, { file_url: anterior.file_url, file_name: anterior.file_name });
      toast.error("Error al subir el archivo");
    } finally {
      setUploadingDocIdx(null);
      URL.revokeObjectURL(localUrl);
    }
  };

  const tipoFromField = (field: "foto_conductor" | "foto_licencia") =>
    field === "foto_conductor" ? "foto_conductor" : tipoRequeridoSlug(IDENTIFICACION_CHOFER_LABEL);

  const [analyzingDocs, setAnalyzingDocs] = useState(false);

  // Fotos tomadas con "Tomar foto a otro documento": se suben al storage
  // (para previsualizar/analizar) pero no se guardan en la bitácora hasta
  // "Guardar documentos". La categoría elegida en la captura (conductor,
  // vehículo, carga) da el `tipo` inicial y la pista para la IA — igual que
  // en nuevo-acceso-transportista-modal; `tipoManual` = la IA no lo cambia.
  type StagedDoc = FotoDocumento & { file_url: string; file_name: string; hint?: string; tipoManual?: boolean };
  const [stagedDocs, setStagedDocs] = useState<StagedDoc[]>([]);
  const stagingUpload = stagedDocs.some((d) => d.uploading);

  const datosDeOpcion = (opcion: OpcionFoto) => ({ opcion: opcion.value, hint: opcion.hint, tipo: opcion.tipo, tipoManual: opcion.fijo });

  const removeStagedDoc = (id: string) =>
    setStagedDocs((p) => {
      const doc = p.find((d) => d.id === id);
      if (doc?.preview) URL.revokeObjectURL(doc.preview);
      return p.filter((d) => d.id !== id);
    });

  const cambiarTipoStaged = (id: string, opcion: OpcionFoto) =>
    setStagedDocs((p) => p.map((d) => d.id === id ? { ...d, ...datosDeOpcion(opcion) } : d));

  const cancelarCapturaDocs = () => {
    stagedDocs.forEach((d) => { if (d.preview) URL.revokeObjectURL(d.preview); });
    setStagedDocs([]);
    setCapturandoDocs(false);
  };

  const stageDocumento = async (file: File, opcion: OpcionFoto) => {
    const id = Math.random().toString(36).slice(2);
    setStagedDocs((p) => [...p, { id, file_url: "", file_name: file.name, uploading: true, preview: URL.createObjectURL(file), ...datosDeOpcion(opcion) }]);
    try {
      const res = await uploadImage(file);
      setStagedDocs((p) => p.map((d) => d.id === id ? { ...d, file_url: res?.file ?? "", file_name: res?.file_name ?? file.name, uploading: false } : d));
    } catch {
      setStagedDocs((p) => p.filter((d) => d.id !== id));
      toast.error("Error al subir el documento");
    }
  };

  const [savingStagedDocs, setSavingStagedDocs] = useState(false);
  // Footer global: secciones con cambios y avance del guardado.
  const [savingAll, setSavingAll] = useState(false);
  const seccionesConCambios = [vehicleDirty, materialDirty, choferDirty, lugarDirty, docsDirty, unidadesDirty].filter(Boolean).length;

  // Footer, documentos nuevos y unidades guardan sobre el mismo registro —
  // mientras cualquiera esté en curso, se bloquean los demás guardados para no
  // mandar peticiones concurrentes.
  const savingRegistroCompartido = savingAll || savingStagedDocs;

  const descartarCambios = () => {
    setVehicleDraft(null);
    setMaterialDraft(null);
    setChoferDraft(null);
    setLugarDraft(null);
    setDocDrafts({});
    setUnidades(unidadesGuardadasRef.current);
    setExpandedUnits(new Set(unidadesGuardadasRef.current.map((u) => u.id)));
    setUnidadesDirty(false);
    setUnidadesDeletions(emptyDeletions());
  };

  // Todas las secciones van en UNA sola petición: el back
  // (save_bitac_transportista_record) lee cada clave que venga en el payload,
  // corre los borrados y hace un solo patch al registro. Si falla, no se
  // limpia ningún draft y el usuario puede reintentar.
  const handleSaveAll = async () => {
    const payload: Record<string, unknown> = {};
    const vehiculo = vehicleDirty ? vehicleDraft : null;
    const material = materialDirty ? materialDraft : null;
    const chofer = choferDirty ? choferDraft : null;
    const lugar = lugarDirty ? lugarDraft : null;
    const docs = docsDirty ? docsCambiados : [];
    if (vehiculo) {
      payload.vehiculo = {
        tipo_de_vehiculo:   vehiculo.tipo_vehiculo,
        placas_de_vehiculo: vehiculo.placa,
        num_eco_num_rotulo: vehiculo.no_economico,
        marca:  vehiculo.marca,
        modelo: vehiculo.modelo,
        color:  vehiculo.color,
      };
    }
    if (material) {
      payload.embarque = {
        proveedor_cliente: material.proveedor_cliente,
        no_orden_compra:   material.no_orden_compra,
        procedencia:       material.procedencia,
      };
    }
    if (chofer) {
      payload.conductor = { celular: chofer.celular, no_licencia: chofer.no_licencia };
      payload.linea = chofer.linea;
    }
    if (lugar) {
      payload.ubicacion = lugar.ubicacion;
      payload.area = lugar.area;
      // El back solo escribe el andén si viene con valor (no se borra aquí).
      if (lugar.anden) payload.anden = lugar.anden;
    }
    if (unidadesDirty) Object.assign(payload, payloadUnidades(unidades, unidadesDeletions));
    if (docs.length) payload.documentos_adicionales = docs.map(([idx, d]) => ({ ...d, index: idx }));
    if (!Object.keys(payload).length) return;

    setSavingAll(true);
    try {
      await saveBitacoraTransportistaRecord(id, "cambios", payload);
      if (vehiculo) { aplicarVehiculoEnCache(vehiculo); setVehicleDraft(null); }
      if (material) { aplicarMaterialEnCache(material); setMaterialDraft(null); }
      if (chofer) { aplicarChoferEnCache(chofer); setChoferDraft(null); }
      if (lugar) { aplicarLugarEnCache(lugar); setLugarDraft(null); }
      if (docs.length) { aplicarDocsEnCache(docs); setDocDrafts({}); }
      if (unidadesDirty) {
        setUnidadesDirty(false);
        setUnidadesDeletions(emptyDeletions());
        unidadesInitialized.current = false;
      }
      toast.success("Cambios guardados");
      refetch();
    } catch (err) {
      console.error("[handleSaveAll]", err);
      toast.error("Error al guardar los cambios");
    } finally {
      setSavingAll(false);
    }
  };
  const guardarDocumentosPendientes = async () => {
    // Se guardan todas las fotos listas con el tipo de su categoría (o el
    // que sugirió la IA); no hace falta analizar para poder guardarlas.
    const listos = stagedDocs.filter((d) => d.file_url && !d.uploading);
    if (!listos.length) return;
    setSavingStagedDocs(true);
    try {
      const toSave = listos.map((d) => ({
        file_url: d.file_url,
        file_name: d.file_name,
        ...(d.tipo ? { tipo: d.tipo } : {}),
        index: null,
      }));
      await saveBitacoraTransportistaRecord(id, "documentos", {
        documentos_adicionales: toSave,
      });
      // Optimista: ya sabemos que se guardaron bien, así que se marcan como
      // subidos de inmediato (para que la fila de pendientes no "parpadee" de
      // vuelta a rojo mientras el refetch trae la confirmación del servidor).
      queryClient.setQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(
        ["visitaTransportista", id],
        (old) => old ? {
          ...old,
          documentos_adicionales: [...(old.documentos_adicionales ?? []), ...toSave],
        } : old
      );
      setStagedDocs((p) => p.filter((d) => !listos.includes(d)));
      if (listos.length === stagedDocs.length) setCapturandoDocs(false);
      refetch();
      toast.success(listos.length > 1 ? "Documentos guardados" : "Documento guardado");
    } catch (err) {
      toast.error((err instanceof Error && err.message) || "Error al guardar los documentos");
    } finally {
      setSavingStagedDocs(false);
    }
  };

  const handleAnalizarDocumentos = async () => {
    // Con la captura abierta se analizan las fotos recién tomadas (aún no
    // guardadas); si no, los documentos ya persistidos en la bitácora.
    const usingStaged = capturandoDocs;
    // Para "subidos" leer directo del caché de React Query — más fresco que
    // la variable `data` del hook, que puede estar un render atrás.
    const subidosDocs = usingStaged
      ? []
      : (queryClient.getQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(["visitaTransportista", id])?.documentos_adicionales
         ?? data?.documentos_adicionales
         ?? []);
    const source = usingStaged
      ? stagedDocs.filter((d) => d.file_url).map((d) => ({ file_url: d.file_url, file_name: d.file_name, tipo_hint: d.hint }))
      : subidosDocs.filter((d) => d.file_url).map((d) => ({ file_url: d.file_url, file_name: d.file_name, tipo_hint: d.tipo ? labelDeTipoRequerido(d.tipo) : undefined }));
    if (!source.length) return;
    setAnalyzingDocs(true);
    try {
      const result = await ocrAccesoTransportista(source);
      const detectados = (result?.response?.data?.data?.documentos_detectados ?? []) as { url: string; tipo: string }[];
      if (Array.isArray(detectados) && detectados.length) {
        const byUrl = new Map(detectados.map((dd) => [dd.url, dd.tipo]));

        if (usingStaged) {
          // Solo actualiza el tipo localmente (sin guardar); respeta las
          // categorías fijas (conductor → licencia), como en Nuevo acceso.
          setStagedDocs((prev) => prev.map((d) =>
            byUrl.has(d.file_url) && !d.tipoManual ? { ...d, tipo: byUrl.get(d.file_url) } : d));
          toast.success("Documentos analizados — revisa y guarda");
        } else {
          // Ya no se autoguarda: el tipo detectado se escribe en el draft de
          // cada documento y queda como cambio pendiente en el footer.
          setDocDrafts((prev) => {
            const next = { ...prev };
            subidosDocs.forEach((d, idx) => {
              const tipo = byUrl.get(d.file_url);
              if (!tipo) return;
              const base = next[idx] ?? { tipo: d.tipo ?? "", file_url: d.file_url, file_name: d.file_name };
              next[idx] = { ...base, tipo };
            });
            return next;
          });
          toast.success("Documentos analizados — revisa y guarda los cambios pendientes");
        }
      } else {
        toast.success("Análisis completado, sin documentos por clasificar");
      }

      // ── Auto-fill form fields from AI structured data ────────────────────────
      type AiField<T> = T | null | undefined;
      interface AiMaterialRaw { producto?: AiField<string>; lote?: AiField<string>; cant_esperada?: AiField<string>; peso?: AiField<string>; volumen?: AiField<string>; }
      const toMaterialesCarga = (raw?: AiMaterialRaw[]): MaterialCarga[] =>
        (raw ?? []).map((m) => ({
          ...emptyMaterial(),
          producto:     m.producto      ?? "",
          lote:         m.lote          ?? "",
          cantEsperada: m.cant_esperada ?? "",
          peso:         m.peso          ?? "",
          volumen:      m.volumen       ?? "",
        }));
      const aiData = result?.response?.data?.data as {
        vehiculo?: { placa?: AiField<string>; no_economico?: AiField<string>; color?: AiField<string>; marca?: AiField<string>; procedencia?: AiField<string>; modelo?: AiField<string>; tipo_vehiculo?: AiField<string>; transportista?: AiField<string> };
        conductor?: { nombre?: AiField<string>; no_licencia?: AiField<string> };
        embarque?: { proveedor_cliente?: AiField<string>; no_orden_compra?: AiField<string> };
        remolques?: { no_caja?: AiField<string>; tipo?: AiField<string>; color?: AiField<string>; placas?: AiField<string>; no_sello?: AiField<string>; comentarios?: AiField<string>; materiales?: AiMaterialRaw[] }[];
        contenedores?: { no_caja?: AiField<string>; no_contenedor?: AiField<string>; tipo?: AiField<string>; color?: AiField<string>; placas?: AiField<string>; no_sello?: AiField<string>; comentarios?: AiField<string>; materiales?: AiMaterialRaw[] }[];
        materiales?: AiMaterialRaw[];
      } | undefined;

      if (aiData) {
        let camposLlenados = 0;

        // Lee el caché fresco en el momento exacto del autofill — más confiable
        // que la variable `data` del hook, que puede estar un render atrás.
        const fresh = queryClient.getQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(["visitaTransportista", id]);

        // Vehículo — NO se autoguarda: los valores detectados se escriben en el
        // draft de "Datos del Vehículo" y quedan como cambios pendientes en el
        // footer; el usuario decide si los guarda o descarta. Se mezclan sobre
        // el draft actual para no pisar lo que ya haya escrito.
        const veh = aiData.vehiculo;
        const vehiculoDraftAI: Partial<VehicleDraft> = {};
        if (veh?.tipo_vehiculo && !fresh?.vehiculo?.tipo_vehiculo) { vehiculoDraftAI.tipo_vehiculo = veh.tipo_vehiculo; camposLlenados++; }
        if (veh?.placa && !fresh?.vehiculo?.placa) { vehiculoDraftAI.placa = veh.placa; camposLlenados++; }
        if (veh?.no_economico && !fresh?.vehiculo?.no_economico) { vehiculoDraftAI.no_economico = veh.no_economico; camposLlenados++; }
        if (veh?.marca && !fresh?.vehiculo?.marca) { vehiculoDraftAI.marca = veh.marca; camposLlenados++; }
        if (veh?.modelo && !fresh?.vehiculo?.modelo) { vehiculoDraftAI.modelo = veh.modelo; camposLlenados++; }
        if (veh?.color && !fresh?.vehiculo?.color) { vehiculoDraftAI.color = veh.color; camposLlenados++; }
        if (Object.keys(vehiculoDraftAI).length > 0) {
          setVehicleDraft((p) => ({
            ...(p ?? {
              tipo_vehiculo: fresh?.vehiculo?.tipo_vehiculo ?? "",
              placa:         fresh?.vehiculo?.placa ?? "",
              no_economico:  fresh?.vehiculo?.no_economico ?? "",
              marca:         fresh?.vehiculo?.marca ?? "",
              modelo:        fresh?.vehiculo?.modelo ?? "",
              color:         fresh?.vehiculo?.color ?? "",
            }),
            ...vehiculoDraftAI,
          }));
          setVehicleExpanded(true);
        }

        // Embarque + Procedencia — mismo criterio: van al draft de "Material
        // Carga / Descarga" como cambios pendientes en vez de autoguardarse.
        const emb = aiData.embarque;
        const materialDraftAI: Partial<MaterialDraft> = {};
        if (emb?.proveedor_cliente && !fresh?.embarque?.proveedor_cliente) { materialDraftAI.proveedor_cliente = emb.proveedor_cliente; camposLlenados++; }
        if (emb?.no_orden_compra && !fresh?.embarque?.no_orden_compra) { materialDraftAI.no_orden_compra = emb.no_orden_compra; camposLlenados++; }
        if (veh?.procedencia && !fresh?.vehiculo?.procedencia) { materialDraftAI.procedencia = veh.procedencia; camposLlenados++; }
        if (Object.keys(materialDraftAI).length > 0) {
          setMaterialDraft((p) => ({
            ...(p ?? {
              proveedor_cliente: fresh?.embarque?.proveedor_cliente ?? "",
              no_orden_compra:   fresh?.embarque?.no_orden_compra ?? "",
              procedencia:       fresh?.vehiculo?.procedencia ?? "",
            }),
            ...materialDraftAI,
          }));
        }

        // Conductor y Remolques/Contenedores sí se guardan automáticamente,
        // pero NUNCA en paralelo entre sí — ambas peticiones tocan el mismo
        // registro, así que se esperan una a la vez.
        const cond = aiData.conductor;
        const condPayload: Record<string, string> = {};
        if (cond?.nombre && !fresh?.conductor?.nombre) { condPayload.nombre = cond.nombre; camposLlenados++; }
        if (cond?.no_licencia && !fresh?.conductor?.no_licencia) { condPayload.no_licencia = cond.no_licencia; camposLlenados++; }
        if (Object.keys(condPayload).length > 0) {
          await saveBitacoraTransportistaRecord(id, "conductor", { conductor: condPayload });
        }

        // Remolques / Contenedores + Materiales
        // Doble protección: local state Y el servidor deben estar vacíos para crear.
        const aiRems = aiData.remolques ?? [];
        const aiCons = aiData.contenedores ?? [];
        const aiMats = aiData.materiales ?? [];
        const materialesPorEntidad = aiRems.some((r) => r.materiales?.length) || aiCons.some((c) => c.materiales?.length);
        const serverHasUnidades = (fresh?.remolques?.length ?? 0) > 0;
        if (unidades.length === 0 && !serverHasUnidades && (aiRems.length > 0 || aiCons.length > 0 || aiMats.length > 0)) {
          // Si se detectó un único remolque real y hay más contenedores que
          // remolques, se duplica la info de ese remolque para cada contenedor
          // sobrante — el usuario la ajusta después si en realidad corresponde
          // a un remolque distinto (mismo criterio que en el modal de "Nuevo
          // acceso"). Con 2+ remolques reales no se rellena nada: ambigüedad.
          const rems = [...aiRems];
          if (rems.length === 1) {
            while (rems.length < aiCons.length) rems.push(rems[0]);
          }
          const count = Math.max(rems.length, aiCons.length);
          const newUnidades: UnidadItem[] = [];
          if (count === 0 && aiMats.length > 0) {
            // Ni remolque ni contenedor detectados: el material va directo
            // sobre el vehículo (pickup, caja integrada) en vez de crear un
            // remolque fantasma para sostenerlo.
            newUnidades.push({
              id: Math.random().toString(36).slice(2),
              config: "solo_vehiculo",
              remolqueApiIndex: null,
              contenedorApiIndex: null,
              remolque: emptyRemolqueData(),
              contenedor: emptyContenedorData(),
              vehiculo: { materiales: toMaterialesCarga(aiMats) },
            });
          }
          for (let i = 0; i < count; i++) {
            const r = rems[i];
            const con = aiCons[i];
            const isRC = !!con;

            const matsRemolque = r?.materiales?.length ? toMaterialesCarga(r.materiales) : null;
            const matsContenedor = con?.materiales?.length ? toMaterialesCarga(con.materiales) : null;
            // Fallback legado: arreglo plano `materiales`, solo si ningún
            // remolque/contenedor trajo los suyos propios, y solo en la
            // primera unidad.
            const matsLegado = !materialesPorEntidad && i === 0 && aiMats.length > 0 ? toMaterialesCarga(aiMats) : null;

            newUnidades.push({
              id: Math.random().toString(36).slice(2),
              config: isRC ? "remolque_contenedor" : "solo_remolque",
              remolqueApiIndex: null,
              contenedorApiIndex: null,
              remolque: {
                tipo: r?.tipo ?? "",
                noSello: r?.no_sello ?? "",
                origenSello: r?.no_sello ? "ia" : undefined,
                noCaja: r?.no_caja ?? "",
                placas: r?.placas ?? "",
                color: r?.color ?? "",
                comentarios: r?.comentarios ?? "",
                materiales: matsRemolque ?? (isRC ? [emptyMaterial()] : (matsLegado ?? [emptyMaterial()])),
              },
              contenedor: {
                tipo: con?.tipo ?? "",
                noSello: con?.no_sello ?? "",
                origenSello: con?.no_sello ? "ia" : undefined,
                noContenedor: con?.no_contenedor ?? "",
                noCaja: con?.no_caja ?? "",
                color: con?.color ?? "",
                comentarios: con?.comentarios ?? "",
                materiales: matsContenedor ?? (isRC ? (matsLegado ?? [emptyMaterial()]) : [emptyMaterial()]),
              },
              vehiculo: emptyVehiculoData(),
            });
          }
          setUnidades(newUnidades);
          await saveUnidades(newUnidades, unidadesDeletions);
          camposLlenados += newUnidades.length;
        } else if (unidades.length === 1 && (aiRems.length > 0 || aiCons.length > 0 || aiMats.length > 0)) {
          // Reintento sobre una unidad ya existente: si un análisis previo (con
          // el modelo IA, que no siempre acierta a la primera) creó el
          // remolque/contenedor pero sin material — o el usuario lo agregó a
          // mano y aún no le puso material —, un segundo "Analizar con IA" ya
          // puede rellenarlo, sin obligar a borrar la unidad para reintentar.
          // Solo toca el material, nunca los demás campos de la unidad — y
          // solo si sigue vacío, para no pisar algo que el usuario ya llenó.
          const existente = unidades[0];
          const esRC = existente.config === "remolque_contenedor";
          const esVehiculo = existente.config === "solo_vehiculo";
          const materialesActuales = materialesDeUnidad(existente);
          const siguenVacios = materialesActuales.every((m) => !m.producto.trim() && !m.cantEsperada.trim());
          if (siguenVacios) {
            // "solo_vehiculo" no tiene entidad propia en la respuesta de la IA
            // (remolque/contenedor) — solo puede rellenarse desde el arreglo
            // plano legado.
            const aiMatsEntidad = esVehiculo ? null : esRC ? aiCons[0]?.materiales : aiRems[0]?.materiales;
            const nuevosMateriales = aiMatsEntidad?.length
              ? toMaterialesCarga(aiMatsEntidad)
              : (aiMats.length > 0 ? toMaterialesCarga(aiMats) : null);
            if (nuevosMateriales?.length) {
              const actualizada: UnidadItem = esRC
                ? { ...existente, contenedor: { ...existente.contenedor, materiales: nuevosMateriales } }
                : esVehiculo
                ? { ...existente, vehiculo: { ...existente.vehiculo, materiales: nuevosMateriales } }
                : { ...existente, remolque: { ...existente.remolque, materiales: nuevosMateriales } };
              const newUnidades = [actualizada];
              setUnidades(newUnidades);
              await saveUnidades(newUnidades, unidadesDeletions);
              camposLlenados += nuevosMateriales.length;
            }
          }
        }

        if (camposLlenados > 0) {
          // Esperar a que el refetch resuelva ANTES de que termine el análisis
          // (y se rehabiliten los botones) — si el usuario alcanza a borrar una
          // unidad recién creada por la IA antes de este refetch, sus materiales
          // seguirían con apiIndex null y la eliminación no mandaría el índice
          // real al backend, dejando un huérfano en grupo_materiales para
          // siempre (el guardado incremental de save_bitac_transportista_record
          // nunca borra filas por su cuenta).
          await refetch();
          const dejoPendientes = Object.keys(vehiculoDraftAI).length > 0 || Object.keys(materialDraftAI).length > 0;
          toast.success(
            dejoPendientes
              ? `IA detectó ${camposLlenados} campo${camposLlenados !== 1 ? "s" : ""} — revisa los cambios pendientes y guarda o descarta`
              : `IA llenó ${camposLlenados} campo${camposLlenados !== 1 ? "s" : ""} del formulario automáticamente`,
            { id: "ai-autofill" },
          );
        }
      }
    } catch {
      toast.error("Error al analizar los documentos");
    } finally {
      setAnalyzingDocs(false);
    }
  };

  const saveFotoConductor = async (field: "foto_conductor" | "foto_licencia", file_url: string, file_name: string, index?: number) => {
    setFotoPicker(null);
    const tipo = tipoFromField(field);
    // Si no se pasa index (archivo nuevo), buscar si ya existe uno con ese tipo para actualizarlo
    const docs = queryClient.getQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(["visitaTransportista", id])?.documentos_adicionales ?? [];
    const resolvedIndex = index !== undefined ? index : (docs.findIndex((d) => d.tipo === tipo) >= 0 ? docs.findIndex((d) => d.tipo === tipo) : null);
    const previous = queryClient.getQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(["visitaTransportista", id]);
    // Optimistic update — muestra la imagen de inmediato
    queryClient.setQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(
      ["visitaTransportista", id],
      (old) => old ? { ...old, conductor: old.conductor ? { ...old.conductor, [field]: { file_url, file_name } } : old.conductor } : old
    );
    try {
      await saveBitacoraTransportistaRecord(id, "documentos", {
        documentos_adicionales: { file_url, file_name, tipo, index: resolvedIndex },
      });
      refetch();
      toast.success("Imagen actualizada");
    } catch {
      queryClient.setQueryData(["visitaTransportista", id], previous);
      toast.error("Error al guardar la imagen");
    }
  };

  const [savingEstatus, setSavingEstatus] = useState(false);
  const cambiarEstatus = async (nuevoEstatus: string, anden?: string | null) => {
    setSavingEstatus(true);
    queryClient.setQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(
      ["visitaTransportista", id],
      (old) => old ? { ...old, estatus: nuevoEstatus } : old
    );
    try {
      const payload: Record<string, unknown> = { estatus: nuevoEstatus };
      if (anden !== undefined) payload.anden = anden ?? "";
      await saveBitacoraTransportistaRecord(id, "estatus", payload);
      refetch();
      queryClient.invalidateQueries({ queryKey: ["bitacoraTransportistaRecords"] });
      toast.success(nuevoEstatus === "terminado" ? "Proceso cerrado" : "Estatus actualizado");
    } catch {
      queryClient.setQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(
        ["visitaTransportista", id],
        (old) => old ? { ...old, estatus: estatus } : old
      );
      toast.error("Error al actualizar el estatus");
    } finally {
      setSavingEstatus(false);
    }
  };

  // Un doble clic dispara dos clics antes de que React vuelva a pintar: el
  // segundo caería en el documento que sube a su lugar y lo borraría también.
  const borrandoDocRef = useRef(false);
  const [docAEliminar, setDocAEliminar] = useState<{ index: number; nombre: string } | null>(null);
  const deleteDocumento = async (index: number) => {
    if (borrandoDocRef.current) return;
    borrandoDocRef.current = true;
    const previous = queryClient.getQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(["visitaTransportista", id]);
    queryClient.setQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(
      ["visitaTransportista", id],
      (old) => old ? { ...old, documentos_adicionales: old.documentos_adicionales?.filter((_, i) => i !== index) } : old
    );
    // Los drafts van por índice: se quita el del borrado y se recorren los de
    // después para que sigan apuntando a su documento.
    const draftsPrevios = docDrafts;
    setDocDrafts((p) => {
      const next: Record<number, DocDraft> = {};
      Object.entries(p).forEach(([k, d]) => {
        const i = Number(k);
        if (i < index) next[i] = d;
        else if (i > index) next[i - 1] = d;
      });
      return next;
    });
    try {
      await saveBitacoraTransportistaRecord(id, "documentos", { delete_documentos: [index] });
      refetch();
      toast.success("Archivo eliminado");
    } catch {
      queryClient.setQueryData(["visitaTransportista", id], previous);
      setDocDrafts(draftsPrevios);
      toast.error("Error al eliminar el archivo");
    } finally {
      borrandoDocRef.current = false;
    }
  };

  const handleFotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !fotoPicker) return;
    const field = fotoPicker;
    e.target.value = "";
    setFotoPicker(null);
    setUploadingFotoConductor(true);
    // Preview local mientras sube
    const localUrl = URL.createObjectURL(file);
    const previous = queryClient.getQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(["visitaTransportista", id]);
    queryClient.setQueryData<import("@/hooks/useGetVisitTransportista").VisitaTransportista>(
      ["visitaTransportista", id],
      (old) => old ? { ...old, conductor: old.conductor ? { ...old.conductor, [field]: { file_url: localUrl, file_name: file.name } } : old.conductor } : old
    );
    try {
      const res = await uploadImage(file);
      await saveFotoConductor(field, res.file, res.file_name);
    } catch {
      queryClient.setQueryData(["visitaTransportista", id], previous);
      toast.error("Error al subir la imagen");
    } finally {
      setUploadingFotoConductor(false);
      URL.revokeObjectURL(localUrl);
    }
  };

  // Etapas derivadas del estatus real del registro
  const estatus = data?.estatus ?? "";
  // Pickup sin remolque no pasa por inspecciones (junta de soporte 30 nov):
  // arribo → Carga / Descarga → Terminado. Con remolque (caravana, plataforma)
  // o cualquier otro tipo sigue el flujo normal. Se recalcula si cambia el
  // tipo o se agrega un remolque a mitad del flujo.
  const sinInspecciones =
    resolverTipoVehiculo(data?.vehiculo?.tipo_vehiculo ?? "")?.value === "Pickup" &&
    !unidades.some((u) => u.config !== "solo_vehiculo");
  // Secciones a inspeccionar: tractor más las unidades que lleven inspección.
  const configuradas = inspeccionPuntos?.configuradas ?? { refrigerado: false, remolque: false };
  // Mientras carga (cargandoPuntos) se queda corto: no usarlo para dejar avanzar.
  const totalSecciones = 1 + unidades.filter((u) => seccionInspeccionUnidad(u, configuradas)).length;
  // Etapas efectivas del registro: las de la cuenta, menos las inspecciones
  // cuando no aplican. Si el registro ya está en una de ellas (el tipo cambió
  // a Pickup a mitad del flujo) se conserva, para no perder su posición.
  const etapasActivas = configFlujo.etapasActivas.filter((etapa) =>
    !sinInspecciones ||
    (etapa === "inspeccion_de_entrada" ? estatus === "inspeccion_entrada"
      : etapa === "inspeccion_salida" ? estatus === "inspeccion_salida"
      : true)
  );
  // Slug de configuración (value real del checkbox en Linkaform) → valor real del
  // campo `estatus` en la bitácora — solo "inspeccion_de_entrada" difiere.
  const ETAPA_SLUG_A_ESTATUS: Record<string, string> = {
    inspeccion_de_entrada: "inspeccion_entrada",
    "carga_/_descarga": "carga_/_descarga",
    inspeccion_salida: "inspeccion_salida",
  };
  const ORDEN_ESTATUS = [
    "programado",
    "arribo",
    ...["inspeccion_de_entrada", "carga_/_descarga", "inspeccion_salida"]
      .filter((etapa) => etapasActivas.includes(etapa))
      .map((etapa) => ETAPA_SLUG_A_ESTATUS[etapa]),
    "terminado",
  ];
  // Siguiente estatus activo tras `actual` — salta automáticamente cualquier etapa desactivada.
  const siguienteEstatus = (actual: string) => {
    const idx = ORDEN_ESTATUS.indexOf(actual);
    return ORDEN_ESTATUS[idx + 1] ?? actual;
  };
  const estatusIdx = ORDEN_ESTATUS.indexOf(estatus);
  // "Locked" = todavía no se puede capturar: o el camión ni siquiera ha llegado
  // (programado) o ya se pasó la ventana editable de captura (documentos/
  // materiales/vehículo). Esa ventana normalmente termina justo después de
  // inspección de entrada; si esa etapa no está activa para la cuenta, cae a
  // "arribo" en vez de romper con indexOf(-1) (que siempre sería mayor que
  // cualquier índice real).
  const indiceFinVentanaEditable = etapasActivas.includes("inspeccion_de_entrada")
    ? ORDEN_ESTATUS.indexOf("inspeccion_entrada")
    : ORDEN_ESTATUS.indexOf("arribo");
  const isLocked = estatus === "programado" || estatusIdx > indiceFinVentanaEditable;
  const programadoDone = estatusIdx > ORDEN_ESTATUS.indexOf("programado");
  const arriboDone  = estatusIdx > ORDEN_ESTATUS.indexOf("arribo");
  const entradaDone = estatusIdx > indiceFinVentanaEditable;
  const cargaDone   = etapasActivas.includes("carga_/_descarga") && estatusIdx > ORDEN_ESTATUS.indexOf("carga_/_descarga");
  const salidaDone  = etapasActivas.includes("inspeccion_salida") && estatusIdx > ORDEN_ESTATUS.indexOf("inspeccion_salida");

  // Inspecciones — valores estructurales (no vienen del API aún)
  // Misma lista que recibe el modal de sello de salida (sin solo_vehiculo).
  const unidadesConSello = unidades.filter((u) => u.config !== "solo_vehiculo");
  // Sello de salida: siempre en Recolección; en Entrega solo si la cuenta activó
  // "Inspeccion Sello Salida" en su configuración de flujo y hay remolque que sellar.
  const pideSelloSalida = esRecoleccion ||
    (etapasActivas.includes("inspeccion_sello_salida") && unidadesConSello.length > 0);
  const inspecciones = {
    entrada: { completados: 0, total: 17 },
    salida: { completados: 0, total: 17 },
    sello: {
      completados: (data?.inspecciones ?? []).filter((i) => i.tipo.startsWith("sello_")).length,
      total: unidadesConSello.length,
    },
    selloSalida: {
      completados: (data?.inspecciones ?? []).filter((i) => i.tipo.startsWith("salida_sello_")).length,
      // Recolección: el sello de salida siempre se pide, aunque no haya caja
      // (HLmando sale solo con tractor). Sin esto tampoco aparece "Terminar proceso".
      // Pickup sin remolque no lleva sello de salida: queda en 0 y no bloquea.
      total: sinInspecciones ? 0 : esRecoleccion ? Math.max(1, unidadesConSello.length) : unidadesConSello.length,
    },
  };

  const tipo_accion = data?.tipo_operacion?.toLowerCase().includes("entrega")
    ? "ENTRADA"
    : data?.tipo_operacion?.toLowerCase().includes("recolec")
      ? "SALIDA"
      : null;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        {/* Top bar skeleton */}
        <div className="sticky top-0 z-20 bg-white border-b border-gray-100 shadow-sm px-4 py-2">
          <div className="flex items-center gap-2 mb-3">
            <Skeleton className="h-3 w-48" />
            <div className="flex-1" />
            <Skeleton className="h-7 w-28 rounded-lg" />
          </div>
          <div className="pb-4">
            <Skeleton className="h-8 w-full rounded-xl" />
          </div>
        </div>

        {/* Body skeleton */}
        <div className="flex gap-4 p-4 w-full">
          {/* Sidebar izquierda */}
          <div className="w-64 shrink-0 flex flex-col gap-3">
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
              <Skeleton className="h-4 w-24" />
              <div className="grid grid-cols-2 gap-2">
                <Skeleton className="h-24 rounded-xl" />
                <Skeleton className="h-24 rounded-xl" />
              </div>
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-8 rounded-lg" />)}
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
              <Skeleton className="h-4 w-32" />
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-8 rounded-lg" />)}
            </div>
          </div>

          {/* Contenido central */}
          <div className="flex-1 flex flex-col gap-3 min-w-0">
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
              <Skeleton className="h-4 w-40" />
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 rounded-xl" />)}
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
              <Skeleton className="h-4 w-32" />
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-10 rounded-xl" />)}
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
              <Skeleton className="h-4 w-36" />
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-10 rounded-xl" />)}
            </div>
          </div>

          {/* Panel derecho */}
          <div className="w-72 shrink-0 flex flex-col gap-3">
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
              <Skeleton className="h-4 w-28" />
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 rounded-xl" />)}
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
              <Skeleton className="h-4 w-32" />
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-10 rounded-xl" />)}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Igual que en accesos/page.tsx y bitacoras_transportistas: sin turno abierto
  // no se puede operar esta pantalla.
  if (!turno && isAuth && !loadingShift) {
    return (
      <div className="flex justify-center items-center overflow-hidden mt-32">
        <div className="flex items-center flex-col gap-2">
          <Image src="/imagen_pedro_turno.png" alt="Next.js img" width={300} height={300} priority />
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

  // Registro descartado: no completó el flujo real, así que no se muestra la
  // vista normal (barra de progreso, card de "Transporte verificado", etc.)
  // — solo una pantalla informativa.
  if (!isLoading && estatus === "descartado") {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="sticky top-0 z-20 bg-white border-b border-gray-100 shadow-sm px-4 py-2.5 flex items-center justify-between">
          <span className="text-[11px] text-gray-400">
            Accesos <ChevronRight className="w-3 h-3 inline" /> Transportistas <ChevronRight className="w-3 h-3 inline" /> <span className="text-gray-700 font-semibold">Detalle del pase</span>
          </span>
          <button
            onClick={() => router.back()}
            className="h-7 px-3 text-[11px] font-medium border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-1.5 text-gray-600 shrink-0">
            <ArrowLeft className="w-3 h-3" />
            Volver al control
          </button>
        </div>
        <div className="flex justify-center items-center overflow-hidden mt-32">
          <div className="flex items-center flex-col gap-3">
            <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center">
              <X className="w-8 h-8 text-gray-400" />
            </div>
            <div className="text-xl font-bold text-gray-700">Registro descartado</div>
            <p className="text-gray-500 text-sm">Folio: {data?.folio ?? "Sin asignar"}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ── Sticky top bar ─────────────────────────────────────────────────── */}
      <div className="sticky top-0 z-20 bg-white border-b border-gray-100 shadow-sm">
        <div className="px-4">
          {/* Row 1: breadcrumb + back button */}
          <div className="flex items-center gap-1 py-2 text-[11px] text-gray-400">
            <span className="hover:text-gray-600 cursor-pointer">Accesos</span>
            <ChevronRight className="w-3 h-3" />
            <span className="hover:text-gray-600 cursor-pointer">Transportistas</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-gray-700 font-semibold">Detalle del pase</span>
            <div className="flex-1" />
            <button
              onClick={() => router.back()}
              className="h-7 px-3 text-[11px] font-medium border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-1.5 text-gray-600 shrink-0">
              <ArrowLeft className="w-3 h-3" />
              Volver al control
            </button>
          </div>

          {/* Row 3: progress */}
          <div className="pb-4 pt-0.5">
            <ProgressBar
              programadoDone={programadoDone}
              arriboDone={arriboDone}
              entradaDone={entradaDone}
              cargaDone={cargaDone}
              salidaDone={salidaDone}
              etapasActivas={etapasActivas}
            />
          </div>
        </div>
      </div>

      {/* ── Error ──────────────────────────────────────────────────────────── */}
      {error && !isLoading && (
        <div className="px-4 py-6 flex items-center justify-center">
          <div className="bg-red-50 border border-red-200 rounded-xl px-6 py-4 text-sm text-red-600">
            No se pudo cargar la información del pase. Intenta de nuevo.
          </div>
        </div>
      )}

      {/* ── Aviso: pase programado, el transportista aún no llega ───────────── */}
      {!isLoading && estatus === "programado" && (
        <div className="px-4 pt-4">
          <div className="flex items-center gap-2.5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              Este pase está <span className="font-semibold">programado</span> — el transportista aún no ha llegado.
              Los datos de vehículo, conductor y carga se capturan al confirmar su arribo en caseta.
            </span>
          </div>
        </div>
      )}

      {/* ── 3-column body ──────────────────────────────────────────────────── */}
      <div className="px-4 py-4 grid grid-cols-[22rem_1fr_22rem] gap-4 items-start">
        {/* ── LEFT SIDEBAR ─────────────────────────────────────────────────── */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          {/* Folio header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            {isLoading ? (
              <Skeleton className="h-4 w-32" />
            ) : (
              <span className="text-sm text-gray-600">
                Folio:{" "}
                <span
                  className={cn(
                    "font-bold",
                    data?.folio
                      ? "text-gray-800"
                      : "text-gray-300 italic font-normal text-xs",
                  )}>
                  {data?.folio ?? "Sin asignar"}
                </span>
              </span>
            )}
            <div className="flex items-center gap-1.5">
              {/* Indicador derivado de la configuración de la ubicación — no es
                  un dato capturado en la visita, solo informativo (ver
                  get_formas_inspeccion / useInspeccionPuntosTransportista).
                  Se oculta mientras carga para no mostrar "CTPAT" de más
                  (default transitorio del hook mientras resuelve). */}
              {inspeccionPuntos && (() => {
                // Norma de las formas que de verdad aplican: si se mezclan (ej. el
                // sello sigue en la default) se nombran todas, "CTPAT + BASC".
                const { normaResumen, normaPorTipo, avisos } = inspeccionPuntos;
                const nombreNorma = (n: string) => n.toUpperCase();
                const normasMezcladas = normaPorTipo
                  ? Array.from(new Set(Object.values(normaPorTipo))).map(nombreNorma).join(" + ")
                  : "CTPAT + BASC";
                const detalle = normaPorTipo
                  ? `Tractor: ${nombreNorma(normaPorTipo.tractor)} · Contenedor caja seca: ${nombreNorma(normaPorTipo.caja_seca)} · Contenedor refrigerado: ${nombreNorma(normaPorTipo.refrigerado)} · Sello: ${nombreNorma(normaPorTipo.sello)}${normaPorTipo.remolque ? ` · Remolque: ${nombreNorma(normaPorTipo.remolque)}` : ""}`
                  : "Norma de inspección de la ubicación de esta visita";
                return (
                  <>
                    <span
                      className={cn(
                        "inline-flex items-center text-[11px] font-bold px-2.5 py-0.5 rounded-full",
                        normaResumen === "basc" && "bg-indigo-100 text-indigo-700",
                        normaResumen === "mixta" && "bg-amber-100 text-amber-700",
                        normaResumen === "oea" && "bg-teal-100 text-teal-700",
                        normaResumen === "ctpat" && "bg-slate-100 text-slate-500",
                      )}
                      title={detalle}>
                      {normaResumen === "mixta" ? normasMezcladas : nombreNorma(normaResumen)}
                    </span>
                    {avisos.length > 0 && (
                      <span title={avisos.join("\n")} className="inline-flex">
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                      </span>
                    )}
                  </>
                );
              })()}
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full",
                  tipo_accion
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-gray-100 text-gray-400",
                )}>
                <LogIn className="w-3 h-3" />
                {tipo_accion ?? "—"}
              </span>
            </div>
          </div>

          {/* Photos + identity */}
          <div className="px-4 pt-4 pb-3 space-y-3">
            {/* Input oculto para subir nueva foto */}
            <input ref={fotoInputRef} type="file" accept="image/*" className="hidden" onChange={handleFotoUpload} />

            <div className="grid grid-cols-1 gap-2">
              {/* Flujo simplificado (2610-1323): ya no se pide la foto del conductor. */}
              {/* Foto licencia */}
              {(() => {
                const url = data?.conductor?.foto_licencia?.file_url
                  ?? data?.documentos_adicionales?.find((d) => d.tipo === tipoRequeridoSlug(IDENTIFICACION_CHOFER_LABEL))?.file_url;
                return (
                  <button type="button" onClick={() => !isLocked && setFotoPicker("foto_licencia")} disabled={isLocked}
                    className="h-24 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 overflow-hidden flex flex-col items-center justify-center gap-1.5 relative group hover:border-blue-300 transition-colors disabled:cursor-not-allowed disabled:opacity-70">
                    {url ? (
                      <>
                        <Image src={url} fill className="object-cover" alt="Licencia" unoptimized />
                        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Pencil className="w-4 h-4 text-white" />
                        </div>
                      </>
                    ) : (
                      <>
                        <FileText className="w-5 h-5 text-gray-300 group-hover:text-blue-400 transition-colors" />
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">IDENTIFICACIÓN</span>
                      </>
                    )}
                    <div className="absolute bottom-1.5 right-1.5 w-5 h-5 rounded-full bg-white shadow flex items-center justify-center">
                      <Pencil className="w-2.5 h-2.5 text-gray-500" />
                    </div>
                  </button>
                );
              })()}
            </div>

            {/* Picker de foto — renderizado via portal para escapar el stacking context */}
            {fotoPicker && typeof document !== "undefined" && createPortal(
              <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={() => setFotoPicker(null)}>
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden" onClick={(e) => e.stopPropagation()}>
                  <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                    <p className="text-sm font-bold text-gray-800">
                      {fotoPicker === "foto_conductor" ? "Foto del conductor" : "Identificación"}
                    </p>
                    <button type="button" onClick={() => setFotoPicker(null)} className="w-7 h-7 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400">
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Opción: subir nueva */}
                  <button type="button" disabled={uploadingFotoConductor}
                    onClick={() => fotoInputRef.current?.click()}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-50">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                      <Camera className="w-4 h-4 text-blue-500" />
                    </div>
                    <div className="text-left">
                      <p className="text-xs font-semibold text-gray-700">Subir nueva imagen</p>
                      <p className="text-[10px] text-gray-400">Selecciona un archivo de tu dispositivo</p>
                    </div>
                    {uploadingFotoConductor && <div className="ml-auto w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />}
                  </button>

                  {/* Opción: seleccionar de documentos existentes */}
                  {(() => {
                    const docs = data?.documentos_adicionales ?? [];
                    if (docs.length === 0) return null;
                    return (
                      <div className="px-4 py-2">
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Del registro</p>
                        <div className="space-y-1.5">
                          {docs.map((doc, docIdx) => (
                            <button key={doc.file_url} type="button"
                              onClick={() => saveFotoConductor(fotoPicker, doc.file_url, doc.file_name ?? "", docIdx)}
                              className="w-full flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-blue-50 transition-colors text-left">
                              <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-gray-100 shrink-0">
                                <Image src={doc.file_url} fill className="object-cover" alt="" unoptimized />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[11px] font-semibold text-gray-700 truncate">
                                  {doc.tipo ? doc.tipo.replace(/_/g, " ") : doc.file_name}
                                </p>
                                <p className="text-[10px] text-gray-400 truncate">{doc.file_name}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="px-4 pb-4 pt-2">
                    <button type="button" onClick={() => setFotoPicker(null)}
                      className="w-full py-2 text-xs font-semibold text-gray-500 hover:text-gray-700 transition-colors">
                      Cancelar
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}
            <div className="text-center">
              {isLoading ? (
                <Skeleton className="h-4 w-40 mx-auto" />
              ) : (
                <p
                  className={cn(
                    "text-sm font-bold",
                    data?.conductor?.nombre
                      ? "text-gray-800"
                      : "text-gray-300 italic font-normal text-xs",
                  )}>
                  {data?.conductor?.nombre ?? "Sin información"}
                </p>
              )}
              <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                <Truck className="w-2.5 h-2.5" />
                Transportista
              </span>
            </div>
          </div>

          {/* Driver fields */}
          <div className="px-4 pb-4 pt-2 space-y-2.5 border-t border-gray-50">
            {isLoading ? (
              <>
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-3/4" />
              </>
            ) : (
              <>
                {choferDirty && <div className="flex justify-end"><SinGuardarBadge /></div>}
                {!isLocked ? (
                  <InputCampo label="Línea" value={choferValue.linea} disabled={savingAll}
                    onChange={(v) => setChoferField("linea", v)} />
                ) : (
                  <Field label="Línea" value={data?.vehiculo?.transportista} />
                )}
                <Field label="Tipo de Operación" value={capitalizeOnlyFirstLetter(data?.tipo_operacion)} />
                {!isLocked ? (
                  <>
                    <InputCampo label="Celular" value={choferValue.celular} disabled={savingAll} mono inputMode="tel"
                      onChange={(v) => setChoferField("celular", v)} />
                    <InputCampo label="No. de Licencia" value={choferValue.no_licencia} disabled={savingAll} mono
                      onChange={(v) => setChoferField("no_licencia", v)} />
                  </>
                ) : (
                  <>
                    <Field label="Celular" value={data?.conductor?.celular} mono />
                    <Field label="No. de Licencia" value={data?.conductor?.no_licencia} mono />
                  </>
                )}
                <Field
                  label={estatus === "programado" ? "Fecha Programada" : "Fecha y Hora de Ingreso"}
                  value={
                    data?.fecha_hora_ingreso ? formatTimestamp(data.fecha_hora_ingreso) : null
                  }
                  icon={Clock}
                />
              </>
            )}
          </div>

          {/* Material / carga */}
          <div className="border-t border-gray-100 px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-gray-700">Material / carga</p>
              {materialDirty && <SinGuardarBadge />}
            </div>
            {isLoading ? (
              <>
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </>
            ) : !isLocked ? (
              // Mismo draft que la tarjeta central de Material: editar aquí o
              // allá es el mismo cambio pendiente.
              <>
                <InputCampo label="Proveedor / Cliente" value={materialValue.proveedor_cliente} disabled={savingAll}
                  onChange={(v) => setMaterialField("proveedor_cliente", v)} />
                <InputCampo label="Factura / Orden de compra" value={materialValue.no_orden_compra} disabled={savingAll} mono
                  onChange={(v) => setMaterialField("no_orden_compra", v)} />
                <InputCampo label="Procedencia" value={materialValue.procedencia} disabled={savingAll}
                  onChange={(v) => setMaterialField("procedencia", v)} />
              </>
            ) : (
              <>
                <Field label="Proveedor / Cliente" value={data?.embarque?.proveedor_cliente} />
                <Field label="Factura / Orden de compra" value={data?.embarque?.no_orden_compra} mono />
                <Field label="Procedencia" value={data?.vehiculo?.procedencia} />
              </>
            )}
          </div>

          {/* Lugar de entrega */}
          <div className="border-t border-gray-100 px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-gray-700">
                Lugar de entrega / recepción
              </p>
              {lugarDirty && <SinGuardarBadge />}
            </div>
            {isLoading ? (
              <>
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </>
            ) : !isLocked ? (
              <>
                <SelectCampo label="Ubicación" value={lugarValue.ubicacion} options={ubicacionesCatalogo}
                  disabled={savingAll} placeholder="Selecciona una ubicación"
                  onChange={(v) => setLugarField("ubicacion", v)} />
                {ubicacionCambiada && (
                  <p className="text-[11px] leading-snug text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    Al guardar, la visita pasa a la ubicación <b>{lugarValue.ubicacion || "sin ubicación"}</b>: aparecerá en el
                    patio de esa caseta y las inspecciones pendientes usarán su configuración.
                  </p>
                )}
                <SelectCampo label="Área" value={lugarValue.area} options={areasCatalogo}
                  disabled={savingAll || !lugarValue.ubicacion} loading={cargandoAreas}
                  placeholder={lugarValue.ubicacion ? "Selecciona un área" : "Selecciona una ubicación primero"}
                  onChange={(v) => setLugarField("area", v)} />
                <SelectCampo label="Andén" value={lugarValue.anden} options={andenesCatalogo}
                  disabled={savingAll} loading={cargandoAndenes} placeholder="Selecciona un andén"
                  onChange={(v) => setLugarField("anden", v)} />
              </>
            ) : (
              <>
                <Field label="Ubicación" value={data?.ubicacion} />
                <Field label="Área" value={data?.area} />
                <div>
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">
                    Andén
                  </p>
                  {data?.embarque?.anden_asignado ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700">
                      {data.embarque.anden_asignado}
                    </span>
                  ) : (
                    <p className="text-xs text-gray-300 italic">Sin información</p>
                  )}
                </div>
              </>
            )}
            <Field
              label="Fecha y Hora de Descarga"
              value={data?.fecha_hora_descarga ? formatTimestamp(data.fecha_hora_descarga) : null}
              icon={Clock}
            />
          </div>
        </div>

        {/* ── CENTER ───────────────────────────────────────────────────────── */}
        <div className="space-y-4">
          {/* Documentos */}
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-100">
              <button
                type="button"
                onClick={() => setDocsExpanded((p) => !p)}
                className="flex items-center gap-3 flex-1 text-left hover:opacity-70 transition-opacity">
                <FileText className="w-4 h-4 text-gray-400 shrink-0" />
                <span className="text-sm font-bold text-gray-800">Documentos</span>
                <svg
                  className={cn("w-4 h-4 text-gray-400 shrink-0 transition-transform", docsExpanded ? "rotate-180" : "")}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-600 shrink-0">
                {data?.documentos_adicionales?.length ?? 0}
              </span>
            </div>
            {docsExpanded && <>
            <div className="p-4 space-y-2">
              {/* Input oculto para reemplazar el archivo de un documento */}
              <input ref={editDocInputRef} type="file" className="hidden" onChange={handleEditDocUpload} />

              {/* Documentos subidos desde el acceso (documentos_adicionales) */}
              {data?.documentos_adicionales?.map((doc, docIdx) => {
                const value = docValue(docIdx) ?? { tipo: doc.tipo ?? "", file_url: doc.file_url, file_name: doc.file_name };
                const saved = savedDoc(docIdx);
                const cambiado = !!docDrafts[docIdx] && !!saved && !mismosCampos(docDrafts[docIdx], saved);
                const subiendo = uploadingDocIdx === docIdx;
                const isImg = /\.(jpe?g|png|gif|webp)$/i.test(value.file_name);
                const tipoLabel = doc.tipo ? doc.tipo.replace(/_/g, " ").toUpperCase() : doc.file_name;

                if (isLocked) {
                  return (
                    <a
                      key={doc.file_url}
                      href={doc.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 border border-gray-100 bg-white hover:bg-gray-50 cursor-pointer transition-colors min-w-0">
                      <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-gray-100 bg-gray-50 shrink-0 flex items-center justify-center">
                        {isImg ? (
                          <Image src={doc.file_url} fill className="object-cover" alt={tipoLabel} unoptimized />
                        ) : (
                          <FileText className="w-5 h-5 text-gray-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-bold text-gray-700 truncate">{tipoLabel}</p>
                        <p className="text-[10px] text-gray-400 truncate mt-0.5">{doc.file_name}</p>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    </a>
                  );
                }

                // Se permiten varios documentos del mismo tipo (ej. dos
                // identificaciones) — el backend ya los guarda como filas
                // independientes, así que el select ofrece todos los tipos
                // sin excluir los ya usados por otro documento. Si el tipo
                // guardado no está en la lista, se agrega para no mostrarlo
                // como "Sin asignar".
                const tipoOptions = [
                  ...TIPOS_DOCUMENTO_SUBIDA.map((t) => t.label),
                  ...(esRecoleccion ? [FOTO_CAJA_VACIA_LABEL] : []),
                ];
                const tipoFueraDeLista = value.tipo && !tipoOptions.some((n) => tipoRequeridoSlug(n) === value.tipo);
                return (
                  <div key={doc.file_url}
                    className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 border transition-colors",
                      cambiado ? "border-amber-300 bg-amber-50/40" : "border-gray-100 bg-white")}>
                    <a
                      href={value.file_url || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Ver documento"
                      className="relative w-12 h-12 rounded-lg overflow-hidden border border-gray-100 bg-gray-50 shrink-0 flex items-center justify-center hover:opacity-80 transition-opacity">
                      {isImg && value.file_url ? (
                        <Image src={value.file_url} fill className="object-cover" alt={tipoLabel} unoptimized />
                      ) : (
                        <FileText className="w-5 h-5 text-gray-300" />
                      )}
                    </a>
                    <div className="flex-1 min-w-0 space-y-1">
                      <select
                        value={value.tipo}
                        disabled={savingAll}
                        aria-label={`Tipo de documento de ${value.file_name}`}
                        onChange={(e) => setDocField(docIdx, { tipo: e.target.value })}
                        className="w-full h-8 rounded-lg border border-gray-200 px-2.5 text-[11px] font-semibold text-gray-700 bg-white focus:outline-none focus:border-blue-400 disabled:opacity-60">
                        <option value="">Sin asignar</option>
                        {tipoFueraDeLista && <option value={value.tipo}>{labelDeTipoRequerido(value.tipo)}</option>}
                        {tipoOptions.map((nombre) => (
                          <option key={nombre} value={tipoRequeridoSlug(nombre)}>{nombre}</option>
                        ))}
                      </select>
                      <p className="text-[10px] text-gray-400 truncate">{value.file_name || "Sin archivo"}</p>
                    </div>
                    <button type="button" disabled={subiendo || savingAll}
                      onClick={() => startReplaceDoc(docIdx)}
                      title="Reemplazar archivo"
                      aria-label={`Reemplazar archivo de ${value.file_name}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-300 hover:text-blue-400 hover:bg-blue-50 transition-colors shrink-0 disabled:opacity-50">
                      {subiendo
                        ? <div className="w-3.5 h-3.5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                        : <Camera className="w-3.5 h-3.5" />}
                    </button>
                    <button type="button" onClick={() => setDocAEliminar({ index: docIdx, nombre: value.file_name })}
                      disabled={savingRegistroCompartido || subiendo}
                      title={savingRegistroCompartido ? "Espera a que termine el guardado en curso" : "Eliminar documento"}
                      aria-label={`Eliminar ${value.file_name}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-300 hover:text-red-400 hover:bg-red-50 transition-colors shrink-0 disabled:opacity-50">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}

              {!capturandoDocs && !data?.documentos_adicionales?.length && (
                <div className="flex flex-col items-center justify-center py-8 text-gray-300">
                  <FileText className="w-8 h-8 mb-2" />
                  <p className="text-xs">Aún no hay documentos subidos</p>
                </div>
              )}
              {/* Misma captura que Nuevo acceso: se elige la categoría
                  (conductor / vehículo / carga) antes de tomar la foto, y las
                  miniaturas quedan arriba de "Analizar con IA". */}
              {capturandoDocs ? (
                <CapturaFotosDocumentos
                  fotos={stagedDocs}
                  onCapturar={stageDocumento}
                  onQuitar={removeStagedDoc}
                  onCambiarTipo={cambiarTipoStaged}
                />
              ) : (
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => setCapturandoDocs(true)}
                  className="w-full h-9 mt-1 rounded-xl border border-dashed border-gray-300 hover:border-blue-300 hover:bg-blue-50/40 text-gray-400 hover:text-blue-600 text-xs font-medium transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed">
                  <Camera className="w-3.5 h-3.5" />
                  Tomar foto a otro documento
                </button>
              )}
              {(() => {
                const hasAnalyzable = capturandoDocs
                  ? stagedDocs.some((d) => d.file_url)
                  : (data?.documentos_adicionales?.some((d) => d.file_url) ?? false);
                const analyzeDisabled = analyzingDocs || savingRegistroCompartido || !hasAnalyzable || isLocked || (capturandoDocs && stagingUpload);
                return (
                  <button
                    type="button"
                    disabled={analyzeDisabled}
                    onClick={handleAnalizarDocumentos}
                    className={cn(
                      "w-full h-9 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 border-2",
                      analyzeDisabled
                        ? "border-gray-200 bg-white text-gray-300 cursor-not-allowed"
                        : "border-violet-300 bg-violet-50 text-violet-600 hover:bg-violet-100 hover:border-violet-400",
                    )}>
                    {analyzingDocs ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-violet-400 border-t-transparent rounded-full animate-spin" />
                        Analizando documentos...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Analizar con IA
                      </>
                    )}
                  </button>
                );
              })()}
              {!isLocked && capturandoDocs && (() => {
                const listos = stagedDocs.filter((d) => d.file_url && !d.uploading);
                const guardarDisabled = savingRegistroCompartido || listos.length === 0;
                return (
                  <>
                    <button
                      type="button"
                      disabled={guardarDisabled}
                      title={!savingStagedDocs && savingRegistroCompartido ? "Espera a que termine el otro guardado en curso" : undefined}
                      onClick={guardarDocumentosPendientes}
                      className={cn(
                        "w-full h-9 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5",
                        guardarDisabled
                          ? "bg-gray-100 text-gray-300 cursor-not-allowed"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white",
                      )}>
                      {savingStagedDocs ? (
                        <>
                          <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Guardando...
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          Guardar documentos{listos.length > 0 ? ` (${listos.length})` : ""}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={savingStagedDocs}
                      onClick={cancelarCapturaDocs}
                      className="w-full h-8 text-xs font-medium text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50">
                      Cancelar
                    </button>
                  </>
                );
              })()}
            </div>
            </>}
          </div>

          {/* Vehículo & Remolques */}
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-100">
              <Truck className="w-4 h-4 text-gray-400" />
              <span className="text-sm font-bold text-gray-800">
                Vehículo &amp; Remolques
              </span>
              <span className="text-[11px] font-bold bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full">
                {unidades.length}
              </span>
              {unidadesDirty && <span className="ml-auto"><SinGuardarBadge /></span>}
            </div>
            <div className="p-4 space-y-5">
              {/* Datos del vehículo */}
              <div className={cn("rounded-xl overflow-hidden border", vehicleDirty ? "border-amber-300" : "border-indigo-100")}>
                <div className="flex items-center justify-between px-4 py-2.5 bg-indigo-50">
                  <button
                    type="button"
                    onClick={() => setVehicleExpanded((v) => !v)}
                    className="flex items-center gap-2 flex-1 text-left">
                    <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-widest">
                      Datos del Vehículo
                    </span>
                    {vehicleExpanded
                      ? <ChevronUp className="w-3.5 h-3.5 text-indigo-400" />
                      : <ChevronDown className="w-3.5 h-3.5 text-indigo-400" />}
                  </button>
                  {vehicleDirty && <SinGuardarBadge />}
                </div>

                {vehicleExpanded && (
                  <div className="bg-white">
                    {isLoading ? (
                      <div className="px-4 py-3 grid grid-cols-3 gap-4">
                        <Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" />
                        <Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" />
                      </div>
                    ) : !isLocked ? (
                      <div className="px-4 py-3 grid grid-cols-3 gap-3">
                        {(
                          [
                            { key: "tipo_vehiculo", label: "Tipo de Vehículo" },
                            { key: "placa",         label: "Placa de tracto",   mono: true },
                            { key: "no_economico",  label: "No. de tracto",     mono: true },
                            { key: "marca",         label: "Marca" },
                            { key: "modelo",        label: "Modelo / Año" },
                            { key: "color",         label: "Color" },
                          ] as { key: keyof VehicleDraft; label: string; mono?: boolean }[]
                        ).map(({ key, label, mono }) => (
                          <div key={key} className={cn(key === "tipo_vehiculo" && "col-span-3")}>
                            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">{label}</p>
                            {key === "tipo_vehiculo" ? (
                              <SelectorTipoVehiculo
                                value={vehicleValue.tipo_vehiculo}
                                onChange={(t) => setVehicleField("tipo_vehiculo", t)}
                              />
                            ) : key === "color" ? (
                              <SelectorColorVehiculo
                                value={vehicleValue.color}
                                onChange={(c) => setVehicleField("color", c)}
                              />
                            ) : (
                              <input
                                className={cn("w-full h-8 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:opacity-60", mono && "font-mono uppercase")}
                                value={vehicleValue[key]}
                                disabled={savingAll}
                                aria-label={label}
                                onChange={(e) => setVehicleField(key, e.target.value)}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="px-4 py-3 grid grid-cols-3 gap-4">
                        <Field label="Tipo de Vehículo" value={data?.vehiculo?.tipo_vehiculo} />
                        <Field label="Placa de tracto" value={data?.vehiculo?.placa} mono />
                        <Field label="No. de tracto" value={data?.vehiculo?.no_economico} mono />
                        <Field label="Marca" value={data?.vehiculo?.marca} />
                        <Field label="Modelo / Año" value={data?.vehiculo?.modelo} />
                        <Field label="Color" value={data?.vehiculo?.color} />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Unidades */}
              {isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : (
                <div className="space-y-3">
                  {unidades.map((u, idx) => {
                    const isUnitExpanded = expandedUnits.has(u.id);
                    return (
                    <div key={u.id} className="rounded-xl border border-gray-100 overflow-hidden">
                      {/* card header */}
                      <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 border-b border-gray-100">
                        <button
                          type="button"
                          onClick={() => toggleUnit(u.id)}
                          className="flex items-center gap-2 flex-1 text-left">
                          <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">{idx + 1}</span>
                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                            {labelDeUnidad(u)}
                          </span>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <button type="button" disabled={savingAll || isLocked || analyzingDocs}
                            title={analyzingDocs ? "Espera a que termine el análisis con IA" : undefined}
                            onClick={() => setEditingUnit(u)}
                            className="w-6 h-6 rounded-md hover:bg-gray-200 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                            <Pencil className="w-3 h-3" />
                          </button>
                          {!isLocked && (
                            <button type="button" disabled={savingAll || analyzingDocs}
                              title={analyzingDocs ? "Espera a que termine el análisis con IA" : undefined}
                              onClick={() => {
                                stageUnidades(unidades.filter((x) => x.id !== u.id), deletionsFromUnit(u));
                              }}
                              className="w-6 h-6 rounded-md hover:bg-red-50 flex items-center justify-center text-gray-300 hover:text-red-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                          <button type="button" onClick={() => toggleUnit(u.id)} className="text-gray-400 hover:text-gray-600 transition-colors">
                            {isUnitExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      {/* card body */}
                      {isUnitExpanded && <div className="p-4 space-y-3 bg-white divide-y divide-gray-50">
                        {u.config === "solo_vehiculo" ? (
                        /* Vehículo — sin campos propios de unidad, solo material de carga */
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <Truck className="w-3 h-3 text-emerald-500" />
                            <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Vehículo</span>
                          </div>
                          {u.vehiculo.materiales.some((m) => m.producto) ? (
                            <div>
                              <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Material</p>
                              <div className="flex flex-wrap gap-1">
                                {u.vehiculo.materiales.filter((m) => m.producto).map((m) => (
                                  <span key={m.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-50 text-green-700 border border-green-100">
                                    <CheckCircle2 className="w-2.5 h-2.5" />{m.producto}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ) : <p className="text-xs text-gray-300 italic">Sin material capturado</p>}
                        </div>
                        ) : (<>
                        {/* Remolque */}
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <Truck className="w-3 h-3 text-blue-500" />
                            <span className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Remolque</span>
                          </div>
                          <div className="grid grid-cols-4 gap-3">
                            <Field label="Tipo" value={u.remolque.tipo || null} />
                            <Field label="No. de caja" value={u.remolque.noCaja || null} mono />
                            <Field label="Placas" value={u.remolque.placas || null} mono />
                            <div>
                              <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Color</p>
                              {u.remolque.color ? (
                                <div className="flex items-center gap-1.5">
                                  <div className="w-3.5 h-3.5 rounded-full border border-gray-200" style={{ background: resolveColorSwatch(u.remolque.color)?.hex ?? "transparent" }} />
                                  <span className="text-xs text-gray-600">{resolveColorSwatch(u.remolque.color)?.label}</span>
                                </div>
                              ) : <p className="text-xs text-gray-300 italic">Sin información</p>}
                            </div>
                          </div>
                          {u.remolque.materiales.some((m) => m.producto) && (
                            <div>
                              <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Material</p>
                              <div className="flex flex-wrap gap-1">
                                {u.remolque.materiales.filter((m) => m.producto).map((m) => (
                                  <span key={m.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-50 text-green-700 border border-green-100">
                                    <CheckCircle2 className="w-2.5 h-2.5" />{m.producto}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          {u.remolque.comentarios && (
                            <div>
                              <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Comentarios</p>
                              <p className="text-xs text-gray-600">{u.remolque.comentarios}</p>
                            </div>
                          )}
                        </div>
                        {/* Contenedor (solo si config === remolque_contenedor) */}
                        {u.config === "remolque_contenedor" && (
                          <div className="pt-3 space-y-2">
                            <div className="flex items-center gap-1.5">
                              <Package className="w-3 h-3 text-violet-500" />
                              <span className="text-[10px] font-bold text-violet-600 uppercase tracking-widest">Contenedor</span>
                            </div>
                            <div className="grid grid-cols-4 gap-3">
                              <Field label="Tipo contenedor" value={u.contenedor.tipo || null} />
                              <Field label="No. Contenedor" value={u.contenedor.noContenedor || null} mono />
                              <Field label="No. de Caja" value={u.contenedor.noCaja || null} mono />
                              <div>
                                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Color</p>
                                {u.contenedor.color ? (
                                  <div className="flex items-center gap-1.5">
                                    <div className="w-3.5 h-3.5 rounded-full border border-gray-200" style={{ background: resolveColorSwatch(u.contenedor.color)?.hex ?? "transparent" }} />
                                    <span className="text-xs text-gray-600">{resolveColorSwatch(u.contenedor.color)?.label}</span>
                                  </div>
                                ) : <p className="text-xs text-gray-300 italic">Sin información</p>}
                              </div>
                            </div>
                            {u.contenedor.materiales.some((m) => m.producto) && (
                              <div>
                                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">Material</p>
                                <div className="flex flex-wrap gap-1">
                                  {u.contenedor.materiales.filter((m) => m.producto).map((m) => (
                                    <span key={m.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-50 text-green-700 border border-green-100">
                                      <CheckCircle2 className="w-2.5 h-2.5" />{m.producto}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                            {u.contenedor.comentarios && (
                              <div>
                                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Comentarios</p>
                                <p className="text-xs text-gray-600">{u.contenedor.comentarios}</p>
                              </div>
                            )}
                          </div>
                        )}
                        </>)}
                      </div>}
                    </div>
                    );
                  })}
                  <button type="button" disabled={savingAll || isLocked || analyzingDocs}
                    title={analyzingDocs ? "Espera a que termine el análisis con IA" : undefined}
                    onClick={() => { setAgregarUnidadDefaultConfig(undefined); setShowAgregarUnidad(true); }}
                    className="w-full border-2 border-dashed border-blue-200 rounded-xl py-3.5 text-sm font-semibold text-blue-500 hover:border-blue-400 hover:bg-blue-50 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                    <Plus className="w-4 h-4" /> Agregar unidad
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Material Carga / Descarga */}
          <div className={cn("bg-white rounded-xl border shadow-sm overflow-hidden", materialDirty ? "border-amber-300" : "border-gray-100")}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-gray-400" />
                <span className="text-sm font-bold text-gray-800">Material Carga / Descarga</span>
              </div>
              <div className="flex items-center gap-2">
                {materialDirty && <SinGuardarBadge />}
                {data?.tipo_operacion && (
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-600 uppercase tracking-wide">
                    {data.tipo_operacion} de material
                  </span>
                )}
              </div>
            </div>
            <div className="p-4 space-y-3">
              {!isLocked ? (
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      { key: "proveedor_cliente", label: "Proveedor / Cliente" },
                      { key: "no_orden_compra",   label: "Factura / Orden de compra", mono: true },
                      { key: "procedencia",       label: "Procedencia" },
                    ] as { key: keyof MaterialDraft; label: string; mono?: boolean }[]
                  ).map(({ key, label, mono }) => (
                    <div key={key}>
                      <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1">{label}</p>
                      <input
                        className={cn("w-full h-8 rounded-lg border border-gray-200 px-2.5 text-xs focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:opacity-60", mono && "font-mono")}
                        value={materialValue[key]}
                        disabled={savingAll}
                        aria-label={label}
                        onChange={(e) => setMaterialField(key, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  <Field label="Proveedor / Cliente" value={data?.embarque?.proveedor_cliente} />
                  <Field label="Factura / Orden de compra" value={data?.embarque?.no_orden_compra} mono />
                  <Field label="Procedencia" value={data?.vehiculo?.procedencia} />
                </div>
              )}
              {(() => {
                const hayMaterialCapturado = unidades.some((u) => materialesDeUnidad(u).some((m) => m.producto));
                return hayMaterialCapturado && (
                <div className="space-y-2 pt-1 border-t border-gray-50">
                  <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Material por unidad</p>
                  {unidades.map((u, idx) => {
                    const mats = materialesDeUnidad(u);
                    const ref = refDeUnidad(u);
                    const withProduct = mats.filter((m) => m.producto);
                    if (!withProduct.length) return null;
                    return (
                      <div key={u.id} className="flex flex-wrap items-center gap-1.5">
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-violet-600 bg-violet-50 border border-violet-100 rounded-full px-2 py-0.5 shrink-0">
                          <Package className="w-2.5 h-2.5" />
                          Unidad {idx + 1}{ref ? ` · ${ref}` : ""}
                        </span>
                        {withProduct.map((m) => (
                          <span key={m.id} className="flex items-center gap-1 text-[11px] font-medium text-green-700 bg-green-50 border border-green-100 rounded-full px-2 py-0.5">
                            <CheckCircle2 className="w-2.5 h-2.5" /> {m.producto}
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
                );
              })()}
              {(() => {
                const hayMaterialCapturado = unidades.some((u) => materialesDeUnidad(u).some((m) => m.producto));
                const abrirAgregarMaterial = () => {
                  if (unidades.length === 0) {
                    // Sin unidades todavía: abre "Agregar unidad" directo en la
                    // pestaña de vehículo, que captura material sin pedir datos
                    // de remolque/contenedor — se ve como agregar material.
                    setAgregarUnidadDefaultConfig("solo_vehiculo");
                    setShowAgregarUnidad(true);
                  } else if (unidades.length === 1) {
                    setEditingUnit(unidades[0]);
                  } else {
                    setPickingUnidadMaterial((v) => !v);
                  }
                };
                return !hayMaterialCapturado && (
                <div className="pt-1 border-t border-gray-50 relative">
                  <button
                    type="button"
                    disabled={savingAll || isLocked || analyzingDocs}
                    onClick={abrirAgregarMaterial}
                    className="w-full h-8 rounded-lg border border-dashed border-blue-200 text-xs font-semibold text-blue-500 hover:border-blue-400 hover:bg-blue-50 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed">
                    <Plus className="w-3.5 h-3.5" /> Agregar material
                  </button>
                  {pickingUnidadMaterial && unidades.length > 1 && (
                    <div className="absolute z-10 mt-1 w-full bg-white border border-gray-100 rounded-lg shadow-lg overflow-hidden">
                      <p className="px-3 pt-2 pb-1 text-[9px] font-bold text-gray-400 uppercase tracking-widest">¿A qué unidad?</p>
                      {unidades.map((u, idx) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => { setEditingUnit(u); setPickingUnidadMaterial(false); }}
                          className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-blue-50 flex items-center gap-1.5">
                          <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center shrink-0">{idx + 1}</span>
                          Unidad {idx + 1}{refDeUnidad(u) ? ` · ${refDeUnidad(u)}` : ""}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* ── RIGHT SIDEBAR ────────────────────────────────────────────────── */}
        <div className="space-y-3">
          {/* Terminado: el cierre ya quedó guardado con "Cerrar proceso · Dar salida". */}
          {estatus === "terminado" && (
            <div className="rounded-xl overflow-hidden shadow-md bg-emerald-50 border border-emerald-100">
              <div className="px-4 py-3 flex items-center gap-2 border-b border-emerald-100">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span className="text-sm font-bold text-emerald-800">Proceso cerrado</span>
              </div>
              <div className="p-4">
                <Field
                  label="Fecha y Hora de Salida"
                  value={data?.fecha_hora_terminado ? formatTimestamp(data.fecha_hora_terminado) : null}
                  icon={Clock}
                />
              </div>
            </div>
          )}

          {/* Aviso por correo — visible una vez que el proceso está terminado */}
          {estatus === "terminado" && <AvisoCorreoCard recordId={id} />}

          {/* Terminar proceso — visible cuando inspección de salida está completa */}
          {estatus === "inspeccion_salida" && (() => {
            const inspecsSalida = (data?.inspecciones ?? []).filter(esSeccionSalida);
            const selloSalidaCompleto = sinInspecciones || !pideSelloSalida || (inspecciones.selloSalida.total > 0 && inspecciones.selloSalida.completados >= inspecciones.selloSalida.total);
            // Pickup sin remolque: ya no se exige lo que falta de la inspección.
            if ((!sinInspecciones && (cargandoPuntos || inspecsSalida.length < totalSecciones)) || !selloSalidaCompleto) return null;
            return (
              <div className="rounded-xl overflow-hidden shadow-md" style={{ background: "linear-gradient(135deg, #16a34a 0%, #15803d 100%)" }}>
                <div className="px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-white" />
                    <span className="text-sm font-bold text-white" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}>Listo para salir</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white uppercase tracking-wide">Inspección completa</span>
                </div>
                <div className="px-4 pb-4 space-y-3">
                  <p className="text-xs text-white/90 leading-relaxed" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}>
                    Todas las inspecciones han sido completadas. Confirma la salida del transporte para cerrar el proceso.
                  </p>
                  <button
                    type="button"
                    disabled={savingEstatus}
                    onClick={() => cambiarEstatus(siguienteEstatus(estatus))}
                    className="w-full h-11 rounded-xl text-xs font-semibold bg-white hover:bg-green-50 text-green-700 transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 disabled:cursor-not-allowed">
                    {savingEstatus
                      ? <span className="w-3.5 h-3.5 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
                      : <ArrowRight className="w-3.5 h-3.5" style={{ animation: "slide-right 0.7s ease-in-out infinite alternate" }} />}
                    Cerrar proceso · Dar salida
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Pasar a Carga / Descarga — visible solo cuando ambas inspecciones están completas */}
          {estatus === "inspeccion_entrada" && (() => {
            const inspecsDone = (data?.inspecciones ?? []).filter(esSeccionEntrada);
            // Pickup sin remolque (el tipo cambió a mitad del flujo): no se exige
            // terminar la inspección ni el sello para avanzar.
            const entradaCompleta = sinInspecciones || (!cargandoPuntos && inspecsDone.length >= totalSecciones);
            // Solo Recolección: el sello no se pide en entrada (ver cardSello), así
            // que no debe bloquear el avance a la siguiente etapa. Tampoco se exige
            // sin remolques registrados — no hay nada que sellar todavía.
            const selloCompleto = sinInspecciones || esRecoleccion || inspecciones.sello.completados >= inspecciones.sello.total;
            if (!entradaCompleta || !selloCompleto) return null;
            const requiereInspeccionMateriales = etapasActivas.includes("inspeccion_materiales");
            const materialesRegistrados = !requiereInspeccionMateriales || (data?.materiales ?? []).some((m) => m.producto && m.producto.trim() !== "");
            const cargaDescargaActiva = etapasActivas.includes("carga_/_descarga");
            return (
              <div className="space-y-1.5">
                <button
                  type="button"
                  disabled={savingEstatus || !materialesRegistrados}
                  onClick={() => cargaDescargaActiva ? setShowAndenModal(true) : cambiarEstatus(siguienteEstatus(estatus))}
                  className="relative w-full h-11 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center justify-center gap-2 shadow-md overflow-hidden disabled:opacity-60 disabled:cursor-not-allowed">
                  {savingEstatus
                    ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    : <ArrowRight className="w-3.5 h-3.5" style={{ animation: materialesRegistrados ? "slide-right 0.7s ease-in-out infinite alternate" : undefined }} />}
                  {cargaDescargaActiva ? "Pasar a etapa · Carga / Descarga" : "Pasar a etapa · Inspección de salida"}
                </button>
                {!materialesRegistrados && (
                  <p className="text-[10px] text-red-500 leading-relaxed px-1">
                    No hay materiales registrados. Agrega al menos un material antes de continuar.
                  </p>
                )}
              </div>
            );
          })()}

          {/* Pickup sin remolque en arribo: no hay inspección de entrada, se pasa
              directo a Carga / Descarga (con andén) o a la siguiente etapa activa. */}
          {estatus === "arribo" && sinInspecciones && (() => {
            const requiereInspeccionMateriales = etapasActivas.includes("inspeccion_materiales");
            const materialesRegistrados = !requiereInspeccionMateriales || (data?.materiales ?? []).some((m) => m.producto && m.producto.trim() !== "");
            const cargaDescargaActiva = etapasActivas.includes("carga_/_descarga");
            return (
              <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
                  <ClipboardCheck className="w-4 h-4 text-gray-400" />
                  <span className="text-sm font-bold text-gray-800">Pickup sin remolque</span>
                </div>
                <div className="p-4 space-y-3">
                  <p className="text-xs text-gray-500 leading-relaxed">
                    {cargaDescargaActiva
                      ? "Este vehículo no requiere inspección de entrada ni de salida. Pasa directo a carga / descarga."
                      : "Este vehículo no requiere inspección de entrada ni de salida."}
                  </p>
                  <button
                    type="button"
                    disabled={savingEstatus || !materialesRegistrados}
                    onClick={() => cargaDescargaActiva ? setShowAndenModal(true) : cambiarEstatus(siguienteEstatus(estatus))}
                    className="relative w-full h-11 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center justify-center gap-2 shadow-md overflow-hidden disabled:opacity-60 disabled:cursor-not-allowed">
                    {savingEstatus
                      ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      : <ArrowRight className="w-3.5 h-3.5" style={{ animation: materialesRegistrados ? "slide-right 0.7s ease-in-out infinite alternate" : undefined }} />}
                    {cargaDescargaActiva ? "Pasar a Carga / Descarga" : "Cerrar proceso · Dar salida"}
                  </button>
                  {!materialesRegistrados && (
                    <p className="text-[10px] text-red-500 leading-relaxed px-1">
                      No hay materiales registrados. Agrega al menos un material antes de continuar.
                    </p>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Carga / Descarga en curso */}
          {estatus === "carga_/_descarga" && (() => {
            // 'inspeccion_materiales' desactivado = carga/descarga es solo un estatus
            // informativo (esperar a que el transporte termine), sin exigir inspección
            // de cantidad física de materiales para poder avanzar.
            const requiereInspeccionMateriales = etapasActivas.includes("inspeccion_materiales");
            const mats = data?.materiales ?? [];
            const inspeccionCargaDone = !requiereInspeccionMateriales || inspeccionMaterialesNoAplica || (mats.length > 0 && mats.every((m) => m.cantidad_fisica && m.cantidad_fisica.trim() !== ""));
            const finalizarDisabled = savingEstatus || !inspeccionCargaDone;
            // Sin inspección de salida (cuenta sin esa etapa o Pickup sin remolque)
            // el siguiente paso es Terminado.
            const vaATerminado = siguienteEstatus(estatus) === "terminado";
            return (
              <div className="rounded-xl overflow-hidden shadow-md" style={{ background: "linear-gradient(135deg, #f97316 0%, #ea580c 100%)" }}>
                <div className="px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
                    <span className="text-sm font-bold text-white" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}>Carga / Descarga</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white uppercase tracking-wide">En curso</span>
                </div>
                <div className="px-4 pb-4 space-y-3">
                  <p className="text-xs text-white/90 leading-relaxed" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}>
                    La unidad se encuentra en proceso de carga o descarga. {vaATerminado ? "Una vez finalizada, da salida al transporte." : "Una vez finalizada, realiza la inspección de salida."}
                  </p>
                  {!inspeccionCargaDone && (
                    <p className="text-[10px] text-white/70 leading-relaxed">
                      Completa la inspección de la carga antes de continuar.
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={finalizarDisabled}
                    onClick={() => cambiarEstatus(siguienteEstatus(estatus))}
                    className="w-full h-10 rounded-xl text-xs font-semibold bg-white hover:bg-amber-50 text-amber-700 transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed">
                    {savingEstatus
                      ? <span className="w-3.5 h-3.5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                      : <ArrowRight className="w-3.5 h-3.5" style={{ animation: inspeccionCargaDone ? "slide-right 0.7s ease-in-out infinite alternate" : undefined }} />}
                    {vaATerminado ? "Cerrar proceso · Dar salida" : "Finalizar · Pasar a Inspección de salida"}
                  </button>
                </div>
              </div>
            );
          })()}

          {(() => {
            const cardRegistrarLlegada = estatus === "programado" ? (
              <div key="registrar-llegada" className="bg-amber-50/60 rounded-xl border border-amber-200 shadow-sm overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-amber-100">
                  <LogIn className="w-4 h-4 text-amber-500" />
                  <span className="text-sm font-bold text-amber-800">Llegada del transportista</span>
                </div>
                <div className="p-4 space-y-3">
                  <p className="text-xs text-amber-700/80 leading-relaxed">
                    Cuando el transportista llegue a la caseta, registra su llegada para capturar los datos de vehículo, conductor y carga.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowRegistrarLlegada(true)}
                    className="w-full h-9 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Registrar llegada
                  </button>
                </div>
              </div>
            ) : null;

            const cardEntrada = (() => {
              const inspecsDone = (data?.inspecciones ?? []).filter(esSeccionEntrada);
              const seccionesDone = inspecsDone.length;
              const hayAlguna = seccionesDone > 0;
              const todasDone = seccionesDone >= totalSecciones;
              // Pickup sin remolque: no se pide; solo se muestra lo ya capturado.
              if (sinInspecciones && !hayAlguna) return null;
              return (
                <div key="entrada" className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-gray-400" />
                      <span className="text-sm font-bold text-gray-800">Inspección de entrada</span>
                    </div>
                    <span className={cn(
                      "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider",
                      todasDone ? "bg-green-100 text-green-700" : hayAlguna ? "bg-orange-100 text-orange-700" : "bg-blue-100 text-blue-700"
                    )}>
                      {todasDone ? "Completada" : hayAlguna ? "En progreso" : "Pendiente"}
                    </span>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-gray-800">{seccionesDone}</span>
                      <span className="text-sm text-gray-400">de {totalSecciones} secciones</span>
                    </div>
                    {hayAlguna && (
                      <div className="space-y-1">
                        {ordenarPorUnidad(inspecsDone).map((ins, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                            <span className="text-xs text-gray-600 capitalize flex-1">
                              {tipoLabelCorto(ins.tipo)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {todasDone ? (
                      <button
                        onClick={() => setViewingInspeccion(
                          ordenarPorUnidad(inspecsDone.filter((ins) => ins.url)).map((ins) => ({ url: ins.url as string, tipo: ins.tipo }))
                        )}
                        className="w-full h-9 rounded-xl text-xs font-semibold bg-white border border-teal-200 text-teal-700 hover:bg-teal-50 transition-colors flex items-center justify-center gap-2"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Ver inspección
                      </button>
                    ) : !isLocked && (
                      <button
                        onClick={() => setShowInspeccion(true)}
                        className="w-full h-9 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center justify-center gap-2"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        {hayAlguna ? "Continuar inspección" : "Realizar inspección"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })();

            const cardSello = (() => {
              // Solo Recolección: la unidad llega vacía, sin sello que inspeccionar
              // todavía — el sello se coloca hasta la salida (ver cardSelloSalida).
              if (esRecoleccion) return null;
              // Pickup sin remolque: no hay caja que sellar.
              if (sinInspecciones && inspecciones.sello.completados === 0) return null;
              const selloTodasDone = inspecciones.sello.total > 0 && inspecciones.sello.completados >= inspecciones.sello.total;
              const sinUnidades = unidadesConSello.length === 0;
              return (
                <div key="sello" className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-teal-500" />
                      <span className="text-sm font-bold text-gray-800">Inspección de sello</span>
                    </div>
                    <span className={cn(
                      "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider",
                      selloTodasDone ? "bg-green-100 text-green-700" : "bg-teal-100 text-teal-700",
                    )}>
                      {selloTodasDone ? "Completa" : "Pendiente"}
                    </span>
                  </div>
                  <div className="p-4 space-y-3">
                    <p className="text-[11px] text-gray-400">ISO 17712 · Método VVTT</p>
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-gray-800">{inspecciones.sello.completados}</span>
                      <span className="text-sm text-gray-400">de {inspecciones.sello.total}</span>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-gray-700 mb-0.5">
                        {sinUnidades ? "Agrega un remolque para poder inspeccionar el sello" : selloTodasDone ? "Inspección de sello completa" : "Inspección de sello pendiente"}
                      </p>
                      <p className="text-xs text-gray-500 leading-relaxed">Método VVTT (View · Verify · Tug · Twist) sobre el sello clase H.</p>
                    </div>
                    <button
                      type="button"
                      disabled={sinUnidades || (!selloTodasDone && isLocked)}
                      onClick={() => {
                        if (selloTodasDone) {
                          const sellosDone = (data?.inspecciones ?? []).filter((i) => i.tipo.startsWith("sello_"));
                          if (sellosDone.length === 1 && sellosDone[0].url) {
                            setViewingInspeccion([{ url: sellosDone[0].url, tipo: sellosDone[0].tipo }]);
                          } else {
                            setShowInspeccionSello(true);
                          }
                        } else {
                          setShowInspeccionSello(true);
                        }
                      }}
                      className={cn(
                        "w-full h-9 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed",
                        selloTodasDone ? "bg-white border border-teal-200 text-teal-700 hover:bg-teal-50" : "bg-teal-900 hover:bg-teal-800 text-white",
                      )}>
                      <Shield className="w-3.5 h-3.5" />
                      {selloTodasDone ? "Ver inspección de sello" : "Realizar inspección de sello"}
                    </button>
                  </div>
                </div>
              );
            })();

            const cardMateriales = etapasActivas.includes("carga_/_descarga") && etapasActivas.includes("inspeccion_materiales") && estatusIdx >= ORDEN_ESTATUS.indexOf("carga_/_descarga") ? (() => {
              const mats = data?.materiales ?? [];
              const totalMats = mats.length;
              const matsConFisica = mats.filter((m) => m.cantidad_fisica && m.cantidad_fisica.trim() !== "").length;
              const todasDone = totalMats > 0 && matsConFisica >= totalMats;
              const hayAlguna = matsConFisica > 0;
              // Si cada material ya tiene su desglose de empaque guardado, no
              // hace falta volver a pedirlo — se va directo a la inspección.
              const desgloseListo = totalMats > 0 && mats.every((m) => m.desglose.length > 0);
              // Con 'desglose_materiales' desactivado en la configuración de la
              // cuenta, el desglose de empaque no se pide: directo a la inspección.
              const requiereDesglose = etapasActivas.includes("desglose_materiales");
              return (
                <div key="materiales" className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
                      </svg>
                      <span className="text-sm font-bold text-gray-800">Inspección de materiales</span>
                    </div>
                    <span className={cn(
                      "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider",
                      todasDone ? "bg-green-100 text-green-700"
                        : inspeccionMaterialesNoAplica ? "bg-gray-100 text-gray-600"
                        : hayAlguna ? "bg-orange-100 text-orange-700" : "bg-amber-100 text-amber-700"
                    )}>
                      {todasDone ? "Completada" : inspeccionMaterialesNoAplica ? "No aplica" : hayAlguna ? "En progreso" : "Pendiente"}
                    </span>
                  </div>
                  <div className="p-4 space-y-3">
                    {totalMats > 0 ? (
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-extrabold text-gray-800">{matsConFisica}</span>
                        <span className="text-sm text-gray-400">de {totalMats} materiales</span>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-400">Sin materiales registrados</p>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        // Una vez completada, siempre se puede volver a editar sin
                        // que un desglose faltante (ej. registros viejos, previos a
                        // esa feature) bloquee la reapertura.
                        todasDone || desgloseListo || inspeccionMaterialesNoAplica || !requiereDesglose
                          ? setShowInspeccionCarga("edit")
                          : setShowDesgloseMateriales(true)
                      }
                      className={cn(
                        "w-full h-10 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2",
                        todasDone
                          ? "bg-white border border-orange-200 text-orange-600 hover:bg-orange-50"
                          : "bg-orange-500 hover:bg-orange-600 text-white",
                      )}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {todasDone ? "Ver inspección de materiales" : hayAlguna ? "Continuar inspección de materiales" : "Realizar inspección de materiales"}
                    </button>
                  </div>
                </div>
              );
            })() : null;

            const cardSalida = (() => {
              const salidaHabilitada = etapasActivas.includes("inspeccion_salida") && estatusIdx >= ORDEN_ESTATUS.indexOf("inspeccion_salida");
              const inspecsDone = (data?.inspecciones ?? []).filter(esSeccionSalida);
              const seccionesDone = inspecsDone.length;
              const hayAlguna = seccionesDone > 0;
              const todasDone = seccionesDone >= totalSecciones;
              if (!salidaHabilitada) return null;
              return (
                <div key="salida" className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-gray-400" />
                      <span className="text-sm font-bold text-gray-800">Inspección de salida</span>
                    </div>
                    <span className={cn(
                      "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider",
                      todasDone ? "bg-green-100 text-green-700" : hayAlguna ? "bg-orange-100 text-orange-700" : "bg-blue-100 text-blue-700"
                    )}>
                      {todasDone ? "Completada" : hayAlguna ? "En progreso" : "Pendiente"}
                    </span>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-gray-800">{seccionesDone}</span>
                      <span className="text-sm text-gray-400">de {totalSecciones} secciones</span>
                    </div>
                    {hayAlguna && (
                      <div className="space-y-1">
                        {ordenarPorUnidad(inspecsDone).map((ins, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                            <span className="text-xs text-gray-600 capitalize flex-1">
                              {tipoLabelCorto(ins.tipo)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {todasDone ? (
                      <button
                        onClick={() => setViewingInspeccion(
                          ordenarPorUnidad(inspecsDone.filter((ins) => ins.url)).map((ins) => ({ url: ins.url as string, tipo: ins.tipo }))
                        )}
                        className="w-full h-9 rounded-xl text-xs font-semibold bg-white border border-teal-200 text-teal-700 hover:bg-teal-50 transition-colors flex items-center justify-center gap-2"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Ver inspección
                      </button>
                    ) : (
                      <button
                        onClick={() => setShowInspeccionSalida(true)}
                        className="w-full h-9 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center justify-center gap-2"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        {hayAlguna ? "Continuar inspección" : "Realizar inspección"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })();

            // Sello de salida (ver pideSelloSalida), independiente del de entrada:
            // en Recolección el precinto se coloca hasta que la unidad ya va cargada.
            const cardSelloSalida = (() => {
              const salidaHabilitada = etapasActivas.includes("inspeccion_salida") && estatusIdx >= ORDEN_ESTATUS.indexOf("inspeccion_salida");
              if (!pideSelloSalida || !salidaHabilitada) return null;
              // Entregas terminadas sin sello de salida (anteriores a activarlo): no hay nada que mostrar.
              if (!esRecoleccion && estatus === "terminado" && inspecciones.selloSalida.completados === 0) return null;
              const selloSalidaTodasDone = inspecciones.selloSalida.total > 0 && inspecciones.selloSalida.completados >= inspecciones.selloSalida.total;
              const sinUnidades = unidadesConSello.length === 0;
              return (
                <div key="sello-salida" className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-teal-500" />
                      <span className="text-sm font-bold text-gray-800">Inspección de sello · Salida</span>
                    </div>
                    <span className={cn(
                      "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider",
                      selloSalidaTodasDone ? "bg-green-100 text-green-700" : "bg-teal-100 text-teal-700",
                    )}>
                      {selloSalidaTodasDone ? "Completa" : "Pendiente"}
                    </span>
                  </div>
                  <div className="p-4 space-y-3">
                    <p className="text-[11px] text-gray-400">Precinto colocado tras la carga · ISO 17712</p>
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-gray-800">{inspecciones.selloSalida.completados}</span>
                      <span className="text-sm text-gray-400">de {inspecciones.selloSalida.total}</span>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-gray-700 mb-0.5">
                        {selloSalidaTodasDone ? "Inspección de sello de salida completa" : "Inspección de sello de salida pendiente"}
                      </p>
                      {sinUnidades && !selloSalidaTodasDone && (
                        <p className="text-[11px] text-amber-600 flex items-center gap-1 mt-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          Esta bitácora no tiene caja registrada. Puedes capturarla en la inspección o marcar N/A.
                        </p>
                      )}
                      <p className="text-xs text-gray-500 leading-relaxed">Método VVTT (View · Verify · Tug · Twist) sobre el precinto colocado al salir.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (selloSalidaTodasDone) {
                          const sellosDone = (data?.inspecciones ?? []).filter((i) => i.tipo.startsWith("salida_sello_"));
                          if (sellosDone.length === 1 && sellosDone[0].url) {
                            setViewingInspeccion([{ url: sellosDone[0].url, tipo: sellosDone[0].tipo }]);
                          } else {
                            setShowInspeccionSelloSalida(true);
                          }
                        } else {
                          setShowInspeccionSelloSalida(true);
                        }
                      }}
                      className={cn(
                        "w-full h-9 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed",
                        selloSalidaTodasDone ? "bg-white border border-teal-200 text-teal-700 hover:bg-teal-50" : "bg-teal-900 hover:bg-teal-800 text-white",
                      )}>
                      <Shield className="w-3.5 h-3.5" />
                      {selloSalidaTodasDone ? "Ver inspección de sello de salida" : "Realizar inspección de sello de salida"}
                    </button>
                  </div>
                </div>
              );
            })();

            const cardGaleria = estatus === "terminado" ? (() => {
              const preview = galeriaFotos.slice(0, 4);
              const restantes = galeriaFotos.length - preview.length;
              return (
                <button
                  key="galeria"
                  type="button"
                  disabled={isLoadingGaleria || galeriaFotos.length === 0}
                  onClick={() => setShowGaleria(true)}
                  className="w-full text-left bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden hover:border-blue-200 hover:shadow-md transition-all disabled:cursor-not-allowed disabled:hover:border-gray-100 disabled:hover:shadow-sm">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <Images className="w-4 h-4 text-gray-400" />
                      <span className="text-sm font-bold text-gray-800">Galería de fotos</span>
                    </div>
                    {!isLoadingGaleria && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider bg-blue-100 text-blue-700">
                        {galeriaFotos.length}
                      </span>
                    )}
                  </div>
                  <div className="p-4">
                    {isLoadingGaleria ? (
                      <div className="grid grid-cols-4 gap-1.5">
                        {Array.from({ length: 4 }).map((_, i) => (
                          <div key={i} className="aspect-square rounded-lg bg-gray-100 animate-pulse" />
                        ))}
                      </div>
                    ) : preview.length === 0 ? (
                      <p className="text-xs text-gray-300">Sin fotos registradas</p>
                    ) : (
                      <div className="grid grid-cols-4 gap-1.5">
                        {preview.map((foto, i) => (
                          <div key={i} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                            <Image src={toThumbnailUrl(foto.file_url)} fill className="object-cover" alt={foto.file_name ?? `foto-${i}`} unoptimized />
                            {i === preview.length - 1 && restantes > 0 && (
                              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                <span className="text-white text-xs font-bold">+{restantes}</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              );
            })() : null;

            const ordered =
              estatus === "carga_/_descarga"
                ? [cardMateriales, cardEntrada, cardSello, cardSalida, cardSelloSalida]
                : estatus === "inspeccion_salida" || estatus === "terminado"
                ? [cardGaleria, cardSalida, cardSelloSalida, cardEntrada, cardSello, cardMateriales]
                : [cardRegistrarLlegada, cardEntrada, cardSello, cardMateriales, cardSalida, cardSelloSalida];

            return <>{ordered}</>;
          })()}

          {!!data?.etapas?.length && (
            <LineaDeTiempo
              titulo="Tiempo por etapa"
              descripcion={`Total: ${tiempoEtapa(data.etapas.reduce((total, e) => total + e.minutos, 0))}`}
              eventos={data.etapas.map((e) => ({
                clave: e.fin ? "completada" : "iniciada",
                titulo: ESTATUS_LABELS[e.etapa] ?? e.etapa,
                detalle: [`${e.fin ? "Estuvo" : "Lleva"} ${tiempoEtapa(e.minutos)}`],
                usuario: "",
                fecha: e.fin ? `${e.inicio} → ${e.fin.slice(e.fin.startsWith(e.inicio.slice(0, 10)) ? 11 : 0)}` : e.inicio,
              }))}
            />
          )}
        </div>
      </div>

      {/* ── Footer global: guardar / descartar cambios de todas las secciones ── */}
      {!isLocked && seccionesConCambios > 0 && (
        <div className="sticky bottom-0 z-30 px-4 pb-4">
          <PendingChangesFooter
            label={`${seccionesConCambios} ${seccionesConCambios === 1 ? "sección" : "secciones"} con cambios sin guardar`}
            saving={savingAll}
            saveDisabled={analyzingDocs || savingStagedDocs || uploadingDocIdx !== null}
            saveDisabledReason={
              analyzingDocs ? "Espera a que termine el análisis con IA"
              : uploadingDocIdx !== null ? "Espera a que termine de subir el archivo"
              : "Espera a que termine el otro guardado en curso"
            }
            onDiscard={descartarCambios}
            onSave={handleSaveAll}
          />
        </div>
      )}
      {showDesgloseMateriales && (
        <DesgloseMaterialesModal
          materiales={data?.materiales ?? []}
          recordId={id}
          onClose={() => setShowDesgloseMateriales(false)}
          onSaved={refetch}
          onContinuar={() => {
            setShowDesgloseMateriales(false);
            setShowInspeccionCarga("edit");
          }}
        />
      )}
      {showInspeccionCarga && (
        <InspeccionCargaModal
          materiales={data?.materiales ?? []}
          recordId={id}
          readOnly={showInspeccionCarga === "readonly"}
          onClose={() => setShowInspeccionCarga(false)}
          onSaved={refetch}
          noAplica={inspeccionMaterialesNoAplica}
          onNoAplicaChange={setInspeccionMaterialesNoAplica}
        />
      )}
      <ConfirmModal
        open={!!docAEliminar}
        onClose={() => setDocAEliminar(null)}
        onConfirm={() => {
          if (docAEliminar) deleteDocumento(docAEliminar.index);
          setDocAEliminar(null);
        }}
        title="Eliminar documento"
        description={`¿Seguro que quieres eliminar ${docAEliminar?.nombre || "este documento"}? Esta acción no se puede deshacer.`}
        confirmText="Eliminar"
      />
      {showAndenModal && (
        <SeleccionAndenModal
          folio={data?.folio}
          placa={data?.vehiculo?.placa}
          confirmLabel="Confirmar y pasar a Carga / Descarga"
          saving={savingEstatus}
          onClose={() => setShowAndenModal(false)}
          onConfirm={(anden) => {
            setShowAndenModal(false);
            cambiarEstatus(siguienteEstatus(estatus), anden);
          }}
        />
      )}
      {showInspeccion && (
        <InspeccionEntradaModal
          recordId={id}
          unidades={unidades}
          inspeccionesDone={data?.inspecciones ?? []}
          placaVehiculo={data?.vehiculo?.placa}
          placaTarjetaCirculacion={data?.vehiculo?.placa_tarjeta_circulacion}
          documentosAdicionales={data?.documentos_adicionales}
          ubicacion={data?.ubicacion}
          onClose={() => setShowInspeccion(false)}
          onSaved={refetch}
        />
      )}
      {showInspeccionSalida && (
        <InspeccionEntradaModal
          recordId={id}
          unidades={unidades}
          inspeccionesDone={data?.inspecciones ?? []}
          placaVehiculo={data?.vehiculo?.placa}
          placaTarjetaCirculacion={data?.vehiculo?.placa_tarjeta_circulacion}
          documentosAdicionales={data?.documentos_adicionales}
          tipoPrefix="salida"
          ubicacion={data?.ubicacion}
          onClose={() => setShowInspeccionSalida(false)}
          onSaved={refetch}
        />
      )}
      {showInspeccionSello && (
        <InspeccionSelloModal
          recordId={id}
          unidades={unidades.filter((u) => u.config !== "solo_vehiculo")}
          inspeccionesDone={data?.inspecciones ?? []}
          documentosAdicionales={data?.documentos_adicionales}
          ubicacion={data?.ubicacion}
          onClose={() => setShowInspeccionSello(false)}
          onSaved={refetch}
          onViewRecord={(url, tipo) => setViewingInspeccion([{ url, tipo }])}
          onEditarSelloEsperado={editarSelloEsperado}
        />
      )}
      {showInspeccionSelloSalida && (
        <InspeccionSelloModal
          recordId={id}
          unidades={unidades.filter((u) => u.config !== "solo_vehiculo")}
          inspeccionesDone={data?.inspecciones ?? []}
          documentosAdicionales={data?.documentos_adicionales}
          tipoPrefix="salida"
          ubicacion={data?.ubicacion}
          onClose={() => setShowInspeccionSelloSalida(false)}
          onSaved={refetch}
          onViewRecord={(url, tipo) => setViewingInspeccion([{ url, tipo }])}
          onEditarSelloEsperado={editarSelloEsperado}
        />
      )}
      {showAgregarUnidad && (
        <AgregarUnidadModal
          defaultConfig={agregarUnidadDefaultConfig}
          tipoVehiculo={data?.vehiculo?.tipo_vehiculo}
          onClose={() => { setShowAgregarUnidad(false); setAgregarUnidadDefaultConfig(undefined); }}
          onSave={(u) => {
            stageUnidades([...unidades, u]);
            setExpandedUnits((prev) => new Set(prev).add(u.id));
            setAgregarUnidadDefaultConfig(undefined);
          }}
        />
      )}
      {viewingInspeccion && (
        <InspeccionRecordModal
          records={viewingInspeccion}
          onClose={() => setViewingInspeccion(null)}
        />
      )}
      <GaleriaFotosModal
        open={showGaleria}
        onClose={() => setShowGaleria(false)}
        fotos={galeriaFotos}
      />
      {showRegistrarLlegada && (
        <RegistrarLlegadaPaseModal
          open={showRegistrarLlegada}
          onClose={() => setShowRegistrarLlegada(false)}
          initialPaseId={data?.num_de_pase ?? undefined}
          onLlegadaConfirmada={() => refetch()}
        />
      )}
      {editingUnit && (
        <AgregarUnidadModal
          initialData={editingUnit}
          tipoVehiculo={data?.vehiculo?.tipo_vehiculo}
          onClose={() => setEditingUnit(null)}
          onSave={(updated) => {
            stageUnidades(unidades.map((x) => x.id === updated.id ? updated : x), deletionsFromMaterialDiff(editingUnit, updated));
            setEditingUnit(null);
          }}
        />
      )}
    </div>
  );
}
