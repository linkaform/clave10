"use client";
// ME-08 · Activos de Mi empresa: equipos, vehículos y herramientas en cards, lista o
// tabla, con filtros, alta y edición (foto con IA), detalle con mantenimientos y
// concesiones. Ficha: lkf-claude, contratistas_me08_activos.md. Diseño:
// plataforma.dc.html, avTab (~3143–3214) y avVals (~8039). Datos: ME-08-B (activos_sdk.py).
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarDays, Download, Eye, Gauge, MapPin, Pencil, Plus, RotateCw, Tag, Trash2, UserRound } from "lucide-react";
import {
  BarraSeleccion, Boton, BotonBarra, BotonFlotante, BotonIcono, Buscador, ChipEstado, ChipFolio, ChipKpi, ChipTipo, ColumnaLista,
  DatoLista, EstadoVacio, FilaDato, ModalConfirmar, Paginacion, RejillaCards, SelectorVista, Tabla, TarjetaCompacta, TarjetaLista,
  avisar, tipoVacio, useTabla, useVista,
} from "@/components/contratistas/ui";
import { ConFiltros, FECHA_TODOS, FiltroChips, FiltroFecha, FiltrosCabecera, coincide, enFecha, enLista, useFiltros } from "@/components/contratistas/filtros";
import { PANEL_OJO } from "@/components/contratistas/panel";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { descargarCsv } from "@/lib/contratistas/matriz";
import { deleteActivo, listActivos } from "@/services/contratistas";
import type { Activo } from "@/types/contratistas";
import { ModalActivo } from "./ModalActivo";
import { PanelActivo } from "./PanelActivo";
import {
  CLASES, CLAVE_ACTIVOS, DISPONIBILIDAD, ESTADOS, INVENTARIOS, csvActivos, disponibilidad, fmtCosto, fmtLectura, inventarioTexto, marcaModelo,
  ubicacionArea,
} from "./activos";

export function ActivosEmpresa({ editable = true }: { editable?: boolean }) {
  const qc = useQueryClient();
  const q0 = useQuery({ queryKey: [...CLAVE_ACTIVOS, "lista"], queryFn: () => listActivos({ limit: 1000 }) });
  const [q, setQ] = useState("");
  const [vista, setVista] = useVista("empresa-activos", "cards");
  const [abierto, setAbierto] = useState<{ id: string; enTabla: boolean } | null>(null);
  const [editor, setEditor] = useState<{ activo?: Activo } | null>(null);
  const [eliminar, setEliminar] = useState<Activo | null>(null);
  const [eliminando, setEliminando] = useState(false);

  // ?tipo=Vehículo desde los sub-ítems del menú (useFiltros lee los atajos de la URL).
  const f = useFiltros({
    tipo: [] as string[], concesionado: [] as string[], estado: [] as string[], inventario: [] as string[], mantenimiento: FECHA_TODOS,
  });
  const v = f.valores;
  const base = useMemo(() => q0.data?.items ?? [], [q0.data]);
  const datos = useMemo(
    () =>
      base.filter(
        (a) =>
          coincide(q, a.nombre, a.folio, a.marca ?? "", a.modelo ?? "", a.asignado?.nombre ?? "") &&
          enLista(v.tipo, a.clase) &&
          enLista(v.concesionado, disponibilidad(a)) &&
          enLista(v.estado, a.estado) &&
          enLista(v.inventario, a.inventario) &&
          enFecha(a.ultimo_mantenimiento, v.mantenimiento),
      ),
    [base, q, v],
  );
  const cuenta = (pred: (a: Activo) => boolean) => base.filter(pred).length;

  const controles = (
    <>
      <FiltroChips titulo="Tipo" valor={v.tipo} onCambio={(x) => f.poner("tipo", x)} opciones={CLASES.map((c) => ({ valor: c, cuenta: cuenta((a) => a.clase === c) }))} />
      <FiltroChips titulo="Concesionado" valor={v.concesionado} onCambio={(x) => f.poner("concesionado", x)}
        opciones={DISPONIBILIDAD.map((d) => ({ valor: d, cuenta: cuenta((a) => disponibilidad(a) === d) }))} />
      <FiltroChips titulo="Estado" valor={v.estado} onCambio={(x) => f.poner("estado", x)} opciones={ESTADOS.map((e) => ({ valor: e, cuenta: cuenta((a) => a.estado === e) }))} />
      <FiltroChips titulo="Inventario" valor={v.inventario} onCambio={(x) => f.poner("inventario", x)}
        opciones={INVENTARIOS.map((i) => ({ valor: i, cuenta: cuenta((a) => a.inventario === i) }))} />
      <FiltroFecha titulo="Último mantenimiento" valor={v.mantenimiento} onCambio={(x) => f.poner("mantenimiento", x)} />
    </>
  );

  const columnas = useMemo<ColumnDef<Activo, unknown>[]>(
    () => [
      {
        id: "nombre", header: "Activo", accessorFn: (a) => a.nombre, meta: { principal: true },
        cell: ({ row: { original: a } }) => (
          <span className="flex min-w-0 flex-col gap-px">
            <span className="truncate font-semibold text-c10-title" title={a.nombre}>{a.nombre}</span>
            <span className="text-xs tabular-nums text-c10-faint">{a.folio}</span>
          </span>
        ),
      },
      { id: "clase", header: "Tipo", accessorFn: (a) => a.clase },
      { id: "estatus", header: "Estatus", accessorFn: disponibilidad, cell: ({ row }) => <Estatus a={row.original} /> },
      { id: "area", header: "Área", accessorFn: (a) => a.area ?? "---" },
      { id: "asignado", header: "Asignado a", accessorFn: (a) => a.asignado?.nombre ?? "Sin asignar", meta: { minimo: 170 } },
      { id: "inventario", header: "Inventario", accessorFn: inventarioTexto },
      { id: "adquisicion", header: "Adquisición", accessorFn: (a) => a.adquisicion ?? "", cell: ({ row }) => fmtFecha(row.original.adquisicion) || "---" },
      { id: "costo", header: "Costo", accessorFn: (a) => a.costo ?? -1, cell: ({ row }) => <span className="tabular-nums">{fmtCosto(row.original.costo) ?? "---"}</span> },
      { id: "mant", header: "Último mantenimiento", accessorFn: (a) => a.ultimo_mantenimiento ?? "", meta: { minimo: 170 }, cell: ({ row }) => fmtFecha(row.original.ultimo_mantenimiento) || "---" },
    ],
    [],
  );
  const tabla = useTabla({ datos, columnas, getId: (a) => a.id });
  const filasPagina = tabla.getRowModel().rows;

  const refrescar = () => qc.invalidateQueries({ queryKey: CLAVE_ACTIVOS });
  const borrar = async () => {
    if (!eliminar) return;
    setEliminando(true);
    try {
      await deleteActivo(eliminar.id);
      avisar("Se eliminó el activo");
      if (abierto?.id === eliminar.id) setAbierto(null);
      setEliminar(null);
      refrescar();
    } catch (e) {
      avisar(`No se pudo eliminar el activo: ${(e as Error).message}`);
    } finally {
      setEliminando(false);
    }
  };

  const vacio = (
    <EstadoVacio
      tipo={tipoVacio({ error: q0.error, filtrando: !!q.trim() || f.activos })}
      accion={q0.error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q0.refetch()}>Reintentar</Boton> : undefined}
    />
  );
  const Acciones = ({ a }: { a: Activo }) => (
    <>
      <BotonIcono titulo="Ver detalle" icono={<Eye />} onClick={() => setAbierto({ id: a.id, enTabla: false })} />
      {editable && <BotonIcono titulo="Editar" icono={<Pencil />} onClick={() => setEditor({ activo: a })} />}
      {editable && <BotonIcono titulo="Eliminar" icono={<Trash2 />} peligro onClick={() => setEliminar(a)} />}
    </>
  );
  const imagen = (a: Activo) => (a.foto ? <img src={a.foto.file_url} alt="" className="size-full object-cover" /> : undefined); // eslint-disable-line @next/next/no-img-element
  const seleccion = (r: (typeof filasPagina)[number]) => ({ marcada: r.getIsSelected(), onCambio: (x: boolean) => r.toggleSelected(x), titulo: `Seleccionar ${r.original.nombre}` });
  const lectura = (a: Activo) =>
    a.vehiculo ? fmtLectura(a.vehiculo.kilometraje.valor, "km") ?? fmtLectura(a.vehiculo.horometro.valor, "h") : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="m-0 text-xl font-semibold tracking-[-0.02em] text-c10-title">Activos</h2>
          <ChipKpi n={datos.length} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FiltrosCabecera angosto vista={vista} cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
          <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar activo" className="w-[260px]" />
          <SelectorVista vista={vista} onCambio={setVista} />
        </div>
      </div>

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista={vista} tope="96px">
        <div className="flex flex-col gap-4">
          {vista === "tabla" && (
            <Tabla
              tabla={tabla} seleccion fijarPrincipal claveAncho="empresa-activos" cargando={q0.isLoading} vacio={vacio}
              nombreFila={(a) => a.nombre} filaActiva={abierto?.enTabla ? abierto.id : null}
              acciones={(a) => (
                <>
                  <BotonIcono titulo="Ver detalle" icono={<Eye />} enTabla onClick={() => setAbierto({ id: a.id, enTabla: true })} {...PANEL_OJO} />
                  {editable && <BotonIcono titulo="Editar" icono={<Pencil />} enTabla onClick={() => setEditor({ activo: a })} />}
                  {editable && <BotonIcono titulo="Eliminar" icono={<Trash2 />} enTabla peligro onClick={() => setEliminar(a)} />}
                </>
              )}
            />
          )}

          {vista !== "tabla" && !filasPagina.length && !q0.isLoading && <div className="rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">{vacio}</div>}

          {vista === "cards" && !!filasPagina.length && (
            <RejillaCards>
              {filasPagina.map((r) => {
                const a = r.original;
                return (
                  <TarjetaCompacta
                    key={r.id} etiqueta={`Ver detalle de ${a.nombre}`} onAbrir={() => setAbierto({ id: a.id, enTabla: false })} seleccion={seleccion(r)}
                    imagen={imagen(a)} textoSinImagen="Sin foto" titulo={a.nombre} acciones={<Acciones a={a} />}
                  >
                    <div className="mb-1 flex flex-wrap gap-1.5"><Estatus a={a} /><ChipTipo>{a.clase}</ChipTipo></div>
                    <FilaDato icono={<Tag />} etiqueta="Marca y modelo">{marcaModelo(a)}</FilaDato>
                    <FilaDato icono={<MapPin />} etiqueta="Ubicación">{ubicacionArea(a)}</FilaDato>
                    <FilaDato icono={<UserRound />} etiqueta="Asignado a">{a.asignado?.nombre ?? "Sin asignar"}</FilaDato>
                    <FilaDato icono={<CalendarDays />} etiqueta="Último mantenimiento">{fmtFecha(a.ultimo_mantenimiento) || undefined}</FilaDato>
                    {lectura(a) && <FilaDato icono={<Gauge />} etiqueta="Lectura">{lectura(a)}</FilaDato>}
                  </TarjetaCompacta>
                );
              })}
            </RejillaCards>
          )}

          {vista === "lista" && !!filasPagina.length && (
            <ColumnaLista>
              {filasPagina.map((r) => {
                const a = r.original;
                return (
                  <TarjetaLista
                    key={r.id} etiqueta={`Ver detalle de ${a.nombre}`} onAbrir={() => setAbierto({ id: a.id, enTabla: false })} seleccion={seleccion(r)}
                    imagen={imagen(a)} textoSinImagen="Sin foto" titulo={a.nombre}
                    chips={<><Estatus a={a} /><ChipFolio folio={a.folio} /></>} acciones={<Acciones a={a} />}
                  >
                    <DatoLista nombre="Tipo">{a.clase}</DatoLista>
                    <DatoLista nombre="Marca y modelo">{marcaModelo(a)}</DatoLista>
                    <DatoLista nombre="Ubicación">{ubicacionArea(a)}</DatoLista>
                    <DatoLista nombre="Asignado a">{a.asignado?.nombre ?? "Sin asignar"}</DatoLista>
                    <DatoLista nombre="Inventario">{inventarioTexto(a)}</DatoLista>
                    <DatoLista nombre="Costo">{fmtCosto(a.costo)}</DatoLista>
                    <DatoLista nombre="Último mantenimiento">{fmtFecha(a.ultimo_mantenimiento) || undefined}</DatoLista>
                    {lectura(a) && <DatoLista nombre="Lectura">{lectura(a)}</DatoLista>}
                  </TarjetaLista>
                );
              })}
            </ColumnaLista>
          )}

          <Paginacion tabla={tabla} />
        </div>
      </ConFiltros>

      <BarraSeleccion tabla={tabla}>
        <BotonBarra blanco icono={<Download />}
          onClick={() => descargarCsv(csvActivos(tabla.getSelectedRowModel().rows.map((r) => r.original)), "activos")}>
          Exportar Activos
        </BotonBarra>
      </BarraSeleccion>

      {editable && <BotonFlotante etiqueta="Nuevo Activo" icono={<Plus />} onClick={() => setEditor({})} />}

      <PanelActivo
        id={abierto?.id ?? null} enTabla={abierto?.enTabla} editable={editable}
        onCerrar={() => setAbierto(null)} onEditar={(a) => setEditor({ activo: a })} onEliminar={setEliminar} onCambio={refrescar}
      />
      <ModalActivo abierto={!!editor} activo={editor?.activo} onCerrar={() => setEditor(null)} onGuardado={refrescar} />
      <ModalConfirmar
        abierto={!!eliminar} onCancelar={() => !eliminando && setEliminar(null)} onConfirmar={borrar}
        titulo="¿Eliminar activo?" etiqueta="Eliminar" peligro cargando={eliminando}
        descripcion="Se borra del inventario. Si tiene mantenimientos abiertos, ciérralos primero."
        elemento={eliminar ? `${eliminar.folio} · ${eliminar.nombre}` : undefined}
      />
    </div>
  );
}

function Estatus({ a }: { a: Activo }) {
  const d = disponibilidad(a);
  return <ChipEstado texto={a.estado === "Inactivo" ? "Inactivo" : d} tono={a.estado === "Inactivo" ? "neutral" : d === "Disponible" ? "success" : "warning"} />;
}
