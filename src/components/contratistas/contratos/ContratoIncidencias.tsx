"use client";
// ME-11 · Detalle del contrato, pestaña Incidencias & Fallas: tabla de solo lectura con
// filtros de tipo, prioridad y estatus. Ficha: lkf-claude, contratistas_me11_contrato_pestanas.md.
// Diseño: plataforma.dc.html, ctoTblTab / ctoIsInc (~2966) y tab === "ctoInc" (~5676).
// El detalle de la incidencia no está en el diseño: "Visualizar" solo avisa.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, RotateCw, ShieldAlert, Wrench } from "lucide-react";
import {
  Boton, BotonIcono, Buscador, CLASE_CHIP, ChipEstado, ChipKpi, EstadoVacio, Paginacion, Tabla, avisar, tipoVacio, useTabla,
  type Tono,
} from "@/components/contratistas/ui";
import { ConFiltros, FiltroChips, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { fmtFechaHora } from "@/components/contratistas/documento/formato";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { cn } from "@/lib/utils";
import { listIncidenciasContrato } from "@/services/contratistas";
import type { EstatusIncidencia, IncidenciaContrato, PrioridadIncidencia, TipoIncidenciaContrato } from "@/types/contratistas";

const TIPOS: TipoIncidenciaContrato[] = ["Incidencia", "Falla"];
const PRIORIDADES: PrioridadIncidencia[] = ["Alta", "Media", "Baja"];
const ESTATUS: EstatusIncidencia[] = ["Abierto", "En proceso", "Cerrado"];

// Colores del diseño (IS / PR): aquí Baja es verde, no gris como en PRIORIDAD_TONO.
const TONO_PRIORIDAD: Record<PrioridadIncidencia, Tono> = { Alta: "danger", Media: "warning", Baja: "success" };
const TONO_ESTATUS: Record<EstatusIncidencia, Tono> = { Abierto: "danger", "En proceso": "warning", Cerrado: "success" };

function ChipTipoIncidencia({ tipo }: { tipo: TipoIncidenciaContrato }) {
  const falla = tipo === "Falla";
  return (
    <span className={cn(CLASE_CHIP, "[&_svg]:size-3", falla ? "bg-orange-100 text-orange-800" : "bg-c10-acc-l text-c10-acc-h")}>
      {falla ? <Wrench aria-hidden /> : <ShieldAlert aria-hidden />}
      {tipo}
    </span>
  );
}

export function ContratoIncidencias() {
  const { contratoId } = useContratistasContexto();
  const incQ = useQuery({
    queryKey: ["contratistas", "contrato", contratoId, "incidencias"],
    queryFn: () => listIncidenciasContrato(contratoId!),
    enabled: !!contratoId,
  });

  const [q, setQ] = useState("");
  const f = useFiltros({ tipo: [] as string[], prioridad: [] as string[], estatus: [] as string[] }, { url: false });
  const v = f.valores;

  const base = useMemo(() => incQ.data ?? [], [incQ.data]);
  const datos = useMemo(
    () =>
      base.filter(
        (i) =>
          coincide(q, i.descripcion, i.folio, i.ubicacion, i.reporto, i.tipo) &&
          enLista(v.tipo, i.tipo) &&
          enLista(v.prioridad, i.prioridad) &&
          enLista(v.estatus, i.estatus),
      ),
    [base, q, v],
  );

  const opciones = <K extends "tipo" | "prioridad" | "estatus">(k: K, valores: string[]) =>
    valores.map((valor) => ({ valor, cuenta: base.filter((i) => i[k] === valor).length }));
  const controles = (
    <>
      <FiltroChips titulo="Tipo" opciones={opciones("tipo", TIPOS)} valor={v.tipo} onCambio={(x) => f.poner("tipo", x)} />
      <FiltroChips titulo="Prioridad" opciones={opciones("prioridad", PRIORIDADES)} valor={v.prioridad} onCambio={(x) => f.poner("prioridad", x)} />
      <FiltroChips titulo="Estatus" opciones={opciones("estatus", ESTATUS)} valor={v.estatus} onCambio={(x) => f.poner("estatus", x)} />
    </>
  );

  const columnas = useMemo<ColumnDef<IncidenciaContrato, unknown>[]>(
    () => [
      {
        id: "descripcion", header: "Descripción", accessorFn: (i) => i.descripcion, meta: { principal: true },
        cell: ({ row: { original: i } }) => (
          <span className="flex min-w-0 flex-col gap-px">
            <span className="truncate font-semibold text-c10-title" title={i.descripcion}>{i.descripcion}</span>
            {i.ubicacion && <span className="truncate text-xs text-c10-meta">{i.ubicacion}</span>}
          </span>
        ),
      },
      { id: "folio", header: "Folio", accessorFn: (i) => i.folio, cell: ({ row }) => <span className="tabular-nums">{row.original.folio}</span> },
      { id: "tipo", header: "Tipo", accessorFn: (i) => i.tipo, cell: ({ row }) => <ChipTipoIncidencia tipo={row.original.tipo} /> },
      {
        id: "prioridad", header: "Prioridad", accessorFn: (i) => PRIORIDADES.indexOf(i.prioridad),
        cell: ({ row: { original: i } }) => <ChipEstado texto={i.prioridad} tono={TONO_PRIORIDAD[i.prioridad]} />,
      },
      {
        id: "fecha", header: "Fecha", accessorFn: (i) => i.fecha, meta: { minimo: 150 },
        cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{fmtFechaHora(row.original.fecha)}</span>,
      },
      { id: "reporto", header: "Reportó", accessorFn: (i) => i.reporto, meta: { minimo: 180 } },
      {
        id: "estatus", header: "Estatus", accessorFn: (i) => ESTATUS.indexOf(i.estatus),
        cell: ({ row: { original: i } }) => <ChipEstado texto={i.estatus} tono={TONO_ESTATUS[i.estatus]} />,
      },
    ],
    [],
  );
  const tabla = useTabla({ datos, columnas, getId: (i) => i.id, porPagina: 25 });

  const filtrando = !!q.trim() || f.activos;
  const vacio = incQ.error ? (
    <EstadoVacio
      tipo={tipoVacio({ error: incQ.error })}
      accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => incQ.refetch()}>Reintentar</Boton>}
    />
  ) : filtrando ? (
    <EstadoVacio tipo="sin-resultados" titulo="No se encontraron incidencias ni fallas" />
  ) : (
    <EstadoVacio tipo="sin-registros" titulo="Este contrato no tiene incidencias ni fallas" texto="Aquí aparecerán las incidencias y fallas que se reporten en el contrato." />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="m-0 text-xl font-semibold tracking-[-0.02em] text-c10-title">Incidencias &amp; Fallas</h2>
          <ChipKpi n={datos.length} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FiltrosCabecera angosto vista="tabla" cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
          <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar incidencia o falla" className="w-[260px]" />
        </div>
      </div>

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista="tabla" tope="96px">
        <div className="flex flex-col gap-4">
          <Tabla
            tabla={tabla} fijarPrincipal claveAncho="contrato-incidencias" anchoPrincipal={340} cargando={incQ.isLoading} vacio={vacio}
            nombreFila={(i) => i.folio}
            acciones={(i) => <BotonIcono titulo="Visualizar" icono={<Eye />} enTabla onClick={() => avisar(`Abriendo #${i.folio}`, "info")} />}
          />
          <Paginacion tabla={tabla} />
        </div>
      </ConFiltros>
    </div>
  );
}
