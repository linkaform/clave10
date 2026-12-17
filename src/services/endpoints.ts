import { apiPost } from "@/lib/api";
import { API_ENDPOINTS } from "@/config/api";
import { ApiResponse } from "@/types/api";
import useAuthStore from "@/store/useAuthStore";

export const getBitacoraFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters.py",
    option: "in_and_out",
    public_script: true,
  });

export const getRecorridosFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters_sdk.py",
    option: "recorridos",
    public_script: true,
  });

export const getRondinesFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters_sdk.py",
    option: "rondines",
    public_script: true,
  });

export const getCheckAreasFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters_sdk.py",
    option: "check_areas",
    public_script: true,
  });

export const getAreasFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters_sdk.py",
    option: "areas",
    public_script: true,
  });

export const getUbicacionesFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters_sdk.py",
    option: "ubicaciones",
    public_script: true,
  });

export const getIncidenciasFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters.py",
    option: "incidencias",
    public_script: true,
  });

export const getIncidenciasRondinesFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters_sdk.py",
    option: "incidencias_rondines",
    public_script: true,
  });

    
export const getFallasFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters.py",
    option: "fallas",
    public_script: true,
  });

export const getPasesFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters.py",
    option: "pases",
    public_script: true,
  });

export const getMenus = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "menus.py",
    option: "get_menus",
  });

export const getPaqueteriaFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters.py",
    option: "paqueteria",
    public_script: true,
  });

export const getConcesionadosFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters.py",
    option: "concesionados",
    public_script: true,
  });

export const getPerdidosFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters.py",
    option: "perdidos",
    public_script: true,
  });

export const getNotasFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters.py",
    option: "notas",
    public_script: true,
  });

export const getTransportistaFilters = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "filters_sdk.py",
    option: "transportistas",
    public_script: true,
  });

export const createPaseTransportista = (payload: unknown) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "create_pass_transportista",
    payload,
  });

export const getHorariosData = (dia?: number) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_horarios_data",
    ...(dia !== undefined && { dia }),
  });

export const getAndenes = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_andenes",
  });

export const getPassTransportista = (record_id: string, account_id?: number | string) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_pass_transportista",
    record_id,
    ...(account_id !== undefined && { account_id }),
  });

export const getPassTransportistaByToken = (token: string, account_id?: number | string) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_pass_transportista",
    token,
    ...(account_id !== undefined && { account_id }),
  });

export const generateSubmitTokenTransportista = (record_id: string, account_id?: number | string) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "generate_submit_token_transportista",
    record_id,
    ...(account_id !== undefined && { account_id }),
  });

export const validateTokenTransportista = (record_id: string, token: string, account_id?: number | string) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "validate_token",
    record_id,
    token,
    ...(account_id !== undefined && { account_id }),
  });

export const getLocationData = (location: string) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_location_data",
    location,
  });

export const getUsersDataTransportista = (location?: string) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_users_data",
    ...(location && { location }),
  });

export const getProveedoresTransportista = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_proveedores_transportista",
  });

export const updateInformationTransportista = (payload: unknown, account_id?: number | string) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "update_information_transportista",
    payload,
    ...(account_id !== undefined && { account_id }),
  });

export const createVisitTransportista = (payload: unknown) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "create_visit_transportista",
    account_id: useAuthStore.getState().userParentId,
    payload,
  });

// Va a lkf-sanic-apps (accesos/ocr_acceso_transportista, 2610-1382).
// ocr_docs_sdk.py responde {status_code, msg, data} sin el {data: ...} que
// envolvía ocr_docs.py; se re-envuelve aquí para que los modales lean igual.
export const ocrAccesoTransportista = async (
  image_source: { file_url: string; file_name: string; tipo_hint?: string }[],
) => {
  const result = await apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "ocr_docs_sdk.py",
    option: "ocr_acceso_transportista",
    image_source,
  });
  const res = result?.response as { status_code?: number; data?: { status_code?: number } } | undefined;
  if (res && res.status_code !== undefined && res.data?.status_code === undefined) {
    return { ...result, response: { data: res } } as ApiResponse;
  }
  return result;
};

// Nota de voz -> texto, para la descripción de incidencias (lkf-sanic-apps,
// accesos/transcribir_audio). Regresa el texto o lanza un Error con el motivo.
export const transcribirAudio = async (audio_source: string): Promise<string> => {
  const result = await apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "ocr_docs_sdk.py",
    option: "transcribir_audio",
    audio_source,
  });
  const res = result?.response as
    | { data?: { texto?: string }; msg?: string | string[]; error?: string; exception?: { msg?: string[] } }
    | undefined;
  if (typeof res?.data?.texto === "string") return res.data.texto;
  const motivo = res?.exception?.msg?.[0] ?? res?.error ?? (Array.isArray(res?.msg) ? res?.msg[0] : res?.msg);
  throw new Error(motivo || result?.error || "No se pudo transcribir el audio");
};

export const saveDataTransportista = (payload: unknown) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "save_data_transportista",
    account_id: useAuthStore.getState().userParentId,
    payload,
  });

export const getBitacoraTransportistaRecord = (record_id: string) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_bitac_transportista_record",
    record_id,
  });

export const saveBitacoraTransportistaRecord = (record_id: string, seccion: string, payload: unknown) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "save_bitac_transportista_record",
    record_id,
    seccion,
    payload,
  });

export interface BitacoraTransportistaRecordsParams {
  fecha?: string;
  date_from?: string;
  date_to?: string;
  tipo_de_vehiculo?: string[];
  proveedor_cliente?: string[];
  anden_asignado?: string[];
  estatus?: string[];
  tipo_de_operacion?: string[];
  conductor?: string[];
  material?: string[];
  search?: string;
  skip?: number;
  limit?: number;
  /** Activa el shape paginado {records, total_records, ...} en el backend.
   * Gate temporal mientras la app móvil no soporta este shape (sigue recibiendo
   * la lista plana de siempre si esta key no se manda o es false). */
  pagination?: boolean;
  /** Filtros del buscador avanzado (panel + chips), ver transportistas_search_fields. */
  facets?: { key: string; values: string[]; exact?: boolean }[];
  /** Ubicaciones del header; sin esta key el back regresa las de todas. */
  locations?: string[];
}

export const getBitacoraTransportistaRecords = (
  params: BitacoraTransportistaRecordsParams = {},
) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    // Va a lkf-sanic-apps (accesos/get_bitac_transportista_records).
    script_name: "transportistas_sdk.py",
    option: "get_bitac_transportista_records",
    ...(params.fecha && { fecha: params.fecha }),
    ...(params.date_from && { date_from: params.date_from }),
    ...(params.date_to && { date_to: params.date_to }),
    ...(params.tipo_de_vehiculo?.length && { tipo_de_vehiculo: params.tipo_de_vehiculo }),
    ...(params.proveedor_cliente?.length && { proveedor_cliente: params.proveedor_cliente }),
    ...(params.anden_asignado?.length && { anden_asignado: params.anden_asignado }),
    ...(params.estatus?.length && { estatus: params.estatus }),
    ...(params.tipo_de_operacion?.length && { tipo_de_operacion: params.tipo_de_operacion }),
    ...(params.conductor?.length && { conductor: params.conductor }),
    ...(params.material?.length && { material: params.material }),
    ...(params.search && { search: params.search }),
    ...(params.skip !== undefined && { skip: params.skip }),
    ...(params.limit !== undefined && { limit: params.limit }),
    ...(params.pagination && { pagination: true }),
    ...(params.facets?.length && { facets: params.facets }),
    ...(params.locations?.length && { locations: params.locations }),
  });

export const saveInspeccionesTransportista = (record_id: string, inspecciones: unknown[]) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "save_inspecciones",
    record_id,
    inspecciones,
  });

export const saveInspeccionesSelloTransportista = (record_id: string, inspecciones: unknown[]) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "save_inspecciones_sello",
    record_id,
    inspecciones,
  });

export const getInspeccionRecord = (record_id: string, tipo: string) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_inspeccion_record",
    record_id,
    tipo,
  });

export const sendAvisoCorreoTransportista = (record_id: string, email_to: string[]) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "send_aviso_correo_transportista",
    record_id,
    email_to,
  });

export const getFormFieldsTransportista = (form_ids: string[]) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_form_fields",
    form_ids,
  });

export const getConfigFlujoTransportista = () =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_config_flujo_transportistas",
  });

export const getFormasInspeccionTransportista = (ubicacion?: string | null) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_formas_inspeccion_transportista",
    ubicacion,
  });

export const getFotografiasTransportista = (
  registros: { record_id: string; tipo_de_registro: string }[],
) =>
  apiPost<ApiResponse>(API_ENDPOINTS.runScript, {
    script_name: "transportistas_sdk.py",
    option: "get_fotografias",
    registros,
  });
