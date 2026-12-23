"use client";
// ME-07 · Cumplimiento documental de Mi empresa: matriz obligación × periodo por
// periodicidad, vista por vigencia, Subir acuse con OCR, Generar cumplimiento (ZIP),
// descarga masiva y, en el popover, la pestaña Aprobación por cliente (MX-02).
// Ficha: lkf-claude, contratistas_me07_cumplimiento.md. Diseño: plataforma.dc.html,
// cmTab (~3019–3142) y cmVals (~6127). Datos: ME-07-B (cumplimiento_sdk.py).
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Download, ExternalLink, Eye, FileArchive, FileCheck, FileDown, FileMinus, RotateCw, Trash2, Upload } from "lucide-react";
import {
  Boton, BotonFlotante, BotonIcono, Buscador, ChipEstado, EstadoVacio, Modal, ModalConfirmar, Paginacion, SelectorVista, Tabla, avisar, tipoVacio, useTabla,
} from "@/components/contratistas/ui";
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import { normal } from "@/components/contratistas/filtros";
import { Matriz, SelectorPeriodo, type MatrizColumna, type MatrizFila } from "@/components/contratistas/matriz";
import { nombreCortoDoc } from "@/lib/contratistas/matriz";
import { AprobacionDeDocumento, PanelDocumento } from "@/components/contratistas/documento";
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
  const tabActiva = datos?.pestanas.find((t) => t.pestana === tabSel) ?? datos?.pestanas[0];
  // Filtros de las filas de la pestaña (Claude Design): el buscador de la cabecera ("Buscar
  // obligación") y, en las matrices por periodo, los chips Con acuse / Sin acuse.
  const [q, setQ] = useState("");
  const [filtroAcuse, setFiltroAcuse] = useState<FiltroAcuse | null>(null);
  const { tab, cuentaAcuse } = useMemo(() => {
    const t = normal(q.trim());
    const conAcuse = (f: { requerimiento: ObligacionDocumental }) => !!f.requerimiento.requiere_acuse;
    const coincide = (f: { requerimiento: ObligacionDocumental }) => !t || normal(f.requerimiento.nombre).includes(t);
    if (!tabActiva) return { tab: tabActiva, cuentaAcuse: { si: 0, no: 0 } };
    if (!esPeriodica(tabActiva)) return { tab: { ...tabActiva, filas: tabActiva.filas.filter(coincide) }, cuentaAcuse: { si: 0, no: 0 } };
    const buscadas = tabActiva.filas.filter(coincide);
    const si = buscadas.filter(conAcuse).length;
    const filas = filtroAcuse ? buscadas.filter((f) => conAcuse(f) === (filtroAcuse === "si")) : buscadas;
    return { tab: { ...tabActiva, filas }, cuentaAcuse: { si, no: buscadas.length - si } };
  }, [tabActiva, q, filtroAcuse]);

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

  // Barra de la tarjeta (Claude Design): ejercicio a la izquierda; descarga masiva y pestañas
  // de periodicidad con su contador de pendientes a la derecha. Solo salen las periodicidades
  // con obligaciones (ficha ME-07), en el orden del back.
  const encabezado = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <SelectorPeriodo anio={anio} anioActual={hoy} onAnio={setAnio} anios={ejercicios(hoy)} />
      {datos && datos.pestanas.length > 0 && (
        <div className="ml-auto flex max-w-full items-center gap-3">
          <button type="button" onClick={() => setDescargar(true)} title="Descarga de cumplimiento masivo" aria-label="Descarga de cumplimiento masivo"
            className="grid size-10 shrink-0 place-items-center rounded-lg border border-c10-line bg-c10-surface text-c10-label transition-colors duration-150 hover:border-c10-acc hover:text-c10-acc">
            <FileDown className="size-[18px]" aria-hidden />
          </button>
          <div role="tablist" aria-label="Periodicidad"
            className="flex h-10 max-w-full overflow-x-auto overflow-y-hidden rounded-lg border border-c10-line bg-c10-surface [scrollbar-width:none]">
            {datos.pestanas.map((t, i) => {
              const on = t.pestana === tab?.pestana;
              return (
                <button key={t.pestana} type="button" role="tab" aria-selected={on} onClick={() => elegirTab(t)}
                  className={`flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap px-4 text-sm transition-colors duration-150 hover:text-c10-acc ${
                    i === 0 ? "rounded-l-lg" : ""} ${i === datos.pestanas.length - 1 ? "rounded-r-lg" : ""} ${on ? "text-c10-acc" : "text-c10-secondary"}`}
                  style={{ boxShadow: on ? "inset 0 0 0 1px var(--c10-acc,#2F80ED)" : i ? "inset 1px 0 0 var(--c10-line)" : "none" }}>
                  {t.pestana}
                  {t.pendientes > 0 && (
                    <span title={`${t.pendientes} ${t.pendientes === 1 ? "pendiente" : "pendientes"}`}
                      className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold tabular-nums text-white">
                      {t.pendientes}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  let cuerpo;
  if (q0.isLoading) {
    cuerpo = (
      <div className="rounded-xl bg-c10-surface ring-1 ring-c10-line">
        <div className="border-b border-c10-line px-4 py-3">{encabezado}</div>
        <div className="flex min-h-[240px] items-center justify-center text-sm text-c10-meta">Cargando…</div>
      </div>
    );
  } else if (q0.error || !tab) {
    cuerpo = (
      <div className="rounded-xl bg-c10-surface ring-1 ring-c10-line">
        <div className="border-b border-c10-line px-4 py-3">{encabezado}</div>
        <EstadoVacio
          tipo={tipoVacio({ error: q0.error })}
          titulo={q0.error ? undefined : "Sin requerimientos de empresa"}
          texto={q0.error ? undefined : "No hay requerimientos de ámbito Empresa que aplicar. Se dan de alta en Configuración."}
          accion={q0.error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q0.refetch()}>Reintentar</Boton> : undefined}
        />
      </div>
    );
  } else if (esPeriodica(tab)) {
    cuerpo = (
      <MatrizPeriodo
        key={`${tab.pestana}-${anio}`} tab={tab} anio={anio} onVer={setDocId} onSubir={setAcuse} onGenerar={generar}
        encabezado={encabezado}
        filtroAcuse={<ChipsAcuse cuenta={cuentaAcuse} activo={filtroAcuse} onCambio={setFiltroAcuse} />}
      />
    );
  } else {
    cuerpo = <TablaVigencia key={tab.pestana} tab={tab} onVer={setDocId} onSubir={setAcuse} onEliminar={setEliminar} encabezado={encabezado} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista
        titulo="Cumplimiento documental" kpi={tab?.filas.length ?? 0} onRecargar={refrescar}
        vista={<SelectorVista vista={null} deshabilitado />}
      >
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar requerimiento" className="w-[260px]" />
      </CabeceraLista>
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
  tab, anio, onVer, onSubir, onGenerar, encabezado, filtroAcuse,
}: {
  tab: PestanaPeriodo;
  anio: number;
  encabezado: ReactNode;
  filtroAcuse: ReactNode;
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
      encabezado={encabezado} chipsIzquierda trasChips={filtroAcuse}
      etiquetaFila="Requerimiento"
      etiquetaPie={tab.pestana === "Mensuales" ? "Cumplimiento por mes" : "Cumplimiento por periodo"}
      unidadPie="requerimientos"
      nombreCsv={`cumplimiento_${tab.pestana.toLowerCase()}_${anio}`}
    />
  );
}

/* ---------- Filtro Con acuse / Sin acuse ---------- */

type FiltroAcuse = "si" | "no";

/** Chips del diseño tras los de estatus: uno a la vez, se quita al tocarlo otra vez. */
function ChipsAcuse({
  cuenta, activo, onCambio,
}: {
  cuenta: Record<FiltroAcuse, number>;
  activo: FiltroAcuse | null;
  onCambio: (a: FiltroAcuse | null) => void;
}) {
  const opciones: { k: FiltroAcuse; etiqueta: string; icono: ReactNode }[] = [
    { k: "si", etiqueta: "Con acuse", icono: <FileCheck className="size-[13px]" /> },
    { k: "no", etiqueta: "Sin acuse", icono: <FileMinus className="size-[13px]" /> },
  ];
  return (
    <div role="group" aria-label="Filtrar por acuse" className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 h-5 w-px bg-c10-line-strong" aria-hidden />
      {opciones.map(({ k, etiqueta, icono }) => {
        const on = activo === k;
        return (
          <button key={k} type="button" role="checkbox" aria-checked={on} onClick={() => onCambio(on ? null : k)}
            className={`flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full pl-[5px] pr-2 text-[13px] transition-colors duration-150 ${
              on ? "bg-c10-acc-l font-semibold text-c10-acc-h" : "font-medium text-c10-title hover:bg-c10-sunken"}`}>
            <span className={`grid size-5 place-items-center rounded-full ${k === "si" ? "bg-c10-acc-l text-c10-acc" : "bg-c10-sunken text-c10-faint"}`}>
              {icono}
            </span>
            {etiqueta}
            <span className={`grid h-[18px] min-w-[18px] place-items-center rounded-full px-[5px] text-[11px] font-bold tabular-nums ${
              on ? "bg-c10-acc text-white" : "bg-c10-acc-l text-c10-acc-h"}`}>
              {cuenta[k]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Por vigencia / Sin vencimiento ---------- */

function TablaVigencia({
  tab, onVer, onSubir, onEliminar, encabezado,
}: {
  tab: PestanaVigencia;
  encabezado: ReactNode;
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
            <span className="line-clamp-2 font-semibold leading-[1.3] text-c10-title [overflow-wrap:anywhere]" title={f.requerimiento.nombre}>{nombreCortoDoc(f.requerimiento.nombre)}</span>
            {f.documento && <span className="truncate text-xs text-c10-faint">{f.documento.folio} · {f.documento.archivo.name}</span>}
          </span>
        ),
      },
      {
        id: "vigencia", header: "Vigencia", accessorFn: (f) => f.documento?.vigencia_fin ?? "", meta: { minimo: 160 },
        cell: ({ row: { original: f } }) =>
          tab.pestana === "Sin vencimiento" ? <span className="text-c10-meta">Sin vencimiento</span>
            : f.documento?.vigencia_fin ? <span className="tabular-nums">Vence {fmtFecha(f.documento.vigencia_fin)}</span>
              : <span className="text-c10-faint">---</span>,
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
      <div className="rounded-xl bg-c10-surface px-4 py-3 ring-1 ring-c10-line">{encabezado}</div>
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
              <span className="text-xs tabular-nums text-c10-meta">{t.filas.length} {t.filas.length === 1 ? "requerimiento" : "requerimientos"}</span>
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
