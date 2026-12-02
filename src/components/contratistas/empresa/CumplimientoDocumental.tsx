"use client";
// ME-07 · Cumplimiento documental de Mi empresa: matriz obligación × periodo por
// periodicidad, vista por vigencia, Subir acuse con OCR, Generar cumplimiento (ZIP),
// descarga masiva y, en el popover, la pestaña Aprobación por cliente (MX-02).
// Ficha: lkf-claude, contratistas_me07_cumplimiento.md. Diseño: plataforma.dc.html,
// cmTab (~3019–3142) y cmVals (~6127). Datos: ME-07-B (cumplimiento_sdk.py).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Download, ExternalLink, Eye, FileArchive, RotateCw, Trash2, Upload } from "lucide-react";
import {
  Boton, BotonFlotante, BotonIcono, ChipEstado, EstadoVacio, Modal, ModalConfirmar, Paginacion, Selector, Tabla, avisar, tipoVacio, useTabla,
} from "@/components/contratistas/ui";
import { Matriz, fmtPct, type MatrizColumna, type MatrizFila } from "@/components/contratistas/matriz";
import { AprobacionCliente, PanelDocumento } from "@/components/contratistas/documento";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import {
  deleteDocumento, descargarCumplimiento, generarCumplimiento, getCumplimientoDocumental, getDocumento,
} from "@/services/contratistas";
import type {
  CeldaDocumental, CumplimientoGenerado, ObligacionDocumental, PestanaPeriodo, PestanaVigencia,
} from "@/types/contratistas";
import { urlSegura } from "@/components/contratistas/sesiones/sesiones";
import { ModalAcuse, type InicialAcuse } from "./ModalAcuse";
import {
  CLAVE_CUMPLIMIENTO, CON_DOCUMENTO, TONO_ESTADO, celdaMotor, ejercicios, esCuatrimestral, esPeriodica, etiquetaPeriodo, periodoLargo,
} from "./cumplimiento";

type FilaVigencia = PestanaVigencia["filas"][number];

export function CumplimientoDocumental() {
  const qc = useQueryClient();
  const hoy = new Date().getFullYear();
  const [anio, setAnio] = useState(hoy);
  const q0 = useQuery({ queryKey: [...CLAVE_CUMPLIMIENTO, anio], queryFn: () => getCumplimientoDocumental(anio) });
  const datos = q0.data;

  const [tabSel, setTabSel] = useState<string | null>(null);
  const tab = datos?.pestanas.find((t) => t.pestana === tabSel) ?? datos?.pestanas[0];

  const [acuse, setAcuse] = useState<InicialAcuse | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [eliminar, setEliminar] = useState<FilaVigencia | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [generado, setGenerado] = useState<(CumplimientoGenerado & { titulo: string }) | null>(null);
  const [descargar, setDescargar] = useState(false);

  const refrescar = useCallback(() => {
    qc.invalidateQueries({ queryKey: CLAVE_CUMPLIMIENTO });
    qc.invalidateQueries({ queryKey: ["contratistas", "documentos"] });
  }, [qc]);

  const docQ = useQuery({ queryKey: ["contratistas", "documento", docId], queryFn: () => getDocumento(docId!), enabled: !!docId });

  const elegirTab = (t: PestanaPeriodo | PestanaVigencia) => {
    setTabSel(t.pestana);
    if (t.pestana === "Cuatrimestrales") {
      avisar("Si no tuviste contratos ni operaciones en el cuatrimestre, presenta el ICSOE y el SISUB en ceros para evitar multas.", "info");
    }
  };

  const generar = useCallback(async (r: ObligacionDocumental, col: { clave: string; inicio: string; fin: string }) => {
    try {
      const g = await generarCumplimiento(r.id, col.clave);
      setGenerado({ ...g, titulo: `${r.nombre} · ${periodoLargo(col)}` });
    } catch (e) {
      avisar(`No se pudo generar el cumplimiento: ${(e as Error).message}`);
    }
  }, []);

  const borrar = async () => {
    if (!eliminar?.documento) return;
    setEliminando(true);
    try {
      await deleteDocumento(eliminar.documento.id);
      avisar("Se eliminó el documento");
      refrescar();
      setEliminar(null);
    } catch (e) {
      avisar(`No se pudo eliminar el documento: ${(e as Error).message}`);
    } finally {
      setEliminando(false);
    }
  };

  const cabecera = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <h2 className="m-0 text-xl font-semibold tracking-[-0.02em] text-c10-title">Cumplimiento documental</h2>
        {tab && <span className="text-sm font-medium tabular-nums text-c10-meta">{fmtPct(tab.cumplimiento_pct)}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Selector
          compacto etiqueta="Ejercicio" valor={String(anio)} onCambio={(v) => setAnio(Number(v))}
          opciones={ejercicios(hoy).map((a) => ({ valor: String(a), etiqueta: `Ejercicio ${a}` }))}
        />
        <Boton variante="contorno" icono={<Download />} onClick={() => setDescargar(true)} disabled={!datos?.pestanas.length}>
          Descargar Cumplimiento
        </Boton>
      </div>
    </div>
  );

  const pestanas = datos && datos.pestanas.length > 0 && (
    <div role="tablist" aria-label="Periodicidad" className="flex max-w-full overflow-x-auto rounded-lg bg-c10-surface ring-1 ring-c10-line">
      {datos.pestanas.map((t, i) => {
        const on = t.pestana === tab?.pestana;
        return (
          <button key={t.pestana} type="button" role="tab" aria-selected={on} onClick={() => elegirTab(t)}
            className={`flex h-10 shrink-0 items-center gap-2 whitespace-nowrap px-4 text-sm transition-colors ${i ? "border-l border-c10-line" : ""} ${
              on ? "bg-c10-acc font-semibold text-white" : "font-medium text-c10-secondary hover:bg-c10-sunken"}`}>
            {t.pestana}
            {t.pendientes > 0 && (
              <span title={`${t.pendientes} pendientes`}
                className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${on ? "bg-white/25 text-white" : "bg-red-100 text-red-700"}`}>
                {t.pendientes}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  let cuerpo;
  if (q0.isLoading) {
    cuerpo = <div className="flex min-h-[240px] items-center justify-center rounded-xl bg-c10-surface text-sm text-c10-meta ring-1 ring-c10-line">Cargando…</div>;
  } else if (q0.error || !tab) {
    cuerpo = (
      <div className="rounded-xl bg-c10-surface ring-1 ring-c10-line">
        <EstadoVacio
          tipo={tipoVacio({ error: q0.error })}
          titulo={q0.error ? undefined : "Sin obligaciones de empresa"}
          texto={q0.error ? undefined : "No hay requerimientos de ámbito Empresa que aplicar. Se dan de alta en Configuración."}
          accion={q0.error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q0.refetch()}>Reintentar</Boton> : undefined}
        />
      </div>
    );
  } else if (esPeriodica(tab)) {
    cuerpo = <MatrizPeriodo key={`${tab.pestana}-${anio}`} tab={tab} anio={anio} onVer={setDocId} onSubir={setAcuse} onGenerar={generar} />;
  } else {
    cuerpo = <TablaVigencia key={tab.pestana} tab={tab} onVer={setDocId} onSubir={setAcuse} onEliminar={setEliminar} />;
  }

  return (
    <div className="flex flex-col gap-4">
      {cabecera}
      {pestanas}
      {cuerpo}

      {datos && <BotonFlotante etiqueta="Subir acuse" icono={<Upload />} onClick={() => setAcuse({})} />}

      <ModalAcuse abierto={!!acuse} onCerrar={() => setAcuse(null)} datos={datos} inicial={acuse ?? undefined} onGuardado={refrescar} />

      <PanelDocumento
        abierto={!!docId} documento={docQ.data ?? null} cargando={docQ.isLoading} variante="cumplimiento"
        onCerrar={() => setDocId(null)}
        onCambio={(d) => { qc.setQueryData(["contratistas", "documento", d.id], d); refrescar(); }}
      />

      <ModalConfirmar
        abierto={!!eliminar} onCancelar={() => !eliminando && setEliminar(null)} onConfirmar={borrar}
        titulo="¿Eliminar documento?" etiqueta="Eliminar" peligro cargando={eliminando}
        descripcion="Solo se puede eliminar si ningún cliente lo ha aprobado; si ya lo aprobaron, sube una versión nueva."
        elemento={eliminar ? `${eliminar.documento?.folio} · ${eliminar.requerimiento.nombre}` : undefined}
      />

      <ModalGenerado generado={generado} onCerrar={() => setGenerado(null)} />
      {datos && <ModalDescargar abierto={descargar} onCerrar={() => setDescargar(false)} anio={anio} pestanas={datos.pestanas} />}
    </div>
  );
}

/* ---------- Matriz por periodo ---------- */

function MatrizPeriodo({
  tab, anio, onVer, onSubir, onGenerar,
}: {
  tab: PestanaPeriodo;
  anio: number;
  onVer: (id: string) => void;
  onSubir: (i: InicialAcuse) => void;
  onGenerar: (r: ObligacionDocumental, col: PestanaPeriodo["columnas"][number]) => void;
}) {
  const filas = useMemo<MatrizFila[]>(
    () => tab.filas.map((f) => ({ id: f.requerimiento.id, nombre: f.requerimiento.nombre, subtitulo: f.requerimiento.plataforma || undefined })),
    [tab],
  );
  const columnas = useMemo<MatrizColumna[]>(() => tab.columnas.map((c) => ({ id: c.clave, etiqueta: etiquetaPeriodo(c) })), [tab]);
  const indice = useMemo(() => {
    const m = new Map<string, { req: ObligacionDocumental; celda: CeldaDocumental }>();
    tab.filas.forEach((f) => f.celdas.forEach((c) => m.set(`${f.requerimiento.id}|${c.clave}`, { req: f.requerimiento, celda: c })));
    return m;
  }, [tab]);
  const celda = useCallback((f: MatrizFila, c: MatrizColumna) => celdaMotor(indice.get(`${f.id}|${c.id}`)?.celda), [indice]);

  const popover = useCallback((f: MatrizFila, c: MatrizColumna, _m: unknown, cerrar: () => void) => {
    const x = indice.get(`${f.id}|${c.id}`);
    const col = tab.columnas.find((k) => k.clave === c.id);
    if (!x || !x.celda.estado || !col) return null;
    const { req: r, celda: d } = x;
    const doc = d.documento;
    const tipo = r.requiere_acuse ? "Acuse" : "Documento";
    return {
      titulo: r.nombre,
      subtitulo: r.plataforma || undefined,
      periodo: `${periodoLargo(col)} · vence ${fmtFecha(d.vence)}`,
      campos: [
        ...(doc ? [{ etiqueta: tipo, valor: `${doc.folio} · ${doc.archivo.name}` }] : []),
        ...(doc?.vigencia_inicio ? [{ etiqueta: "Fecha de emisión o presentación", valor: fmtFecha(doc.vigencia_inicio) }] : []),
      ],
      nota: d.estado === "En ceros" || doc?.en_ceros ? "Declaración en ceros: sin contratos ni operaciones en el cuatrimestre." : undefined,
      alerta: d.estado === "No entregado" ? `No se entregó antes del ${fmtFecha(d.vence)}.` : undefined,
      acciones: [
        ...(doc ? [{ etiqueta: "Ver Documento", icono: <Eye />, onClick: () => { cerrar(); onVer(doc.id); } }] : []),
        ...(esCuatrimestral(r) ? [{ etiqueta: "Generar Cumplimiento", icono: <FileArchive />, onClick: () => { cerrar(); onGenerar(r, col); } }] : []),
        {
          etiqueta: `${doc ? "Reemplazar" : "Subir"} ${tipo}`, icono: <Upload />, primaria: true,
          onClick: () => { cerrar(); onSubir({ requerimiento_id: r.id, periodo_clave: col.clave }); },
        },
      ],
      aprobacion: doc && d.estado && CON_DOCUMENTO.includes(d.estado) ? <AprobacionDeDocumento id={doc.id} /> : undefined,
    };
  }, [indice, tab, onVer, onSubir, onGenerar]);

  return (
    <Matriz
      filas={filas} columnas={columnas} celda={celda} popover={popover}
      etiquetaFila="Obligación"
      etiquetaPie={tab.pestana === "Mensuales" ? "Cumplimiento por mes" : "Cumplimiento por periodo"}
      unidadPie="obligaciones"
      nombreCsv={`cumplimiento_${tab.pestana.toLowerCase()}_${anio}`}
    />
  );
}

/** MX-02 en el popover: carga el documento completo (aprobaciones) al abrir la pestaña. */
function AprobacionDeDocumento({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["contratistas", "documento", id], queryFn: () => getDocumento(id) });
  if (q.isLoading) return <span className="text-sm text-c10-meta">Cargando…</span>;
  if (!q.data) return <span className="text-sm text-red-700">No se pudo cargar la aprobación</span>;
  return <AprobacionCliente documento={q.data} />;
}

/* ---------- Por vigencia / Sin vencimiento ---------- */

function TablaVigencia({
  tab, onVer, onSubir, onEliminar,
}: {
  tab: PestanaVigencia;
  onVer: (id: string) => void;
  onSubir: (i: InicialAcuse) => void;
  onEliminar: (f: FilaVigencia) => void;
}) {
  const columnas = useMemo<ColumnDef<FilaVigencia, unknown>[]>(
    () => [
      {
        id: "cumplimiento", header: "Cumplimiento", accessorFn: (f) => f.requerimiento.nombre, meta: { principal: true },
        cell: ({ row: { original: f } }) => (
          <span className="flex min-w-0 flex-col gap-px">
            <span className="truncate font-semibold text-c10-title" title={f.requerimiento.nombre}>{f.requerimiento.nombre}</span>
            {f.documento && <span className="truncate text-xs text-c10-faint">{f.documento.folio} · {f.documento.archivo.name}</span>}
          </span>
        ),
      },
      {
        id: "vigencia", header: "Vigencia", accessorFn: (f) => f.documento?.vigencia_fin ?? "", meta: { minimo: 160 },
        cell: ({ row: { original: f } }) =>
          tab.pestana === "Sin vencimiento" ? <span className="text-c10-meta">Sin vencimiento</span>
            : f.documento?.vigencia_fin ? <span className="tabular-nums">Vence {fmtFecha(f.documento.vigencia_fin)}</span>
              : <span className="text-c10-faint">—</span>,
      },
      {
        id: "estatus", header: "Estatus", accessorFn: (f) => f.estado, meta: { minimo: 150 },
        cell: ({ row: { original: f } }) => <ChipEstado texto={f.estado} tono={TONO_ESTADO[f.estado]} />,
      },
    ],
    [tab.pestana],
  );
  const tabla = useTabla({ datos: tab.filas, columnas, getId: (f) => f.requerimiento.id, porPagina: 25 });
  return (
    <div className="flex flex-col gap-4">
      <Tabla
        tabla={tabla} fijarPrincipal anchoPrincipal={320} claveAncho="cumplimiento-vigencia" vacio={<EstadoVacio tipo="sin-registros" />}
        nombreFila={(f) => f.requerimiento.nombre}
        acciones={(f) => (
          <>
            {f.documento && <BotonIcono titulo="Ver documento" icono={<Eye />} enTabla onClick={() => onVer(f.documento!.id)} />}
            <BotonIcono titulo={f.documento ? "Reemplazar" : "Subir"} icono={<Upload />} enTabla onClick={() => onSubir({ requerimiento_id: f.requerimiento.id })} />
            {f.documento && <BotonIcono titulo="Eliminar" icono={<Trash2 />} enTabla peligro onClick={() => onEliminar(f)} />}
          </>
        )}
      />
      <Paginacion tabla={tabla} />
    </div>
  );
}

/* ---------- Generar cumplimiento (ZIP) ---------- */

function ModalGenerado({ generado: g, onCerrar }: { generado: (CumplimientoGenerado & { titulo: string }) | null; onCerrar: () => void }) {
  // Solo http(s): plataforma_url la captura un usuario en CF-01.
  const zip = urlSegura(g?.archivo.file_url);
  const plataforma = urlSegura(g?.plataforma_url);
  return (
    <Modal abierto={!!g} onCerrar={onCerrar} titulo="Cumplimiento generado" descripcion={g?.titulo} ancho={480}
      pie={<Boton onClick={onCerrar}>Listo</Boton>}>
      {g && (
        <>
          <p className="m-0 text-sm text-c10-secondary">
            {g.en_ceros
              ? "Declaración en ceros: los archivos dicen SIN INFORMACION."
              : `Incluye ${g.contratos} ${g.contratos === 1 ? "contrato" : "contratos"} y ${g.trabajadores} ${g.trabajadores === 1 ? "trabajador" : "trabajadores"}.`}
          </p>
          <a href={zip} target="_blank" rel="noreferrer" download={g.archivo.name}
            className="flex items-center gap-2.5 rounded-lg bg-c10-sunken px-3 py-2.5 text-sm font-medium text-c10-title hover:ring-1 hover:ring-c10-acc">
            <FileArchive className="size-4 shrink-0 text-c10-acc" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{g.archivo.name}</span>
            <Download className="size-4 shrink-0 text-c10-acc" aria-hidden />
          </a>
          <p className="m-0 text-sm text-c10-meta">
            Súbelo en la plataforma {g.plataforma}
            {plataforma && (
              <> (<a href={plataforma} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-c10-acc hover:underline">
                {plataforma.replace(/^https?:\/\//, "").replace(/\/$/, "")}<ExternalLink className="size-3" aria-hidden /></a>)</>
            )}
            {" "}y después sube aquí el acuse.
          </p>
        </>
      )}
    </Modal>
  );
}

/* ---------- Descargar cumplimiento (masivo) ---------- */

function ModalDescargar({
  abierto, onCerrar, anio, pestanas,
}: { abierto: boolean; onCerrar: () => void; anio: number; pestanas: (PestanaPeriodo | PestanaVigencia)[] }) {
  const [sel, setSel] = useState<string[]>([]);
  const [bajando, setBajando] = useState(false);
  useEffect(() => { if (abierto) setSel(pestanas.map((t) => t.pestana)); }, [abierto, pestanas]);
  const todas = sel.length === pestanas.length;
  const alternar = (p: string) => setSel((s) => (s.includes(p) ? s.filter((x) => x !== p) : [...s, p]));
  const bajar = async () => {
    if (!sel.length) return avisar("No hay periodicidades seleccionadas");
    setBajando(true);
    try {
      const r = await descargarCumplimiento(anio, todas ? undefined : sel);
      const url = urlSegura(r.archivo.file_url);
      if (url) window.open(url, "_blank", "noopener");
      avisar(`Se generó la descarga con ${r.documentos} ${r.documentos === 1 ? "documento" : "documentos"}`);
      onCerrar();
    } catch (e) {
      avisar(`No se pudo descargar el cumplimiento: ${(e as Error).message}`);
    } finally {
      setBajando(false);
    }
  };
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Descargar cumplimiento" ancho={460}
      descripcion={`Ejercicio ${anio}. ZIP con los archivos y un resumen en Excel.`}
      onGuardar={bajar} etiquetaGuardar="Descargar" guardando={bajando}>
      <span className="text-sm font-medium text-c10-title">Periodicidades</span>
      <div className="flex flex-col gap-2">
        {pestanas.map((t) => {
          const on = sel.includes(t.pestana);
          return (
            <label key={t.pestana} className="flex cursor-pointer items-center gap-2.5 text-sm text-c10-title">
              <input type="checkbox" checked={on} onChange={() => alternar(t.pestana)} className="size-4 accent-[var(--c10-acc)]" />
              <span className="flex-1">{t.pestana}</span>
              <span className="text-xs tabular-nums text-c10-meta">{t.filas.length} {t.filas.length === 1 ? "obligación" : "obligaciones"}</span>
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
