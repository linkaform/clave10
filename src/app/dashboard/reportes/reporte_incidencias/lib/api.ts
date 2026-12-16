// Conexión al back del reporte de incidencias.
//
// Script reporte_incidencias_sdk.py (lkf-sanic-apps), opción get_incidencias. La lógica está en
// lkf-sanic-apps/addons/accesos/service.py → get_reporte_incidencias: regresa IncidenciaRaw[] (ver
// lib/core.ts), una fila por incidencia. Se pide todo el historial (sin fechas) porque el reporte
// tiene el periodo "Histórico" y compara contra el periodo anterior; los agrupados, gráficas y
// tablas se calculan aquí en el front.
//
// Campos que se agregaron a la Bitácora de Incidencias (121748) para el reporte:
//   - Fecha y hora de cierre 6b22ec08bdaea3ab82520759, la llena el back al cerrar. Sin ella (las
//     cerradas antes del campo): último seguimiento o última modificación, marcada como aproximada
//   - Tipo de persona 6b2311af9506194210dc4638 y Empresa 6b2311af9506194210dc4639, en el grupo de
//     personas involucradas. Los registros viejos los traen vacíos
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { API_ENDPOINTS } from "@/config/api";
import { getValidToken } from "@/lib/login/get-valid-token";
import { IncidenciaRaw } from "./core";

const getReporteIncidencias = async (ubicaciones: string[]): Promise<IncidenciaRaw[]> => {
  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${userJwt}` },
    body: JSON.stringify({ script_name: "reporte_incidencias_sdk.py", option: "get_incidencias", locations: ubicaciones }),
  });
  const data = await response.json();
  const r = data?.response?.data;
  // Sin la lista la respuesta es un error (p. ej. el script no está instalado en la cuenta): se
  // avisa en lugar de enseñar un reporte en ceros
  if (!response.ok || data?.success === false || !Array.isArray(r)) {
    throw new Error(String(data?.error?.msg?.[0] ?? data?.error ?? r?.error ?? "El servidor no regresó las incidencias"));
  }
  return r;
};

// Mismos criterios que los otros reportes: 5 min sin volver a pedir, un reintento, y al cambiar de
// ubicación se quedan los datos anteriores en pantalla mientras llegan los nuevos
export const useReporteIncidencias = (ubicaciones: string[]) =>
  useQuery<IncidenciaRaw[]>({
    queryKey: ["reporteIncidencias", ubicaciones],
    queryFn: () => getReporteIncidencias(ubicaciones),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
