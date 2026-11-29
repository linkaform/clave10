import { API_ENDPOINTS } from "@/config/api";
import { getValidToken } from "./login/get-valid-token";

export const crearIncidenciaRondin = async (rondin_data: any)=> {
    const payload = {
        rondin_data,
        option: "create_incidencia_by_rondin",
        script_name: "rondines_sdk.py",
    };
  
    const userJwt = await getValidToken();
    const response = await fetch(API_ENDPOINTS.runScript, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${userJwt}`,
        },
        body: JSON.stringify(payload),
    });
  
    const res = await response.json();
    return res;
  };
    
  /** Crea en Bitacora de Incidencias la incidencia que quedo solo en el rondin y la vincula. */
  export const crearIncidenciaDesdeRondin = async (record_id: string, index: number, fecha?: string, comentario?: string)=> {
    const payload = {
        record_id,
        index,
        fecha,
        comentario,
        option: "crear_incidencia_desde_rondin",
        script_name: "rondines_sdk.py",
    };

    const userJwt = await getValidToken();
    const response = await fetch(API_ENDPOINTS.runScript, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${userJwt}`,
        },
        body: JSON.stringify(payload),
    });

    const res = await response.json();
    return res;
  };

  /** Buscador avanzado: con esto el back pagina por incidencia y aplica los filtros. */
  export interface IncidenciasRondinSearch {
    facets: { key: string; values: string[]; exact?: boolean }[];
    locations: string[];
    limit: number;
    skip: number;
  }

  export const getListIncidenciasRondin = async (ubicacion: string, area:string, search?: IncidenciasRondinSearch)=> {
    const payload = {
        ubicacion,
        area,
        ...(search ? { facets: search.facets, locations: search.locations, limit: search.limit, offset: search.skip, paginated: true } : {}),
        option: "get_incidencias_rondines",
        script_name: "rondines_sdk.py",
    };
  
    const userJwt = await getValidToken();
    const response = await fetch(API_ENDPOINTS.runScript, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${userJwt}`,
        },
        body: JSON.stringify(payload),
    });
  
    const data = await response.json();
    return data;
  };
    
  export const getListBitacoraRondines = async (location: string, nombre_rondin?: string, year?:number ,month?:number)=> {
    const payload = {
        option: "get_bitacora",
        script_name: "rondines_sdk.py",
        ubicacion: location,
        nombre_rondin: nombre_rondin,
        year,
        month
    };
  
    const userJwt = await getValidToken();
    const response = await fetch(API_ENDPOINTS.runScript, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${userJwt}`,
        },
        body: JSON.stringify(payload),
    });
  
    const data = await response.json();
    return data;
  };
    
  export const ejecutarRecorrido = async (dag_id:string )=> {
    const payload = {
        dag_id,
        option: "run_rondin",
        script_name: "rondines_sdk.py",
    };
  
    const userJwt = await getValidToken();
    const response = await fetch(API_ENDPOINTS.runScript, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${userJwt}`,
        },
        body: JSON.stringify(payload),
    });
  
    const res = await response.json();
    return res;
  };

  export const playOrPauseRondin = async (record_id: string,paused:boolean )=> {
    const payload = {
        record_id,
        paused,
        option: "pause_or_play_rondin",
        script_name: "rondines_sdk.py",
    };
  
    const userJwt = await getValidToken();
    const response = await fetch(API_ENDPOINTS.runScript, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${userJwt}`,
        },
        body: JSON.stringify(payload),
    });
  
    const res = await response.json();
    return res;
  };
  export const getCheckById = async (record_id:string)=> {
    const payload = {
        record_id,
        option: "get_check_by_id",
        script_name: "rondines_sdk.py",
    };
  
    const userJwt = await getValidToken();
    const response = await fetch(API_ENDPOINTS.runScript, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${userJwt}`,
        },
        body: JSON.stringify(payload),
    });
  
    const data = await response.json();
    return data;
  };
  /** Respuestas de una inspeccion (checklist de un check de area): preguntas, respuesta, comentarios y fotos. */
  export const getInspeccion = async (record_id: string, rondin_id?: string)=> {
    const payload = {
        record_id,
        rondin_id,
        option: "get_inspeccion",
        script_name: "rondines_sdk.py",
    };

    const userJwt = await getValidToken();
    const response = await fetch(API_ENDPOINTS.runScript, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${userJwt}`,
        },
        body: JSON.stringify(payload),
    });

    const res = await response.json();
    return res;
  };

  /** Una incidencia (mismo formato que el listado de Incidencias) por su _id. */
  export const getIncidenciaById = async (record_id: string)=> {
    const payload = {
        record_id,
        option: "get_incidence_by_id",
        script_name: "rondines_sdk.py",
    };

    const userJwt = await getValidToken();
    const response = await fetch(API_ENDPOINTS.runScript, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${userJwt}`,
        },
        body: JSON.stringify(payload),
    });

    const res = await response.json();
    return res;
  };
