import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { autorizarPase, rechazarPase } from "@/lib/autorizar-pase";
import { errorMsj } from "@/lib/utils";

// El runner regresa { success, response: { data } } o { error: { exception } }.
const revisar = (res: any) => {
  const data = res?.response?.data;
  const status = data?.status_code;
  if (res?.error || !status || status >= 400) {
    throw new Error(errorMsj(res)?.text || "No se pudo actualizar el pase.");
  }
  return data;
};

export const useAutorizarPase = () => {
  const queryClient = useQueryClient();

  const refrescar = () => {
    queryClient.invalidateQueries({ queryKey: ["getMyPases"] });
    queryClient.invalidateQueries({ queryKey: ["getActivePasses"] });
  };

  const autorizarMutation = useMutation({
    mutationFn: async (paseId: string) => revisar(await autorizarPase(paseId)),
    onSuccess: (data) => {
      refrescar();
      toast.success(
        data?.status_pase === "activo"
          ? "Pase autorizado: ya está activo."
          : "Pase autorizado.",
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rechazarMutation = useMutation({
    mutationFn: async ({ paseId, motivo }: { paseId: string; motivo: string }) =>
      revisar(await rechazarPase(paseId, motivo)),
    onSuccess: () => {
      refrescar();
      toast.success("Pase rechazado.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return { autorizarMutation, rechazarMutation };
};
