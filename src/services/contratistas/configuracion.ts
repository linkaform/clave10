// Configuración del cliente: recursos (servicio/perfil/equipo), requerimientos
// y sesiones (CF-01 a CF-04).
import type {
  Id,
  ListParams,
  Pagina,
  ParticipantesSesion,
  RecursoContrato,
  RecursoInput,
  AplicacionRecurso,
  AplicacionRequerimiento,
  ClaseEquipo,
  Requerimiento,
  RequerimientoInput,
  Sesion,
  SesionInput,
  TipoRecurso,
  TipoRequerimiento,
  Ambito,
  EstatusSesion,
  TipoSesion,
  Estatus,
} from "@/types/contratistas";
import type { AnalisisIA } from "@/types/contratistas/uploader";
import { CONTRATISTAS_SCRIPTS, callContratistas } from "./client";

const CONF = CONTRATISTAS_SCRIPTS.configuracion;

/* ---------- Recursos ---------- */

export interface RecursosFiltros extends ListParams {
  categoria?: string;
  clase?: ClaseEquipo;
  estatus?: Estatus;
}

export const listRecursos = (tipo: TipoRecurso, filtros: RecursosFiltros = {}) =>
  callContratistas<Pagina<RecursoContrato>>("list_recursos", { tipo, ...filtros }, CONF);

export const getRecurso = (recurso_id: Id) =>
  callContratistas<RecursoContrato>("get_recurso", { recurso_id }, CONF);

/** Alta (sin id) o edición completa. Borrar = guardar con estatus Inactivo. */
export const saveRecurso = (recurso: RecursoInput, recurso_id?: Id) =>
  callContratistas<RecursoContrato>("save_recurso", { recurso, recurso_id }, CONF);

/** Pestaña Aplicación del detalle: requerimientos ligados y contratos donde se usa. */
export const getAplicacionRecurso = (recurso_id: Id) =>
  callContratistas<AplicacionRecurso>("get_aplicacion_recurso", { recurso_id }, CONF);

/* ---------- Requerimientos ---------- */

export interface RequerimientosFiltros extends ListParams {
  tipo?: TipoRequerimiento;
  ambito?: Ambito;
  estatus?: Estatus;
}

export const listRequerimientos = (filtros: RequerimientosFiltros = {}) =>
  callContratistas<Pagina<Requerimiento>>("list_requerimientos", { ...filtros }, CONF);

export const getRequerimiento = (requerimiento_id: Id) =>
  callContratistas<Requerimiento>("get_requerimiento", { requerimiento_id }, CONF);

export const saveRequerimiento = (requerimiento: RequerimientoInput, requerimiento_id?: Id) =>
  callContratistas<Requerimiento>("save_requerimiento", { requerimiento, requerimiento_id }, CONF);

/** Pestaña Aplicación del detalle: dónde se exige y a quién. */
export const getAplicacionRequerimiento = (requerimiento_id: Id) =>
  callContratistas<AplicacionRequerimiento>("get_aplicacion_requerimiento", { requerimiento_id }, CONF);

/* ---------- Sesiones ---------- */

export interface SesionesFiltros extends ListParams {
  tipo?: TipoSesion | TipoSesion[];
  modalidad?: Sesion["modalidad"] | Sesion["modalidad"][];
  estatus?: EstatusSesion | EstatusSesion[];
  /** Rango para el calendario (YYYY-MM-DD). */
  desde?: string;
  hasta?: string;
  /** Solo las sesiones donde ese empleado está inscrito. */
  empleado_id?: Id;
}

/** Orden: en curso, programadas, resto. `conteo` = contadores de los chips de filtros. */
export const listSesiones = (filtros: SesionesFiltros = {}) =>
  callContratistas<
    Pagina<Sesion> & { conteo: { tipo: Record<string, number>; modalidad: Record<string, number>; estatus: Record<string, number> } }
  >("list_sesiones", { ...filtros }, CONF);

export const getSesion = (sesion_id: Id) =>
  callContratistas<Sesion>("get_sesion", { sesion_id }, CONF);

export const saveSesion = (sesion: SesionInput, sesion_id?: Id) =>
  callContratistas<Sesion>("save_sesion", { sesion, sesion_id }, CONF);

/** Solo Programada; motivo obligatorio. "Eliminar" en la UI también usa esta ruta. */
export const cancelSesion = (sesion_id: Id, motivo: string) =>
  callContratistas<Sesion>("cancel_sesion", { sesion_id, motivo }, CONF);

/* ---------- Participantes (CF-04) ---------- */

export const getParticipantes = (sesion_id: Id) =>
  callContratistas<ParticipantesSesion>("get_participantes", { sesion_id }, CONF);

/** Programada o En curso; respeta el cupo. */
export const inscribirParticipantes = (sesion_id: Id, empleado_ids: Id[]) =>
  callContratistas<ParticipantesSesion>("inscribir_participantes", { sesion_id, empleado_ids }, CONF);

/** Solo en sesión Programada. */
export const quitarParticipante = (sesion_id: Id, empleado_id: Id) =>
  callContratistas<ParticipantesSesion>("quitar_participante", { sesion_id, empleado_id }, CONF);

/** Días ya transcurridos; estado null borra la marca. */
export const registrarAsistencia = (
  sesion_id: Id,
  asistencias: { empleado_id: Id; fecha: string; estado: "Asistió" | "Faltó" | null }[],
) => callContratistas<ParticipantesSesion>("registrar_asistencia", { sesion_id, asistencias }, CONF);

/** Solo a quien asistió; null borra la calificación de ese examen. */
export const calificarParticipante = (sesion_id: Id, empleado_id: Id, calificaciones: Record<Id, number | null>) =>
  callContratistas<ParticipantesSesion>("calificar_participante", { sesion_id, empleado_id, calificaciones }, CONF);


/**
 * 2612-1867: umbral (70-95 %) con que la IA aprueba sola los documentos de
 * contratistas. null = apagado. Vive en la empresa propia de la cuenta.
 */
export interface UmbralIa {
  umbral: number | null;
}

/** Guarda solo los criterios y el prompt de un requerimiento de tipo Documento. */
export const saveRevisionIa = (requerimiento_id: Id, criterios: string[], prompt_ia: string) =>
  callContratistas<Requerimiento>("save_revision_ia", { requerimiento_id, criterios, prompt_ia }, CONF);

export interface PruebaRevisionIa {
  analisis: AnalisisIA;
  decision: "Aprobado" | "Rechazado" | "Pendiente";
  motivo: string;
  umbral: number;
  /** false = la aprobación automática está apagada; se probó con el umbral por defecto. */
  umbral_guardado: boolean;
}

/** Prueba la configuración sin guardarla. Sin requerimiento_id van nombre y ámbito (alta). No crea registros. */
export const probarRevisionIa = (p: {
  archivo: { name: string; file_url: string };
  criterios: string[];
  prompt_ia: string;
  requerimiento_id?: Id;
  nombre: string;
  ambito: Ambito | null;
}) => callContratistas<PruebaRevisionIa>("probar_revision_ia", { ...p }, CONF);

/** Horas que la caseta acepta el QR de un empleado de contratista; null = sin límite. */
export interface VigenciaQr {
  horas: number | null;
}

export const getVigenciaQr = () => callContratistas<VigenciaQr>("get_vigencia_qr", {}, CONF);

export const setVigenciaQr = (horas: number | null) =>
  callContratistas<VigenciaQr>("set_vigencia_qr", { horas: horas ?? "" }, CONF);

export const getUmbralIa = () => callContratistas<UmbralIa>("get_umbral_ia", {}, CONF);

/** Documentos decididos en un mes (AAAA-MM); cada versión cuenta una vez. */
export interface ContadorIa {
  mes: string;
  con_ia: number;
  sin_ia: number;
  total: number;
}

/** Últimos 12 meses, del más reciente al más viejo. */
export const getContadoresIa = () => callContratistas<{ meses: ContadorIa[] }>("get_contadores_ia", {}, CONF);

export const setUmbralIa = (umbral: number | null) =>
  callContratistas<UmbralIa>("set_umbral_ia", { umbral: umbral ?? "" }, CONF);
