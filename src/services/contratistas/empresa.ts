import type {
  AnalisisDocumentosEmpleado,
  Archivo,
  CentroEmpleado,
  CentroEmpleadoInput,
  ContactoInput,
  ContratoEmpleado,
  ContratoParaLigar,
  DocumentoEmpleadoRenglon,
  EmpleadoContratista,
  EmpleadoInput,
  Empresa,
  EmpresaInput,
  Estatus,
  EstatusDocumentoEmpleado,
  Id,
  ListParams,
  NominaEmpleado,
  OrigenDocumentoEmpleado,
  Pagina,
  PreferenciasEmpleado,
  QrCaseta,
  QrEmpleado,
  ResultadoAvisoEmpleados,
  ResultadoCargaEmpleados,
  ResultadoContratoEmpleado,
  ValidacionCargaEmpleados,
} from "@/types/contratistas";
import { CONTRATISTAS_SCRIPTS, callContratistas } from "./client";

const EMPRESA = CONTRATISTAS_SCRIPTS.empresa;

/** Empresa activa del usuario ("Mi Empresa"); el back la resuelve del JWT. */
export const getMiEmpresa = () => callContratistas<Empresa>("get_mi_empresa", {}, EMPRESA);

/** Solo razón social, RFC, objeto social y domicilio fiscal. */
export const updateMiEmpresa = (empresa: EmpresaInput) =>
  callContratistas<Empresa>("update_mi_empresa", { empresa }, EMPRESA);

/** Empresa de una contraparte (detalle de cliente/contratista, solo lectura; requiere relación). */
export const getEmpresa = (empresa_id: Id) =>
  callContratistas<Empresa>("get_empresa", { empresa_id }, EMPRESA);

/** Alta (sin indice) o edición del contacto en esa posición. Regresa la empresa. */
export const saveContacto = (contacto: ContactoInput, indice?: number) =>
  callContratistas<Empresa>("save_contacto", { contacto, indice }, EMPRESA);

export const deleteContacto = (indice: number) =>
  callContratistas<Empresa>("delete_contacto", { indice }, EMPRESA);

export interface EmpleadosFiltros extends ListParams {
  /** Vacío = los de la empresa activa. Otra empresa solo con relación (solo lectura). */
  empresa_id?: Id;
  estatus?: Estatus;
  /** Con o sin usuario de la app. */
  usuario?: "con" | "sin";
  cumplimiento?: "Completo" | "Incompleto";
  perfil_id?: Id;
  /** id de contrato, o "libre" = sin contratos. */
  contrato_id?: Id | "libre";
}

const EMP = CONTRATISTAS_SCRIPTS.empleados;

export const listEmpleados = (filtros: EmpleadosFiltros = {}) =>
  callContratistas<Pagina<EmpleadoContratista> & { editable: boolean }>("list_empleados", { ...filtros }, EMP);

export const getEmpleado = (empleado_id: Id) =>
  callContratistas<EmpleadoContratista>("get_empleado", { empleado_id }, EMP);

export const createEmpleado = (empleado: EmpleadoInput) =>
  callContratistas<EmpleadoContratista>("create_empleado", { empleado }, EMP);

/** Solo las llaves que cambian. */
export const updateEmpleado = (empleado_id: Id, empleado: Partial<EmpleadoInput>) =>
  callContratistas<EmpleadoContratista>("update_empleado", { empleado_id, empleado }, EMP);

/** "Eliminar" en la UI = Inactivo (no se borra). */
export const changeStatusEmpleado = (empleado_id: Id, estatus: Estatus) =>
  callContratistas<EmpleadoContratista>("change_status_empleado", { empleado_id, estatus }, EMP);

/** Paso 1 del alta manual: lee INE, CURP, comprobante, CSF y CV (máx. 6). */
export const analizarDocumentosEmpleado = (archivos: Archivo[]) =>
  callContratistas<AnalisisDocumentosEmpleado>("analizar_documentos_empleado", { archivos }, EMP);

/** Carga masiva (.xlsx o .csv con Nombre completo, CURP, RFC, NSS, Puesto). */
export const validarCargaEmpleados = (archivo: Archivo) =>
  callContratistas<ValidacionCargaEmpleados>("validar_carga_empleados", { archivo }, EMP);

export const cargarEmpleados = (archivo: Archivo) =>
  callContratistas<ResultadoCargaEmpleados>("cargar_empleados", { archivo }, EMP);

/* ---- Detalle del empleado (ME-04) ---- */

export interface DocumentosEmpleadoFiltros extends ListParams {
  estatus?: EstatusDocumentoEmpleado | EstatusDocumentoEmpleado[];
  origen?: OrigenDocumentoEmpleado["tipo"];
}

/** Pestaña Documentos, ordenada por urgencia. `pendientes` = contador rojo del tab. */
export const listDocumentosEmpleado = (empleado_id: Id, filtros: DocumentosEmpleadoFiltros = {}) =>
  callContratistas<
    Pagina<DocumentoEmpleadoRenglon> & { conteo: Record<EstatusDocumentoEmpleado, number>; pendientes: number }
  >("list_documentos_empleado", { empleado_id, ...filtros }, EMP);

/** Los correos salen uno por uno y una petición aguanta 60 s: se piden por tandas. */
const TANDA_AVISOS = 20;

/** Campana de Cumplimiento › Empleados y Sesiones: el back calcula qué le falta a cada quien. */
export async function notificarEmpleados(empleado_ids: Id[], tipo: "documentos" | "sesiones") {
  const total: ResultadoAvisoEmpleados = { enviados: [], omitidos: [], sin_aviso: [] };
  for (let n = 0; n < empleado_ids.length; n += TANDA_AVISOS) {
    const r = await callContratistas<ResultadoAvisoEmpleados>(
      "notificar_empleados", { empleado_ids: empleado_ids.slice(n, n + TANDA_AVISOS), tipo }, EMP,
    );
    total.enviados.push(...r.enviados);
    total.omitidos.push(...r.omitidos);
    total.sin_aviso.push(...r.sin_aviso);
  }
  return total;
}

export const getQrEmpleado = (empleado_id: Id) =>
  callContratistas<QrEmpleado>("get_qr_empleado", { empleado_id }, EMP);

/** Prefijo del QR del empleado (lo pone el back en get_qr_empleado). */
export const QR_PREFIJO_EMPLEADO = "EMP:";
export const esQrEmpleado = (qr: string) => qr.trim().toUpperCase().startsWith(QR_PREFIJO_EMPLEADO);

/** Caseta: ¿el QR es de un empleado? Si sí, si puede entrar hoy y por qué no. */
export const buscarQrCaseta = (qr_code: string) =>
  callContratistas<QrCaseta>("buscar_qr_caseta", { qr_code }, EMP);

export interface MovimientoCaseta {
  qr_code: string;
  location: string;
  area: string;
  /** El guardia autoriza bajo su responsabilidad (solo si faltan documentos). */
  autorizar?: boolean;
  motivo_autorizacion?: string;
}

/** Registra la entrada; el back la rechaza si el empleado no puede entrar y no se autorizó. */
export const accesoEmpleado = (p: MovimientoCaseta) =>
  callContratistas<unknown>("acceso_empleado", { ...p }, EMP);

export const salidaEmpleado = (p: MovimientoCaseta) =>
  callContratistas<unknown>("salida_empleado", { ...p }, EMP);

/** Motivo obligatorio; también apaga "Disponible para contratos". */
export const vetarEmpleado = (empleado_id: Id, motivo: string) =>
  callContratistas<EmpleadoContratista>("vetar_empleado", { empleado_id, motivo }, EMP);

export const levantarVetoEmpleado = (empleado_id: Id) =>
  callContratistas<EmpleadoContratista>("levantar_veto_empleado", { empleado_id }, EMP);

/** Solo las llaves que cambian. */
export const updatePreferenciasEmpleado = (empleado_id: Id, preferencias: Partial<PreferenciasEmpleado>) =>
  callContratistas<EmpleadoContratista>("update_preferencias_empleado", { empleado_id, preferencias }, EMP);

/** Manda al correo del usuario la liga para poner contraseña nueva. */
export const restaurarPasswordEmpleado = (empleado_id: Id) =>
  callContratistas<{ enviado: boolean; email: string }>("restaurar_password_empleado", { empleado_id }, EMP);

/** Pestaña Centros: centros, áreas, predeterminado y permiso (configuracion_areas_y_empleados). */
export const getCentrosEmpleado = (empleado_id: Id) =>
  callContratistas<{ centros: CentroEmpleado[]; editable: boolean }>("get_centros_empleado", { empleado_id }, EMP);

/** Reemplaza todos los centros del empleado; regresa lo mismo que get_centros_empleado. */
export const updateCentrosEmpleado = (empleado_id: Id, centros: CentroEmpleadoInput[]) =>
  callContratistas<{ centros: CentroEmpleado[]; editable: boolean }>("update_centros_empleado", { empleado_id, centros }, EMP);

/** Sub-pestaña Nómina: XML de nómina del empleado, más reciente primero. */
export const listNominaEmpleado = (empleado_id: Id, filtros: ListParams = {}) =>
  callContratistas<Pagina<NominaEmpleado>>("list_nomina_empleado", { empleado_id, ...filtros }, EMP);

/* ---- Contratos del empleado (ME-05) ---- */

export const listContratosEmpleado = (
  empleado_id: Id,
  filtros: ListParams & { estatus?: Estatus } = {},
) => callContratistas<Pagina<ContratoEmpleado>>("list_contratos_empleado", { empleado_id, ...filtros }, EMP);

export const listContratosParaLigar = (
  empleado_id: Id,
  filtros: { cliente_id?: Id; perfil_id?: Id; search?: string } = {},
) => callContratistas<Pagina<ContratoParaLigar>>("list_contratos_para_ligar", { empleado_id, ...filtros }, EMP);

/** Perfiles: ids de perfiles que pide el contrato (al menos uno). */
export const ligarContratoEmpleado = (empleado_id: Id, contrato_id: Id, perfiles: Id[]) =>
  callContratistas<ResultadoContratoEmpleado>("ligar_contrato_empleado", { empleado_id, contrato_id, perfiles }, EMP);

export const editarPerfilesContratoEmpleado = (empleado_id: Id, contrato_id: Id, perfiles: Id[]) =>
  callContratistas<ResultadoContratoEmpleado>(
    "editar_perfiles_contrato_empleado",
    { empleado_id, contrato_id, perfiles },
    EMP,
  );

/** Sus documentos se conservan. */
export const removerContratoEmpleado = (empleado_id: Id, contrato_id: Id) =>
  callContratistas<ResultadoContratoEmpleado>("remover_contrato_empleado", { empleado_id, contrato_id }, EMP);
