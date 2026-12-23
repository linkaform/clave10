"use client";
// CF-02 · Configuraciones → Servicios, Perfiles y Equipos: un solo componente para los tres
// catálogos. Lista con búsqueda y filtros, alta/edición en modal y panel de detalle
// (Generales / Aplicación con ligar requerimientos).
// Ficha: lkf-claude, contratistas_cf02_servicios_perfiles_equipos.md.
// Diseño: plataforma.dc.html, ecIsServ / ecIsEq (~1867–1880), svDetOpen (~2050), svEdOpen (~2303)
// y svVals (~7640–7767). Back: CF-02-B (configuracion_sdk.py).
import { useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, FileSignature, Pencil, RotateCw, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Boton, BotonFlotante, BotonIcono, Buscador, ChipKpi, EstadoVacio, ModalConfirmar, Paginacion, Tabla, avisar, tipoVacio, useTabla,
} from "@/components/contratistas/ui";
import { PANEL_OJO } from "@/components/contratistas/panel";
import { ConFiltros, FiltroChips, FiltrosCabecera, coincide, useFiltros } from "@/components/contratistas/filtros";
import { useResaltados } from "@/components/contratistas/ligar";
import { CabeceraConfig } from "@/components/contratistas/configuracion/CabeceraConfig";
import { CLAVE_LISTA, todasLasPaginas } from "@/components/contratistas/requerimientos/requerimientos";
import { getAplicacionRecurso, listRecursos, listRequerimientos, saveRecurso } from "@/services/contratistas";
import type { RecursoContrato, TipoRecurso } from "@/types/contratistas";
import { DetalleRecurso } from "./DetalleRecurso";
import { EditorRecurso } from "./EditorRecurso";
import { ChipsRequerimientos, ConIcono, iconoCategoria, iconoClase } from "./piezas";
import { compararNombre } from "@/lib/contratistas/matriz";
import { CLAVE_RECURSOS, CLAVE_REQUERIMIENTOS, CONFIG_RECURSO, claveLista, filtrosDe, recursoCon, reqsDe } from "./recursos";

export function RecursosConfig({ tipo, pestanas }: { tipo: TipoRecurso; pestanas: ReactNode }) {
  const c = CONFIG_RECURSO[tipo];
  const qc = useQueryClient();
  const recQ = useQuery({
    queryKey: claveLista(tipo),
    queryFn: () => todasLasPaginas((offset, limit) => listRecursos(tipo, { estatus: "Activo", offset, limit })),
  });
  // El catálogo de requerimientos (CF-01): tipo y limitante para filtros, y lo que se puede ligar.
  const reqsQ = useQuery({
    queryKey: CLAVE_LISTA,
    queryFn: () => todasLasPaginas((offset, limit) => listRequerimientos({ estatus: "Activo", offset, limit })),
  });
  const requerimientos = useMemo(() => (reqsQ.data ?? []).filter((r) => r.estatus !== "Inactivo"), [reqsQ.data]);
  const mapa = useMemo(() => new Map(requerimientos.map((r) => [r.id, r])), [requerimientos]);

  const [q, setQ] = useState("");
  const [detalle, setDetalle] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ r?: RecursoContrato } | null>(null);
  const [eliminar, setEliminar] = useState<RecursoContrato | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const { resaltados, resaltar } = useResaltados();

  const base = useMemo(() => (recQ.data ?? []).filter((r) => r.estatus !== "Inactivo"), [recQ.data]);
  const defs = useMemo(() => filtrosDe(tipo, base, mapa), [tipo, base, mapa]);
  const claves = Object.keys(defs);
  const f = useFiltros(Object.fromEntries(claves.map((k) => [k, [] as string[]])) as Record<string, string[]>, { url: false });
  const v = f.valores;

  const datos = useMemo(
    () =>
      base.filter(
        (r) => coincide(q, r.nombre, r.descripcion) && claves.every((k) => !v[k]?.length || defs[k].de(r).some((x) => v[k].includes(x))),
      ).sort((a, b) => compararNombre(a.nombre, b.nombre)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, q, v, defs],
  );

  const controles = (
    <>
      {claves.map((k) => {
        const d = defs[k];
        return (
          <FiltroChips
            key={k} titulo={d.titulo} valor={v[k] ?? []} onCambio={(x) => f.poner(k, x)}
            opciones={d.opciones.map((o) => ({ valor: o, cuenta: base.filter((r) => d.de(r).includes(o)).length }))}
          />
        );
      })}
    </>
  );

  const abrirEditor = (r?: RecursoContrato) => {
    // Sin el catálogo el editor no sabría qué requerimientos ofrecer (y al editar se perderían los ligados).
    if (!reqsQ.isSuccess) {
      if (reqsQ.isError) reqsQ.refetch();
      avisar(reqsQ.isError ? "No se pudieron cargar los requerimientos. Intenta de nuevo." : "Cargando requerimientos…", reqsQ.isError ? "error" : undefined);
      return;
    }
    setDetalle(null);
    setEditor({ r });
  };

  const refrescar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: CLAVE_RECURSOS }),
      // La pestaña Aplicación de un requerimiento (CF-01) lista quién lo exige.
      qc.invalidateQueries({ queryKey: [...CLAVE_REQUERIMIENTOS, "aplicacion"] }),
    ]);

  const columnas = useMemo<ColumnDef<RecursoContrato, unknown>[]>(
    () => [
      {
        id: "nombre", header: c.etiqueta, accessorFn: (r) => r.nombre, meta: { principal: true },
        sortingFn: (a, b) => a.original.nombre.localeCompare(b.original.nombre, "es", { sensitivity: "base" }),
        cell: ({ row: { original: r } }) => <span className="font-semibold leading-snug text-c10-title [text-wrap:pretty]">{r.nombre}</span>,
      },
      {
        id: "descripcion", header: c.etiquetaDesc, enableSorting: false, meta: { minimo: 260 },
        cell: ({ row: { original: r } }) => (
          <span className={cn("line-clamp-2 text-[13px] leading-[1.45]", r.descripcion ? "text-c10-secondary" : "text-c10-faint")} title={r.descripcion}>
            {r.descripcion || "---"}
          </span>
        ),
      },
      ...(c.conTipo
        ? [{
            id: "clase", header: "Tipo", enableSorting: false, meta: { minimo: 132 },
            cell: ({ row: { original: r } }: { row: { original: RecursoContrato } }) =>
              r.clase ? <ConIcono Icono={iconoClase(r.clase)}>{r.clase}</ConIcono> : <span className="text-c10-faint">---</span>,
          } satisfies ColumnDef<RecursoContrato, unknown>]
        : []),
      ...(c.conCategoria
        ? [{
            id: "categoria", header: "Categoría", enableSorting: false, meta: { minimo: 200 },
            cell: ({ row: { original: r } }: { row: { original: RecursoContrato } }) =>
              r.categoria ? <ConIcono Icono={iconoCategoria(r.categoria)}>{r.categoria}</ConIcono> : <span className="text-c10-faint">---</span>,
          } satisfies ColumnDef<RecursoContrato, unknown>]
        : []),
      {
        id: "requerimientos", header: "Requerimientos", enableSorting: false, meta: { minimo: 240 },
        cell: ({ row: { original: r } }) => <ChipsRequerimientos reqs={reqsDe(r, mapa)} />,
      },
    ],
    [c, mapa],
  );

  const tabla = useTabla({ datos, columnas, getId: (r) => r.id });

  const vacio = (
    <EstadoVacio
      tipo={tipoVacio({ error: recQ.error, filtrando: !!q.trim() || f.activos })}
      accion={recQ.error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => recQ.refetch()}>Reintentar</Boton> : undefined}
    />
  );

  // "Se usa en" del confirmar: contratos donde se usa (en los que mi empresa es cliente).
  const usoQ = useQuery({
    queryKey: [...CLAVE_RECURSOS, "aplicacion", eliminar?.id],
    queryFn: () => getAplicacionRecurso(eliminar!.id),
    enabled: !!eliminar,
  });
  const nContratos = usoQ.data?.contratos.length ?? 0;

  const confirmarEliminar = async () => {
    if (!eliminar) return;
    setEliminando(true);
    try {
      await saveRecurso(recursoCon(eliminar, { estatus: "Inactivo" }), eliminar.id);
      avisar(`Se eliminó el ${c.sustantivo}`);
      if (detalle === eliminar.id) setDetalle(null);
      setEliminar(null);
      refrescar();
    } catch (e) {
      avisar(e instanceof Error && e.message ? e.message : `No se pudo eliminar el ${c.sustantivo}`, "error");
    } finally {
      setEliminando(false);
    }
  };

  return (
    <>
      <CabeceraConfig titulo={c.plural} kpi={<ChipKpi n={datos.length} />}>
        <FiltrosCabecera angosto vista="tabla" cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar ${c.sustantivo}`} className="w-[260px]" />
        {pestanas}
      </CabeceraConfig>

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista="tabla" tope="96px">
        <div className="flex flex-col gap-4">
          <Tabla
            tabla={tabla} fijarPrincipal claveAncho={`config-${c.tipo === "Equipo" ? "equipos" : c.plural.toLowerCase()}`} cargando={recQ.isLoading} vacio={vacio}
            nombreFila={(r) => r.nombre} filaActiva={detalle} resaltadas={resaltados}
            acciones={(r) => (
              <>
                <BotonIcono titulo="Ver detalle" icono={<Eye />} enTabla onClick={() => setDetalle(detalle === r.id ? null : r.id)} {...PANEL_OJO} />
                <BotonIcono titulo="Editar" icono={<Pencil />} enTabla onClick={() => abrirEditor(r)} />
                <BotonIcono titulo="Eliminar" icono={<Trash2 />} enTabla peligro onClick={() => setEliminar(r)} />
              </>
            )}
          />
          <Paginacion tabla={tabla} />
        </div>
      </ConFiltros>

      {!detalle && <BotonFlotante etiqueta={`Nuevo ${c.etiqueta}`} onClick={() => abrirEditor()} />}

      <DetalleRecurso
        tipo={tipo} id={detalle} requerimientos={requerimientos} mapa={mapa}
        onCerrar={() => setDetalle(null)} onEditar={abrirEditor} onEliminar={setEliminar} onCambio={refrescar}
      />

      {editor && (
        <EditorRecurso
          tipo={tipo} recurso={editor.r} requerimientos={requerimientos} onCerrar={() => setEditor(null)}
          onGuardado={(r) => {
            refrescar();
            resaltar([r.id]);
          }}
        />
      )}

      <ModalConfirmar
        abierto={!!eliminar} onCancelar={() => setEliminar(null)} onConfirmar={confirmarEliminar} cargando={eliminando || usoQ.isLoading}
        titulo={`¿Eliminar ${c.sustantivo}?`} etiqueta="Eliminar" peligro icono={<Trash2 />} ancho={480}
        elemento={eliminar?.nombre}
        seUsaEn={nContratos ? [{ icono: <FileSignature />, etiqueta: "Contratos", n: nContratos }] : []}
        descripcion={
          usoQ.isLoading
            ? "Revisando dónde se usa…"
            : nContratos
              ? "Se quitará de todos los contratos donde se usa. Esta acción no se puede deshacer."
              : "No se usa en ningún contrato. Esta acción no se puede deshacer."
        }
      />
    </>
  );
}
