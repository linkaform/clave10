"use client";
// Detalle del contrato, pestaña Activos (junta 12-18, punto 8): los activos con los que el
// contratista cubre los tipos que pide el contrato, y su avance de requerimientos. Los tipos
// y cantidades se capturan en Recursos; el contratista liga aquí sus activos reales y el
// cliente los ve con foto. "Ver requerimientos" abre esa pestaña en Activos.
import { useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Link2, ListChecks, RotateCw } from "lucide-react";
import {
  Boton, BotonFlotante, BotonIcono, Buscador, ChipEstado, ChipKpi, ChipTipo, EstadoVacio, Paginacion, Tabla, tipoVacio, useTabla,
} from "@/components/contratistas/ui";
import { ConFiltros, FiltroChips, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { iconoClase } from "@/components/contratistas/recursos/piezas";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { cn } from "@/lib/utils";
import { hrefPestana } from "@/lib/contratistas/contexto";
import { ligarActivosContrato, listActivos, listCumplimiento } from "@/services/contratistas";
import type { Activo, Contrato } from "@/types/contratistas";
import { FotoActivo } from "./FotoActivo";
import { ModalLigarActivos } from "./ModalLigarActivos";
import { NO_LIGABLE } from "./contratoEmpleados";
import { useLadoContrato, useRefrescarContrato } from "./useContrato";
import { CLASES_ACTIVO, filasActivos, textoAvance, tonoAvance, type FilaActivo } from "./activosContrato";

export function ContratoActivos() {
  const { contrato, desde } = useContratistasContexto();
  if (!contrato) return null;
  return <Lista c={contrato} desde={desde} />;
}

/** El back regresa máximo 200 por página. */
async function todosMisActivos() {
  const items: Activo[] = [];
  for (;;) {
    const p = await listActivos({ limit: 200, offset: items.length });
    items.push(...p.items);
    if (!p.items.length || items.length >= p.total) return items;
  }
}

function Lista({ c, desde }: { c: Contrato; desde: string }) {
  const pathname = usePathname();
  const router = useRouter();
  // Misma consulta que Requerimientos: comparten caché.
  const cumQ = useQuery({
    queryKey: ["contratistas", "cumplimiento", { contrato_id: c.id }],
    queryFn: () => listCumplimiento({ contrato_id: c.id }),
  });
  // Los activos son del contratista: solo él los liga.
  const { somosContratista } = useLadoContrato();
  const puedeLigar = somosContratista && !NO_LIGABLE.includes(c.estatus) && c.equipos.length > 0;
  const refrescar = useRefrescarContrato(c);
  const propiosQ = useQuery({
    queryKey: ["contratistas", "activos", "para-ligar"],
    queryFn: todosMisActivos,
    enabled: puedeLigar,
  });
  const [tipoLigar, setTipoLigar] = useState<string | null>(null);
  const alLigar = async (tipoId: string, ids: string[]) => {
    await ligarActivosContrato(c.id, tipoId, ids);
    await refrescar();
  };
  const [q, setQ] = useState("");
  const f = useFiltros({ tipo: [] as string[] }, { url: false });
  const v = f.valores;

  const base = useMemo(() => filasActivos(c, cumQ.data ?? []), [c, cumQ.data]);
  const datos = useMemo(() => base.filter((a) => coincide(q, a.nombre, a.clase, a.tipo.nombre, a.detalle ?? "") && enLista(v.tipo, a.clase)), [base, q, v]);

  const controles = (
    <FiltroChips
      titulo="Tipo" valor={v.tipo} onCambio={(x) => f.poner("tipo", x)}
      opciones={CLASES_ACTIVO.map((k) => ({ valor: k, cuenta: base.filter((a) => a.clase === k).length }))}
    />
  );

  const error = cumQ.error;
  const columnas = useMemo<ColumnDef<FilaActivo, unknown>[]>(
    () => [
      {
        id: "nombre", header: "Activo", accessorFn: (a) => a.nombre, meta: { principal: true },
        cell: ({ row: { original: a } }) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <FotoActivo url={a.foto_url} clase={a.clase} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-semibold text-c10-title" title={a.nombre}>{a.nombre}</span>
              <span className="truncate text-xs text-c10-meta">{a.real ? a.detalle : "Sin activos ligados"}</span>
            </span>
          </span>
        ),
      },
      {
        id: "tipo", header: "Tipo", accessorFn: (a) => a.clase,
        cell: ({ row: { original: a } }) => {
          const Icono = iconoClase(a.clase);
          return <ChipTipo icono={<Icono />}>{a.clase}</ChipTipo>;
        },
      },
      {
        id: "cubre", header: "Pide el contrato", accessorFn: (a) => a.tipo.nombre, meta: { minimo: 220 },
        cell: ({ row: { original: a } }) => (
          <span className="flex min-w-0 flex-col">
            <span className="truncate" title={a.tipo.nombre}>{a.tipo.nombre}</span>
            <span className={cn("text-xs tabular-nums", a.ligados < a.tipo.cantidad ? "text-amber-700" : "text-c10-meta")}>{a.ligados} de {a.tipo.cantidad} ligados</span>
          </span>
        ),
      },
      {
        id: "requerimientos", header: "Requerimientos", accessorFn: (a) => (a.total ? a.aceptados / a.total : 2), meta: { minimo: 220 },
        cell: ({ row: { original: a } }) =>
          error ? (
            <span className="text-c10-faint">No se pudieron cargar</span>
          ) : a.total ? (
            <ChipEstado texto={textoAvance(a)} tono={tonoAvance(a)} />
          ) : (
            <span className="text-c10-faint">{a.porTranscurrir ? "Aún no aplican" : "Sin requerimientos"}</span>
          ),
      },
    ],
    [error],
  );
  const tabla = useTabla({ datos, columnas, getId: (a) => a.id, porPagina: 25 });

  const vacio = q.trim() || f.activos ? (
    <EstadoVacio tipo="sin-resultados" titulo="No se encontraron activos" />
  ) : (
    <EstadoVacio tipo={tipoVacio({})} titulo="Sin activos en el contrato" texto="Los activos se agregan en los recursos del contrato." />
  );
  const verRequerimientos = () => router.push(hrefPestana(pathname, "requerimientos", desde, { seccion: "Equipo" }), { scroll: false });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="m-0 text-xl font-semibold tracking-[-0.02em] text-c10-title">Activos</h2>
          <ChipKpi n={datos.length} />
          {error && <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => cumQ.refetch()}>Reintentar</Boton>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FiltrosCabecera angosto vista="tabla" cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
          <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar activo" className="w-[260px]" />
        </div>
      </div>

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista="tabla" tope="96px">
        <div className="flex flex-col gap-4">
          <Tabla
            tabla={tabla} fijarPrincipal claveAncho="contrato-activos" anchoPrincipal={340} cargando={cumQ.isLoading} vacio={vacio}
            nombreFila={(a) => a.nombre}
            acciones={(a) => (
              <>
              {puedeLigar && <BotonIcono titulo={`Ligar activos a ${a.tipo.nombre}`} icono={<Link2 />} enTabla onClick={() => setTipoLigar(a.tipo.id)} />}
              <BotonIcono
                titulo={a.total ? "Ver requerimientos" : a.porTranscurrir ? "Sus requerimientos aún no aplican" : "Este activo no tiene requerimientos"} icono={<ListChecks />} enTabla
                disabled={!a.total} onClick={verRequerimientos}
              />
              </>
            )}
          />
          <Paginacion tabla={tabla} />
        </div>
      </ConFiltros>
      {puedeLigar && (
        <>
          <BotonFlotante etiqueta="Ligar Activos" icono={<Link2 />} onClick={() => setTipoLigar((base.find((a) => a.ligados < a.tipo.cantidad) ?? base[0]).tipo.id)} />
          <ModalLigarActivos
            c={c} tipoId={tipoLigar} onTipo={setTipoLigar} activos={propiosQ.data ?? []} cargando={propiosQ.isLoading}
            onCerrar={() => setTipoLigar(null)} onLigar={alLigar}
          />
        </>
      )}
    </div>
  );
}
