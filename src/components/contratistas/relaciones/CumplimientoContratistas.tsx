"use client";
// MX-01 · Cumplimiento de contratistas: matriz contratista × requerimiento de empresa
// (vista general, el año resumido con el peor estado) y vista por requerimiento
// (periodos), con popover de celda, revisar documento (F0-13), aprobación por cliente
// (MX-02) y notificar incumplimientos (MX-03). Solo existe del lado contratista.
// Es la 4ª pestaña de Contratistas. Ficha: lkf-claude, contratistas_mx01_cumplimiento_contratistas.md.
// Diseño: Inicio.dc.html, ccTab (~3091): barra fija con Este año ‹ año ›, chips de estatus y, por
// requerimiento, su selector y la campana de notificar a todos. Datos: ME-15 (list_cumplimiento),
// MX-05-B (requerimientos de empresa y contratistas) y MX-03-B.
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bell, Eye, FileText, ListChecks, RotateCw } from "lucide-react";
import { Boton, BotonIcono, Buscador, EstadoVacio, Selector, tipoVacio } from "@/components/contratistas/ui";
import { ConFiltros, FiltroChips, FiltrosCabecera, enLista, normal, useFiltros } from "@/components/contratistas/filtros";
import {
  Matriz, SelectorPeriodo, esIncumplimiento, type ContenidoPopover, type MatrizCelda, type MatrizColumna, type MatrizFila,
} from "@/components/contratistas/matriz";
import { AprobacionDeDocumento, PanelDocumento } from "@/components/contratistas/documento";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { ejercicios } from "@/components/contratistas/empresa/cumplimiento";
import { BASE, hrefPestana } from "@/lib/contratistas/contexto";
import { getAsignacionRequerimientos, getDocumento, listCumplimiento } from "@/services/contratistas";
import type { ColumnaAsignacion, CumplimientoFila, FilaAsignacion } from "@/types/contratistas";
import { useNotificarIncumplimientos } from "./NotificarIncumplimientos";
import { ESTATUS_RELACION } from "./relacionesLista";
import { celdaGeneral, enCurso, estadoCelda, etiquetaPeriodoFila, hoyISO } from "./matrizContratistas";

const CON_DOCUMENTO = new Set(["ok", "rev", "rech"]);

/** Celda resaltada tras un cambio (c10-cell-hi); `vez` repite la animación. */
export type Resalte = { filaId: string; columnaId: string; vez: number } | null;

export function CumplimientoContratistas() {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const hoy = hoyISO();
  const anioHoy = Number(hoy.slice(0, 4));
  const [anio, setAnio] = useState(anioHoy);
  // R-04 abre esta vista con ?q=<RFC> desde la columna Cumplimiento.
  const qUrl = useSearchParams().get("q") ?? "";
  const [q, setQ] = useState(qUrl);
  const [reqSel, setReqSel] = useState<string | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [resalte, setResalte] = useState<Resalte>(null);

  const baseQ = useQuery({ queryKey: ["contratistas", "asignacion", { search: "" }], queryFn: () => getAsignacionRequerimientos({ limit: 200 }) });
  const cumQ = useQuery({
    queryKey: ["contratistas", "cumplimiento", { sujeto_tipo: "Empresa", anio }],
    queryFn: () => listCumplimiento({ sujeto_tipo: "Empresa", anio }),
  });
  const docQ = useQuery({ queryKey: ["contratistas", "documento", docId], queryFn: () => getDocumento(docId!), enabled: !!docId });
  const ntf = useNotificarIncumplimientos({ periodo: String(anio) });

  const f = useFiltros({ estatus: [] as string[], requerimiento: [] as string[] });
  const v = f.valores;
  const reqs = useMemo(() => baseQ.data?.requerimientos ?? [], [baseQ.data]);
  const contratistas = useMemo(() => baseQ.data?.items ?? [], [baseQ.data]);
  const visibles = useMemo(
    () => contratistas.filter((c) => enLista(v.estatus, c.estatus) && enBusqueda(q, c)),
    [contratistas, v.estatus, q],
  );

  // relacion|requerimiento → filas del motor (solo las de mis contratistas).
  const indice = useMemo(() => {
    const mias = new Set(contratistas.map((c) => c.relacion_id));
    const m = new Map<string, CumplimientoFila[]>();
    (cumQ.data ?? []).forEach((x) => {
      if (!mias.has(x.relacion)) return;
      const k = `${x.relacion}|${x.requerimiento.id}`;
      m.set(k, [...(m.get(k) ?? []), x]);
    });
    m.forEach((l) => l.sort((a, b) => a.periodo.inicio.localeCompare(b.periodo.inicio)));
    return m;
  }, [cumQ.data, contratistas]);

  const req = reqs.find((r) => r.id === reqSel) ?? null;
  const verDetalle = useCallback((relacionId: string) => router.push(`${BASE}/contratistas/${relacionId}`), [router]);
  const refrescarDoc = (documentoId: string) => {
    // Resalta la celda del documento que cambió (vista general: requerimiento; por requerimiento: periodo).
    const x = (cumQ.data ?? []).find((c) => c.documento === documentoId);
    if (x) setResalte((r) => ({ filaId: x.relacion, columnaId: reqSel ? x.periodo.clave : x.requerimiento.id, vez: (r?.vez ?? 0) + 1 }));
    qc.invalidateQueries({ queryKey: ["contratistas", "cumplimiento"] });
    qc.invalidateQueries({ queryKey: ["contratistas", "documentos"] });
  };
  const recargar = () => Promise.all([baseQ.refetch(), cumQ.refetch()]);
  const periodo = (
    <SelectorPeriodo
      anio={anio} anioActual={anioHoy} onAnio={setAnio}
      anios={ejercicios(anioHoy).filter((a) => a <= anioHoy)}
    />
  );

  const filas = useMemo<MatrizFila[]>(
    () =>
      visibles.map((c) => ({
        id: c.relacion_id,
        nombre: c.contratista.razon_social,
        subtitulo: c.contratista.rfc,
        punto: c.estatus === "Activo" ? undefined : { color: "var(--c10-faint, #94A3B8)", titulo: c.estatus },
        marca: ntf.enviadas.has(c.relacion_id) ? (
          <span className="inline-flex h-[18px] items-center gap-1 rounded-full bg-amber-100 px-2 text-[11px] font-semibold text-amber-800">
            <Bell className="size-3" aria-hidden />Alerta enviada
          </span>
        ) : undefined,
      })),
    [visibles, ntf.enviadas],
  );

  const controles = (
    <>
      <FiltroChips
        titulo="Estatus contratista" valor={v.estatus} onCambio={(x) => f.poner("estatus", x)}
        opciones={ESTATUS_RELACION.map((e) => ({ valor: e, cuenta: contratistas.filter((c) => c.estatus === e).length }))}
      />
      {!req && (
        <FiltroChips
          titulo="Requerimiento" valor={v.requerimiento} onCambio={(x) => f.poner("requerimiento", x)}
          opciones={reqs.map((r) => ({ valor: r.id, etiqueta: r.nombre, cuenta: r.solicitados }))}
        />
      )}
    </>
  );

  const cargando = baseQ.isLoading || cumQ.isLoading;
  const error = baseQ.error ?? cumQ.error;
  const vacio = (
    <div className="flex min-h-[240px] items-center justify-center border-t border-c10-line">
      <EstadoVacio
        tipo={tipoVacio({ error, filtrando: !!q.trim() || f.activos })}
        accion={error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={recargar}>Reintentar</Boton> : undefined}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista titulo="Cumplimiento de contratistas" kpi={visibles.length} cargando={baseQ.isLoading} onRecargar={recargar}>
        <FiltrosCabecera angosto vista="tabla" cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar contratista" className="w-[240px]" />
        {/* El diseño ya no tiene el selector Lista / Cumplimiento / Asignación: Asignación se abre desde aquí. */}
        <Boton variante="contorno" icono={<ListChecks />} onClick={() => router.push(hrefPestana(pathname, "asignacion"), { scroll: false })}>
          Asignar Requerimientos
        </Boton>
      </CabeceraLista>

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista="tabla" tope="96px">
        {!cargando && !reqs.length && !error ? (
          <div className="rounded-xl bg-c10-surface ring-1 ring-c10-line">
            <EstadoVacio tipo="sin-registros" titulo="Sin requerimientos de empresa" texto="No hay requerimientos activos de ámbito Empresa. Se dan de alta en Configuración." />
          </div>
        ) : req ? (
          <VistaRequerimiento
            key={req.id} req={req} reqs={reqs} onReq={setReqSel} filas={error ? [] : filas} indice={indice} hoy={hoy} anio={anio}
            vacio={vacio} onVer={setDocId} onDetalle={verDetalle} periodo={periodo} cargando={cargando} resalte={resalte}
            onNotificar={(ids) => ntf.abrir(ids, { id: req.id, nombre: req.nombre })} notificando={ntf.cargando}
          />
        ) : (
          <VistaGeneral
            reqs={reqs.filter((r) => enLista(v.requerimiento, r.id))} filas={error ? [] : filas} indice={indice} hoy={hoy} anio={anio}
            vacio={vacio} onReq={setReqSel} onVer={setDocId} onDetalle={verDetalle} periodo={periodo} cargando={cargando} resalte={resalte}
            onNotificar={(ids, r) => ntf.abrir(ids, r)}
          />
        )}
      </ConFiltros>

      <PanelDocumento
        abierto={!!docId} documento={docQ.data ?? null} cargando={docQ.isLoading} variante="cumplimiento" soloLectura={false}
        puedeSubirVersion={false}
        onCerrar={() => setDocId(null)}
        onCambio={(d) => { qc.setQueryData(["contratistas", "documento", d.id], d); refrescarDoc(d.id); }}
      />
      {ntf.modal}
    </div>
  );
}

const enBusqueda = (q: string, c: FilaAsignacion) => {
  const t = normal(q.trim());
  return !t || [c.contratista.razon_social, c.contratista.rfc, c.folio].some((x) => normal(x ?? "").includes(t));
};

interface VistaProps {
  filas: MatrizFila[];
  indice: Map<string, CumplimientoFila[]>;
  hoy: string;
  anio: number;
  vacio: React.ReactNode;
  onVer: (documentoId: string) => void;
  onDetalle: (relacionId: string) => void;
  /** Este año ‹ año › de la barra fija. */
  periodo: React.ReactNode;
  cargando: boolean;
  resalte: Resalte;
}

/* ---------- Vista general: contratista × requerimiento ---------- */

function VistaGeneral({
  reqs, filas, indice, hoy, anio, vacio, onReq, onVer, onDetalle, onNotificar, periodo, cargando, resalte,
}: VistaProps & {
  reqs: ColumnaAsignacion[];
  onReq: (id: string) => void;
  onNotificar: (ids: string[], req?: { id: string; nombre: string }) => void;
}) {
  const columnas = useMemo<MatrizColumna[]>(() => reqs.map((r) => ({ id: r.id, etiqueta: r.nombre, onClick: () => onReq(r.id) })), [reqs, onReq]);
  const celda = useCallback((f: MatrizFila, c: MatrizColumna) => celdaGeneral(indice.get(`${f.id}|${c.id}`) ?? [], hoy), [indice, hoy]);

  const popover = useCallback((f: MatrizFila, c: MatrizColumna, m: MatrizCelda, cerrar: () => void): ContenidoPopover | null => {
    const r = reqs.find((x) => x.id === c.id);
    const lista = indice.get(`${f.id}|${c.id}`) ?? [];
    if (!r || !lista.length) return null;
    const estados = lista.map((x) => estadoCelda(x, hoy));
    const incumple = estados.some(esIncumplimiento);
    const unico = lista.length === 1 ? lista[0] : null;
    return {
      titulo: r.nombre,
      subtitulo: f.nombre,
      periodo: `Ejercicio ${anio}`,
      desglose: lista.length > 1
        ? lista.map((x, i) => ({
            etiqueta: etiquetaPeriodoFila(x.periodo),
            estado: estados[i],
            enCurso: enCurso(x.periodo, hoy) && estados[i] === "pend",
            onClick: x.documento ? () => { cerrar(); onVer(x.documento!); } : undefined,
          }))
        : undefined,
      desgloseColumnas: Math.min(6, lista.length),
      campos: [
        { etiqueta: "Requiere acuse", valor: r.requiere_acuse ? "Sí" : "No" },
        ...(unico?.periodo.vence ? [{ etiqueta: "Vence", valor: fmtFecha(unico.periodo.vence) }] : []),
      ],
      nota: m.estado === "na" ? "No aplica a este contratista." : undefined,
      acciones: [
        ...(incumple ? [{ etiqueta: "Notificar", icono: <Bell />, onClick: () => { cerrar(); onNotificar([f.id], { id: r.id, nombre: r.nombre }); } }] : []),
        ...(unico?.documento ? [{ etiqueta: "Ver Documento", icono: <Eye />, onClick: () => { cerrar(); onVer(unico.documento!); } }] : []),
        ...(lista.length > 1 ? [{ etiqueta: "Ver por periodo", icono: <FileText />, onClick: () => { cerrar(); onReq(r.id); } }] : []),
        { etiqueta: "Ver en detalle del contratista", primaria: true, onClick: () => { cerrar(); onDetalle(f.id); } },
      ],
      aprobacion: unico?.documento && CON_DOCUMENTO.has(estados[0]) ? <AprobacionDeDocumento id={unico.documento} /> : undefined,
    };
  }, [reqs, indice, hoy, anio, onVer, onReq, onDetalle, onNotificar]);

  return (
    <Matriz
      filas={filas} columnas={columnas} celda={celda} popover={popover} vacio={vacio}
      fija barra={periodo} cargando={cargando} resaltada={resalte}
      etiquetaFila="Contratista" etiquetaPie="Cumplimiento por requerimiento" unidadPie="contratistas"
      nombreCsv={`cumplimiento_contratistas_${anio}`}
      onNotificar={(ids) => onNotificar(ids)}
      onFilaClick={(f) => onDetalle(f.id)}
    />
  );
}

/* ---------- Vista por requerimiento: contratista × periodo ---------- */

function VistaRequerimiento({
  req, reqs, onReq, filas, indice, hoy, anio, vacio, onVer, onDetalle, onNotificar, notificando, periodo, cargando, resalte,
}: VistaProps & {
  req: ColumnaAsignacion;
  reqs: ColumnaAsignacion[];
  onReq: (id: string | null) => void;
  onNotificar: (ids: string[]) => void;
  notificando: boolean;
}) {
  // Columnas = periodos que tiene el requerimiento en el ejercicio (de cualquier contratista).
  const periodos = useMemo(() => {
    const m = new Map<string, CumplimientoFila["periodo"]>();
    filas.forEach((f) => (indice.get(`${f.id}|${req.id}`) ?? []).forEach((x) => m.set(x.periodo.clave, x.periodo)));
    return [...m.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));
  }, [filas, indice, req.id]);
  const columnas = useMemo<MatrizColumna[]>(
    () => periodos.map((p) => ({ id: p.clave, etiqueta: enCurso(p, hoy) ? `${etiquetaPeriodoFila(p)} · En curso` : etiquetaPeriodoFila(p) })),
    [periodos, hoy],
  );
  const filaDe = useCallback((relId: string, clave: string) => (indice.get(`${relId}|${req.id}`) ?? []).find((x) => x.periodo.clave === clave), [indice, req.id]);
  const celda = useCallback((f: MatrizFila, c: MatrizColumna): MatrizCelda => {
    const x = filaDe(f.id, c.id);
    return x ? { estado: estadoCelda(x, hoy) } : { estado: "na", titulo: "No aplica" };
  }, [filaDe, hoy]);

  const incumplidos = filas.filter((f) => (indice.get(`${f.id}|${req.id}`) ?? []).some((x) => esIncumplimiento(estadoCelda(x, hoy)))).map((f) => f.id);

  const popover = useCallback((f: MatrizFila, c: MatrizColumna, m: MatrizCelda, cerrar: () => void): ContenidoPopover | null => {
    const x = filaDe(f.id, c.id);
    if (!x) return null;
    return {
      titulo: req.nombre,
      subtitulo: f.nombre,
      periodo: x.periodo.clave === "unico" ? "Por vigencia" : `${etiquetaPeriodoFila(x.periodo)} ${x.periodo.inicio.slice(0, 4)}`,
      campos: [
        ...(x.periodo.vence ? [{ etiqueta: "Vence", valor: fmtFecha(x.periodo.vence) }] : []),
        { etiqueta: "Requiere acuse", valor: req.requiere_acuse ? "Sí" : "No" },
        ...(x.motivo_manual ? [{ etiqueta: "Motivo", valor: x.motivo_manual }] : []),
      ],
      alerta: m.estado === "falta" ? `No se entregó antes del ${fmtFecha(x.periodo.vence)}.` : undefined,
      acciones: [
        ...(esIncumplimiento(m.estado) ? [{ etiqueta: "Notificar", icono: <Bell />, onClick: () => { cerrar(); onNotificar([f.id]); } }] : []),
        ...(x.documento ? [{ etiqueta: m.estado === "rev" ? "Revisar Documento" : "Ver Documento", icono: <Eye />, onClick: () => { cerrar(); onVer(x.documento!); } }] : []),
        { etiqueta: "Ver en detalle del contratista", primaria: true, onClick: () => { cerrar(); onDetalle(f.id); } },
      ],
      aprobacion: x.documento && CON_DOCUMENTO.has(m.estado) ? <AprobacionDeDocumento id={x.documento} /> : undefined,
    };
  }, [filaDe, req, onVer, onDetalle, onNotificar]);

  // Barra del diseño: volver, periodo, requerimiento y campana "Notificar incumplidos (N)".
  const barra = (
    <>
      <BotonIcono titulo="Todos los requerimientos" icono={<ArrowLeft />} onClick={() => onReq(null)} />
      {periodo}
      <Selector
        valor={req.id} onCambio={onReq} className="w-[300px] max-w-full"
        opciones={reqs.map((r) => ({ valor: r.id, etiqueta: `${r.nombre}${r.periodicidad ? ` · ${r.periodicidad}` : ""}` }))}
      />
      <BotonIcono
        titulo={incumplidos.length ? "Notificar Incumplimientos" : "Ningún contratista tiene incumplimientos"}
        icono={<Bell />} disabled={!incumplidos.length || notificando} onClick={() => onNotificar(incumplidos)}
      />
    </>
  );

  return (
    <Matriz
      filas={filas} columnas={columnas} celda={celda} popover={popover} vacio={vacio}
      fija barra={barra} cargando={cargando} resaltada={resalte}
      etiquetaFila="Contratista" etiquetaPie="Cumplimiento por periodo" unidadPie="contratistas"
      nombreCsv={`cumplimiento_${req.nombre.toLowerCase().replace(/\s+/g, "_")}_${anio}`}
      onNotificar={onNotificar}
      onFilaClick={(f) => onDetalle(f.id)}
    />
  );
}
