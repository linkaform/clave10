"use client";
// Detalle del contratista › Requerimientos (junta 12-18, punto 9): los requerimientos
// generales de la empresa, uno por renglón con el periodo que toca entregar. El histórico por mes está
// en Cumplimiento; los de cada contrato, en el contrato. Datos: list_cumplimiento (ME-15).
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, FileText, RotateCw } from "lucide-react";
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import { PanelDocumento } from "@/components/contratistas/documento";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { ConFiltros, FiltroChips, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { PANEL_OJO } from "@/components/contratistas/panel";
import { Boton, BotonIcono, Buscador, ChipEstado, EstadoVacio, Paginacion, Tabla, tipoVacio, useTabla, type Tono } from "@/components/contratistas/ui";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { ESTADOS, ESTADOS_CHIPS } from "@/lib/contratistas/matriz";
import { getDocumento, listCumplimiento, listDocumentos } from "@/services/contratistas";
import type { Relacion } from "@/types/contratistas";
import type { EstadoCelda } from "@/types/contratistas/matriz";
import { hoyISO } from "./matrizContratistas";
import { filasGenerales, type FilaGeneral } from "./requerimientosGenerales";

const TONO: Partial<Record<EstadoCelda, Tono>> = { ok: "success", rev: "info", rech: "danger", venc: "danger", falta: "danger" };

export function RelacionRequerimientos() {
  const { relacion } = useContratistasContexto();
  if (!relacion) return null;
  return <Lista relacion={relacion} />;
}

function Lista({ relacion }: { relacion: Relacion }) {
  const qc = useQueryClient();
  const hoy = hoyISO();
  // Sin año: en enero también llega lo pendiente del anterior (diciembre vence el 17 de enero).
  const cumQ = useQuery({
    queryKey: ["contratistas", "cumplimiento", { relacion_id: relacion.id, sujeto_tipo: "Empresa" }],
    queryFn: () => listCumplimiento({ relacion_id: relacion.id, sujeto_tipo: "Empresa" }),
  });
  const docsQ = useQuery({
    queryKey: ["contratistas", "documentos", relacion.contratista.id, "todos"],
    queryFn: () => listDocumentos({ empresa_id: relacion.contratista.id, limit: 1000 }),
  });
  const [docId, setDocId] = useState<string | null>(null);
  const docQ = useQuery({ queryKey: ["contratistas", "documento", docId], queryFn: () => getDocumento(docId!), enabled: !!docId });

  const [q, setQ] = useState("");
  const f = useFiltros({ estatus: [] as string[] }, { url: false });
  const v = f.valores;
  const base = useMemo(() => filasGenerales(cumQ.data ?? [], docsQ.data?.items ?? [], hoy), [cumQ.data, docsQ.data, hoy]);
  const datos = useMemo(
    () => base.filter((r) => coincide(q, r.nombre, r.periodo ?? "", r.documento?.nombre ?? "") && enLista(v.estatus, ESTADOS[r.estado].etiqueta)),
    [base, q, v],
  );

  const controles = (
    <FiltroChips
      titulo="Estatus" valor={v.estatus} onCambio={(x) => f.poner("estatus", x)}
      opciones={ESTADOS_CHIPS.map((e) => ({ valor: ESTADOS[e].etiqueta, cuenta: base.filter((r) => r.estado === e).length }))}
    />
  );

  const columnas = useMemo<ColumnDef<FilaGeneral, unknown>[]>(
    () => [
      {
        id: "nombre", header: "Requerimiento", accessorFn: (r) => r.nombre, meta: { principal: true },
        cell: ({ row: { original: r } }) => (
          <span className="flex min-w-0 flex-col gap-px">
            <span className="truncate font-semibold text-c10-title" title={r.nombre}>{r.nombre}</span>
            <span className="truncate text-xs text-c10-meta">{[r.periodo ?? "Por vigencia", r.limitante && "Limitante"].filter(Boolean).join(" · ")}</span>
          </span>
        ),
      },
      {
        id: "vence", header: "Vence", accessorFn: (r) => r.vence ?? "",
        cell: ({ row: { original: r } }) =>
          r.vence ? (
            <span className="whitespace-nowrap tabular-nums">{fmtFecha(r.vence)}</span>
          ) : (
            <span className="text-c10-faint">{r.documento ? "Sin vencimiento" : r.documentoId ? "Ver en el documento" : "---"}</span>
          ),
      },
      {
        id: "estatus", header: "Estatus", accessorFn: (r) => ESTADOS_CHIPS.indexOf(r.estado), meta: { minimo: 190 },
        cell: ({ row: { original: r } }) => (
          <span className="flex min-w-0 flex-col items-start gap-1">
            <ChipEstado texto={ESTADOS[r.estado].etiqueta} tono={TONO[r.estado] ?? "neutral"} />
            {r.atrasados > 0 && (
              <span className="text-xs text-red-600">{r.atrasados} {r.atrasados === 1 ? "periodo anterior" : "periodos anteriores"} sin cumplir</span>
            )}
          </span>
        ),
      },
      {
        id: "documento", header: "Documento", accessorFn: (r) => r.documento?.archivo.name ?? "", meta: { minimo: 220 },
        cell: ({ row: { original: r } }) =>
          r.documento ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <FileText className="size-4 shrink-0 text-c10-meta" aria-hidden />
              <span className="truncate" title={r.documento.archivo.name}>{r.documento.archivo.name}</span>
            </span>
          ) : (
            <span className="text-c10-faint">{r.documentoId ? "Ver documento" : "Sin archivo"}</span>
          ),
      },
    ],
    [],
  );
  const tabla = useTabla({ datos, columnas, getId: (r) => r.id, porPagina: 25 });

  const recargar = () => Promise.all([cumQ.refetch(), docsQ.refetch()]);
  const vacio = cumQ.error ? (
    <EstadoVacio
      tipo={tipoVacio({ error: cumQ.error })}
      accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={recargar}>Reintentar</Boton>}
    />
  ) : q.trim() || f.activos ? (
    <EstadoVacio tipo="sin-resultados" titulo="No se encontraron requerimientos" />
  ) : (
    <EstadoVacio
      tipo="sin-registros" titulo="Sin requerimientos generales"
      texto="Asígnalos en Contratistas › Cumplimiento. Los de cada contrato se ven en el contrato."
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista titulo="Requerimientos" kpi={datos.length} cargando={cumQ.isLoading} onRecargar={recargar}>
        <FiltrosCabecera angosto vista="tabla" cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar requerimiento" className="w-[220px]" />
      </CabeceraLista>
      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista="tabla">
        <div className="flex flex-col gap-4">
          <Tabla
            tabla={tabla} fijarPrincipal claveAncho="relacion-requerimientos" anchoPrincipal={340}
            cargando={cumQ.isLoading || docsQ.isLoading} vacio={vacio} nombreFila={(r) => r.nombre}
            acciones={(r) => (
              <BotonIcono
                titulo={r.documentoId ? "Visualizar" : "Todavía no hay archivo"} icono={<Eye />} enTabla {...PANEL_OJO}
                disabled={!r.documentoId} onClick={() => setDocId(r.documentoId)}
              />
            )}
          />
          <Paginacion tabla={tabla} />
        </div>
      </ConFiltros>
      <PanelDocumento
        abierto={!!docId} documento={docQ.data ?? null} cargando={docQ.isLoading} variante="cumplimiento" enTabla puedeSubirVersion={false}
        onCerrar={() => setDocId(null)}
        onCambio={(d) => {
          qc.setQueryData(["contratistas", "documento", d.id], d);
          qc.invalidateQueries({ queryKey: ["contratistas", "cumplimiento"] });
          qc.invalidateQueries({ queryKey: ["contratistas", "documentos"] });
          qc.invalidateQueries({ queryKey: ["contratistas", "relacion", relacion.id] });
        }}
      />
    </div>
  );
}
