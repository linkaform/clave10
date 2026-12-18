import { SearchFacet } from "@/components/common/FacetSearch";
import { runScriptSdk } from "./script-logs-sdk";

// Pantalla Operaciones > Tareas. Backend: lkf-sanic-apps, módulo Operaciones,
// tareas_sdk.py (form Tareas). Specs: specs/operaciones/001-base-comun-y-tareas.md,
// 002-modelo-y-ciclo-de-vida.md y 013-tipos-con-campos-propios.md (solicitudes).

export type TareaStatus =
  | "asignada"
  | "en_progreso"
  | "en_espera"
  | "completada"
  | "descartada";
/** Los tipos de toda cuenta. */
export type TareaBaseType = "tarea" | "correctiva" | "preventiva";
/**
 * Un tipo de tarea. Además de los base, cada cuenta habilita tipos de solicitud (investigacion, otro,
 * analisis_zona, analisis_carretero): por eso es abierto y lo que cada tipo ofrece sale de
 * `TareaOptions.types`.
 */
export type TareaType = string;
export type TareaPriority = "baja" | "media" | "alta" | "critica";
export type TareaWaitReason =
  | "capex"
  | "compras"
  | "refaccion"
  | "paro_planta"
  | "permiso_externo"
  | "otro";
export type TareaDiscardReason =
  | "riesgo_eliminado"
  | "duplicada"
  | "cambio_alcance"
  | "no_aplica";
export type TareaOriginType =
  | "manual"
  | "ticket"
  | "orden_servicio"
  | "accion_correctiva";

export interface TareaUserRef {
  user_id: number | null;
  name: string;
}

/** Evento que dejó un renglón del historial. */
export type TareaEventName =
  | "creada"
  | "iniciada"
  | "pausada"
  | "reanudada"
  | "completada"
  | "descartada"
  | "reasignada"
  | "editada"
  | "comentario";

/** Datos que lleva cada evento en `detail` (iniciada y comentario no llevan). */
export interface TareaEventDetails {
  creada: { tipo: TareaType; responsable: TareaUserRef };
  pausada: { motivo: TareaWaitReason; proxima_revision: string };
  reanudada: { segundos_pausada: number };
  /** `archivos` (los del informe) solo viene si se entregaron. */
  completada: { fotos: number; archivos?: number };
  descartada: { motivo: TareaDiscardReason };
  reasignada: { de: TareaUserRef; a: TareaUserRef; estatus: TareaStatus };
  editada: { campos: string[] };
}

/** Los datos propios de una solicitud (spec 013), por su llave de la API; todos son texto. */
export type TareaExtraKey =
  | "occurrence_state"
  | "claim"
  | "affected"
  | "origin_state"
  | "destination_state"
  | "trip_start"
  | "trip_end"
  | "trip_reason";
/** Solo trae las llaves del juego de campos del tipo, con "" las que no tiene; {} en los tipos base. */
export type TareaExtra = Partial<Record<TareaExtraKey, string>>;

export interface TareaRow {
  id: string;
  folio: string;
  title: string;
  type: TareaType;
  status: TareaStatus;
  priority: TareaPriority | "";
  responsible: TareaUserRef;
  created_by: TareaUserRef;
  location: string | null;
  area: string | null;
  specialty: string | null;
  /** Datos propios del tipo (solicitudes); {} en los tipos base. */
  extra: TareaExtra;
  /** "AAAA-MM-DD HH:MM:SS". */
  due_date: string | null;
  overdue: boolean;
  /** Próxima revisión (AAAA-MM-DD) de una tarea En espera; null en los demás estatus. */
  next_review: string | null;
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
  /** true = renglón del sistema (evento o cambio automático); false = comentario de usuario. */
  system: boolean;
  /** Evento que dejó el renglón; null en los comentarios de la 001, que se muestran por su texto. */
  event: TareaEventName | null;
  /** Datos del evento (ver TareaEventDetails); null si no lleva. */
  detail: Record<string, any> | null;
}

/** Qué puede hacer con la tarea quien la consulta; lo calcula el backend. */
export interface TareaCan {
  start: boolean;
  pause: boolean;
  resume: boolean;
  complete: boolean;
  discard: boolean;
  reassign: boolean;
  edit: boolean;
  /** Falso para quien solo ve la tarea (supervisor con permiso de solo lectura): sin cuadro de comentarios. */
  comment: boolean;
}

export interface TareaDetail extends TareaRow {
  description: string;
  root_cause: string;
  closed_at: string | null;
  /** Primera vez que pasó a En progreso. */
  taken_at: string | null;
  /** Desde cuándo está En espera; null si no lo está. */
  paused_since: string | null;
  /** Total de segundos que ha estado En espera. */
  paused_seconds: number;
  /** Motivo y próxima revisión de la última pausa (se conservan al reanudar). */
  wait_reason: TareaWaitReason | null;
  discard_reason: TareaDiscardReason | null;
  discard_justification: string;
  /** Fotos de la tarea (campo images). */
  photos: TareaEvidence[];
  closing_photos: TareaEvidence[];
  /** Informe con el que se cierra una solicitud (campo files). */
  closing_files: TareaEvidence[];
  /** Video, audio y documentos de la tarea (campo files). */
  evidences: TareaEvidence[];
  /** Todos los renglones del grupo Comentarios. */
  comments: TareaComment[];
  /** Los del sistema: los eventos y los cambios automáticos de la 001. */
  events: TareaComment[];
  origin_type: TareaOriginType;
  origin_id: string | null;
  can: TareaCan;
  /** Versión del registro: se devuelve tal cual en la siguiente escritura. */
  updated_at: string;
}

export interface TareaOption {
  value: string;
  label: string;
}

/** Un campo propio de un tipo de solicitud, como lo describe get_tarea_options. */
export interface TareaTypeField {
  key: TareaExtraKey;
  label: string;
  type: "select" | "text" | "date" | "radio";
  /** Si este tipo lo exige. */
  required: boolean;
  /** Las opciones de un radio. */
  options?: TareaOption[];
  /** De dónde salen las opciones de un select: "states" es `TareaOptions.states`. */
  source?: "states";
}

/** Un tipo con el que quien consulta puede dar de alta, según su llave de menú. */
export interface TareaTypeOption extends TareaOption {
  /** Es una solicitud: título derivado, permisos del solicitante y cierre con informe. */
  request: boolean;
  /** Sus campos propios, en orden; vacío en los tipos base. */
  fields: TareaTypeField[];
  /** Solo para un supervisor y en las solicitudes: lo que la cuenta pone por defecto en Configuración de Tareas. */
  defaults?: { priority: string; responsible: TareaUserRef };
  /** Lo mismo por ubicación, para las que tienen renglón propio en Tipos habilitados; gana sobre `defaults`. */
  defaults_by_location?: Record<string, { priority: string; responsible: TareaUserRef }>;
}

export interface TareaOptions {
  priorities: TareaOption[];
  statuses: TareaOption[];
  /** Tabla de transiciones del backend; para saber qué se puede hacer el panel usa `can`. */
  transitions: Record<string, string[]>;
  types: TareaTypeOption[];
  /** Los 32 estados, para los campos de estado de las solicitudes; vacío si no se ofrece ninguna. */
  states: TareaOption[];
  wait_reasons: TareaOption[];
  discard_reasons: TareaOption[];
  /** Empleados con la key de Tareas: los únicos que pueden ser responsables. */
  users: { user_id: number; name: string }[];
  /** Ubicaciones del usuario (Configuración de áreas y empleados). */
  locations: string[];
  /** Áreas que ofrece Tareas por ubicación: las marcadas con "Utilizar Area en: Tareas" o, si la ubicación no tiene marcadas, todas. */
  areas: Record<string, string[]>;
  specialties: TareaOption[];
  is_supervisor: boolean;
}

// Filtros del listado: facets del buscador/panel (useFacetSection), la fecha
// del panel (que el backend aplica sobre la Fecha compromiso) y las ubicaciones
// elegidas en el header.
export interface TareaFiltersState {
  facets: SearchFacet[];
  dateFrom: string;
  dateTo: string;
  filterDate: string;
  locations: string[];
  /** La pantalla Solicitudes: solo las tareas de los tipos de solicitud. */
  requestsOnly?: boolean;
}

export interface TareaFormValues {
  title: string;
  description: string;
  responsible: number;
  /** "AAAA-MM-DD HH:MM" (acepta la T del input datetime-local). Solo fecha = el final de ese día; vacío = sin fecha. */
  due_date: string;
  /** Obligatoria: baja | media | alta | critica. */
  priority: string;
  photos: TareaEvidence[];
  evidences: TareaEvidence[];
  type: TareaType;
  /** "¿Qué la causó?", opcional. */
  root_cause: string;
  /** Obligatoria: una de las ubicaciones del usuario (get_tarea_options). */
  location: string;
  /** Opcional: un área de la ubicación. */
  area: string;
  /** Opcional: una especialidad del catálogo. */
  specialty: string;
  /** Solo las solicitudes: los datos de su tipo. */
  extra?: TareaExtra;
}

/**
 * El alta de una solicitud: sin título (lo arma el sistema). Responsable, prioridad y los demás solo los
 * toma el backend de un supervisor; de cualquier otra persona rigen los de la cuenta.
 */
export type TareaRequestValues = Pick<
  TareaFormValues,
  "type" | "description" | "location" | "area" | "photos" | "evidences"
> &
  Partial<
    Pick<TareaFormValues, "responsible" | "priority" | "due_date" | "root_cause" | "specialty">
  > & { extra: TareaExtra };

/** Respuesta del alta. */
export interface TareaCreateResult {
  id: string;
  folio: string;
  updated_at: string;
}

/** Respuesta de editar y de cada acción: el estatus en que quedó la tarea y su versión nueva. */
export interface TareaWriteResult {
  id: string;
  status: TareaStatus;
  updated_at: string;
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
    locations: filters.locations,
    ...(filters.requestsOnly ? { requests_only: true } : {}),
  });

export const getTareaSdk = (id: string) =>
  runScript({ option: "get_tarea", id });

export const getTareaOptionsSdk = () =>
  runScript({ option: "get_tarea_options" });

export const createTareaSdk = (values: TareaFormValues | TareaRequestValues) =>
  runScript({ option: "create_tarea", ...values });

// Toda escritura sobre una tarea existente manda el `updated_at` que se leyó (el
// de get_tarea o el que regresó la escritura anterior): si la tarea cambió
// desde entonces, el backend la rechaza con 409 y no escribe. El orden es
// siempre (id, updatedAt, datos).

/** Solo viajan las llaves presentes: una llave ausente no se toca. El responsable no se cambia aquí: es reassignTareaSdk. */
export const updateTareaSdk = (
  id: string,
  updatedAt: string,
  values: Partial<TareaFormValues>,
) => runScript({ option: "update_tarea", id, updated_at: updatedAt, ...values });

/** Texto y/o multimedia; el backend rechaza un comentario vacío del todo. */
export const addTareaCommentSdk = (
  id: string,
  updatedAt: string,
  text: string,
  photos: TareaEvidence[] = [],
  files: TareaEvidence[] = [],
) =>
  runScript({
    option: "add_comment",
    id,
    updated_at: updatedAt,
    text,
    photos,
    files,
  });

// Acciones del ciclo de vida. El comentario es opcional y queda como un
// comentario de usuario aparte del evento.

export const startTareaSdk = (id: string, updatedAt: string, comment = "") =>
  runScript({ option: "start_tarea", id, updated_at: updatedAt, comment });

/** Exige motivo y próxima revisión (AAAA-MM-DD, hoy o después). */
export const pauseTareaSdk = (
  id: string,
  updatedAt: string,
  data: { wait_reason: TareaWaitReason; next_review: string; comment?: string },
) => runScript({ option: "pause_tarea", id, updated_at: updatedAt, ...data });

export const resumeTareaSdk = (id: string, updatedAt: string, comment = "") =>
  runScript({ option: "resume_tarea", id, updated_at: updatedAt, comment });

/** Las fotos de cierre y el comentario son opcionales; una solicitud se cierra con su informe (`closing_files`, al menos uno). */
export const completeTareaSdk = (
  id: string,
  updatedAt: string,
  data: {
    comment?: string;
    closing_photos?: TareaEvidence[];
    closing_files?: TareaEvidence[];
  } = {},
) =>
  runScript({ option: "complete_tarea", id, updated_at: updatedAt, ...data });

/** Solo el supervisor de la ubicación; exige motivo y justificación. */
export const discardTareaSdk = (
  id: string,
  updatedAt: string,
  data: { discard_reason: TareaDiscardReason; justification: string },
) => runScript({ option: "discard_tarea", id, updated_at: updatedAt, ...data });

/** El nuevo responsable debe tener la key de Tareas. Desde En progreso la tarea regresa a Asignada. */
export const reassignTareaSdk = (
  id: string,
  updatedAt: string,
  responsible: number,
  comment = "",
) =>
  runScript({
    option: "reassign_tarea",
    id,
    updated_at: updatedAt,
    responsible,
    comment,
  });
