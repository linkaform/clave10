import { SearchFacet } from "@/components/common/FacetSearch";
import { runScriptSdk } from "./script-logs-sdk";

// Pantalla Operaciones > Tareas. Backend: lkf-sanic-apps, módulo Operaciones,
// tareas_sdk.py (form Tareas). Spec: specs/operaciones/001-base-comun-y-tareas.md.

export type TareaStatus = "pendiente" | "en_proceso" | "completada" | "cancelada";
export type TareaPriority = "baja" | "media" | "alta" | "critica";
export type TareaOriginType =
  | "manual"
  | "ticket"
  | "orden_servicio"
  | "accion_correctiva";

export interface TareaUserRef {
  user_id: number | null;
  name: string;
}

export interface TareaRow {
  id: string;
  folio: string;
  title: string;
  status: TareaStatus;
  priority: TareaPriority | "";
  responsible: TareaUserRef;
  created_by: TareaUserRef;
  due_date: string | null;
  overdue: boolean;
  created_at: string | null;
}

export interface TareaEvidence {
  name: string;
  url: string;
}

export interface TareaComment {
  text: string;
  /** Fotos del comentario (campo images). */
  photos: TareaEvidence[];
  /** Video, audio y documentos del comentario (campo files). */
  files: TareaEvidence[];
  author: string;
  user_id?: number | null;
  date: string;
  /** true = comentario automático (cambio de estatus o de responsable). */
  system: boolean;
}

export interface TareaDetail extends TareaRow {
  description: string;
  closed_at: string | null;
  /** Fotos de la tarea (campo images). */
  photos: TareaEvidence[];
  /** Video, audio y documentos de la tarea (campo files). */
  evidences: TareaEvidence[];
  comments: TareaComment[];
  origin_type: TareaOriginType;
  origin_id: string | null;
}

export interface TareaOption {
  value: string;
  label: string;
}

export interface TareaOptions {
  priorities: TareaOption[];
  statuses: TareaOption[];
  /** Transiciones válidas de change_status (la misma tabla del backend). */
  transitions: Record<string, string[]>;
  /** Empleados con usuario: los únicos que pueden ser responsables. */
  users: { user_id: number; name: string; email: string }[];
}

// Filtros del listado: facets del buscador/panel (useFacetSection) y la fecha
// del panel, que el backend aplica sobre la Fecha compromiso.
export interface TareaFiltersState {
  facets: SearchFacet[];
  dateFrom: string;
  dateTo: string;
  filterDate: string;
}

export interface TareaFormValues {
  title: string;
  description: string;
  responsible: number;
  due_date: string;
  /** Obligatoria: baja | media | alta | critica. */
  priority: string;
  photos: TareaEvidence[];
  evidences: TareaEvidence[];
}

const runScript = (payload: Record<string, any>) =>
  runScriptSdk("tareas_sdk.py", payload);

export const listTareasSdk = (
  filters: TareaFiltersState,
  page: number = 1,
  pageSize: number = 20,
) =>
  runScript({
    option: "list_tareas",
    page,
    page_size: pageSize,
    facets: filters.facets,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    filterDate: filters.filterDate,
  });

export const getTareaSdk = (id: string) =>
  runScript({ option: "get_tarea", id });

export const getTareaOptionsSdk = () =>
  runScript({ option: "get_tarea_options" });

export const createTareaSdk = (values: TareaFormValues) =>
  runScript({ option: "create_tarea", ...values });

/** Solo viajan las llaves presentes: una llave ausente no se toca. */
export const updateTareaSdk = (id: string, values: Partial<TareaFormValues>) =>
  runScript({ option: "update_tarea", id, ...values });

export const changeTareaStatusSdk = (id: string, status: TareaStatus) =>
  runScript({ option: "change_status", id, status });

/** Texto y/o multimedia; el backend rechaza un comentario vacío del todo. */
export const addTareaCommentSdk = (
  id: string,
  text: string,
  photos: TareaEvidence[] = [],
  files: TareaEvidence[] = [],
) => runScript({ option: "add_comment", id, text, photos, files });
