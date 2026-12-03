"use client";
// ME-05 · Pestaña Contratos del empleado: tabla con filtro de estatus y buscador, Ligar
// Contrato en dos pasos (F0-15), Editar perfiles (solo el paso 2) y Remover. Ficha:
// lkf-claude, contratistas_me05_empleado_contratos.md. Diseño: plataforma.dc.html, edTCtr
// (~3999–4022), edLink (~4023–4052) y su lógica (~8332–8355).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Link2, Loader2, Pencil, RotateCw, Unlink } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Boton, BotonIcono, Buscador, CLASE_CHIP, ChipEstado, ChipFolio, ChipKpi, EstadoVacio, ModalConfirmar, Paginacion, Tabla, avisar, tipoVacio, useTabla,
} from "@/components/contratistas/ui";
import { FiltroChips, FiltrosCabecera, coincide, enLista, useFiltros } from "@/components/contratistas/filtros";
import { ModalLigarContrato, type LigarContratoResultado } from "@/components/contratistas/ligar";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { BASE, hrefPestana } from "@/lib/contratistas/contexto";
import {
  editarPerfilesContratoEmpleado, getContrato, ligarContratoEmpleado, listContratosEmpleado, listContratosParaLigar, removerContratoEmpleado,
} from "@/services/contratistas";
import type { ContratoEmpleado, EmpleadoContratista } from "@/types/contratistas";
import {
  ESTATUS_CONTRATO_EMPLEADO, aContratoLigar, contraparte, idsDePerfiles, servicioDe, textoRequerimientos, vigenciaContrato,
} from "./contratosEmpleado";

const mensaje = (err: unknown, otro: string) => (err instanceof Error && err.message ? err.message : otro);

export function ContratosEmpleado({
  e, editable, onVerRequerimientos,
}: {
  e: EmpleadoContratista;
  editable: boolean;
  /** "N de M pendientes": salta a Documentos filtrado por origen Contrato. */
  onVerRequerimientos: () => void;
}) {
  const qc = useQueryClient();
  const pathname = usePathname();
  const { empresa } = useContratistasContexto();
  const clave = ["contratistas", "empleados", "contratos", e.id];
  const q = useQuery({ queryKey: clave, queryFn: () => listContratosEmpleado(e.id, { limit: 200 }) });
  const [busca, setBusca] = useState("");
  const f = useFiltros({ estatus: [] as string[] }, { url: false });
  const v = f.valores;

  const [ligar, setLigar] = useState(false);
  const [editar, setEditar] = useState<{ c: ContratoEmpleado; perfiles: { id: string; nombre: string }[] } | null>(null);
  const [cargandoEditar, setCargandoEditar] = useState<string | null>(null);
  const [remover, setRemover] = useState<ContratoEmpleado | null>(null);
  const [removiendo, setRemoviendo] = useState(false);

  const base = useMemo(() => q.data?.items ?? [], [q.data]);
  const datos = useMemo(
    () =>
      base.filter(
        (c) =>
          enLista(v.estatus, c.estatus) &&
          coincide(busca, c.folio, c.objeto, servicioDe(c), contraparte(c, empresa?.id).razon_social),
      ),
    [base, v, busca, empresa?.id],
  );
  const desde = encodeURIComponent(hrefPestana(pathname, "empleados"));
  const miEmpresa = empresa?.id;
  const columnas = useMemo<ColumnDef<ContratoEmpleado, unknown>[]>(
    () => [
      {
        id: "folio", header: "Folio", accessorFn: (c) => c.folio, meta: { principal: true },
        cell: ({ row: { original: c } }) => <ChipFolio folio={c.folio} />,
      },
      {
        // El diseño llama "Contratista" a esta columna y la llena con el cliente (EMP_CTR).
        id: "contraparte", header: "Contratista", enableSorting: false, meta: { minimo: 170 },
        cell: ({ row: { original: c } }) => {
          const o = contraparte(c, miEmpresa);
          return <span className="block truncate" title={o.razon_social}>{o.razon_social}</span>;
        },
      },
      {
        id: "servicio", header: "Servicio", enableSorting: false, meta: { minimo: 190 },
        cell: ({ row: { original: c } }) => {
          const servicio = servicioDe(c);
          return (
            <span className="flex min-w-0 flex-col gap-0.5">
              <Link href={`${BASE}/contratos/${c.id}?desde=${desde}`} className="font-semibold text-c10-acc hover:underline" title={servicio || c.objeto}>
                {servicio || c.objeto}
              </Link>
              {servicio && <span className="truncate text-xs text-c10-meta" title={c.objeto}>{c.objeto}</span>}
            </span>
          );
        },
      },
      {
        id: "perfiles", header: "Perfiles", enableSorting: false, meta: { minimo: 190 },
        cell: ({ row: { original: c } }) => (
          <span className="flex flex-wrap gap-1">
            {(c.perfiles.length ? c.perfiles.map((p) => p.nombre) : ["---"]).map((n) => (
              <span key={n} className={cn(CLASE_CHIP, "bg-c10-sunken text-c10-label")}>{n}</span>
            ))}
          </span>
        ),
      },
      {
        id: "requerimientos", header: "Requerimientos", enableSorting: false, meta: { minimo: 150 },
        cell: ({ row: { original: c } }) => {
          if (!c.requerimientos.total) return <span className="text-c10-faint">---</span>;
          const req = textoRequerimientos(c.requerimientos);
          return (
            <button
              type="button"
              title="Documentos que solicita el contratista"
              onClick={onVerRequerimientos}
              className={cn(
                CLASE_CHIP,
                "tabular-nums transition-[filter] duration-150 hover:brightness-95",
                req.pendiente ? "bg-red-100 text-red-700" : "bg-c10-acc-l text-c10-acc-h",
              )}
            >
              {req.texto}
            </button>
          );
        },
      },
      {
        id: "vigencia", header: "Vigencia", enableSorting: false, meta: { minimo: 170 },
        cell: ({ row: { original: c } }) => {
          const vig = vigenciaContrato(c);
          return <span className={cn("whitespace-nowrap tabular-nums", vig.color)}>{vig.texto}</span>;
        },
      },
      {
        id: "estatus", header: "Estatus", enableSorting: false,
        cell: ({ row: { original: c } }) => <ChipEstado texto={c.estatus} tono={c.estatus === "Activo" ? "success" : "neutral"} />,
      },
    ],
    [miEmpresa, desde, onVerRequerimientos],
  );
  const tabla = useTabla({ datos, columnas, getId: (c) => c.id, porPagina: 25 });

  // Paso 1: contratos vigentes de mi empresa donde todavía no está (solo con el modal abierto).
  const ligablesQ = useQuery({
    queryKey: ["contratistas", "empleados", "contratos-para-ligar", e.id],
    queryFn: () => listContratosParaLigar(e.id),
    enabled: ligar,
  });
  const ligables = ligablesQ.data?.items ?? [];
  const listoLigar = ligar && !!ligablesQ.data && !ligablesQ.isFetching;
  useEffect(() => {
    if (!ligar || !ligablesQ.error) return;
    avisar(mensaje(ligablesQ.error, "No se pudieron cargar los contratos"), "error");
    setLigar(false);
  }, [ligar, ligablesQ.error]);
  const perfilesEmpleado = e.perfiles.map((p) => p.nombre);

  const fl = useFiltros({ cliente: [] as string[], perfil: [] as string[] }, { url: false });
  const opciones = ligables.filter(
    (c) => enLista(fl.valores.cliente, c.cliente.razon_social) && (!fl.valores.perfil.length || c.perfiles.some((p) => fl.valores.perfil.includes(p.nombre))),
  );
  const unicos = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, "es"));
  const controlesLigar = (
    <>
      <FiltroChips
        titulo="Cliente"
        opciones={unicos(ligables.map((c) => c.cliente.razon_social)).map((x) => ({ valor: x, cuenta: ligables.filter((c) => c.cliente.razon_social === x).length }))}
        valor={fl.valores.cliente}
        onCambio={(x) => fl.poner("cliente", x)}
      />
      <FiltroChips
        titulo="Perfiles"
        opciones={unicos(ligables.flatMap((c) => c.perfiles.map((p) => p.nombre))).map((x) => ({
          valor: x,
          cuenta: ligables.filter((c) => c.perfiles.some((p) => p.nombre === x)).length,
        }))}
        valor={fl.valores.perfil}
        onCambio={(x) => fl.poner("perfil", x)}
      />
    </>
  );

  const refrescar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: clave }),
      qc.invalidateQueries({ queryKey: ["contratistas", "empleados"] }),
      qc.invalidateQueries({ queryKey: ["contratistas", "contratos"] }),
    ]);

  /** El modal avisa con su propio toast; aquí solo se guarda y se refresca. */
  const alLigar = async (r: LigarContratoResultado) => {
    if (editar) {
      await editarPerfilesContratoEmpleado(e.id, editar.c.id, idsDePerfiles(r.perfiles, editar.perfiles));
    } else {
      const c = ligables.find((x) => x.folio === r.folio);
      if (!c) throw new Error("El contrato ya no está disponible");
      await ligarContratoEmpleado(e.id, c.id, idsDePerfiles(r.perfiles, c.perfiles));
    }
    await refrescar();
  };

  // Editar perfiles necesita todos los perfiles que pide el contrato, no solo los suyos.
  const abrirEditar = async (c: ContratoEmpleado) => {
    setCargandoEditar(c.id);
    try {
      const k = await getContrato(c.id);
      setEditar({ c, perfiles: k.perfiles.map((p) => p.perfil) });
    } catch (err) {
      avisar(mensaje(err, "No se pudo abrir el contrato"), "error");
    } finally {
      setCargandoEditar(null);
    }
  };

  const confirmarRemover = async () => {
    if (!remover) return;
    setRemoviendo(true);
    try {
      await removerContratoEmpleado(e.id, remover.id);
      await refrescar();
      avisar(`Se removió del contrato #${remover.folio}`);
      setRemover(null);
    } catch (err) {
      avisar(mensaje(err, "No se pudo remover del contrato"), "error");
    } finally {
      setRemoviendo(false);
    }
  };

  const filtrando = !!busca.trim() || f.activos;
  const controles = (
    <FiltroChips
      titulo="Estatus"
      opciones={ESTATUS_CONTRATO_EMPLEADO.map((s) => ({ valor: s, cuenta: base.filter((c) => c.estatus === s).length }))}
      valor={v.estatus}
      onCambio={(x) => f.poner("estatus", x)}
    />
  );

  return (
    <>
      {/* Cabecera (diseño: título y KPI; a la derecha filtros, buscador y Ligar Contrato). */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3">
        <div className="flex items-center gap-2.5">
          <h3 className="m-0 text-base font-semibold text-c10-title">Contratos</h3>
          <ChipKpi n={base.length} />
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <FiltrosCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
          <Buscador value={busca} onChange={(ev) => setBusca(ev.target.value)} placeholder="Buscar contrato o contratista" className="w-[260px] max-w-full" />
          {editable && (
            <Boton
              icono={ligar && ligablesQ.isFetching ? <Loader2 className="animate-spin" /> : <Link2 />}
              disabled={ligar && ligablesQ.isFetching}
              onClick={() => { fl.limpiar(); setLigar(true); }}
            >
              Ligar Contrato
            </Boton>
          )}
        </div>
      </div>

      <div className="flex flex-col">
        <Tabla
          tabla={tabla}
          fijarPrincipal
          anchoPrincipal={130}
          cargando={q.isLoading}
          nombreFila={(c) => `#${c.folio}`}
          vacio={
            q.error ? (
              <EstadoVacio
                tipo={tipoVacio({ error: q.error })}
                accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q.refetch()}>Reintentar</Boton>}
              />
            ) : filtrando ? (
              <EstadoVacio tipo="sin-resultados" texto="No hay contratos que coincidan con la búsqueda o los filtros." />
            ) : (
              <EstadoVacio tipo="sin-registros" titulo="Sin contratos asignados" texto="El empleado está libre." />
            )
          }
          acciones={
            editable
              ? (c) => (
                  <>
                    <BotonIcono
                      titulo="Editar perfiles"
                      icono={cargandoEditar === c.id ? <Loader2 className="animate-spin" /> : <Pencil />}
                      enTabla
                      disabled={!!cargandoEditar}
                      onClick={() => abrirEditar(c)}
                    />
                    <BotonIcono titulo="Remover del contrato" icono={<Unlink />} enTabla peligro onClick={() => setRemover(c)} />
                  </>
                )
              : undefined
          }
        />
        {!!datos.length && <Paginacion tabla={tabla} />}
      </div>

      <ModalLigarContrato
        abierto={listoLigar || !!editar}
        onCerrar={() => { setLigar(false); setEditar(null); }}
        contratos={opciones.map((c) => aContratoLigar(c, c.perfiles.map((p) => p.nombre)))}
        perfilesEmpleado={perfilesEmpleado}
        onLigar={alLigar}
        editar={
          editar
            ? { contrato: aContratoLigar(editar.c, editar.perfiles.map((p) => p.nombre)), perfiles: editar.c.perfiles.map((p) => p.nombre) }
            : undefined
        }
        filtros={{ cuenta: fl.cuenta, onLimpiar: fl.limpiar, controles: controlesLigar }}
      />

      <ModalConfirmar
        abierto={!!remover}
        onCancelar={() => !removiendo && setRemover(null)}
        onConfirmar={confirmarRemover}
        titulo="¿Remover del contrato?"
        descripcion="El empleado dejará de estar asignado a este contrato. Sus documentos se conservan."
        etiqueta="Remover del Contrato"
        peligro
        icono={<Unlink />}
        cargando={removiendo}
        elemento={remover && `#${remover.folio} · ${servicioDe(remover) || remover.objeto}`}
      />
    </>
  );
}
