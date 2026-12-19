"use client";
// F0-10 · Uploader con IA (individual). La pantalla consumidora pone el <input type=file>,
// el botón flotante o el drag&drop y llama `ref.abrir(file)`. Diseño: Inicio.dc.html,
// dup* (pregunta y revisión) y el progreso de nomLoad / cmLoad (~4985): anillo con % al
// subir, AnalizandoIA al leer. Los modales son los del kit (llevan el acento de la sección).
import { forwardRef, useImperativeHandle, useState } from "react";
import { AlertCircle, Check, FileText, Layers, Sparkles, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { AreaTexto, Boton, Campo, Consejo, Entrada, Modal, avisar } from "@/components/contratistas/ui";
import { useUploaderIA } from "@/hooks/Contratistas/useUploaderIA";
import { abrirVisor } from "@/lib/contratistas/visor";
import type { DocumentoExistente, OpcionCombo, ResultadoUploader } from "@/types/contratistas/uploader";
import { ComboConfianza } from "./ComboConfianza";
import { ModalProgreso } from "./Progreso";

export interface UploaderIAProps {
  existentes: DocumentoExistente[];
  opcionesMapeo: OpcionCombo[];
  opcionesPropietario: OpcionCombo[];
  /** Preseleccionados cuando se sube desde una fila (ME-11, ME-07, ME-04). */
  requerimientoId?: string;
  propietarioId?: string;
  /** Oculta Mapeo (Cumplimiento por empleado, edición de documento). */
  sinMapeo?: boolean;
  onSubmit: (r: ResultadoUploader) => Promise<void>;
}
export interface UploaderIAHandle { abrir: (file: File) => void }

/** Pasos de "Analizando con IA" de un documento (dupAi). */
export const PASOS_DOCUMENTO = ["Identificando documento", "Extrayendo datos con OCR", "Validando contra el expediente"];

const chip = "inline-flex h-[22px] items-center gap-1 rounded-full px-[9px] text-[11px] font-semibold whitespace-nowrap";

export const UploaderIA = forwardRef<UploaderIAHandle, UploaderIAProps>(function UploaderIA(p, ref) {
  const { estado: s, acciones: a, valido, nombreRepetido, reemplazaFolio } = useUploaderIA({
    existentes: p.existentes, requerimiento_id: p.requerimientoId, propietario_id: p.propietarioId,
  });
  const [guardando, setGuardando] = useState(false);
  useImperativeHandle(ref, () => ({ abrir: a.abrir }), [a.abrir]);

  if (!s.fase) return null;
  const ilegible = s.analisis?.legible === false;

  const subir = async () => {
    if (!valido) return a.set({ intento: true });
    setGuardando(true);
    const comentarios = [
      ...(ilegible || !s.analisis ? ["Datos capturados manualmente: el archivo no se pudo leer."] : []),
      ...(s.comentario.trim() ? [s.comentario.trim()] : []),
    ];
    try {
      await p.onSubmit({
        archivo: s.archivo!, nombre: s.nombre.trim(), requerimiento_id: s.mapeoId, propietario_id: s.propietarioId,
        comentarios, reemplaza_id: reemplazaFolio ? s.duplicado!.id : undefined, analisis: s.analisis,
        mapeo_manual: s.mapeoManual, propietario_manual: s.propietarioManual,
      });
      avisar(reemplazaFolio ? `Se guardó como nueva versión de «${s.duplicado!.nombre}»` : "Se subió el documento para revisión");
      a.cancelar();
    } catch (e) {
      avisar(`No se pudo subir el documento: ${(e as Error).message}`, "error");
    } finally { setGuardando(false); }
  };

  /* ---------- 1. El archivo ya existe ---------- */
  if (s.fase === "pregunta") {
    const opt = (id: "reemplazar" | "conservar", t: string, d: string) => (
      <button type="button" role="radio" aria-checked={s.eleccion === id} onClick={() => a.set({ eleccion: id })}
        className={cn("flex w-full gap-3 rounded-xl p-3 text-left ring-1 transition-colors duration-150",
          s.eleccion === id ? "bg-c10-acc-subtle ring-c10-acc" : "bg-c10-surface ring-c10-line hover:ring-c10-acc")}>
        <span className={cn("mt-0.5 size-4 shrink-0 rounded-full", s.eleccion === id ? "shadow-[inset_0_0_0_5px_var(--c10-acc)]" : "shadow-[inset_0_0_0_1.5px_var(--c10-line-strong)]")} />
        <span className="flex flex-col"><span className="text-sm font-semibold text-c10-title">{t}</span><span className="text-[13px] text-c10-meta">{d}</span></span>
      </button>
    );
    return (
      <Modal abierto onCerrar={a.cancelar} titulo="El archivo ya existe" ancho={480}
        pie={<><Boton variante="cancelar" flex onClick={a.cancelar}>Cancelar</Boton><Boton flex onClick={a.confirmarDuplicado}>Subir</Boton></>}>
        <p className="m-0 text-sm text-c10-secondary">
          El archivo «<b>{s.file!.name}</b>» ya existe en esta ubicación. ¿Deseas reemplazar el archivo existente por la nueva versión o conservar ambos archivos?
        </p>
        <div role="radiogroup" aria-label="Qué hacer con el archivo" className="flex flex-col gap-2">
          {opt("reemplazar", "Reemplazar el archivo existente", "Se guarda como nueva versión; las anteriores quedan en el historial.")}
          {opt("conservar", "Conservar ambos archivos", "Se crea un documento nuevo e independiente.")}
        </div>
      </Modal>
    );
  }

  /* ---------- 2. Progreso: subiendo / analizando / listo / falla ---------- */
  if (s.fase !== "revision" && s.fase !== "guardando") {
    const titulo = { subiendo: reemplazaFolio ? "Subiendo nueva versión" : "Subiendo documento", analizando: "Analizando con IA", listo: "Análisis completo", falla: s.error ? "No se pudo subir el documento" : "No se pudo leer el documento" }[s.fase];
    const sub = { subiendo: "No cierres esta ventana", analizando: "Extrayendo y validando los datos del documento", listo: "Abriendo la revisión de datos…", falla: s.error ? s.error : "Podrás capturar los datos manualmente…" }[s.fase];
    return (
      <ModalProgreso
        abierto fase={s.fase} pct={s.pct} titulo={titulo} subtitulo={sub} pasos={PASOS_DOCUMENTO} archivo={s.file!.name} onCancelar={a.cancelar}
        // NUEVO (no está dibujado en el diseño): reintento tras la falla
        acciones={<><Boton variante="cancelar" flex onClick={a.reintentar}>Reintentar</Boton><Boton flex onClick={a.capturarManual} disabled={!s.archivo}>Capturar Manualmente</Boton></>}
      />
    );
  }

  /* ---------- 3. Revisión de datos ---------- */
  const an = s.analisis;
  const nomErr = nombreRepetido || (s.intento && !s.nombre.trim());
  return (
    <Modal abierto onCerrar={a.cancelar} titulo="Subir documento" ancho={560} onGuardar={subir} guardando={guardando}
      etiquetaGuardar={guardando ? "Subiendo…" : "Subir"}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn(chip, ilegible ? "bg-c10-red-subtle text-red-600" : "bg-c10-acc-l text-c10-acc-h")}>
          {ilegible ? <AlertCircle className="size-3" /> : <Sparkles className="size-3" />}
          {ilegible ? "No se pudo identificar el documento" : <>Identificado como <b>{an?.tipo}</b></>}
        </span>
        {/* NUEVO: confianza global (dupConf, calculada en el diseño pero no dibujada) */}
        {an && !ilegible && (
          <span className={cn(chip, an.confianza >= 95 ? "bg-green-100 text-green-700" : "bg-c10-acc-l text-c10-acc-h")} title="Confianza global de la lectura">
            {an.confianza}% confianza
          </span>
        )}
        {reemplazaFolio && <span className={cn(chip, "bg-c10-sunken text-c10-label")}><Layers className="size-3" />Nueva versión de #{reemplazaFolio}</span>}
      </div>

      {/* Visor: "Ver <archivo>" abre el PDF en pestaña nueva */}
      <button type="button" onClick={() => abrirVisor(s.archivo!.file_url)} title={`Ver ${s.file!.name}`}
        className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ring-1 ring-c10-line-card transition-shadow duration-150 hover:ring-c10-acc">
        <FileText className="size-4 text-c10-acc" /><span className="flex-1 truncate text-c10-title">{s.file!.name}</span><Check className="size-4 text-green-700" />
      </button>

      {/* NUEVO: inconsistencias (dupAlerts), no dibujadas en el diseño. */}
      {an?.alertas.filter((x) => !(x.accion?.tipo === "usar_valor" && s.registro === x.accion.valor)).map((al) => (
        <div key={al.titulo} role="alert" className={cn("flex gap-3 rounded-lg p-3 ring-1", al.nivel === "error" ? "bg-red-50 ring-red-200" : "bg-amber-50 ring-amber-200")}>
          {al.nivel === "error" ? <AlertCircle className="size-4 shrink-0 text-red-600" /> : <TriangleAlert className="size-4 shrink-0 text-amber-700" />}
          <div className="flex-1 text-[13px]">
            <div className={cn("font-semibold", al.nivel === "error" ? "text-red-700" : "text-amber-700")}>{al.titulo}</div>
            <div className="text-c10-secondary">{al.detalle}</div>
            {al.accion && (
              <button type="button" className="mt-1 font-semibold text-c10-acc hover:underline" onClick={() =>
                al.accion!.tipo === "usar_valor" ? a.set({ registro: al.accion!.valor }) : a.cancelar() /* la pantalla reabre su selector de archivo */}>
                {al.accion.etiqueta}
              </button>
            )}
          </div>
        </div>
      ))}

      <Campo etiqueta="Nombre del documento" obligatorio
        error={nomErr && (nombreRepetido ? "Ya existe un documento con este nombre. Usa otro nombre." : "Escribe el nombre del documento.")}>
        <Entrada value={s.nombre} onChange={(e) => a.set({ nombre: e.target.value })} placeholder="Escribe el nombre del documento" invalido={!!nomErr} />
      </Campo>

      <div className="grid grid-cols-2 gap-3">
        {!p.sinMapeo && (
          <ComboConfianza etiqueta="Nombre requerimiento" placeholder="Buscar requerimiento" opciones={p.opcionesMapeo} valor={s.mapeoId}
            confianza={s.mapeoManual ? "Manual" : `${an?.mapeo.confianza ?? 58}%`}
            onChange={(id) => a.set({ mapeoId: id, mapeoManual: true })} />
        )}
        <ComboConfianza etiqueta="Propietario" placeholder="Buscar propietario" opciones={p.opcionesPropietario} valor={s.propietarioId}
          confianza={s.propietarioManual ? "Manual" : `${an?.propietario.confianza ?? 61}%`} error={s.intento && !s.propietarioId}
          onChange={(id) => a.set({ propietarioId: id, propietarioManual: true })} />
      </div>

      <Campo etiqueta="Comentarios">
        <AreaTexto value={s.comentario} onChange={(e) => a.set({ comentario: e.target.value })} rows={3} placeholder="Escribe un comentario para quien revise el documento" />
      </Campo>

      <Consejo>Revisa el documento y su propietario. Al subirlo queda en Por revisar hasta que Administración lo apruebe.</Consejo>
    </Modal>
  );
});
