import { editarRondin, InputEditarRondinCompleto } from "@/lib/rondines";
import { errorMsj } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export const useEditarRondin = () => {
    const queryClient = useQueryClient();
    
     const editarRondinMutation = useMutation({
        mutationFn: async ({folio, rondin_data} : { folio:string, rondin_data: InputEditarRondinCompleto }) => {
            const response = await editarRondin(folio, rondin_data);
            // Si el script falla el runner manda success: false y response vacío.
            const data = response?.response?.data
            const hasError = !response?.success || data?.status_code == 400 || data?.status_code == 401

            if(hasError){
                const textMsj = errorMsj(response?.success ? data : response)
                throw new Error(`Error al editar rondin Error: ${textMsj?.text}`);
            }else{
                return response.response?.data
            }
        },
        onMutate: () => {
        },
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["getListRecorridos"] });
          queryClient.invalidateQueries({ queryKey: ["getStatsRecorridos"] });
          toast.success("Rondin editado correctamente.");
        },
        onError: (err) => {
          console.error("Error al editar rondin", err);
          toast.error(err.message || "Hubo un error al editar rondin");
    
        },
        onSettled: () => {
        },
      });


    return{
        editarRondinMutation,
        isLoading:editarRondinMutation.isPending,
    }
}