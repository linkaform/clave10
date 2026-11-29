import { crearIncidenciaDesdeRondin } from "@/lib/create-incidencia-rondin";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** Crea y vincula la incidencia de un rondin (boton del detalle del rondin). Regresa la url del registro creado. */
export const useCrearIncidenciaDesdeRondin = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ recordId, index, fecha, comentario }: { recordId: string; index: number; fecha?: string; comentario?: string }) => {
      const response = await crearIncidenciaDesdeRondin(recordId, index, fecha, comentario);
      // response.response.data es lo que regresa crear_incidencia_desde_rondin: {status_code, type, msg, data: {url}}
      const result = response?.response?.data;
      if (!response?.success || !result || result.type === "error" || !result.data?.url) {
        throw new Error(typeof result?.msg === "string" ? result.msg : "No se pudo crear la incidencia");
      }
      return result.data.url as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["getBitacoraById"] });
      queryClient.invalidateQueries({ queryKey: ["getListIncidenciasRondin"] });
      toast.success("Incidencia creada y vinculada.");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Hubo un error al crear la incidencia");
    },
  });
};
