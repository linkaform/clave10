// Fuente: specs/contratos/contratos-001-modelo-de-datos.md (clave10-sdk).
import type { Ambito, Archivo, EmpresaRef, Estatus, Id, Recurrencia, Ref } from "./comun";

/* ---------- Recursos de contrato (Servicio / Perfil / Equipo) ---------- */

export type TipoRecurso = "Servicio" | "Perfil" | "Equipo";
export type ClaseEquipo = "Equipo" | "Vehículo" | "Herramienta";

export interface RecursoContrato {
  id: Id;
  tipo: TipoRecurso;
  nombre: string;
  descripcion?: string;
  categoria?: string;
  clase?: ClaseEquipo;
  /** Con su ámbito para los chips por ámbito de la lista. */
  requerimientos: (Ref & { ambito?: Ambito })[];
  estatus: Estatus;
}

export type RecursoInput = Omit<RecursoContrato, "id" | "requerimientos"> & {
  requerimientos: Id[];
};

/* ---------- Requerimientos ---------- */

export type TipoRequerimiento = "Documento" | "Examen" | "Inspección";

export type Plataforma =
  | "Sin plataforma"
  | "SAT"
  | "IMSS"
  | "INFONAVIT"
  | "STPS"
  | "Registro Público de Comercio"
  | "INE"
  | "Otra";

export type Periodicidad =
  | "Única"
  | "Mensual"
  | "Bimestral"
  | "Trimestral"
  | "Cuatrimestral"
  | "Semestral"
  | "Anual"
  | "Cada 3 años"
  | "Cada 10 años";

export interface Requerimiento {
  id: Id;
  nombre: string;
  descripcion?: string;
  tipo: TipoRequerimiento;
  ambito: Ambito;
  plataforma: Plataforma;
  plataforma_url?: string;
  vigencia_modo: "vigencia" | "periodo";
  /** null = permanente */
  vigencia?: { n: number; unidad: "días" | "meses" | "años" } | null;
  periodicidad?: Periodicidad;
  meses_periodo?: number[];
  dia_limite?: number;
  recurrencia?: Recurrencia;
  tolerancia_dias?: number;
  aviso?: { n: number; unidad: string; repetir: boolean } | null;
  requiere_acuse: boolean;
  limitante: boolean;
  criterios: string[];
  /** Indicaciones del cliente para la IA. Solo llega a la empresa de la cuenta. */
  prompt_ia?: string;
  documento_ejemplo?: Archivo;
  examen?: {
    modalidad: "fisico" | "digital";
    intentos: number;
    calificacion_minima: number;
    preguntas_aleatorias: boolean;
    respuestas_aleatorias: boolean;
    vigencia_resultado?: { n: number; unidad: string };
  };
  inspeccion?: string;
  estatus: Estatus;
  /** ME-13: código de sistema del catálogo maestro (MAYÚSCULAS, máx. 24, único). */
  codigo?: string | null;
}

export type RequerimientoInput = Omit<Requerimiento, "id">;

/* ---------- Mapeo y homologación del contrato (ME-13) ---------- */

/** Nivel del requerimiento (el diseño dice Empleado; el modelo usa Persona). */
export type NivelMapeo = Ambito;

export interface RequerimientoCatalogo {
  id: Id;
  nombre: string;
  codigo: string | null;
  nivel: NivelMapeo | null;
  /** Ya no está activo en el catálogo (mapeo guardado antes de desactivarlo). */
  inactivo?: boolean;
}

export interface FilaMapeo {
  /** Texto tal como lo escribió el cliente. */
  origen: string;
  nivel: NivelMapeo;
  /** null = "Sin mapear". */
  requerimiento: RequerimientoCatalogo | null;
  /** % de coincidencia (Dice sobre bigramas). */
  similitud: number | null;
}

export interface MapeoContrato {
  contrato: { id: Id; folio: string };
  /** Requerimientos activos de la cuenta (catálogo maestro), agrupar por nivel. */
  catalogo: RequerimientoCatalogo[];
  filas: FilaMapeo[];
  /** Solo el cliente del contrato edita. */
  editable: boolean;
  /** "N de M homologados". */
  homologados: number;
  total: number;
  /** 40: sugiere / auto-mapea. */
  umbral_sugerir: number;
  /** 60: homologa al agregar. */
  umbral_homologar: number;
}

export interface FilaMapeoInput {
  origen: string;
  nivel?: NivelMapeo;
  requerimiento_id?: Id | null;
  similitud?: number | null;
}

export interface SugerenciaMapeo extends FilaMapeo {
  /** Hubo match ≥ 40 %. */
  sugerido: boolean;
  /** ≥ 60 %: al agregar entra ya homologada. */
  homologa: boolean;
}

export interface AltaCatalogoInput {
  /** Nombre canónico (precargar con el texto del cliente). */
  nombre: string;
  /** Se genera del nombre si viene vacío. */
  codigo?: string;
  nivel: NivelMapeo;
  /** Descripción o norma oficial. */
  descripcion?: string;
}

/** Pestaña Aplicación del detalle de un servicio, perfil o equipo (CF-02). */
export interface AplicacionRecurso {
  requerimientos: (Pick<Requerimiento, "id" | "nombre" | "descripcion" | "tipo" | "ambito" | "vigencia_modo" | "vigencia" | "periodicidad" | "limitante" | "estatus">)[];
  contratos: { id: Id; folio: string; objeto: string; contratista: string; cumplimiento_pct: number | null }[];
}

/** Pestaña Aplicación del detalle de un requerimiento (CF-01). */
export interface AplicacionRequerimiento {
  /** Servicios, perfiles o equipos que lo exigen. */
  exigencia: { id: Id; nombre: string; tipo: "Servicio" | "Perfil" | "Equipo" | "" }[];
  /** Relaciones (como cliente) que lo tienen asignado. */
  relaciones: { id: Id; folio: string; contratista: string }[];
  /** Contratos (como cliente) donde se solicita. */
  contratos: { id: Id; folio: string; contratista: string }[];
  /** Una fila por sujeto y periodo, con su estado de cumplimiento. */
  sujetos: {
    tipo: Ambito;
    sujeto: Ref;
    empresa: Ref;
    contrato: Id | null;
    periodo: string;
    estado: EstadoCumplimiento;
  }[];
}

/* ---------- Contratos ---------- */

export type EstatusContrato =
  | "Activo"
  | "Por vencer"
  | "En documentación"
  | "Vencido"
  | "Pausado"
  | "Cancelado"
  /** Sync entre cuentas: esperando que el contratista lo acepte. */
  | "Pendiente";

export type EstatusUbicacionContrato = "Activa" | "En apertura" | "Inactiva";

/** % por tramo; null = sin requerimientos que apliquen (el front muestra "Sin requerimientos"). */
export interface CumplimientoContrato {
  total: number | null;
  contrato: number | null;
  empleados: number | null;
  periodicos: number | null;
}

export interface Contrato {
  id: Id;
  folio: string;
  numero_contrato?: string;
  relacion: Id;
  /** Estatus de la relación cliente-contratista (filtro "Actividad"). Solo en list_contratos. */
  relacion_estatus?: "Activo" | "Inactivo";
  cliente: EmpresaRef;
  contratista: EmpresaRef;
  objeto: string;
  descripcion?: string;
  monto?: number;
  inicio: string;
  fin: string;
  responsable?: { id: number; nombre: string };
  contrato_firmado?: Archivo;
  permite_subcontratacion: boolean;
  servicios: Ref[];
  perfiles: { perfil: Ref; cantidad: number; requerimientos_excluidos: Id[] }[];
  equipos: {
    equipo: Ref;
    clase: ClaseEquipo;
    cantidad: number;
    requerimientos_excluidos: Id[];
  }[];
  /** Activos reales con los que el contratista cubre cada tipo de `equipos` (copia con foto). */
  activos?: {
    activo: Ref;
    /** El tipo de activo del contrato que cubre. */
    equipo: Ref;
    marca: string | null;
    modelo: string | null;
    serie: string | null;
    foto_url: string | null;
    fecha_alta: string;
  }[];
  ubicaciones: { ubicacion: Ref; estatus: EstatusUbicacionContrato }[];
  empleados: { empleado: Ref; perfil: Ref; ubicacion?: Ref; fecha_alta: string }[];
  recurrencia?: Recurrencia;
  estatus: EstatusContrato;
  motivo_estatus?: string;
  cumplimiento: CumplimientoContrato;
}

/** Lo que se captura al crear o editar; el back calcula folio, estatus y cumplimiento. */
export type ContratoInput = Omit<
  Contrato,
  "id" | "folio" | "cliente" | "contratista" | "estatus" | "motivo_estatus" | "cumplimiento" | "activos"
>;

/** Cambio manual de estatus: Pausado, Cancelado o reanudar (null). */
export interface CambioEstatusContrato {
  estatus_manual: "Pausado" | "Cancelado" | null;
  motivo: string;
}

export type EventoContratoTipo =
  | "Creación"
  | "Ubicaciones"
  | "Perfiles"
  | "Equipos"
  | "Servicios"
  | "Empleados"
  | "Monto"
  | "Vigencia"
  | "Estatus"
  | "Pausa"
  | "Reanudación"
  | "Cancelación"
  | "Modificatorio";

export interface EventoContrato {
  id: Id;
  contrato: Id;
  evento: EventoContratoTipo;
  detalle: string;
  antes?: Record<string, unknown>;
  despues?: Record<string, unknown>;
  documento?: Archivo;
  autor: string;
  fecha: string;
}

/* ---------- Incidencias y fallas del contrato (ME-11, solo lectura) ---------- */

export type TipoIncidenciaContrato = "Incidencia" | "Falla";
export type PrioridadIncidencia = "Alta" | "Media" | "Baja";
export type EstatusIncidencia = "Abierto" | "En proceso" | "Cerrado";

/** Una incidencia (folio I-) o falla (F-) reportada en el contrato. */
export interface IncidenciaContrato {
  id: Id;
  /** "I-0012" / "F-0004" */
  folio: string;
  tipo: TipoIncidenciaContrato;
  descripcion: string;
  ubicacion?: string;
  prioridad: PrioridadIncidencia;
  /** YYYY-MM-DD HH:mm:ss */
  fecha: string;
  reporto: string;
  estatus: EstatusIncidencia;
}

/* ---------- Documentos ---------- */

export type EstatusDocumento = "Por revisar" | "Aceptado" | "Rechazado" | "Vencido";
export type DecisionAprobacion = "Pendiente" | "Aprobado" | "Rechazado";

export interface DuenoDocumento {
  tipo: Ambito;
  empresa: Ref;
  empleado?: Ref;
  equipo?: Ref;
}

/** Documento tal como se guarda; la salida del back es `Documento`. */
export interface DocumentoBase {
  id: Id;
  folio: string;
  nombre: string;
  categoria?: string;
  requerimiento: Ref | null;
  dueno: DuenoDocumento;
  periodo?: { clave: string; inicio: string; fin: string };
  en_ceros: boolean;
  vigencia_inicio?: string;
  vigencia_fin?: string | null;
  archivo: Archivo;
  estatus: EstatusDocumento;
  compartido_con: Ref[];
  contratos: Ref[];
  origen: "Carga" | "Carga masiva" | "Sesión";
  lectura_ia?: Record<string, unknown>;
  versiones: {
    numero: number;
    archivo: Archivo;
    estatus: EstatusDocumento;
    subido_por: string;
    fecha: string;
    motivo_rechazo?: string;
  }[];
  comentarios: { autor: string; fecha: string; texto: string }[];
  aprobaciones: {
    cliente: Ref;
    decision: DecisionAprobacion;
    revisor?: string;
    fecha?: string;
    motivo?: string;
    /** Versión que ese cliente ya había aprobado: sigue contando mientras no apruebe la nueva. */
    previa?: { version: number; vigencia_fin: string | null };
  }[];
}

export interface Documento extends DocumentoBase {
  /** MX-02: "N de M aprobaron" (M = clientes de compartido_con). */
  resumen_aprobacion: ResumenAprobacion;
  /** Decisión de la empresa activa si es uno de los clientes; ausente si es el dueño. */
  mi_decision?: DecisionAprobacion;
  /** Aprobación de la empresa activa con revisor y motivo ("IA (N %)" si la decidió la IA). */
  mi_aprobacion?: { decision: DecisionAprobacion; revisor?: string; fecha?: string; motivo?: string };
}

export interface ResumenAprobacion {
  aprobados: number;
  rechazados: number;
  pendientes: number;
  total: number;
}

export interface DocumentoInput {
  nombre: string;
  categoria?: string;
  requerimiento_id?: Id | null;
  dueno: { tipo: Ambito; empresa_id: Id; empleado_id?: Id; equipo_id?: Id; equipo_nombre?: string };
  periodo?: { clave: string; inicio: string; fin: string };
  en_ceros?: boolean;
  vigencia_inicio?: string;
  vigencia_fin?: string | null;
  archivo: Archivo;
  compartido_con?: Id[];
  contratos?: Id[];
  /** Si viene, se agrega como versión nueva de ese documento (Reemplazar). */
  reemplaza_id?: Id;
  /** "Carga masiva" cuando viene del alta en lote; default "Carga". */
  origen?: "Carga" | "Carga masiva";
  /** Resultado de analizar_documento (F0-11) para guardarlo con el documento. */
  lectura_ia?: Record<string, unknown>;
}

export interface RevisionDocumento {
  decision: "Aprobado" | "Rechazado";
  /** Obligatorio al rechazar. */
  motivo?: string;
}

/* ---------- Cumplimiento ---------- */

export type EstadoCumplimiento =
  | "Por transcurrir"
  | "En plazo"
  | "Por subir"
  | "Por revisar"
  | "Cumplido"
  | "Rechazado"
  | "Vencido"
  | "En ceros"
  | "No aplica";

export interface CumplimientoFila {
  id: Id;
  relacion: Id;
  contrato: Id | null;
  requerimiento: Ref;
  limitante: boolean;
  sujeto: { tipo: Ambito; empresa: Ref; empleado?: Ref; equipo?: Ref };
  periodo: { clave: string; inicio: string; fin: string; vence: string };
  documento: Id | null;
  estado: EstadoCumplimiento;
  motivo_manual?: string;
}

export interface CumplimientoFiltros {
  relacion_id?: Id;
  contrato_id?: Id;
  sujeto_tipo?: Ambito;
  empleado_id?: Id;
  anio?: number;
}

/* ---------- Cumplimiento documental de Mi Empresa (ME-07) ---------- */

/** Estado de una celda: documento de la empresa para ese periodo (regla de MX-02). */
export type EstadoDocumental =
  | "Aceptado"
  | "En ceros"
  | "Por revisar"
  | "Rechazado"
  | "Vencido"
  | "Por subir"
  | "No entregado"
  | "No aplica";

export type PestanaPeriodica =
  | "Mensuales"
  | "Bimestrales"
  | "Trimestrales"
  | "Cuatrimestrales"
  | "Semestrales"
  | "Anuales";

export type ObligacionDocumental = Pick<
  Requerimiento,
  | "id"
  | "nombre"
  | "descripcion"
  | "tipo"
  | "plataforma"
  | "plataforma_url"
  | "periodicidad"
  | "vigencia"
  | "requiere_acuse"
  | "limitante"
>;

export interface AcuseRef {
  id: Id;
  folio: string;
  archivo: Archivo;
  en_ceros: boolean;
  vigencia_inicio: string | null;
  vigencia_fin: string | null;
}

export interface CeldaDocumental {
  clave: string;
  vence: string;
  /** null = periodo futuro (celda vacía). */
  estado: EstadoDocumental | null;
  documento: AcuseRef | null;
}

export interface PestanaPeriodo {
  pestana: PestanaPeriodica;
  columnas: { clave: string; inicio: string; fin: string }[];
  filas: { requerimiento: ObligacionDocumental; celdas: CeldaDocumental[]; cumplimiento_pct: number | null }[];
  /** % por columna; null = nada que cuente todavía. */
  pie: (number | null)[];
  cumplimiento_pct: number | null;
  pendientes: number;
}

export interface PestanaVigencia {
  pestana: "Por vigencia" | "Sin vencimiento";
  filas: { requerimiento: ObligacionDocumental; estado: EstadoDocumental; documento: Documento | null }[];
  cumplimiento_pct: number | null;
  pendientes: number;
}

export interface CumplimientoDocumental {
  anio: number;
  hoy: string;
  /** Solo las pestañas que tienen obligaciones, en orden. */
  pestanas: (PestanaPeriodo | PestanaVigencia)[];
}

export interface PeriodoCumplimiento {
  /** Con `descripcion` = nota de la obligación. */
  requerimiento: Requerimiento;
  periodo: { clave: string; inicio: string; fin: string; vence: string };
  estado: EstadoDocumental | null;
  documento: Documento | null;
}

export interface AcuseInput {
  requerimiento_id: Id;
  /** Clave del periodo (2026-05, 2026-C2…); sin ella = documento único. */
  periodo_clave?: string;
  /** Emisión o presentación (YYYY-MM-DD), obligatoria. */
  fecha: string;
  archivo: Archivo;
  /** Solo cuatrimestrales. */
  en_ceros?: boolean;
  lectura_ia?: Record<string, unknown>;
  compartido_con?: Id[];
}

export interface CumplimientoGenerado {
  archivo: Archivo;
  en_ceros: boolean;
  contratos: number;
  trabajadores: number;
  plataforma: Plataforma;
  plataforma_url?: string;
}

export interface ResumenCumplimiento {
  anio: number;
  empresa_pct: number | null;
  empleados_pct: number | null;
  acuses_pct: number | null;
  /** Aceptadas entre aplicables de los tres tramos juntos. */
  total_pct?: number | null;
  /** De la empresa: subidos, esperando la decisión del cliente. */
  por_revisar?: number;
  /** De sus empleados: requerimientos que aplican y no están aceptados. */
  empleados_pendientes?: number;
  pendientes: {
    requerimiento: Ref;
    requiere_acuse: boolean;
    periodo: string | null;
    vence: string | null;
    estado: EstadoDocumental;
  }[];
  total_pendientes: number;
}

/* ---------- Sesiones ---------- */

/** Tipos del diseño (decisión 2026-11-24). */
export type TipoSesion = "Curso" | "Capacitación" | "Plática" | "Inducción";
export type EstatusSesion = "Programada" | "En curso" | "Finalizada" | "Cancelada";

export interface Participante {
  empleado: Ref;
  /** fecha (YYYY-MM-DD) -> asistencia */
  asistencia: Record<string, "Asistió" | "Faltó">;
  /** La menor de sus calificaciones. */
  calificacion?: number;
  /** Una por examen de la sesión: examen_id -> 0–100. */
  calificaciones?: Record<Id, number>;
  /** Lo calcula el back: todos los exámenes ≥ su mínima (80 por defecto), o asistencia completa sin examen. */
  resultado?: "Aprobado" | "No aprobado";
}

/** Pestaña Participantes (get_participantes y respuesta de inscribir/quitar/asistencia/calificar). */
export interface ParticipantesSesion {
  sesion: Pick<Sesion, "id" | "nombre" | "estatus" | "cupo" | "inscritos" | "examenes" | "otorgados">;
  /** Días transcurridos de la sesión (YYYY-MM-DD). */
  dias: string[];
  /** examen_id -> calificación mínima. */
  examenes_minimas: Record<Id, number>;
  kpi: { inscritos: number; cupo?: number | null; asistieron: number; asistencia_pct: number | null };
  participantes: (Participante & {
    puesto?: string;
    centro_trabajo?: string;
    asistencia_resumen: { asistio: number; dias: number; pct: number | null };
  })[];
  /** Documentos creados al aprobar en esta operación. */
  documentos_otorgados?: { id: Id; requerimiento: string; empleado: string }[];
}

export interface Sesion {
  id: Id;
  nombre: string;
  descripcion?: string;
  tipo: TipoSesion;
  instructor?: string;
  fecha_inicio: string;
  fecha_fin: string;
  hora_inicio?: string;
  hora_fin?: string;
  recurrencia?: Recurrencia & { repetir_hasta?: string };
  lugar?: string;
  enlace?: string;
  modalidad: "Presencial" | "Virtual" | "Híbrida";
  areas: Ref[];
  cupo?: number;
  /** Requerimientos tipo Examen, ámbito Persona (al terminar). */
  examenes: Ref[];
  /** Requerimientos tipo Documento, ámbito Persona, que cumple quien acredite. */
  otorgados: Ref[];
  temario: {
    tema: string;
    leccion: string;
    minutos?: number;
    material_tipo: "Video" | "Lectura" | "Presentación" | "Cuestionario" | "Clase en vivo";
    material_origen: "Archivo" | "Enlace";
    material?: Archivo | string;
  }[];
  /** Materiales de apoyo (Capacitación, Plática, Inducción). */
  recursos: {
    nombre: string;
    material_tipo: "Video" | "Lectura" | "Presentación" | "Cuestionario" | "Clase en vivo";
    material_origen: "Archivo" | "Enlace";
    material?: Archivo | string;
  }[];
  participantes: Participante[];
  /** Participantes inscritos (barra inscritos/cupo). */
  inscritos?: number;
  motivo_cancelacion?: string;
  estatus: EstatusSesion;
}

/**
 * Alta o edición completa. Exámenes y otorgados aceptan ids o Ref. Curso
 * exige temario; lugar y/o enlace obligatorio. Participantes van por CF-04.
 */
export type SesionInput = Omit<
  Sesion,
  "id" | "modalidad" | "estatus" | "participantes" | "inscritos" | "motivo_cancelacion" | "examenes" | "otorgados"
> & { examenes: (Id | Ref)[]; otorgados: (Id | Ref)[] };
