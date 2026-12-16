// Conexión al back del reporte de accesos: script reporte_accesos_sdk.py (lkf-sanic-apps). La lógica
// está en lkf-sanic-apps/addons/accesos/service.py → get_reporte_accesos. Se piden solo las fechas
// que se ven; las fotos y las correcciones de un acceso se piden al abrir su panel.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { API_ENDPOINTS } from "@/config/api";
import { getValidToken } from "@/lib/login/get-valid-token";
import { ReporteRaw } from "./core";

const llamar = async (option: string, params: Record<string, unknown>) => {
  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${userJwt}` },
    body: JSON.stringify({ script_name: "reporte_accesos_sdk.py", option, ...params }),
  });
  const data = await response.json();
  const r = data?.response?.data, e = data?.error ?? r?.error ?? data?.response?.error;
  if (!response.ok || data?.success === false || !r || e) {
    const msg = e?.msg ?? e;
    throw new Error(typeof msg === "string" ? msg : Array.isArray(msg) ? String(msg[0]) : "El servidor no respondió");
  }
  return r;
};

export const useReporteAccesos = (ubicaciones: string[], desde: string, hasta: string) =>
  useQuery<ReporteRaw>({
    queryKey: ["reporteAccesos", ubicaciones, desde, hasta],
    queryFn: async () => {
      const r = await llamar("get_accesos", { locations: ubicaciones, date_from: desde, date_to: hasta });
      // Sin la lista la respuesta es un error (p. ej. el script no está instalado en la cuenta): se
      // avisa en lugar de enseñar un reporte en ceros
      if (!Array.isArray(r.accesos)) throw new Error("El servidor no regresó los accesos");
      return { accesos: r.accesos, rechazados: r.rechazados ?? [] };
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

export type Detalle = { foto: string[]; identificacion: string[]; correcciones: string[]; puede_corregir: boolean };
export const useDetalleAcceso = (id: string | undefined) =>
  useQuery<Detalle>({
    queryKey: ["reporteAccesosDetalle", id],
    queryFn: () => llamar("get_detalle", { record_id: id }),
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

// fix: entrada y salida. in: solo entrada. out: salida faltante. so: solo salida. jus: justificar el
// tiempo excedido. Fechas "AAAA-MM-DD HH:MM".
export type Accion = "fix" | "in" | "out" | "so" | "jus";
export const useCorregirAcceso = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { record_id: string; accion: Accion; motivo: string; entrada?: string; salida?: string }) => llamar("corregir", v),
    onSuccess: (_, v) => Promise.all([
      qc.invalidateQueries({ queryKey: ["reporteAccesos"] }),
      qc.invalidateQueries({ queryKey: ["reporteAccesosDetalle", v.record_id] }),
    ]),
  });
};
