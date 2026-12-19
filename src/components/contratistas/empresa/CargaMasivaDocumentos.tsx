"use client";
// ME-06 · Carga masiva con IA. Primero sube todos los archivos (anillo con %), luego la IA
// lee cada uno (AnalizandoIA) y abre la revisión: una fila por archivo con lo que detectó,
// el nombre, el requerimiento y el propietario, cada uno con su confianza y editable. Al
// Subir se crean con origen "Carga masiva" y un comentario común; los que no tienen
// propietario quedan a nombre de la empresa, Por revisar.
// Diseño: Inicio.dc.html, nomLoad (~4985) y nomRev "Subir documentos" (~5000–5023);
// lógica nomRows / nomCbx / nomSavePend (~7160–7215).
import { useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, FileText, Sparkles, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { AreaTexto, BotonIcono, Campo, Consejo, Entrada, Modal, ModalConfirmar, avisar } from "@/components/contratistas/ui";
import { ComboConfianza } from "@/components/contratistas/uploader/ComboConfianza";
import { ModalProgreso, type FaseProgreso } from "@/components/contratistas/uploader/Progreso";
import { abrirVisor } from "@/lib/contratistas/visor";
import { analizarDocumento, subirArchivo, type ArchivoSubido } from "@/services/contratistas/analisis";
import { commentDocumento, uploadDocumento } from "@/services/contratistas/documentos";
import type { EmpresaRef, Id } from "@/types/contratistas";
import type { AnalisisIA, OpcionCombo } from "@/types/contratistas/uploader";
import { documentoInput } from "./documentosEmpresa";

const PASOS = ["Identificando el tipo de cada documento", "Extrayendo RFC, CURP y NSS", "Relacionando con tus empleados"];
const COLUMNAS = "grid-cols-[minmax(220px,1.3fr)_minmax(180px,1fr)_minmax(200px,1.1fr)_minmax(200px,1.1fr)_40px]";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const sinExt = (s: string) => s.replace(/\.[^.]+$/, "");

interface Fila {
  clave: string;
  file: File;
  archivo: ArchivoSubido;
  analisis: AnalisisIA | null;
  nombre: string;
  reqId: string | null;
  reqManual: boolean;
  propId: string | null;
  propManual: boolean;
}

export function CargaMasivaDocumentos({
  archivos, empresa, opcionesPropietario, opcionesMapeo, existentes, contratoId, onCerrar, onTermino,
}: {
  archivos: File[];
  empresa: EmpresaRef;
  /** Empresa y empleados: lo que la IA proponga fuera de aquí se ignora. */
  opcionesPropietario: OpcionCombo[];
  opcionesMapeo: OpcionCombo[];
  /** Nombres de los documentos que ya existen (no se pueden repetir). */
  existentes: string[];
  contratoId?: Id;
  onCerrar: () => void;
  onTermino: () => void;
}) {
  const [fase, setFase] = useState<FaseProgreso | "revision">("subiendo");
  const [pct, setPct] = useState(0);
  const [actual, setActual] = useState(0);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [comentario, setComentario] = useState("");
  const [quitar, setQuitar] = useState<Fila | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [intento, setIntento] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  const propietarios = useMemo(() => new Set(opcionesPropietario.map((o) => o.id)), [opcionesPropietario]);
  const requerimientos = useMemo(() => new Set(opcionesMapeo.map((o) => o.id)), [opcionesMapeo]);
  const catalogos = useRef({ requerimientos, propietarios });
  catalogos.current = { requerimientos, propietarios };

  // Sube todo, analiza uno por uno y abre la revisión. Lo que no sube se avisa y no entra.
  useEffect(() => {
    const c = new AbortController();
    ctrl.current = c;
    (async () => {
      const subidos: { file: File; archivo: ArchivoSubido }[] = [];
      const fallidos: string[] = [];
      for (const [i, file] of archivos.entries()) {
        try {
          const archivo = await subirArchivo(file, (p) => setPct(Math.round((i * 100 + p) / archivos.length)), c.signal);
          subidos.push({ file, archivo });
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
          fallidos.push(file.name);
        }
      }
      if (fallidos.length) avisar(fallidos.length === 1 ? `No se pudo subir ${fallidos[0]}` : `No se pudieron subir ${fallidos.length} archivos`, "error");
      if (!subidos.length) return onCerrar();
      setFase("analizando");
      const nuevas: Fila[] = [];
      for (const [i, s] of subidos.entries()) {
        setActual(i);
        let analisis: AnalisisIA | null = null;
        try {
          analisis = await analizarDocumento(s.archivo, {}, c.signal);
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
        }
        const legible = analisis?.legible !== false ? analisis : null;
        // Desde el ref: los catálogos pueden llegar después de elegir los archivos.
        const reqId = legible?.mapeo.id && catalogos.current.requerimientos.has(legible.mapeo.id) ? legible.mapeo.id : null;
        const propId = legible?.propietario.id && catalogos.current.propietarios.has(legible.propietario.id) ? legible.propietario.id : null;
        nuevas.push({
          clave: `${i}-${s.file.name}`, file: s.file, archivo: s.archivo, analisis: legible,
          nombre: legible?.nombre_sugerido || sinExt(s.file.name), reqId, reqManual: false, propId, propManual: false,
        });
      }
      // Los que no tienen propietario van primero (nomRows)
      setFilas([...nuevas.filter((f) => !f.propId), ...nuevas.filter((f) => f.propId)]);
      setFase("listo");
      setTimeout(() => !c.signal.aborted && setFase("revision"), 700);
    })();
    return () => c.abort();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelar = () => {
    ctrl.current?.abort();
    onCerrar();
  };
  const poner = (clave: string, p: Partial<Fila>) => setFilas((xs) => xs.map((f) => (f.clave === clave ? { ...f, ...p } : f)));
  const nombreDe = (id: string | null) => opcionesPropietario.find((o) => o.id === id)?.nombre;

  // Nombre: obligatorio, no existente y no repetido en esta carga
  const yaExisten = useMemo(() => new Set(existentes.map(norm)), [existentes]);
  const cuenta = new Map<string, number>();
  filas.forEach((f) => cuenta.set(norm(f.nombre), (cuenta.get(norm(f.nombre)) ?? 0) + 1));
  const errorNombre = (f: Fila) => {
    const k = norm(f.nombre);
    return !k ? "Escribe el nombre." : yaExisten.has(k) ? "Ya existe un documento con este nombre." : (cuenta.get(k) ?? 0) > 1 ? "Nombre repetido en esta carga." : null;
  };
  const conError = filas.filter((f) => errorNombre(f)).length;
  const sinPropietario = filas.filter((f) => !f.propId).length;
  const tipos = new Set(filas.map((f) => f.analisis?.tipo ?? "")).size;

  const subir = async () => {
    setIntento(true);
    if (conError) return avisar(conError === 1 ? "Corrige el nombre de 1 documento" : `Corrige el nombre de ${conError} documentos`, "error");
    setGuardando(true);
    const fallaron: Fila[] = [];
    for (const f of filas) {
      try {
        const doc = await uploadDocumento(
          documentoInput(
            empresa,
            { archivo: f.archivo, nombre: f.nombre.trim(), requerimiento_id: f.reqId, propietario_id: f.propId, analisis: f.analisis },
            { origen: "Carga masiva", contratos: contratoId ? [contratoId] : undefined },
          ),
        );
        if (comentario.trim()) await commentDocumento(doc.id, comentario.trim());
      } catch {
        fallaron.push(f);
      }
    }
    setGuardando(false);
    onTermino();
    const n = filas.length - fallaron.length;
    if (fallaron.length) {
      // Se quedan solo los que fallaron, para reintentar
      setFilas(fallaron);
      avisar(`No se pudieron subir ${fallaron.length} de ${filas.length} documentos; puedes reintentarlos`, "error");
      return;
    }
    avisar(n === 1 ? "Se subió 1 documento · queda en Por revisar" : `Se subieron ${n} documentos · quedan en Por revisar`);
    onCerrar();
  };

  if (fase !== "revision") {
    const titulo = { subiendo: "Subiendo documentos", analizando: "Analizando con IA", listo: "Análisis completo", falla: "" }[fase];
    const sub = {
      subiendo: "No cierres esta ventana",
      analizando: `Leyendo los documentos y relacionándolos con tus empleados · ${Math.min(actual + 1, archivos.length)} de ${archivos.length}`,
      listo: "Abriendo la revisión…",
      falla: "",
    }[fase];
    return (
      <ModalProgreso
        abierto fase={fase} pct={pct} titulo={titulo} subtitulo={sub} pasos={PASOS} onCancelar={cancelar}
        archivo={archivos.length === 1 ? archivos[0].name : `${archivos.length} documentos`}
      />
    );
  }

  return (
    <>
      <Modal
        abierto onCerrar={() => !guardando && onCerrar()} ancho={1080}
        titulo={<span className="inline-flex items-center gap-2.5">Subir documentos<Contador n={filas.length} /></span>}
        onGuardar={subir} guardando={guardando} etiquetaGuardar={guardando ? "Subiendo…" : "Subir"}
      >
        <Consejo>
          {`Identifiqué ${filas.length} ${filas.length === 1 ? "documento" : "documentos"} de ${tipos} ${tipos === 1 ? "tipo" : "tipos distintos"}. Clasifiqué cada uno y asigné el propietario según su contenido (RFC, CURP, NSS o nombre).`}
          {sinPropietario > 0 &&
            (sinPropietario === 1
              ? " No encontré coincidencia para 1 documento; si lo subes sin propietario, quedará en Por revisar."
              : ` No encontré coincidencia para ${sinPropietario} documentos; si los subes sin propietario, quedarán en Por revisar.`)}
        </Consejo>

        <div className="overflow-x-auto rounded-xl shadow-[0_0_0_1px_var(--c10-line)]">
          <div className="min-w-[900px]">
            <div className={cn("grid gap-3 bg-c10-thead px-3 py-2.5 text-xs font-semibold uppercase tracking-[.05em] text-c10-secondary", COLUMNAS)}>
              <span>Archivo</span>
              <span>Nombre<span className="text-red-600"> *</span></span>
              <span>Nombre requerimiento</span>
              <span>Propietario</span>
              <span />
            </div>
            {filas.map((f) => {
              const err = intento ? errorNombre(f) : null;
              const tipo = f.analisis?.tipo?.split("·")[0]?.trim();
              const conProp = !!f.propId;
              return (
                <div key={f.clave} className={cn("grid items-start gap-3 border-t border-c10-sunken px-3 py-3", COLUMNAS)}>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span
                      title={conProp ? `Identificado como ${tipo ?? "documento"} - ${nombreDe(f.propId)}${f.propManual ? " · asignado manualmente" : ""}` : "Sin coincidencia de propietario"}
                      className={cn(
                        "inline-flex h-[22px] max-w-full items-center gap-1 self-start rounded-full px-2 text-[11px] font-semibold",
                        conProp ? "bg-c10-acc-l text-c10-acc-h" : "bg-c10-red-subtle text-red-600",
                      )}
                    >
                      {conProp ? <Sparkles className="size-3 shrink-0" aria-hidden /> : <CircleAlert className="size-3 shrink-0" aria-hidden />}
                      <span className="truncate">
                        {conProp ? `Identificado como ${tipo ?? "documento"} - ${nombreDe(f.propId)}` : `Sin coincidencia de propietario${tipo ? ` · ${tipo}` : ""}`}
                      </span>
                    </span>
                    <button
                      type="button" onClick={() => abrirVisor(f.archivo.file_url)} title={`Ver ${f.file.name}`}
                      className="inline-flex min-w-0 items-center gap-1.5 self-start text-left text-[13px] font-medium text-c10-acc hover:underline"
                    >
                      <FileText className="size-4 shrink-0" aria-hidden />
                      <span className="truncate">{f.file.name}</span>
                    </button>
                  </div>
                  <div className="flex min-w-0 flex-col gap-1 pt-[22px]">
                    <Entrada
                      value={f.nombre} invalido={!!err} aria-label="Nombre del documento" placeholder="Nombre del documento"
                      onChange={(e) => poner(f.clave, { nombre: e.target.value })}
                    />
                    {err && <span role="alert" className="text-xs text-red-600">{err}</span>}
                  </div>
                  <ComboConfianza
                    enTabla etiqueta="Nombre requerimiento" placeholder="Buscar requerimiento" opciones={opcionesMapeo} valor={f.reqId}
                    confianza={f.reqManual ? "Manual" : f.reqId && f.analisis ? `${f.analisis.mapeo.confianza}%` : ""}
                    onChange={(id) => poner(f.clave, { reqId: id, reqManual: true })}
                  />
                  <ComboConfianza
                    enTabla etiqueta="Propietario" placeholder="Sin coincidencia · buscar" opciones={opcionesPropietario} valor={f.propId}
                    confianza={f.propManual ? "Manual" : f.propId && f.analisis ? `${f.analisis.propietario.confianza}%` : ""}
                    onChange={(id) => poner(f.clave, { propId: id, propManual: true })}
                  />
                  <div className="pt-[26px]">
                    <BotonIcono titulo="Eliminar documento" icono={<Trash2 />} enTabla sinFondo peligro disabled={guardando} onClick={() => setQuitar(f)} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <Campo etiqueta="Comentarios">
          <AreaTexto value={comentario} onChange={(e) => setComentario(e.target.value)} disabled={guardando} placeholder="Escribe un comentario para quien revise estos documentos" />
        </Campo>
      </Modal>

      <ModalConfirmar
        abierto={!!quitar} onCancelar={() => setQuitar(null)} titulo="¿Eliminar documento?" peligro etiqueta="Eliminar" icono={<Trash2 />}
        descripcion="El documento se quitará de esta carga y no se subirá." elemento={quitar?.file.name}
        onConfirmar={() => {
          const resto = filas.filter((f) => f.clave !== quitar?.clave);
          setQuitar(null);
          if (!resto.length) return onCerrar();
          setFilas(resto);
        }}
      />
    </>
  );
}

function Contador({ n }: { n: number }) {
  return (
    <span className="inline-flex h-[22px] items-center rounded-full bg-c10-acc-l px-[9px] text-[11px] font-semibold tabular-nums tracking-normal text-c10-acc-h">
      {n} {n === 1 ? "documento" : "documentos"}
    </span>
  );
}
