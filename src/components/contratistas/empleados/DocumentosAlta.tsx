"use client";
// ME-03 · Alta manual, paso 1: documentos del empleado (opcional). Se arrastran todos
// juntos; cada uno se sube, la IA lo identifica y extrae nombre, CURP, RFC y NSS
// (analizar_documentos_empleado, uno por archivo). Estados del diseño: subiendo,
// analizando, listo ("Identificado como …"), error (Reintentar / Ignorar) e
// inconsistencia (Reemplazar / Ignorar). Diseño: plataforma.dc.html, emfS1 (~4228–4262).
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { AlertTriangle, Check, FileText, FileUp, Info, Loader2, RotateCw, Sparkles, Trash2, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { avisar } from "@/components/contratistas/ui";
import { subirArchivo } from "@/services/contratistas/analisis";
import { analizarDocumentosEmpleado } from "@/services/contratistas";
import type { Archivo } from "@/types/contratistas";
import {
  ACEPTA_DOCUMENTOS, DOCUMENTOS_SUGERIDOS, MAX_DOCUMENTOS, MAX_MB_DOCUMENTO, conArticulo, errorDocumento, etiquetaTipo, inconsistencia,
  type CampoIA, type TipoDocumentoEmpleado,
} from "./altaEmpleado";

export interface DocAlta {
  id: string;
  file: File;
  estado: "subiendo" | "analizando" | "listo" | "error" | "inconsistencia";
  pct: number;
  archivo?: Archivo;
  tipo?: TipoDocumentoEmpleado;
  datos?: Partial<Record<CampoIA, string>>;
  /** Texto del error o de la inconsistencia. */
  aviso?: string;
  /** Se cargó sin usar lo que leyó la IA (Ignorar). */
  sinDatos?: boolean;
}

const cuantosDatos = (d?: Partial<Record<CampoIA, string>>) => Object.values(d ?? {}).filter(Boolean).length;

/**
 * Estado y acciones de los documentos del alta. `onDatos` recibe lo que la IA leyó de
 * cada documento aceptado, para prellenar el paso 2.
 */
export function useDocumentosAlta(onDatos: (tipo: TipoDocumentoEmpleado | undefined, datos: Partial<Record<CampoIA, string>>) => void) {
  const [docs, setDocs] = useState<DocAlta[]>([]);
  const [alertas, setAlertas] = useState<string[]>([]);
  const ref = useRef<DocAlta[]>([]);
  const ctrl = useRef(new Map<string, AbortController>());
  const alDatos = useRef(onDatos);
  alDatos.current = onDatos;
  ref.current = docs;

  useEffect(() => () => ctrl.current.forEach((c) => c.abort()), []);

  const poner = useCallback((id: string, p: Partial<DocAlta>) => {
    setDocs((ds) => ds.map((d) => (d.id === id ? { ...d, ...p } : d)));
  }, []);

  const analizar = useCallback(
    async (id: string, archivo: Archivo) => {
      poner(id, { estado: "analizando", aviso: undefined });
      try {
        const r = await analizarDocumentosEmpleado([archivo]);
        if (!ref.current.some((d) => d.id === id)) return; // lo quitaron mientras leía
        const leido = r.documentos[0];
        if (r.alertas?.length) setAlertas((a) => [...new Set([...a, ...r.alertas])]);
        if (!leido || leido.estado !== "ok") {
          poner(id, { estado: "error", aviso: leido?.error || "La IA no pudo leer el documento." });
          return;
        }
        const datos = leido.datos ?? r.sugerido ?? {};
        const previos = ref.current.filter((d) => d.id !== id && d.estado === "listo" && !d.sinDatos);
        const aviso = inconsistencia(datos, leido.tipo, previos);
        if (aviso) {
          poner(id, { estado: "inconsistencia", tipo: leido.tipo, datos, aviso });
          return;
        }
        poner(id, { estado: "listo", tipo: leido.tipo, datos });
        alDatos.current(leido.tipo, datos);
        avisar(`Se cargó ${conArticulo(leido.tipo)}`);
      } catch {
        if (ref.current.some((d) => d.id === id)) poner(id, { estado: "error", aviso: "No se pudo analizar el documento." });
      }
    },
    [poner],
  );

  const procesar = useCallback(
    async (d: DocAlta) => {
      const ac = new AbortController();
      ctrl.current.set(d.id, ac);
      try {
        const s = await subirArchivo(d.file, (pct) => poner(d.id, { pct }), ac.signal);
        const archivo = { name: s.name, file_url: s.file_url };
        poner(d.id, { archivo, pct: 100 });
        await analizar(d.id, archivo);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        poner(d.id, { estado: "error", aviso: "No se pudo subir el archivo." });
      } finally {
        ctrl.current.delete(d.id);
      }
    },
    [analizar, poner],
  );

  const agregar = (files: File[]) => {
    const lugar = MAX_DOCUMENTOS - ref.current.length;
    if (lugar <= 0) return avisar(`Puedes subir hasta ${MAX_DOCUMENTOS} documentos por empleado`, "error");
    const nuevos: DocAlta[] = [];
    for (const file of files.slice(0, lugar)) {
      const error = errorDocumento(file);
      if (error) {
        avisar(`${file.name}: ${error}`, "error");
        continue;
      }
      nuevos.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, file, estado: "subiendo", pct: 0 });
    }
    if (files.length > lugar) avisar(`Solo se agregaron ${lugar} documentos: el máximo es ${MAX_DOCUMENTOS}`, "error");
    if (!nuevos.length) return;
    setDocs((ds) => [...ds, ...nuevos]);
    nuevos.forEach(procesar);
  };

  const quitar = (id: string) => {
    ctrl.current.get(id)?.abort();
    setDocs((ds) => ds.filter((d) => d.id !== id));
  };

  const reintentar = (d: DocAlta) => (d.archivo ? analizar(d.id, d.archivo) : (poner(d.id, { estado: "subiendo", pct: 0, aviso: undefined }), procesar(d)));

  /** Se queda el archivo, sin sus datos. */
  const ignorar = (d: DocAlta) => {
    if (!d.archivo) return quitar(d.id);
    poner(d.id, { estado: "listo", sinDatos: true, aviso: undefined });
    avisar(d.tipo ? `Se cargó ${conArticulo(d.tipo)} sin sus datos` : "Se cargó el documento sin sus datos");
  };

  const ocupado = docs.some((d) => d.estado === "subiendo" || d.estado === "analizando");
  return { docs, alertas, agregar, quitar, reintentar, ignorar, ocupado };
}

export type DocumentosAltaApi = ReturnType<typeof useDocumentosAlta>;

/** Chip de "Documentos sugeridos": vacío, procesando, cargado, con error o inconsistencia. */
function ChipSugerido({ etiqueta, ayuda, estado }: { etiqueta: string; ayuda: string; estado: "vacio" | "proceso" | "listo" | "error" | "inconsistencia" }) {
  return (
    <span
      title={ayuda}
      className={cn(
        "inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full py-0 pl-1.5 pr-3 text-[11px] font-medium",
        estado === "listo" && "bg-green-50 text-green-700 shadow-[inset_0_0_0_1px_theme(colors.green.200)]",
        estado === "error" && "bg-red-50 text-red-700 shadow-[inset_0_0_0_1px_theme(colors.red.200)]",
        estado === "inconsistencia" && "bg-amber-50 text-amber-700 shadow-[inset_0_0_0_1px_theme(colors.amber.200)]",
        (estado === "vacio" || estado === "proceso") && "bg-c10-surface text-c10-secondary shadow-[inset_0_0_0_1px_var(--c10-line)]",
      )}
    >
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-full [&_svg]:size-3",
          estado === "listo" ? "bg-green-600 text-white" : estado === "error" ? "bg-red-600 text-white" : estado === "inconsistencia" ? "bg-amber-500 text-white" : "shadow-[inset_0_0_0_1.5px_var(--c10-line)]",
        )}
      >
        {estado === "listo" && <Check strokeWidth={3} />}
        {estado === "error" && <X strokeWidth={3} />}
        {estado === "inconsistencia" && <AlertTriangle strokeWidth={2.5} />}
        {estado === "proceso" && <Loader2 className="animate-spin text-c10-acc" />}
      </span>
      {etiqueta}
    </span>
  );
}

export function DocumentosAlta({ api }: { api: DocumentosAltaApi }) {
  const { docs, agregar, quitar, reintentar, ignorar } = api;
  const input = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);

  const estadoTipo = (tipo: TipoDocumentoEmpleado) => {
    const d = docs.find((x) => x.tipo === tipo);
    if (!d) return "vacio" as const;
    if (d.estado === "listo") return "listo" as const;
    if (d.estado === "error" || d.estado === "inconsistencia") return d.estado;
    return "proceso" as const;
  };
  const cargados = DOCUMENTOS_SUGERIDOS.filter((s) => estadoTipo(s.tipo) === "listo").length;
  const elegir = () => {
    if (input.current) {
      input.current.value = "";
      input.current.click();
    }
  };
  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
    agregar(Array.from(e.dataTransfer.files));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[.04em] text-c10-label">
          Documentos sugeridos <span className="ml-1 font-normal normal-case tracking-normal text-c10-meta">{cargados} de {DOCUMENTOS_SUGERIDOS.length}</span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {DOCUMENTOS_SUGERIDOS.map((s) => <ChipSugerido key={s.tipo} etiqueta={s.etiqueta} ayuda={s.ayuda} estado={estadoTipo(s.tipo)} />)}
        </div>
      </div>

      <input ref={input} type="file" multiple hidden accept={ACEPTA_DOCUMENTOS} onChange={(e) => agregar(Array.from(e.target.files ?? []))} />
      <div
        role="button"
        tabIndex={0}
        aria-label="Subir documentos del empleado"
        onClick={elegir}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), elegir())}
        onDragOver={(e) => { e.preventDefault(); setEncima(true); }}
        onDragLeave={() => setEncima(false)}
        onDrop={soltar}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-7 text-center outline-none transition-colors duration-150 focus-visible:border-c10-acc",
          encima ? "border-c10-acc bg-c10-acc-s" : "border-c10-acc-b bg-c10-surface hover:bg-c10-acc-s",
        )}
      >
        <span className="relative flex size-12 items-center justify-center rounded-full bg-c10-acc-l text-c10-acc [&_svg]:size-6">
          <FileUp />
          <Sparkles className="absolute -right-1 -top-1 !size-4 text-c10-acc" />
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-c10-title">Arrastra aquí los documentos del empleado</span>
          <span className="text-[13px] text-c10-meta">Súbelos todos juntos, en cualquier orden. La IA identifica cada uno y extrae sus datos.</span>
        </span>
        <span className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-c10-acc px-3.5 text-sm font-semibold text-white [&_svg]:size-4">
          <Upload />Seleccionar archivos
        </span>
        <span className="text-xs text-c10-faint">PDF o JPG · Máximo {MAX_MB_DOCUMENTO} MB por archivo</span>
      </div>

      {!!docs.length && (
        <ul className="flex flex-col gap-2.5">
          {docs.map((d) => (
            <li key={d.id}>
              <FilaDocumento d={d} onQuitar={() => quitar(d.id)} onReintentar={() => reintentar(d)} onIgnorar={() => ignorar(d)} onReemplazar={() => { quitar(d.id); elegir(); }} />
            </li>
          ))}
        </ul>
      )}

      <p className="m-0 flex items-start gap-2 text-[13px] leading-snug text-c10-meta [&_svg]:mt-px [&_svg]:size-4 [&_svg]:shrink-0">
        <Info />Sube los documentos del empleado y la IA completará sus datos. Este paso es opcional.
      </p>
    </div>
  );
}

function FilaDocumento({
  d, onQuitar, onReintentar, onIgnorar, onReemplazar,
}: { d: DocAlta; onQuitar: () => void; onReintentar: () => void; onIgnorar: () => void; onReemplazar: () => void }) {
  const Quitar = ({ titulo }: { titulo: string }) => (
    <button type="button" onClick={onQuitar} title={titulo} aria-label={titulo} className="flex size-6 shrink-0 items-center justify-center rounded-md text-c10-meta transition-colors hover:text-red-600 [&_svg]:size-3.5">
      {d.estado === "subiendo" ? <X /> : <Trash2 />}
    </button>
  );
  const nombre = <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-c10-title" title={d.file.name}>{d.file.name}</span>;

  if (d.estado === "subiendo")
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-c10-panel p-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-c10-acc text-white [&_svg]:size-4"><FileUp /></span>
          {nombre}
          <span className="text-xs tabular-nums text-c10-meta">{d.pct}%</span>
          <Quitar titulo="Cancelar carga" />
        </div>
        <span className="h-1 overflow-hidden rounded-full bg-c10-line"><span className="block h-full rounded-full bg-c10-acc transition-[width] duration-150" style={{ width: `${d.pct}%` }} /></span>
      </div>
    );

  if (d.estado === "analizando")
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-c10-acc-s p-3 shadow-[inset_0_0_0_1px_var(--c10-acc-b)]">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-c10-acc text-white [&_svg]:size-4"><Sparkles /></span>
          {nombre}
          <Quitar titulo="Quitar archivo" />
        </div>
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-c10-acc-h [&_svg]:size-3.5"><Loader2 className="animate-spin" />Analizando con IA</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-c10-meta">
          <span>Identificando documento</span>
          <span>Extrayendo datos</span>
        </span>
      </div>
    );

  if (d.estado === "error" || d.estado === "inconsistencia") {
    const esError = d.estado === "error";
    return (
      <div role="alert" className={cn("flex flex-col gap-2.5 rounded-xl p-3", esError ? "bg-red-50 shadow-[inset_0_0_0_1px_theme(colors.red.200)]" : "bg-amber-50 shadow-[inset_0_0_0_1px_theme(colors.amber.200)]")}>
        <div className="flex items-start gap-2.5">
          <AlertTriangle className={cn("mt-0.5 size-4 shrink-0", esError ? "text-red-600" : "text-amber-600")} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className={cn("text-[13px] font-semibold", esError ? "text-red-700" : "text-amber-800")}>
              {esError ? "No se pudo analizar el documento" : "Se detectaron inconsistencias"}
            </span>
            <span className="truncate text-xs text-c10-secondary" title={d.file.name}>{d.file.name}</span>
            {d.aviso && <span className="text-xs text-c10-secondary">{d.aviso}</span>}
          </span>
          <Quitar titulo="Quitar archivo" />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onIgnorar} className="h-8 rounded-lg px-3 text-[13px] font-semibold text-c10-secondary transition-colors hover:bg-white/60">Ignorar</button>
          <button
            type="button"
            onClick={esError ? onReintentar : onReemplazar}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-c10-surface px-3 text-[13px] font-semibold text-c10-title shadow-[0_0_0_1px_var(--c10-line)] transition-colors hover:bg-c10-panel [&_svg]:size-3.5"
          >
            {esError ? <><RotateCw />Reintentar</> : <><Upload />Reemplazar</>}
          </button>
        </div>
      </div>
    );
  }

  const n = cuantosDatos(d.datos);
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-c10-panel p-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-c10-surface text-c10-secondary shadow-[0_0_0_1px_var(--c10-line)] [&_svg]:size-4"><FileText /></span>
      <span className="flex min-w-0 flex-1 flex-col">
        {nombre}
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-c10-meta">
          {d.tipo && <span>Identificado como {etiquetaTipo(d.tipo)}</span>}
          {d.sinDatos ? <span>Sin análisis</span> : n > 0 && <span className="inline-flex items-center gap-1 text-c10-acc-h [&_svg]:size-3"><Sparkles />{n === 1 ? "1 dato extraído" : `${n} datos extraídos`}</span>}
        </span>
      </span>
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-c10-acc text-white [&_svg]:size-3.5"><Check strokeWidth={3} /></span>
      <Quitar titulo="Quitar archivo" />
    </div>
  );
}
