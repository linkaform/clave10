import { getInspeccion } from "@/lib/create-incidencia-rondin";
import { useQuery } from "@tanstack/react-query";

export interface InspeccionItem {
  pregunta: string;
  tipo: string;
  respuesta: string | string[];
  comentarios: string[];
  fotos: { file_name: string; file_url: string }[];
}

/** Respuestas de la inspeccion de un check de area. Solo consulta cuando hay recordId y `enabled`. */
export const useInspeccion = (recordId: string, enabled = true, rondinId?: string) =>
  useQuery({
    queryKey: ["getInspeccion", recordId, rondinId],
    enabled: !!recordId && enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const response = await getInspeccion(recordId, rondinId);
      // response.response.data = {status_code, type, msg, data: {items, url, form_id}}
      const result = response?.response?.data;
      if (!response?.success || !result || result.type === "error") {
        throw new Error(typeof result?.msg === "string" ? result.msg : "No se pudo cargar la inspección");
      }
      return result.data as { url: string; form_id: number; items: InspeccionItem[] };
    },
  });
