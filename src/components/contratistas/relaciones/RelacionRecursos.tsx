"use client";
// Detalle de un cliente o contratista (R-05) › Activos, y Empleados del lado del cliente: lo
// que está ligado a los contratos de esta relación, en solo lectura y un renglón por cada uno.
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { RotateCw } from "lucide-react";
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import { Avatar } from "@/components/contratistas/ligar";
import { FotoActivo } from "@/components/contratistas/contratos/FotoActivo";
import { coincide } from "@/components/contratistas/filtros";
import { Boton, Buscador, EstadoVacio, Paginacion, Tabla, tipoVacio, useTabla } from "@/components/contratistas/ui";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { BASE } from "@/lib/contratistas/contexto";
import { listContratos } from "@/services/contratistas";
import type { Contrato, Id } from "@/types/contratistas";

interface Recurso {
  id: Id;
  nombre: string;
  /** Tipo de activo, o los perfiles con los que está en los contratos. */
  cubre: string[];
  detalle?: string;
  foto_url?: string | null;
  clase?: string;
  contratos: { id: Id; folio: string; objeto: string }[];
}

/** Junta en un renglón el mismo empleado o activo que está en varios contratos. */
function juntar(contratos: Contrato[], de: (c: Contrato) => (Omit<Recurso, "cubre" | "contratos"> & { cubre: string })[]) {
  const out = new Map<Id, Recurso>();
  for (const c of contratos) {
    for (const { cubre, ...x } of de(c)) {
      const r = out.get(x.id) ?? { ...x, cubre: [], contratos: [] };
      if (cubre && !r.cubre.includes(cubre)) r.cubre.push(cubre);
      if (!r.contratos.some((k) => k.id === c.id)) r.contratos.push({ id: c.id, folio: c.folio, objeto: c.objeto });
      out.set(x.id, r);
    }
  }
  return [...out.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

const activosDe = (c: Contrato) =>
  (c.activos ?? []).map((x) => ({
    id: x.activo.id, nombre: x.activo.nombre, foto_url: x.foto_url, cubre: x.equipo.nombre,
    clase: c.equipos.find((e) => e.equipo.id === x.equipo.id)?.clase ?? "Equipo",
    detalle: [x.marca, x.modelo, x.serie].filter(Boolean).join(" · "),
  }));

const empleadosDe = (c: Contrato) => c.empleados.map((x) => ({ id: x.empleado.id, nombre: x.empleado.nombre, cubre: x.perfil.nombre }));

export const RelacionActivos = () => (
  <Lista de={activosDe} clave="relacion-activos" titulo="Activos" singular="Activo" cubre="Tipo" vacio="No hay activos ligados a los contratos." />
);

/** Mis empleados que están en los contratos de este cliente. */
export const RelacionEmpleados = () => (
  <Lista de={empleadosDe} clave="relacion-empleados-cliente" titulo="Empleados" singular="Empleado" cubre="Perfil" vacio="No hay empleados ligados a los contratos." />
);

function Lista({ de, clave, titulo, singular, cubre, vacio }: {
  de: (c: Contrato) => (Omit<Recurso, "cubre" | "contratos"> & { cubre: string })[];
  clave: string; titulo: string; singular: string; cubre: string; vacio: string;
}) {
  const { relacion } = useContratistasContexto();
  const consulta = useQuery({
    queryKey: ["contratistas", "contratos", "de-relacion", relacion?.id],
    queryFn: () => listContratos({ relacion_id: relacion!.id, limit: 200 }),
    enabled: !!relacion,
  });
  const [q, setQ] = useState("");
  const base = useMemo(() => juntar(consulta.data?.items ?? [], de), [consulta.data, de]);
  const datos = useMemo(
    () => base.filter((x) => coincide(q, x.nombre, x.detalle ?? "", ...x.cubre, ...x.contratos.map((c) => c.folio))),
    [base, q],
  );
  const columnas = useMemo<ColumnDef<Recurso, unknown>[]>(
    () => [
      {
        id: "nombre", header: singular, accessorFn: (x) => x.nombre, meta: { principal: true },
        cell: ({ row: { original: x } }) => (
          <span className="flex min-w-0 items-center gap-2.5">
            {x.clase ? <FotoActivo url={x.foto_url} clase={x.clase} /> : <Avatar nombre={x.nombre} />}
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-semibold text-c10-title" title={x.nombre}>{x.nombre}</span>
              {x.detalle && <span className="truncate text-xs text-c10-meta">{x.detalle}</span>}
            </span>
          </span>
        ),
      },
      { id: "cubre", header: cubre, accessorFn: (x) => x.cubre.join(", "), meta: { minimo: 180 }, cell: ({ row }) => row.original.cubre.join(", ") || "---" },
      {
        id: "contratos", header: "Contratos", enableSorting: false, meta: { minimo: 260 },
        cell: ({ row }) => (
          <span className="flex min-w-0 flex-col gap-0.5">
            {row.original.contratos.map((c) => (
              <Link key={c.id} href={`${BASE}/contratos/${c.id}`} className="truncate hover:text-c10-acc" title={c.objeto}>
                <span className="tabular-nums text-c10-meta">#{c.folio}</span> {c.objeto}
              </Link>
            ))}
          </span>
        ),
      },
    ],
    [singular, cubre],
  );
  const tabla = useTabla({ datos, columnas, getId: (x) => x.id, porPagina: 25 });
  const filtrando = !!q.trim();

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista titulo={titulo} kpi={datos.length} cargando={consulta.isLoading} onRecargar={() => consulta.refetch()}>
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar ${singular.toLowerCase()}`} className="w-[260px]" />
      </CabeceraLista>
      <Tabla
        tabla={tabla} fijarPrincipal anchoPrincipal={320} claveAncho={clave} cargando={consulta.isLoading || !relacion}
        nombreFila={(x) => x.nombre}
        vacio={
          <EstadoVacio
            tipo={tipoVacio({ error: consulta.error, filtrando })}
            {...(consulta.error || filtrando ? {} : { titulo: `Sin ${titulo.toLowerCase()}`, texto: vacio })}
            accion={consulta.error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => consulta.refetch()}>Reintentar</Boton> : undefined}
          />
        }
      />
      <Paginacion tabla={tabla} />
    </div>
  );
}
