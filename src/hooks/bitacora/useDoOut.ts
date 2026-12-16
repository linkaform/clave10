import { doOut } from "@/lib/bitacoras";
import { useShiftStore } from "@/store/useShiftStore";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

interface SalidaParams {
  qr_code: string;
  location: string;
  area: string;
  record_id: string;
}

const registrarSalida = async ({ qr_code, location, area, record_id }: SalidaParams) => {
  const response = await doOut(qr_code, location, area, record_id);
  if (response?.response?.data?.json?.success == false) {
    throw new Error(`Error al realizar la salida, Error:${response.response.data.json.error} `);
  }
  if (response?.success == false) {
    const msg = response.error?.exception?.msg;
    throw new Error(`Error al realizar la salida, Error:${Array.isArray(msg) ? msg[0] : msg} `);
  }
  // Sin datos (p. ej. un 401) no hay constancia de que la salida se registró.
  if (!response?.response?.data) {
    throw new Error("Error al realizar la salida: respuesta inesperada del servidor.");
  }
  return response.response.data;
};

export const useDoOut = () => {
  const queryClient = useQueryClient();
  const { setLoading} = useShiftStore();
  
  // const { data: data, error, isFetching, refetch} = useQuery<any>({
  //   queryKey: ["doOut", location, area, qr_code], 
  //   enabled:false,
  //   queryFn: async () => {
  //       const data = await doOut(qr_code, location, area); 
  //       return data; 
  //   },
   
  //   refetchOnWindowFocus: true, 
  //   refetchInterval: 60000,
  //   refetchOnReconnect: true, 
  //   staleTime: 1000 * 60 * 5, 
  // });

    return useMutation({
      mutationFn: registrarSalida,
      onMutate: () => {
        setLoading(true);
      },
      onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["getListBitacoras"] });
          queryClient.invalidateQueries({ queryKey: ["getStats"] });
          toast.success("Salida registrada correctamente.");
      },
      onError: (err) => {
        toast.error(err.message || "Hubo un error al realizar la salida.", {
          style: {
            backgroundColor: "#f44336", 
            color: "#fff",
          },
        });
      },
      onSettled: () => {
        setLoading(false);
      },
    });
};

/** Registra la salida de varias visitas, una por una, y avisa cuáles fallaron. */
export const useDoOutMany = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (salidas: (SalidaParams & { nombre: string })[]) => {
      const errores: string[] = [];
      for (const { nombre, ...salida } of salidas) {
        try {
          await registrarSalida(salida);
        } catch (err) {
          errores.push(`${nombre}: ${err instanceof Error ? err.message : "Hubo un error al realizar la salida."}`);
        }
      }
      return { registradas: salidas.length - errores.length, errores };
    },
    onSuccess: ({ registradas, errores }) => {
      queryClient.invalidateQueries({ queryKey: ["getListBitacoras"] });
      queryClient.invalidateQueries({ queryKey: ["getStats"] });
      if (registradas > 0) toast.success(`Salidas registradas: ${registradas}.`);
      errores.forEach((error) => toast.error(error));
    },
  });
};
