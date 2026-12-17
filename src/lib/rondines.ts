import { API_ENDPOINTS } from "@/config/api";
import { getValidToken } from "./login/get-valid-token";

    export interface InputCrearRondin {
        fecha_hora_programada_rondin: string,
        fecha_hora_inicio_rondin: string,
        fecha_hora_fin_rondin: string,
        estatus_recorrido: string,
        recorrido: string,
        areas_recorrido: string,
        incidencias: string,
        duracion_recorrido_minutos: string,
        motivo_cancelacion: string,
    }

    export interface InputCrearRondinCompleto{
        nombre_rondin: string,
        duracion_estimada:string,
        ubicacion: string,
        areas: string[],
        grupo_asignado: string,
        fecha_hora_programada: string,
        programar_anticipacion: string,
        cuanto_tiempo_de_anticipacio: string,
        cuanto_tiempo_de_anticipacion_expresado_en: string,
        tiempo_para_ejecutar_tarea: number,
        tiempo_para_ejecutar_tarea_expresado_en: string,
        la_tarea_es_de: string,
        se_repite_cada: string,
        sucede_cada: string,
        sucede_recurrencia: string[],
        en_que_minuto_sucede:string,
        cada_cuantos_minutos_se_repite:string,
        en_que_hora_sucede:string,
        cada_cuantas_horas_se_repite:string,
        que_dias_de_la_semana: string[],
        en_que_semana_sucede:string,
        que_dia_del_mes:string,
        cada_cuantos_dias_se_repite:string,
        en_que_mes:string,
        cada_cuantos_meses_se_repite:string,
        la_recurrencia_cuenta_con_fecha_final: string,
        fecha_final_recurrencia:string,
        accion_recurrencia:string,
        roles:string[]

    }

    export interface InputEditarRondinCompleto{
        nombre_rondin?: string,
        duracion_estimada?:string,
        ubicacion?: string,
        areas?: string[],
        grupo_asignado?: string,
        fecha_hora_programada?: string,
        programar_anticipacion?: string,
        cuanto_tiempo_de_anticipacio?: string,
        cuanto_tiempo_de_anticipacion_expresado_en?: string,
        tiempo_para_ejecutar_tarea?: number,
        tiempo_para_ejecutar_tarea_expresado_en?: string,
        la_tarea_es_de?: string,
        se_repite_cada?: string,
        sucede_cada?: string,
        sucede_recurrencia?: string[],
        en_que_minuto_sucede?:string,
        cada_cuantos_minutos_se_repite?:string,
        en_que_hora_sucede?:string,
        cada_cuantas_horas_se_repite?:string,
        que_dias_de_la_semana?: string[],
        en_que_semana_sucede?:string,
        que_dia_del_mes?:string,
        cada_cuantos_dias_se_repite?:string,
        en_que_mes?:string,
        cada_cuantos_meses_se_repite?:string,
        la_recurrencia_cuenta_con_fecha_final?: string,
        fecha_final_recurrencia?:string,
        accion_recurrencia?:string,
        roles?:string[]
    }

    // facets: filtros del buscador avanzado; con ellos el back regresa el
    // formato paginado {records, total_records, ...}.
    export const getListRecorridos  = async (date1:string, date2:string, limit:number, offset:number, facets?: { key: string; values: string[]; exact?: boolean }[] ) => {
        const payload = {
            date_from: date1 || undefined,
            date_to: date2 || undefined,
            limit: limit,
            offset: offset,
            ...(facets ? { facets, paginated: true } : {}),
            option: "get_recorridos",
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
    // facets: filtros del buscador avanzado; con ellos el back agrega total_records.
    export const getListBitacoraRondines  = async (date1:string, date2:string, limit:number, offset:number, locations:string[] = [], facets?: { key: string; values: string[]; exact?: boolean }[] ) => {
        const payload = {
            date_from: date1 || undefined,
            date_to: date2 || undefined,
            limit: limit,
            offset: offset,
            locations,
            ...(facets ? { facets, paginated: true } : {}),
            option: "get_bitacora",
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
  
    // Un solo rondin con el mismo formato que la lista (para abrir su panel desde otra pantalla).
    export const getBitacoraRondinRecord = async (record_id: string) => {
        const payload = {
            record_id,
            limit: 1,
            option: "get_bitacora",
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
        return response.json();
    };

    export const crearRondin = async (rondin_data: InputCrearRondinCompleto | null)=> {
        const payload = {
            rondin_data,
            option: "create_rondin",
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

    export const editarRondin = async (folio:string ,rondin_data: InputEditarRondinCompleto | null)=> {
        const payload = {
            folio,
            rondin_data:rondin_data,
            option: "update_rondin",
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

    export const deleteRondin= async (folio: string)=> {
        const payload = {
            folio,
            option: "delete_rondin",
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

    export const catalogAreasRondin= async (ubicacion: string)=> {
        const payload = {
            ubicacion,
            option: "get_catalog_areas",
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

    export const getRondinById= async (record_id: string)=> {
        const payload = {
            record_id,
            option: "get_rondin_by_id",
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

    export const getRondinesImages  = async (location: string, areas: string[], dateFrom:string, dateTo:string, limit:number, offset:number ) => {
        const payload = {
            "ubicacion": location,
            areas,
            "date_from": dateFrom,
            "date_to": dateTo,
            limit,
            offset,
            option: "get_rondines_images",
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


    export const editarAreasRondin = async (areas:any[], record_id:string, folio:string)=> {
        const payload = {
            areas,
            record_id,
            folio,
            option: "edit_areas_rondin",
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


    export const catalogAreasRondinFormatted= async (ubicacion: string)=> {
        const payload = {
            ubicacion,
            option: "get_catalog_areas_formatted",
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

    export const getBitacoraById= async (record_id: string)=> {
        const payload = {
            record_id,
            option: "get_bitacora_by_id",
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

        export const asignarRecorrido= async (folio: string,asignado:any[])=> {
        const payload = {
            folio,
            asignado_a:asignado,
            option: "asignar_recorrido",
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

    export const catalogoGrupoRecorridos= async ()=> {
        const payload = {
            option: "catalago_grupos_recorridos",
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

    // Formas de tipo inspeccion de Catalogo de Items (nombre + id de la forma).
    export type InspeccionCatalogo = { nombre: string; id: number | string };

    export const catalogoInspeccionesRecorridos= async ()=> {
        const payload = {
            option: "catalogo_inspecciones",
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

    export const actualizarInspeccion= async (folio:string, rondin_data:any)=> {
        const payload = {
            option: "update_inspeccion",
            script_name: "rondines_sdk.py",
            rondin_data,
            folio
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