// Reconocimiento facial para check-in en caseta (POC).
// Va a lkf-sanic-apps: face_kiosko_sdk.py / face_registro_sdk.py -> accesos/face/* -> lkf-face.
// Cada script pide su key de menú: kiosko_facial / kiosko_facial_registro.
import { apiPost } from "@/lib/api";
import { API_ENDPOINTS } from "@/config/api";

export type FaceMatch = { id: string; name: string; score: number };
export type FaceIdentify = {
  faces: number;
  match: FaceMatch | null;
  best: FaceMatch | null;
  threshold: number;
  face_ms: number;
  total_ms: number;
  box_rel?: BoxRel | null;
  /** Qué pasó con el turno de la persona reconocida (null si no se reconoció a nadie). */
  turno: null | FaceTurno;
};
export type FaceTurno = {
  /** pendiente: reconocido, falta registrar con `token` (faceTurno) · inicio/cierre: se movió el turno ·
   *  espera: ya se movió hace poco · otra_caseta / error: no se movió ·
   *  cancelado (solo front): no eligió roles y no se inició ·
   *  sin_conexion (solo front): la petición no llegó o no hubo respuesta */
  accion: "pendiente" | "inicio" | "cierre" | "espera" | "otra_caseta" | "error" | "cancelado" | "sin_conexion";
  token?: string;
  /** Con `pendiente`: qué le toca (iniciar o cerrar) y, si es iniciar, sus roles para elegir. */
  prevista?: "inicio" | "cierre";
  roles?: string[];
  msg?: string;
  seconds_left?: number;
};
export type FaceEnroll = { employee_id: string; name: string; captures: number; max_vectors: number };
export type FaceEmployee = {
  employee_id: string;
  name: string;
  user_id: number | null;
  position: string | null;
  pic_url: string | null;
  captures: number;
  enrolled_at: string | null;
};

type ScriptResult<T> = { response?: { data?: T; error?: string; msg?: string[] }; error?: string };

type Script = "face_kiosko_sdk.py" | "face_registro_sdk.py";
const KIOSKO: Script = "face_kiosko_sdk.py";
const REGISTRO: Script = "face_registro_sdk.py";

async function run<T>(script_name: Script, option: string, extra: Record<string, unknown> = {}): Promise<T> {
  const res = await apiPost<ScriptResult<T>>(API_ENDPOINTS.runScript, {
    script_name,
    option,
    ...extra,
  });
  const r = res?.response;
  if (r?.data !== undefined) return r.data;
  throw new Error(r?.error ?? r?.msg?.[0] ?? res?.error ?? "Error en reconocimiento facial");
}

// Caja de la cara relativa a la imagen: [x, y, ancho, alto], de 0 a 1.
export type BoxRel = [number, number, number, number];
export type FaceDetect = { faces: number; face_ratio: number | null; close_enough: boolean; box_rel?: BoxRel | null; ms: number };
export const faceDetect = (image_b64: string) => run<FaceDetect>(KIOSKO, "detect", { image_b64 });
export const faceIdentify = (image_b64: string, location?: string, area?: string) =>
  run<FaceIdentify>(KIOSKO, "identify", { image_b64, location, area });
// Segundo paso tras identify: inicia o cierra el turno de quien se reconoció.
export const faceTurno = (token: string, location?: string, area?: string, roles?: string[]) =>
  run<{ turno: FaceTurno }>(KIOSKO, "turno", { token, location, area, ...(roles?.length ? { roles } : {}) });
// reset + consent en la primera captura: el registro empieza desde cero.
export const faceEnroll = (image_b64: string, employee_id: string, first: boolean) =>
  run<FaceEnroll>(REGISTRO, "enroll", { image_b64, employee_id, reset: first, consent: first });
export const faceEmployees = () => run<{ employees: FaceEmployee[]; max_vectors: number }>(REGISTRO, "employees");
export const faceForget = (employee_id: string) => run<{ deleted: number }>(REGISTRO, "forget", { employee_id });
