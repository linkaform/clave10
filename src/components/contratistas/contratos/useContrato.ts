"use client";
// ME-11 · Consultas que comparten las pestañas del detalle de contrato.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { listEmpleados } from "@/services/contratistas";
import type { Contrato } from "@/types/contratistas";

/** Quién es la empresa activa en el contrato. null mientras carga Mi empresa. */
export function useLadoContrato() {
  const { perspectiva } = useContratistasContexto();
  return {
    listo: !!perspectiva,
    somosCliente: !!perspectiva?.somosCliente,
    somosContratista: !!perspectiva && !perspectiva.somosCliente,
  };
}

/** Empleados ligados al contrato (son del contratista; el cliente los ve en solo lectura). */
export function useEmpleadosContrato(c: Contrato) {
  const { listo, somosContratista } = useLadoContrato();
  return useQuery({
    queryKey: ["contratistas", "empleados", "contrato", c.id],
    queryFn: () => listEmpleados({ empresa_id: somosContratista ? undefined : c.contratista.id, contrato_id: c.id, limit: 1000 }),
    enabled: listo,
  });
}

/** Después de ligar, subir, revisar o eliminar: lo que cambia en todas las pestañas. */
export function useRefrescarContrato(c: Contrato) {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [
        ["contratistas", "contrato", c.id],
        ["contratistas", "contrato-historial", c.id],
        ["contratistas", "empleados"],
        ["contratistas", "documentos"],
        ["contratistas", "cumplimiento"],
      ].map((queryKey) => qc.invalidateQueries({ queryKey })),
    );
}
