/* eslint-disable @typescript-eslint/no-explicit-any */
import { Imagen } from "@/components/upload-Image";
import { uploadImage } from "@/lib/get-upload-image";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

export const useUploadImage = () => {
    const[isLoading, setLoading] = useState(false);
    const[response, setResponse] = useState<Imagen>();
    const queryClient = useQueryClient();

    const uploadImageMutation = useMutation({
      mutationFn: async ({ img } : { img: File | null}) => {

          const response = await uploadImage(img);
          const data = {file_name:response?.file_name, file_url:response?.file}; 

          setResponse(data)
          return data;
      },
      onMutate: () => {
        setLoading(true);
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
        setLoading(false);
      },
    });

  return {
    uploadImageMutation,
    response,
    isLoading,
  };
};
