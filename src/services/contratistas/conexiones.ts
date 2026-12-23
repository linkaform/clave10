import type { Id } from "@/types/contratistas";
import type { Direccion } from "@/types/contratistas";
import { CONTRATISTAS_SCRIPTS, callContratistas, callContratistasPublico } from "./client";

const SCRIPT = CONTRATISTAS_SCRIPTS.conexiones;

export type EstadoConexion = "Invitada" | "Aceptada" | "Suspendida" | "Solicitud pendiente" | "Cancelada";

/** Registro corto de un invitado sin cuenta: soporte la crea. */
export interface SolicitudCuenta {
  razon_social: string;
  rfc: string;
  contacto: string;
  email: string;
  telefono: string;
}

/** Conexión con la cuenta de Clave10 de la contraparte (sync entre cuentas). */
export interface Conexion {
  id: Id;
  relacion_id: Id;
  relacion: string;
  cuenta_remota: string;
  rol: "Cliente" | "Contratista";
  estado: EstadoConexion;
  email_invitado: string;
  token_vence: string;
  vencida: boolean;
  /** Razón social que se capturó al invitar. */
  invitado: string;
  invitada_fecha: string;
  solicitud: SolicitudCuenta | null;
}

/** Invitación de la lista de Clientes / Contratistas. */
export interface InvitacionFila extends Conexion {
  /** Ya tiene su renglón en la lista: se invitó desde su detalle. */
  con_relacion: boolean;
}

export interface Invitacion {
  conexion: Conexion;
  /** Cuenta que invita: va en la liga. */
  cuenta: string;
  /** Solo se ve al invitar; el back guarda su hash. */
  token: string;
  correo_enviado: boolean;
  error_correo?: string;
}

export interface DatosInvitacion {
  cuenta: string;
  relacion_id: Id;
  relacion_folio: string;
  cliente: string;
  contratista: string;
  ya_conectada: boolean;
  /** Quién invita: "Contratista" = la acepta su cliente. */
  invita: "Cliente" | "Contratista";
  invitado: { razon_social: string; email: string };
  /** La cuenta que invitó ya la tiene como conectada. */
  aceptada?: boolean;
  /** Ya pidió su cuenta y soporte la está creando. */
  solicitud: boolean;
}

export interface NuevaInvitacion {
  razon_social: string;
  email: string;
  telefono: string;
  mensaje: string;
}

export const listConexiones = (relacion_id?: Id) =>
  callContratistas<Conexion[]>("list_conexiones", relacion_id ? { relacion_id } : {}, SCRIPT);

/** Cliente: crea la Conexión Invitada (o una liga nueva si ya estaba invitada). Con correo, la manda. */
export const invitarConexion = (relacion_id: Id, email?: string) =>
  callContratistas<Invitacion>("invitar_conexion", { relacion_id, email, origen: window.location.origin }, SCRIPT);

/** Invita por correo a una empresa que todavía no está en la lista (R-02). */
export const invitarEmpresa = (direccion: Direccion, invitacion: NuevaInvitacion) =>
  callContratistas<Invitacion>("invitar_empresa", { direccion, invitacion, origen: window.location.origin }, SCRIPT);

/** Liga nueva al mismo correo; la anterior deja de servir. */
export const reenviarInvitacion = (conexion_id: Id) =>
  callContratistas<Invitacion>("reenviar_invitacion", { conexion_id, origen: window.location.origin }, SCRIPT);

export const cancelarInvitacion = (conexion_id: Id) =>
  callContratistas<{ cancelada: Id }>("cancelar_invitacion", { conexion_id }, SCRIPT);

export const listInvitaciones = (direccion: Direccion) =>
  callContratistas<InvitacionFila[]>("list_invitaciones", { direccion }, SCRIPT);

/** Página pública de la liga: corre sin sesión en la cuenta que invita. */
export const verInvitacion = (cuenta: string, conexion_id: Id, token: string) =>
  callContratistasPublico<DatosInvitacion>(cuenta, "ver_invitacion", { conexion_id, token }, SCRIPT);

export const solicitarCuenta = (cuenta: string, conexion_id: Id, token: string, solicitud: SolicitudCuenta) =>
  callContratistasPublico<{ solicitud: boolean }>(cuenta, "solicitar_cuenta", { conexion_id, token, solicitud }, SCRIPT);

/** Contratista: quién lo invita, consultado desde su propia cuenta. */
export const revisarInvitacion = (cuenta: string, conexion_id: Id, token: string) =>
  callContratistas<DatosInvitacion>("revisar_invitacion", { cuenta, conexion_id, token }, SCRIPT);

/** Contratista: acepta y deja las dos cuentas conectadas. */
export const aceptarConexion = (cuenta: string, conexion_id: Id, token: string) =>
  callContratistas<{ conexion: Conexion; en_proceso?: boolean }>("aceptar_conexion", { cuenta, conexion_id, token }, SCRIPT);

export const estadoConexion = (conexion_id: Id, estado: "Aceptada" | "Suspendida") =>
  callContratistas<{ conexion: Conexion; aviso: string | null }>("estado_conexion", { conexion_id, estado }, SCRIPT);

/** La misma liga del correo, para copiarla. */
// El token va en el fragmento (#t=): el navegador no lo manda al servidor ni en el Referer.
export const ligaInvitacion = (origen: string, inv: Invitacion) =>
  `${origen}/auth/invitacion?c=${encodeURIComponent(inv.cuenta)}` +
  `&x=${encodeURIComponent(inv.conexion.id)}#t=${encodeURIComponent(inv.token)}`;
