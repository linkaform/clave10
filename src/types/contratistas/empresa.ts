// Fuente: specs/empresa/empresa-001-modelo-de-datos.md (clave10-sdk).
import type { Archivo, EmpresaRef, Estatus, Id, Ref } from "./comun";

export interface Domicilio {
  cp: string;
  tipo_vialidad?: string;
  vialidad: string;
  num_exterior?: string;
  num_interior?: string;
  colonia?: string;
  localidad?: string;
  municipio: string;
  estado: string;
  entre_calle?: string;
  y_calle?: string;
}

export type RolContacto = "Representante legal" | "Apoderado legal" | "Contacto";

export interface Contacto {
  /** Posición en la lista: se usa para editar y borrar (no hay id). */
  indice?: number;
  nombre: string;
  rol: RolContacto;
  telefono?: string;
  email?: string;
}

export type EstatusRepse = "Vigente" | "Por vencer" | "Vencido" | "Sin REPSE";

export interface Repse {
  /** Aviso de registro. */
  folio: string;
  /** Folio de ingreso de la solicitud ante la STPS; vacío si no se capturó. */
  folio_ingreso?: string;
  inicio: string;
  fin: string;
  aviso?: Archivo;
  /** Calculado: Por vencer = 60 días o menos. */
  estatus: EstatusRepse;
  /** Negativo = vencido. */
  dias_restantes?: number;
  /** Barra "Transcurrido N%" (solo con inicio). */
  transcurrido_pct?: number;
}

export interface Empresa {
  id: Id;
  folio: string;
  razon_social: string;
  nombre_comercial?: string;
  rfc: string;
  tipo_persona: "moral" | "fisica";
  curp?: string;
  regimen_fiscal?: string;
  actividad_preponderante?: string;
  objeto_social?: string;
  estatus_sat?: Estatus;
  domicilio_fiscal?: Domicilio;
  repse?: Repse;
  actividades_stps: { clave: string; descripcion: string }[];
  acta?: {
    num_escritura: string;
    fecha_protocolizacion: string;
    notario: string;
    num_notaria: string;
    entidad: string;
    archivo?: Archivo;
  };
  registros_patronales: {
    nrp: string;
    descripcion?: string;
    trabajadores_registrados?: number;
  }[];
  /** Suma de los registros patronales; null = "---" (no cargado). */
  trabajadores_registrados?: number | null;
  contactos: Contacto[];
  logo?: Archivo;
  es_propia: boolean;
  estatus: Estatus;
}

/**
 * Lo editable en Mi Empresa · Generales (ME-01): solo estas 4 llaves; el back
 * ignora cualquier otra. El RFC se guarda en mayúsculas.
 */
export type EmpresaInput = Partial<Pick<Empresa, "razon_social" | "rfc" | "objeto_social" | "domicilio_fiscal">>;

/** Alta o edición de un contacto. Nombre ≥ 3, teléfono ≥ 10 dígitos, correo válido; rol por defecto "Contacto". */
export type ContactoInput = Omit<Contacto, "indice" | "rol"> & { rol?: RolContacto };

export interface EmpleadoContratista {
  id: Id;
  folio: string;
  nombre: string;
  foto?: Archivo;
  curp: string;
  rfc?: string;
  nss?: string;
  /** null = empresa propia */
  empresa: { id: Id; razon_social: string } | null;
  puesto?: string;
  registro_patronal?: string;
  salario_base_cotizacion?: number;
  alta_imss?: string;
  perfiles: Ref[];
  disponible_para_contratos: boolean;
  vetado?: { fecha: string; motivo: string; por: string };
  estatus: Estatus;
  usuario_id?: number;
  /** Usuario de la app ligado (sin cuenta = no viene). */
  usuario?: { id: number; username: string; email: string };
  /** Ubicación de la empresa (ME-02). */
  centro_trabajo?: Ref | null;
  /** Contratos no cancelados donde está ligado; vacío = "Libre". */
  contratos?: { id: Id; folio: string; objeto: string }[];
  /** Filas del motor (ME-15) del empleado; null = sin requerimientos. */
  cumplimiento_pct?: number | null;
  /** false = empleado de otra empresa (solo lectura). Solo en get_empleado. */
  editable?: boolean;
  /* ---- Solo en get_empleado (detalle, ME-04) ---- */
  fecha_nacimiento?: string;
  genero?: Genero;
  estado_civil?: EstadoCivil;
  /** Correo y teléfono de la cuenta (solo lectura). */
  cuenta?: { email: string; telefono: string };
  /** Catálogo de la forma: solo lectura. */
  domicilio?: { nombre_direccion?: string; direccion?: string; colonia?: string; estado?: string; pais?: string };
  contratacion?: {
    /** compañía y jefe directo son catálogos: solo lectura. */
    compania?: string;
    jefe_directo?: string;
    tipo_contrato?: TipoContratoEmpleado;
    numero_empleado?: number;
    fecha_ingreso?: string;
    /** Calculada: "2 años 8 meses". */
    antiguedad?: string;
    dias_vacaciones?: number;
  };
  preferencias?: PreferenciasEmpleado;
  /** false si está desactivado o vetado. */
  qr_activo?: boolean;
  /** R-07: fin de la suspensión vigente (sanción sin días de acceso); solo informativo. */
  suspendido_hasta?: string | null;
  /** Marca "IA": documento del que salió el dato (coincide con lo que leyó la IA). Solo en get_empleado. */
  ia?: Partial<Record<"nombre" | "curp" | "rfc" | "nss", string>>;
}

export type Genero = "Femenino" | "Masculino";
export type EstadoCivil = "Soltero(a)" | "Casado(a)" | "Viudo(a)" | "Unión libre";
export type TipoContratoEmpleado = "Permanente" | "Eventual" | "Planta" | "Becario";

/** Interruptores de Configuraciones. Solo "disponible" tiene efecto por ahora. */
export interface PreferenciasEmpleado {
  disponible_para_contratos: boolean;
  notificaciones_correo: boolean;
  /** Requiere cuenta. */
  acceso_app: boolean;
  checkin_foto: boolean;
}

export type EstatusDocumentoEmpleado = "Rechazado" | "Vencido" | "Por subir" | "Por revisar" | "Aceptado";

export interface OrigenDocumentoEmpleado {
  tipo: "Perfil" | "Contrato" | "Expediente base" | "Carga";
  nombre: string;
  /** id del contrato cuando tipo = Contrato. */
  id?: Id;
}

/** Renglón de la pestaña Documentos (list_documentos_empleado). */
export interface DocumentoEmpleadoRenglon {
  /** null = documento subido sin requerimiento. */
  requerimiento: Ref | null;
  origen: OrigenDocumentoEmpleado;
  /** "También lo requiere:" */
  tambien_lo_requiere: OrigenDocumentoEmpleado[];
  recurrencia: string | null;
  limitante: boolean;
  estatus: EstatusDocumentoEmpleado;
  periodo?: { clave: string; inicio: string; fin: string; vence: string };
  /** Documento más reciente (ME-06-B); null = Por subir. */
  documento: {
    id: Id;
    folio: string;
    nombre: string;
    archivo: Archivo;
    vigencia_inicio?: string | null;
    vigencia_fin?: string | null;
    versiones: { numero: number; archivo: Archivo; estatus: string; subido_por: string; fecha: string; motivo_rechazo?: string }[];
    /** Motivo de rechazo o último comentario. */
    comentario?: string | null;
  } | null;
}

/** Pestaña Centros (get_centros_empleado): todos los centros de la cuenta con lo asignado. */
export interface CentroEmpleado {
  /** _id de la ubicación ("" si ya no existe en el catálogo). */
  id: Id;
  nombre: string;
  ciudad: string;
  areas: { nombre: string; tipo: string }[];
  asignado: boolean;
  /** Va primero; es el centro_trabajo del empleado. */
  predeterminado: boolean;
  permiso: "Lectura" | "Escritura";
  areas_asignadas: string[];
}

/** update_centros_empleado: mínimo uno y uno predeterminado. Sin áreas (o todas) = todas sus áreas. */
export interface CentroEmpleadoInput {
  nombre: string;
  predeterminado: boolean;
  permiso: "Lectura" | "Escritura";
  areas: string[];
}

/** Sub-pestaña Nómina (list_nomina_empleado): XML CFDI cuyo receptor es el empleado. */
export interface NominaEmpleado {
  documento_id: Id;
  archivo: Archivo;
  periodo: { inicio?: string | null; fin?: string | null };
  fecha_pago: string;
  folio_fiscal: string;
  neto: number | null;
}

interface AvisoEmpleado {
  id: Id;
  nombre: string;
  pendientes: number;
  correo_enviado: boolean;
  portal: boolean;
}

/** Aviso al empleado de lo que le falta (MX-04). */
export interface ResultadoAvisoEmpleados {
  enviados: AvisoEmpleado[];
  /** Sin pendientes. */
  omitidos: { id: Id; nombre: string }[];
  /** Tiene pendientes pero no tiene correo ni usuario, o falló el envío. */
  sin_aviso: AvisoEmpleado[];
}

export interface QrEmpleado {
  /** Lo que codifica el QR: "EMP:" + id del empleado, cuándo se generó y la firma (2612-1868). */
  contenido: string;
  /** ISO. No viene si el back es anterior al QR temporal. */
  generado?: string;
  activo: boolean;
  motivo_inactivo?: "Empleado vetado" | "Empleado desactivado";
  nombre: string;
  folio: string;
  /** data:image/png;base64,… */
  imagen: string;
}

/** Requerimiento limitante que el empleado no cumple hoy (calculado al momento). */
export interface LimitantePendiente {
  requerimiento: string;
  estado: "Por subir" | "Sin documento" | "Por revisar" | "Rechazado" | "Vencido";
  /** Solo en Vencido. */
  vigencia_fin?: string;
}

/**
 * Caseta: lo que regresa `buscar_qr_caseta` cuando el QR es de un empleado.
 * `es_empleado: false` = no es un empleado, se busca como pase de visitante.
 */
export type QrCaseta =
  | { es_empleado: false }
  | {
      es_empleado: true;
      tipo_movimiento: "Entrada" | "Salida";
      /** false = empleado propio: su entrada es el check-in de personal. */
      es_contratista: boolean;
      permitido: boolean;
      /** Solo faltan documentos: el guardia puede autorizar con motivo (2612-1864). */
      autorizable: boolean;
      motivos: string[];
      /** Veto, suspensión, desactivado o sin contrato: no se pueden autorizar. */
      motivos_bloqueantes?: string[];
      motivos_documentos?: string[];
      empleado: {
        id: Id;
        nombre: string;
        folio: string;
        foto?: Archivo | null;
        curp?: string;
        empresa: { id: Id; razon_social: string } | null;
      };
      contratos: {
        id: Id;
        folio: string;
        pendientes: LimitantePendiente[];
        /** 2612-1869: vigencia y equipos autorizados del contrato. */
        fin?: string | null;
        equipos?: {
          id: Id;
          nombre: string;
          clase: string;
          cantidad: number;
          /** Activos reales ligados. Lo que les falte es informativo: no detiene a la persona. */
          activos?: {
            id: Id; nombre: string; marca: string | null; modelo: string | null; serie: string | null;
            foto_url: string | null; pendientes: string[];
          }[];
        }[];
      }[];
      /** 2612-1869: últimas entradas y salidas del QR (bitácora). */
      ultimos_accesos?: {
        folio: string;
        entrada: string | null;
        salida: string | null;
        duracion: string | null;
        estatus: string;
      }[];
      /** 2612-1869: documentos del empleado en esta cuenta. */
      documentos?: { id: Id; nombre: string; estatus: string; vigencia_fin: string | null }[];
    };

/**
 * Cuenta del empleado: sin cuenta (no inicia sesión), ligar un usuario
 * existente o crear uno (se manda la liga de activación al correo).
 */
export type CuentaEmpleadoInput =
  | { modo: "sin_cuenta" }
  | { modo: "ligar"; usuario_id: number }
  | { modo: "crear"; username: string; email: string; telefono: string };

/**
 * Alta y edición. En update_empleado solo se mandan las llaves que cambian;
 * `cuenta` ausente = no tocar la cuenta. Puesto no se escribe (es catálogo).
 */
export interface EmpleadoInput {
  nombre: string;
  curp: string;
  rfc?: string;
  nss?: string;
  foto?: Archivo | null;
  registro_patronal?: string;
  salario_base_cotizacion?: number;
  alta_imss?: string;
  /** ids de Recursos de contrato tipo Perfil (también acepta Ref). */
  perfiles?: (Id | Ref)[];
  disponible_para_contratos?: boolean;
  estatus?: Estatus;
  centro_trabajo?: Ref | null;
  cuenta?: CuentaEmpleadoInput;
  /* Generales (ME-04) */
  fecha_nacimiento?: string;
  genero?: Genero;
  estado_civil?: EstadoCivil;
  tipo_contrato?: TipoContratoEmpleado;
  fecha_ingreso?: string;
}

/** Paso 1 del alta manual (analizar_documentos_empleado). No guarda nada. */
export interface AnalisisDocumentosEmpleado {
  documentos: {
    archivo: Archivo;
    estado: "ok" | "ilegible" | "error";
    error?: string;
    tipo?: "INE" | "CURP" | "Comprobante de domicilio" | "Constancia de situación fiscal" | "CV" | "Otro";
    confianza?: number;
    datos?: { nombre?: string; curp?: string; rfc?: string; nss?: string };
  }[];
  /** Lo que se prellena en el paso 2 (marca "IA"). */
  sugerido: { nombre?: string; curp?: string; rfc?: string; nss?: string };
  inconsistencias: (
    | { campo: string; valores: { valor: string; documento: string }[] }
    | { campo: string; mensaje: string }
  )[];
  alertas: string[];
}

/** validar_carga_empleados. Las CURP repetidas se omiten; con errores no se carga. */
export interface ValidacionCargaEmpleados {
  valido: boolean;
  total: number;
  por_cargar: number;
  omitidos: { fila: number; curp: string; motivo: string }[];
  errores: { fila: number; mensaje: string }[];
  muestra: { nombre: string; curp: string; rfc: string; nss: string }[];
}

export interface ResultadoCargaEmpleados {
  creados: { fila: number; id: Id; folio: string; nombre: string }[];
  omitidos: { fila: number; curp: string; motivo: string }[];
  fallidos: { fila: number; curp: string; error: string }[];
}

/* ---- Contratos del empleado (ME-05) ---- */

/** Renglón de la pestaña Contratos (list_contratos_empleado). Activo = contrato vigente. */
export interface ContratoEmpleado {
  id: Id;
  folio: string;
  objeto: string;
  cliente: EmpresaRef;
  contratista: EmpresaRef;
  servicios: Ref[];
  /** Perfiles que cubre en este contrato. */
  perfiles: Ref[];
  fecha_alta: string;
  vigencia: { inicio: string; fin: string };
  estatus_contrato: string;
  estatus: Estatus;
  /** "N de M pendientes" (filas del motor del empleado en el contrato). */
  requerimientos: { pendientes: number; total: number };
}

/** Paso 1 de Ligar Contrato (list_contratos_para_ligar). */
export interface ContratoParaLigar {
  id: Id;
  folio: string;
  objeto: string;
  cliente: EmpresaRef;
  servicios: Ref[];
  vigencia: { inicio: string; fin: string };
  estatus_contrato: string;
  /** Perfiles que pide el contrato; `ya_lo_tiene` = "Ya está en sus perfiles". */
  perfiles: (Ref & { cantidad: number; asignados: number; ya_lo_tiene: boolean })[];
  /** "Coincide con sus perfiles: …" (los que coinciden van primero). */
  coincide: (Ref & { cantidad: number; asignados: number; ya_lo_tiene: boolean })[];
}

/** Resultado de ligar, editar perfiles o remover. */
export interface ResultadoContratoEmpleado {
  contrato: { id: Id; folio: string };
  /** Perfiles nuevos que se sumaron al empleado ("…y se agregó N perfil(es)"). */
  perfiles_agregados: Ref[];
  empleado: EmpleadoContratista;
}
