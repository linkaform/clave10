import { apiPost, mensajeDelBack } from "@/lib/api";
import { API_ENDPOINTS } from "@/config/api";
import type { ApiResponse } from "@/types/api";
import { handleMock } from "@/mocks/contratistas/handlers";

/**
 * Script de Sanic por defecto para las rutas de contratistas (módulo `accesos`).
 * Es provisional: cada tarea de back fija el script de su área (un script por
 * área) y su service lo pasa en `callContratistas`. Los tipos no cambian.
 */
export const CONTRATISTAS_SCRIPT = "contratistas_sdk.py";

/** Scripts ya fijados por su tarea de back. */
export const CONTRATISTAS_SCRIPTS = {
  /** ME-14 */
  contratos: "contratos_sdk.py",
  /** R-01 */
  relaciones: "relaciones_sdk.py",
  /** ME-15 */
  cumplimiento: "cumplimiento_sdk.py",
  /** F0-11 y ME-06-B */
  documentos: "documentos_sdk.py",
  /** CF-01 a CF-04 (por ahora requerimientos, CF-01-B) */
  configuracion: "configuracion_sdk.py",
  /** ME-01 (Mi Empresa · Generales y contactos) */
  empresa: "empresa_sdk.py",
  /** ME-03 a ME-05 (por ahora ME-03-B) */
  empleados: "empleados_sdk.py",
  /** ME-08 (Mi Empresa · Activos y mantenimientos) */
  activos: "activos_sdk.py",
  /** R-07 y ME-05 (sanciones de empleados y contratistas) */
  sanciones: "sanciones_sdk.py",
  /** Conexiones entre cuentas (invitación y sync) */
  conexiones: "conexiones_sdk.py",
} as const;

/**
 * Mocks prendidos por defecto mientras no existe el back. Para pegarle al back
 * real: NEXT_PUBLIC_CONTRATISTAS_MOCKS=0 en .env.local.
 */
export const USE_CONTRATISTAS_MOCKS =
  process.env.NEXT_PUBLIC_CONTRATISTAS_MOCKS !== "0";

export class ContratistasError extends Error {}

/**
 * Opción pública de OTRA cuenta (la protege el token de la liga). Va sin JWT: con
 * sesión, el script correría en la cuenta del usuario y no en `cuenta`.
 */
export async function callContratistasPublico<T>(
  cuenta: string, option: string, params: Record<string, unknown>, script: string,
): Promise<T> {
  if (USE_CONTRATISTAS_MOCKS) return handleMock<T>(option, params);
  const res = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ script_name: script, account_id: Number(cuenta), option, ...params }),
  });
  const data = (await res.json().catch(() => null)) as ApiResponse | null;
  if (!res.ok || !data?.success || data.error) {
    throw new ContratistasError(mensajeDelBack(data) || "No se pudo abrir la invitación. Intenta de nuevo.");
  }
  return data.response?.data as T;
}

/**
 * Llama una opción del back de contratistas y regresa `response.data` ya
 * tipado. Lanza `ContratistasError` si el back responde con error, para que
 * React Query lo trate como fallo.
 */
export async function callContratistas<T>(
  option: string,
  params: Record<string, unknown> = {},
  script: string = CONTRATISTAS_SCRIPT,
): Promise<T> {
  if (USE_CONTRATISTAS_MOCKS) {
    return handleMock<T>(option, params);
  }
  const data = await apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: script,
    option,
    ...params,
  });
  if (!data?.success || data.error) {
    throw new ContratistasError(mensajeDelBack(data) || `Error en ${option}`);
  }
  return data.response?.data as T;
}
