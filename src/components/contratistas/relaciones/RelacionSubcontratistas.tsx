"use client";
// R-08 · Árbol de subcontratistas dentro del detalle de un contratista. Sin diseño:
// la raíz es el contratista abierto y debajo su cadena (nivel máximo 3), en solo lectura.
// Datos: R-03 (get_arbol_relacion). La raíz ve toda la cadena; un intermedio, de su
// relación hacia abajo. Spec: relaciones-001, "Subcontratación".
import { useQuery } from "@tanstack/react-query";
import { BarraCumplimiento, BotonCopiar, ChipEstado, ChipFolio, ChipKpi, EstadoVacio, tipoVacio } from "@/components/contratistas/ui";
import { Avatar } from "@/components/contratistas/ligar";
import { Cargando } from "@/components/contratistas/empresa/piezas";
import { plural } from "@/components/contratistas/contratos/contratosLista";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { cn } from "@/lib/utils";
import { getArbolRelacion } from "@/services/contratistas";
import type { EmpresaRef, Estatus } from "@/types/contratistas";
import { armarArbol, type NodoArbol } from "./arbolSubcontratistas";

export function RelacionSubcontratistas() {
  const { relacion } = useContratistasContexto();
  const arbolQ = useQuery({
    queryKey: ["contratistas", "relacion", relacion?.id, "arbol"],
    queryFn: () => getArbolRelacion(relacion!.id),
    enabled: !!relacion,
  });

  if (!relacion || arbolQ.isLoading) return <Cargando />;
  const lista = arbolQ.data ?? [];
  const arbol = armarArbol(relacion.id, lista);

  return (
    <section className="flex flex-col gap-4 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)]">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 text-base font-semibold text-c10-title">Subcontratistas</h2>
        {!arbolQ.error && <ChipKpi n={lista.length} singular="subcontratista" />}
        <p className="m-0 w-full text-sm text-c10-meta">
          Empresas que {relacion.contratista.razon_social} subcontrata para dar el servicio, y a su vez las que ellas subcontratan.
        </p>
      </header>

      <Nodo empresa={relacion.contratista} folio={relacion.folio} estatus={relacion.estatus} pct={relacion.cumplimiento_pct} contratos={relacion.num_contratos} raiz />

      {arbolQ.error ? (
        <EstadoVacio tipo={tipoVacio({ error: arbolQ.error })} className="min-h-[240px]" />
      ) : arbol.length ? (
        <Ramas nodos={arbol} />
      ) : (
        <EstadoVacio tipo="sin-registros" titulo="Sin subcontratistas" texto="Este contratista no ha subcontratado a ninguna empresa." className="min-h-[240px]" />
      )}
    </section>
  );
}

/** Hijos con la línea de la cadena a la izquierda. */
function Ramas({ nodos }: { nodos: NodoArbol[] }) {
  return (
    <ul className="m-0 ml-5 flex list-none flex-col gap-2 border-l-2 border-c10-sunken p-0 pl-4">
      {nodos.map(({ relacion: r, hijos }) => (
        <li key={r.id} className="relative flex flex-col gap-2">
          <span className="absolute -left-4 top-7 h-0.5 w-4 bg-c10-sunken" aria-hidden />
          <Nodo empresa={r.contratista} folio={r.folio} estatus={r.estatus} pct={r.cumplimiento_pct} contratos={r.num_contratos} nivel={r.nivel} />
          {hijos.length > 0 && <Ramas nodos={hijos} />}
        </li>
      ))}
    </ul>
  );
}

function Nodo({
  empresa, folio, estatus, pct, contratos, nivel, raiz,
}: { empresa: EmpresaRef; folio: string; estatus: Estatus; pct: number | null; contratos: number; nivel?: number; raiz?: boolean }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg px-4 py-3 ring-1 ring-c10-line-card", raiz ? "bg-c10-surface" : "bg-c10-panel")}>
      <span className="flex min-w-[220px] flex-1 items-center gap-2.5">
        <Avatar nombre={empresa.razon_social} />
        <span className="flex min-w-0 flex-col gap-px">
          <span className="truncate text-sm font-semibold text-c10-title" title={empresa.razon_social}>{empresa.razon_social}</span>
          <span className="flex items-center gap-1 text-xs tabular-nums text-c10-faint">
            {empresa.rfc}
            {empresa.rfc && <BotonCopiar valor={empresa.rfc} etiqueta="RFC" />}
          </span>
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <ChipFolio folio={folio} />
        {nivel != null && <span className="text-xs font-medium text-c10-meta">Nivel {nivel}</span>}
        <ChipEstado texto={estatus} tono={estatus === "Activo" ? "success" : "neutral"} />
        <span className="text-xs text-c10-meta">{contratos > 0 ? plural(contratos, "contrato", "contratos") : "Sin contratos"}</span>
      </span>
      <span className="w-full sm:w-44">
        {pct == null ? <span className="text-xs text-c10-faint">Sin requerimientos</span> : <BarraCumplimiento pct={Math.round(pct)} />}
      </span>
    </div>
  );
}
