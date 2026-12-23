"use client";
// R-05 · Detalle del contratista › Cumplimiento: la matriz de MX-01 acotada a esta relación,
// con un renglón por requerimiento de empresa y una columna por mes del ejercicio. Cada
// requerimiento muestra en cada mes el estado del periodo que lo contiene (mensual,
// cuatrimestral, anual o por vigencia), como pide el diseño ("Cumplimiento": vista general sin
// separar Mensual / Cuatrimestral). Diseño: Inicio.dc.html, empTabs del modo ctrD y cmTab.
// Datos: ME-15 (list_cumplimiento con relacion_id), sin cambios en el back.
import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Eye, RotateCw } from "lucide-react";
import { Boton, EstadoVacio, tipoVacio } from "@/components/contratistas/ui";
import {
  Matriz, SelectorPeriodo, esIncumplimiento, type ContenidoPopover, type MatrizCelda, type MatrizColumna, type MatrizFila,
} from "@/components/contratistas/matriz";
import { AprobacionDeDocumento, PanelDocumento } from "@/components/contratistas/documento";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { ejercicios } from "@/components/contratistas/empresa/cumplimiento";
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { getDocumento, listCumplimiento } from "@/services/contratistas";
import type { CumplimientoFila } from "@/types/contratistas";
import type { Resalte } from "./CumplimientoContratistas";
import { useNotificarIncumplimientos } from "./NotificarIncumplimientos";
import { estadoCelda, etiquetaPeriodoFila, hoyISO } from "./matrizContratistas";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const CON_DOCUMENTO = new Set(["ok", "rev", "rech"]);

/** Día 15 del mes (1–12) del ejercicio: el periodo que lo contiene es el de ese mes. */
const mitad = (anio: number, mes: number) => `${anio}-${String(mes).padStart(2, "0")}-15`;

export function RelacionCumplimiento() {
  const { relacion, contraparte } = useContratistasContexto();
  const qc = useQueryClient();
  const hoy = hoyISO();
  const anioHoy = Number(hoy.slice(0, 4));
  const [anio, setAnio] = useState(anioHoy);
  const [docId, setDocId] = useState<string | null>(null);
  const [resalte, setResalte] = useState<Resalte>(null);
  const relacionId = relacion?.id;

  const cumQ = useQuery({
    queryKey: ["contratistas", "cumplimiento", { relacion_id: relacionId, sujeto_tipo: "Empresa", anio }],
    queryFn: () => listCumplimiento({ relacion_id: relacionId, sujeto_tipo: "Empresa", anio }),
    enabled: !!relacionId,
  });
  const docQ = useQuery({ queryKey: ["contratistas", "documento", docId], queryFn: () => getDocumento(docId!), enabled: !!docId });
  const ntf = useNotificarIncumplimientos({ periodo: String(anio) });

  // requerimiento → sus periodos del ejercicio, en orden.
  const porReq = useMemo(() => {
    const m = new Map<string, CumplimientoFila[]>();
    (cumQ.data ?? []).filter((x) => x.relacion === relacionId).forEach((x) => m.set(x.requerimiento.id, [...(m.get(x.requerimiento.id) ?? []), x]));
    m.forEach((l) => l.sort((a, b) => a.periodo.inicio.localeCompare(b.periodo.inicio)));
    return m;
  }, [cumQ.data, relacionId]);

  const filas = useMemo<MatrizFila[]>(
    () =>
      [...porReq.values()]
        .map((l) => l[0].requerimiento)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
        .map((r) => ({ id: r.id, nombre: r.nombre })),
    [porReq],
  );
  const columnas = useMemo<MatrizColumna[]>(
    () => MESES.map((m, i) => ({ id: String(i + 1), etiqueta: anio === anioHoy && i + 1 === Number(hoy.slice(5, 7)) ? `${m} · En curso` : m })),
    [anio, anioHoy, hoy],
  );

  // Relación inactiva: no se notifica (campana y popover).
  const activa = relacion?.estatus === "Activo";
  const filaDe = useCallback(
    (reqId: string, mes: string) => (porReq.get(reqId) ?? []).find((x) => {
      const d = mitad(anio, Number(mes));
      return x.periodo.inicio <= d && d <= x.periodo.fin;
    }),
    [porReq, anio],
  );
  const celda = useCallback((f: MatrizFila, c: MatrizColumna): MatrizCelda => {
    const x = filaDe(f.id, c.id);
    return x ? { estado: estadoCelda(x, hoy), clave: x.id } : { estado: "na", titulo: "No aplica" };
  }, [filaDe, hoy]);

  const notificar = useCallback((reqIds: string[]) => {
    if (!relacionId) return;
    const r = reqIds.length === 1 ? filas.find((f) => f.id === reqIds[0]) : undefined;
    ntf.abrir([relacionId], r ? { id: r.id, nombre: r.nombre } : undefined);
  }, [relacionId, filas, ntf]);

  const popover = useCallback((f: MatrizFila, c: MatrizColumna, m: MatrizCelda, cerrar: () => void): ContenidoPopover | null => {
    const x = filaDe(f.id, c.id);
    if (!x) return null;
    return {
      titulo: f.nombre,
      subtitulo: contraparte?.razon_social,
      periodo: x.periodo.clave === "unico" ? "Por vigencia" : `${etiquetaPeriodoFila(x.periodo)} ${x.periodo.inicio.slice(0, 4)}`,
      campos: [
        ...(x.periodo.vence ? [{ etiqueta: "Vence", valor: fmtFecha(x.periodo.vence) }] : []),
        ...(x.motivo_manual ? [{ etiqueta: "Motivo", valor: x.motivo_manual }] : []),
      ],
      alerta: m.estado === "falta" ? `No se entregó antes del ${fmtFecha(x.periodo.vence)}.` : undefined,
      acciones: [
        ...(activa && esIncumplimiento(m.estado) ? [{ etiqueta: "Notificar", icono: <Bell />, onClick: () => { cerrar(); notificar([f.id]); } }] : []),
        ...(x.documento
          ? [{ etiqueta: m.estado === "rev" ? "Revisar Documento" : "Ver Documento", icono: <Eye />, primaria: true, onClick: () => { cerrar(); setDocId(x.documento!); } }]
          : []),
      ],
      aprobacion: x.documento && CON_DOCUMENTO.has(m.estado) ? <AprobacionDeDocumento id={x.documento} /> : undefined,
    };
  }, [filaDe, contraparte, notificar, activa]);

  const refrescarDoc = (documentoId: string) => {
    const x = (cumQ.data ?? []).find((c) => c.documento === documentoId);
    if (x) {
      const mes = Math.min(12, Math.max(1, Number(x.periodo.inicio.slice(5, 7))));
      setResalte((r) => ({ filaId: x.requerimiento.id, columnaId: String(mes), vez: (r?.vez ?? 0) + 1 }));
    }
    qc.invalidateQueries({ queryKey: ["contratistas", "cumplimiento"] });
    qc.invalidateQueries({ queryKey: ["contratistas", "documentos"] });
    if (relacionId) qc.invalidateQueries({ queryKey: ["contratistas", "relacion", relacionId] });
  };

  if (!relacion) return null;
  const vacio = (
    <div className="flex min-h-[240px] items-center justify-center border-t border-c10-line">
      <EstadoVacio
        tipo={tipoVacio({ error: cumQ.error, filtrando: false })}
        titulo={cumQ.error ? undefined : "Sin requerimientos asignados"}
        texto={cumQ.error ? undefined : "Este contratista no tiene requerimientos de empresa en el ejercicio."}
        accion={cumQ.error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => cumQ.refetch()}>Reintentar</Boton> : undefined}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista titulo="Cumplimiento" kpi={filas.length} cargando={cumQ.isLoading} onRecargar={() => cumQ.refetch()} />
      <Matriz
        filas={cumQ.error ? [] : filas} columnas={columnas} celda={celda} popover={popover} vacio={vacio}
        fija cargando={cumQ.isLoading} resaltada={resalte}
        barra={<SelectorPeriodo anio={anio} anioActual={anioHoy} onAnio={setAnio} anios={ejercicios(anioHoy).filter((a) => a <= anioHoy)} />}
        etiquetaFila="Requerimiento" etiquetaPie="Cumplimiento por mes" unidadPie="requerimientos"
        nombreCsv={`cumplimiento_${(contraparte?.rfc || relacion.id).toLowerCase()}_${anio}`}
        onNotificar={activa ? notificar : undefined}
        textosCampana={{ activa: "Notificar Incumplimientos", inactiva: "Sin incumplimientos" }}
      />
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
