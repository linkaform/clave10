import { isTokenExpired } from "@/lib/utils";
import { renewJwt } from "@/lib/login/get-login";
import useAuthStore from "@/store/useAuthStore";

let renewPromise: Promise<string | null> | null = null;

// Se renueva un minuto antes de que venza, para que no llegue vencido al runner
// (un JWT que no sirve lo rechaza con 400 "Missing params.").
const MARGEN_RENOVAR_S = 60;
// Si la renovación anticipada falla, no se reintenta en cada petición.
const ESPERA_REINTENTO_MS = 15_000;
let ultimoFallo = 0;

export const getValidToken = async (): Promise<string | null> => {
  const userJwt = localStorage.getItem("access_token") || "";

  if (!userJwt) return null;

  if (!isTokenExpired(userJwt, MARGEN_RENOVAR_S)) return userJwt;
  if (!isTokenExpired(userJwt) && Date.now() - ultimoFallo < ESPERA_REINTENTO_MS) return userJwt;

  // evita renovaciones duplicadas si varias peticiones detectan expiración a la vez
  if (!renewPromise) {
    renewPromise = renewJwt(userJwt)
      .then((result) => {
        if (result?.success && result.jwt) {
          ultimoFallo = 0;
          useAuthStore.getState().setToken(result.jwt);
          return result.jwt;
        }
        // Renovó antes de tiempo y falló: el token todavía sirve, no se cierra la sesión.
        if (!isTokenExpired(userJwt)) {
          ultimoFallo = Date.now();
          return userJwt;
        }
        useAuthStore.getState().logout();
        return null;
      })
      .finally(() => {
        renewPromise = null;
      });
  }

  return renewPromise;
};

// Con account_id el script corre con el API key de esa cuenta; mandar el JWT
// de una sesión de otra cuenta en el navegador lo haría correr en esa otra.
export const authHeaders = async (
  account_id?: number | null,
): Promise<Record<string, string>> => {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (account_id) return headers;
  const userJwt = await getValidToken();
  if (userJwt) headers.Authorization = `Bearer ${userJwt}`;
  return headers;
};
