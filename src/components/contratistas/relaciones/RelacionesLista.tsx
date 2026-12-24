"use client";
// R-04 · Lista única Clientes/Contratistas. Un componente, dos rutas: el lado (F0-03)
// cambia etiquetas (kLbl), datos y qué celdas llevan a otra pestaña.
// Ficha: lkf-claude, contratistas_r04_relaciones_lista.md.
// Diseño: plataforma.dc.html, ctrTab (~2787) y ctrVals (~5991). Datos: R-01 (list_relaciones).
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import { useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, FileSignature, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import {
  BarraCumplimiento, Boton, BotonCopiar, BotonIcono, Buscador, ChipEstado, EstadoVacio, ModalConfirmar, Paginacion, Tabla,
  avisar, tipoVacio, useTabla,
} from "@/components/contratistas/ui";
import { ConFiltros, FiltroChips, FiltrosCabecera, enLista, useFiltros } from "@/components/contratistas/filtros";
import { Avatar } from "@/components/contratistas/ligar";
import { plural } from "@/components/contratistas/contratos/contratosLista";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { BASE } from "@/lib/contratistas/contexto";
import { changeStatusRelacion, listRelaciones } from "@/services/contratistas";
import type { RelacionFila } from "@/types/contratistas";
import { Invitaciones } from "./Invitaciones";
import { BANDAS, ESTATUS_RELACION, bandaDe, direccionDe, enBusqueda, pctDe, vigenciaRepse } from "./relacionesLista";

/** Liga a una pestaña de esta misma lista con la búsqueda puesta (el diseño filtra por RFC). */
const conBusqueda = (pathname: string, tab: string, q: string) => `${pathname}?${new URLSearchParams({ tab, q }).toString()}`;

export function RelacionesLista() {
  const { lado, etiquetas, editable } = useContratistasContexto();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const direccion = direccionDe(lado);
  const { kSg, kSgL, kPl, kPlL, cli } = etiquetas;

  const q0 = useQuery({
    queryKey: ["contratistas", "relaciones", direccion],
    // El filtrado fino es local, como en el diseño y en Contratos (ME-09).
    queryFn: () => listRelaciones(direccion, { limit: 200 }),
  });

  const [q, setQ] = useState("");
  const f = useFiltros({ estatus: [] as string[], cumplimiento: [] as string[] });
  const v = f.valores;

  const base = useMemo(() => q0.data?.items ?? [], [q0.data]);
  // Las inactivas solo se ven si se piden en el filtro Estatus.
  const datos = useMemo(
    () => base.filter((r) => enBusqueda(q, r) && enLista(v.estatus.length ? v.estatus : ["Activo"], r.estatus) && enLista(v.cumplimiento, bandaDe(r))),
    [base, q, v],
  );

  const controles = (
    <>
      <FiltroChips
        titulo="Estatus" valor={v.estatus} onCambio={(x) => f.poner("estatus", x)}
        opciones={ESTATUS_RELACION.map((e) => ({ valor: e, cuenta: base.filter((r) => r.estatus === e).length }))}
      />
      <FiltroChips
        titulo="Cumplimiento" valor={v.cumplimiento} onCambio={(x) => f.poner("cumplimiento", x)}
        opciones={BANDAS.map((b) => ({ valor: b, cuenta: base.filter((r) => bandaDe(r) === b && enLista(v.estatus.length ? v.estatus : ["Activo"], r.estatus)).length }))}
      />
    </>
  );

  const columnas = useMemo<ColumnDef<RelacionFila, unknown>[]>(
    () => [
      {
        id: "contraparte", header: kSg, accessorFn: (r) => r.contraparte.razon_social, meta: { principal: true },
        sortingFn: (a, b) => a.original.contraparte.razon_social.localeCompare(b.original.contraparte.razon_social, "es"),
        cell: ({ row: { original: r } }) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar nombre={r.contraparte.razon_social} />
            <span className="flex min-w-0 flex-col gap-px">
              <span className="truncate font-semibold text-c10-title" title={r.contraparte.razon_social}>{r.contraparte.razon_social}</span>
              <span className="flex items-center gap-1 text-xs tabular-nums text-c10-faint">
                {r.contraparte.rfc}
                {r.contraparte.rfc && <BotonCopiar valor={r.contraparte.rfc} etiqueta="RFC" />}
              </span>
            </span>
          </span>
        ),
      },
      {
        id: "repse", header: "REPSE", enableSorting: false, meta: { minimo: 190 },
        cell: ({ row: { original: r } }) => {
          const rp = vigenciaRepse(r);
          if (!rp) return <span className="text-c10-faint">Sin REPSE</span>;
          return (
            <span className="flex min-w-0 flex-col gap-px tabular-nums">
              <span className="truncate font-medium text-c10-title" title={rp.folio}>{rp.folio}</span>
              <span className={`whitespace-nowrap text-xs ${rp.color}`}>{rp.texto}</span>
            </span>
          );
        },
      },
      {
        id: "contratos", header: "Contratos", enableSorting: false, meta: { minimo: 150 },
        cell: ({ row: { original: r } }) =>
          r.num_contratos > 0 ? (
            <button
              type="button"
              title={`Ver contratos del ${kSgL}`}
              onClick={() => router.push(conBusqueda(pathname, "contratos", r.contraparte.rfc))}
              className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full bg-c10-acc-l px-[9px] text-[11px] font-semibold tabular-nums text-c10-acc-h transition-colors hover:bg-c10-acc-border [&_svg]:size-3"
            >
              <FileSignature aria-hidden />
              {plural(r.num_contratos, "contrato", "contratos")}
            </button>
          ) : (
            <span className="text-c10-faint">Sin contratos</span>
          ),
      },
      {
        id: "representante", header: "Representante legal", enableSorting: false, meta: { minimo: 220 },
        cell: ({ row: { original: r } }) =>
          r.representante ? (
            <span className="flex min-w-0 flex-col gap-px">
              <span className="truncate font-medium text-c10-title" title={r.representante.nombre}>{r.representante.nombre}</span>
              {r.representante.email && (
                <span className="truncate text-xs text-c10-faint" title={r.representante.email}>{r.representante.email}</span>
              )}
            </span>
          ) : (
            <span className="text-c10-faint">---</span>
          ),
      },
      {
        id: "cumplimiento", header: "Cumplimiento", enableSorting: false, meta: { minimo: 180 },
        cell: ({ row: { original: r } }) => {
          const pct = pctDe(r);
          if (pct == null) return <span className="text-c10-faint">Sin requerimientos</span>;
          // MX-01 solo existe del lado contratista y para relaciones activas.
          const puede = !cli && r.estatus === "Activo";
          const detalle = `Cumplimiento documental del ${kSgL}: ${pct}%${puede ? " · Ver en Cumplimiento" : ""}`;
          return (
            <BarraCumplimiento
              sinEtiqueta
              pct={pct} detalle={detalle}
              onClick={puede ? () => router.push(conBusqueda(pathname, "cumplimiento", r.contraparte.rfc)) : undefined}
            />
          );
        },
      },
      {
        id: "estatus", header: "Estatus", enableSorting: false, meta: { minimo: 140 },
        cell: ({ row: { original: r } }) => <ChipEstado texto={r.estatus} tono={r.estatus === "Activo" ? "success" : "neutral"} />,
      },
    ],
    [kSg, kSgL, cli, pathname, router],
  );

  const tabla = useTabla({ datos, columnas, getId: (r) => r.id, porPagina: 25 });

  // R-01 no borra relaciones (spec: borrar = desactivar): el bote de basura del diseño pasa la
  // relación a Inactivo y en las inactivas queda "Reactivar", única forma de volver a activarla.
  const [confirmar, setConfirmar] = useState<RelacionFila | null>(null);
  const estatusM = useMutation({
    mutationFn: (r: RelacionFila) => changeStatusRelacion(r.id, r.estatus === "Activo" ? "Inactivo" : "Activo"),
    onSuccess: (rel) => {
      avisar(`Se ${rel.estatus === "Activo" ? "reactivó" : "eliminó"} el ${kSgL}`);
      qc.invalidateQueries({ queryKey: ["contratistas", "relaciones"] });
      qc.invalidateQueries({ queryKey: ["contratistas", "relacion", rel.id] });
      setConfirmar(null);
    },
    onError: (e) => avisar(`No se pudo cambiar el estatus: ${e instanceof Error ? e.message : String(e)}`),
  });
  const desactivar = confirmar?.estatus === "Activo";

  const abrir = (r: RelacionFila) => router.push(`${BASE}/${direccion}/${r.id}`);

  const vacio = (
    <EstadoVacio
      tipo={tipoVacio({ error: q0.error, filtrando: !!q.trim() || f.activos })}
      texto={!q0.error && !q.trim() && !f.activos && base.length ? `Solo hay ${kPl.toLowerCase()} inactivos. Para verlos, usa el filtro Estatus.` : undefined}
      accion={q0.error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q0.refetch()}>Reintentar</Boton> : undefined}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista titulo={kPl} kpi={base.filter((r) => r.estatus === "Activo").length} cargando={q0.isLoading} onRecargar={() => q0.refetch()}>
        <FiltrosCabecera angosto vista="tabla" cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar ${kSgL}`} className="w-[260px]" />
      </CabeceraLista>

      <Invitaciones direccion={direccion} busqueda={q} />

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista="tabla" tope="96px">
        <div className="flex flex-col gap-4">
          <Tabla
            tabla={tabla} fijarPrincipal anchoPrincipal={300} claveAncho={`relaciones-${direccion}`} cargando={q0.isLoading} vacio={vacio}
            nombreFila={(r) => r.contraparte.razon_social}
            acciones={(r) => (
              <>
                <BotonIcono titulo="Visualizar" icono={<Eye />} enTabla onClick={() => abrir(r)} />
                {editable &&
                  (r.estatus === "Activo" ? (
                    <BotonIcono titulo="Eliminar" icono={<Trash2 />} enTabla peligro onClick={() => setConfirmar(r)} />
                  ) : (
                    <BotonIcono titulo="Reactivar" icono={<RotateCcw />} enTabla onClick={() => setConfirmar(r)} />
                  ))}
              </>
            )}
          />
          <Paginacion tabla={tabla} />
        </div>
      </ConFiltros>

      <ModalConfirmar
        abierto={!!confirmar}
        onCancelar={() => !estatusM.isPending && setConfirmar(null)}
        onConfirmar={() => confirmar && estatusM.mutate(confirmar)}
        titulo={`¿${desactivar ? "Eliminar" : "Reactivar"} ${kSgL}?`}
        descripcion={
          desactivar
            ? `Pasará a Inactivo y dejará de aparecer en los ${kPlL} activos; su información se conserva. Sus contratos deben estar pausados, cancelados o vencidos.`
            : `Volverá a aparecer en los ${kPlL} activos.`
        }
        etiqueta={desactivar ? "Eliminar" : "Reactivar"}
        icono={desactivar ? <Trash2 /> : <RotateCcw />}
        peligro={desactivar}
        elemento={confirmar ? `${confirmar.contraparte.razon_social} · ${confirmar.contraparte.rfc}` : undefined}
        cargando={estatusM.isPending}
      />
    </div>
  );
}
