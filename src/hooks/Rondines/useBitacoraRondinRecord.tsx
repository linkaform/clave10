import { getBitacoraRondinRecord } from "@/lib/rondines";
import { errorMsj } from "@/lib/utils";
import { mapRondinBitacoraList } from "@/mappers/rondin.bitacora.list.mapper";
import { useQuery } from "@tanstack/react-query";

/** Rondin de la bitacora por _id, ya con el formato que espera RondinPanel. */
export const useBitacoraRondinRecord = (recordId: string) =>
  useQuery({
    queryKey: ["getBitacoraRondinRecord", recordId],
    enabled: !!recordId,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const data = await getBitacoraRondinRecord(recordId);
      const textMsj = errorMsj(data);
      if (textMsj) throw new Error(`Error al obtener el rondín: ${textMsj.text ?? data.error}`);
      const result = data.response?.data?.data;
      const raw = Array.isArray(result) ? result[0] : result?.records?.[0];
      if (!raw) throw new Error("Rondín no encontrado");
      return mapRondinBitacoraList(raw, { id: raw.id, folio: raw.folio });
    },
  });
