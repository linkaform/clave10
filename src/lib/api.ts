// lib/api.ts
import useAuthStore from "@/store/useAuthStore";
import { toast } from "sonner";
import { getValidToken } from "./login/get-valid-token";

interface ApiPostOptions {
  messages?: {
    loading?: string;
    success?: string;
    error?: string;
  };
  showToast?: boolean;
}

// El runner responde HTTP 400 con { success: false, error: { exception: { msg } } }
// cuando el script falla (p. ej. un *_sdk.py al que sanic le contestó >= 400).
// Se saca ese msg para que el usuario vea el error real y no "Error 400".
// Si el runner rechaza la petición antes de correr el script (JWT vencido,
// script privado, script inexistente) contesta { success: false, error: "<texto>" }.
type CuerpoError = { error?: string | { exception?: { msg?: unknown } }; message?: unknown };

function mensajeDeError(data: CuerpoError, status: number): string {
  const error = data?.error;
  const msg = (typeof error === "string" ? error : error?.exception?.msg) ?? data?.message;
  if (Array.isArray(msg) && msg.length) return msg.join(", ");
  if (typeof msg === "string" && msg) return msg;
  return `Error ${status}`;
}

export async function apiPost<TData>(
  url: string,
  body: Record<string, unknown>,
  options: ApiPostOptions = {},
): Promise<TData> {
  const { messages, showToast = false } = options;
  const userJwt = await getValidToken();
  const { userParentId } = useAuthStore.getState();
  if (body.public_script) {
    body.account_id = userParentId;
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (userJwt) headers.Authorization = `Bearer ${userJwt}`;

  const promise = fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  }).then(async (res) => {
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(mensajeDeError(data, res.status));
    }
    return res.json() as Promise<TData>;
  });

  if (showToast && messages) {
    toast.promise(promise, {
      loading: messages.loading ?? "Cargando...",
      success: messages.success ?? "Operación exitosa",
      error: messages.error ?? "Ocurrió un error",
    });
    return promise;
  }

  return promise;
}
