"use client";
// ME-11 · Detalle del contrato, pestaña Empleados: la lista de empleados (3 vistas) limitada
// a los ligados al contrato, sin columna ni filtro de contratos; detalle en solo lectura y
// botón "Ligar Empleados" con el modal de F0-15. Quitar a alguien del contrato es de ME-05.
// Ficha: lkf-claude, contratistas_me11_contrato_pestanas.md. Diseño: plataforma.dc.html,
// emTab (~2620), efabShow (~3387), clkOpen (~3388), clkVals (~5528) y emplVals (~8151).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, Eye, Fingerprint, HardHat, IdCard, RotateCw, UserPlus } from "lucide-react";
import {
  BarraCumplimiento, Boton, BotonCopiar, BotonFlotante, BotonIcono, Buscador, ChipEstado, ChipFolio, ChipKpi, ChipTipo, ColumnaLista,
  DatoLista, EstadoVacio, FilaDato, Paginacion, RejillaCards, SelectorVista, Tabla, TarjetaCompacta, TarjetaLista, tipoVacio, useTabla,
  useVista,
} from "@/components/contratistas/ui";
import { ConFiltros, FiltroChips, FiltroInterruptor, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { Dato, Datos, PANEL_OJO, PanelDetalle, TarjetaPanel } from "@/components/contratistas/panel";
import { Avatar, ChipMas, ModalLigarEmpleados, useResaltados } from "@/components/contratistas/ligar";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { getEmpleado, ligarContratoEmpleado, listEmpleados } from "@/services/contratistas";
import type { Contrato, EmpleadoContratista } from "@/types/contratistas";
import { NO_LIGABLE, filasLigar, fmtMoneda, perfilesEnContrato, perfilesParaLigar, sinPerfilDelContrato } from "./contratoEmpleados";
import { useEmpleadosContrato, useLadoContrato, useRefrescarContrato } from "./useContrato";

const CUMPLIMIENTO = ["Completo", "Incompleto"] as const;
const cumplimientoDe = (e: EmpleadoContratista) => (e.cumplimiento_pct == null || e.cumplimiento_pct >= 100 ? "Completo" : "Incompleto");
const Estatus = ({ e }: { e: EmpleadoContratista }) => <ChipEstado texto={e.estatus} tono={e.estatus === "Activo" ? "success" : "neutral"} />;

/** Perfiles en el contrato: los primeros 2 y "+N" con tooltip. */
function Perfiles({ lista }: { lista: string[] }) {
  if (!lista.length) return <span className="text-c10-faint">---</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {lista.slice(0, 2).map((p) => <ChipTipo key={p}>{p}</ChipTipo>)}
      {lista.length > 2 && <ChipMas titulo="Perfiles" lista={lista.slice(2)} icono={<HardHat />} />}
    </span>
  );
}

export function ContratoEmpleados() {
  const { contrato } = useContratistasContexto();
  if (!contrato) return null;
  return <Lista c={contrato} />;
}

function Lista({ c }: { c: Contrato }) {
  // Los empleados son del contratista: solo él liga (desde aquí o desde el empleado, ME-05).
  const { somosContratista } = useLadoContrato();
  const puedeLigar = somosContratista && !NO_LIGABLE.includes(c.estatus);
  const refrescar = useRefrescarContrato(c);
  const empleadosQ = useEmpleadosContrato(c);
  // Para el modal: los activos de la empresa propia, con sus otros contratos.
  const disponiblesQ = useQuery({
    queryKey: ["contratistas", "empleados", "activos"],
    queryFn: () => listEmpleados({ estatus: "Activo", limit: 1000 }),
    enabled: puedeLigar,
  });

  const [q, setQ] = useState("");
  const [vista, setVista] = useVista("contrato-empleados", "cards");
  const [abierto, setAbierto] = useState<{ e: EmpleadoContratista; enTabla: boolean } | null>(null);
  const [ligar, setLigar] = useState(false);
  const { resaltados, resaltar } = useResaltados();
  const f = useFiltros({ perfil: [] as string[], estatus: [] as string[], cumplimiento: [] as string[], usuario: false }, { url: false });
  const v = f.valores;

  const perfiles = (e: EmpleadoContratista) => perfilesEnContrato(c, e.id).map((p) => p.nombre);
  const base = useMemo(() => empleadosQ.data?.items ?? [], [empleadosQ.data]);
  const datos = useMemo(
    () =>
      base.filter(
        (e) =>
          coincide(q, e.nombre, e.folio, e.curp, e.rfc, e.nss, e.usuario?.username, e.centro_trabajo?.nombre, ...perfiles(e)) &&
          (!v.perfil.length || perfiles(e).some((p) => v.perfil.includes(p))) &&
          enLista(v.estatus, e.estatus) &&
          enLista(v.cumplimiento, cumplimientoDe(e)) &&
          (!v.usuario || !!e.usuario),
      ),
    [base, q, v], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const cuenta = (pasa: (e: EmpleadoContratista) => boolean) => base.filter(pasa).length;
  const nombresPerfil = [...new Set(c.perfiles.map((p) => p.perfil.nombre).concat(base.flatMap(perfiles)))].sort((a, b) => a.localeCompare(b, "es"));
  const controles = (
    <>
      <FiltroChips titulo="Perfil" opciones={nombresPerfil.map((p) => ({ valor: p, cuenta: cuenta((e) => perfiles(e).includes(p)) }))} valor={v.perfil} onCambio={(x) => f.poner("perfil", x)} />
      <FiltroChips titulo="Estatus" opciones={["Activo", "Inactivo"].map((s) => ({ valor: s, cuenta: cuenta((e) => e.estatus === s) }))} valor={v.estatus} onCambio={(x) => f.poner("estatus", x)} />
      <FiltroChips titulo="Cumplimiento" opciones={CUMPLIMIENTO.map((s) => ({ valor: s, cuenta: cuenta((e) => cumplimientoDe(e) === s) }))} valor={v.cumplimiento} onCambio={(x) => f.poner("cumplimiento", x)} />
      <FiltroInterruptor titulo="Usuario" descripcion="Solo con usuario de Clave 10" valor={v.usuario} onCambio={(x) => f.poner("usuario", x)} />
    </>
  );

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
      { id: "perfiles", header: "Perfiles", enableSorting: false, meta: { minimo: 200 }, cell: ({ row }) => <Perfiles lista={perfiles(row.original)} /> },
      { id: "curp", header: "CURP", accessorFn: (e) => e.curp, cell: ({ row }) => <Copiable valor={row.original.curp} etiqueta="CURP" /> },
      { id: "rfc", header: "RFC", accessorFn: (e) => e.rfc ?? "", cell: ({ row }) => <Copiable valor={row.original.rfc} etiqueta="RFC" /> },
      { id: "nss", header: "NSS", accessorFn: (e) => e.nss ?? "", cell: ({ row }) => <Copiable valor={row.original.nss} etiqueta="NSS" /> },
      { id: "registro", header: "Reg. patronal", accessorFn: (e) => e.registro_patronal ?? "---" },
      { id: "sbc", header: "SBC", accessorFn: (e) => e.salario_base_cotizacion ?? 0, meta: { derecha: true }, cell: ({ row }) => fmtMoneda(row.original.salario_base_cotizacion) ?? "---" },
      { id: "alta", header: "Alta IMSS", accessorFn: (e) => e.alta_imss ?? "", cell: ({ row }) => <span className="whitespace-nowrap">{fmtFecha(row.original.alta_imss)}</span> },
      { id: "centro", header: "Centro de trabajo", accessorFn: (e) => e.centro_trabajo?.nombre ?? "---", meta: { minimo: 170 } },
      { id: "usuario", header: "Usuario", accessorFn: (e) => e.usuario?.username ?? "---" },
      {
        id: "cumplimiento", header: "Cumplimiento", accessorFn: (e) => e.cumplimiento_pct ?? -1, meta: { minimo: 160 },
        cell: ({ row: { original: e } }) => (e.cumplimiento_pct == null ? <span className="text-c10-faint">Sin requerimientos</span> : <BarraCumplimiento pct={e.cumplimiento_pct} />),
      },
      { id: "estatus", header: "Estatus", accessorFn: (e) => e.estatus, cell: ({ row }) => <Estatus e={row.original} /> },
    ],
    [c], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const tabla = useTabla({ datos, columnas, getId: (e) => e.id });
  const filasPagina = tabla.getRowModel().rows;

  const abrir = (e: EmpleadoContratista, enTabla: boolean) => {
    setAbierto({ e, enTabla });
    getEmpleado(e.id).then((x) => setAbierto((a) => (a?.e.id === x.id ? { ...a, e: x } : a))).catch(() => {});
  };

  /* ---------- Ligar ---------- */

  const propios = useMemo(() => disponiblesQ.data?.items ?? [], [disponiblesQ.data]);
  const filasModal = useMemo(() => filasLigar(c, propios), [c, propios]);

  const alLigar = async (ids: string[]) => {
    const elegidos = propios.filter((e) => ids.includes(e.id));
    const sinPerfil = sinPerfilDelContrato(c, elegidos);
    if (sinPerfil.length) {
      const pide = c.perfiles.map((p) => p.perfil.nombre).join(", ");
      const quien = sinPerfil.length === 1 ? `${sinPerfil[0].nombre} no tiene` : `${sinPerfil.map((e) => e.nombre).join(", ")} no tienen`;
      throw new Error(`${quien} ninguno de los perfiles que pide el contrato (${pide}). Asígnaselo en su detalle o quítalo de la selección.`);
    }
    for (const e of elegidos) await ligarContratoEmpleado(e.id, c.id, perfilesParaLigar(c, e));
    await refrescar();
    resaltar(ids);
  };

  /* ---------- Vista ---------- */

  const filtrando = !!q.trim() || f.activos;
  const vacio = empleadosQ.error ? (
    <EstadoVacio
      tipo={tipoVacio({ error: empleadosQ.error })}
      accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => empleadosQ.refetch()}>Reintentar</Boton>}
    />
  ) : filtrando ? (
    <EstadoVacio tipo="sin-resultados" />
  ) : (
    <EstadoVacio
      tipo="sin-registros"
      titulo="Sin empleados ligados"
      texto={puedeLigar ? "Liga empleados al contrato con el botón Ligar Empleados." : "El contratista todavía no liga empleados a este contrato."}
    />
  );
  const foto = (e: EmpleadoContratista) =>
    e.foto ? <img src={e.foto.file_url} alt="" className="size-full object-cover" /> : undefined; // eslint-disable-line @next/next/no-img-element
  const ojo = (e: EmpleadoContratista) => <BotonIcono titulo="Ver detalle" icono={<Eye />} onClick={() => abrir(e, false)} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="m-0 text-xl font-semibold tracking-[-0.02em] text-c10-title">Empleados</h2>
          <ChipKpi n={datos.length} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FiltrosCabecera angosto vista={vista} cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
          <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar empleado" className="w-[260px]" />
          <SelectorVista vista={vista} onCambio={setVista} />
        </div>
      </div>

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista={vista} tope="96px">
        <div className="flex flex-col gap-4">
          {vista === "tabla" && (
            <Tabla
              tabla={tabla} fijarPrincipal claveAncho="contrato-empleados" cargando={empleadosQ.isLoading} vacio={vacio}
              nombreFila={(e) => e.nombre} filaActiva={abierto?.enTabla ? abierto.e.id : null} resaltadas={resaltados}
              acciones={(e) => <BotonIcono titulo="Ver detalle" icono={<Eye />} enTabla onClick={() => abrir(e, true)} {...PANEL_OJO} />}
            />
          )}

          {vista !== "tabla" && empleadosQ.isLoading && <div className="h-[280px] animate-pulse rounded-xl bg-c10-skeleton" />}
          {vista !== "tabla" && !filasPagina.length && !empleadosQ.isLoading && (
            <div className="rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">{vacio}</div>
          )}

          {vista === "cards" && !!filasPagina.length && (
            <RejillaCards>
              {filasPagina.map(({ original: e }) => (
                <div key={e.id} className={resaltados.includes(e.id) ? "rounded-xl ring-2 ring-c10-acc" : undefined}>
                  <TarjetaCompacta
                    etiqueta={`Ver detalle de ${e.nombre}`} onAbrir={() => abrir(e, false)} imagen={foto(e)} textoSinImagen="Sin foto"
                    titulo={e.nombre} estatus={{ texto: e.estatus, activo: e.estatus === "Activo" }} acciones={ojo(e)}
                  >
                    <FilaDato icono={<HardHat />} etiqueta="Perfiles">{perfiles(e).join(", ") || undefined}</FilaDato>
                    <FilaDato icono={<Fingerprint />} etiqueta="CURP" copiar={e.curp}>{e.curp}</FilaDato>
                    <FilaDato icono={<IdCard />} etiqueta="NSS" copiar={e.nss}>{e.nss}</FilaDato>
                    <FilaDato icono={<Building2 />} etiqueta="Centro">{e.centro_trabajo?.nombre}</FilaDato>
                    {e.cumplimiento_pct != null && <BarraCumplimiento pct={e.cumplimiento_pct} />}
                  </TarjetaCompacta>
                </div>
              ))}
            </RejillaCards>
          )}

          {vista === "lista" && !!filasPagina.length && (
            <ColumnaLista>
              {filasPagina.map(({ original: e }) => (
                <div key={e.id} className={resaltados.includes(e.id) ? "rounded-xl ring-2 ring-c10-acc" : undefined}>
                  <TarjetaLista
                    etiqueta={`Ver detalle de ${e.nombre}`} onAbrir={() => abrir(e, false)} imagen={foto(e)} textoSinImagen="Sin foto"
                    titulo={e.nombre} chips={<><Estatus e={e} />{e.folio && <ChipFolio folio={e.folio} />}</>} acciones={ojo(e)}
                  >
                    <DatoLista nombre="Perfiles"><Perfiles lista={perfiles(e)} /></DatoLista>
                    <DatoLista nombre="CURP" copiar={e.curp}>{e.curp}</DatoLista>
                    <DatoLista nombre="RFC" copiar={e.rfc}>{e.rfc}</DatoLista>
                    <DatoLista nombre="NSS" copiar={e.nss}>{e.nss}</DatoLista>
                    <DatoLista nombre="Reg. patronal">{e.registro_patronal}</DatoLista>
                    <DatoLista nombre="SBC">{fmtMoneda(e.salario_base_cotizacion)}</DatoLista>
                    <DatoLista nombre="Alta IMSS">{e.alta_imss ? fmtFecha(e.alta_imss) : undefined}</DatoLista>
                    <DatoLista nombre="Centro de trabajo">{e.centro_trabajo?.nombre}</DatoLista>
                    <DatoLista nombre="Usuario">{e.usuario?.username}</DatoLista>
                    {e.cumplimiento_pct != null && <BarraCumplimiento pct={e.cumplimiento_pct} variante="bloque" />}
                  </TarjetaLista>
                </div>
              ))}
            </ColumnaLista>
          )}

          <Paginacion tabla={tabla} />
        </div>
      </ConFiltros>

      {puedeLigar && (
        <>
          <BotonFlotante etiqueta="Ligar Empleados" icono={<UserPlus />} onClick={() => setLigar(true)} />
          <ModalLigarEmpleados
            abierto={ligar} onCerrar={() => setLigar(false)} objeto={c.objeto} folio={c.folio} empleados={filasModal} onLigar={alLigar}
          />
        </>
      )}

      <DetalleEmpleado abierto={abierto} c={c} onCerrar={() => setAbierto(null)} />
    </div>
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

/** Detalle del empleado en solo lectura (dentro de un contrato no se edita). */
function DetalleEmpleado({ abierto, c, onCerrar }: { abierto: { e: EmpleadoContratista; enTabla: boolean } | null; c: Contrato; onCerrar: () => void }) {
  const e = abierto?.e;
  const enContrato = e ? c.empleados.filter((x) => x.empleado.id === e.id) : [];
  return (
    <PanelDetalle
      abierto={!!abierto} onCerrar={onCerrar} etiqueta="Detalle del empleado" enTabla={abierto?.enTabla} soloLectura
      titulo={e?.nombre ?? ""}
      chips={e && <><ChipEstado texto={e.estatus} tono={e.estatus === "Activo" ? "success" : "neutral"} />{e.folio && <ChipFolio folio={e.folio} />}</>}
    >
      {e && (
        <div className="flex flex-col gap-4">
          <TarjetaPanel titulo="Generales">
            <Datos>
              <Dato nombre="CURP">{e.curp}</Dato>
              <Dato nombre="RFC">{e.rfc}</Dato>
              <Dato nombre="NSS">{e.nss}</Dato>
              <Dato nombre="Puesto">{e.puesto}</Dato>
              <Dato nombre="Centro de trabajo">{e.centro_trabajo?.nombre}</Dato>
              <Dato nombre="Usuario">{e.usuario?.username}</Dato>
            </Datos>
          </TarjetaPanel>
          <TarjetaPanel titulo="Seguridad social">
            <Datos>
              <Dato nombre="Registro patronal">{e.registro_patronal}</Dato>
              <Dato nombre="SBC">{fmtMoneda(e.salario_base_cotizacion)}</Dato>
              <Dato nombre="Alta IMSS">{e.alta_imss ? fmtFecha(e.alta_imss) : undefined}</Dato>
            </Datos>
          </TarjetaPanel>
          <TarjetaPanel titulo={`En este contrato · #${c.folio}`}>
            <Datos>
              <Dato nombre="Perfiles">{enContrato.map((x) => x.perfil.nombre).join(", ") || undefined}</Dato>
              <Dato nombre="Ligado desde">{enContrato[0] ? fmtFecha(enContrato.map((x) => x.fecha_alta).sort()[0]) : undefined}</Dato>
              <Dato nombre="Ubicación">{enContrato.find((x) => x.ubicacion)?.ubicacion?.nombre}</Dato>
              <Dato nombre="Cumplimiento">{e.cumplimiento_pct == null ? "Sin requerimientos" : `${e.cumplimiento_pct}%`}</Dato>
            </Datos>
          </TarjetaPanel>
        </div>
      )}
    </PanelDetalle>
  );
}
