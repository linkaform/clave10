import { API_ENDPOINTS } from "@/config/api";
import { getValidToken } from "./login/get-valid-token";

// Pases de auto registro: nacen en "por_autorizar" y solo la persona visitada
// los autoriza (pasan a activo) o los rechaza (pasan a cancelado). El back
// valida que quien llama sea la persona visitada.

const resolverPase = async (payload: Record<string, unknown>) => {
  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify({ script_name: "pase_de_acceso.py", ...payload }),
  });
  return response.json();
};

export const autorizarPase = (paseId: string) =>
  resolverPase({ option: "autorizar_pase", pase_id: paseId });

export const rechazarPase = (paseId: string, motivo: string) =>
  resolverPase({ option: "rechazar_pase", pase_id: paseId, motivo });

/** True si el usuario en sesión es una de las personas visitadas del pase. */
export const esPersonaVisitada = (visitaA: unknown, userId: number | string | null | undefined) => {
  if (!userId || !Array.isArray(visitaA)) return false;
  return visitaA.some((v) => {
    const id = Array.isArray(v?.user_id) ? v.user_id[0] : v?.user_id;
    return id !== undefined && id !== null && id !== "" && String(id) === String(userId);
  });
};
