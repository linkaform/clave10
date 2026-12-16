// Conexión al back del reporte de fallas.
//
// Script reporte_fallas_sdk.py (lkf-sanic-apps), opción get_fallas. La lógica está en
// lkf-sanic-apps/addons/accesos/service.py → get_reporte_fallas. Se pide todo el historial (sin
// fechas) porque el reporte tiene el periodo "Histórico" y compara contra el periodo anterior; los
// agrupados, gráficas y tablas se calculan aquí en el front.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { API_ENDPOINTS } from "@/config/api";
import { getValidToken } from "@/lib/login/get-valid-token";
import { ReporteRaw } from "./core";

const getReporteFallas = async (ubicaciones: string[]): Promise<ReporteRaw> => {
  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${userJwt}` },
    body: JSON.stringify({ script_name: "reporte_fallas_sdk.py", option: "get_fallas", locations: ubicaciones }),
  });
  const data = await response.json();
  const r = data?.response?.data;
  // Sin la lista de fallas la respuesta es un error (p. ej. el script no está instalado en la
  // cuenta): se avisa en lugar de enseñar un reporte en ceros
  if (!response.ok || data?.success === false || !Array.isArray(r?.fallas)) {
    throw new Error(String(data?.error?.msg?.[0] ?? data?.error ?? r?.error ?? "El servidor no regresó las fallas"));
  }
  return { fallas: r.fallas, inspecciones: r.inspecciones ?? [] };
};

// Mismos criterios que los otros reportes: 5 min sin volver a pedir, un reintento, y al cambiar de
// ubicación se quedan los datos anteriores en pantalla mientras llegan los nuevos
export const useReporteFallas = (ubicaciones: string[]) =>
  useQuery<ReporteRaw>({
    queryKey: ["reporteFallas", ubicaciones],
    queryFn: () => getReporteFallas(ubicaciones),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
