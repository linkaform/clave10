"use client";
// ME-07 · Subir acuse con OCR: PDF → "Subiendo acuse" → "Analizando con IA" → revisar
// obligación, periodo y fecha (cada uno con su % de confianza) y Declaración en ceros
// en cuatrimestrales. Diseño: Inicio.dc.html, cmLoad (~5025: anillo con %, AnalizandoIA) y
// cmUpOpen (~5038: 680px, campos en dos columnas);
// lógica cmStart / cmIntake (~5516). Datos: subir_acuse (ME-07-B) y analizar_documento (F0-11).
import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Upload } from "lucide-react";
import { Campo, Interruptor, Modal, Selector, SelectorFecha, avisar } from "@/components/contratistas/ui";
import { ChipConfianza } from "@/components/contratistas/uploader/ComboConfianza";
import { ModalProgreso } from "@/components/contratistas/uploader/Progreso";
import { analizarDocumento, subirArchivo, type ArchivoSubido } from "@/services/contratistas/analisis";
import { subirAcuse } from "@/services/contratistas";
import type { CumplimientoDocumental } from "@/types/contratistas";
import type { AnalisisIA } from "@/types/contratistas/uploader";
import { esCuatrimestral, esPeriodica, obligaciones, periodoLargo } from "./cumplimiento";

const MAX_MB = 50;

export interface InicialAcuse {
  requerimiento_id?: string;
  periodo_clave?: string;
}

/** Campos que F0-11 lee de un acuse (contratistas_documentos_ia.py). */
interface CamposAcuse {
  vigencia_inicio?: string | null;
  periodo?: string | null;
  en_ceros?: boolean;
}

export function ModalAcuse({
  abierto, onCerrar, datos, inicial, archivo: archivoInicial, onGuardado,
}: {
  abierto: boolean;
  onCerrar: () => void;
  datos: CumplimientoDocumental | undefined;
  inicial?: InicialAcuse;
  /** Archivo ya elegido (soltado en un pendiente de Generales, ME-01): arranca la subida. */
  archivo?: File | null;
  onGuardado: () => void;
}) {
  const [fase, setFase] = useState<"archivo" | "subiendo" | "analizando" | "form">("archivo");
  const [pct, setPct] = useState(0);
  const [archivo, setArchivo] = useState<ArchivoSubido | null>(null);
  const [archivoNombre, setArchivoNombre] = useState("");
  const [analisis, setAnalisis] = useState<AnalisisIA | null>(null);
  const [reqId, setReqId] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<string | null>(null);
  const [fecha, setFecha] = useState("");
  const [enCeros, setEnCeros] = useState(false);
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!abierto) return;
    setFase("archivo"); setPct(0); setArchivo(null); setAnalisis(null); setIntento(false); setEnCeros(false); setFecha("");
    setReqId(inicial?.requerimiento_id ?? null); setPeriodo(inicial?.periodo_clave ?? null);
    if (archivoInicial) procesar(archivoInicial, inicial?.requerimiento_id);
    return () => ctrl.current?.abort();
  }, [abierto, inicial]); // eslint-disable-line react-hooks/exhaustive-deps

  const obs = useMemo(() => obligaciones(datos), [datos]);
  const sel = obs.find((o) => o.requerimiento.id === reqId);
  const columnas = sel && esPeriodica(sel.pestana) ? sel.pestana.columnas.filter((c) => c.inicio <= (datos?.hoy ?? c.inicio)) : [];
  const cuatri = !!sel && esCuatrimestral(sel.requerimiento);
  const celda = sel && esPeriodica(sel.pestana)
    ? sel.pestana.filas.find((f) => f.requerimiento.id === reqId)?.celdas.find((c) => c.clave === periodo)
    : undefined;
  const reemplaza = !!celda?.documento || (!!sel && !esPeriodica(sel.pestana) && !!sel.pestana.filas.find((f) => f.requerimiento.id === reqId)?.documento);

  const cerrar = () => { ctrl.current?.abort(); onCerrar(); };

  /** `req`: el requerimiento ya elegido cuando se llama antes de que se actualice el estado. */
  const procesar = async (file: File, req?: string) => {
    const reqActual = req ?? reqId;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return avisar("No se pudo subir: solo se aceptan archivos PDF");
    if (file.size > MAX_MB * 1024 * 1024) return avisar(`No se pudo subir: el archivo pesa más de ${MAX_MB} MB`);
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    try {
      setArchivoNombre(file.name);
      setFase("subiendo");
      const a = await subirArchivo(file, setPct, c.signal);
      setArchivo(a);
      setFase("analizando");
      try {
        const r = await analizarDocumento(a, { requerimiento_id: reqActual ?? undefined }, c.signal);
        setAnalisis(r);
        const campos = r.campos as CamposAcuse;
        const ob = obs.find((o) => o.requerimiento.id === (reqActual ?? r.mapeo.id));
        if (!reqActual && ob) setReqId(ob.requerimiento.id);
        if (campos.periodo && ob && esPeriodica(ob.pestana) && ob.pestana.columnas.some((x) => x.clave === campos.periodo)) setPeriodo(campos.periodo);
        if (campos.vigencia_inicio) setFecha(campos.vigencia_inicio);
        if (campos.en_ceros && ob && esCuatrimestral(ob.requerimiento)) setEnCeros(true);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setAnalisis(null); // se captura a mano
      }
      setFase("form");
    } catch (e) {
      if ((e as Error).name !== "AbortError") { avisar(`No se pudo subir el acuse: ${(e as Error).message}`); setFase("archivo"); }
    }
  };

  const errReq = intento && !reqId ? "Selecciona el requerimiento" : null;
  const errPer = intento && columnas.length > 0 && !periodo ? "Selecciona el periodo" : null;
  const errFecha = intento && !fecha ? "La fecha es obligatoria" : null;

  const guardar = async () => {
    setIntento(true);
    if (!archivo || !reqId || !fecha || (columnas.length > 0 && !periodo)) return;
    setGuardando(true);
    try {
      await subirAcuse({
        requerimiento_id: reqId,
        periodo_clave: columnas.length ? periodo ?? undefined : undefined,
        fecha, archivo: { name: archivo.name, file_url: archivo.file_url },
        en_ceros: cuatri ? enCeros : undefined,
        lectura_ia: analisis ? (analisis as unknown as Record<string, unknown>) : undefined,
      });
      avisar("Se guardó el acuse");
      onGuardado();
      onCerrar();
    } catch (e) {
      avisar(`No se pudo guardar el acuse: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  };

  // Confianza de la IA por campo: "96%" si lo leyó, "Manual" si no.
  const campos = (analisis?.campos ?? {}) as CamposAcuse;
  const conf = (leido: boolean) => (analisis && leido ? `${analisis.confianza}%` : "");
  const confReq = analisis && analisis.mapeo.id && analisis.mapeo.id === reqId ? `${analisis.mapeo.confianza}%` : "";
  const ocupado = fase === "subiendo" || fase === "analizando";

  return (
    <>
    <ModalProgreso
      abierto={abierto && ocupado} fase={fase === "subiendo" ? "subiendo" : "analizando"} pct={pct} onCancelar={cerrar}
      titulo={fase === "subiendo" ? "Subiendo acuse" : "Analizando con IA"}
      subtitulo={fase === "subiendo" ? "No cierres esta ventana" : "Extrayendo y validando los datos del acuse"}
      pasos={["Identificando el requerimiento", "Leyendo periodo y fecha", "Validando contra tu cumplimiento"]}
      archivo={archivoNombre}
    />
    <Modal
      abierto={abierto && !ocupado} onCerrar={cerrar} titulo="Subir acuse" ancho={680}
      descripcion={fase === "form" ? "Revisa los datos que leyó la IA antes de guardar." : "SAT, IMSS, INFONAVIT, ICSOE o SISUB. Solo PDF, máximo 50 MB."}
      {...(fase === "form" ? { onGuardar: guardar, etiquetaGuardar: "Guardar Acuse", guardando } : {})}
    >
      {fase === "archivo" && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(e) => { e.preventDefault(); setArrastrando(false); const f = e.dataTransfer.files[0]; if (f) procesar(f); }}
          className={`flex min-h-[200px] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 text-center transition-colors ${
            arrastrando ? "border-c10-acc bg-c10-acc-l" : "border-c10-line bg-c10-sunken hover:border-c10-acc"}`}
        >
          <Upload className="size-6 text-c10-acc" aria-hidden />
          <span className="text-sm font-semibold text-c10-title">Arrastra el acuse o haz clic para elegirlo</span>
          <span className="text-xs text-c10-meta">PDF de hasta {MAX_MB} MB</span>
          <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) procesar(f); }} />
        </button>
      )}

      {fase === "form" && (
        <>
          <div className="flex items-center gap-2.5 rounded-lg bg-c10-sunken px-3 py-2.5">
            <FileText className="size-4 shrink-0 text-c10-acc" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-c10-title">{archivo?.name}</span>
            {!analisis && <span className="shrink-0 text-xs text-c10-meta">No se pudo leer: captura los datos</span>}
          </div>
          <div className="grid gap-4 min-[640px]:grid-cols-2">
          <Campo etiqueta="Requerimiento" extra={<Etiqueta conf={confReq} />} obligatorio error={errReq} className="min-[640px]:col-span-2">
            <Selector
              valor={reqId} invalido={!!errReq}
              onCambio={(v) => { setReqId(v); setPeriodo(null); setEnCeros(false); }}
              opciones={obs.map((o) => ({ valor: o.requerimiento.id, etiqueta: o.requerimiento.nombre }))}
            />
          </Campo>
          {columnas.length > 0 && (
            <Campo etiqueta={cuatri ? `Cuatrimestre · ${datos?.anio}` : `Periodo · ${datos?.anio}`} extra={<Etiqueta conf={conf(!!campos.periodo && campos.periodo === periodo)} />} obligatorio error={errPer}>
              <Selector valor={periodo} invalido={!!errPer} onCambio={setPeriodo}
                opciones={columnas.map((c) => ({ valor: c.clave, etiqueta: periodoLargo(c) }))} />
            </Campo>
          )}
          <Campo etiqueta="Fecha de emisión o presentación" extra={<Etiqueta conf={conf(!!campos.vigencia_inicio && campos.vigencia_inicio === fecha)} />} obligatorio error={errFecha}>
            <SelectorFecha valor={fecha} invalido={!!errFecha} onCambio={setFecha} />
          </Campo>
          </div>
          {cuatri && (
            <div className="flex items-start justify-between gap-3 rounded-lg ring-1 ring-c10-line px-3 py-2.5">
              <span className="flex flex-col">
                <span className="text-sm font-medium text-c10-title">Declaración en ceros</span>
                <span className="text-xs text-c10-meta">Sin contratos vigentes ni operaciones en el cuatrimestre</span>
              </span>
              <Interruptor valor={enCeros} onCambio={setEnCeros} etiqueta="Declaración en ceros" />
            </div>
          )}
          {reemplaza && (
            <p className="m-0 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Ya hay un acuse para este periodo: se reemplazará por este y las aprobaciones regresan a pendiente.
            </p>
          )}
        </>
      )}
    </Modal>
    </>
  );
}

/** Chip de confianza de la extracción a la derecha de la etiqueta (solo si lo leyó la IA). */
function Etiqueta({ conf }: { conf: string }) {
  return conf ? <span className="ml-auto"><ChipConfianza confianza={conf} titulo="Confianza de la extracción con OCR" /></span> : null;
}
