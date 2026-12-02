"use client";
// ME-03 · Carga masiva de empleados: plantilla CSV, un solo archivo Excel o CSV (50 MB
// máx.), validación con IA (validar_carga_empleados) y "Cargar Empleados" solo si el
// archivo es válido; las CURP repetidas se omiten. Diseño: plataforma.dc.html,
// bkOpen (~4437–4464) y emBulkVals (~5483–5527).
import { useEffect, useRef, useState, type DragEvent } from "react";
import { AlertTriangle, Check, Download, FileSpreadsheet, FileUp, Info, Loader2, Sparkles, Trash2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { Boton, Modal, avisar } from "@/components/contratistas/ui";
import { subirArchivo } from "@/services/contratistas/analisis";
import { cargarEmpleados, validarCargaEmpleados } from "@/services/contratistas";
import type { Archivo, ResultadoCargaEmpleados, ValidacionCargaEmpleados } from "@/types/contratistas";

const MAX_MB = 50;
const COLUMNAS = ["Nombre completo", "CURP", "RFC", "NSS", "Puesto"];

function descargarPlantilla() {
  const url = URL.createObjectURL(new Blob(["﻿" + COLUMNAS.join(",") + "\n"], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "Plantilla de empleados.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

type Fase = { f: "vacio" } | { f: "subiendo"; pct: number } | { f: "analizando" } | { f: "listo"; v: ValidacionCargaEmpleados } | { f: "falla"; msg: string };

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function CargaMasivaEmpleados({ onCerrar, onCargados }: { onCerrar: () => void; onCargados: (r: ResultadoCargaEmpleados) => void }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [subido, setSubido] = useState<Archivo | null>(null);
  const [fase, setFase] = useState<Fase>({ f: "vacio" });
  const [cargando, setCargando] = useState(false);
  const [encima, setEncima] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const quitar = () => {
    ctrl.current?.abort();
    setArchivo(null);
    setSubido(null);
    setFase({ f: "vacio" });
  };

  const tomar = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (files.length > 1) avisar("Sube un solo archivo con todos los empleados", "error");
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return avisar("El archivo debe ser Excel o CSV", "error");
    if (file.size > MAX_MB * 1024 * 1024) return avisar(`El archivo pesa más de ${MAX_MB} MB`, "error");
    ctrl.current?.abort();
    const ac = (ctrl.current = new AbortController());
    setArchivo(file);
    setSubido(null);
    setFase({ f: "subiendo", pct: 0 });
    try {
      const s = await subirArchivo(file, (pct) => setFase({ f: "subiendo", pct }), ac.signal);
      const a = { name: s.name, file_url: s.file_url };
      setSubido(a);
      setFase({ f: "analizando" });
      const v = await validarCargaEmpleados(a);
      if (!ac.signal.aborted) setFase({ f: "listo", v });
    } catch (err) {
      if ((err as Error)?.name === "AbortError" || ac.signal.aborted) return;
      setFase({ f: "falla", msg: err instanceof Error && err.message ? err.message : "No se pudo leer el archivo" });
    }
  };

  const valido = fase.f === "listo" && fase.v.valido && !fase.v.errores.length && fase.v.por_cargar > 0;

  const cargar = async () => {
    if (!valido || !subido) return;
    setCargando(true);
    try {
      const r = await cargarEmpleados(subido);
      const partes = [r.creados.length === 1 ? "Se cargó 1 empleado" : `Se cargaron ${r.creados.length} empleados`];
      if (r.omitidos.length) partes.push(plural(r.omitidos.length, "omitido por CURP repetida", "omitidos por CURP repetida"));
      avisar(partes.join(" · "));
      if (r.fallidos.length) avisar(`${plural(r.fallidos.length, "fila no se pudo cargar", "filas no se pudieron cargar")}: ${r.fallidos.map((x) => `fila ${x.fila}`).join(", ")}`, "error");
      onCargados(r);
    } catch (err) {
      avisar(err instanceof Error && err.message ? err.message : "No se pudieron cargar los empleados", "error");
    } finally {
      setCargando(false);
    }
  };

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
    tomar(Array.from(e.dataTransfer.files));
  };
  const cerrar = () => !cargando && onCerrar();

  const FilaArchivo = ({ rojo }: { rojo?: boolean }) => (
    <div title={archivo?.name} className="flex h-12 min-w-0 items-center gap-2.5 rounded-[20px] bg-c10-sunken p-2">
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-white [&_svg]:size-4", rojo ? "bg-red-600" : "bg-c10-acc")}><FileSpreadsheet /></span>
      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-c10-title">{archivo?.name}</span>
      <button type="button" onClick={quitar} title="Quitar archivo" aria-label="Quitar archivo" className="flex size-8 shrink-0 items-center justify-center rounded-full text-c10-meta transition-colors hover:text-red-600 [&_svg]:size-4">
        <Trash2 />
      </button>
    </div>
  );

  return (
    <Modal
      abierto
      onCerrar={cerrar}
      ancho={560}
      titulo="Carga masiva de empleados"
      descripcion="Empleados con historial"
      pie={
        <>
          <Boton variante="cancelar" flex onClick={cerrar} disabled={cargando}>Cancelar</Boton>
          <Boton flex onClick={cargar} disabled={!valido || cargando} icono={cargando ? <Loader2 className="animate-spin" /> : undefined}>Cargar Empleados</Boton>
        </>
      }
    >
      {fase.f === "vacio" && (
        <label
          onDragOver={(e) => { e.preventDefault(); setEncima(true); }}
          onDragLeave={() => setEncima(false)}
          onDrop={soltar}
          aria-label="Subir archivo de empleados"
          className={cn(
            "flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors duration-150 focus-within:border-c10-acc",
            encima ? "border-c10-acc bg-c10-acc-s" : "border-c10-acc-b bg-c10-surface hover:bg-c10-acc-s",
          )}
        >
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => { tomar(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          <span className="flex size-12 items-center justify-center rounded-full bg-c10-acc-l text-c10-acc [&_svg]:size-6"><FileUp /></span>
          <span className="flex flex-col gap-1">
            <span className="text-sm font-semibold text-c10-title">Arrastra aquí el archivo de empleados</span>
            <span className="text-[13px] text-c10-meta">Un empleado por fila, con las columnas de la plantilla.</span>
          </span>
          <span className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-c10-acc px-3.5 text-sm font-semibold text-white [&_svg]:size-4"><Upload />Seleccionar archivo</span>
          <span className="text-xs text-c10-faint">Excel o CSV · Máximo {MAX_MB} MB</span>
        </label>
      )}

      {fase.f === "subiendo" && (
        <div className="flex flex-col gap-2 rounded-[20px] bg-c10-sunken p-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-c10-acc text-white [&_svg]:size-4"><FileUp /></span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-c10-title">{archivo?.name}</span>
            <span className="pr-2 text-xs tabular-nums text-c10-meta">{fase.pct}%</span>
          </div>
          <span className="mx-2 mb-1 h-1 overflow-hidden rounded-full bg-c10-line"><span className="block h-full rounded-full bg-c10-acc transition-[width] duration-150" style={{ width: `${fase.pct}%` }} /></span>
        </div>
      )}

      {fase.f === "analizando" && (
        <div className="flex flex-col gap-3 rounded-xl bg-c10-acc-s p-4 shadow-[inset_0_0_0_1px_var(--c10-acc-b)]">
          <span className="flex items-center gap-2 text-sm font-semibold text-c10-acc-h [&_svg]:size-4"><Sparkles />Analizando con IA</span>
          <span className="flex flex-col gap-1.5 text-[13px] text-c10-secondary">
            <span className="flex items-center gap-2 [&_svg]:size-3.5"><Loader2 className="animate-spin text-c10-acc" />Validando columnas</span>
            <span className="flex items-center gap-2 [&_svg]:size-3.5"><Loader2 className="animate-spin text-c10-acc" />Revisando empleados</span>
          </span>
        </div>
      )}

      {fase.f === "listo" && !fase.v.errores.length && (
        <div className="flex flex-col gap-2.5">
          <span className={cn("flex items-center gap-1.5 text-sm font-semibold [&_svg]:size-4", valido ? "text-green-700" : "text-amber-700")}>
            {valido ? <Check strokeWidth={3} /> : <AlertTriangle />}
            {valido ? `Archivo válido · ${plural(fase.v.por_cargar, "empleado", "empleados")}` : "No hay empleados nuevos para cargar"}
          </span>
          <FilaArchivo />
          {!!fase.v.omitidos.length && (
            <span className="text-[13px] text-c10-meta">
              {plural(fase.v.omitidos.length, "empleado se omite", "empleados se omiten")} porque su CURP ya está registrada:{" "}
              {fase.v.omitidos.map((o) => `fila ${o.fila}`).join(", ")}.
            </span>
          )}
        </div>
      )}

      {fase.f === "listo" && !!fase.v.errores.length && (
        <div className="flex flex-col gap-2.5">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-red-600">
            <span className="size-2 rounded-full bg-red-600" />
            {plural(fase.v.errores.length, "error encontrado", "errores encontrados")}
          </span>
          <FilaArchivo rojo />
          <ul className="m-0 flex max-h-48 list-none flex-col gap-1.5 overflow-y-auto rounded-xl bg-red-50 p-3 shadow-[inset_0_0_0_1px_theme(colors.red.200)]">
            {fase.v.errores.map((e, i) => (
              <li key={`${e.fila}-${i}`} className="flex items-start gap-2 text-[13px] text-red-800 [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0">
                <AlertTriangle /><span><span className="font-semibold">Fila {e.fila}</span> · {e.mensaje}</span>
              </li>
            ))}
          </ul>
          <span className="text-[13px] text-c10-meta">Corrige el archivo y vuelve a subirlo.</span>
        </div>
      )}

      {fase.f === "falla" && (
        <div className="flex flex-col gap-2.5">
          <span role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-red-600 [&_svg]:size-4"><AlertTriangle />{fase.msg}</span>
          <FilaArchivo rojo />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-c10-panel px-3 py-2.5 text-[13px] text-c10-secondary">
        <span className="flex min-w-0 flex-1 items-start gap-2 [&_svg]:mt-px [&_svg]:size-4 [&_svg]:shrink-0"><Info />Columnas: Nombre completo, CURP, RFC, NSS y Puesto.</span>
        <Boton variante="texto" tam="sm" icono={<Download />} onClick={descargarPlantilla}>Descargar Plantilla</Boton>
      </div>
    </Modal>
  );
}
