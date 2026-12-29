/* eslint-disable @typescript-eslint/no-explicit-any */
import { Imagen } from "@/components/upload-Image";
import { uploadImage } from "@/lib/get-upload-image";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

const SUBIR_ARCHIVO = ["subirArchivo"];

/** true si hay alguna subida en curso en la página, sin importar el componente. */
export const useHaySubidasEnCurso = () => useIsMutating({ mutationKey: SUBIR_ARCHIVO }) > 0;

export const useUploadImage = () => {
    // Contador y no booleano: con varios archivos, sigue cargando hasta el último.
    const[pendientes, setPendientes] = useState(0);
    const isLoading = pendientes > 0;
    const[response, setResponse] = useState<Imagen>();
    const queryClient = useQueryClient();

    const uploadImageMutation = useMutation({
      mutationKey: SUBIR_ARCHIVO,
      // Sin esto, sin red la subida queda en pausa y nunca avisa del error.
      networkMode: "always",
      mutationFn: async ({ img } : { img: File | null}) => {

          const response = await uploadImage(img);
          const data = {file_name:response?.file_name, file_url:response?.file}; 

          setResponse(data)
          return data;
      },
      onMutate: () => {
        setPendientes((n) => n + 1);
      },
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["getListIncidencias"] });
        queryClient.invalidateQueries({ queryKey: ["getStatsIncidencias"] });
        toast.success("Archivo cargado con éxito",{ position: "top-right" });
      },
      onError: (err) => {
        console.error("Error al subir archivo:", err);
        const mensaje = err.message || "Hubo un error al subir el archivo.";
        // Con id, varios archivos que fallan igual muestran un solo aviso.
        toast.error(mensaje,{ id: mensaje, position: "top-right" });
      },
      onSettled: () => {
        setPendientes((n) => n - 1);
      },
    });

  return {
    uploadImageMutation,
    response,
    isLoading,
  };
};
