"use client";
// ME-03 · Lista de empleados en 3 vistas (cards compactas, lista de cards y tabla) con
// filtros, buscador, paginación y panel de detalle. La misma lista se usa en Mi empresa
// (ME-03), dentro de un contrato (ME-11, con `contrato`: sin columna ni filtro de
// contratos y con los perfiles que tiene en ese contrato) y en Contratistas › Empleados
// (R-06). Cada pantalla pone sus acciones (eliminar, ligar, nuevo) y su botón flotante.
// Ficha: lkf-claude, contratistas_me03_empleados.md. Diseño: plataforma.dc.html,
// emTab (~2620) y emplVals (~8151).
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, Download, Eye, FileText, FolderCheck, HardHat, IdCard, MapPin, Pencil, RotateCw, Trash2 } from "lucide-react";
import {
  BarraCumplimiento, BarraSeleccion, Boton, BotonBarra, BotonCopiar, BotonIcono, Buscador, ChipEstado, ChipFolio, ChipTipo,
  ColumnaLista, DatoLista, EstadoVacio, FilaDato, Paginacion, RejillaCards, SelectorVista, Tabla, TarjetaCompacta, TarjetaLista, avisar,
  tipoVacio, useTabla, useVista,
} from "@/components/contratistas/ui";
import { ConFiltros, FiltroChips, FiltroInterruptor, FiltroLista, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { PANEL_OJO } from "@/components/contratistas/panel";
import { Avatar, ChipMas } from "@/components/contratistas/ligar";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { fmtMoneda } from "@/components/contratistas/contratos/contratoEmpleados";
import { BASE, hrefPestana } from "@/lib/contratistas/contexto";
import { getEmpleado } from "@/services/contratistas";
import type { Contrato, EmpleadoContratista } from "@/types/contratistas";
import { DetalleEmpleado, type EmpleadoAbierto } from "./DetalleEmpleado";
import { compararNombre } from "@/lib/contratistas/matriz";
import {
  CUMPLIMIENTO, LIBRE, contratistaDe, contratosFiltro, cumplimientoDe, descargarEmpleados, nombreContrato, type ContratistasDe,
} from "./empleados";

const Estatus = ({ e }: { e: EmpleadoContratista }) => <ChipEstado texto={e.estatus} tono={e.estatus === "Activo" ? "success" : "neutral"} />;
const perfilesPropios = (e: EmpleadoContratista) => e.perfiles.map((p) => p.nombre);
const unicos = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

/** Perfiles: los primeros `cuantos` y "+N" con tooltip. */
function Perfiles({ lista, cuantos = 2 }: { lista: string[]; cuantos?: number }) {
  if (!lista.length) return <span className="text-c10-faint">---</span>;
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5">
      {cuantos === 1 ? <span className="truncate">{lista[0]}</span> : lista.slice(0, cuantos).map((p) => <ChipTipo key={p}>{p}</ChipTipo>)}
      {lista.length > cuantos && <ChipMas titulo="Perfiles" lista={lista.slice(cuantos)} icono={<HardHat />} />}
    </span>
  );
}

/** Contratos ligados por folio, o "Libre" si no está en ninguno. */
function Contratos({ e }: { e: EmpleadoContratista }) {
  if (!e.contratos?.length) return <ChipTipo>{LIBRE}</ChipTipo>;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className="truncate tabular-nums">{e.contratos.map((k) => `#${k.folio}`).join(", ")}</span>
      <ChipMas titulo="Contratos ligados" lista={e.contratos.map(nombreContrato)} icono={<FileText />} />
    </span>
  );
}

function Copiable({ valor, etiqueta }: { valor?: string; etiqueta: string }) {
  if (!valor) return <span className="text-c10-faint">---</span>;
  return (
    <span className="flex items-center gap-1 whitespace-nowrap tabular-nums">
      {valor}
      <BotonCopiar valor={valor} etiqueta={etiqueta} />
    </span>
  );
}

/** Columna Contratista (R-06): iniciales, razón social que abre su detalle y RFC. */
function Contratista({ e, c, onVer }: { e: EmpleadoContratista; c?: ContratistasDe[string]; onVer: () => void }) {
  const nombre = c?.razon_social ?? e.empresa?.razon_social;
  if (!nombre) return <span className="text-c10-faint">---</span>;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar nombre={nombre} tam={32} />
      <span className="flex min-w-0 flex-col items-start">
        {c ? (
          <button type="button" title="Ver contratista" onClick={onVer} {...PANEL_OJO} className="max-w-full truncate text-left font-medium text-c10-title hover:underline">
            {nombre}
          </button>
        ) : (
          <span className="max-w-full truncate font-medium text-c10-title">{nombre}</span>
        )}
        {c?.rfc && <span className="text-xs tabular-nums text-c10-faint">{c.rfc}</span>}
      </span>
    </span>
  );
}

/** Clic: abre el detalle en Documentos (diseño: e.cmGo). */
const Cumplimiento = ({ e, onVer }: { e: EmpleadoContratista; onVer?: () => void }) =>
  e.cumplimiento_pct == null ? (
    <span className="text-c10-faint">Sin requerimientos</span>
  ) : (
    <BarraCumplimiento pct={e.cumplimiento_pct} detalle={`Cumplimiento documental: ${e.cumplimiento_pct}% · Ver documentos`} onClick={onVer} />
  );

export interface EmpleadosListaProps {
  /** Para recordar la vista elegida y el ancho de la columna principal. */
  clave: string;
  consulta: { data?: { items: EmpleadoContratista[] }; isLoading: boolean; error: unknown; refetch: () => unknown };
  /** Dentro de un contrato: sin contratos, perfiles del contrato y detalle con "En este contrato". */
  contrato?: Contrato;
  /** Perfiles que muestra y filtra (por omisión, los del empleado). */
  perfilesDe?: (e: EmpleadoContratista) => string[];
  /** Perfiles que siempre salen en el filtro aunque nadie los tenga (los que pide el contrato). */
  perfilesFiltro?: string[];
  /** Casillas, "Seleccionar todos" y "Descargar Registros". */
  seleccion?: boolean;
  /** Botón Editar por empleado. */
  onEditar?: (e: EmpleadoContratista) => void;
  /** Botón Eliminar por empleado (solo a los activos: eliminar = pasar a Inactivo). */
  onEliminar?: (e: EmpleadoContratista) => void;
  /** Texto de "sin registros". */
  vacio: { titulo: string; texto: string };
  resaltados?: string[];
  /**
   * R-06 · Contratistas › Empleados: el contratista de cada empleado (por id de su empresa).
   * Con esto salen la columna, el dato y el filtro Contratista.
   */
  contratistas?: ContratistasDe;
  /** Panel de detalle propio (ME-04 en Mi empresa); sin él, el de solo lectura. */
  detalle?: (abierto: EmpleadoAbierto | null, cerrar: () => void) => ReactNode;
  /** Botón flotante y modales de la pantalla. */
  children?: ReactNode;
}

export function EmpleadosLista({
  clave, consulta, contrato, perfilesDe = perfilesPropios, perfilesFiltro = [], seleccion, onEditar, onEliminar, vacio: textoVacio, resaltados = [],
  contratistas, detalle, children,
}: EmpleadosListaProps) {
  const conContratos = !contrato;
  const router = useRouter();
  const pathname = usePathname();
  const nombreContratista = (e: EmpleadoContratista) => contratistaDe(e, contratistas)?.razon_social ?? e.empresa?.razon_social ?? "";
  // "Ver contratista": abre su detalle (R-05) y regresa a esta pestaña.
  const verContratista = (e: EmpleadoContratista) => {
    const c = contratistaDe(e, contratistas);
    if (c) router.push(`${BASE}/contratistas/${c.relacionId}?desde=${encodeURIComponent(hrefPestana(pathname, "empleados"))}`);
  };
  const [q, setQ] = useState("");
  const [vista, setVista] = useVista(clave, "cards");
  const [abierto, setAbierto] = useState<EmpleadoAbierto | null>(null);
  // Las columnas se memorizan: la celda de cumplimiento abre por esta referencia.
  const abrirRef = useRef<(e: EmpleadoContratista, enTabla: boolean, tab?: EmpleadoAbierto["tab"]) => void>(() => {});
  const f = useFiltros(
    { usuario: false, estatus: [] as string[], cumplimiento: [] as string[], perfil: [] as string[], contratista: [] as string[], contrato: [] as string[] },
    { url: conContratos },
  );
  const v = f.valores;

  const base = useMemo(() => consulta.data?.items ?? [], [consulta.data]);
  const datos = useMemo(
    () =>
      base.filter(
        (e) =>
          coincide(q, e.nombre, e.folio, e.curp, e.rfc, e.nss, e.usuario?.username, e.centro_trabajo?.nombre, ...perfilesDe(e), contratistas ? nombreContratista(e) : undefined) &&
          (!v.usuario || !!e.usuario) &&
          enLista(v.estatus, e.estatus) &&
          enLista(v.cumplimiento, cumplimientoDe(e)) &&
          (!v.perfil.length || perfilesDe(e).some((p) => v.perfil.includes(p))) &&
          (!contratistas || enLista(v.contratista, nombreContratista(e))) &&
          (!conContratos || !v.contrato.length || contratosFiltro(e).some((k) => v.contrato.includes(k))),
      ).sort((a, b) => compararNombre(a.nombre, b.nombre)),
    [base, q, v], // eslint-disable-line react-hooks/exhaustive-deps
  );

  /* ---------- Filtros (orden del diseño: Usuario, Estatus, Cumplimiento, Perfil, Contratista, Contrato) ---------- */

  const cuenta = (pasa: (e: EmpleadoContratista) => boolean) => base.filter(pasa).length;
  const opcionesPerfil = unicos([...perfilesFiltro, ...base.flatMap(perfilesDe)]).map((p) => ({ valor: p, cuenta: cuenta((e) => perfilesDe(e).includes(p)) }));
  const nombresContrato = unicos(base.flatMap((e) => (e.contratos ?? []).map(nombreContrato)));
  const opcionesContratista = unicos(base.map(nombreContratista)).map((k) => ({ valor: k, cuenta: cuenta((e) => nombreContratista(e) === k) }));
  const opcionesContrato = [LIBRE, ...nombresContrato].map((k) => ({ valor: k, cuenta: cuenta((e) => contratosFiltro(e).includes(k)) }));
  const controles = (
    <>
      <FiltroInterruptor titulo="Usuario" descripcion="Solo con usuario de Clave 10" valor={v.usuario} onCambio={(x) => f.poner("usuario", x)} />
      <FiltroChips titulo="Estatus" opciones={["Activo", "Inactivo"].map((s) => ({ valor: s, cuenta: cuenta((e) => e.estatus === s) }))} valor={v.estatus} onCambio={(x) => f.poner("estatus", x)} />
      <FiltroChips titulo="Cumplimiento" opciones={CUMPLIMIENTO.map((s) => ({ valor: s, cuenta: cuenta((e) => cumplimientoDe(e) === s) }))} valor={v.cumplimiento} onCambio={(x) => f.poner("cumplimiento", x)} />
      {conContratos ? (
        <FiltroLista titulo="Perfil" placeholder="Selecciona un perfil" opciones={opcionesPerfil} valor={v.perfil} onCambio={(x) => f.poner("perfil", x)} />
      ) : (
        <FiltroChips titulo="Perfil" opciones={opcionesPerfil} valor={v.perfil} onCambio={(x) => f.poner("perfil", x)} />
      )}
      {contratistas && (
        <FiltroLista titulo="Contratista" placeholder="Selecciona un contratista" opciones={opcionesContratista} valor={v.contratista} onCambio={(x) => f.poner("contratista", x)} />
      )}
      {conContratos && (
        <FiltroLista titulo="Contrato" placeholder="Selecciona un contrato" opciones={opcionesContrato} valor={v.contrato} onCambio={(x) => f.poner("contrato", x)} />
      )}
    </>
  );

  /* ---------- Tabla (columnas de la ficha; Estatus va aparte porque el kit no lleva el punto en el avatar) ---------- */

  const columnas = useMemo<ColumnDef<EmpleadoContratista, unknown>[]>(
    () => [
      {
        id: "nombre", header: "Empleado", accessorFn: (e) => e.nombre, meta: { principal: true },
        cell: ({ row: { original: e } }) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar nombre={e.nombre} tam={32} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-semibold text-c10-title" title={e.nombre}>{e.nombre}</span>
              <span className="text-xs tabular-nums text-c10-faint">{e.folio || "---"}</span>
            </span>
          </span>
        ),
      },
      ...(contratistas
        ? [{
            id: "contratista", header: "Contratista", accessorFn: nombreContratista, meta: { minimo: 220 },
            cell: ({ row: { original: e } }: { row: { original: EmpleadoContratista } }) => <Contratista e={e} c={contratistaDe(e, contratistas)} onVer={() => verContratista(e)} />,
          }]
        : []),
      { id: "cumplimiento", header: "Cumplimiento", accessorFn: (e) => e.cumplimiento_pct ?? -1, meta: { minimo: 160 }, cell: ({ row }) => <Cumplimiento e={row.original} onVer={() => abrirRef.current(row.original, true, "documentos")} /> },
      { id: "perfiles", header: "Perfiles", enableSorting: false, meta: { minimo: 200 }, cell: ({ row }) => <Perfiles lista={perfilesDe(row.original)} /> },
      { id: "curp", header: "CURP", accessorFn: (e) => e.curp, cell: ({ row }) => <Copiable valor={row.original.curp} etiqueta="CURP" /> },
      { id: "nss", header: "NSS", accessorFn: (e) => e.nss ?? "", cell: ({ row }) => <Copiable valor={row.original.nss} etiqueta="NSS" /> },
      { id: "rfc", header: "RFC", accessorFn: (e) => e.rfc ?? "", cell: ({ row }) => <Copiable valor={row.original.rfc} etiqueta="RFC" /> },
      { id: "centro", header: "Centro de trabajo", accessorFn: (e) => e.centro_trabajo?.nombre ?? "---", meta: { minimo: 170 } },
      { id: "registro", header: "Reg. patronal", accessorFn: (e) => e.registro_patronal ?? "---" },
      { id: "sbc", header: "SBC", accessorFn: (e) => e.salario_base_cotizacion ?? 0, meta: { derecha: true }, cell: ({ row }) => fmtMoneda(row.original.salario_base_cotizacion) ?? "---" },
      { id: "alta", header: "Alta IMSS", accessorFn: (e) => e.alta_imss ?? "", cell: ({ row }) => <span className="whitespace-nowrap">{fmtFecha(row.original.alta_imss)}</span> },
      ...(conContratos
        ? [{ id: "contratos", header: "Contratos", accessorFn: (e: EmpleadoContratista) => e.contratos?.length ?? 0, meta: { minimo: 150 }, cell: ({ row }: { row: { original: EmpleadoContratista } }) => <Contratos e={row.original} /> }]
        : []),
      { id: "estatus", header: "Estatus", accessorFn: (e) => e.estatus, cell: ({ row }) => <Estatus e={row.original} /> },
    ],
    [contrato, contratistas], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const tabla = useTabla({ datos, columnas, getId: (e) => e.id });
  const filasPagina = tabla.getRowModel().rows;

  const abrir = (e: EmpleadoContratista, enTabla: boolean, tab?: EmpleadoAbierto["tab"]) => {
    setAbierto({ e, enTabla, tab });
    // El panel propio trae su detalle.
    if (!detalle) getEmpleado(e.id).then((x) => setAbierto((a) => (a?.e.id === x.id ? { ...a, e: x } : a))).catch(() => {});
  };
  abrirRef.current = abrir;

  const descargar = () => {
    const elegidos = tabla.getSelectedRowModel().rows.map((r) => r.original);
    descargarEmpleados(elegidos, contratistas);
    avisar(elegidos.length === 1 ? "Se descargó 1 registro" : `Se descargaron ${elegidos.length} registros`, "exito");
  };

  /* ---------- Vista ---------- */

  const filtrando = !!q.trim() || f.activos;
  const vacio = consulta.error ? (
    <EstadoVacio
      tipo={tipoVacio({ error: consulta.error })}
      accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => consulta.refetch()}>Reintentar</Boton>}
    />
  ) : filtrando ? (
    <EstadoVacio tipo="sin-resultados" />
  ) : (
    <EstadoVacio tipo="sin-registros" titulo={textoVacio.titulo} texto={textoVacio.texto} />
  );
  const foto = (e: EmpleadoContratista) =>
    e.foto ? <img src={e.foto.file_url} alt="" className="size-full object-cover" /> : undefined; // eslint-disable-line @next/next/no-img-element
  const eliminable = (e: EmpleadoContratista) => !!onEliminar && e.estatus === "Activo";
  const botonEliminar = (e: EmpleadoContratista, enTabla?: boolean) => (
    <BotonIcono titulo="Eliminar" icono={<Trash2 />} peligro enTabla={enTabla} onClick={() => onEliminar?.(e)} />
  );
  const botonEditar = (e: EmpleadoContratista, enTabla?: boolean) => (
    <BotonIcono titulo="Editar" icono={<Pencil />} enTabla={enTabla} onClick={() => onEditar?.(e)} />
  );
  // En las cards el clic abre el detalle; si no hay acciones de edición queda el ojo.
  const accionesCard = (e: EmpleadoContratista) =>
    onEditar || onEliminar ? (
      <>
        {onEditar && botonEditar(e)}
        {eliminable(e) && botonEliminar(e)}
      </>
    ) : (
      <BotonIcono titulo="Ver detalle" icono={<Eye />} onClick={() => abrir(e, false)} />
    );
  const casilla = (r: (typeof filasPagina)[number]) =>
    seleccion ? { marcada: r.getIsSelected(), onCambio: (x: boolean) => r.toggleSelected(x), titulo: `Seleccionar ${r.original.nombre}` } : undefined;
  // La barra de cumplimiento abre el detalle en Documentos (diseño: e.cmGo).
  const verCumplimiento = (e: EmpleadoContratista) => abrir(e, false, "documentos");
  const tituloCumplimiento = (e: EmpleadoContratista) => `Cumplimiento documental: ${e.cumplimiento_pct}% · Ver documentos`;

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista titulo="Empleados" kpi={datos.length} onRecargar={() => consulta.refetch()} vista={<SelectorVista vista={vista} onCambio={setVista} />}>
        <FiltrosCabecera angosto vista={vista} cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar empleado" className="w-[260px]" />
      </CabeceraLista>

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista={vista} tope="96px">
        <div className="flex flex-col gap-4">
          {vista === "tabla" && (
            <Tabla
              tabla={tabla} seleccion={seleccion} fijarPrincipal claveAncho={clave} cargando={consulta.isLoading} vacio={vacio}
              nombreFila={(e) => e.nombre} filaActiva={abierto?.enTabla ? abierto.e.id : null} resaltadas={resaltados}
              acciones={(e) => (
                <>
                  <BotonIcono titulo="Ver detalle" icono={<Eye />} enTabla onClick={() => abrir(e, true)} {...PANEL_OJO} />
                  {onEditar && botonEditar(e, true)}
                  {eliminable(e) && botonEliminar(e, true)}
                </>
              )}
            />
          )}

          {vista !== "tabla" && consulta.isLoading && <div className="h-[280px] rounded-xl c10-sk" />}
          {vista !== "tabla" && !filasPagina.length && !consulta.isLoading && (
            <div className="rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">{vacio}</div>
          )}

          {vista === "cards" && !!filasPagina.length && (
            <RejillaCards>
              {filasPagina.map((r) => {
                const e = r.original;
                return (
                  <div key={r.id}>
                    <TarjetaCompacta
                      resaltada={resaltados.includes(e.id)} etiqueta={`Ver detalle de ${e.nombre}`} onAbrir={() => abrir(e, false)} seleccion={casilla(r)} imagen={foto(e)}
                      textoSinImagen="Sin foto" titulo={e.nombre} estatus={{ texto: e.estatus, activo: e.estatus === "Activo" }}
                      acciones={accionesCard(e)}
                    >
                      {e.cumplimiento_pct != null && (
                        <BarraCumplimiento pct={e.cumplimiento_pct} icono={<FolderCheck />} detalle={tituloCumplimiento(e)} onClick={() => verCumplimiento(e)} />
                      )}
                      {contratistas && <FilaDato icono={<Building2 />} etiqueta="Contratista">{nombreContratista(e) || undefined}</FilaDato>}
                      <FilaDato icono={<HardHat />} etiqueta="Perfiles">{perfilesDe(e).length ? <Perfiles lista={perfilesDe(e)} cuantos={1} /> : undefined}</FilaDato>
                      <FilaDato icono={<IdCard />} etiqueta="RFC" copiar={e.rfc}>{e.rfc}</FilaDato>
                      <FilaDato icono={<IdCard />} etiqueta="CURP" copiar={e.curp}>{e.curp}</FilaDato>
                      <FilaDato icono={<IdCard />} etiqueta="NSS" copiar={e.nss}>{e.nss}</FilaDato>
                      <FilaDato icono={<MapPin />} etiqueta="Centro">{e.centro_trabajo?.nombre}</FilaDato>
                      {conContratos && <FilaDato icono={<FileText />} etiqueta="Contratos"><Contratos e={e} /></FilaDato>}
                    </TarjetaCompacta>
                  </div>
                );
              })}
            </RejillaCards>
          )}

          {vista === "lista" && !!filasPagina.length && (
            <ColumnaLista>
              {filasPagina.map((r) => {
                const e = r.original;
                return (
                  <div key={r.id}>
                    <TarjetaLista
                      resaltada={resaltados.includes(e.id)} etiqueta={`Ver detalle de ${e.nombre}`} onAbrir={() => abrir(e, false)} seleccion={casilla(r)} imagen={foto(e)}
                      textoSinImagen="Sin foto" titulo={e.nombre} chips={<><Estatus e={e} />{e.folio && <ChipFolio folio={e.folio} />}</>}
                      acciones={accionesCard(e)}
                    >
                      {/* Orden del diseño (emRows.metas): cumplimiento arriba y sin Usuario. */}
                      {e.cumplimiento_pct != null && (
                        <BarraCumplimiento pct={e.cumplimiento_pct} variante="bloque" onClick={() => verCumplimiento(e)} />
                      )}
                      {contratistas && <DatoLista nombre="Contratista">{nombreContratista(e) || undefined}</DatoLista>}
                      <DatoLista nombre="Perfiles"><Perfiles lista={perfilesDe(e)} cuantos={1} /></DatoLista>
                      <DatoLista nombre="Centros de trabajo">{e.centro_trabajo?.nombre}</DatoLista>
                      <DatoLista nombre="CURP" copiar={e.curp}>{e.curp}</DatoLista>
                      <DatoLista nombre="RFC" copiar={e.rfc}>{e.rfc}</DatoLista>
                      <DatoLista nombre="NSS" copiar={e.nss}>{e.nss}</DatoLista>
                      <DatoLista nombre="Registro patronal">{e.registro_patronal}</DatoLista>
                      <DatoLista nombre="SBC">{fmtMoneda(e.salario_base_cotizacion)}</DatoLista>
                      <DatoLista nombre="Alta IMSS">{e.alta_imss ? fmtFecha(e.alta_imss) : undefined}</DatoLista>
                      {conContratos && <DatoLista nombre="Contratos"><Contratos e={e} /></DatoLista>}
                    </TarjetaLista>
                  </div>
                );
              })}
            </ColumnaLista>
          )}

          <Paginacion tabla={tabla} />
        </div>
      </ConFiltros>

      {seleccion && (
        <BarraSeleccion tabla={tabla}>
          <BotonBarra blanco icono={<Download />} onClick={descargar}>Descargar Registros</BotonBarra>
        </BarraSeleccion>
      )}

      {children}

      {detalle ? detalle(abierto, () => setAbierto(null)) : <DetalleEmpleado abierto={abierto} contrato={contrato} onCerrar={() => setAbierto(null)} />}
    </div>
  );
}
