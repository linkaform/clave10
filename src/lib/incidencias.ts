// import { Imagen } from "./update-pass";
import { Imagen } from "@/components/upload-Image";
import { API_ENDPOINTS } from "@/config/api";
import { getValidToken } from "./login/get-valid-token";
import { facetListPayload, FacetListParams } from "./facet-search";

export const getListIncidencias = async (
  location: string | string[],
  area: string,
  prioridades: string[],
  dateFrom: string,
  dateTo: string,
  filterDate: string,
  estatus: string = "",
  paging?: FacetListParams,
) => {
  const payload = {
    dateFrom,
    dateTo,
    filterDate,
    area: area,
    location: location,
    prioridades: prioridades,
    option: "get_incidences",
    script_name: "incidencias_sdk.py",
    estatus: estatus,
    // Con paging: listado paginado + filtros del buscador (ver facet-search).
    ...facetListPayload(paging),
  };

  const userJwt = await getValidToken();

  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return data;
};

export interface TipoIncidenciaCatalogo {
  incidente: string;
  categoria: string;
  sub_categoria: string;
}

// Todos los tipos de incidencia con su categoría/subcategoría en una llamada.
export const getCatIncidenciasPlano = async (): Promise<TipoIncidenciaCatalogo[]> => {
  const payload = {
    option: "catalogo_incidencias_plano",
    script_name: "incidencias_sdk.py",
  };

  const userJwt = await getValidToken();

  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return Array.isArray(data?.response?.data) ? data.response.data : [];
};

// Usuarios del catálogo Usuarios para "Asignado a" (2612-1774).
export interface UsuarioAsignable {
  id: number;
  nombre: string;
}

export const getUsuariosAsignables = async (): Promise<UsuarioAsignable[]> => {
  const payload = {
    option: "catalogo_usuarios",
    script_name: "incidencias_sdk.py",
  };

  const userJwt = await getValidToken();

  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return Array.isArray(data?.response?.data) ? data.response.data : [];
};

// Tags que la cuenta configuró para incidencias (2612-1908). Vacío = no los usa
// o su script todavía no tiene la opción; cualquier otro fallo lanza error.
export const getTagsIncidencias = async (): Promise<string[]> => {
  const payload = {
    option: "get_tags_incidencias",
    script_name: "incidencias_sdk.py",
  };

  const userJwt = await getValidToken();

  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (Array.isArray(data?.response?.data)) return data.response.data;
  if (JSON.stringify(data ?? "").includes("not supported")) return [];
  throw new Error("No se pudieron cargar los tags de incidencias");
};

export interface Depositos {
  tipo_deposito: string;
  origen: string;
  cantidad: number;
}

export interface AccionesTomadas {
  acciones_tomadas: string;
  llamo_a_policia: string;
  autoridad: string;
  numero_folio_referencia: string;
  responsable: string;
}
export interface PersonasInvolucradas {
  puesto: string;
  nombre_completo: string;
  tipo_persona?: string;
  empresa?: string;
  rol: string;
  sexo: string;
  grupo_etario: string;
  atencion_medica: string;
  retenido: string;
  comentarios: string;
}

export interface Seguimientos {
  accion_correctiva_incidencia: "";
  incidencia_personas_involucradas: "";
  fecha_inicio_seg: "";
  incidencia_documento_solucion: [];
  incidencia_evidencia_solucion: [];
}

export interface AfectacionPatrimonial {
  tipo_afectacion: string;
  monto_estimado: string;
  duracion_estimada: string;
  evidencia: Imagen[];
  documento: Imagen[];
}

export interface InputIncidencia {
  reporta_incidencia: string;
  fecha_hora_incidencia: string;
  ubicacion_incidencia: string;
  area_incidencia: string;
  incidencia: string;
  comentario_incidencia: string;
  tipo_dano_incidencia?: string;
  dano_incidencia: string;
  personas_involucradas_incidencia: PersonasInvolucradas[];
  acciones_tomadas_incidencia: AccionesTomadas[];
  evidencia_incidencia: Imagen[];
  documento_incidencia: Imagen[];
  prioridad_incidencia: string;
  notificacion_incidencia: string;
  datos_deposito_incidencia?: Depositos[];

  // reporta_incidencia: string,
  // fecha_hora_incidencia:string,
  // ubicacion_incidencia:string,
  // area_incidencia: string,
  // incidencia:string,
  // comentario_incidencia: string,
  // tipo_dano_incidencia: string,
  // dano_incidencia:string,
  // evidencia_incidencia: any,
  // documento_incidencia:any,
  // prioridad_incidencia:string,
  // notificacion_incidencia:string,
  // datos_deposito_incidencia: any,
  // tags:string[],
  // categoria:string,
  // sub_categoria:string,
  // incidente:string,

  // nombre_completo_persona_extraviada?:string | undefined,
  // edad?:string | undefined,
  // color_piel?:string,
  // color_cabello?:string,
  // estatura_aproximada?:string,
  // descripcion_fisica_vestimenta?:string,
  // nombre_completo_responsable?:string,
  // parentesco?:string,
  // num_doc_identidad?:string,
  // telefono?:string,
  // info_coincide_con_videos?:string,
  // responsable_que_entrega?:string,
  // responsable_que_recibe?:string,

  // //Grupos repetitivos
  // afectacion_patrimonial_incidencia:AfectacionPatrimonial,
  // personas_involucradas_incidencia: PersonasInvolucradas,
  // acciones_tomadas_incidencia:AccionesTomadas,
  // seguimientos_incidencia:any,

  // //Robo de cableado
  // valor_estimado?:string,
  // pertenencias_sustraidas?:string,
  // //robo de vehiculo
  // placas?:string,
  // tipo?:string,
  // marca?:string,
  // modelo?:string,
  // color?:string,
}

export const crearIncidencia = async (
  data_incidence: InputIncidencia | null,
) => {
  const payload = {
    data_incidence,
    option: "nueva_incidencia",
    script_name: "incidencias_sdk.py",
  };

  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return data;
};

export const editarIncidencia = async (
  data_incidence_update: InputIncidencia | null,
  folio: string,
) => {
  const payload = {
    data_incidence_update,
    folio,
    option: "update_incidence",
    script_name: "incidencias_sdk.py",
  };

  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return data;
};

export const deleteIncidencias = async (folio: string[]) => {
  const payload = {
    folio,
    option: "delete_incidence",
    script_name: "incidencias_sdk.py",
  };

  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return data;
};

export const getIncidenciasPermisos = async () => {
  const payload = {
    option: "get_incidence_permissions",
    script_name: "incidencias_sdk.py",
  };

  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return data;
};

export const crearSeguimientoIncidencia = async (
  seguimientos_incidencia: any[],
  folio: string,
  estatus: string,
) => {
  const payload = {
    seguimientos_incidencia,
    folio,
    estatus,
    option: "update_incidence_seguimiento",
    script_name: "incidencias_sdk.py",
  };

  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return data;
};

// Un cambio de la incidencia, como lo guarda el back en "Historial de incidencias".
export interface EventoHistorialIncidencia {
  fecha: string;
  usuario: string;
  tipo_evento: string; // alta, estatus, seguimiento, tarea, afectacion, datos, evidencia
  accion: string; // agrego, edito, elimino, cambio
  descripcion: string;
  valor_anterior?: string;
  valor_nuevo?: string;
}

// Historial de cambios de una incidencia (del más reciente al más antiguo).
export const getHistorialIncidencia = async (recordId: string): Promise<EventoHistorialIncidencia[]> => {
  const payload = {
    record_id: recordId,
    option: "get_historial_incidencia",
    script_name: "incidencias_sdk.py",
  };

  const userJwt = await getValidToken();
  const response = await fetch(API_ENDPOINTS.runScript, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return Array.isArray(data?.response?.data) ? data.response.data : [];
};
