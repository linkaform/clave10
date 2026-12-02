import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteRondin } from "@/lib/rondines";

/** Máximo de recorridos que se pueden borrar en una sola operación. */
export const MAX_BORRADO_LOTE = 20;

export interface ResultadoBorradoLote {
  eliminados: string[];
  fallidos: string[];
}

/**
 * Borra varios recorridos mandando una petición por registro, todas en paralelo.
 * Un error en uno no afecta al resto.
 */
export const useEliminarRondinesLote = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      folios,
      onProgress,
    }: {
      folios: string[];
      onProgress?: (hechos: number, total: number) => void;
    }): Promise<ResultadoBorradoLote> => {
      const lote = folios.slice(0, MAX_BORRADO_LOTE);
      const resultado: ResultadoBorradoLote = { eliminados: [], fallidos: [] };
      let hechos = 0;
      // Una petición por registro, todas a la vez; un fallo no afecta a las demás.
      await Promise.all(
        lote.map(async (folio) => {
          try {
            const response = await deleteRondin(folio);
            if (response?.success) resultado.eliminados.push(folio);
            else resultado.fallidos.push(folio);
          } catch {
            resultado.fallidos.push(folio);
          }
          onProgress?.(++hechos, lote.length);
        }),
      );
      return resultado;
    },
    onSuccess: ({ eliminados, fallidos }) => {
      queryClient.invalidateQueries({ queryKey: ["getListRecorridos"] });
      queryClient.invalidateQueries({ queryKey: ["getRondinById"] });
      queryClient.invalidateQueries({ queryKey: ["getStatsRecorridos"] });
      if (eliminados.length) {
        toast.success(
          `${eliminados.length} ${eliminados.length === 1 ? "recorrido eliminado" : "recorridos eliminados"} correctamente.`,
        );
      }
      if (fallidos.length) {
        toast.error(`No se pudieron eliminar: ${fallidos.map((f) => `#${f}`).join(", ")}`);
      }
    },
    onError: () => toast.error("Hubo un error al eliminar los recorridos."),
  });
};
