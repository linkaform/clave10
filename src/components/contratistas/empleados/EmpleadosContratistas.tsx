"use client";
// R-06 · Contratistas › Empleados: la lista de ME-03 con los empleados de todos mis
// contratistas, en solo lectura, con la columna, el dato y el filtro Contratista. En el
// detalle de un contratista (R-05) la misma lista se acota a sus empleados y sin la
// columna. El detalle del empleado es el de ME-04 en solo lectura.
// Ficha: lkf-claude, contratistas_r06_empleados_agregados.md. Diseño: plataforma.dc.html,
// emTab (~2620–2698, bloques emIsCtr) y emplVals (~8151–8164).
import { useQuery } from "@tanstack/react-query";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { listEmpleados, listRelaciones } from "@/services/contratistas";
import type { EmpleadoContratista } from "@/types/contratistas";
import type { EmpleadoAbierto } from "./DetalleEmpleado";
import type { ContratistasDe } from "./empleados";
import { EmpleadosLista } from "./EmpleadosLista";
import { PanelEmpleado } from "./PanelEmpleado";

const VACIO = { titulo: "Sin empleados", texto: "Tus contratistas todavía no tienen empleados." };

/**
 * El back lista los empleados de una empresa a la vez: se piden los de cada contratista en
 * paralelo. Si alguno falla se muestran los demás; si fallan todos, el error.
 */
async function empleadosDeContratistas(): Promise<{ items: EmpleadoContratista[]; contratistas: ContratistasDe }> {
  const rel = await listRelaciones("contratistas", { limit: 500 });
  const contratistas: ContratistasDe = {};
  rel.items.forEach((r) => {
    contratistas[r.contraparte.id] ??= { relacionId: r.id, razon_social: r.contraparte.razon_social, rfc: r.contraparte.rfc };
  });
  const ids = Object.keys(contratistas);
  const res = await Promise.allSettled(ids.map((empresa_id) => listEmpleados({ empresa_id, limit: 1000 })));
  const fallo = res.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (fallo && res.every((r) => r.status === "rejected")) throw fallo.reason;
  const vistos = new Set<string>();
  const items = res
    .flatMap((r) => (r.status === "fulfilled" ? r.value.items : []))
    .filter((e) => !vistos.has(e.id) && !!vistos.add(e.id))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return { items, contratistas };
}

const SIN_CONTRATISTAS: ContratistasDe = {};

const detalleSoloLectura = (abierto: EmpleadoAbierto | null, cerrar: () => void) => (
  <PanelEmpleado abierto={abierto} onCerrar={cerrar} editable={false} />
);

/** Contratistas › Empleados (todos mis contratistas). */
export function EmpleadosContratistas() {
  const q = useQuery({ queryKey: ["contratistas", "empleados", "de-contratistas"], queryFn: empleadosDeContratistas });
  return (
    <EmpleadosLista
      clave="contratistas-empleados"
      consulta={q}
      contratistas={q.data?.contratistas ?? SIN_CONTRATISTAS}
      seleccion
      detalle={detalleSoloLectura}
      vacio={VACIO}
    />
  );
}

/** Detalle de un contratista (R-05) › Empleados: solo los suyos, sin columna Contratista. */
export function EmpleadosRelacion() {
  const { contraparte } = useContratistasContexto();
  const q = useQuery({
    queryKey: ["contratistas", "empleados", "empresa", contraparte?.id],
    queryFn: () => listEmpleados({ empresa_id: contraparte!.id, limit: 1000 }),
    enabled: !!contraparte,
  });
  return (
    <EmpleadosLista
      clave="relacion-empleados"
      consulta={{ ...q, isLoading: q.isLoading || !contraparte }}
      seleccion
      detalle={detalleSoloLectura}
      vacio={{ titulo: "Sin empleados", texto: "Este contratista todavía no tiene empleados." }}
    />
  );
}
