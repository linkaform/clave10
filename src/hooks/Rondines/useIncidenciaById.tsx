import { getIncidenciaById } from "@/lib/create-incidencia-rondin";
import { useQuery } from "@tanstack/react-query";

/** Incidencia del listado de Incidencias por _id (para abrir su panel desde el rondin). */
export const useIncidenciaById = (recordId: string) =>
  useQuery({
    queryKey: ["getIncidenciaById", recordId],
    enabled: !!recordId,
    queryFn: async () => {
      const response = await getIncidenciaById(recordId);
      const result = response?.response?.data;
      if (!response?.success || !result || result.type === "error" || !result.data) {
        throw new Error(typeof result?.msg === "string" ? result.msg : "No se pudo cargar la incidencia");
      }
      return result.data;
    },
  });
